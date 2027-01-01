// The question before an auto run, in the pane and by the command, and Stop and Dismiss.

import type { CockpitAsk, CockpitRun, Parted } from '../../types'
import { isLandingOn } from './landing.mjs'
import { withoutControls } from './meter.mjs'
import { titleRow } from './pages.mjs'
import { pieceName } from './model.mjs'
import { inParts, isRunTold, loadedAnew, noPlan, notDone, nothingOn, refusalText, stoppedAgain, stoppedEarly } from './press.mjs'
import type { Refusal } from './press.mjs'
import { advance, asideKeyIn, goOn, isUnderWay, runFrom, stopRow } from './run.mjs'
import type { Stop } from './run.mjs'
import { askFocus, askRows } from './view.mjs'
import { statusOf } from './status.mjs'
import type { StatusFacts } from './status.mjs'
import { getView, getSnapshot, getOptions, getAsk, putAsk, getLandings, getRun, getStarting, putStarting, getAside } from './state'
import { BUTTONS, drawPage, drawRow, iconsFor, rowsFor } from './draw'
import { mayPress, onRecordOf, refusedOn } from './facts'
import { stopWriting } from './handoff'
import { ownerStop, wake } from './judge'
import { hideClosing } from './land'
import { stopLanding } from './landself'
import { BUSY_WAITS, PATIENT_WAITS, mem } from './memory'
import { currentRoot, dropOverAt, readFiles, withoutAside } from './plans'
import { appendStop } from './prompt'
import { cancelRetry, changeRun, changeRuns, changeStored, factsNow, held, inOlder, isBusy, isHeld, isLive, isTalkedIn, keepLeft, letGo, readRun, showRun, showRunRow } from './run'
import type { Wish } from './run'
import { focus, openAsked, showView, stepBack } from './seat'
import { OPENED, askAbout, dropModeWait, isTurnOnElsewhere, notStarted, refusedBy, say } from './start'
import { pressButton } from './way'
import { dropStart, keepPick } from './worktree'

/** `inWhole`: pressed in the whole view; `isTyped`: by the command, which `wanted` may name a plan for, else it is the one on show. */
type Asking = { inWhole?: boolean; wanted?: string; isTyped?: boolean }
/** Auto run, Go on and `/dforge:cockpit run`: the question in the pane, or the words that say why there is none. */
export function askRun($: any, asking: Asking = {}): Promise<string> {
  return askForRun($, asking).catch((error: unknown) => notDone('Auto run not started', refusedBy(error)))
}

async function askForRun($: any, { inWhole = false, wanted, isTyped = false }: Asking): Promise<string> {
  const here = await currentRoot($)
  // A run this session builds is on wherever the session stands; one that is over is its checkout's.
  const at = held !== null && isLive(await readRun($, held.root)) ? held.root : here
  const first = await mayPress($, 'Auto run', { root: at, path: wanted ?? '', given: { part: 'first' } })
  if (first.refusal !== null) return notDone('Auto run not started', first.refusal)
  await dropOverAt($, at)
  const run = await readRun($, at)
  // A run that waits for the owner who talked in its session: Go on sends the nudge.
  if (isTalkedIn(run) && isHeld(run, at)) {
    mem.wish = { kind: 'nudge', root: at, owner: run.owner }
    wake($)
    return 'The auto run goes on.'
  }
  let ask: CockpitAsk
  if (run?.state === 'stopped') {
    const { refusal, facts, plan } = await mayPress($, 'Go on', { root: at, path: run.plan, given: { isTyped, part: 'rest', ...onRecordOf(run, { root: at, path: run.plan }, await $.clock.now()) } })
    if (refusal !== null) return notDone('Auto run not started', refusal)
    const ways = goOn(run, { isTurnRunning: mem.isTurnLive, isSessionOpen: isHeld(run, at) })
    if (ways === 'unstop') {
      const on = await changeRun($, at, (now, time) => (now?.state === 'stopped' ? advance(now, { act: 'unstop' }, time) : undefined), BUSY_WAITS, true)
      mem.leftList = null
      if (on !== null) await showRun($, on)
      return 'The auto run goes on.'
    }
    const open = facts.changes?.files ? { files: facts.changes.files, folders: facts.changes.folders } : null
    ask = await askAbout($, at, run.plan, plan, run, ways, open)
  } else {
    await readFiles($, true)
    const snapshot = await getSnapshot($)
    const path = wanted ?? snapshot?.shown?.path
    if (path === undefined) return refusalText(noPlan())
    const { refusal, plan } = await mayPress($, 'Auto run', { root: at, path, given: { isTyped, part: 'rest' } })
    if (refusal !== null) return notDone('Auto run not started', refusal)
    ask = await askAbout($, at, path, plan, null, null)
  }
  await putAsk($, () => ask)
  await showView($, 'run')
  const opened = await openAsked($, inWhole)
  await focus($, BUTTONS[askFocus(ask)]!.key)
  return opened.isPlaced ? OPENED : `Cockpit waiting: ${opened.reason ?? 'no surface placed it'}`
}

/** Until when, once its turn is over, the stop of this session's run in that turn is their last word: their long command, typed there as well and held back to its end, is the same one, and no Dismiss. */
export let stoppedIn: { turn: number; till: number | null } | null = null
/**
 * `/dforge:cockpit stop`: no further session starts, and a run that is over is
 * forgotten. A button does only what it says, `only`: the run may have moved
 * since it was drawn. `landing`: the plan whose landing the Stop stood beside:
 * that landing alone ends, in whichever session it is, and the finished run
 * before it is dismissed with it. `drawn`: the plan that the button stood at.
 */
export async function stopRun($: any, only?: 'stop' | 'dismiss', isLong = false, landing: string | null = null, drawn: StatusFacts | null = null): Promise<string> {
  const last = isLong && !mem.isTurnLive ? stoppedIn : null
  stoppedIn = null
  // No run is on while a note is written for a press on Hand off: that press is all there is to stop.
  const hand = only === undefined ? stopWriting($) : null
  if (hand !== null) return hand
  const isAgain = last !== null && last.turn === mem.turnsBegun && (last.till === null || (await $.clock.now()) < last.till)
  if (isAgain && held !== null && (await readRun($, held.root).catch(() => null))?.state === 'stopped') return refusalText(stoppedAgain())
  const doingWhat = { isStop: only !== 'dismiss' || landing !== null }
  // A Resume or a start that was pressed a moment ago and has begun nothing yet goes too, and may be all there is.
  const due = landing === null && mem.wish?.kind !== 'handoff' ? mem.wish : null
  const early = earlyOf(due)
  if (early !== null) mem.wish = null
  const said = await stopOrDismiss($, only, doingWhat, landing, drawn).catch((error: unknown) => notDone(NOT_DONE[doingWhat.isStop ? 'Stop' : 'Dismiss'], refusedBy(error)))
  if (due !== null) await dropStarting($).catch(() => undefined)
  return early === null ? said : said === NONE_ON ? early : `${said} ${early}`
}

const NONE_ON = refusalText(nothingOn())
const NOT_DONE = { Stop: 'Not stopped', Dismiss: 'Not dismissed' }
/** What is said of a wish that a Stop takes along: null for a Go on, whose run the Stop itself is about. */
const earlyOf = (wish: Wish | null): string | null => (wish?.kind === 'resume' ? refusalText(stoppedEarly('resume', '')) : wish?.kind === 'start' || wish?.kind === 'new' ? refusalText(stoppedEarly(wish.kind, wish.plan)) : null)

/** The owner's Stop of a run that a session of an older dforge has in hand, written where that session reads it: nothing else is. */
async function stopOlder($: any, key: string, change: (run: CockpitRun | null, now: number) => CockpitRun | null | undefined): Promise<CockpitRun | null> {
  let left: CockpitRun | null = null
  await changeStored(
    $,
    'runs',
    (stored, now) => {
      const run = runFrom(stored[key], now)
      const next = change(run, now)
      left = next === undefined ? run : next
      return next === undefined || next === null ? undefined : { ...stored, [key]: next }
    },
    BUSY_WAITS,
  )
  return left
}

/** `doingWhat` keeps which of the two it was about to do, for the words of a failure. */
async function stopOrDismiss($: any, only: 'stop' | 'dismiss' | undefined, doingWhat: { isStop: boolean }, landing: string | null, drawn: StatusFacts | null): Promise<string> {
  const here = await currentRoot($)
  // The buttons are of the run drawn, this checkout's. The command means the one this session builds, or left behind when there is none here.
  const isHeldMeant = only === undefined && held !== null && held.root !== here && (isLive(await readRun($, held.root)) || (await readRun($, here)) === null)
  const at = isHeldMeant ? held!.root : here
  // The landing is the run's last step, and a pick its first: the same word ends them, whatever the record says.
  const ends = async (): Promise<string> => [await stopLanding($, landing === null ? only : undefined, landing), only === undefined ? dropStart('you stopped it') : null].filter(one => one !== null).join(' ')
  let over = await ends()
  // It has ended since it was drawn, and the finished run is no landing.
  if (landing !== null && over === '') return NONE_ON
  const andRun = (said: string): string => (over === '' ? said : `${over} ${said}`)
  if (landing === null) {
    // A Hand off is no run's: the command alone ends one, with its note (stopWriting).
    if (mem.wish?.kind !== 'handoff') mem.wish = null
    await keepPick($, null).catch(() => undefined)
  }
  // A start that waits for the mode is stopped as well; a Dismiss is of the record alone.
  const hadWait = only !== 'dismiss' && mem.modeWait !== null
  if (hadWait) dropModeWait($, 'you stopped it')
  // What is under way is stopped by Stop and the command, and a wait of it is forgotten by Dismiss.
  if (only === undefined) {
    const shown = await readRun($, at)
    // The waiting start was what the command stopped: a run that is over stays for the next one.
    if (hadWait && !isUnderWay(shown)) return andRun('Auto run stopped.')
    doingWhat.isStop = shown?.state !== 'stopped' || isUnderWay(shown)
  }
  let hasRun = false
  let isTurnOn = false
  let hasStopped = false
  /** Why the run was left as it is, when it moved since it was drawn or may not go yet. */
  let left = null as { press: 'Stop' | 'Dismiss'; why: Refusal } | null
  // A start or a Go on names this session before it holds the run, and its own clear gives the session another name.
  const session = await $.session.id()
  // A run in the hands of a session of an older dforge can be stopped from here, and no more.
  const older = await inOlder($, at)
  let then: string | undefined
  const change = (now: CockpitRun | null, time: number): CockpitRun | null | undefined => {
    hasRun = now !== null
    hasStopped = false
    then = now?.then
    isTurnOn = !(isHeld(now, at) || mem.isOwnClear || now?.owner === session) || isBusy()
    left = null
    if (now === null) return undefined
    // Beside a landing only the run that it follows goes, once nobody has it in hand.
    if (landing !== null && (now.state !== 'finished' || pieceName(now.plan) !== landing || older !== null || isTurnOnElsewhere(now, at, time))) return void (hasRun = false)
    // The command is a Stop of what is under way, and a Dismiss of what is over.
    const press = only === 'stop' || (only === undefined && isUnderWay(now)) ? 'Stop' : 'Dismiss'
    const why = refusedOn(press, now, { root: at, path: now.plan }, time, { ...(drawn?.path === now.plan ? drawn : {}), isOlder: older !== null })
    if (why !== null) return void (left = { press, why })
    // Stopped by you, the wait keeps its sessions, head and files.
    const isWaitStopped = !isLive(now) && isUnderWay(now) && only !== 'dismiss'
    hasStopped = isLive(now) || isWaitStopped
    if (isWaitStopped) return ownerStop(now, time)
    return isLive(now) ? advance(now, { act: 'stop', kind: 'owner', ...(isTurnOn ? { isTurnOn } : {}) } as Stop, time) : null
  }
  let run = older === null ? await changeRun($, at, change, BUSY_WAITS, true) : await stopOlder($, older.key, change)
  // The stamp of a session under another profile may have gone over it in the same moment.
  const kept = hasStopped && older === null ? await readRun($, at).catch(() => null) : null
  if (isLive(kept) && kept.owner === run?.owner) run = await changeRun($, at, change, BUSY_WAITS, true)
  // It may have finished since the first look, and its landing begun.
  over ||= await ends()
  if (!hasRun) return over || NONE_ON
  if (left !== null) {
    await showRunRow($)
    if (only === 'stop' && over !== '') return over
    return andRun(hadWait ? 'Auto run stopped.' : notDone(NOT_DONE[left.press], left.why))
  }
  // Your Stop and Dismiss drop the plan kept to follow the run.
  const dropped = then === undefined || run?.then !== undefined ? '' : ` ${then} no longer follows it.`
  if (run === null) {
    if (held === null || held.root === at) letGo($)
    await showRunRow($)
    if (over === '') return `Auto run dismissed.${dropped}`
    return over.includes(dropped) ? over : `${over}${dropped}`
  }
  // Stopped by you, the row says how it goes on.
  if (hasStopped && run.kind === 'owner') await appendStop($, stopRow(run, await $.clock.now(), at)!)
  if (!isHeld(run, at)) {
    await showRunRow($)
    return andRun(`Auto run stopped.${dropped}`)
  }
  cancelRetry()
  mem.waitTimer?.cancel()
  mem.waitTimer = null
  await showRun($, run)
  if (!isBusy()) await keepLeft($, at, run.owner).catch(() => undefined)
  if (mem.isTurnLive) stoppedIn = { turn: mem.turnsBegun, till: null }
  return andRun(mem.isTurnLive ? `Auto run stopped. This session still finishes its turn.${dropped}` : `Auto run stopped.${dropped}`)
}

/** A press in the question: the cards again, and the owner's word kept until the session is idle. */
async function wishFor($: any, due: Wish): Promise<void> {
  mem.wish = mem.pressedWish = due
  // Ahead of what is drawn, which may fail: the press holds all the same.
  wake($)
  await putStarting($, () => ('plan' in due ? (due.plan ?? null) : null))
  await showView($, 'cards')
  if (mem.isTurnLive) return say($, 'the auto run starts once this turn ends.')
  $.clock.after(SLOW_START_MS, () => void tellSlow($, due).catch(() => undefined))
}

/** How long a press may come to nothing before its owner hears why. */
const SLOW_START_MS = 10_000
/** A press that has begun nothing yet and waits for no turn: it is looked at once more, and what it waits for is said. */
async function tellSlow($: any, due: Wish): Promise<void> {
  if (mem.wish !== due || mem.isTurnLive) return
  wake($)
  const { state } = await $.session.info().catch(() => ({ state: undefined }))
  const isAsking = (state ?? mem.doing).status === 'waiting'
  say($, `the auto run has not started yet: ${isAsking ? 'a dialog is open. Answer it, and the run starts.' : 'this session is still at work. The run starts once that is over.'}`)
}

let hasLookedForLost = false
/** Only this process knows of a press that waits: one that was lost with it, as the plugin was loaded anew, is said once. */
export async function tellLost($: any): Promise<void> {
  if (hasLookedForLost) return
  hasLookedForLost = true
  if (mem.wish !== null || mem.acting !== null || (await getStarting($)) === null) return
  await dropStarting($)
  say($, notDone('Auto run not started', loadedAnew()))
}

/** The row says no longer that a run starts. */
export async function dropStarting($: any): Promise<void> {
  if ((await getStarting($)) !== null) await putStarting($, () => null)
}

/** The question again, its last row why the press started nothing, until the next press. */
export async function showRefused($: any, why: Parted): Promise<void> {
  const ask = await getAsk($)
  if (ask === null) return
  await putAsk($, () => ({ ...ask, notStarted: withoutControls(why) }))
  await showView($, 'run')
}

/** Dismiss on the row of a run set aside: its record goes. False when the shown plan has none, and Dismiss is the checkout's run's. */
async function dismissAside($: any): Promise<boolean> {
  const [snapshot, asides, shownRun] = await Promise.all([getSnapshot($), getAside($), getRun($)])
  const path = snapshot?.shown?.path
  if (path === undefined || asides[path] === undefined || shownRun?.run.plan === path) return false
  const at = await currentRoot($)
  const why = await changeRuns($, at, runs => (asideKeyIn(runs, at, path) === null ? undefined : withoutAside(runs, at, path)), PATIENT_WAITS, true).then(() => null, refusedBy)
  say($, why === null ? `the auto run of ${path} set aside was dismissed.` : notDone('Not dismissed', why))
  await showRunRow($).catch(() => undefined)
  return true
}

/** The plan on show when Stop stands beside its landing, null when it is a run's or a waiting start's: in the order of statusOf. */
function landingDrawn(facts: StatusFacts | null): string | null {
  if (facts === null || (facts.startsAfter ?? null) !== null || !isLandingOn(facts.landing ?? null)) return null
  return isRunTold({ ...facts, run: facts.run ?? null, report: facts.report ?? null }) ? null : pieceName(facts.path)
}

/** When Stop was last pressed: Go on takes its place with the keys still on it, so a press right after it was a second one of Stop. */
let stopPressedAt = -Infinity
const SECOND_PRESS_MS = 1000

/** A press on a button of Plans, or of the run's question. `piece`: the plan beside whose landing Stop stands, in a row of its own. */
export async function pressRun($: any, label: string, inWhole = false, piece?: string): Promise<void> {
  if (label === 'Stop' || label === 'Go on') {
    const now = await $.clock.now()
    const isSecond = label === 'Go on' && now - stopPressedAt < SECOND_PRESS_MS
    // A key that is held goes on being one.
    if (label === 'Stop' || isSecond) stopPressedAt = now
    if (isSecond) return
  }
  // The next press takes the last one's refusal away.
  const last = await getAsk($)
  if (last?.notStarted !== undefined) await putAsk($, () => ({ ...last, notStarted: undefined }))
  if (label === 'Dismiss' && (await dismissAside($))) return
  if (label === 'Stop' || label === 'Dismiss') {
    const drawn = label === 'Stop' && piece === undefined ? await factsNow($) : null
    // With no plan on show the card's Stop stands for the landing in this session's hands.
    const own = label !== 'Stop' || piece !== undefined || drawn !== null ? null : mem.closing !== null ? pieceName(mem.closing.path) : ((await getLandings($)).find(one => one.canStop)?.piece ?? null)
    const landing = label === 'Stop' ? (piece ?? landingDrawn(drawn) ?? own) : null
    const said = await stopRun($, label === 'Stop' && landing === null ? 'stop' : 'dismiss', false, landing, drawn)
    if (label === 'Stop') stopPressedAt = await $.clock.now()
    // One whose turn never began has nothing to stop, and its row goes all the same.
    if (landing !== null && !mem.isTurnLive) await hideClosing($)
    return say($, said)
  }
  if (label === 'Cancel') return stepBack($)
  if (label === 'Go on here' || label === 'Fresh session' || label === 'Start' || label === "The run's work" || label === 'Mine') {
    const ask = await getAsk($)
    if (ask === null) return
    // A note that is being written ends the conversation by itself: no press waits behind it.
    const { refusal } = await mayPress($, 'Auto run', { root: ask.root, path: ask.plan, given: { part: 'first' } })
    if (refusal !== null) {
      notStarted($, refusal)
      return showRefused($, inParts(refusal))
    }
    if (label === 'Start') return wishFor($, { kind: 'start', plan: ask.plan, isPicked: false })
    // What is uncommitted and was not shown came after the question: it is the owner's.
    const left = ask.unlisted === null ? null : label === "The run's work" ? ask.unlisted : []
    return wishFor($, { kind: label === 'Go on here' ? 'here' : 'fresh', root: ask.root, left, plan: ask.plan, owner: ask.owner ?? '', sessions: ask.sessions })
  }
  const said = await askRun($, { inWhole })
  if (said !== OPENED) say($, said)
}

/**
 * The button of the run that `hotkey` presses while Plans draws none: collapsed,
 * or on a plan built elsewhere, whose `a` says where. Undefined when it is no
 * key of the run's now.
 */
export async function hiddenButton($: any, hotkey: string): Promise<string | undefined> {
  const [view, options, facts] = await Promise.all([getView($), getOptions($), factsNow($)])
  if (view !== 'cards' || options.hidden.includes('plans') || facts === null) return undefined
  const own = options.collapsed.includes('plans') ? statusOf(facts).buttons.find(one => BUTTONS[one]!.hotkey === hotkey) : undefined
  return own ?? (facts.stands !== 'here' && hotkey === 'a' ? 'Auto run' : undefined)
}

// The auto run's question: the view's rows under the heading.
export async function drawAsk($: any, table: any, columns: number) {
  const { Box } = table
  const [ask, options] = await Promise.all([getAsk($), getOptions($)])
  if (ask === null) return <Box />
  const title = titleRow([ask.ways === null ? 'dforge · auto run' : 'dforge · go on'], { text: 'Back', button: 'Back' }, columns, table.isWhole)
  const [first, ...rest] = rowsFor(table, [title, ...askRows(ask, columns, iconsFor(table, options.icons))]).map((row, index) => drawRow(table, `run-row-${index}`, row, label => (pressButton($, label))))
  return drawPage(table, first, rest)
}
