// After an auto run's report the cockpit lands the branch by itself.

import type { CockpitLandingStep, CockpitCarried, CockpitOwnLanding, CockpitRun } from '../../types'
import { YOU_STOPPED, alongWords, answersChanged, baseOf, baseWhy, landingStep, coversTip, endOfLanding, isEvidence, isLandingOn, isOnOwners, isStopped, landingNow, landingWords, outcomeOf, seenNow, stamped, toldIn, withLanding } from './landing.mjs'
import { withoutControls } from './meter.mjs'
import { folderKey, isToLand, pieceName, parsePlan, parseReport, placeOf, worktreeFolder } from './model.mjs'
import type { GoodReport, Plan } from './model.mjs'
import { landsFirst, landsNext, landsOff, movedOn, notAnswered, noteBeingWritten, planUnread, reasonOf, refusalText, reportUnread, startDue, stillRuns } from './press.mjs'
import type { FactName, PressFacts, Refusal } from './press.mjs'
import { committedArgs, committedFrom, unreadArgs } from './repo.mjs'
import { closeOf, dueThen, endingOf, isEnding, isPathIn, landingAsk, landingFalse, landingPrompt, theirFiles, waitWords } from './run.mjs'
import type { LandingView } from './view.mjs'
import { getClosing, getCarried, putCarried } from './state'
import { changeLanding, drawLandings, landingAt, landingFile, landingsFolder, liftHalt, mainAt, readLanding, withMain } from './answers'
import type { Live } from './answers'
import { mayPress } from './facts'
import type { Pressed } from './facts'
import { hasShort } from './handoff'
import { submit, wake } from './judge'
import { firstOf, giveMerge, goHome, hasLanded, isTheirs, landsAtHome, ownPlace, sendClose, takeMerge, tellLanded } from './land'
import type { Lands } from './land'
import { COMMAND, MINUTE_MS, SETTLE_MS, SHORT, STEP_MS, WORK_MS, mem } from './memory'
import { currentRoot, isReadable, listPieces, madeAt, plansIn, readBranch, realOf } from './plans'
import { acted, isSwitchOn, same } from './project'
import { changedIn } from './prompt'
import { gitAt } from './remove'
import { readRepo, rulesOf } from './repo'
import { isStarting } from './resume'
import { FAILURE_MS, askDoing, changeRun, held, keepKnown, leftWait, ownerFilesAt, readRun, tellOwner, waitsToo } from './run'
import { landsIn, noLongerFollows, requestTo, say, sayFreed, titleOf } from './start'
import { itemsAt, landingHome, placeWords, planText, withBase, withFreed } from './subs'
import type { BuiltAt } from './subs'
import { atWork, later, staying } from './waits'
import type { Running } from './waits'
import { isBackground } from './worktree'

/** The landing this session carries out, with what this process alone can hold of it. */
export type OwnLanding = CockpitOwnLanding & {
  /** Its session stands at a prompt: where the landing stood before it, what tells the owner after a minute, and what they were told of it. */
  prompted: { view: LandingView; at: number | null; told: string | null; timer: { cancel: () => void } } | null
  /** Since when a step of it is in hand. */
  stepSince: number | null
  /** The parts that its landing lets start, for the answer to a stop that came too late. */
  freed?: string
}

/** That landing where the turns here are its own: its prompt, or its ask, went in last, and what the host begins behind that turn is its too. */
export const landingTurn = (): OwnLanding | null => (mem.ownLanding?.isSent === true && mem.ownLanding.hasPrompt ? mem.ownLanding : null)
/** A prompt goes in: from here on the turns are the landing `own`'s, or no landing's. */
export function promptIsOf(own: OwnLanding | null): void {
  if (own === null && landingTurn() !== null) mem.closing = null
  if (mem.ownLanding !== null) mem.ownLanding.hasPrompt = mem.ownLanding === own
}
/** Why nothing else is begun in this conversation: a landing's prompt is in, and what came of it is not judged yet; null for none. One that only waits ends for whatever begins. */
export const landsHere = (): string | null => (mem.ownLanding?.isSent === true ? refusalText(landsFirst({ title: mem.ownLanding.title, command: hasShort ? SHORT : COMMAND })) : null)
export let landTimer: { cancel: () => void } | null = null
export let landBeat: { cancel: () => void } | null = null
/** How long a landing waits for another one, or for text not sent yet; how often the prompt goes again after the default branch was merged in. */
const LAND_WAIT_MS = 45 * MINUTE_MS
const LAND_AGAIN = 2
/** How long it waits for the checkout it goes into, while that is busy. */
const MAIN_WAIT_MS = 24 * 60 * MINUTE_MS
const bare = (words: string): string => words.trim().replace(/[.:]$/, '')
const notLanded = (why: string): LandingView => ({ state: 'not landed', why: bare(why) })
/** The same for what a session can mend, and the owner's press alone does not. */
const toMend = (why: string): Extract<LandingView, { state: 'not landed' }> => ({ state: 'not landed', why: bare(why), isMendable: true })
/** How one ends: what its file keeps, the reason alone, and what its owner does `next`, where a rule says it. `still`: how long it had waited for it. */
type Ending = { view: LandingView; next?: string }
const endingFor = (why: Refusal | string, still = ''): Ending => (typeof why === 'string' ? { view: notLanded(why) } : { view: (why.isMendable ? toMend : notLanded)(`${bare(why.why)}${still}`), next: landsNext(why) })

const isInMain = (own: Pick<OwnLanding, 'at' | 'mainRoot'>): boolean => folderKey(own.at) === folderKey(own.mainRoot)
/** The checkout that a landing goes into. */
export const homeNow = (own: Pick<OwnLanding, 'mainRoot' | 'home'>): string => own.home ?? own.mainRoot
/** Whether a plan lands in the checkout that built it. */
const isAtHome = (own: Pick<OwnLanding, 'at' | 'mainRoot' | 'home'>): boolean => folderKey(own.at) === folderKey(homeNow(own))
/** Whether a plan lands in a worktree of the owner's which is not the one that built it: the host lets no session of the one change the other. */
export const landsApart = (own: Pick<OwnLanding, 'at' | 'mainRoot' | 'home'>): boolean => !isAtHome(own) && folderKey(homeNow(own)) !== folderKey(own.mainRoot)
/** Where a session stands for this step of a landing: where the plan was built, else in the checkout that it lands in. */
export const standsFor = (step: CockpitLandingStep | null | undefined, at: string, home: string): string => (step === 'branch' || step === 'request' ? at : home)
/** A request that opens from where the plan was built: the checkout of its base has no part in it. */
const isApartRequest = (own: Pick<OwnLanding, 'at' | 'mainRoot' | 'home' | 'by'>): boolean => own.by === 'pull request' && landsApart(own)
/** A plan as a prompt in the main checkout names it: one that a worktree built by its whole path. */
const namedPath = (own: Pick<OwnLanding, 'at' | 'path' | 'mainRoot'>): string => (isInMain(own) ? own.path : `${own.at}/${own.path}`)

/** The plan of a landing read now where it was built, a worktree's with what the copy where it lands says of it; null when it is not on the disk, as in the middle of a merge. */
export async function landingPlan($: any, own: Pick<OwnLanding, 'at' | 'path' | 'mainRoot' | 'home'>): Promise<(Live & { text: string }) | null> {
  const text = await $.fs.read(`${own.at}/${own.path}`).catch(() => null)
  if (text === null) {
    // A worktree that went with its landing: the copy where it landed counts, once it says that the plan has landed.
    const main = isAtHome(own) ? null : await planText($, `${homeNow(own)}/${own.path}`)
    return main === null || main.landed === null ? null : landingPlan($, { ...own, at: homeNow(own) })
  }
  const report = await $.fs.read(`${own.at}/${placeOf(own.path).report}`).then(parseReport).catch(() => null)
  const live: Live = { plan: parsePlan(text), report, items: await itemsAt($, own.at, own.path) }
  const main = isAtHome(own) ? null : await planText($, `${homeNow(own)}/${own.path}`)
  return { ...(main === null ? live : withMain(main, live)), text }
}

/** What follows a run's report: `isOn`, its landing has begun; `kept`, what the owner hears with the run's end of a branch that stays, null for nothing. */
type AfterRun = { isOn: boolean; kept: string | null }
export const NOTHING_AFTER: AfterRun = { isOn: false, kept: null }

/**
 * A run has finished with its report: its landing begins when the report lets
 * the branch land and the plan's line says so; else what keeps the branch is
 * told. `end` says whether the owner has stopped or left the run, so that
 * nothing lands by itself.
 */
export async function landAfter($: any, at: string, run: CockpitRun, end: typeof mem.runEnd): Promise<AfterRun> {
  const place = { at, path: run.plan, mainRoot: await mainAt($, at) }
  try {
    const live = await landingPlan($, place)
    return live === null ? cannotBegin($, place, end, planUnread()) : await landsAfter($, place, run, end, live)
  } catch {
    return cannotBegin($, place, end, NOT_CARRIED)
  }
}

/** The landing of a run that has finished cannot begin: what its owner hears of that, where the plan was to land by their answer and has not. */
async function cannotBegin($: any, place: BuiltAt, end: typeof mem.runEnd, why: Refusal | string): Promise<AfterRun> {
  const own = mem.ownLanding
  // What had begun of it is over: nothing looks at it again.
  if (own?.path === place.path && own.at === place.at) mem.ownLanding = null
  const record = await landingAt($, place.mainRoot, place.path).catch(() => null)
  const isDue = (record?.landsBy === 'merge' || record?.landsBy === 'pull request') && !['landed', 'pull request'].includes(record.landing?.state ?? '')
  if (end.isTheirs || !isDue) return NOTHING_AFTER
  const { view, next } = endingFor(why)
  const now = await $.clock.now()
  await changeLanding($, await landingFile($, place.mainRoot, pieceName(place.path)), one => (one === null ? undefined : withLanding(one, view, now))).catch(() => undefined)
  return { isOn: false, kept: landingWords(titleOf(record!.title), view, namedPath(place), next) }
}

/** The same for a plan that could be read. */
async function landsAfter($: any, place: BuiltAt, run: CockpitRun, end: typeof mem.runEnd, live: Live & { text: string }): Promise<AfterRun> {
  const { at } = place
  const { plan, report, items } = live
  const file = await landingFile($, place.mainRoot, pieceName(run.plan))
  const now = await $.clock.now()
  const theirs = theirFiles(run)
  const record = await changeLanding($, file, one => (one === null ? undefined : { ...seenNow(one, plan, report, items, now), ...ownPlace(plan, at, place.mainRoot), ...(theirs.length === 0 ? {} : { theirs }) }))
  const isOpen = plan.landed === null && plan.closed === null && plan.pullRequest === null
  if (end.isTheirs || !isOpen) return NOTHING_AFTER
  if (!isToLand(plan)) {
    const why = (await landsSoFar($, at, run.plan, plan)).not
    // One that its line keeps lands nothing, and what keeps it is told where the run has changed that line.
    const view = why === null ? landingNow(plan, report, items, null, record?.landsBy) : toMend(why)
    if (view === null || (view.state !== 'not landed' && (record === null || record.landsBy === plan.landsBy))) return NOTHING_AFTER
    // On a branch of the owner's there is none to land, by a press or a session.
    return { isOn: false, kept: plan.from === null ? `"${titleOf(plan.title)}" is not landed: ${why}.` : landingWords(plan.title, view, namedPath(place)) }
  }
  const outcome = outcomeOf(plan, report, items)
  // A gate that runs on may still pass: the landing waits for it.
  const mayPass = (outcome?.kind === 'open' || outcome?.isDoubt === true) && stayingWork().length > 0
  if ((outcome?.kind === 'kept' || outcome?.kind === 'open') && !mayPass) return { isOn: false, kept: landingWords(plan.title, { state: outcome.kind, why: outcome.why! }, namedPath(place)) }
  if (outcome === null) return cannotBegin($, place, end, reportUnread(namedPath(place)))
  const against = record === null ? notAnswered(answersChanged(null, live.text)!) : mem.isTakenUp ? WENT_ON : (await isSwitchOn($, 'land')) ? null : landsOff()
  if (against !== null) {
    const { view, next } = endingFor(against)
    await changeLanding($, file, one => (one === null ? undefined : withLanding(one, view, now)))
    return { isOn: false, kept: landingWords(plan.title, view, namedPath(place), next) }
  }
  const by = plan.landsBy as OwnLanding['by']
  const copy = await $.vcs.detect({ path: place.mainRoot }).catch(() => null)
  const into = (await landsIn($, place.mainRoot, plan, copy, by)) ?? plan.from!.branch
  // What the set-up of its new worktree wrote is no owner's: one that a session changed since is looked for as any other of the work.
  const known = [...run.ownerFiles.filter(path => !isPathIn(path, run.setUp ?? [])), ...theirs.flatMap(one => one.files)]
  const home = await landingHome($, place, plan)
  const own: OwnLanding = { ...place, home, title: titleOf(plan.title), owner: run.owner, then: dueThen(run), theirs, known, loose: [], by, into, view: { state: 'landing', by, into }, isSent: false, hasPrompt: false, ended: null, isAsked: false, isBeaten: false, isTaken: false, isMending: false, prompted: null, moves: 0, waitsSince: null, quiet: 0, stepSince: null }
  mem.ownLanding = own
  await showLanding($, own, own.view, true)
  carryLanding($, own)
  return { isOn: true, kept: null }
}

/** From here on the landing is looked at each minute, its next step after `wait`. */
function carryLanding($: any, own: OwnLanding, wait = SETTLE_MS): void {
  landBeat?.cancel()
  landBeat = $.clock.every(MINUTE_MS, () => void beatLanding($, own).catch(() => undefined))
  wakeLanding($, wait)
}

/** How long a landing taken up again waits for its next step: what its last turn said is judged at its own time. */
const landingWait = (own: OwnLanding, now: number): number => Math.max(SETTLE_MS, (own.ended?.dueAt ?? 0) - now)

/** Has the host hold the landing in hand as it stands, one at a prompt as it stood before that; or that its owner stopped it. */
export async function keepLanding($: any): Promise<void> {
  const session = await $.session.id()
  const asItStands = (): CockpitCarried | null => {
    if (mem.ownLanding === null) return mem.isHalted ? { session, landing: null, isHalted: mem.isHalted, files: [] } : null
    const { prompted, stepSince: _, ...own } = mem.ownLanding
    const prompt = typeof prompted?.at === 'number' ? { prompt: { at: prompted.at, told: prompted.told } } : {}
    return { session, landing: { ...own, ...prompt, ended: (landingTurn() === null ? null : mem.endHeard) ?? own.ended, view: prompted?.view ?? own.view }, isHalted: mem.isHalted, files: [...mem.runFiles.files] }
  }
  if (!same(await getCarried($), asItStands())) await putCarried($, asItStands)
}

/**
 * The landing that this session had in hand as the plugin was loaded anew goes
 * on where it stood, its claim held as before, and one that its owner stopped
 * stays stopped.
 */
export async function landAgain($: any): Promise<void> {
  const [carried, id] = [await getCarried($), await $.session.id()]
  if (carried === null || carried.session !== id || mem.ownLanding !== null) return
  await askDoing($)
  const now = await $.clock.now()
  mem.isHalted = carried.isHalted
  // A turn found at work is one from here on, till the session is idle: a command of it may come before its next step. The landing's own is none once its end was heard.
  mem.isTurnLive = mem.isFoundLive = mem.doing.status !== 'idle' && (carried.landing?.ended ?? null) === null
  // One that its owner had just cut short is ended by the module that heard it.
  if (carried.landing === null || mem.isHalted) return
  const { prompt, ...landing } = carried.landing
  // The prompt it stood at is the same one still, told or not.
  const own: OwnLanding = { ...landing, quiet: 0, prompted: prompt === undefined ? null : { ...prompt, view: landing.view, timer: { cancel: () => {} } }, stepSince: null }
  const { at, path, mainRoot, by } = own
  mem.ownLanding = own
  mem.isRunsTurn = mem.isTurnLive && landingTurn() !== null
  mem.runFiles = { of: `${at}\n${path}`, files: new Set(carried.files) }
  const home = own.step === 'request' ? at : homeNow(own)
  if (landingTurn() !== null) mem.closing = { mainRoot, home, main: `${home}/${path}`, at, path, landing: by === 'merge' ? 'merge' : 'pr', isTold: true, turn: mem.turnsBegun, step: own.step ?? undefined }
  carryLanding($, own, landingWait(own, now))
  await takeMerge($).catch(() => undefined)
  await heardAtPrompt($)
}

/** The session is idle, and no end was heard of the turn that a load took for granted: there was none, or it is over. The landing that waited for it goes on. */
export async function endFound($: any): Promise<void> {
  if (!mem.isFoundLive) return
  mem.isFoundLive = mem.isTurnLive = mem.isRunsTurn = false
  const now = await $.clock.now()
  if (mem.ownLanding !== null) wakeLanding($, landingWait(mem.ownLanding, now))
}

/**
 * A main turn ended, and the host is handed how before anything else is asked:
 * a changed plugin is loaded right behind a turn's end, and of what this module
 * has not handed over by then the next one knows nothing. The run would stand
 * still, and what the landing's turn said be lost.
 */
export async function keepEnd($: any, reason: string, said: string): Promise<void> {
  const lands = landingTurn()
  if (held === null && lands === null) return
  if (lands !== null) {
    // Who answered a permission prompt of it is there to be asked: nobody sends its session on.
    if (mem.hasWaited) lands.isAsked = true
    if (reason === 'aborted') mem.isHalted = true
  }
  const answer = reason === 'answer' && mem.ending !== null ? endingOf(mem.ending.answer, said) : said
  const isWhole = mem.ending !== null || isEnding(answer)
  const wait = lands !== null ? judgedIn(lands, reason, answer) : reason === 'answer' ? leftWait(isWhole) : reason === 'error' && mem.failure === null ? FAILURE_MS : 0
  mem.endHeard = { reason, answer, dueAt: wait === 0 ? 0 : (await $.clock.now()) + wait, isJudged: mem.isRunOn, isWhole, stopReason: mem.stepStop, failure: mem.failure }
  await Promise.all([keepKnown($), lands === null ? undefined : keepLanding($)])
}

/** Tells the plan's file where the landing stands: every pane reads it there. `isFirst`: it begins now, whatever an earlier one was ended with. */
async function showLanding($: any, own: OwnLanding, view: LandingView, isFirst = false): Promise<void> {
  own.view = view
  later($, () => keepLanding($))
  const now = await $.clock.now()
  // One that has ended meanwhile keeps its end, in another session too.
  await changeLanding($, await landingFile($, own.mainRoot, pieceName(own.path)), one => (one === null || mem.ownLanding !== own || (!isFirst && isStopped(one)) ? undefined : withLanding(one, own.view, now))).catch(() => undefined)
  await drawLandings($)
}

/** The landing's session stands at a prompt of its own, or goes on from it: every pane says so, and after a minute its owner is told. */
export async function heardAtPrompt($: any): Promise<void> {
  const own = mem.ownLanding
  if (own === null) return
  const before = own.prompted
  before?.timer.cancel()
  own.prompted = null
  if (landingTurn() === null || !mem.isTurnLive || mem.doing.status !== 'waiting') return before === null ? undefined : showLanding($, own, before.view)
  const why = waitWords(mem.doing)
  // On hand before anything is waited for: the next word of the host's cancels this very timer.
  const prompt = { view: before?.view ?? own.view, at: before?.at ?? null, told: before?.told ?? null, timer: $.clock.after(MINUTE_MS, () => void (mem.ownLanding === own && tellPrompt($, own, why))) } as NonNullable<OwnLanding['prompted']>
  own.prompted = prompt
  prompt.at ??= await $.clock.now()
  if (mem.ownLanding === own && own.prompted === prompt) await showLanding($, own, { state: 'waiting', why, promptAt: prompt.at! })
}

/** Tells the owner of the prompt that the landing stands at, once, also over a fresh load of the plugin. */
async function tellPrompt($: any, own: OwnLanding, why: string): Promise<void> {
  if (own.prompted === null || own.prompted.told === why) return
  own.prompted.told = why
  later($, () => keepLanding($))
  await tellOwner($, `"${own.title}" waits to land: ${why}.`, own.at, own.path)
}

/** Whether the owner stopped this landing in another session, which its plan's file says: it ends here then. */
export async function stoppedThere($: any, own: OwnLanding): Promise<boolean> {
  if (!isStopped(await landingAt($, own.mainRoot, own.path)) || mem.ownLanding !== own) return false
  mem.isHalted = true
  await endLanding($, own, notLanded(YOU_STOPPED), { isLeft: true })
  return true
}

export function wakeLanding($: any, wait = SETTLE_MS): void {
  landTimer?.cancel()
  landTimer = $.clock.after(wait, () => void stepLanding($).catch(() => undefined))
}

/** Each minute of a landing: stamped, so that no other session takes it for a dead one's, with the run that another plan follows (its claim has a beat of its own); then its next step, if one is due. */
async function beatLanding($: any, own: OwnLanding): Promise<void> {
  if (mem.ownLanding !== own) return
  const now = await $.clock.now()
  if (await stoppedThere($, own)) return
  if (own.stepSince !== null && now - own.stepSince >= STEP_MS) {
    own.stepSince = null
    return endLanding($, own, notLanded('the cockpit was stopped in the middle of it'))
  }
  await changeLanding($, await landingFile($, own.mainRoot, pieceName(own.path)), one => (one === null || mem.ownLanding !== own || isStopped(one) ? undefined : stamped(one, own.view, now))).catch(() => undefined)
  if (own.then !== null) await changeRun($, own.at, (run, time) => (run?.state === 'finished' && run.owner === own.owner ? { ...run, stampedAt: time } : undefined)).catch(() => undefined)
  if (own.isSent && mem.isTurnLive) {
    // The session merged the default branch in: the report covers the branch's last commit no more.
    const live = own.view.state === 'landing' ? await landingPlan($, own) : null
    const tip = live === null ? null : await tipOf($, own, live.plan)
    if (tip !== null && isReadable(live!.report) && mem.ownLanding === own && (await uncovered($, own, live!, tip)) !== null) await showLanding($, own, { state: 'moved', by: own.by, into: own.into })
    return
  }
  // A prompt that went in and began no turn is a turn that ended with no word.
  own.quiet = own.isSent && own.ended === null && own.stepSince === null ? own.quiet + 1 : 0
  if (own.quiet > 1) own.ended = { reason: 'error', answer: '', dueAt: now }
  await stepLanding($)
}

/** The landing's next step, while no turn runs: its prompt, or what came of its last turn. */
async function stepLanding($: any): Promise<void> {
  const own = mem.ownLanding
  if (own === null || own.stepSince !== null || mem.isTurnLive) return
  // The run's own end is still being carried out.
  if (mem.acting !== null && !mem.acting.isStart) return wakeLanding($)
  // Taken at once, for the clock answers later: a look and a beat may come together.
  own.stepSince = Infinity
  own.stepSince = await $.clock.now()
  try {
    await (own.isSent ? judgeLanding($, own) : sendLanding($, own))
  } catch {
    await endLanding($, own, notLanded(NOT_CARRIED))
  } finally {
    own.stepSince = null
    if (mem.ownLanding !== own) later($, () => keepLanding($))
  }
}

/** The last commit of a plan's branch; null when git cannot say. */
export async function tipOf($: any, own: Pick<OwnLanding, 'mainRoot'>, plan: Plan): Promise<string | null> {
  if (plan.branch === null) return null
  const ran = await gitAt($, own.mainRoot, ['rev-parse', '--verify', '--quiet', `refs/heads/${plan.branch}`])
  return ran.exitCode === 0 ? ran.stdout.trim() || null : null
}

const NOT_COVERED = 'its report does not cover all that its branch has'
export const missingWords = (files: readonly string[]): string => `${firstOf(files)} ${files.length === 1 ? 'is' : 'are'} not committed where it was built`

/** Why the report does not stand for the branch up to its last commit, `tip`: the commits that it was written without, by their numbers, for the last one may be the report's own. Null when it was written for that one, or only the plan's folder changed since. */
export async function uncovered($: any, own: Pick<OwnLanding, 'mainRoot' | 'path' | 'into'>, { report }: Live, tip: string): Promise<string | null> {
  const head = isReadable(report) ? (report as GoodReport).head : null
  if (head === null) return NOT_COVERED
  if (tip.startsWith(head)) return null
  const ran = await gitAt($, own.mainRoot, ['diff', '--name-only', '--no-renames', '-z', head, tip])
  if (coversTip(head, tip, ran.exitCode === 0 ? ran.stdout.split('\0').filter(Boolean) : null, placeOf(own.path).folder)) return null
  const since = await gitAt($, own.mainRoot, unreadArgs(head, tip, own.into))
  const commits = since.exitCode === 0 ? since.stdout.split('\n').filter(Boolean) : []
  return commits.length === 0 ? NOT_COVERED : `its report does not cover ${firstOf(commits)}`
}

/** Why the review does not stand for the branch's last commit, `tip`: code was committed after the one it read; null when none was. */
export async function unreviewed($: any, own: Pick<OwnLanding, 'mainRoot' | 'into'>, { review }: GoodReport, tip: string): Promise<string | null> {
  const ran = await gitAt($, own.mainRoot, unreadArgs(review.read!, tip, own.into))
  if (ran.exitCode !== 0) return `git cannot say what came after ${review.read}, which its review names`
  const commits = ran.stdout.split('\n').filter(Boolean)
  return commits.length === 0 ? null : `its review did not read ${firstOf(commits)}`
}

/** The files that the owner had not committed and that stand in what the run committed since; null when git cannot say. */
export async function sweptUp($: any, own: Pick<OwnLanding, 'mainRoot' | 'into' | 'theirs'>, tip: string): Promise<string[] | null> {
  for (const { since, files } of own.theirs) {
    const ran = await gitAt($, own.mainRoot, committedArgs(tip, own.into, since))
    if (ran.exitCode !== 0) return null
    const swept = committedFrom(ran.stdout).filter(path => isPathIn(path, files))
    if (swept.length > 0) return swept
  }
  return []
}
export const sweptWords = (files: readonly string[]): string => `its commits hold ${firstOf(files)}, which had uncommitted changes of yours`

/**
 * What lies uncommitted where the plan was built, its own files and the owner's
 * left out: `missing`, what the branch needs, since a session of the run wrote
 * it or the report rests on it; `others`, for the owner may work beside a run.
 * Null when it cannot be read.
 */
export async function looseAt($: any, own: Pick<OwnLanding, 'at' | 'path' | 'known'>): Promise<{ missing: string[]; others: string[] } | null> {
  const wrote = [...changedIn(own.at), ...changedIn(own.at, mem.runFiles.files)]
  const files = await ownerFilesAt($, own.at, own.path, [...own.known, ...wrote])
  if (files === null) return null
  const report = await $.fs.read(`${own.at}/${placeOf(own.path).report}`).catch(() => '')
  // No code stands in dforge's own folder.
  const isNeeded = (path: string) => !path.startsWith('docs/dforge/') && (isPathIn(path, wrote) || wrote.some(one => isPathIn(one, [path])) || isEvidence(report, path))
  const loose = files.filter(path => !isPathIn(path, own.known))
  return { missing: loose.filter(isNeeded), others: loose.filter(path => !isNeeded(path)) }
}

/** What a push of the plan's branch would take out beside it (F3.302): the commits of its base that the branch the request goes to lacks on the remote, up to the one the branch was made from, or will be. Null for none. */
export async function alongOf($: any, mainRoot: string, plan: Plan, copy: any): Promise<PressFacts['along'] & object | null> {
  const base = baseOf(plan, await madeAt($, mainRoot), copy) ?? plan.from!.branch
  const into = await requestTo($, mainRoot, base, copy)
  const ran = await gitAt($, mainRoot, ['log', '--format=%h %s', `refs/remotes/origin/${into}..${plan.from?.commit ?? `refs/heads/${base}`}`, '--'])
  const said = alongWords(base, ran.exitCode === 0 ? String(ran.stdout).split(/\r?\n/).filter(Boolean) : null, into)
  return said === null ? null : { said, isUnknown: ran.exitCode !== 0 }
}

/** The title of another plan, approved and not begun, whose Branch line names `branch` in the checkout at `at`; null for none. One in hand there is a build, which keeps the checkout by itself. */
export async function builtNext($: any, at: string, path: string, branch: string): Promise<string | null> {
  const { found } = await plansIn($, at, (await listPieces($, at, true)).listings)
  const one = found.find(({ path: other, plan, report }) => other !== path && plan.branch === branch && plan.approved !== null && !plan.marked && plan.closed === null && plan.landed === null && report === null)
  return one === undefined ? null : titleOf(one.plan.title)
}

/** A landing by itself as its facts are read: the plan where it was built, `live`, and what its run left, for one that has begun; Git's `copy` of the main checkout, and the branch out where it is built, `on`, for a plan with none yet. */
export type ItselfAt = Pick<OwnLanding, 'at' | 'path' | 'mainRoot'> & Partial<Pick<OwnLanding, 'home' | 'into' | 'theirs' | 'known'>> & { live: (Live & { text: string }) | null; copy?: any; on?: string | null }

/** One fact of it, read now, by its name. Each is asked once the plan was read, and the later ones once the report lets it land. */
export async function landingFact($: any, name: FactName, of: ItselfAt, facts: PressFacts): Promise<PressFacts> {
  const own = of as ItselfAt & OwnLanding
  const { at, path, mainRoot } = of
  const live = of.live!
  const { plan, items, text } = live
  const report = live.report as GoodReport
  const copyNow = async () => (of.copy === undefined ? (of.copy = await $.vcs.detect({ path: mainRoot }).catch(() => null)) : of.copy)
  switch (name) {
    case 'answers': return { answers: answersChanged(await landingAt($, mainRoot, path), text) }
    case 'outcome': return { outcome: outcomeOf(plan, live.report, items) }
    case 'mayLand': return { mayLand: await isSwitchOn($, 'land') }
    case 'base': {
      const copy = await copyNow()
      const made = await madeAt($, at)
      return { base: baseWhy(await withBase($, mainRoot, plan, made), made, copy, of.on ?? null) }
    }
    case 'along': return { along: await alongOf($, mainRoot, plan, await copyNow()) }
    case 'nextOnIt': return { nextOnIt: await builtNext($, at, path, plan.branch!) }
    case 'tip': return { tip: await tipOf($, of, plan) }
    case 'uncovered': return { uncovered: await uncovered($, own, live, facts.tip!) }
    case 'unreviewed': return { unreviewed: await unreviewed($, own, report, facts.tip!) }
    case 'swept': {
      const swept = await sweptUp($, own, facts.tip!)
      return { swept: swept === null ? 'unread' : swept.length === 0 ? null : sweptWords(swept) }
    }
    case 'missing': {
      const loose = await looseAt($, own)
      return loose === null ? { missing: 'unread' } : { missing: loose.missing.length === 0 ? null : missingWords(loose.missing), others: loose.others }
    }
    case 'offBranch': {
      const now = await readBranch($, homeNow(own))
      return { offBranch: now === plan.branch ? null : { now: now ?? null } }
    }
    default: return {}
  }
}

/** Where a landing by itself goes, as the rules take it. */
function landsOf(own: Pick<OwnLanding, 'at' | 'path' | 'mainRoot' | 'home' | 'by'>, plan: Plan | null): Lands {
  const { at, path, mainRoot } = own
  const [home, built, branch] = [homeNow(own), { at, path, mainRoot }, plan?.branch ?? null]
  return isAtHome(own) ? landsAtHome(home, built, home, plan, branch) : { as: isApartRequest(own) ? 'apart' : 'home', home, place: placeWords(home, mainRoot), built, plan, branch }
}

/** `not`: why a plan's branch will not land by itself after its run; `late`: what its landing would wait for in the checkout it goes into. */
type SoFar = { not: string | null; late: string | null }
export const NOTHING_AGAINST: SoFar = { not: null, late: null }

/** What speaks against a plan's landing after its run, as things stand before it; nothing known, too, where its owner was promised nothing: outside Git, kept by its line, or with none on a branch of theirs, where nobody asks. */
export async function landsSoFar($: any, at: string, path: string, plan: Plan): Promise<SoFar> {
  const mainRoot = await mainAt($, at)
  const copy = await $.vcs.detect({ path: mainRoot }).catch(() => null)
  const on = (await readBranch($, at)) ?? null
  if (copy === null || plan.landsBy === 'keep' || (plan.landsBy === null && isOnOwners(plan, await madeAt($, at), copy, on))) return NOTHING_AGAINST
  const itself: ItselfAt = { at, path, mainRoot, live: { plan, report: null, items: [], text: '' }, copy, on }
  const asked = async (part: 'ends' | 'home', home = mainRoot): Promise<string | null> => {
    const lands = landsOf({ at, path, mainRoot, home, by: plan.landsBy as OwnLanding['by'] }, plan)
    const { refusal } = await mayPress($, 'Landing to come', { root: at, path, itself, lands: async () => lands, given: { by: 'landing', part, plan } })
    return refusal === null ? null : reasonOf(refusal)
  }
  const not = await asked('ends').catch(() => null)
  return { not, late: not !== null ? null : await landingHome($, { at, path, mainRoot }, plan).then(home => asked('home', home)).catch(() => null) }
}
export const landsLateWords = (title: string, why: string): string => `"${titleOf(title)}" will wait with its landing after its report, as things stand: ${why}.`
export const landsNotWords = (title: string, why: string): string => `"${titleOf(title)}" will not land by itself after its report, as things stand: ${why}.`

/** Whether the branch it lands in has something the plan's lacks, as far as git here knows: for a pull request the remote's alone counts. */
export async function hasMoved($: any, own: Pick<OwnLanding, 'mainRoot' | 'by' | 'into'>, plan: Plan): Promise<boolean> {
  const refs = [...(own.by === 'merge' ? [`refs/heads/${own.into}`] : []), `refs/remotes/origin/${own.into}`]
  const ran = await Promise.all(refs.map(ref => gitAt($, own.mainRoot, ['merge-base', '--is-ancestor', ref, `refs/heads/${plan.branch}`])))
  return ran.some(one => one.exitCode === 1)
}

export const WENT_ON = 'you went on in its session'
const NOT_CARRIED = 'the cockpit could not carry it out'
const INTERRUPTED = 'its turn was interrupted'

/** What the rules say of this landing, by what they do to it: `soon`, `ends` or `home`. Each condition is read anew; what lies loose beside the branch is kept for the owner's word. */
async function asksRules($: any, own: OwnLanding, part: 'soon' | 'ends' | 'home', live: ItselfAt['live'] = null): Promise<Refusal | null> {
  const lands = landsOf(own, live?.plan ?? null)
  const given: PressFacts = { by: 'landing', part, path: namedPath(own), plan: live?.plan ?? null, report: live?.report ?? null }
  const { refusal, facts }: Pressed = await mayPress($, 'Landing', { root: part === 'ends' ? await currentRoot($) : own.at, path: own.path, itself: { ...own, live }, lands: async () => lands, given })
  if (facts.missing === null) own.loose = facts.others ?? []
  return refusal
}

/** Sends the landing's prompt when everything holds; waits for what will pass, and ends the landing for anything else. */
async function sendLanding($: any, own: OwnLanding): Promise<void> {
  if (await stoppedThere($, own)) return
  if (own.isTaken) return endLanding($, own, notLanded(WENT_ON))
  const wait = await asksRules($, own, 'soon')
  if (mem.ownLanding !== own) return
  if (wait !== null) return waitToLand($, own, wait)
  const live = await landingPlan($, own)
  // Another session, or the owner, landed or closed it meanwhile.
  if (live !== null && (live.plan.landed !== null || live.plan.pullRequest !== null || live.plan.closed !== null)) return endLanding($, own, null)
  const told = own.loose
  // The base may be out in another checkout since the last look. Once its session was at work the merge may have the plan's files aside: the home stays.
  if (live !== null && !own.hasPrompt) own.home = await landingHome($, own, live.plan)
  // Behind a checkout that was busy at the last look nothing else is asked, each minute, until it is free.
  let busy = own.busySince === undefined || live === null ? null : await asksRules($, own, 'home', live)
  if (busy === null) {
    const refused = await asksRules($, own, 'ends', live)
    if (mem.ownLanding !== own) return
    if (refused !== null) return waitsForMend($, own, refused)
    busy = await asksRules($, own, 'home', live)
  }
  if (mem.ownLanding !== own) return
  if (busy !== null) return waitForHome($, own, busy)
  delete own.busySince
  const isBehind = await hasMoved($, own, live!.plan)
  const step = landingStep({ isApart: landsApart(own), landing: own.by === 'merge' ? 'merge' : 'pr', isBehind, isBrought: own.isBrought === true })
  const isAgain = step === 'branch' && own.isBrought === true
  if (isAgain && own.moves >= LAND_AGAIN) return endFor($, own, movedOn(own.into))
  const stands = standsFor(step, own.at, homeNow(own))
  if (!isAtHome(own) && folderKey(await currentRoot($)) !== folderKey(stands)) {
    const left = await goHome($, stands, own.mainRoot)
    if (left !== null) return endLanding($, own, notLanded(left))
    void readRepo($, true).catch(() => undefined)
  }
  await showLanding($, own, { state: isBehind ? 'moved' : 'landing', by: own.by, into: own.into })
  if (mem.ownLanding !== own || mem.isTurnLive) return
  // What the owner asked for meanwhile goes first.
  if (mem.writing !== null || isStarting()) return waitToLand($, own, mem.writing !== null ? noteBeingWritten() : startDue())
  if (own.loose.some(path => !told.includes(path))) say($, `"${own.title}" lands without what lies uncommitted where it was built: ${firstOf(own.loose)}.`)
  // From here on what the session does is the landing's: its turn may begin before the submit comes back.
  Object.assign(own, { isSent: true, hasPrompt: true, isAsked: false, isBeaten: false, ended: null, quiet: 0, step, moves: own.moves + (isAgain ? 1 : 0) })
  await keepLanding($).catch(() => undefined)
  if (isTheirs(own)) return endLanding($, own, notLanded(WENT_ON))
  const unsent = await sendClose($, landingPrompt(`${own.at}/${own.path}`, own.by === 'merge' ? 'merge' : 'pr', { rules: rulesOf($), isAfterRun: true, moved: isBehind && step !== 'branch' ? own.into : null, step }), own)
  if (unsent !== null) return endLanding($, own, notLanded(unsent))
  acted($, 'land')
}

/** The commands of this session that run on because it named them as staying. */
export const stayingWork = (): Running[] => [...atWork.values()].filter(one => one.isOwn && staying.has(one.id))

/**
 * What its session can mend is no last word while a command runs that this one
 * named as staying: the gate whose result goes into the report. One look more
 * follows it, for its end wakes the session a moment later.
 */
async function waitsForMend($: any, own: OwnLanding, refused: Refusal): Promise<void> {
  const isMendable = refused.isMendable === true
  const work = isMendable ? stayingWork() : []
  if (work.length === 0 && !(isMendable && own.isMending)) return endFor($, own, refused)
  own.isMending = work.length > 0
  if (work.length > 0) await waitToLand($, own, stillRuns(firstOf(work.map(one => one.name)), work.length, reasonOf(refused)))
}

/** The landing waits, told once in the transcript, and gives up after its 45 minutes. */
async function waitToLand($: any, own: OwnLanding, why: Refusal): Promise<void> {
  const now = await $.clock.now()
  if (own.waitsSince === null) say($, `"${own.title}" waits to land: ${refusalText(why, 'waiting')} The cockpit looks again each minute, for 45 minutes.`)
  own.waitsSince ??= now
  // What it does not use it does not hold: no claim, and none for a turn of the owner's meanwhile.
  mem.closing = null
  await giveMerge($).catch(() => undefined)
  if (now - own.waitsSince! >= LAND_WAIT_MS) return endFor($, own, why, ', still after 45 minutes')
  await showLanding($, own, { state: 'waiting', why: reasonOf(why) })
}

/** The landing waits for the checkout it goes into, where only its owner can make room: they are told once, and it gives up after a day, or at once where another plan is to follow. */
async function waitForHome($: any, own: OwnLanding, why: Refusal): Promise<void> {
  if (own.then !== null) return endFor($, own, why)
  const now = await $.clock.now()
  const since = own.busySince ?? now
  const isFirst = own.busySince === undefined
  own.busySince = since
  // What passes by itself has its own 45 minutes again.
  own.waitsSince = null
  // It may be long: the remote is asked anew before the merge.
  delete own.isBrought
  mem.closing = null
  await giveMerge($).catch(() => undefined)
  if (now - since >= MAIN_WAIT_MS) return endFor($, own, why, ', still after a day')
  await showLanding($, own, { state: 'waiting', why: reasonOf(why) })
  if (isFirst && mem.ownLanding === own) await tellOwner($, `"${own.title}" waits to land: ${refusalText(why, 'waiting')} The cockpit looks again each minute, for a day.`, own.at, own.path)
}

/** In how long the end of a landing's turn is judged: in a moment, or, where it left work that will wake it, once that takes too long. A turn that failed is given a minute. */
function judgedIn(own: OwnLanding, reason: string, answer: string): number {
  // The prompt that the owner typed over it begins its turn right behind this one: what this one said comes first.
  if (own.isTaken) return 0
  if (reason !== 'answer') return MINUTE_MS
  return mem.left.length > 0 && endOfLanding(answer) === null ? WORK_MS : SETTLE_MS
}

/** A main turn of the landing's session ended: judged in its time. */
export async function heardLanding($: any, own: OwnLanding, reason: string, answer: string): Promise<void> {
  // They stopped it as this turn ended.
  if (mem.ownLanding !== own) return
  // At once: a prompt that was in the queue begins its turn right behind the owner's Escape.
  if (reason === 'aborted') {
    const end = endLanding($, own, notLanded(INTERRUPTED), { isLeft: true }).catch(() => undefined)
    mem.cutShort = { own, end }
    return end
  }
  const wait = judgedIn(own, reason, answer)
  own.ended = { reason, answer, dueAt: (await $.clock.now()) + wait }
  if (own.isTaken) return judgeLanding($, own)
  wakeLanding($, wait)
}

/** What speaks against the plan's Landed line of a merge: the default branch here lacks the commit that it names as the branch's last. Null where it has it, for a pull request, and where Git does not say. */
async function falseLanded($: any, own: OwnLanding, plan: Plan): Promise<string | null> {
  const last = plan.pullRequest === null ? /\bfrom ([0-9a-f]{7,40})\b/.exec(plan.landed ?? '')?.[1] : undefined
  if (own.by !== 'merge' || last === undefined) return null
  const ran = await gitAt($, own.mainRoot, ['merge-base', '--is-ancestor', last, `refs/heads/${own.into}`])
  return ran.exitCode === 1 ? `${withoutControls(own.into)} does not have commit ${last}` : null
}

/** What came of the landing's turn: the plan's own lines count first, then what the session says. */
async function judgeLanding($: any, own: OwnLanding): Promise<void> {
  const { ended } = own
  if (ended === null || (await $.clock.now()) < ended.dueAt || (await stoppedThere($, own))) return
  const live = await landingPlan($, own)
  if (mem.isTurnLive || mem.ownLanding !== own) return
  own.ended = null
  if (live !== null && (live.plan.landed !== null || live.plan.pullRequest !== null)) {
    const against = await falseLanded($, own, live.plan)
    if (mem.ownLanding !== own) return
    if (against === null) return endLanding($, own, null)
    const view = { ...toMend(`${against}, though its plan says that it has landed`), falseLine: live.plan.landed! }
    if (own.isAsked || own.isTaken || !own.hasPrompt) return endLanding($, own, view)
    own.isAsked = true
    await showLanding($, own, { state: 'asked', by: own.by, into: own.into })
    if (mem.ownLanding === own && !(await submit($, landingFalse(`${own.at}/${own.path}`, against, rulesOf($)), own))) await endLanding($, own, view)
    return
  }
  if (own.isBeaten && own.hasPrompt) {
    own.isSent = false
    return sendLanding($, own)
  }
  own.waitsSince = null
  const said = ended.reason === 'answer' ? endOfLanding(ended.answer) : null
  if (said?.said === 'not landed') return endLanding($, own, toMend(said.what))
  // Its session is at other work, which hears nothing of it.
  if (!own.hasPrompt) return endLanding($, own, notLanded('its session was given other work'), { isLeft: true })
  if (said?.said === 'moved') {
    if (own.step === 'branch') own.isBrought = true
    else own.moves += 1
    if (own.moves > LAND_AGAIN) return endFor($, own, movedOn(own.into))
    own.isSent = false
    return sendLanding($, own)
  }
  if (own.isTaken) return endLanding($, own, notLanded(WENT_ON))
  if (own.isAsked) return endLanding($, own, notLanded('its session did not say how it ended'))
  own.isAsked = true
  await showLanding($, own, { state: 'asked', by: own.by, into: own.into })
  if (mem.ownLanding === own && !(await submit($, landingAsk(`${own.at}/${own.path}`, rulesOf($)), own))) await endLanding($, own, notLanded('its session did not say how it ended'))
}

/**
 * The landing is over: its claim is given back, Plans and the owner are told,
 * and the plan kept to follow the run starts. `isLeft`: the owner ended it,
 * or left its session, so that plan waits for them, as it does where they
 * went on in the conversation. `isSaid`: the answer to their stop says all
 * this. Its `view` is then what is told. `next`: the owner's step, where it is not the press alone.
 */
async function endLanding($: any, own: OwnLanding, view: LandingView | null, { isLeft = false, isSaid = false, next }: { isLeft?: boolean; isSaid?: boolean; next?: string | undefined } = {}): Promise<void> {
  if (mem.ownLanding !== own) return
  mem.ownLanding = null
  // What a step of the cockpit's own ends the host holds till that step is through: a fresh load in its middle judges it from the start.
  if (isLeft || own.stepSince === null) later($, () => keepLanding($))
  own.prompted?.timer.cancel()
  landTimer?.cancel()
  landBeat?.cancel()
  mem.closing = null
  await giveMerge($).catch(() => undefined)
  const live = await landingPlan($, own).catch(() => null)
  const now = await $.clock.now()
  const record = await changeLanding($, await landingFile($, own.mainRoot, pieceName(own.path)), one => {
    if (one === null) return undefined
    const next = view === null ? one : withLanding(one, view, now)
    // A gate that failed, or an ask that is open now, says more than the session does.
    return live === null ? next : seenNow(next, live.plan, live.report, live.items, now)
  }).catch(() => null)
  const told = toldIn(record, now) ?? view
  const waits = own.then !== null && (isLeft || own.isTaken) ? [await waitsToo($, own.at, own.then)] : []
  // What a background session says nobody reads: the one that started it has the word.
  const freed = told?.state === 'landed' && !(await isBackground($)) ? await sayFreed($, own.at, own.mainRoot, own.path, [own.then]) : ''
  if (isSaid) own.freed = freed
  // What the plan's file says instead has a step of its own.
  const step = view !== null && told !== null && 'why' in view && 'why' in told && view.why === told.why ? next : undefined
  const words = [...(told === null ? [] : [withFreed(landingWords(own.title, told, namedPath(own), step), freed)]), ...waits]
  own.view = told ?? own.view
  await drawLandings($)
  if (!isSaid && words.length > 0) await tellOwner($, words.join(' '), own.at, own.path)
  if (own.then === null || waits.length > 0) return
  mem.wish = { kind: 'start', plan: own.then, isPicked: false, follows: true }
  $.ui.log(`the landing has ended; the auto run of ${own.then}, kept to follow it, starts.`)
  wake($)
}

/** It ends for what a rule says. */
async function endFor($: any, own: OwnLanding, why: Refusal, still = ''): Promise<void> {
  const { view, next } = endingFor(why, still)
  await endLanding($, own, view, { next })
}

/** The owner's clear, resume or rewind, or the end of the process: a landing in hand ends there. */
export async function leaveLanding($: any, why: string): Promise<void> {
  mem.runEnd.isTheirs = true
  if (mem.ownLanding !== null) await endLanding($, mem.ownLanding, notLanded(why), { isLeft: true })
}

/** The owner goes on in this conversation: nothing of a run that has reported lands in it by itself, nor does another start over it. A landing that only waits ends at once, one whose turn runs with that turn. */
export async function goneOn($: any, text: string): Promise<void> {
  // The cockpit's own command is no word in it, and "go on" is the run's.
  if (text.trim().startsWith(`/${COMMAND}`)) return
  // In the turn that they stopped only a Close is a word to land.
  if (!mem.isTurnLive || closeOf(text) !== null) liftHalt($)
  if (mem.wish?.kind === 'start' && mem.wish.follows === true) {
    const { plan } = mem.wish
    mem.wish = null
    say($, await waitsToo($, await currentRoot($), plan))
  }
  if (mem.ownLanding === null && held !== null && mem.isRunOn && !/^go on\b/i.test(text.trim())) mem.isTakenUp = await $.fs.exists(`${held.root}/${placeOf(held.plan).report}`)
  // The landing may have begun while the disk was asked.
  const own = mem.ownLanding
  if (own === null) return
  own.isTaken = true
  later($, () => keepLanding($))
  if (!own.isSent) return endLanding($, own, notLanded(WENT_ON))
  // Its turn is over and not judged yet: what it said comes first.
  if (own.ended !== null) await judgeLanding($, Object.assign(own, { ended: { ...own.ended, dueAt: 0 } }))
}

/** The landings that other sessions carry out in this main checkout, or that of the plan this worktree was made for, stopped by the command through their plans' files, which each reads before its next step: the words of it, null for none. `piece`: that plan's alone, for its button. */
async function stopOthers($: any, piece: string | null): Promise<string | null> {
  const [here, folder, now] = [await currentRoot($), await landingsFolder($), await $.clock.now()]
  const main = await realOf($, await mainAt($, here))
  const files = ((await $.fs.list(folder).catch(() => [])) as { name: string; kind: string }[]).filter(one => one.kind === 'file' && one.name.endsWith('.json'))
  const said: string[] = []
  for (const file of files.map(one => `${folder}/${one.name}`)) {
    const seen = await readLanding($, file)
    if (seen === null || folderKey(seen.root) !== folderKey(main) || (piece !== null && seen.piece !== piece)) continue
    const at = seen.worktree ? await realOf($, worktreeFolder({ worktree: seen.worktree }, main)) : seen.at ? await realOf($, seen.at) : main
    const isOf = (one: string) => folderKey(one) === folderKey(here)
    // It may land in a third checkout, the one that has the plan's base out.
    if (![main, at].some(isOf) && !isOf(await realOf($, await landingHome($, { at, path: seen.path, mainRoot: main }, await planText($, `${at}/${seen.path}`))))) continue
    let isOn = false
    await changeLanding($, file, one => ((isOn = isLandingOn(toldIn(one, now))) ? withLanding(one!, notLanded(YOU_STOPPED), now) : undefined)).catch(() => (isOn = false))
    if (isOn) said.push(`The landing of "${titleOf(seen.title)}" in another session is stopped: it takes no further step.`)
  }
  if (said.length === 0) return null
  await drawLandings($)
  return said.join(' ')
}

/** Whether a landing's last turn had done it before the owner's word came. */
const isDone = (own: OwnLanding): boolean => own.view.state === 'landed' || own.view.state === 'pull request'
/** What a stop of the owner's says of a landing of this session that is over. */
function stoppedSaid(own: OwnLanding): string {
  const said = isDone(own) ? withFreed(`Too late to stop the landing: ${landingWords(own.title, own.view, namedPath(own))}`, own.freed ?? '') : `The landing of "${own.title}" is stopped, its branch is kept.`
  return `${said}${mem.isTurnLive ? ' This session still finishes its turn.' : ''}${noLongerFollows(own.then ?? undefined, '')}`
}

/** The stop of a landing that the owner began by a press or a Close, in a turn of it: nothing more is merged or pushed there. Null with none at work: between two turns nothing lands. */
async function stopClose($: any): Promise<string | null> {
  const now = mem.closing
  if (now === null || !mem.isTurnLive || mem.turnsBegun < now.turn) return null
  mem.isHalted = true
  mem.closing = null
  const [plan, closes] = await Promise.all([planText($, now.main).catch(() => null), getClosing($)])
  // Too late: its outcome is told all the same.
  const freed = plan?.landed && mem.ownLanding === null ? await tellLanded($, now) : ''
  await giveMerge($).catch(() => undefined)
  // While the plan's files are aside its row has the title.
  const title = titleOf(plan?.title ?? ((closes?.piece === pieceName(now.path) && closes.title) || now.path))
  return `${plan?.landed ? withFreed(`Too late to stop the landing of "${title}": its plan says that it has landed.`, freed) : `The landing of "${title}" is stopped, its branch is kept.`} This session still finishes its turn.`
}

/** The owner's stop of the landing that follows a run, or a press on that run's button in Plans, or of one that they began; the words of it, null with none in hand. `piece`: the plan beside whose landing they pressed Stop, and of that one alone. */
export async function stopLanding($: any, only: 'stop' | 'dismiss' | undefined, piece: string | null = null): Promise<string | null> {
  const isMeant = (one: { path: string } | null): boolean => one !== null && (piece === null || pieceName(one.path) === piece)
  const of = mem.ownLanding ?? (held === null ? null : { at: held.root, path: held.plan })
  // A button is of the run that is drawn in this checkout, which may be another session's.
  if (only !== undefined && (of === null || of.at !== (await currentRoot($)) || (await readRun($, of.at).catch(() => null))?.plan !== of.path)) return null
  const own = isMeant(mem.ownLanding) ? mem.ownLanding : null
  if (piece === null || own !== null) mem.runEnd.isTheirs = true
  if (own === null) {
    if (only !== undefined) return null
    const theirs = isMeant(mem.closing) ? await stopClose($) : null
    if (theirs !== null) return theirs
    const cut = mem.cutShort !== null && isMeant(mem.cutShort.own) ? mem.cutShort : null
    if (cut !== null) mem.cutShort = null
    // Till that end is told, the landing's file still says that it is on.
    await cut?.end
    const others = await stopOthers($, piece)
    if (others !== null || cut === null) return others
    // Landed by hand since, it is no landing that was stopped.
    return !isDone(cut.own) && (await hasLanded($, `${homeNow(cut.own)}/${cut.own.path}`)) ? null : stoppedSaid(cut.own)
  }
  mem.isHalted = true
  await endLanding($, own, notLanded(YOU_STOPPED), { isLeft: true, isSaid: true })
  return stoppedSaid(own)
}
