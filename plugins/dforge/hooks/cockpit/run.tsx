// The auto run: the skills do the work, the mod starts the next session.

import type { CockpitAwaited, CockpitClosing, CockpitHandoff, CockpitKnown, CockpitRun, CockpitShown, CockpitShownRun, CockpitWorktree } from '../../types'
import { agentTotals, sessionsIn, workWords } from './agents.mjs'
import { copyFile, goneWords, isInUse, isOnlyStamped, joinRuns, lostWords, runsFile, runsUnreadWords, splitRuns, standIn, staysThere } from './kept.mjs'
import type { Joined, Origin } from './kept.mjs'
import { buildingPhases, choicesOf, inTheWay, isClosed, isOver, pieceName, placeOf, settledPhases } from './model.mjs'
import type { Plan, Report, Stands } from './model.mjs'
import { STALE_MS, advance, cannotRun, cutText, holdsPlan, isPathIn, isUnderWay, ownerFilesOf, recordsAt, resetWords, runFrom, statusText, stopRow, withOwnerEdits, placeSays } from './run.mjs'
import { Refused, WRITE_TRIES, changeKept, lastKept, lookKept, putKept, readyState } from './storage'
import type { Values } from './storage'
import { FOLDER_COUNTED } from './view.mjs'
import type { StatusFacts } from './status.mjs'
import type { AutoRun } from './view.mjs'
import { putPlan, getSnapshot, getOptions, getContext, getMinute, getRun, putRun, getClosing, getStarts, getWorker, putWorker, getAwaited, getStarting, getWorktree, getSending, getAside, putAside, getKnown, putKnown } from './state'
import { handoffNow } from './budget'
import { NOT_STARTED, carryOn, endRun, passLimit, retryIn, wake } from './judge'
import { closingRow, pressing } from './land'
import { landingTurn } from './landself'
import { BUSY_WAITS, HOOK_LIST_MS, LIST_MS, LONG_WAIT_MS, MINUTE_MS, OTHERS_MS, PATIENT_WAITS, QUIET_MS, SETTLE_MS, STEP_MS, WORK_MS, mem } from './memory'
import { branchAt, currentRoot, isReadable, listFolder, listPieces, plansIn, readBranch, standsAt } from './plans'
import { acted, olderValue, same, spotOf, tellOnce, toldOfFiles } from './project'
import { appendStop } from './prompt'
import { isStarting } from './resume'
import type { Resumed } from './resume'
import { setLine } from './seat'
import { heardState, say, titleOf } from './start'
import { worktreeShown } from './subs'
import { agentsNow, atWork, later, readRuns } from './waits'
import { isInTurn } from './work'
import { agentsListed } from './worktree'

type Held = { root: string; owner: string; plan: string }
/** The stopped run a Go on was asked about: by its plan, session and count no other one is taken for it. */
export type AskedRun = { plan: string; owner: string; sessions: number }
/**
 * `root`: the checkout the stopped run is of; `left`: which uncommitted files
 * are its session's, by the owner's word, when that session left no list.
 */
export type Wish =
  // `follows`: the cockpit starts it by itself, for the owner kept that plan to follow a run; `isTyped`: by the command, and so no part of the turn that it may have come in.
  | { kind: 'start' | 'new'; plan: string; isPicked: boolean; old?: Old; follows?: true; isTyped?: true }
  // `left`: the files that the owner said are the run's; with `isUnsure`, those that nobody was asked about.
  | ({ kind: 'here' | 'fresh'; root: string; left: string[] | null; isUnsure?: true; isAuto?: true } & AskedRun)
  | { kind: 'nudge'; root: string; owner: string }
  | ({ kind: 'resume' } & Resumed)
  | { kind: 'handoff' }
/** The run this checkout held when the owner settled it: the record the answer is for, and what they picked. */
export type Old = AskedRun & { title: string; act: 'aside' | 'first' }

/** The run this process builds or last built, by its repository root, and the session that does. */
export let held: Held | null = null

/**
 * How the run's last main turn ended, until it is acted on: from `dueAt` on, when it left work that will start a turn. `isWhole`: it ends
 * its session, and waits for no turn; `stopReason`: why its last step stopped; `failure`: the main loop's StopFailure.
 */
export type Ended = { reason: string; answer: string; dueAt: number; isJudged: boolean; isWhole: boolean; stopReason: string | null; failure: string | null }

/** How long a failed turn at a full context waits for its StopFailure before it is judged without one. */
export const FAILURE_MS = 5000

/** The step of `act` in hand, `isStart` when it carries out the owner's word. One that is over was given up: whatever it still hears carries nothing out. */
export type Step = { since: number; isOver: boolean; isStart: boolean }

/** Since when nothing would move the live run. */
let quietSince: number | null = null
/**
 * What a run's record still has to become, by its root, when the disk would
 * not take it: until it is written the run is read as if it were.
 */
type Owed = { owner: string; since: number; change: (run: CockpitRun, now: number) => CockpitRun | null }
export const owed = new Map<string, Owed>()

/** What the stopped session before this one of the run left uncommitted: the run's, at a hand-off inside a phase. */
export let leftBefore: readonly string[] = []

let runTimer: { cancel: () => void } | null = null

// The prompts that are the owner's own words: typed here, or sent from a phone, a channel or Slack.
export const OWNER_ORIGINS = ['composer', 'bridge', 'channel', 'slack-ping']

type LiveRun = CockpitRun & { state: 'running' | 'waiting' }
export const isLive = (run: CockpitRun | null): run is LiveRun => run !== null && (run.state === 'running' || run.state === 'waiting')
export const isHeld = (run: CockpitRun | null, at: string) => run !== null && held !== null && held.root === at && held.owner === run.owner
export const recordsFrom = (value: unknown): Record<string, unknown> => (value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {})

// This process's own run is never stale: the machine may have slept past its stamp.
export function checkedRun(raw: unknown, at: string, now: number): CockpitRun | null {
  const run = runFrom(raw, 0)
  return isHeld(run, at) ? run : runFrom(raw, now)
}

/** The checkout's record in `runs` as it stands here: what is still owed to it counts as done. An owed change is for a live run of its owner alone. */
export function settledRun(runs: Record<string, unknown>, at: string, now: number): { run: CockpitRun | null; due: Owed | undefined } {
  const raw = runs[at]
  const due = owed.get(at)
  // This process owes it, so its stamp says nothing of its session.
  const kept = due === undefined ? null : runFrom(raw, 0)
  if (due === undefined || !isLive(kept) || kept.owner !== due.owner) return { run: checkedRun(raw, at, now), due: undefined }
  const run = due.change(kept, due.since)
  const isListed = run?.state === 'stopped' && run.leftFiles === undefined && mem.leftList?.root === at && mem.leftList.owner === run.owner && Array.isArray(mem.leftList.files)
  return { run: isListed ? { ...run, leftFiles: mem.leftList!.files! } : run, due }
}

/** The files of runs whose copy has not their last change yet, for the disk would not take it: a beat writes it, or the next change of the file. */
const copiesOwed = new Set<string>()

/** Puts the file of runs at `path` into its copy as it stands. */
async function keepCopy($: any, path: string): Promise<void> {
  const kept = await lookKept($, path)
  if (kept.is === 'none' || (kept.is === 'there' && (await putKept($, copyFile(path), kept.value)))) return void copiesOwed.delete(path)
  copiesOwed.add(path)
  if (runTimer === null) startBeat($)
}

/** What stood in the file of runs at `path` when this process last read or wrote it, where the run in it is the one held here, or about to be. */
function ownKept(path: string, at: string): Values | null {
  const last = lastKept(path)
  const run = last === null ? null : runFrom(last.run, 0)
  return isHeld(run, at) || (mem.joining !== null && mem.joining.root === at && mem.joining.owner === run?.owner) ? last : null
}

/** The file of a run that is on here has gone: it is made anew from what stood in it, the runs set aside among it, and the owner is told once. A checkout that is gone itself took its run along. */
async function remadeRuns($: any, at: string, main: string, path: string, own: Values): Promise<Values> {
  if (!(await $.fs.exists(at).catch(() => true))) return {}
  const isMade = await readyState($, main).then(() => putKept($, path, own, 0), () => false)
  if (!isMade) {
    // Another session was first, or the disk will not have it: the next look tries again.
    const kept = await lookKept($, path)
    return kept.is === 'there' ? kept.value : own
  }
  tellOnce($, goneWords(path))
  await keepCopy($, path)
  return own
}

/**
 * What a checkout's file of runs holds, `value`, and as it is to be taken,
 * `shown`. In place of a file that cannot be read stands what this process knows
 * of the run it holds, else the file's copy, else what was read last. For three
 * minutes after that file was written its run counts as on in another session;
 * where no run is known it is not known then whether one is on.
 */
export async function runsKeptAt($: any, at: string): Promise<{ value: Values; shown: Values; isUnread: boolean }> {
  const { main, name } = await spotOf($, at)
  const path = runsFile(main, name)
  const kept = await lookKept($, path)
  const own = ownKept(path, at)
  if (kept.is !== 'unreadable') {
    toldOfFiles.delete(path)
    const value = kept.is === 'none' && own !== null && isUnderWay(runFrom(own.run, 0)) ? await remadeRuns($, at, main, path, own) : kept.value
    return { value, shown: value, isUnread: false }
  }
  if (own !== null) return { value: own, shown: own, isUnread: true }
  const [copy, now] = [await lookKept($, copyFile(path)), await $.clock.now()]
  tellOnce($, runsUnreadWords(path, copy.is === 'there' ? (copy.writtenAt ?? now) : null, now), path)
  const value = copy.is === 'there' ? copy.value : (lastKept(path) ?? {})
  const run = runFrom(value.run, 0)
  const writtenAt = kept.writtenAt ?? now
  if (run !== null) return { value, shown: { ...value, run: standIn(run, writtenAt, now) }, isUnread: true }
  if (Math.abs(now - writtenAt) <= STALE_MS) throw new Refused(placeSays('mayBeOn', path))
  return { value, shown: value, isUnread: true }
}

type Runs = Record<string, unknown>
/** The records of the store that this process took over and that are still there, each by its key, session and stamp: they count no more, and are taken only once. */
const olderTaken = new Set<string>()
const olderId = (key: string, record: any): string => `${key} ${record?.owner} ${record?.stampedAt}`
const untaken = (stored: Runs): Runs => Object.fromEntries(Object.entries(stored).filter(([key, record]) => !olderTaken.has(olderId(key, record))))

/** The auto runs that a session of an older dforge keeps in this profile's store; none where it does not answer. */
async function olderRuns($: any): Promise<Runs> {
  return untaken(recordsFrom(await olderValue($, 'runs').catch(() => null)))
}

/** Takes out of the store what was taken over; what it does not give up now it is asked for again. */
async function dropTaken($: any): Promise<void> {
  const ids = [...olderTaken]
  await changeStored($, 'runs', stored => (Object.keys(untaken(stored)).length === Object.keys(stored).length ? undefined : untaken(stored)), BUSY_WAITS)
  for (const id of ids) olderTaken.delete(id)
}

/** When what an older dforge keeps of each checkout was last looked through for what goes into its file. */
export const olderSeenAt = new Map<string, number>()
/** The runs of the checkout at `at` as run.mjs takes them, the checkout's own under `at`, and whence each one is: read at each look, for an older session may start one at any time. */
export async function joinedAt($: any, at: string): Promise<Joined> {
  const [{ shown }, stored, now] = [await runsKeptAt($, at), await olderRuns($), await $.clock.now()]
  // What gives way is told: a session that nobody sees leaves it to one that is seen.
  if (mem.isInteractive && now - (olderSeenAt.get(at) ?? -Infinity) >= MINUTE_MS && (olderTaken.size > 0 || recordsAt(stored, at).length > 0)) {
    olderSeenAt.set(at, now)
    later($, () => takeOlderRuns($, at))
  }
  return joinRuns(shown, stored, at, now, isHeld(runFrom(shown.run, 0), at))
}
export async function runsAt($: any, at: string): Promise<Runs> {
  return (await joinedAt($, at)).runs
}

export async function readRun($: any, at: string): Promise<CockpitRun | null> {
  return settledRun(await runsAt($, at), at, await $.clock.now()).run
}

export const IN_OLDER = placeSays('older')

/**
 * Changes the runs of the checkout at `at` with compare-and-set, since every
 * session of it shares the file: `change` gets them as joinedAt does and answers
 * them anew, or undefined to leave them. What it touches of an older dforge's
 * goes into the file and out of the store, unless a session there has it in
 * hand, or, but at a press of the owner's, had it within a day. A file that
 * cannot be read is written anew by a press, and by who holds its run, and by
 * nothing else. Whether it changed anything; a disk that refuses is asked again
 * after each of `waits`, then this throws.
 */
export async function changeRuns($: any, at: string, change: (runs: Runs, now: number, joined: Joined) => Runs | undefined, waits: readonly number[] = PATIENT_WAITS, isPress = false): Promise<boolean> {
  const { main, name } = await spotOf($, at)
  const path = runsFile(main, name)
  const [known, stored, session] = [await runsKeptAt($, at), await olderRuns($), await $.session.id()]
  const mayMend = isPress || ownKept(path, at) !== null
  if (known.isUnread && !mayMend) throw new Refused(`${path} cannot be read.`)
  let split = null as ReturnType<typeof splitRuns> | null
  let isReal = false
  const changed = (read: Values, now: number): Values | undefined => {
    // Git may take the file away in the middle of this: what stood there a moment ago counts.
    const isGone = Object.keys(read).length === 0
    const value = isGone ? known.value : read
    const file = value === known.value ? known.shown : value
    const joined = joinRuns(file, untaken(stored), at, now, isHeld(runFrom(file.run, 0), at))
    const next = change(joined.runs, now, joined)
    split = next === undefined ? null : splitRuns(joined, next, at, now)
    if (split === null) return undefined
    if (split.taken.some(one => staysThere(one, now, session, isPress))) throw new Refused(IN_OLDER)
    // A copy's run that only counts as on stays what it is.
    const after = { ...value, ...split.file, ...(split.file.run === file.run ? { run: value.run ?? null } : {}) }
    const before = { run: null, aside: {}, ...value }
    isReal = isGone || !isOnlyStamped(before, after)
    return same(before, after) ? undefined : after
  }
  // No folder is made for a change that needs no write.
  if (changed(known.value, await $.clock.now()) !== undefined) {
    await readyState($, main)
    await changeKept($, path, changed, waits, mayMend ? () => known.value : undefined)
  }
  const done = split as ReturnType<typeof splitRuns> | null
  if (done === null) return false
  for (const { key, record } of [...done.taken, ...done.spent]) olderTaken.add(olderId(key, record))
  if (isReal || known.isUnread || copiesOwed.has(path)) await keepCopy($, path)
  if (olderTaken.size > 0) await dropTaken($).catch(() => undefined)
  for (const one of done.lost) say($, lostWords(one, await $.clock.now()))
  return true
}

/**
 * Changes the checkout's own run: `change` answers the new record, null to
 * forget it, or undefined to leave it; what is owed to the record is written
 * with it. Answers the record as it then stands.
 */
export async function changeRun($: any, at: string, change: (run: CockpitRun | null, now: number) => CockpitRun | null | undefined, waits: readonly number[] = BUSY_WAITS, isPress = false): Promise<CockpitRun | null> {
  let known: Owed | undefined
  let left: CockpitRun | null = null
  await changeRuns(
    $,
    at,
    (runs, now) => {
      known = owed.get(at)
      const { run, due } = settledRun(runs, at, now)
      const changed = change(run, now)
      left = changed === undefined ? run : changed
      // With nothing due another session has the record, or it is live no longer: nothing is owed to it.
      if (changed === undefined && due === undefined) return undefined
      const { [at]: _, ...others } = runs
      return left === null ? others : { ...others, [at]: left }
    },
    waits,
    isPress,
  )
  if (known !== undefined && owed.get(at) === known) owed.delete(at)
  return left
}

/** The record on show for the checkout, where a session of an older dforge has it in hand; null for any other. */
export async function inOlder($: any, at: string): Promise<Origin | null> {
  const { origins } = await joinedAt($, at)
  return isInUse(origins[at], await $.clock.now(), await $.session.id()) ? origins[at]! : null
}

/** The runs of an older dforge that nobody stamped for a day go into the checkout's file; and what the store would not give up before goes. */
async function takeOlderRuns($: any, at: string): Promise<void> {
  if (olderTaken.size > 0) await dropTaken($)
  const session = await $.session.id()
  await changeRuns($, at, (runs, now, { origins }) => {
    const due = Object.keys(runs).filter(key => origins[key]?.at === 'store' && !staysThere(origins[key], now, session, false))
    // Each anew under its key: that alone makes it one that was changed.
    return { ...runs, ...Object.fromEntries(due.map(key => [key, { ...(runs[key] as CockpitRun) }])) }
  })
}

/**
 * Changes a value of the store with compare-and-set: `change` answers the new
 * one, or undefined to leave it. Only what an older dforge kept there is changed:
 * what was taken over goes, and the owner's Stop reaches a run that one of its
 * sessions has in hand. Whether it was written; a store that rejects is asked
 * again after each of `waits`, then this throws.
 */
export async function changeStored($: any, key: string, change: (kept: Record<string, unknown>, now: number) => Record<string, unknown> | undefined, waits: readonly number[]): Promise<boolean> {
  let misses = 0
  for (let failures = 0; misses < WRITE_TRIES; ) {
    const kept = await $.store.get(key, { isVersioned: true }).catch(() => null)
    if (kept !== null) {
      const next = change(recordsFrom(kept.value), await $.clock.now())
      if (next === undefined) return false
      const written = await $.store.set(key, next, { ifVersion: kept.version }).catch(() => null)
      if (written?.isSet) return true
      if (written !== null) {
        misses += 1
        continue
      }
    }
    if (failures === waits.length) break
    await $.clock.sleep(waits[failures]!)
    failures += 1
  }
  throw new Error(`the store's ${key} are busy`)
}

export type PlanAt = { path: string; plan: Plan; text: string; phasesDone: number; hasReport: boolean; isReported: boolean; report: Report | null; isClosed: boolean; stands: Stands; note: string | null; noteMtimeMs: number }

/** A run's plan and what stands beside it; null when it cannot be read. */
export async function planAt($: any, at: string, path: string, isNow = false): Promise<PlanAt | null> {
  const listing = await listFolder($, at, placeOf(path).folder).catch(() => null)
  if (listing === null) return null
  const one = (await plansIn($, at, [listing])).found.find(plan => plan.path === path)
  if (one === undefined) return null
  const { plan, text, note, report } = one
  const branch = plan.branch === null ? undefined : await (isNow ? readBranch($, at) : branchAt($, at))
  return {
    path,
    plan,
    text,
    // One left out for an item is settled: a run that leaves it goes on.
    phasesDone: settledPhases(plan.phases).length,
    hasReport: report !== null,
    // One that cannot be read finishes no run.
    isReported: isReadable(report),
    report,
    isClosed: one.isClosed,
    stands: await standsAt($, at, plan, branch),
    note: note?.path ?? null,
    noteMtimeMs: note?.mtimeMs ?? 0,
  }
}

/** The same for a start or a Go on: the branch is asked now, however slow. */
export function planNow($: any, at: string, path: string): Promise<PlanAt | null> {
  return planAt($, at, path, true)
}

/** The waits before a plan that another program holds is read again. */
const HELD_WAITS = [500, 2000, 5000]
/** The same where a run hangs on it with nobody there to ask again: one that is held for a moment is waited for; null when it stays out of reach. */
export async function planSoon($: any, at: string, path: string): Promise<PlanAt | null> {
  for (const wait of [...HELD_WAITS, null]) {
    const plan = await planNow($, at, path)
    // One that is listed and cannot be read has no text.
    if (plan !== null && plan.text !== '') return plan
    if (wait !== null) await $.clock.sleep(wait)
  }
  return null
}

/** The title of the plan that is being built in this checkout and stands in the way of starting this one; null when none does. */
export async function blockerAt($: any, at: string, plan: PlanAt): Promise<string | null> {
  const { found } = await plansIn($, at, (await listPieces($, at, true)).listings)
  if (!found.some(one => one.plan.branch !== null)) return null
  return inTheWay(found, plan, await readBranch($, at))?.plan.title ?? null
}

/** Where a plan is built, in the words of a refusal. */
export const placed = ({ path, stands, plan }: { path: string; stands: Stands; plan: Plan }) => ({ path, stands, worktree: plan.worktree, branch: plan.branch })

/** Whether a checkout stands on its repository's default branch. The engine names none with no remote, nor for one that was added by hand: the names that git gives a first branch are taken for it then. */
export const isOnDefault = (copy: any): boolean => typeof copy?.branch === 'string' && (copy.defaultBranch ? [copy.defaultBranch] : ['main', 'master']).includes(copy.branch)

/** The checkout's commit, or the one given when it cannot be read. */
export async function headAt($: any, at: string, last: string | null): Promise<string | null> {
  const copy = await $.vcs.detect({ path: at }).catch(() => null)
  return typeof copy?.revision === 'string' ? copy.revision : last
}

/** What is in an untracked folder that holds a file named by itself: its files, and the folders beside those that do too. */
async function entriesOf($: any, at: string, folder: string, isHolder: (path: string) => boolean): Promise<string[]> {
  const base = folder.replace(/\/$/, '')
  const paths: string[] = []
  for (const one of await $.fs.list(`${at}/${base}`)) {
    const path = `${base}/${one.name}`
    if (one.kind !== 'dir') paths.push(path)
    else if (isHolder(path)) paths.push(...(await entriesOf($, at, path, isHolder)))
    else paths.push(`${path}/`)
  }
  return paths
}

/** A folder with more untracked files than this is named itself, with their number. */
const FOLDER_LISTED = 200

/** `folders`: how many files each folder in `files` holds that is too big to list. */
export type Uncommitted = { files: string[]; folders: Record<string, number>; conflicts: string[] }

/** The untracked files in these folders as the engine lists them; null where it does not say. */
async function untrackedIn($: any, at: string, folders: string[]): Promise<string[] | null> {
  try {
    const { files } = await $.vcs.diff({ path: at, vcs: 'git', base: 'head', paths: folders.map(one => one.replace(/\/$/, '')), isStatOnly: true })
    return Array.isArray(files) ? files.filter(one => one.isUntracked).map(one => one.path) : null
  } catch {
    return null
  }
}

/** The files in a folder, read from the disk, what git ignores among them; a repository of its own is named itself. */
async function filesIn($: any, at: string, folder: string): Promise<string[]> {
  const files: string[] = []
  const folders = [folder]
  for (let read = 0; folders.length > 0 && files.length < FOLDER_COUNTED && read < FOLDER_COUNTED; read += 1) {
    const base = folders.shift()!
    const entries = await $.fs.list(`${at}/${base.slice(0, -1)}`)
    if (entries.some((one: { name: string }) => one.name === '.git')) files.push(base)
    else for (const { name, kind } of entries) (kind === 'dir' ? folders : files).push(`${base}${name}${kind === 'dir' ? '/' : ''}`)
  }
  return files.slice(0, FOLDER_COUNTED)
}

/**
 * The uncommitted files that are not the plan's own; null when they cannot be
 * read. Git names an untracked folder alone: here it is named by the files in
 * it, so that none of the owner's hides behind one of the run's. One too big for
 * that is named by its entries when a `known` file is in it: the record names
 * that file, and the two are compared by name.
 */
export async function uncommittedAt($: any, at: string, plan: string, known: readonly string[] = []): Promise<Uncommitted | null> {
  const isHolder = (path: string) => [plan, ...known].some(one => holdsPlan(path, one))
  try {
    const { changes } = await $.vcs.status({ path: at })
    if (!Array.isArray(changes)) return null
    const untracked = changes.map((one: { path: string }) => one.path).filter(path => path.endsWith('/'))
    const listed = untracked.length === 0 ? null : await untrackedIn($, at, untracked)
    const folders: Record<string, number> = {}
    const paths = await Promise.all(
      changes.map(async ({ path }: { path: string }) => {
        if (!path.endsWith('/')) return [path]
        const named = (listed ?? []).filter(one => one.startsWith(path))
        const files = named.length > 0 ? named : await filesIn($, at, path).catch(() => [])
        if (files.length > 0 && files.length <= FOLDER_LISTED) return files
        if (isHolder(path)) return entriesOf($, at, path, isHolder)
        if (files.length > 0) folders[path] = files.length
        return [path]
      }),
    )
    const files = ownerFilesOf(
      paths.flat().map(path => ({ path })),
      plan,
    )
    return { files, folders, conflicts: changes.filter((one: { state?: string }) => one.state === 'conflict').map((one: { path: string }) => one.path) }
  } catch {
    return null
  }
}

export async function ownerFilesAt($: any, at: string, plan: string, known: readonly string[] = []): Promise<string[] | null> {
  return (await uncommittedAt($, at, plan, known))?.files ?? null
}

/**
 * The uncommitted files as a run's session leaves off: listed once, for what is
 * there later may be the owner's. Past `limitMs` the answer is null, and the
 * next call waits for that same list.
 */
export async function listLeft($: any, at: string, owner: string, plan: string, limitMs: number): Promise<string[] | null> {
  if (mem.leftList?.root !== at || mem.leftList.owner !== owner) {
    const reading = ownerFilesAt($, at, plan).then(files => (list.files = files))
    const list: NonNullable<typeof mem.leftList> = { root: at, owner, reading }
    mem.leftList = list
  }
  return within($, mem.leftList!.reading, limitMs)
}

/** What `reading` brings, or null when that takes longer than `limitMs`. */
export function within<T>($: any, reading: Promise<T>, limitMs: number): Promise<T | null> {
  let limit: { cancel: () => void } | undefined
  const late = new Promise<null>(resolve => (limit = $.clock.after(limitMs, () => resolve(null))))
  return Promise.race([reading, late]).finally(() => limit?.cancel())
}

/** Keeps what is uncommitted as the run's stopped session leaves off, once: what comes after is the owner's. */
export async function keepLeft($: any, at: string, owner: string, limitMs = HOOK_LIST_MS, waits: readonly number[] = BUSY_WAITS): Promise<void> {
  const isDue = (run: CockpitRun | null): run is CockpitRun => run !== null && run.state === 'stopped' && run.owner === owner && run.leftFiles === undefined
  const run = await readRun($, at)
  if (!isDue(run)) return
  const leftFiles = await listLeft($, at, owner, run.plan, limitMs)
  if (leftFiles !== null) await changeRun($, at, now => (isDue(now) ? { ...now, leftFiles } : undefined), waits)
}

/** A turn begins in a stopped run's session: the record says so, and the other sessions leave it to that turn. A run that waited for its owner's words goes on with it. */
export async function workAgain($: any): Promise<void> {
  if (held === null) return
  const { root: at, owner } = held
  const isOurs = (run: CockpitRun | null): run is CockpitRun => run !== null && run.state === 'stopped' && run.owner === owner
  const run = await readRun($, at)
  if (isOurs(run)) await changeRun($, at, (now, time) => (isOurs(now) ? { ...now, isTurnOn: true, stampedAt: time } : undefined))
  else if (isTalkedIn(run)) later($, () => heardState($))
}

/**
 * A prompt typed into a stopped run's session starts a turn: what the owner
 * changed up to now is theirs, what the turn changes is the session's, and its
 * end keeps a new list.
 */
export async function takeEdits($: any): Promise<void> {
  if (held === null) return
  const { root: at, owner } = held
  // A list still on its way would lack what this turn changes, or take it for the owner's: whose the files are is asked then.
  if (mem.leftList?.root === at && mem.leftList.owner === owner && mem.leftList.files === undefined) mem.leftList = { root: at, owner, files: null, reading: Promise.resolve(null) }
  const isDue = (run: CockpitRun | null): run is CockpitRun => run !== null && run.state === 'stopped' && run.owner === owner && run.leftFiles !== undefined
  const run = await readRun($, at)
  if (!isDue(run)) return
  const [changes, head] = await Promise.all([ownerFilesAt($, at, run.plan, run.leftFiles), headAt($, at, null)])
  if (changes === null) return
  await changeRun($, at, now => {
    if (!isDue(now)) return undefined
    const { leftFiles: _, ...rest } = withOwnerEdits(now, changes, head)
    return rest
  })
  mem.leftList = null
}

/** What holds the run's next step back: the work its last turn left, and when it goes on all the same; null for nothing. */
export function heldBy(now: number): { what: string; by: number } | null {
  return mem.ended !== null && mem.ended.reason === 'answer' && mem.left.length > 0 && now < mem.ended.dueAt ? { what: workWords(mem.left), by: mem.ended.dueAt } : null
}

/** How long the run waits for what its turn left running; `isWhole`: the session ended with that turn, by its last line, and so it does with the report. */
export async function workWait($: any, isWhole: boolean): Promise<number> {
  if (mem.left.length === 0) return 0
  const isLast = isWhole || (held !== null && (await planAt($, held.root, held.plan).catch(() => null))?.isReported === true)
  // An owner who wrote into the run is waited for, and no work that runs on.
  return mem.hasOwnerTyped && !isLast ? 0 : leftWait(isLast)
}
export const leftWait = (isLast: boolean): number => (mem.left.length === 0 ? 0 : isLast ? OTHERS_MS : WORK_MS)

/** The run's lines begun, beside `mem.linesDrawn`: one whose plan was read slowly never lands on a later one. */
export let linesBegun = 0

/** The line under the prompt, in the run's own session. */
export async function showRun($: any, run: CockpitRun): Promise<string> {
  const no = (linesBegun += 1)
  mem.isRunOn = isLive(run)
  if (mem.isRunOn) await passLimit($, null)
  else if (run.state === 'stopped' && run.kind === 'limit' && run.owner === held?.owner && typeof run.resetsAt === 'number' && !mem.hasOwnerTyped) await passLimit($, { session: run.owner, resetsAt: run.resetsAt })
  // Only these count the plan's choices; a run that has stopped is told without a look at the repository.
  const plan = held !== null && (run.state === 'running' || run.state === 'finished') ? await planAt($, held.root, run.plan) : null
  // A stopped run names the plan kept to follow it.
  const then = held !== null && run.state === 'stopped' && run.then !== undefined ? await thenTitle($, held.root, run.then) : null
  const now = await $.clock.now()
  const text = statusText(run, plan === null ? 0 : choicesOf(plan.text).length, now, mem.retryAt, then, heldBy(now))
  // A finished run whose plan is closed has no row in Plans, and so no Dismiss: its line goes with it.
  if (run.state === 'finished' && plan !== null && isOver(plan.plan, plan.report)) letGo($)
  // A later one, which had no plan to read, is drawn by now.
  if (no > mem.linesDrawn) {
    mem.linesDrawn = no
    showLine($, text)
  }
  await showRunRow($).catch(() => undefined)
  return text
}

/** What the owner hears of the plan kept to follow a run once they have taken that run's end into their hands: it waits for their press, as its landing does. */
export async function waitsToo($: any, at: string, then: string): Promise<string> {
  return `"${await thenTitle($, at, then)}" does not start by itself now: /dforge:cockpit run ${then} starts it.`
}

/** The title of the plan kept to follow a run, else its path. */
export async function thenTitle($: any, at: string, path: string): Promise<string> {
  const plan = await planAt($, at, path).catch(() => null)
  return plan === null ? path : titleOf(plan.plan.title)
}

/** The line and the row of a live run, drawn again: what they said of a retry, or of work it waits for, is past. */
export async function showLive($: any): Promise<void> {
  if (held === null) return
  const run = await readRun($, held.root)
  if (isLive(run) && isHeld(run, held.root)) await showRun($, run)
}

/** The engine draws the plugin's name ahead of the line. */
export function showLine($: any, text: string): void {
  // One line for the plugin: the waiting pick's first.
  if (held !== null && mem.modeWait === null) setLine($, text.replace(/^dforge /, ''))
}

/** The run's row in Plans, from the record: each second while placed, and at once when this session moves it. */
export async function showRunRow($: any): Promise<void> {
  const no = (mem.rowsBegun += 1)
  await drawRunRow($, await readRuns($, await currentRoot($)), no)
}

/** Draws the run as reading `no` found it, unless a later reading is drawn. */
export async function drawRunRow($: any, { run, asides }: { run: CockpitRun | null; asides: Record<string, CockpitRun> }, no: number): Promise<void> {
  const at = await currentRoot($)
  const isOurs = isHeld(run, at)
  // A start or a Go on names this session before it holds the run.
  const isElsewhere = isLive(run) && !isOurs && run.owner !== (await $.session.id())
  const drawn = await getRun($)
  // The plan kept to follow a stopped run, by its title: read once, for this is drawn each second.
  const kept = run?.state === 'stopped' ? run.then : undefined
  const then = kept === undefined ? null : drawn?.run.then === kept && drawn.then !== null ? drawn.then : await thenTitle($, at, kept)
  const isOn = isOurs && isLive(run)
  const value = run === null ? null : { run, isElsewhere, isHere: isOurs, isTurnRunning: isOurs && mem.isTurnLive, retryAt: isOn ? mem.retryAt : null, waits: isOn ? heldBy(await $.clock.now()) : null, then }
  if (no < mem.rowsDrawn) return
  mem.rowsDrawn = no
  if (!same(drawn, value)) await putRun($, now => (no === mem.rowsDrawn ? value : now))
  if (!same(await getAside($), asides)) await putAside($, () => asides)
}

/** What Plans says of an auto run: the one of this plan, or that it can have one; nothing of a plan built elsewhere. */
export function autoRunOf(shownRun: CockpitShownRun | null, shown: CockpitShown, asides: Record<string, CockpitRun> = {}): AutoRun | null {
  if (shown.stands !== 'here') return null
  if (shownRun !== null && shownRun.run.plan === shown.path) {
    return { record: shownRun.run, isElsewhere: shownRun.isElsewhere, isTurnRunning: shownRun.isTurnRunning, canGoOn: mem.isTerminal, retryAt: shownRun.retryAt }
  }
  const aside = asides[shown.path]
  if (aside !== undefined) return { record: aside, isElsewhere: false, isTurnRunning: false, canGoOn: false, retryAt: null, isAside: true }
  if (shown.plan === null || shown.error !== null || (shownRun !== null && shownRun.run.state !== 'finished')) return null
  const { plan, report } = shown
  // A plan in its way is named when it is asked for: a button that is not there says nothing.
  return cannotRun({ ...placed({ ...shown, plan }), isTerminal: mem.isTerminal, approved: plan.approved, isClosed: isClosed(plan, report), hasReport: report !== null, building: buildingPhases(plan.phases), phasesUnread: plan.phasesUnread, blocker: null }) === null ? 'offer' : null
}

/**
 * Whether the shown plan has a phase marked building from before this session
 * and no run that would say more: what a crash leaves.
 */
function isLeftHalf(shownRun: CockpitShownRun | null, shown: CockpitShown, startedAt: number | undefined): boolean {
  if (shown.plan === null || shown.error !== null || shown.plan.closed !== null || buildingPhases(shown.plan.phases).length === 0) return false
  const hasRun = shownRun !== null && shownRun.run.plan === shown.path && shownRun.run.state !== 'finished'
  return !hasRun && startedAt !== undefined && shown.mtimeMs < startedAt
}

/** What of the cockpit's state says how the plan on show stands. */
type PlanSeen = { shown: CockpitShown; shownRun: CockpitShownRun | null; asides: Record<string, CockpitRun>; startedAt: number | undefined; now: number; worktree: CockpitWorktree | null; sending: string | null; begins: string | null; closes: CockpitClosing | null; starts: { plan: string; mode: string } | null; worker: { plan: string; id: string } | null; awaited: { path: string; parts: CockpitAwaited[] } | null; takes: CockpitHandoff['takes'] }

/** The facts of the plan on show, for statusOf, Plans and the card above the input alike: put together here alone, so that no two of them say different things of it. */
export function planFacts({ shown, shownRun, asides, startedAt, now, worktree, sending, begins, closes, starts, worker, awaited, takes }: PlanSeen): StatusFacts {
  const { path } = shown
  const run = autoRunOf(shownRun, shown, asides)
  const isOwnRun = shownRun !== null && shownRun.run.plan === path
  const own = worktree?.path === path ? worktree : null
  const isOld = isLeftHalf(shownRun, shown, startedAt)
  const other = isOld && worker?.plan === path ? worker.id : null
  // Another session at work on it comes first; else what a line of the owner's took up here is being built.
  const isTaken = other === null && takes?.plan === path && takes.startedAt === startedAt && buildingPhases(shown.plan?.phases ?? null).includes(takes.n)
  const closed = closingRow(closes, pieceName(path), sending)
  return {
    plan: shown.error === null ? shown.plan : null,
    path,
    note: shown.note,
    error: shown.error,
    last: shown.plan,
    report: shown.report,
    run,
    choices: shown.choices,
    now,
    isLeft: isOld && !isTaken,
    stands: shown.stands,
    worktree: worktreeShown(own?.view ?? null, now),
    land: own?.land && !closed ? { ...own.land, isSending: sending === pieceName(path) } : null,
    landing: closed?.landing ?? own?.landing ?? null,
    // After a reload no start waits, whatever the state still says.
    startsAfter: mem.modeWait !== null && starts?.plan === path ? starts.mode : null,
    isStarting: isStarting() && begins === path,
    waitsFor: awaited?.path === path ? awaited.parts : [],
    waits: isOwnRun ? shownRun.waits : null,
    then: isOwnRun ? shownRun.then : null,
    worker: other,
  }
}

/** The same, read now: for a key, and for whatever draws outside the pane; null with no plan on show. */
export async function factsNow($: any): Promise<StatusFacts | null> {
  const [snapshot, shownRun, asides, context, now, worktree, pressed, starts, worker, begins, closes, awaited, { takes }] = await Promise.all([getSnapshot($), getRun($), getAside($), getContext($), getMinute($), getWorktree($), getSending($), getStarts($), getWorker($), getStarting($), getClosing($), getAwaited($), handoffNow($)])
  return snapshot?.shown ? planFacts({ shown: snapshot.shown, shownRun, asides, startedAt: context?.startedAt, now, worktree, sending: pressing.has('send') ? pressed : null, begins, closes, starts, worker, awaited, takes }) : null
}

/** Which other session works in this checkout while a phase of the plan on show is marked from before this one: nothing was left half built then. The list of sessions is a process, asked for in that case alone. */
export async function readWorker($: any): Promise<void> {
  const [snapshot, shownRun, context, { hidden }] = await Promise.all([getSnapshot($), getRun($), getContext($), getOptions($)])
  const shown = snapshot?.shown ?? null
  const isAsked = shown !== null && shown.stands === 'here' && !hidden.includes('plans') && isLeftHalf(shownRun, shown, context?.startedAt)
  const list = isAsked ? await agentsListed($, LIST_MS) : null
  const own = await $.session.id()
  const other = list === null ? undefined : sessionsIn(list, await currentRoot($)).find(one => isInTurn(one, own))
  const value = other === undefined ? null : { plan: shown!.path, id: other.id }
  if (!same(await getWorker($), value)) await putWorker($, () => value)
}

/** Beside a stop that the terminal cannot tell by a notice of its own, as Windows Terminal cannot: the owner's setting that rings in each. */
const UNHEARD = 'To hear the next one: /config, Local notifications, Terminal bell.'
/** A stop, told: a native notification where a channel sends one, and its row in the transcript, which says how to go on; a stop the cockpit carries on by itself is nobody's news, but for a limit's wait, whose row says when. */
export async function tellStop($: any, run: CockpitRun, at: string, text: string): Promise<void> {
  acted($, 'waits')
  // Their own Escape is no news to its owner.
  const unsent = run.auto === true || run.kind === 'interrupted' ? null : await notify($, text, at, run.plan)
  const row = stopRow(run, await $.clock.now(), at)
  if (row !== null) await appendStop($, unsent === 'no-channel' ? { ...row, why: [row.why, UNHEARD].filter(Boolean).join(' ') } : row)
}

/** A native notification, or a line in the transcript where no channel sends one. */
export async function tellOwner($: any, text: string, at: string, plan: string): Promise<void> {
  acted($, 'waits')
  // The engine draws `dforge: ` ahead of a log line: the status words lose their own.
  if ((await notify($, text, at, plan)) !== null) say($, text.replace(/^dforge /, ''))
}

const NOTICE_TITLE = 60
/** A native notification, headed with the plan and the folder that it speaks of: its owner may have several terminals open. Why no channel sent it, in the host's word; null once one did. */
export async function notify($: any, text: string, at: string, plan: string, key = 'auto-run'): Promise<string | null> {
  const title = `dforge · ${cutText(await thenTitle($, at, plan), NOTICE_TITLE)} · ${at.split('/').pop()}`
  const sent = await $.ui.notify(text, { title, key }).catch(() => null)
  return sent?.isSent === true ? null : (sent?.reason ?? 'refused')
}

/** Each minute: the run this process follows, and what it owes to any. */
function startBeat($: any): void {
  runTimer?.cancel()
  runTimer = $.clock.every(MINUTE_MS, () => void beat($).catch(() => undefined))
}

/** With no run to follow and nothing owed there is no beat. */
function restBeat(): void {
  if (held !== null || owed.size > 0 || copiesOwed.size > 0) return
  runTimer?.cancel()
  runTimer = null
}

export function cancelRetry(): void {
  mem.retryTimer?.cancel()
  mem.retryTimer = mem.retryAt = null
}

/** This process stops following its run: the record stays, the line goes. */
export function letGo($: any): void {
  held = null
  mem.ended = null
  mem.isRunOn = false
  cancelRetry()
  mem.waitTimer?.cancel()
  mem.waitTimer = null
  restBeat()
  // A pick that waits for the mode keeps its line.
  if (mem.modeWait === null) setLine($, undefined)
}

/** `stop`: what the run goes on from, null at its start and at a hand-off. */
export function follow($: any, at: string, owner: string, plan: string, stop: CockpitRun | null): void {
  // The pane turns to the plan of a run that starts, whichever the owner looked at before.
  if (held?.plan !== plan) later($, () => putPlan($, () => null))
  held = { root: at, owner, plan }
  leftBefore = stop?.leftFiles ?? []
  const of = `${at}\n${plan}`
  // A process that did not see the run's last session has the record's word for what it left.
  if (mem.runFiles.of !== of) mem.runFiles = { of, files: new Set(leftBefore.filter(path => !isPathIn(path, stop!.ownerFiles)).map(path => `${at}/${path}`)) }
  mem.isTakenUp = false
  mem.ended = null
  mem.hasOwnerTyped = false
  mem.isResetTold = false
  mem.isRunOn = true
  quietSince = null
  mem.leftList = null
  startBeat($)
  later($, () => keepKnown($))
}

/** Has the host hold what only this process knows of the run it follows, as it stands. */
export async function keepKnown($: any): Promise<void> {
  if (held === null) return
  // Where a command writes is kept by nobody else.
  const work = mem.left.map(({ output: _, ...one }) => one)
  const known: CockpitKnown = { root: held.root, owner: held.owner, ended: mem.endHeard ?? mem.ended, left: work, retryAt: mem.retryAt, hasOwnerTyped: mem.hasOwnerTyped, isRunsTurn: mem.isRunsTurn, files: [...mem.runFiles.files], isTakenUp: mem.isTakenUp }
  if (!same(await getKnown($), known)) await putKnown($, () => known)
}

/** How long after its last stamp a live run is taken for one whose process died: its session stamps it each minute. */
const RENEWED_MS = 1.5 * MINUTE_MS

/** What the session does as the plugin is loaded, asked of the host: what is heard of it meanwhile is the newer word. */
export async function askDoing($: any): Promise<void> {
  const before = mem.doing
  const { state } = await $.session.info().catch(() => ({ state: undefined }))
  if (state !== undefined && mem.doing === before) mem.doing = { ...state }
}

/**
 * The run whose record names this very session as its builder, at a start of
 * the session or of this plugin. Where this process followed it, only the
 * plugin was loaded anew, by an update or for a worker that was lost: the run
 * goes on as if nothing had been. A new process carries a wait on, for one
 * session alone takes a run up. A live run it leaves to its stamp: `claude
 * --continue` in a second terminal opens the conversation of a run that the
 * first one still builds. A record that cannot be read is asked for again each
 * minute, until its stamp is old.
 */
export async function followAgain($: any, tries = 3): Promise<void> {
  const [known, id] = [await getKnown($), await $.session.id()]
  const isKnown = known?.owner === id
  const at = isKnown ? known!.root : await currentRoot($)
  // The turn found at work stays the run's while its record is looked for: nothing in it is the owner's word. Said ahead of
  // the look, which may last into another turn, and never taken back: a landing marks its own turn meanwhile.
  if (isKnown && known!.isRunsTurn && tries === 3 && held === null && (await $.session.info().catch(() => ({ state: undefined }))).state?.status !== 'idle') {
    mem.isRunsTurn = true
    mem.hasOwnerTyped = known!.hasOwnerTyped
  }
  const run = await readRun($, at).catch(() => undefined)
  if (run === undefined && tries > 1) {
    return void $.clock.after(MINUTE_MS, () => void followAgain($, tries - 1).catch(() => undefined))
  }
  if (!run || run.owner !== id || held !== null) return
  if (!isKnown && isLive(run)) return void $.clock.after(RENEWED_MS, () => void tellClosed($, at, run).catch(() => undefined))
  if (!isKnown && run.auto !== true) return tellStale($, at, id)
  await askDoing($)
  const now = await $.clock.now()
  // From here on nothing is waited for until all is taken back: what `follow` has the host hold would lack it.
  follow($, at, id, run.plan, run.state === 'stopped' ? run : null)
  // A turn found at work is the run's, and so is one that a Stop came to, to its end.
  mem.isRunsTurn = mem.doing.status !== 'idle' && (isLive(run) || (isKnown && known!.isRunsTurn) || landingTurn() !== null)
  mem.idleSince = now
  if (isKnown) {
    ;({ hasOwnerTyped: mem.hasOwnerTyped, isTakenUp: mem.isTakenUp } = known!)
    mem.left = known!.left.map(one => ({ ...one, output: null }))
    // The last turn of a finished run has been judged.
    mem.ended = run.state === 'finished' ? null : known!.ended
    for (const path of known!.files) mem.runFiles.files.add(path)
    for (const one of mem.left) atWork.set(one.id, one)
    if (mem.ended !== null) $.clock.after(Math.max(0, mem.ended.dueAt - now), () => wake($))
    if (known!.retryAt !== null && isLive(run)) retryIn($, id, Math.max(SETTLE_MS, known!.retryAt - now), now)
  }
  // What the session waits on for its owner is told as at any other time.
  await (isLive(run) ? heardState($) : showRun($, run))
}

/** A run whose conversation a new process opened, a while later: nobody stamped it since, so the process that built it is gone, and its owner is told. */
async function tellClosed($: any, at: string, seen: CockpitRun): Promise<void> {
  const closed = await changeRun($, at, (now, time) => (isLive(now) && now.owner === seen.owner && now.stampedAt === seen.stampedAt ? advance(now, { act: 'stop', kind: 'closed' }, time) : undefined), PATIENT_WAITS)
  if (closed?.kind === 'closed' && closed.owner === seen.owner) await tellOwner($, statusText(closed, 0, closed.stampedAt), at, closed.plan)
}

/** The same for one that nobody has stamped for long as its conversation opens: the record still has it live, or waiting. The transcript has it by the line of this start, or the pane shows it. */
async function tellStale($: any, at: string, owner: string): Promise<void> {
  const kept = runFrom((await runsAt($, at))[at], 0)
  if (kept === null || !isUnderWay(kept)) return
  let isMine = false
  const run = await changeRun($, at, now => ((isMine = now?.state === 'stopped' && !isUnderWay(now) && now.owner === owner) ? now : undefined), PATIENT_WAITS)
  if (isMine && run !== null) await notify($, statusText(run, 0, await $.clock.now()), at, run.plan)
}

/** Keeps a change of a record that the disk would not take: `beat` writes it, and so does every other change of the record. */
export function owe($: any, at: string, owner: string, since: number, change: Owed['change']): void {
  owed.set(at, { owner, since, change })
  if (runTimer === null) startBeat($)
}

/** Whether a turn, an agent of it, or what follows from it still works here. */
export const isBusy = () => mem.isTurnLive || mem.ended !== null || mem.doing.status !== 'idle'

/** A stopped run whose last turn has ended. */
export function turnOver(run: CockpitRun): CockpitRun {
  const { isTurnOn: _, ...rest } = run
  return rest
}

/** A run that waits for the owner who talks in its session: it goes on only by a turn or by their word. */
export const isTalkedIn = (run: CockpitRun | null): run is LiveRun => run?.state === 'waiting' && run.waitingFor === 'you'

/** The last of `mem.waitsBegun` that the run's record has. */
let waitsKept = 0

/** The record with what the session does now, running or waiting on the owner; undefined when it says so already. */
export function asDoing(run: LiveRun, time: number): LiveRun | undefined {
  const { status, waitingFor } = mem.doing
  const isWaiting = status === 'waiting'
  // The host says busy with no turn too: while it compacts, and for an agent that works on.
  if (!isWaiting && !mem.isTurnLive && isTalkedIn(run)) return undefined
  if (isWaiting ? run.state === 'waiting' && run.waitingFor === waitingFor && waitsKept === mem.waitsBegun : run.state === 'running') return undefined
  const { waitingFor: _, waitedAt: __, ...rest } = run
  return isWaiting ? { ...rest, state: 'waiting', stampedAt: time, waitedAt: time, ...(waitingFor === undefined ? {} : { waitingFor }) } : { ...rest, state: 'running', stampedAt: time }
}

/** Changes the run's record by what the session does, and notes the wait that it then has: whoever wrote it, the next writer leaves its time as it stands. */
export async function changeDoing($: any, at: string, change: Parameters<typeof changeRun>[2]): Promise<CockpitRun | null> {
  let begun = mem.waitsBegun
  const run = await changeRun(
    $,
    at,
    (now, time) => {
      begun = mem.waitsBegun
      return change(now, time)
    },
    PATIENT_WAITS,
  )
  if (run?.waitedAt !== undefined) waitsKept = begun
  return run
}

/** Gives up the step in hand: the next one may begin, and this one carries nothing out. */
export function giveUp(): void {
  if (mem.acting === null) return
  mem.acting.isOver = true
  mem.acting = null
  // Its clear may never answer: the next one is the owner's.
  mem.isOwnClear = false
}

/** The backstop: why the followed run, a live one, stands still, when nothing would start its next step; null while something would. */
async function stuckWhy($: any): Promise<string | null> {
  const now = await $.clock.now()
  if (!mem.isRunOn || held === null || owed.has(held.root)) {
    quietSince = null
    return null
  }
  if (mem.acting !== null) {
    quietSince = null
    if (now - mem.acting.since < STEP_MS) return null
    giveUp()
    return 'a step of the cockpit had not ended after five minutes.'
  }
  const { state } = await $.session.info().catch(() => ({ state: undefined }))
  // A run that waits for its owner is not stuck: they are at the prompt.
  const kept = await readRun($, held.root).catch(() => null)
  if (isTalkedIn(kept) || mem.isTurnLive || (state ?? mem.doing).status !== 'idle' || mem.retryTimer !== null || (mem.ended !== null && now < mem.ended.dueAt)) {
    quietSince = null
    return null
  }
  quietSince ??= now
  return now - quietSince! >= QUIET_MS ? 'its session stood still, and nothing would have started it again.' : null
}

/** Each minute while a run is followed: its stamp, its line, and a limit's reset; and what is owed to a record. */
async function beat($: any): Promise<void> {
  for (const at of [...owed.keys()]) {
    if (at !== held?.root) await changeRun($, at, () => undefined, PATIENT_WAITS).catch(() => undefined)
  }
  for (const path of [...copiesOwed]) await keepCopy($, path).catch(() => undefined)
  if (held === null) return restBeat()
  const { root: at, owner } = held
  const why = await stuckWhy($)
  if (why !== null) await endRun($, NOT_STARTED, { base: { why } })
  const run = await changeDoing($, at, (now, time) => {
    if (now === null || now.owner !== owner) return undefined
    if (isLive(now)) return { ...(asDoing(now, time) ?? now), stampedAt: time }
    // A stop it carries on by itself is stamped: another session reads it as gone without.
    if (now.isTurnOn !== true) return now.auto === true ? { ...now, stampedAt: time } : undefined
    // Another terminal that stops the run cannot tell whether a turn runs here.
    return isBusy() ? { ...now, stampedAt: time } : turnOver(now)
  })
  if (held === null || held.owner !== owner) return
  if (run === null || run.owner !== owner) return letGo($)
  if (!isBusy()) await keepLeft($, at, owner, LIST_MS, PATIENT_WAITS)
  await showRun($, run)
  if (run.state === 'running') await tellAgents($, at, run.plan)
  // A take-up in hand is not begun again.
  if (run.state === 'stopped' && run.auto === true) {
    if (mem.acting === null) await carryOn($)
  }
  else if (run.state === 'stopped' && run.kind === 'limit' && typeof run.resetsAt === 'number' && run.resetsAt <= (await $.clock.now()) && !mem.isResetTold) {
    mem.isResetTold = true
    await tellOwner($, resetWords(run), at, run.plan)
  }
  if (mem.wish !== null || mem.ended !== null) wake($)
}

/**
 * A run that goes on whose session has waited for its agents for an hour since
 * its last turn: its owner hears once what it waits for, and nothing is
 * stopped. Between two turns the host says busy for an agent alone, and a
 * command has had its time by then; a try after an API error is told of
 * elsewhere.
 */
async function tellAgents($: any, at: string, plan: string): Promise<void> {
  if (mem.isAgentsTold || mem.isTurnLive || mem.retryTimer !== null || (await $.clock.now()) - mem.idleSince < LONG_WAIT_MS) return
  const { state } = await $.session.info().catch(() => ({ state: undefined }))
  if ((state ?? mem.doing).status !== 'busy') return
  mem.isAgentsTold = true
  const agents = agentTotals(await agentsNow($)).running.map(() => ({ kind: 'agent' }))
  await tellOwner($, `dforge auto run has waited for ${workWords(mem.left.length > 0 ? mem.left : agents) || 'an agent'} for over an hour`, at, plan)
}
