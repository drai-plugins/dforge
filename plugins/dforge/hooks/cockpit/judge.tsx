// What an auto run does at the end of a session's turn: it goes on, waits, asks again or stops.

import type { CockpitPastLimit, CockpitRun, Parted, Worded } from '../../types'
import { agentTotals, asksAbove, workWords } from './agents.mjs'
import { keyName } from './claims.mjs'
import { ASKED_GAP, groupFiles, mendPrompt, noteLacks, runLacks } from './handoff.mjs'
import type { NoteGap } from './handoff.mjs'
import { withoutControls } from './meter.mjs'
import { buildingPhases, choicesOf, currentPhase, pieceName, stuckOf, stuckWords } from './model.mjs'
import { notCleared, notDone, promptKept, reasonOf, refusalText } from './press.mjs'
import { NUDGE, RETRY, advance, decide, dueThen, freshPrompt, fullLimit, isEnding, isInside, isLimitWait, isPathIn, relayed, statusText, waitingNudge, withDeed, withoutUnset } from './run.mjs'
import type { Stop } from './run.mjs'
import { getTokens, getPastLimit, putPastLimit } from './state'
import { approvedAt, liftHalt } from './answers'
import { dropStarting, showRefused } from './ask'
import { handoffNow, heardDefer } from './budget'
import { dropPress, goOnFromNote } from './handoff'
import { NOTHING_AFTER, landAfter, promptIsOf, stayingWork } from './landself'
import type { OwnLanding } from './landself'
import { CLEAR_RETRY_MS, FULL, LIST_MS, PATIENT_WAITS, SETTLE_MS, STEP_MS, mem } from './memory'
import { branchFor, currentRoot, dropOver, isUnread, limitsFrom, onConfig, oversOf } from './plans'
import { acted, isSwitchOn, same } from './project'
import { changedIn, showPrompt } from './prompt'
import { commonOf, skillsOf } from './repo'
import { notResumed } from './resume'
import { cancelRetry, changeRun, follow, giveUp, held, isBusy, isLive, isOnDefault, keepKnown, keepLeft, leftBefore, letGo, linesBegun, listLeft, owe, owed, ownerFilesAt, planNow, planSoon, readRun, showLine, showLive, showRun, showRunRow, tellOwner, tellStop, thenTitle, turnOver, waitsToo, within } from './run'
import type { AskedRun, Ended, PlanAt, Step } from './run'
import { closeWhole } from './seat'
import { dropModeWait, grant, isAskingOld, notStarted, refusedBy, saidAfter, say } from './start'
import { planText, saySub, subsAfter, subsAgain } from './subs'
import { agentsNow, later } from './waits'
import { heardPrompt, tokensFrom } from './work'
import { causeOf, keepPick, recordOwn, recordRefusal } from './worktree'

export const askedRun = (run: CockpitRun): AskedRun => ({ plan: run.plan, owner: run.owner, sessions: run.sessions.length })
export const isAskedRun = (run: CockpitRun | null, { plan, owner, sessions }: AskedRun): run is CockpitRun => run !== null && run.plan === plan && run.owner === owner && run.sessions.length === sessions

/** Whether the record is still the stop `before` was: the owner's Stop, Dismiss or Go on meanwhile wins, and so does a wait that they ended. */
export const isSameStop = (now: CockpitRun | null, before: CockpitRun): boolean =>
  now?.state === 'stopped' && now.owner === before.owner && now.kind === before.kind && now.auto === before.auto && now.stoppedAt === before.stoppedAt && now.resetsAt === before.resetsAt

/**
 * A stop the cockpit carries on by itself: a full context at once, a limit at
 * its reset. Its wish is set only while nothing of the owner's waits and the
 * session is idle with an empty composer; else the next beat looks again. The
 * record stays the stop until the grant claims it, so that the owner's Stop,
 * Dismiss or Go on meanwhile wins; a refused grant leaves a plain stop. A
 * limit's take-up is once. For the owner who typed in the session since the
 * stop it is theirs, a plain one: they are told of the reset.
 */
export async function carryOn($: any): Promise<void> {
  if (held === null || mem.wish !== null || isAskingOld || mem.modeWait !== null) return
  const { root: at, owner } = held
  const run = await readRun($, at)
  if (run === null || run.owner !== owner || run.state !== 'stopped' || run.auto !== true) return
  const isLimit = run.kind === 'limit'
  if (isLimit && mem.hasOwnerTyped) return leaveWait($)
  if (!(await isSwitchOn($, 'carryOn'))) {
    // Turned off since it stopped: nothing says any more that it goes on by itself.
    const plain = await plainStop($, at, run, 'that is turned off in Settings.')
    return plain === null ? undefined : tellStop($, plain, at, await showRun($, plain))
  }
  if (isLimit && !(typeof run.resetsAt === 'number' && run.resetsAt <= (await $.clock.now()))) return
  const { state } = await $.session.info().catch(() => ({ state: undefined }))
  if (isBusy() || (state ?? mem.doing).status !== 'idle') return
  const draft = await $.prompt.read().catch(() => null)
  if (typeof draft?.text !== 'string' || draft.text.trim() !== '') return
  if (isLimit) mem.isResetTold = true
  mem.wish = { kind: 'fresh', root: at, left: null, ...askedRun(run), isAuto: true }
  acted($, 'carryOn')
  if (mem.acting === null) wake($)
}

// How Claude Code's own prompt after a usage limit begins.
const HOST_GOES_ON = 'Your claude.ai usage limit has reset'
/**
 * Whether `text` is Claude Code's own go-on after the limit that stopped this
 * conversation's run, whatever became of the run since: stopped or dismissed by
 * its owner, or taken up elsewhere. Its turn would go on in a conversation that
 * the run has ended, with none of the run's rules and nobody there. For the
 * owner who typed since the stop the session is theirs, and so is what goes on
 * in it.
 */
export async function isPastLimit($: any, text: string): Promise<boolean> {
  if (!text.startsWith(HOST_GOES_ON)) return false
  const past = await getPastLimit($)
  return past !== null && past.session === (await $.session.id()) && past.resetsAt <= (await $.clock.now())
}

/** Keeps the limit that stopped this conversation's run; null once the conversation goes on by the run or by its owner, who typed or pressed. */
export async function passLimit($: any, past: CockpitPastLimit | null): Promise<void> {
  if (!same(await getPastLimit($), past)) await putPastLimit($, () => past)
}

/** The owner typed in the session of a run that waits for a limit: from then on the stop is theirs, and its record says so, whatever becomes of this process. The conversation they talk in is not cleared at the reset. */
export async function leaveWait($: any): Promise<void> {
  if (held === null) return
  const { root: at, owner } = held
  const run = await readRun($, at)
  if (run === null || run.owner !== owner || !isLimitWait(run)) return
  const plain = await plainStop($, at, run, 'you typed in its session.')
  if (plain !== null) await showRun($, plain)
}

/** The stop `before` with nothing the cockpit carries on by itself, `why` in its list: a limit's reset taken up once. Answers the record as it then stands, which may be another one by now; null when it could not be written. */
export async function plainStop($: any, at: string, before: CockpitRun, why: string, waits: readonly number[] = PATIENT_WAITS): Promise<CockpitRun | null> {
  return changeRun(
    $,
    at,
    (now, time) => {
      if (!isSameStop(now, before)) return undefined
      const { auto: _, waitsIn: __, ...rest } = now!
      const plain = withDeed(rest, { at: time, act: 'refused', why })
      // Before its reset nothing was taken up: a Go on that meets the same limit waits for it again.
      return plain.kind === 'limit' && typeof plain.resetsAt === 'number' && plain.resetsAt <= time ? { ...plain, takenUp: plain.resetsAt } : plain
    },
    waits,
  ).catch(() => null)
}

export const NOT_STARTED: Stop = { act: 'stop', kind: 'cockpit' }
const never = () => false

type End = Stop | { act: 'finish' }
type Ending = {
  /** The phases and head of a hand-off, and the cause of a step that could not be taken. */
  base?: { phasesDone?: number; head?: string | null; why?: string }
  /** What else of the last turn the record keeps. */
  keep?: (run: CockpitRun) => CockpitRun
  /** The choices a finished run names. */
  choices?: number
  isOver?: () => boolean
  /** The owner interrupted the last turn: a report it had written lands nothing by itself. */
  isCut?: boolean
}

/** Stops or finishes the run this process holds, unless it is over already, and tells the owner. What the disk will not take is owed. */
export async function endRun($: any, why: End, ending: Ending = {}): Promise<void> {
  if (held === null) return
  const { root: at, owner } = held
  const { base = {}, keep, isOver = never, isCut = false } = ending
  mem.isResetTold = false
  const end = (mem.runEnd = { isTheirs: isCut })
  let hasEnded = false
  let run: CockpitRun | null
  try {
    run = await changeRun(
      $,
      at,
      (now, time) => {
        hasEnded = false
        if (now === null || now.owner !== owner || isOver()) return undefined
        hasEnded = isLive(now) || (why.act === 'finish' && now.state === 'stopped')
        if (now.state === 'stopped' && (now.kind === 'owner' || now.kind === 'interrupted')) end.isTheirs = true
        const kept = keep === undefined ? now : keep(now)
        return hasEnded ? advance(kept, why, time, base) : keep === undefined ? undefined : kept
      },
      PATIENT_WAITS,
    )
  } catch {
    if (!isOver()) await oweEnd($, why, ending)
    return
  }
  if (!hasEnded || run === null) return
  if (why.act === 'stop' && STRAYS.includes(why.kind)) acted($, 'strays')
  // The plan kept to follow a finished run starts as a first auto run, once the landing of the first has ended.
  const then = dueThen(run)
  const after = why.act === 'finish' ? await landAfter($, at, run, end).catch(() => NOTHING_AFTER) : NOTHING_AFTER
  const news = after.kept === null ? [] : [after.kept]
  // What the owner has taken into their hands starts nothing by itself.
  if (then !== null && !after.isOn && (end.isTheirs || mem.isTakenUp)) news.push(await waitsToo($, at, then))
  else if (then !== null && !after.isOn) {
    mem.wish = { kind: 'start', plan: then, isPicked: false, follows: true }
    $.ui.log(`the auto run finished; the auto run of ${then}, kept to follow it, starts.`)
  }
  if (run.state === 'stopped' && run.then !== undefined) say($, `the auto run stopped; "${await thenTitle($, at, run.then)}" follows it once it goes on and finishes: Go on keeps it.`)
  // The owner hears of it before the files are listed: what they change from here on is theirs. A stop the cockpit carries on by itself is nobody's news.
  const text = await showRun($, run)
  if (run.state === 'stopped') await tellStop($, run, at, text)
  // In one notice: a second would take the place of the first.
  else await tellOwner($, news.length === 0 ? text : `${text}. ${news.join(' ')}`, at, run.plan)
  if (run.state === 'stopped') await keepLeft($, at, owner, LIST_MS, PATIENT_WAITS).catch(() => undefined)
  if (run.state === 'stopped' && run.auto === true) await carryOn($).catch(() => undefined)
}

/** The stops of a run that strays, as the page Automatic has them: on another branch or in another folder, with no progress, or without a word of why. */
const STRAYS = ['branch', 'moved', 'progress', 'lines']
const withoutAuto = ({ auto: _, ...stop }: Stop): Stop => stop

/** Whether the wish in hand is the cockpit's own Go on. */
const isAutoWish = (): boolean => mem.wish !== null && 'isAuto' in mem.wish && mem.wish.isAuto === true

/** The end of the held run, kept until the disk takes it. */
async function oweEnd($: any, end: End, { base = {}, keep = run => run, choices = 0 }: Ending = {}): Promise<void> {
  if (held === null) return
  // A stop the disk would not take is the owner's: nothing carries it on by itself.
  const why: End = end.act === 'stop' ? withoutAuto(end) : end
  const { root: at, owner, plan } = held
  const since = await $.clock.now()
  owe($, at, owner, since, (run, now) => advance(keep(run), why, now, base))
  mem.isRunOn = false
  const { act, ...words } = why
  const told = { ...words, plan, state: act === 'finish' ? 'finished' : 'stopped' } as CockpitRun
  const text = statusText(told, choices, since)
  mem.linesDrawn = linesBegun
  showLine($, text)
  if (act === 'stop') await tellStop($, told, at, text)
  else await tellOwner($, text, at, plan)
  if (act === 'stop') await listOwed($, at, owner, plan)
  await showRunRow($).catch(() => undefined)
}

/** Lists a stopped session's files for a stop that is owed, or was until a moment ago. */
async function listOwed($: any, at: string, owner: string, plan: string): Promise<void> {
  await listLeft($, at, owner, plan, LIST_MS)
  if (!owed.has(at)) await keepLeft($, at, owner, LIST_MS, PATIENT_WAITS).catch(() => undefined)
}

/** The owner's clear, resume or rewind, or the end of the process: the run stops and this session forgets it. */
export async function leaveRun($: any, kind: 'cleared' | 'closed'): Promise<void> {
  mem.wish = null
  dropModeWait($, 'its conversation was left')
  if (held === null) return
  const { root: at, owner } = held
  try {
    await changeRun($, at, (now, time) => {
      if (now === null || now.owner !== owner) return undefined
      if (isLive(now)) return advance(now, { act: 'stop', kind }, time)
      return now.isTurnOn === true ? turnOver(now) : undefined
    }).catch(async () => {
      if (!owed.has(at)) owe($, at, owner, await $.clock.now(), (run, now) => advance(run, { act: 'stop', kind }, now))
    })
    await keepLeft($, at, owner)
  } finally {
    letGo($)
  }
}

/** Whether the clear in hand only takes the run that this session holds to its next session. */
export let isRunsClear = false

/** Clears the conversation as /clear does, tried twice unless it `isOver` meanwhile: the new session's id, or null when the engine would not. */
export async function clearConversation($: any, isOver: () => boolean | Promise<boolean> = never): Promise<string | null> {
  const left = await $.session.id()
  mem.isOwnClear = true
  await closeWhole($)
  try {
    for (const wait of [0, CLEAR_RETRY_MS]) {
      if (wait > 0) await $.clock.sleep(wait)
      if (await isOver()) return null
      await $.command.run({ command: 'clear' }).catch(() => undefined)
      const id = await $.session.id()
      if (id !== left) return id
    }
    return null
  } finally {
    mem.isOwnClear = false
  }
}

/** Submits a prompt as the owner's own, since they started the run; false when it did not go in. `own`: the landing that it is the prompt of. */
export async function submit($: any, text: string, own: OwnLanding | null = null): Promise<boolean> {
  promptIsOf(own)
  // A plugin's own prompt may pass its own hook by.
  await heardPrompt($, text).catch(() => undefined)
  await closeWhole($)
  await passLimit($, null).catch(() => undefined)
  const sent = await $.prompt.submit({ text, asUser: true }).catch(() => null)
  return sent !== null && sent?.drop === undefined
}

/** Submits a prompt into the conversation just cleared for it. One that does not go in is not lost: it is put in the input, after what is typed there, else it is a line to copy. */
export async function sendOrKeep($: any, text: string, isOver: () => boolean): Promise<boolean> {
  liftHalt($)
  if (!isOver() && (await submit($, text))) return true
  const typed = (await $.prompt.read().catch(() => null))?.text ?? ''
  const filled = await $.prompt.fill({ text: `${typed === '' ? '' : '\n'}${text}`, mode: 'append' }).catch(() => null)
  say($, refusalText(promptKept(filled?.isFilled === true, text)))
  return false
}

/** The next prompt of the run this process holds, or its stop. */
export async function drive($: any, text: string, isOver: () => boolean = never): Promise<void> {
  if (held === null) return
  const { root: at, owner } = held
  // What is asked now has an ending of its own, and nothing to do with a Close before it; only a try again is of the turn before.
  if (text !== RETRY) mem.ending = mem.closing = null
  try {
    const run = await readRun($, at)
    // Stop, pressed at any moment before this one, holds; so does another session that took the run up since.
    if (isOver() || !isLive(run) || run.owner !== owner) return
    if (await submit($, text)) return
  } catch {
    // It did not go in either.
  }
  if (!isOver()) await endRun($, NOT_STARTED, { base: { why: 'its prompt did not go in.' } })
}

/** Looks at the session a moment after it went quiet: a finished agent's news may start one more turn. */
export function wake($: any): void {
  mem.actTimer?.cancel()
  mem.actTimer = $.clock.after(SETTLE_MS, () => void act($).catch(() => undefined))
}

/** What is due, done from a timer and only while the session is idle: its next idle comes back here. */
async function act($: any): Promise<void> {
  const now = await $.clock.now()
  if (mem.acting !== null && now - mem.acting.since >= STEP_MS) giveUp()
  const { state } = await $.session.info()
  const isNoteDue = mem.wish === null && mem.writing?.isDue === true && now >= mem.restsUntil
  if (mem.acting !== null || mem.isTurnLive || (mem.wish === null && mem.ended === null && !isNoteDue)) return
  // A Resume waits for nothing: whatever is in its way is said. So does a Hand off.
  if ((state ?? mem.doing).status !== 'idle' && mem.wish?.kind !== 'resume' && mem.wish?.kind !== 'handoff' && !isNoteDue) return
  // What runs on in the background starts a turn as it ends, and that one is judged; beat looks again.
  if (mem.wish === null && !isNoteDue && mem.ended !== null && now < Math.max(mem.ended.dueAt, mem.restsUntil)) return
  const step: Step = { since: now, isOver: false, isStart: mem.wish !== null || isNoteDue }
  mem.acting = step
  try {
    if (mem.wish !== null) {
      const due = mem.wish
      mem.wish = null
      await keepPick($, null).catch(() => undefined)
      const isPressed = due === mem.pressedWish
      mem.pressedWish = null
      mem.refusedNow = null
      await grant($, due, step).catch((error: unknown) => {
        if (step.isOver) return
        const why = refusedBy(error)
        if (due.kind === 'resume') notResumed($, why)
        else if (due.kind === 'handoff') dropPress($, why)
        else if (due.kind === 'new') say($, notDone('New session not started', why))
        else notStarted($, why, 'isAuto' in due ? 'goOn' : 'follows' in due ? 'follows' : 'press')
      })
      const refused = mem.refusedNow as typeof mem.refusedNow | { here: Parted; there: Worded }
      if (isPressed && refused !== null && !step.isOver) await showRefused($, refused.here)
      // Something may have come in the way since the line was taken.
      if (due.kind === 'start' && refused !== null) await recordRefusal($, await currentRoot($), due.plan, refused.there)
    } else if (isNoteDue) {
      await goOnFromNote($, step).catch((error: unknown) => step.isOver || dropPress($, refusedBy(error)))
    } else if (mem.ended !== null) {
      const due = mem.ended
      mem.ended = null
      await judge($, due, step)
      later($, () => keepKnown($))
      if (step.isOver) return
      // The run goes on by itself, or it left a note that nobody takes up; a stop has shown its own row, which says how it goes on, but for yours.
      const now = held === null ? null : await readRun($, held.root).catch(() => null)
      const isOn = isLive(now) || (now?.state === 'stopped' && now.kind !== 'owner')
      if (due.isJudged && !isAutoWish() && !isOn) await showPrompt($, due.answer, true).catch(() => undefined)
    }
  } finally {
    for (const words of saidAfter.splice(0)) say($, words)
    for (const words of subsAfter.splice(0)) saySub($, words)
    if (!step.isOver) {
      mem.acting = null
      if (mem.wish === null) await dropStarting($).catch(() => undefined)
      // What came in meanwhile is due now.
      if (mem.wish !== null || mem.ended !== null || mem.writing?.isDue) wake($)
    }
  }
}

type Spent = Pick<CockpitRun['sessions'][number], 'tokens' | 'usd' | 'agents'>

/** What the session has used: the record keeps it for each session of a run. */
async function spentNow($: any, figures: any): Promise<Spent> {
  const { input, output } = tokensFrom(await getTokens($))
  const usd = figures?.cost?.usd
  const { count, total } = agentTotals(await agentsNow($))
  return {
    ...(input + output > 0 ? { tokens: input + output } : {}),
    ...(typeof usd === 'number' ? { usd } : {}),
    ...(count > 0 ? { agents: { count, input: total.input, output: total.output } } : {}),
  }
}

/** How much of a failed turn's words its ending keeps. */
const ENDING_TEXT = 200

const withSpent = (run: CockpitRun, spent: Spent): CockpitRun => ({
  ...run,
  sessions: run.sessions.map((one, index) => (index === run.sessions.length - 1 ? { ...one, ...spent } : one)),
})

/** How a plan stands, but for its line ends and blanks: what the cockpit takes up by itself it takes up only from where the last turn left it. */
export const stoodOf = (text: string): string => keyName(text.replace(/\s+/g, ' ').trim())

/** A main turn of the run ended and the session is idle: what decides the next step, and its answer carried out. */
async function judge($: any, due: Ended, step: Step): Promise<void> {
  const turn = mem.turnsBegun
  // A turn that has begun meanwhile is judged in this one's place.
  const isOver = () => step.isOver || mem.turnsBegun !== turn
  // How the run ends should this fail for good: as was decided, when that was an end.
  const failing: Failing = { why: NOT_STARTED, ending: { isOver } }
  try {
    await judgeTurn($, due, step, isOver, failing)
  } catch (error) {
    const { why: end, ending } = failing
    if (!isOver()) await oweEnd($, end, end === NOT_STARTED ? { ...ending, base: { ...ending.base, why: causeOf(error) } } : ending)
  }
}

type Failing = { why: End; ending: Ending }

/** Whether the context is at 95 % of the window or over: only there does a failed turn's StopFailure decide. */
export async function isNearlyFull($: any): Promise<boolean> {
  const { tokens, window } = (await $.session.usage().catch(() => null))?.context ?? {}
  return typeof tokens === 'number' && typeof window === 'number' && tokens >= window * FULL
}

/** What a hand-off of the run's session leaves: what its note lacks, null when that cannot be told, whether a file was written, and whose the uncommitted ones are. */
type Left = { gaps: NoteGap[] | null; hasWritten: boolean; files: { ours: string[]; unknown: string[] } }

/** Reads what the run's session leaves as it hands off. */
async function leftAt($: any, at: string, run: CockpitRun, plan: PlanAt & { note: string }): Promise<Left> {
  const { ownerFiles } = run
  const mine = changedIn(at)
  const before = [...(run.cutFiles?.ours ?? []), ...leftBefore.filter(path => !isPathIn(path, ownerFiles))]
  const [text, copy, changes] = await Promise.all([$.fs.read(`${at}/${plan.note}`), $.vcs.detect({ path: at }), ownerFilesAt($, at, plan.path, [...ownerFiles, ...mine, ...before])])
  const startedAt = run.sessions[run.sessions.length - 1]?.startedAt ?? 0
  const isWork = (path: string) => path !== plan.path && path !== plan.note && !isPathIn(path, ownerFiles)
  // What a command wrote says so by its time alone.
  const isNew = (path: string): Promise<boolean> => $.fs.stat(`${at}/${path}`).then((one: any) => one.mtimeMs > startedAt, () => false)
  const rest = (changes ?? []).filter(isWork)
  return {
    gaps: isUnread(copy) ? null : noteLacks(text, { root: at, branch: copy === null ? undefined : copy.branch, head: copy?.revision ?? null, note: plan.note, plan: plan.path, planText: plan.text, changes, ownerFiles }),
    hasWritten: mine.some(isWork) || (await Promise.all(rest.map(isNew))).some(Boolean),
    files: groupFiles(rest, { ownerFiles, written: mine, before }),
  }
}
const LEFT_UNREAD: Left = { gaps: null, hasWritten: true, files: { ours: [], unknown: [] } }

async function judgeTurn($: any, { reason, answer, stopReason, failure: heard }: Ended, taken: Step, isOver: () => boolean, failing: Failing): Promise<void> {
  if (held === null) return
  const { root: at, owner } = held
  const run = await readRun($, at)
  if (run === null || run.owner !== owner) return letGo($)
  if (run.state === 'finished') return
  const plan = await planSoon($, at, run.plan)
  const figures = await $.session.usage().catch(() => null)
  const { tokens, window } = figures?.context ?? {}
  const copy = await $.vcs.detect({ path: at }).catch(() => null)
  const stuck = plan === null ? null : stuckOf(plan.plan.phases)
  const seen = {
    reason,
    answer,
    isPlanRead: plan !== null,
    hasReport: plan?.isReported ?? false,
    isClosed: plan !== null && plan.plan.closed !== null,
    limit: fullLimit(limitsFrom(figures), await $.clock.now()),
    isContextFull: typeof tokens === 'number' && tokens >= window * FULL,
    stopReason,
    failure: heard,
    isNoteFresh: (plan?.noteMtimeMs ?? 0) > (run.sessions[run.sessions.length - 1]?.startedAt ?? 0),
    isMoved: (await currentRoot($)) !== at,
    branch: plan === null || copy === null || isUnread(copy) ? null : { on: copy.branch, plan: plan.plan.branch, isDefault: isOnDefault(copy) },
    phasesDone: plan?.phasesDone ?? run.phasesDone,
    isBuilt: plan !== null && currentPhase(plan.plan.phases) === 'built',
    // The phases left all wait for items: a fresh session could build nothing.
    stuck: stuck === null ? null : stuckWords(stuck),
    head: typeof copy?.revision === 'string' ? copy.revision : run.head,
    isCut: (await handoffNow($)).cut === true,
    phase: plan === null ? null : (buildingPhases(plan.plan.phases).at(-1) ?? null),
    carriesOn: await isSwitchOn($, 'carryOn'),
  }
  // With no reading of Git the run goes on as it would with a whole note.
  const leaves = reason === 'answer' && isEnding(answer) && seen.isNoteFresh && plan !== null && plan.note !== null ? ((await within($, leftAt($, at, run, { ...plan, note: plan.note }), LIST_MS).catch(() => null)) ?? LEFT_UNREAD) : LEFT_UNREAD
  const gaps = reason === 'answer' && isEnding(answer) && asksAbove(answer) ? [...(leaves.gaps ?? []), ASKED_GAP] : leaves.gaps
  const spent = await spentNow($, figures)
  // A turn that ended in no answer leaves its ending as it came.
  const failed = reason === 'answer' ? {} : { ending: { reason, text: String(withoutControls(answer)).slice(0, ENDING_TEXT), limits: limitsFrom(figures).map(({ kind, percent }) => ({ kind, percent })) } }
  let cutFiles: Pick<CockpitRun, 'cutFiles'> = {}
  // One that could not be read says nothing: what an earlier turn left counts no more.
  const stood = plan === null ? undefined : stoodOf(plan.text)
  const keep = (now: CockpitRun): CockpitRun => withoutUnset({ ...turnOver(withSpent(now, spent)), ...failed, ...cutFiles, stood })
  if (isOver()) return
  // A stopped run stays stopped, unless its last turn brought the report, or closed its plan.
  if (run.state === 'stopped' && !seen.hasReport && !seen.isClosed) {
    await changeRun($, at, now => (now !== null && now.owner === owner && !isOver() ? keep(now) : undefined), PATIENT_WAITS).catch(() => undefined)
    if (!isOver()) await keepLeft($, at, owner, LIST_MS, PATIENT_WAITS).catch(() => undefined)
    return
  }
  // A turn that answers the owner's own prompt is never nudged: the run waits for them.
  const step = decide(run, { ...seen, lacks: runLacks(gaps), hasWritten: leaves.hasWritten, isOwnerTurn: mem.hasOwnerTyped })
  // A progress stop that counted sessions, one for a lacking note and one with nothing left to build follow a hand-off as a relay does; the record keeps the most phases seen done.
  // So does one that left its commits on the default branch; after one on another branch than the plan's nobody knows where they are.
  const isHandedOff = step.act === 'relay' || (step.act === 'stop' && (step.kind === 'note' || step.kind === 'stuck' || step.why === 'default' || (step.kind === 'progress' && step.why !== undefined)))
  if (isHandedOff && isInside(run, seen)) cutFiles = { cutFiles: { phase: seen.isBuilt ? null : seen.phase, ...leaves.files } }
  const base = isHandedOff ? { phasesDone: Math.max(run.phasesDone, seen.phasesDone), head: seen.head } : {}
  failing.ending = { isOver, keep, base, choices: plan === null ? 0 : choicesOf(plan.text).length, isCut: reason === 'aborted' }

  if (step.act === 'over') {
    await dropOver($, at, oversOf([plan!]), { isEnded: true })
    return
  }
  if (step.act === 'stop' || step.act === 'finish') {
    mem.hasOwnerTyped = false
    failing.why = step as End
    return endRun($, failing.why, failing.ending)
  }
  // Stop, pressed since the record was read, holds.
  const next = await changeRun(
    $,
    at,
    (now, time) => {
      if (isOver() || now === null || now.owner !== owner || now.state === 'stopped') return undefined
      const { waitingFor, ...rest } = keep(now)
      const running: CockpitRun = { ...rest, state: 'running' }
      if (step.act !== 'relay') return advance(running, step, time, { why: heard })
      return withoutUnset({ ...running, ...base, ...relayed(running, step), stampedAt: time })
    },
    PATIENT_WAITS,
  )
  if (isOver() || !isLive(next) || next.owner !== owner) return
  mem.hasOwnerTyped = false
  if (step.act === 'retry') retryIn($, owner, step.wait, await $.clock.now())
  await showRun($, next)
  if (isOver()) return
  if (step.act === 'nudge') await drive($, mem.left.length === 0 ? NUDGE : waitingNudge(workWords(mem.left)), isOver)
  if (step.act === 'mend') await drive($, mendPrompt(plan!.note!, gaps!), isOver)
  if (step.act === 'relay') {
    // Once the conversation is cleared the next session joins, whatever the owner typed into it.
    const isOn = await nextSession($, () => taken.isOver, {
      at,
      from: next,
      note: plan?.note ?? null,
      join: (now, time, session) => advance(now, step, time, { session, ...base }),
      putBack: (now, time, why) => advance(now, NOT_STARTED, time, { ...base, why }),
      words: () => statusText({ state: 'stopped', kind: 'cockpit' } as CockpitRun, 0, 0),
    })
    if (!isOn) await endRun($, NOT_STARTED, { isOver, base: { why: notCleared().why } })
  }
}

export function retryIn($: any, owner: string, wait: number, now: number): void {
  cancelRetry()
  mem.retryAt = now + wait
  mem.retryTimer = $.clock.after(wait, () => void retry($, owner).catch(() => undefined))
}

/** Tries again after an API error, unless something else ran or the run was stopped meanwhile. */
async function retry($: any, owner: string): Promise<void> {
  cancelRetry()
  const turn = mem.turnsBegun
  if (held !== null && held.owner === owner && !mem.isTurnLive) {
    if (!(await isSwitchOn($, 'carryOn'))) return endRun($, { act: 'stop', kind: 'error', why: 'alone' }, { isOver: () => mem.turnsBegun !== turn })
    acted($, 'carryOn')
    await drive($, RETRY, () => mem.turnsBegun !== turn)
  }
  await showLive($)
}

type Next = {
  at: string
  /** The record the prompt is made of, and the plan's note. */
  from: CockpitRun
  note: string | null
  /** Writes the new session into the record this one holds. */
  join: (run: CockpitRun, now: number, session: string) => CockpitRun
  /** The stop a Go on took up, which it leaves when the run is stopped meanwhile. */
  undone?: CockpitRun
  /** What the record becomes when the disk will not take the join, and what the owner is told then, each given why. */
  putBack: (run: CockpitRun, now: number, why: string) => CockpitRun | null
  words: (why: Worded) => string
  /** A stop judged clean at Go on: its session is told of no early end. */
  isClean?: boolean
}

/** What a Go on that started nothing leaves of the stop `before`: that stop, or yours made meanwhile, which keeps its sessions, head and files. */
export function stopKept(now: CockpitRun, before: CockpitRun, time: number): CockpitRun {
  return now.state === 'stopped' && now.kind === 'owner' ? ownerStop(before, time) : before
}

/** A stopped run, stopped by you: the list of its session's files stays its own. */
export const ownerStop = (run: CockpitRun, time: number): CockpitRun => ({ ...advance(run, { act: 'stop', kind: 'owner' }, time), ...(run.leftFiles === undefined ? {} : { leftFiles: run.leftFiles }) })

/**
 * The branch that a run's plan is to get before a file changes (work-folder.md,
 * "Start a build"): a plan in git with no branch and nothing built. With
 * something built only where that stands on the default branch, `built`, for no
 * session would go on there but by the owner's line in the plan. Else none.
 * `branch`: the one that Git has for its piece already.
 */
async function branchToMake($: any, at: string, run: CockpitRun): Promise<[own: { piece: string; branch: string | null } | null, built?: { on: string; before: string | null }]> {
  const plan = run.head === null ? null : await planText($, `${at}/${run.plan}`)
  if (plan === null || plan.branch !== null) return [null]
  const piece = pieceName(run.plan)
  const common = await commonOf($, at)
  const own = { piece, branch: common === null ? null : await branchFor($, common, piece, await onConfig($, common)) }
  if (!plan.marked) return [own]
  const copy = await $.vcs.detect({ path: at }).catch(() => null)
  return isOnDefault(copy) ? [own, { on: copy.branch, before: run.stray?.before ?? null }] : [null]
}

/** Clears the conversation and starts the run's next session in it. False when the conversation could not be cleared. */
export async function nextSession($: any, isOver: () => boolean, { at, from, note, join, undone, putBack, words, isClean = false }: Next): Promise<boolean> {
  const left = await $.session.id()
  isRunsClear = held?.root === at && held.plan === from.plan
  mem.joining = { root: at, owner: left }
  const session = await clearConversation($).finally(() => (isRunsClear = false))
  if (isOver() || session === null) {
    mem.joining = null
    return isOver()
  }
  // Stopped or dismissed while the conversation was cleared, the run stays so and nothing starts in this one.
  let run: CockpitRun | null
  try {
    run = await changeRun(
      $,
      at,
      (now, time) => {
        if (now === null || now.owner !== left) return undefined
        return isLive(now) ? join(now, time, session) : undone === undefined ? turnOver(now) : stopKept(now, undone, time)
      },
      PATIENT_WAITS,
    )
  } catch (error) {
    const since = await $.clock.now()
    const not = refusedBy(error)
    // The record keeps the reason alone.
    const why = `${reasonOf(not)}.`
    owe($, at, left, since, (run, now) => putBack(run, now, why))
    letGo($)
    await tellOwner($, words(refusalText(not)), at, from.plan)
    // A run put back as it was keeps the list it had; one that stops here gets its own.
    if (undone === undefined && putBack(from, since, why) !== null) await listOwed($, at, left, from.plan)
    await showRunRow($).catch(() => undefined)
    return true
  } finally {
    mem.joining = null
  }
  if (!isLive(run) || run.owner !== session) {
    await keepLeft($, at, left, LIST_MS, PATIENT_WAITS).catch(() => undefined)
    letGo($)
    await showRunRow($).catch(() => undefined)
    return true
  }
  follow($, at, session, run.plan, from.state === 'stopped' ? from : null)
  await showRun($, run)
  // The clear took them along.
  for (const words of subsAgain.splice(0)) say($, words)
  const approvals = await approvedAt($, at, from.plan).catch(() => null)
  const [branch, built = null] = await branchToMake($, at, from)
  const isBehind = (await planNow($, at, from.plan).catch(() => null))?.plan.gates.some(one => one.isBehind) ?? false
  const defers = await isSwitchOn($, 'defer')
  // Before it goes in: its first step may come before this does.
  await heardDefer($, defers)
  await drive($, freshPrompt(from, note, isClean, approvals, branch, built, skillsOf($), defers, stayingWork().map(one => one.id), isBehind))
  later($, () => recordOwn($, at, from.plan))
  return true
}
