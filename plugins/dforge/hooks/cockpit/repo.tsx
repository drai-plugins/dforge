// Reading the repository: its branch and upstream, its worktrees, and the fetch.

import type { CockpitRepo } from '../../types'
import { cockpitFrom } from './kept.mjs'
import { folderKey } from './model.mjs'
import { FETCH_TIMEOUT_MS, fetchFrom, fetchHeadPaths, fetchWords, gitDirOf, repoFrom, trackFrom } from './repo.mjs'
import type { Fetch, FileStat, Track } from './repo.mjs'
import { slash } from './storage'
import { getOptions, getAccount, getRepo, putRepo, getMinute, putMinute, getLeave, putLeave } from './state'
import { MINUTE_MS, mem } from './memory'
import { currentRoot, readAccount } from './plans'
import { acted, changeCockpit, cockpitAt, loadOptions, olders, same } from './project'
import { readBelow } from './remove'
import { isLive, olderSeenAt, readRun } from './run'
import { whole } from './seat'
import { isShown, later } from './waits'

const isUnknown = (answer: any) => answer !== null && typeof answer === 'object' && typeof answer.unknown === 'string'

/** How long git's answer on the upstream holds while nothing it reads has changed. */
const TRACK_MS = 60_000
// The upstream's reading, what it was read for and when: git runs again only when that changes.
let trackKept: { sign: string; at: number; track: Track | null } | null = null
// The common git folder of each root, as its .git says: a checkout's layout holds.
const commons = new Map<string, string | null>()
// The linked worktrees of a common folder, listed again only when its worktrees folder changed, or on open and Refresh: a list each read would cost each idle minute.
let worktreesKept: { common: string; mtimeMs: number | null; names: string[] } | null = null

// Whether Repo is shown and unfolded: only then does the cockpit run git or read the fetch times.
async function isRepoOpen($: any): Promise<boolean> {
  const { hidden, collapsed } = await getOptions($)
  return !hidden.includes('repo') && (whole !== null || !collapsed.includes('repo'))
}

/** The common git folder of the checkout at `at`: its .git folder, or what a linked worktree's .git file and commondir name. */
export async function commonOf($: any, at: string): Promise<string | null> {
  if (commons.has(at)) return commons.get(at)!
  const kind = (await $.fs.stat(`${at}/.git`).catch(() => null))?.kind
  const text = kind === 'file' ? await $.fs.read(`${at}/.git`).catch(() => '') : null
  const gitdir = gitDirOf(text, at)
  const commondir = gitdir !== null && kind === 'file' ? await $.fs.read(`${gitdir}/commondir`).catch(() => null) : null
  const common = gitdir === null ? null : fetchHeadPaths({ gitdir, commondir, worktrees: [] }).common
  commons.set(at, common)
  return common
}

/** The names of Git's records of its linked worktrees, listed anew only once the folder they stand in has changed. */
export async function recordNames($: any, common: string, isForced: boolean): Promise<string[]> {
  const mtimeMs = await $.fs.stat(`${common}/worktrees`).then((one: any) => Number(one.mtimeMs), () => null)
  if (isForced || worktreesKept === null || worktreesKept.common !== common || worktreesKept.mtimeMs !== mtimeMs) {
    const listed = await $.fs.list(`${common}/worktrees`).catch(() => [])
    worktreesKept = { common, mtimeMs, names: (Array.isArray(listed) ? listed : []).filter((one: any) => one?.kind === 'dir').map((one: any) => String(one.name)) }
  }
  return worktreesKept.names
}

/** The size and time of every FETCH_HEAD of the repository, null for one not there. */
async function fetchHeads($: any, at: string, isForced: boolean): Promise<FileStat[]> {
  const common = await commonOf($, at)
  if (common === null) return []
  const { paths } = fetchHeadPaths({ gitdir: common, commondir: null, worktrees: await recordNames($, common, isForced) })
  return Promise.all(paths.map(path => $.fs.stat(path).then((one: any) => ({ mtimeMs: Number(one.mtimeMs), size: Number(one.size) }), () => null)))
}

/** How old the last fetch may grow before the cockpit fetches by itself. */
const FETCH_EVERY_MS = 15 * 60_000
// This session's fetch: whether one runs, how the last one failed, and the common folder of the checkout it fetched.
let fetchOwn: { isRunning: boolean; failure: { at: number; words: string } | null; common: string | null } = { isRunning: false, failure: null, common: null }
// When this session last started a fetch.
let fetchTriedAt = 0

// The newest good fetch seen, by common folder, kept with the project too: a failed fetch empties FETCH_HEAD.
const fetchedKept = new Map<string, number>()
// The fetch the card showed last, and of which common folder: a failure on it stays while a fetch runs elsewhere.
let fetchShown: { common: string; fetch: Fetch } | null = null

/** The kept good time of the repository that the checkout at `at` is of; looked up with the project when an empty FETCH_HEAD is newer than it, as another cockpit's good fetch of a remote with no refs leaves it. */
async function keptFetch($: any, at: string, common: string, emptyAt: number | null): Promise<number | null> {
  const held = fetchedKept.get(common) ?? null
  if (held !== null && (emptyAt === null || emptyAt <= held)) return held
  const { fetchedAt } = await cockpitAt($, at).catch(() => ({ fetchedAt: null }))
  if (fetchedAt === null || fetchedAt <= (held ?? 0)) return held
  fetchedKept.set(common, fetchedAt)
  return fetchedAt
}

/** Keeps the time of a good fetch: with the project where dforge is used, elsewhere as long as the session. */
async function keepFetch($: any, at: string, common: string, time: number): Promise<void> {
  const newest = Math.max(time, fetchedKept.get(common) ?? 0)
  fetchedKept.set(common, newest)
  await changeCockpit($, at, value => ({ ...value, fetchedAt: Math.max(newest, cockpitFrom(value).fetchedAt ?? 0) }), []).catch(() => undefined)
}

// A path that is never there: git and ssh ask it for a password, cannot start it, and stop.
function askpassOf($: any) {
  return `${slash($.plugin.root)}/no-askpass-by-design`
}

/** The skills of this plugin, and landing.md there, by their whole path: a session that was cleared finds another version's by its name. */
export function skillsOf($: any) {
  return `${slash($.plugin.root)}/skills`
}
export function rulesOf($: any) {
  return `${skillsOf($)}/verifying/landing.md`
}

/**
 * Whether a fetch may start now: on, Repo open (checked by the caller), the
 * cockpit in sight, due or asked for, and no turn and no auto run live: the
 * run's record is read anew, since the drawn one may lag a tick.
 */
async function isFetchDue($: any, at: string, fetch: Fetch, common: string | null): Promise<boolean> {
  // A fetch still running elsewhere holds back one asked for too, but for a minute alone: one that failed there leaves the same empty file, and the owner waits.
  if (fetchOwn.isRunning || (fetch.busyAt !== null && !mem.isFetchAsked) || !(await getOptions($)).fetch || mem.isTurnLive || !(await isShown($))) return false
  const now = await $.clock.now()
  const last = Math.max(fetch.goodAt ?? 0, fetch.failedAt ?? 0, fetchOwn.common === common ? fetchTriedAt : 0)
  if (mem.isFetchAsked ? now - (fetch.busyAt ?? 0) < MINUTE_MS : now - last < FETCH_EVERY_MS) return false
  // Another session may have turned it off since the last look.
  if (!(await loadOptions($)).fetch) return false
  // Where nobody can tell whether a run is on, one may be.
  const run = await readRun($, at).catch(() => undefined)
  return run !== undefined && !isLive(run)
}

// Git's words in English, whatever language the host speaks: `trackFrom` reads `ahead`, `behind` and `gone`, `fetchWords` drops `fatal: `.
export const GIT_LOCALE = { LC_ALL: 'C', LANGUAGE: 'C' }

/** `git fetch --quiet` of the branch's remote, one at a time, never asking a password; then the repository is read again. */
async function fetchNow($: any, at: string): Promise<void> {
  const startedAt = (fetchTriedAt = await $.clock.now())
  acted($, 'fetch')
  const common = await commonOf($, at)
  fetchOwn = { isRunning: true, failure: fetchOwn.common === common ? fetchOwn.failure : null, common }
  const shown = await getRepo($)
  if (shown?.repo?.fetch) await putRepo($, () => ({ ...shown, repo: { ...shown.repo!, fetch: { ...shown.repo!.fetch!, isRunning: true } } }))
  const askpass = askpassOf($)
  const env = { ...GIT_LOCALE, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', GIT_ASKPASS: askpass, SSH_ASKPASS: askpass, SSH_ASKPASS_REQUIRE: 'force' }
  let failure: { at: number; words: string } | null = null
  try {
    const ran = await $.process.run(['git', 'fetch', '--quiet'], { cwd: at, timeoutMs: FETCH_TIMEOUT_MS, env })
    if (ran?.exitCode !== 0) failure = { at: await $.clock.now(), words: fetchWords({ stderr: String(ran?.stderr ?? ''), exitCode: ran?.exitCode ?? null }, askpass) }
    // A good fetch is kept whatever FETCH_HEAD holds: one of a remote with no refs leaves it empty.
    else if (common !== null) await keepFetch($, at, common, await $.clock.now())
  } catch {
    const now = await $.clock.now()
    failure = { at: now, words: fetchWords({ rejectedAfterMs: now - startedAt }, askpass) }
  }
  fetchOwn = { isRunning: false, failure, common }
  trackKept = null
  await mem.repoRead?.catch(() => undefined)
  await readRepo($, true)
}

/** A new session reads the repository's layout, the upstream and the fetches anew, and asks the store of an older dforge again. */
export function forgetRepo(): void {
  trackKept = null
  commons.clear()
  worktreesKept = null
  fetchOwn = { isRunning: false, failure: null, common: null }
  fetchTriedAt = 0
  mem.isFetchAsked = false
  fetchedKept.clear()
  fetchShown = null
  olders.clear()
  olderSeenAt.clear()
}

/** Repo's row in a linked worktree: its folder's name, the refusal of the last Leave kept while it stands there. */
async function showLinked($: any, at: string, detect: any): Promise<void> {
  const own = typeof detect?.root === 'string' ? slash(detect.root) : at
  const main = typeof detect?.mainRoot === 'string' && detect.mainRoot !== '' ? slash(detect.mainRoot) : null
  const before = await getLeave($)
  const piece = main === null || folderKey(main) === folderKey(own) ? null : own.slice(own.lastIndexOf('/') + 1)
  const value = piece === null ? null : { piece, refusal: before?.piece === piece ? before.refusal : null }
  if (!same(before, value)) await putLeave($, () => value)
}

/** How far the branch stands from its upstream, by `git branch --list`; null when git fails. */
export async function readTrack($: any, at: string, branch: string): Promise<Track | null> {
  try {
    const ran = await $.process.run(['git', 'branch', '--list', branch, '--format=%(upstream:short)%09%(upstream:track,nobracket)'], { cwd: at, timeoutMs: 5_000, env: GIT_LOCALE })
    return ran?.exitCode === 0 ? trackFrom(ran.stdout) : null
  } catch {
    return null
  }
}

// The repository as the engine reads it, and, while Repo is open on a whole
// reading, the upstream by git and the fetch times. A failed read keeps the last
// reading, stale. `isForced` runs git whatever changed (Refresh, open).
export function readRepo($: any, isForced = false): Promise<void> {
  if (mem.repoRead !== null) return mem.repoRead
  let startedAt = 0
  mem.repoRead = (async () => {
    startedAt = mem.lastRepoAt = await $.clock.now()
    // Hidden, Repo is not read at all, by any caller.
    if ((await getOptions($)).hidden.includes('repo')) return
    const at = await currentRoot($)
    // An answer about a root the session has left since is dropped.
    const keep = async (value: CockpitRepo) => {
      if (mem.root === at && !same(await getRepo($), value)) await putRepo($, () => value)
    }
    const before = await getRepo($)
    let session = null
    try {
      session = await $.session.repo()
    } catch {
      // The name falls back to the origin or the root folder.
    }
    try {
      const detect = await $.vcs.detect({ path: at })
      if (mem.root === at) await showLinked($, at, detect).catch(() => undefined)
      const status = detect === null || isUnknown(detect) ? detect : await $.vcs.status({ path: at })
      const reading = repoFrom(session, detect, status)
      const branch = reading.state === null ? (reading.repo?.branch ?? null) : null
      if (branch === null || !(await isRepoOpen($))) {
        await keep({ ...reading, failed: false })
        return
      }
      const stats = await fetchHeads($, at, isForced)
      const sign = JSON.stringify([at, branch, reading.repo?.revision, reading.repo?.unpublished, stats])
      const now = await $.clock.now()
      if (isForced || trackKept === null || trackKept.sign !== sign || now - trackKept.at >= TRACK_MS) trackKept = { sign, at: now, track: await readTrack($, at, branch) }
      const track = trackKept.track
      const common = await commonOf($, at)
      const empties = stats.flatMap(one => (one !== null && Number.isFinite(one.mtimeMs) && !(one.size > 0) ? [one.mtimeMs] : []))
      const kept = common === null ? null : await keptFetch($, at, common, empties.length === 0 ? null : Math.max(...empties))
      // This session's fetch counts only in the repository it fetched.
      const own = common !== null && fetchOwn.common === common ? fetchOwn : null
      const shown = common !== null && fetchShown?.common === common ? fetchShown.fetch : null
      const fetch = fetchFrom(stats, kept, own, await $.clock.now(), shown)
      if (common !== null && fetch.goodAt !== null && fetch.goodAt !== kept) await keepFetch($, at, common, fetch.goodAt)
      if (common !== null && mem.root === at) fetchShown = { common, fetch }
      await keep({ ...repoFrom(session, detect, status, track, fetch), failed: false })
      if (mem.root === at) await readBelow($, at, detect, isForced).catch(() => undefined)
      if (track?.upstream && mem.root === at && (await isFetchDue($, at, fetch, common))) {
        mem.isFetchAsked = false
        fetchOwn = { ...fetchOwn, isRunning: true }
        later($, () => fetchNow($, at).catch(() => (fetchOwn = { ...fetchOwn, isRunning: false })))
      }
    } catch {
      const kept = before !== null && before.state === null && before.repo !== null
      await keep(kept ? { ...before, failed: true } : { ...repoFrom(session, undefined, undefined), failed: false })
    }
  })().finally(async () => {
    mem.repoRead = null
    // A full one, as at the start and at Refresh, asks git more than those that follow, and says nothing of how long they take.
    if (!isForced) mem.lastRepoMs = (await $.clock.now()) - startedAt
  })
  return mem.repoRead
}

export async function redrawMinute($: any): Promise<void> {
  const now = await $.clock.now()
  mem.lastMinute = Math.floor(now / MINUTE_MS)
  const value = now
  if (!same(await getMinute($), value)) await putMinute($, () => value)
  // Another session may have been writing the file as it was read.
  const account = await getAccount($)
  if (account !== null && (!account.isRead || account.isStale)) await readAccount($)
}
