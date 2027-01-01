// Where the cockpit stands: the pane, the card above the input, or neither, and never two of them.

import type { CockpitContext, CockpitDeferred, CockpitOptions, CockpitSnapshot, CockpitView } from '../../types'
import { deferredCount } from './deferred.mjs'
import { windowLabel } from './meter.mjs'
import { pieceName } from './model.mjs'
import { repoFrom } from './repo.mjs'
import { BUDGET, CARDS, ESCAPE_FOCUS, HIDEABLE, budgetFrom, escapeStep, handoffLines, isShare, optionsFrom, stepBudget } from './settings.mjs'
import type { CardKey, Switch } from './settings.mjs'
import { changeKept, settingsPath } from './storage'
import type { Values } from './storage'
import { glanceOf } from './status.mjs'
import type { GlanceFacts } from './status.mjs'
import { isFramed } from './strip.mjs'
import { getView, putView, putSeat, putCovered, putPlan, getSnapshot, getOptions, getContext, getUsage, getWaiting, getAccount, getEngine, getRepo, putRepo, getMinute, getHand, getRun, getClosing, putList, getLandings, getSending, getDeferred, getPicking, putPicking, getDesigning, putDesigning, NO_DESIGNING } from './state'
import { pressRun } from './ask'
import { budgetNow } from './budget'
import { areDesignsOpen, askDeferred } from './deferred'
import { hasHandButton, onHand } from './handoff'
import { landingsDrawn, pressOnce, pressing } from './land'
import { BUSY_WAITS, COLUMNS, COMMAND, NOT_LOOKED, PANE, SETTLE_MS, mem } from './memory'
import { lostRunOf, readFiles } from './plans'
import { changeCockpit, loadOptions, same, showActed, showOptions } from './project'
import { readRepo } from './repo'
import { drawnNote, leaveList, openList, pressHandoff, sayWaiting, shelfNow, showList } from './resume'
import type { Resumed, Shelf } from './resume'
import { factsNow, recordsFrom } from './run'
import { OPENED, say, whyNot } from './start'
import { readWorktree } from './subs'
import { checkSession, isPlaced, later, readAll, refreshNow } from './waits'

type Seat = 'closed' | 'card' | 'pane'
export let seat: Seat = 'closed'
/** While the pane takes the whole window: `hadKeys` once it was drawn with them, for one that loses them again was left. */
export let whole: { hadKeys: boolean } | null = null
/** What the band above the input said of the room for a card as it was last drawn; null before that. */
export let band: { columns: number; maxRows: number; isCollapsed: boolean } | null = null
/** The terminal, as the band or a typed command last told it; null before that. */
export type Terminal = { isFullscreen: boolean; columns: number }

let seatNo = 0
/** How wide the terminal was when the pane was last asked for in the card's place, by its step (`widthStep`). */
let askedStep = 0
/** The line under the input as it would read now, for wherever no row of the cockpit says the same. */
let line: string | undefined
/** What the card would say in its last row, of a run, a landing or a wait: without a frame it has no such row, and the line says it. */
let reason: string | undefined
let isLineUp = true

/** The whole view is no wider: longer rows are read no better. */
export const WHOLE_COLUMNS = 80
/** From so many columns on a terminal docks a pane that its owner asked for, from the second on one that nobody did. */
const DOCKS = [110, 144]
const widthStep = (): number => (mem.room?.isFullscreen ? DOCKS.filter(one => mem.room!.columns >= one).length : 0)
/** Whether a pane can stand beside the chat here: one does, or there is the width for it. Untold, it is taken for one. */
export const docks = (): boolean => (seat === 'pane' && whole === null) || mem.room === null || widthStep() > 0
/** The band keeps the keys until its card has gone, and a pane that is asked for meanwhile stands without them. */
const CARD_GOES_MS = 60

/** Takes the seat, and draws what hangs on it. */
export async function sit($: any, to: Seat): Promise<void> {
  const from = seat
  seat = to
  mem.isSeatDue = false
  if (to === 'card') askedStep = widthStep()
  drawLine($)
  seatNo += 1
  await putSeat($, () => seatNo)
  if (to === 'card' && from === 'closed') await cameUp($)
}

/** Something of the cockpit has come into sight: it is read in full at once, not at the next look. */
async function cameUp($: any): Promise<void> {
  mem.wasPlaced = true
  // It stands, whatever the session's name says: the next look asks for that again.
  await checkSession($).catch(() => undefined)
  later($, () => readAll($))
}

export function setLine($: any, text: string | undefined): void {
  line = text
  drawLine($)
}

/** The line stands while nothing of the cockpit does, and beside what has no row for its reason: a card without a frame, a pane without Plans. */
export function drawLine($: any): void {
  isLineUp = needsLine()
  // That a start waits for its mode the line alone says in whole.
  const isCards = seat === 'card' && band !== null && !band.isCollapsed && mem.modeWait === null
  $.ui.status(isLineUp ? ((isCards ? reason : undefined) ?? line) : undefined)
}

/** Each drawing of the card: its reason goes to the line. What is only to be picked up, a note, a design or a deferred item, is none. */
const REASONS = ['run', 'land', 'wait', 'need', 'bad']
export function heardReason($: any, below: { icon: string; words: string } | null): void {
  const now = below !== null && REASONS.includes(below.icon) ? below.words : undefined
  if (now === reason) return
  reason = now
  if (isLineUp) drawLine($)
}
const needsLine = (): boolean => (seat === 'pane' ? mem.arePlansHidden : seat === 'closed' || band === null || band.isCollapsed || !isFramed(band))

type Opened = { isPlaced: boolean; reason?: string }
async function openPane($: any, how: Record<string, unknown>): Promise<Opened> {
  const opened = await $.ui.open({ id: PANE, title: 'dforge', columns: COLUMNS, ...how })
  if (opened.isPlaced) await cameUp($)
  return opened
}

/** The pane beside the chat. One that the host holds back in a terminal is closed again, or it would come up beside the card by itself, and the card stands. */
export async function openDock($: any, isAsked: boolean): Promise<Opened> {
  const opened = await openPane($, isAsked ? { focus: true } : {}).catch((error: unknown): Opened => {
    if (!mem.isTerminal) throw error
    return { isPlaced: false, reason: whyNot(error) }
  })
  if (opened.isPlaced) await sit($, 'pane')
  else if (mem.isTerminal) {
    await $.ui.close({ id: PANE }).catch(() => undefined)
    await sit($, 'card')
  }
  return opened
}

/** The pane over the whole window, from which Escape leads back to where it ordinarily stands: the host puts it back in its dock, and where it has none the pane closes for the card. */
export async function openWhole($: any): Promise<Opened> {
  const from = seat
  const how = { focus: true, placement: 'full', ...(!mem.isTerminal || docks() ? {} : { closeOnEscape: true }) }
  if (!mem.isTerminal) return openPane($, how)
  await putCovered($, () => null)
  whole ??= { hadKeys: false }
  if (from !== 'pane') await sit($, 'pane')
  if (from === 'card') await $.clock.sleep(CARD_GOES_MS)
  let opened: Opened = await openPane($, how)
  if (from === 'card' && opened.isPlaced && !(await hasKeys($))) {
    await $.clock.sleep(CARD_GOES_MS)
    opened = await openPane($, how)
  }
  if (!opened.isPlaced) {
    whole = null
    await $.ui.close({ id: PANE }).catch(() => undefined)
    await sit($, 'card')
  }
  return opened
}
async function hasKeys($: any): Promise<boolean> {
  return (await $.ui.panes()).some((pane: any) => pane.id === PANE && pane.isFocused)
}

/** The cockpit for what its owner asked to see: beside the chat where a pane can stand, else, and from a press on the card, over the whole window. */
export async function openAsked($: any, inWhole = false): Promise<Opened> {
  if (mem.isTerminal && (inWhole || whole !== null || !docks())) return openWhole($)
  const opened = await openDock($, true)
  return opened.isPlaced || !mem.isTerminal ? opened : openWhole($)
}

/** The pane is gone, for the card or for nothing: what stood in it is not come back to. */
export async function standAside($: any, to: 'card' | 'closed'): Promise<void> {
  whole = null
  await putView($, () => 'cards' as const)
  await putPicking($, () => null)
  await putDesigning($, () => NO_DESIGNING)
  await putList($, () => null)
  await sit($, to)
}

/** Ends the whole view ahead of what a press there set going, a prompt or a clear: the conversation is what its owner wants to see then. */
export async function closeWhole($: any): Promise<void> {
  if (whole === null) return
  whole = null
  await $.ui.close({ id: PANE }).catch(() => undefined)
  await standAside($, 'card')
  if (widthStep() > 0) await openDock($, false)
}

/** The start's own choice, once the band has said what the terminal is: the pane where the host places one unasked, else the card, or neither where the settings say so. */
export async function takeSeat($: any): Promise<void> {
  if (!mem.isSeatDue) return
  mem.isSeatDue = false
  const { openAtStart } = await getOptions($).catch(() => optionsFrom(mem.settings.value ?? {}) as CockpitOptions)
  // What stood before a clear still stands, and what is read here may take its time: the owner may have opened it meanwhile.
  if (whole === null && seat !== 'card') {
    const isUp = await isPlaced($)
    if (await opensAtStart($, openAtStart)) {
      await cameByItself($, isUp)
      await (isUp || mem.room === null || widthStep() > 0 ? openDock($, false) : sit($, 'card'))
    }
    else if (isUp !== (seat === 'pane')) await sit($, isUp ? 'pane' : 'closed')
  }
  $.clock.after(SETTLE_MS, () => void sayWaiting($, openAtStart === 'with-plan').catch(() => undefined))
}

/** Each drawing of the band: how the terminal stands, and what follows from it. */
export function heardBand($: any, { props, viewport }: any): void {
  band = { columns: props.bodyColumns, maxRows: props.maxRows, isCollapsed: props.isCollapsed }
  // Beside a docked pane it is the chat's width that a drawing names.
  if (seat !== 'pane' || whole !== null) mem.room = { isFullscreen: viewport?.isFullscreen === true, columns: viewport?.columns ?? props.bodyColumns }
  if (mem.isSeatDue) return later($, () => takeSeat($))
  const step = widthStep()
  if (seat === 'card' && step > askedStep) later($, () => (seat === 'card' ? openDock($, false) : Promise.resolve()))
  if (seat === 'card') askedStep = step
  if (needsLine() !== isLineUp) drawLine($)
}

/** Each drawing of the pane: one that the host took out of its dock gives way to the card, and so does a whole view whose owner typed or pressed Escape. */
export function heardPane($: any, { surface, props, viewport }: any): void {
  if (surface !== 'terminal' || !mem.isTerminal || seat !== 'pane') return
  const isInline = props.placement === 'inline'
  if (whole === null) {
    if (isInline) later($, () => (seat === 'pane' && whole === null ? giveWay($, viewport) : Promise.resolve()))
  } else if (props.isFocused) whole.hadKeys = true
  else if (whole.hadKeys) later($, () => (whole?.hadKeys !== true ? Promise.resolve() : isInline ? giveWay($, viewport) : leaveWhole($)))
}

/** The pane closes for the card. */
async function giveWay($: any, viewport: any): Promise<void> {
  whole = null
  mem.room = { isFullscreen: viewport?.isFullscreen === true, columns: viewport?.columns ?? 0 }
  await $.ui.close({ id: PANE }).catch(() => undefined)
  await standAside($, 'card')
}

/** The host has put the pane back in its dock, with what it showed. */
async function leaveWhole($: any): Promise<void> {
  whole = null
  await sit($, 'pane')
}

/** What the card says, from what the cockpit has read, and the note or step that its Resume sends. */
export async function glanceNow($: any): Promise<{ facts: GlanceFacts; shelf: Shelf }> {
  const [snapshot, shown, shelf, options, context, account, engine, usage, hand, shownRun, waiting, landings, closes, pressed, groups, repo, now] = await Promise.all([
    getSnapshot($),
    factsNow($),
    shelfNow($),
    getOptions($),
    getContext($),
    getAccount($),
    getEngine($),
    getUsage($),
    getHand($),
    getRun($),
    getWaiting($),
    getLandings($),
    getClosing($),
    getSending($),
    getDeferred($),
    getRepo($),
    getMinute($),
  ])
  const piece = shown === null ? null : pieceName(shown.path)
  const words = (group: CockpitDeferred) => group.items.map(one => one.what)
  const facts: GlanceFacts = {
    shown: shown === null || shelf.isList ? null : { ...shown, ...drawnNote(shelf), deferred: deferredCount(groups, piece), noteEnd: shelf.noteEnd },
    fails: snapshot === null ? 'reading' : null,
    lostRun: lostRunOf(shownRun, snapshot),
    hand: hand.words === null && !hand.isWriting && hand.lacks === null ? null : { ...hand, hasButton: hasHandButton(hand, shownRun) },
    waiting,
    next: shelf.next,
    notes: shelf.notes,
    items: groups.filter(one => one.piece === piece).flatMap(words),
    left: groups.flatMap(words),
    landings: landingsDrawn({ landings, closes, sending: pressing.has('send') ? pressed : null, shown: snapshot?.shown?.path ?? null }),
    deferred: deferredCount(groups, piece),
    designs: snapshot?.designs.length ?? 0,
    account,
    engine,
    limits: usage.limits,
    hasReply: usage.hasReply,
    showLimits: options.limits,
    context,
    ...(context === null ? {} : { budget: handoffLines(options.budget, context.window).first }),
    repo: repo?.repo ?? null,
    hidden: options.hidden,
    now,
  }
  return { facts, shelf }
}

/** A plan that cannot be told costs its own line alone, as it costs the pane its card. */
export function glanceOrBroken(facts: GlanceFacts) {
  try {
    return glanceOf(facts)
  } catch {
    return glanceOf({ ...facts, shown: null, fails: 'broken' })
  }
}

async function holdsDraft($: any): Promise<boolean> {
  return ((await $.prompt.read().catch(() => null))?.text ?? '').trim() !== ''
}

/** The card's one button, which does what the pane's does; what takes more than a press opens the whole view. */
export async function pressCard($: any, label: string, due: Resumed | undefined): Promise<void> {
  if (label === 'Resume') return pressHandoff($, label, due)
  if (label === 'Hand off') return onHand($)
  // With words in the input the host gives no whole window but some rows over it, which would hide the most of what is asked.
  if (label !== 'Stop' && mem.room?.isFullscreen === true && (await holdsDraft($))) return say($, 'Cockpit not opened: the input holds text you have not sent. Send or clear it first.')
  if (label === 'Auto run' || label === 'Go on' || label === 'Stop') return pressRun($, label, true)
  if (label === 'Open') {
    await showView($, 'cards')
    return void (await openWhole($))
  }
  const said = await (label === 'Deferred' ? askDeferred($, true) : openList($, true))
  if (said !== OPENED) say($, said)
}

/** Whether the pane is to open by itself. The one reading made while it is closed: is there a plan to show? Where nobody can tell, it opens. */
export async function opensAtStart($: any, openAtStart: CockpitOptions['openAtStart']): Promise<boolean> {
  if (openAtStart !== 'with-plan') return openAtStart === 'always'
  await readFiles($, true).catch(() => undefined)
  return getSnapshot($).then(one => (one?.plans.length ?? 0) > 0, () => true)
}

/** When the pane or the card last came up by itself, until its owner does anything here; and whether they have since this process began. */
let cameUpAt: number | null = null
let hasActed = false
/** In a terminal, how long after that a command is one that was typed before. */
const UNSEEN_MS = 3000
export const actsHere = (): void => {
  hasActed = true
  cameUpAt = null
}
/** `wasUp`: it stood before, and its owner has seen it. */
export async function cameByItself($: any, wasUp: boolean): Promise<void> {
  if (!wasUp && (mem.isTerminal || !hasActed)) cameUpAt = await $.clock.now()
}
/** Whether the command at work asks for what has just come up, and does not mean to close it: asked as it would close it, for the start goes on beside the command. A session of the app begins with its owner's first input: that one was typed before, however long the start took. */
export async function isUnseen($: any): Promise<boolean> {
  return cameUpAt !== null && (!mem.isTerminal || (await $.clock.now()) - cameUpAt < UNSEEN_MS)
}

/** The app's window can join after the session's start: the pane opens then as it would have, once, and not where its owner has closed it. */
export async function appJoined($: any): Promise<void> {
  if (mem.isTerminal || mem.hasAppJoined) return
  mem.hasAppJoined = true
  if (mem.isClosedByOwner || (await isPlaced($))) return
  await loadOptions($).catch(() => undefined)
  if (!(await opensAtStart($, (await getOptions($)).openAtStart))) return
  await cameByItself($, false)
  await openDock($, false)
}

/** The open plans, and the shown one's place among them. */
export function shownAt(snapshot: CockpitSnapshot | null): { index: number; list: string[] } {
  const list = snapshot?.plans ?? []
  return { index: Math.max(0, list.indexOf(snapshot?.shown?.path ?? '')), list }
}

/** The next plan, remembered for the repository. */
async function stepPlan($: any, by: 1 | -1): Promise<void> {
  const { index, list } = shownAt(await getSnapshot($))
  if (list.length < 2) return
  await pickPlan($, list[(index + by + list.length) % list.length]!)
}

/** Shows the plan at `path`, and keeps it as the checkout's own; one that the disk does not take is this session's. */
export async function pickPlan($: any, path: string): Promise<void> {
  const at = mem.root
  await putPlan($, () => path)
  await readFiles($, true)
  void readWorktree($).catch(() => undefined)
  await changeCockpit($, at, (value, name) => ({ ...value, picked: { ...recordsFrom(value.picked), [name]: path } }), [], true).catch(() => undefined)
}

/** The cards of `list` with or without this one, in their fixed order. */
const withCard = (list: readonly CardKey[], key: CardKey, isIn: boolean): CardKey[] => CARDS.filter(one => (one === key ? isIn : list.includes(one)))

/** Folds or unfolds a card as it is drawn here; the others stay as the file has them. */
export async function toggleCollapsed($: any, key: CardKey): Promise<void> {
  const isFolded = !(await getOptions($)).collapsed.includes(key)
  await changeOption($, 'collapsed', ({ collapsed }) => withCard(collapsed, key, isFolded))
  if (key === 'repo' && !isFolded) await reopenRepo($)
}

/** Changes one option in what the settings file holds at that moment: `change` gets the options that stand there, and answers undefined to leave it. */
async function changeOption<K extends keyof CockpitOptions>($: any, key: K, change: (options: CockpitOptions) => CockpitOptions[K] | undefined): Promise<void> {
  await changeSettings($, value => {
    const next = change(optionsFrom(value) as CockpitOptions)
    // What the file holds already needs no write: the card is drawn as it stands there.
    return next === undefined || same(value[key], next) ? undefined : { ...value, [key]: next }
  })
}

export function setOption<K extends keyof CockpitOptions>($: any, key: K, value: CockpitOptions[K]): Promise<void> {
  return changeOption($, key, () => value)
}

/**
 * A press of the owner's on the settings: one that the disk does not take
 * changes nothing drawn, and says so, wherever it was pressed.
 */
async function changeSettings($: any, change: (value: Values) => Values | undefined): Promise<void> {
  try {
    await keepSettings($, change)
  } catch (error) {
    say($, `nothing was changed: ${(error as Error).message} Ask again.`)
    throw error
  }
  await showOptions($)
}

/** Changes the settings in their file, and what is known of them here: one that cannot be read is written anew from that, and with no home folder it is all there is. */
async function keepSettings($: any, change: (value: Values) => Values | undefined): Promise<void> {
  const path = await settingsPath($)
  const held: Values = mem.settings.value ?? (path === null ? await getOptions($) : {})
  mem.settings = { ...NOT_LOOKED, value: path === null ? (change(held) ?? held) : (await changeKept($, path, change, BUSY_WAITS, () => held)).value }
}

/** Unfolds Plans for what the owner asked to see there. That is no press on a setting: where the disk does not take it, it holds in this session alone, and nothing is said. */
export async function unfoldPlans($: any): Promise<void> {
  const drawn = await getOptions($)
  if (!drawn.collapsed.includes('plans')) return
  const unfolded = (value: Values): Values => ({ ...value, collapsed: withCard(optionsFrom(value).collapsed as CardKey[], 'plans', false) })
  await keepSettings($, unfolded).catch(() => void (mem.settings = { ...mem.settings, value: unfolded(mem.settings.value ?? drawn) }))
  await showOptions($)
}

// The terminal keeps one place for whatever the pane draws: a page began where the cards were scrolled to.
export async function showView($: any, view: CockpitView): Promise<void> {
  if (view === 'settings') await loadOptions($).catch(() => undefined)
  await putView($, () => view)
  await $.ui.scroll({ in: PANE, to: 'start' }).catch(() => undefined)
}

export function focus($: any, key: string) {
  return $.ui.focus({ requestId: PANE, key }).catch(() => undefined)
}

/** The settings, the ring on Back: left to the host it stood on a switch, and a second Enter hid a card for every session. */
async function openSettings($: any): Promise<void> {
  await showView($, 'settings')
  await focus($, 'settings-back')
}

/** A page behind the settings, the ring on its Back too. */
export async function openPage($: any, view: 'icons' | 'automatic'): Promise<void> {
  if (view === 'automatic') await showActed($).catch(() => undefined)
  await showView($, view)
  await focus($, 'settings-back')
}

/** Asks before the options are reset, the ring on the button that keeps them. */
export async function askReset($: any): Promise<void> {
  await showView($, 'reset')
  await focus($, 'reset-keep')
}

/** One step back, as Escape goes, the ring on the button that led into what is left. */
export async function stepBack($: any): Promise<void> {
  const view = await getView($)
  const back = escapeStep(view)
  if (view === 'cards' || back === null) return
  await showView($, back)
  await focus($, ESCAPE_FOCUS[view])
}

/** How many plans are open, and whether a list stands in their place: what the header's arrows go by. */
export async function headNow($: any): Promise<{ count: number; isList: boolean }> {
  const [snapshot, picking, designing, { isList }] = await Promise.all([getSnapshot($), getPicking($), getDesigning($), shelfNow($)])
  return { count: shownAt(snapshot).list.length, isList: isList || picking !== null || areDesignsOpen(designing, snapshot) }
}

/** A press on a button of the header or on a page's Back, or on its key in the dock. */
export async function pressHead($: any, label: string): Promise<void> {
  if (label === 'Settings') return openSettings($)
  if (label === 'Refresh') return pressOnce('reread', async () => $.ui.toast(await refreshNow($)))
  if (label === 'Back') return stepBack($)
  if (label === 'Close list') {
    const ring = await leaveList($)
    // One that stands there by itself is no step to take back: it is closed all the same.
    return ring === null ? showList($, false) : focus($, ring)
  }
  // From a list the arrows lead to the plans.
  if ((await headNow($)).isList) return showList($, false)
  return stepPlan($, label === '◂' ? -1 : 1)
}

/** Hides or shows a card as it is drawn here; the others stay as the file has them. */
export async function toggleCardShown($: any, key: CardKey): Promise<void> {
  const isHidden = !(await getOptions($)).hidden.includes(key)
  let isLast = false
  await changeOption($, 'hidden', ({ hidden }) => {
    const next = withCard(hidden, key, isHidden)
    isLast = next.length === HIDEABLE.length
    return isLast ? undefined : next
  })
  if (isLast) await $.ui.toast('Keep one card shown')
  else if (key === 'repo' && !isHidden) await reopenRepo($)
}

// The budget goes a step up or down; at an end it stays and a toast says why. The focus stays on the button.
export function moveBudget($: any, isUp: boolean, key: string): Promise<void> {
  const press = async () => {
    let refused = null as string | null
    const window = (await getContext($))?.window ?? BUDGET.most
    await changeOption($, 'budget', ({ budget }) => {
      const next = stepBudget(budget, isUp, window)
      refused = 'refused' in next ? next.refused : null
      return 'refused' in next ? undefined : next.budget
    })
    if (refused !== null) await $.ui.toast(refused)
    await focus($, key)
  }
  mem.budgetPress = mem.budgetPress.then(press, press)
  return mem.budgetPress
}

/** One that is on or off, turned as it is drawn here, the ring kept on it; which it is now. */
export async function pressSwitch($: any, key: 'limits' | Switch): Promise<boolean> {
  const isOn = !(await getOptions($))[key]
  await setOption($, key, isOn)
  await focus($, `option-${key}`)
  return isOn
}

// Fetching turned on starts a fetch, or waits for Repo and the turn.
export async function pressFetch($: any): Promise<void> {
  const isOn = await pressSwitch($, 'fetch')
  mem.isFetchAsked = isOn
  if (isOn) void readRepo($, true).catch(() => undefined)
}

// Repo shown or unfolded again is read at once, `reading` until the answer comes.
export async function reopenRepo($: any): Promise<void> {
  const before = await getRepo($)
  const session = before?.repo ? null : await $.session.repo().catch(() => null)
  const name = before?.repo?.name ?? (session === null ? null : repoFrom(session, undefined, undefined).repo?.name)
  if (name) await putRepo($, () => ({ repo: { name }, state: 'reading' as const, failed: false }))
  void readRepo($, true).catch(() => undefined)
}

export async function resetOptions($: any): Promise<void> {
  const { hidden, collapsed } = await getOptions($)
  // That it was reset stays there: no profile adds what its old store held.
  await changeSettings($, () => ({ reset: true }))
  mem.isFetchAsked = false
  if (hidden.includes('repo') || collapsed.includes('repo')) await reopenRepo($)
  await keepOptions($)
  await $.ui.toast('Every option is at its default again.')
}

/** From the Reset question to the settings, the ring on what asked it. */
export async function keepOptions($: any): Promise<void> {
  await showView($, 'settings')
  await focus($, 'options-reset')
}

/** `/dforge:cockpit budget <tokens>`: the budget to the token, for every session; with none, what it is. */
export async function askBudget($: any, said: string): Promise<string> {
  const isTold = said !== ''
  const next = budgetFrom(said)
  if (isTold && next === null) return `Budget not changed: it takes ${windowLabel(BUDGET.least)} to ${windowLabel(BUDGET.most)} tokens, as in 300k, or half for half of the window.`
  if (next !== null) await setOption($, 'budget', next)
  const budget = await budgetNow($)
  const words = `The handoff budget is ${budget === BUDGET.half ? 'half of the window' : isShare(budget) ? `${budget}% of the window` : `${windowLabel(budget)} tokens`}`
  return isTold ? `${words}, in every session of yours.` : `${words}. /${COMMAND} budget <tokens> changes it: 300k, 0.5M or half.`
}

/** Where the host compacts, in tokens, when known. */
export const compactionOf = ({ compactAt, window }: CockpitContext): number | null => (typeof compactAt === 'number' && compactAt < window ? compactAt : null)
/** Whether the host compacts before the context reaches `line`. */
export const isCompactedFirst = (context: CockpitContext, line: number): boolean => (compactionOf(context) ?? Infinity) <= line
