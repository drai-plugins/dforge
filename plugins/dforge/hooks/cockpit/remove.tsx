// Remove: a landed worktree goes, with what the owner saw go with it.

import type { CockpitInner, CockpitRemoval, CockpitSeen, CockpitSeenEntry, CockpitStrays } from '../../types'
import { sessionsIn, startedFor } from './agents.mjs'
import { pieceOf as madeForOf, whyKept } from './branches.mjs'
import type { Made } from './branches.mjs'
import { baseOf } from './landing.mjs'
import { copyFile, runsFile, startsFile } from './kept.mjs'
import { PLANS_FOLDER, WORK_FOLDER, folderKey, isClosed, pieceName, toRemove } from './model.mjs'
import type { Plan } from './model.mjs'
import { LOOSE_FILES, NAMED, SEES_ALL, ignoredIn, recordedFolder, statusFrom } from './repo.mjs'
import { clearLeft } from './removal.mjs'
import type { LeftFs } from './removal.mjs'
import { lookKept, slash } from './storage'
import { needsForce, refusalText, removalCut } from './press.mjs'
import type { RemovePress } from './press.mjs'
import { changedSince, staysWords } from './view.mjs'
import { getRemovals, putRemovals, getStrays, putStrays } from './state'
import { foundAt } from './answers'
import type { Live } from './answers'
import { isPieceTree, madeRefs, plansOf, refsHeld, timesOf, unlandedAt } from './deferred'
import type { Unlanded } from './deferred'
import { BUTTONS } from './draw'
import { mayPress } from './facts'
import { pressOnce, pressing } from './land'
import { BUSY_WAITS, LIST_MS, MINUTE_MS, mem } from './memory'
import { madeAt, onConfig } from './plans'
import type { Found } from './plans'
import { acted, changeCockpit, same, spotOf } from './project'
import type { Spot } from './project'
import { GIT_LOCALE, commonOf, recordNames } from './repo'
import { dirOf, ownSessions } from './resume'
import { recordsFrom } from './run'
import { focus } from './seat'
import { say } from './start'
import { planText, withBase } from './subs'
import { agentsListed, changeEntry, firstLine, profileOf } from './worktree'

export const REMOVE_LABELS = ['Remove', 'Force remove', 'Keep it', 'Retry', 'OK']
const STOP_MS = 30_000
const REMOVE_MS = 10 * 60_000
/** The hold check's tries after a background session there was stopped, and the pause between them. */
const HOLD_TRIES = 10
const HOLD_PAUSE_MS = 1000
const GIT_MS = 30_000
/** Ignored files counted under one entry before it reads "over". */
const IGNORED_FILES = 20_000
/** Folders listed side by side: each is a trip to the host of three milliseconds and more, and a package folder has a thousand. */
const LISTS_AT_ONCE = 32
/** A copy's time counts as its original's within this much: what a coarse file system rounds off. */
const COARSE_MS = 2000
const CHECK_SUFFIX = '.dforge-check'

export function gitAt($: any, at: string, args: string[], timeoutMs = GIT_MS) {
  return $.process.run(['git', ...args], { cwd: at, timeoutMs, env: GIT_LOCALE }).catch((error: unknown) => ({ exitCode: null, stdout: '', stderr: String((error as Error)?.message ?? error) }))
}

/** `git worktree list --porcelain`'s worktrees, the main checkout first; `isPrunable`: git finds none in that folder any more, and nobody has locked it. */
export type Listed = { folder: string; branch: string | null; isPrunable: boolean }
export function worktreesFrom(stdout: string): Listed[] {
  return String(stdout)
    .split(/\r?\n\r?\n/)
    .map(block => ({ folder: /^worktree (.+)$/m.exec(block)?.[1]?.trim() ?? '', branch: /^branch refs\/heads\/(.+)$/m.exec(block)?.[1]?.trim() ?? null, isPrunable: /^prunable\b/m.test(block) }))
    .filter(one => one.folder !== '')
}

/** The plan of `piece` in the checkout at `at`, in either layout; null for none. */
export async function pieceAt($: any, at: string, piece: string): Promise<Plan | null> {
  return (await planText($, `${at}/${WORK_FOLDER}/${piece}/plan.md`)) ?? planText($, `${at}/${PLANS_FOLDER}/${piece}.md`)
}

/** What Repo has under its rule in a main checkout, read each LIST_MS at most: the landed worktrees, then the branches that nobody landed. */
export async function readBelow($: any, at: string, detect: any, isForced: boolean): Promise<void> {
  const isMain = typeof detect?.mainRoot !== 'string' || detect.mainRoot === '' || folderKey(slash(detect.mainRoot)) === folderKey(at)
  const now = await $.clock.now()
  if (isMain && !isForced && now - mem.belowReadAt < LIST_MS) return
  mem.belowReadAt = now
  if (isMain) await readRemovals($, at).catch(() => undefined)
  else await putRemovals($, list => (list.length === 0 ? list : []))
  const strays = isMain ? await straysAt($, at, isForced) : null
  if (mem.root === at && !same(await getStrays($), strays)) await putStrays($, () => strays)
}

/**
 * The branches of dforge's that no default branch holds, the one here or origin's
 * as last fetched, and that nothing else in the pane names: not the one checked
 * out here, nor one whose plan is open or has landed. Null for none, and where
 * no default branch is known.
 */
async function straysAt($: any, at: string, isForced: boolean): Promise<CockpitStrays | null> {
  const plans = () => plansOf($, at, isForced)
  const { base, branches } = await unlandedAt($, at, plans, isForced)
  const [, place, name] = /^refs\/(heads|remotes\/origin)\/(.+)$/.exec(base) ?? []
  if (name === undefined || branches.length === 0) return null
  const all = await plans()
  const made = await madeAt($, at)
  const isIts = (branch: string, { path, plan }: Found): boolean => plan.branch === branch || madeForOf(branch, made) === pieceName(path)
  const isNamed = (branch: string): boolean => {
    const own = all.filter(one => isIts(branch, one))
    return own.length > 0 && (own.some(one => !one.isClosed) || own.every(one => one.plan.landed !== null))
  }
  const unnamed = branches.filter(({ branch, folder }) => (folder === null || folderKey(folder) !== folderKey(at)) && !isNamed(branch))
  if (unnamed.length === 0) return null
  // The main checkout may have no copy of a plan that was written in a worktree of the owner's: that one says how it stands.
  const trees = await ownersTrees($, at)
  const copy = await $.vcs.detect({ path: at }).catch(() => null)
  const left: (Unlanded['branches'][number] & { made: string | null })[] = []
  for (const one of unnamed) {
    const own = all.find(other => isIts(one.branch, other))?.plan ?? null
    const piece = madeForOf(one.branch, made)
    const there = own === null && piece !== null ? await pieceFoundIn($, one.folder === null ? trees : [...trees, one.folder], piece) : null
    if (there !== null && (there.plan.landed !== null || !isClosed(there.plan, there.report))) continue
    left.push({ ...one, made: baseOf(await withBase($, at, own ?? there?.plan ?? null, made), made, copy) })
  }
  if (left.length === 0) return null
  const isHere = place === 'heads'
  const tips = left.map(one => one.tip)
  const held = isHere ? await branchesIn($, at, made, `refs/remotes/origin/${name}`, tips, isForced) : []
  // One whose own base has it is in no default branch yet, and has landed all the same.
  const bases = [...new Set(left.map(one => one.made))].filter((base): base is string => base !== null && base !== name)
  const inBase = new Map(await Promise.all(bases.map(async base => [base, await branchesIn($, at, made, `refs/heads/${base}`, tips, isForced)] as const)))
  const strays = left.filter(one => !held?.includes(one.branch) && !inBase.get(one.made ?? '')?.includes(one.branch)).map(({ branch, folder }) => ({ branch, hasWorktree: folder !== null }))
  return strays.length === 0 ? null : { base: name, isHere, isFetched: held !== null, branches: strays.reverse() }
}

/** The branches of dforge's that `ref` holds, a branch here or origin's as last fetched; null when there is no such branch. Asked of git once it may have moved, or one of `tips` has. */
async function branchesIn($: any, at: string, made: Made, ref: string, tips: string[], isForced: boolean): Promise<string[] | null> {
  const common = await commonOf($, at)
  const refs = madeRefs(made)
  const sign = JSON.stringify([common, refs, tips, await timesOf($, common, [ref, 'packed-refs', 'reftable/tables.list'])])
  const known = refsHeld.get(ref)
  if (!isForced && known?.sign === sign) return known.branches
  const ran = await gitAt($, at, ['for-each-ref', `--merged=${ref}`, '--format=%(refname:short)', ...refs])
  const branches = ran.exitCode === 0 ? String(ran.stdout).split(/\r?\n/).filter(Boolean) : null
  refsHeld.set(ref, { sign, branches })
  return branches
}

/** The linked worktrees of the repository, by Git's records of them, with no process. */
export async function linkedTrees($: any, mainRoot: string): Promise<string[]> {
  const common = await commonOf($, mainRoot)
  const names = common === null ? [] : await recordNames($, common, false)
  const folders = await Promise.all(names.map(async name => {
    const record = `${common}/worktrees/${name}`
    return recordedFolder(await $.fs.read(`${record}/gitdir`).catch(() => null), record)
  }))
  return folders.filter((folder): folder is string => folder !== null).map(slash)
}

/** The worktrees of the owner's: each linked one but those that dforge made for a plan. */
export async function ownersTrees($: any, mainRoot: string): Promise<string[]> {
  const there = await linkedTrees($, mainRoot)
  const isIts = await Promise.all(there.map(folder => isPieceTree($, folder, mainRoot)))
  return there.filter((_, k) => !isIts[k])
}

/** The first of `folders` that has the plan of `piece`, with its report; null for none. */
async function pieceFoundIn($: any, folders: readonly string[], piece: string): Promise<Live | null> {
  for (const folder of folders) for (const path of [`${WORK_FOLDER}/${piece}/plan.md`, `${PLANS_FOLDER}/${piece}.md`]) {
    const found = await foundAt($, slash(folder), path)
    if (found !== null) return found
  }
  return null
}

/** The checkout that `piece` has landed in, the main one or a worktree of the owner's, with its plan there; null while no copy says so. `trees`: those of the owner's, where they are read already. */
async function landedHome($: any, mainRoot: string, piece: string, trees?: readonly string[]): Promise<{ home: string; plan: Plan } | null> {
  const main = await pieceAt($, mainRoot, piece)
  if (main !== null && main.landed !== null) return { home: mainRoot, plan: main }
  const homes = await Promise.all((trees ?? (await ownersTrees($, mainRoot))).map(async home => ({ home, plan: await pieceAt($, home, piece) })))
  return homes.find((one): one is { home: string; plan: Plan } => one.plan !== null && one.plan.landed !== null) ?? null
}

/**
 * Repo's landed worktrees in a main checkout: each `.claude/worktrees/<piece>`
 * of dforge's whose plan has landed, here or in a worktree of the owner's. A removal under way keeps its
 * row; a folder that a removal left behind goes when no file is in it, and one
 * that was cut off between its two moves gets its name back. One whose folder
 * somebody has deleted is among them while Git still keeps it.
 */
async function readRemovals($: any, at: string): Promise<void> {
  // Git is asked only when a landed plan's worktree is there, or a record of it: every other reading runs no process.
  const base = `${at}/.claude/worktrees`
  const isThere = await $.fs.exists(base).catch(() => false)
  const folders = isThere ? ((await $.fs.list(base).catch(() => [])) as { name: string; kind: string }[]).filter(one => one.kind === 'dir') : []
  const recorded = await recordsIn($, at, base)
  const isIn = (names: readonly string[], piece: string): boolean => names.includes(piece) || names.includes(piece + CHECK_SUFFIX)
  await settleCut($, at, { isListed: piece => isIn([...recorded.keys()], piece), isThere: piece => isIn(folders.map(one => one.name), piece) })
  const landed: string[] = []
  // One of the owner's goes with no plan, a landed one of its name neither; whose a folder was that is gone, nobody can see.
  const trees = await ownersTrees($, at)
  const owners = new Set(trees.map(folderKey))
  const isOwners = (name: string): boolean => owners.has(folderKey(`${base}/${name}`)) && folders.some(one => one.name === name)
  for (const name of new Set([...folders.map(one => one.name), ...recorded.keys()])) if (!isOwners(name) && (await landedHome($, at, name.replace(CHECK_TAIL, ''), trees)) !== null) landed.push(name)
  let found: { piece: string; folder: string; branch: string }[] = []
  if (landed.length > 0) {
    const ran = await gitAt($, at, ['worktree', 'list', '--porcelain'])
    if (ran?.exitCode !== 0) return
    const worktrees = worktreesFrom(ran.stdout)
    const made = await madeAt($, at)
    const isHere = (path: string): Promise<boolean> => $.fs.exists(path).catch(() => true)
    const atWork = (await getRemovals($)).filter(one => one.step.kind === 'reading' || one.step.kind === 'removing').map(one => one.piece)
    for (const name of landed.filter(one => CHECK_TAIL.test(one))) {
      const piece = name.replace(CHECK_TAIL, '')
      const [aside, folder, record] = [`${base}/${name}`, `${base}/${piece}`, recorded.get(name)]
      const own = worktrees.find(one => folderKey(one.folder) === folderKey(aside) && one.branch !== null && (madeForOf(one.branch, made) ?? piece) === piece)
      // Git would move it into a folder of that name, and another session may be between the two moves at this moment.
      if (own === undefined || record === undefined || atWork.includes(piece) || (await isHere(folder)) || !(await isHere(aside))) continue
      const movedAt = await $.fs.stat(record).then((one: any) => Number(one.mtimeMs), () => NaN)
      if (!((await $.clock.now()) - movedAt > MINUTE_MS)) continue
      if ((await gitAt($, at, ['worktree', 'move', aside, folder])).exitCode !== 0) continue
      own.folder = folder
      landed.push(piece)
    }
    // One whose folder is not there is offered only where git says that too, and no removal has it aside.
    for (const row of toRemove(worktrees, made, landed)) {
      const isGone = !(await isHere(row.folder))
      if (!isGone && !(await isPieceTree($, row.folder, at))) continue
      if (!isGone || (worktrees.some(one => one.isPrunable && folderKey(one.folder) === folderKey(row.folder)) && !(await isHere(row.folder + CHECK_SUFFIX)))) found.push(row)
    }
    // What a removal left of its folder, git's no more, goes while it is folders and links alone.
    for (const name of landed) {
      const folder = `${base}/${name}`
      if (!worktrees.some(one => folderKey(one.folder) === folderKey(folder))) await clearLeft(diskOf($), folder)
    }
  }
  await putRemovals($, list => {
    // A removal under way, or one that ended with words to read, stays when git lists its worktree no more.
    const kept = list.filter(one => one.step.kind !== 'listed' && !found.some(row => row.piece === one.piece))
    const rows = found.map(row => {
      const old = list.find(one => one.piece === row.piece)
      // Another branch may be out there since: the row, and what its next press finds, is of that one.
      return old !== undefined && (old.branch === row.branch || old.step.kind === 'reading' || old.step.kind === 'removing') ? old : { step: { kind: 'listed' as const }, shown: null, ...old, ...row }
    })
    const next = [...rows, ...kept]
    return same(list, next) ? list : next
  })
}

export const CHECK_TAIL = /\.dforge-check$/

/** Git's records of the worktrees right under `base`: each folder's name with the file that names it, which git writes anew at each move. Read with no process. */
async function recordsIn($: any, at: string, base: string): Promise<Map<string, string>> {
  const common = await commonOf($, at)
  const names = common === null ? [] : await recordNames($, common, false)
  const folders = await Promise.all(names.map(async name => {
    const record = `${common}/worktrees/${name}`
    return [recordedFolder(await $.fs.read(`${record}/gitdir`).catch(() => null), record), `${record}/gitdir`] as const
  }))
  return new Map(folders.flatMap(([folder, file]) => (folder !== null && folderKey(dirOf(folder)) === folderKey(base) ? [[folder.slice(folder.lastIndexOf('/') + 1), file] as const] : [])))
}

async function isWindows($: any): Promise<boolean> {
  return String((await $.env.get('OS').catch(() => '')) || '') === 'Windows_NT'
}

/**
 * The bytes under an ignored entry, its files counted up to IGNORED_FILES; null
 * for one that cannot be read. A link goes by itself, never what it leads to.
 * `checkouts`: the folders deeper in it, as far as those files go, that have a
 * `.git` of their own, and none of what stands in one of them.
 */
async function sizeOf($: any, path: string, isFolder: boolean): Promise<{ bytes: number | null; isOver: boolean; checkouts: string[] }> {
  const checkouts: string[] = []
  const own = await $.fs.stat(path).catch(() => null)
  if (own === null || own.isLink || !isFolder) return { bytes: own === null ? null : own.isLink ? 0 : own.size, isOver: false, checkouts }
  const top = await $.fs.list(path).catch(() => null)
  if (top === null) return { bytes: null, isOver: false, checkouts }
  let bytes = 0
  let files = 0
  const folders = [path]
  while (folders.length > 0) {
    const some = folders.splice(0, LISTS_AT_ONCE)
    const lists = await Promise.all(some.map(dir => (dir === path ? top : $.fs.list(dir).catch(() => []))))
    for (const [at, list] of lists.entries()) {
      const dir = some[at]!
      if (dir !== path && list.some((one: { name: string }) => one.name === '.git') && !checkouts.some(other => dir.startsWith(other))) checkouts.push(`${dir}/`)
      for (const one of list) {
        if (one.kind === 'dir') folders.push(`${dir}/${one.name}`)
        else {
          files += 1
          bytes += one.size ?? 0
          if (files > IGNORED_FILES) return { bytes, isOver: true, checkouts }
        }
      }
    }
  }
  return { bytes, isOver: false, checkouts }
}

/** What git said of a call that failed, in its own words. */
const gitWords = (ran: any): string => firstLine(ran.stderr) || firstLine(ran.stdout) || `git ended with ${ran.exitCode ?? 'no exit code'}`
const unread = (why: string): Error => new Error(`what goes with it could not be read: ${why.replace(/\.$/, '')}.`)
/** The main checkout of a worktree of dforge's. */
const mainOfTree = (folder: string): string => slash(dirOf(dirOf(dirOf(folder))))

export type FileEntry = { name: string; kind: string; size: number; mtimeMs: number }

/** Who holds a worktree: the owner's open session there, null for none, and the background ones, which a removal stops, the plan's own too once its landing took it to the main checkout, unless it is this one; null when the sessions cannot be listed. */
async function whoStands($: any, { piece, folder }: Pick<CockpitRemoval, 'piece' | 'folder'>): Promise<{ open: string | null; background: string[] } | null> {
  const list = await agentsListed($, 0)
  if (list === null) return null
  const own = await $.session.id()
  // It stands where it landed the plan: in the main checkout, or in the owner's worktree that has it.
  const main = mainOfTree(folder)
  const home = (await landedHome($, main, piece).catch(() => null))?.home ?? main
  const homes = folderKey(home) === folderKey(main) ? [main] : [main, home]
  const landed = homes.flatMap(at => startedFor(list, folder, at)).filter(one => one.sessionId !== own && !ownSessions.has(one.sessionId))
  const there = [...sessionsIn(list, folder), ...landed].filter((one, at, all) => all.findIndex(other => other.id === one.id) === at)
  return { open: there.find(one => one.kind !== 'background')?.id ?? null, background: there.filter(one => one.kind === 'background').map(one => one.id) }
}

/**
 * The files of dforge's that go with a worktree and that its main checkout
 * lacks, or has in an older form: the copy a landing made of them was not
 * whole. `loose`: what git does not hold there, for all else stands in the
 * branch. One that is newer by its time is compared by its text: the copy that
 * was made with the worktree is newer than what it was made from.
 */
async function notBrought($: any, folder: string, home: string, piece: string, loose: readonly string[]): Promise<string[]> {
  const top = 'docs/dforge/'
  const near = loose.filter(one => one.startsWith(top) || top.startsWith(one))
  const isLoose = (path: string): boolean => near.some(one => path === one || (one.endsWith('/') && path.startsWith(one)))
  const isBrought = async (path: string, one: FileEntry, copy: FileEntry | undefined): Promise<boolean> => {
    if (copy === undefined || one.mtimeMs - copy.mtimeMs <= COARSE_MS) return copy !== undefined
    if (copy.size !== one.size) return false
    const [text, other] = await Promise.all([folder, home].map(at => $.fs.read(`${at}/${path}`).catch(() => null)))
    return text !== null && text === other
  }
  const found: string[] = []
  const folders = near.length > 0 && (await $.fs.exists(`${folder}/${top}`)) ? [top] : []
  while (folders.length > 0) {
    const some = folders.splice(0, LISTS_AT_ONCE)
    const lists: FileEntry[][][] = await Promise.all(some.map(at => Promise.all([$.fs.list(`${folder}/${at}`), $.fs.list(`${home}/${at}`).catch(() => [])])))
    for (const [at, [there, here]] of lists.entries()) {
      for (const one of there!) {
        const path = `${some[at]}${one.name}`
        if (one.kind === 'dir') folders.push(`${path}/`)
        else if (one.name !== '.gitignore' && isLoose(path) && !(await isBrought(path, one, here!.find(other => other.name === one.name)))) found.push(path)
      }
    }
  }
  const own = `${WORK_FOLDER}/${piece}/`
  return found.map(one => one.slice(one.startsWith(own) ? own.length : top.length)).sort()
}

/**
 * The untracked folders that git takes for repositories of their own, however
 * deep: it lists each as one name with a slash behind it, and every other file by
 * itself. The pattern asks for the former alone, since the names of all files may
 * be more than the host hands on. Git is not asked when no name in `loose` is a folder's.
 */
async function deeperIn($: any, folder: string, loose: readonly string[]): Promise<string[]> {
  if (!loose.some(name => name.endsWith('/'))) return []
  const ran = await gitAt($, folder, [...SEES_ALL, 'ls-files', '-z', '--others', '--exclude-standard', '--', ':(glob)**/'])
  if (ran.exitCode !== 0) throw unread(gitWords(ran))
  if (ran.isStdoutTruncated) throw unread('git lists more repositories in it than the cockpit reads')
  return String(ran.stdout).split('\0').filter(name => name.endsWith('/')).slice(0, NAMED)
}

/**
 * The checkouts inside a worktree: every other worktree of the repository that
 * stands in it, and of `names`, the entries that the list gives, each folder
 * with a `.git` of its own. Nothing is searched any deeper here, a link is not
 * followed, and what an install lays is not looked at. Rejects when git does not say.
 */
async function innerOf($: any, folder: string, names: readonly string[]): Promise<CockpitInner[]> {
  const ran = await gitAt($, mainOfTree(folder), ['worktree', 'list', '--porcelain'])
  if (ran.exitCode !== 0) throw unread(gitWords(ran))
  const inside = `${folderKey(folder)}/`
  const found: CockpitInner[] = []
  for (const one of worktreesFrom(ran.stdout)) {
    if (one.isPrunable || !folderKey(one.folder).startsWith(inside)) continue
    const loose = await gitAt($, one.folder, [...LOOSE_FILES])
    found.push({ name: `${slash(one.folder).slice(folder.length + 1)}/`, kind: 'worktree', isChanged: loose.exitCode === 0 ? statusFrom(loose.stdout).status.length > 0 : null })
  }
  const others = names.filter(name => name.endsWith('/') && name !== 'node_modules/' && !found.some(one => folderKey(one.name) === folderKey(name)))
  const own = await Promise.all(others.map(async name => (await $.fs.exists(`${folder}/${name}.git`)) && !(await $.fs.stat(`${folder}/${name.slice(0, -1)}`)).isLink))
  return [...found, ...others.filter((_, at) => own[at]).map(name => ({ name, kind: 'repository' as const }))].sort((a, b) => (a.name < b.name ? -1 : 1))
}

/** Why the branch of a landed worktree is not dforge's to delete: Git does not have it on record as made for that piece; null when it does (branches.mjs, mayDelete). */
async function unsigned($: any, { piece, folder, branch }: Pick<CockpitRemoval, 'piece' | 'folder' | 'branch'>): Promise<string | null> {
  const common = await commonOf($, mainOfTree(folder))
  return whyKept(branch, piece, common === null ? [] : await onConfig($, common))
}

/** Why the branch of a landed worktree stays: it is not dforge's to delete, or neither its plan's base branch nor the default one holds its commits, here or origin's as last fetched, as git says now; null when one does. */
async function branchStays($: any, one: Pick<CockpitRemoval, 'piece' | 'folder' | 'branch'>): Promise<string | null> {
  const { piece, folder, branch } = one
  const main = mainOfTree(folder)
  const notOurs = await unsigned($, one)
  if (notOurs !== null) return notOurs
  const copy = await $.vcs.detect({ path: main }).catch(() => null)
  const hasRemote = Boolean(copy?.remote)
  const made = await madeAt($, main)
  const base = baseOf(await withBase($, main, (await landedHome($, main, piece))?.plan ?? null, made), made, copy) || null
  if (base === null) return staysWords({ base, hasRemote, isAsked: false })
  // A pull request may have gone to the default branch, and the base into it since.
  const also = copy.defaultBranch && copy.defaultBranch !== base ? [String(copy.defaultBranch)] : []
  const refs = [base, ...also].flatMap(name => [`refs/heads/${name}`, ...(hasRemote ? [`refs/remotes/origin/${name}`] : [])])
  const ran = await gitAt($, main, ['for-each-ref', `--contains=refs/heads/${branch}`, '--format=%(refname)', ...refs])
  const isAsked = ran.exitCode === 0
  return isAsked && String(ran.stdout).trim() !== '' ? null : staysWords({ base, also, hasRemote, isAsked })
}

/** What goes with a worktree whose folder somebody has deleted: what Git keeps of it, and its branch. Rejects for one that is only somewhere else, or that Git keeps for another reason. */
async function seeGone($: any, one: CockpitRemoval, sessions: string[] | null): Promise<CockpitSeen> {
  const { folder, branch } = one
  if (await $.fs.exists(folder + CHECK_SUFFIX)) throw new Error(`a removal of it broke off, and its folder is at ${folder}${CHECK_SUFFIX}. It gets its name back by itself in a minute or two: Retry then.`)
  const ran = await gitAt($, mainOfTree(folder), ['worktree', 'list', '--porcelain'])
  if (ran.exitCode !== 0) throw unread(gitWords(ran))
  const own = worktreesFrom(ran.stdout).find(other => folderKey(other.folder) === folderKey(folder))
  if (own === undefined) throw new Error('it is not there any more, and Git does not list it: somebody else has removed it.')
  if (!own.isPrunable) throw new Error('its folder is not there, and Git still holds it, as one that is locked. See: git worktree list --verbose')
  return { status: [], ignored: [], made: [], more: [], missing: [], inner: [], sessions, branch, stays: await branchStays($, one), isGone: true }
}

/** Whether this session's process was started in `folder`. */
const isStartedIn = (folder: string): boolean => mem.startedIn !== null && folderKey(mem.startedIn) === folderKey(folder)

/**
 * What a press of Remove finds: the owner's open session that stands in the
 * worktree, this one where it was started there, else what goes with it. Rejects when that cannot be read whole:
 * nothing is said to go, and nothing goes, after such a look.
 */
async function seeIn($: any, one: CockpitRemoval): Promise<{ kind: 'held'; session: string | null; isOwn?: true } | { kind: 'seen'; seen: CockpitSeen; changed: null }> {
  const { piece, folder, branch } = one
  const who = await whoStands($, one)
  if (who !== null && who.open !== null) return { kind: 'held', session: who.open }
  // Windows gives this session's process the folder until it ends: nothing of a list would go.
  if (isStartedIn(folder) && (await isWindows($))) return { kind: 'held', session: null, isOwn: true }
  if (!(await $.fs.exists(folder))) return { kind: 'seen', seen: await seeGone($, one, who === null ? null : who.background), changed: null }
  const ran = await gitAt($, folder, [...LOOSE_FILES])
  if (ran.exitCode !== 0) throw unread(gitWords(ran))
  if (ran.isStdoutTruncated) throw unread('git lists more than the cockpit reads')
  // A worktree without its .git file is a plain folder of the main checkout, and what git has just said is that one's.
  const inside = await gitAt($, folder, ['rev-parse', '--show-prefix'])
  if (inside.exitCode !== 0) throw unread(gitWords(inside))
  if (String(inside.stdout).trim() !== '') throw new Error(`a removal of it broke off, and Git no longer knows the folder. Delete it by hand: ${folder}. Then: git worktree prune${(await branchStays($, one)) === null ? `, and git branch -d ${branch}` : ''}.`)
  const { status: found, ignored: names } = statusFrom(ran.stdout)
  const { made, named, more } = ignoredIn(names)
  const weigh = (name: string) => sizeOf($, `${folder}/${name.replace(/\/$/, '')}`, name.endsWith('/'))
  const sizeIn = async (name: string) => {
    const { bytes, isOver } = await weigh(name)
    return { bytes, isOver }
  }
  const sized = (list: readonly string[]): Promise<CockpitSeenEntry[]> => Promise.all(list.map(async name => ({ name, ...(await sizeIn(name)) })))
  const shown = new Set(found.filter(one => one.state === 'untracked').slice(0, NAMED).map(one => one.path))
  const status = await Promise.all(found.map(async one => (shown.has(one.path) ? { ...one, ...(await sizeIn(one.path)) } : one)))
  const main = mainOfTree(folder)
  const home = (await landedHome($, main, piece))?.home ?? main
  const missing = await notBrought($, folder, home, piece, [...found.map(({ path }) => path), ...names]).catch((error: unknown) => {
    throw unread(String((error as Error)?.message ?? error))
  })
  const deeper = await deeperIn($, folder, found.map(one => one.path))
  // Git lists none that stands deeper in what it ignores: the reading of the sizes comes by it.
  const looked = names.filter(name => named.includes(name) || (name.endsWith('/') && !made.includes(name)))
  const weighed = new Map(await Promise.all(looked.map(async name => [name, await weigh(name)] as const)))
  const laid = [...weighed.values()].flatMap(one => one.checkouts.map(path => path.slice(folder.length + 1)))
  const inner = await innerOf($, folder, [...new Set([...named, ...made, ...shown, ...deeper, ...laid])])
  const ignored = named.map(name => ({ name, bytes: weighed.get(name)!.bytes, isOver: weighed.get(name)!.isOver }))
  const seen: CockpitSeen = { status, ignored, made: await sized(made), more, missing, ...(folderKey(home) === folderKey(main) ? {} : { home }), inner, sessions: who === null ? null : who.background, branch, stays: await branchStays($, one), ...((await isWindows($)) ? {} : { isUnseen: true }) }
  return { kind: 'seen', seen, changed: null }
}
const seeFailed = (error: unknown): { kind: 'failed'; words: string } => ({ kind: 'failed', words: firstLine((error as Error)?.message ?? error) || 'it stopped.' })

const isAtWork = ({ step }: CockpitRemoval): boolean => step.kind === 'reading' || step.kind === 'removing'
/** Since when this process knows of a removal at work that none of its presses is behind. */
const cutSince = new Map<string, number>()
/**
 * A removal that a fresh load of the plugin cut off: nobody goes on with it,
 * and its row would say that it goes for good. It gets its row back with
 * nothing of what was seen, so that the next press only looks. Git may still
 * be removing the folder: where that was begun the row stays as long as Git
 * was given, or until the worktree is neither on Git's list nor on the disk.
 */
async function settleCut($: any, at: string, { isListed, isThere }: { isListed: (piece: string) => boolean; isThere: (piece: string) => boolean }): Promise<void> {
  const [cut, now, common] = [(await getRemovals($)).filter(isAtWork), await $.clock.now(), await commonOf($, at)]
  for (const piece of cutSince.keys()) if (!cut.some(one => one.piece === piece)) cutSince.delete(piece)
  for (const { piece, branch, step } of cut) {
    // A press of this process that is at work has its row in hand, one that began just now too.
    if (pressing.has('remove') || common === null) return
    const since = cutSince.get(piece) ?? now
    cutSince.set(piece, since)
    const isGone = !isListed(piece)
    if (step.kind === 'removing' && !(isGone && !isThere(piece)) && now - since < REMOVE_MS) continue
    cutSince.delete(piece)
    await setRemoval($, piece, row => (isGone ? null : keptAsItWas(row)))
    say($, `${piece}: ${refusalText(removalCut(isGone ? branch : null))}`)
  }
}

/** Sets the removal of `piece`, whatever it stood at. */
export function setRemoval($: any, piece: string, change: (one: CockpitRemoval) => CockpitRemoval | null) {
  return putRemovals($, list => list.flatMap(one => (one.piece === piece ? (change(one) ?? []) : [one])))
}

/** The worktree whose row was pressed last: its look has begun before its row says so. */
let pressedAt: string | null = null
/** Remove and the buttons of its rows, one press at a time: beside one at work another starts nothing, and says so but of the same worktree, whose row does. */
export async function pressRemove($: any, label: RemovePress, at?: string): Promise<void> {
  if (!pressing.has('remove')) {
    pressedAt = at ?? null
    return pressOnce('remove', () => removes($, label, at))
  }
  const list = await getRemovals($)
  const busy = list.find(isAtWork) ?? (pressedAt === null ? activeIn(list) : list.find(one => one.piece === pressedAt))
  if (at !== undefined && busy !== undefined && busy.piece !== at) await isRefused($, label, { kind: 'listed' }, busy)
}

// The other buttons are of the one that is asked about: one whose branch was kept has its OK alone, and may stand before it.
const activeIn = (list: readonly CockpitRemoval[]): CockpitRemoval | undefined => list.find(one => one.step.kind !== 'listed' && one.step.kind !== 'kept')

/** Whether the rules hold a press back, which is then told. */
async function isRefused($: any, label: RemovePress, removal: CockpitRemoval['step'] | null, busy: CockpitRemoval | undefined): Promise<boolean> {
  const removing = busy === undefined ? null : { piece: busy.piece, isLook: busy.step.kind !== 'removing' }
  const { refusal } = await mayPress($, label, { root: '', path: '', given: { removal, removing } })
  if (refusal !== null) say($, refusalText(refusal))
  return refusal !== null
}

/** The first press reads and shows, the second removes; Keep it, Retry, OK. */
async function removes($: any, label: RemovePress, at?: string): Promise<void> {
  const list = await getRemovals($)
  const row = at === undefined ? activeIn(list) : list.find(one => one.piece === at)
  const busy = list.find(isAtWork)
  // What a button under the list asked about is settled.
  if (busy === undefined && at === undefined && row === undefined) return
  // Remove on a row of its own looks anew, wherever the last look ended.
  if (await isRefused($, label, label === 'Remove' && at !== undefined && row !== undefined ? { kind: 'listed' } : (row?.step ?? null), busy)) return
  if (label === 'OK' && at !== undefined) {
    await setRemoval($, at, () => null)
    return ringOnRepo($, at)
  }
  if (label === 'Remove' && at !== undefined) {
    // One removal at a time: another one's list goes back to its row.
    await putRemovals($, rows => rows.map(row => (row.piece !== at && row.step.kind !== 'listed' && row.step.kind !== 'kept' ? { ...row, step: { kind: 'listed' }, shown: null } : row)))
    await setRemoval($, at, row => ({ ...row, step: { kind: 'reading' } }))
    const step = await seeIn($, row!).catch(seeFailed)
    await setRemoval($, at, row => ({ ...row, step, shown: step.kind === 'seen' ? step.seen : null }))
    return ringOnRepo($, at)
  }
  const active = row!
  if (label === 'Keep it') {
    await setRemoval($, active.piece, keptAsItWas)
    return ringOnRepo($, active.piece)
  }
  const isForce = label === 'Force remove' || (label === 'Retry' && active.shown !== null && needsForce(active.shown))
  await removeNow($, active, isForce).catch(async (error: unknown) => setRemoval($, active.piece, row => ({ ...row, step: seeFailed(error) })))
  await ringOnRepo($, active.piece)
}

/** What Keep it makes of a worktree's question. */
export const keptAsItWas = (row: CockpitRemoval): CockpitRemoval => ({ ...row, step: { kind: 'listed' }, shown: null })

/**
 * After a press of Remove, and after each answer to it, the ring stands on the
 * button that destroys nothing, or on the card's title once the worktree's row
 * is gone: by itself it stays where the pressed one was, or goes with it, and
 * the next Tab starts at the pane's top.
 */
export async function ringOnRepo($: any, piece: string): Promise<void> {
  const step = (await getRemovals($)).find(one => one.piece === piece)?.step.kind
  const key = step === undefined ? 'repo-title' : step === 'listed' ? `${BUTTONS.Remove!.key}-${piece}` : step === 'kept' ? `${BUTTONS.OK!.key}-${piece}` : BUTTONS['Keep it']!.key
  await focus($, key)
}

/** What is kept of a checkout that is gone goes after it, by its `spot`: its auto runs, their copy first, and its pick. `at`: the main checkout. */
async function dropSpot($: any, at: string, { main, name }: Spot): Promise<void> {
  const path = runsFile(main, name)
  for (const file of [copyFile(path), path]) await $.fs.remove(file).catch(() => undefined)
  if ((await lookKept($, startsFile(main))).is === 'there') await changeEntry($, { main, name }, entry => (entry === null ? undefined : null))
  await changeCockpit(
    $,
    at,
    value => {
      const { [name]: own, ...picked } = recordsFrom(value.picked)
      return own === undefined ? value : { ...value, picked }
    },
    BUSY_WAITS,
  ).catch(() => undefined)
}

/** What `clearLeft` asks of the disk: the engine takes no noun of `$` as a value. */
function diskOf($: any): LeftFs {
  return ({ stat: path => $.fs.stat(path), list: path => $.fs.list(path), remove: path => $.fs.remove(path) })
}

/** Whether git lists a worktree no more, though its removal failed: then half of its files are gone, and git removes the rest for nobody. */
async function isForgotten($: any, main: string, folder: string): Promise<boolean> {
  const ran = await gitAt($, main, ['worktree', 'list', '--porcelain'])
  return ran.exitCode === 0 && !worktreesFrom(ran.stdout).some(one => folderKey(one.folder) === folderKey(folder))
}

/** The second press: look again, stop the background sessions there, check the hold, remove the folder, and its branch where a default branch holds its commits. */
async function removeNow($: any, one: CockpitRemoval, isForce: boolean): Promise<void> {
  const { piece, folder, branch } = one
  const step = (value: CockpitRemoval['step'], shown = one.shown) => setRemoval($, piece, row => ({ ...row, step: value, shown }))
  await step({ kind: 'reading' })
  const look = await seeIn($, one)
  if (look.kind === 'held') return void (await step(look))
  const now = look.seen
  const changed = one.shown === null ? null : changedSince(one.shown, now)
  if (one.shown === null || changed !== null || (needsForce(now) && !isForce)) return void (await step({ kind: 'seen', seen: now, changed }, now))
  // Over a checkout inside it git asks for no force, and is given none.
  const force = now.status.length > 0 ? ['--force'] : []
  const command = (isForced: boolean): string => `git worktree remove ${isForced ? '--force ' : ''}.claude/worktrees/${piece}`
  await step({ kind: 'removing' })
  const profile = await profileOf($)
  const env = profile === null ? {} : { env: { CLAUDE_CONFIG_DIR: profile } }
  const stopped = now.sessions ?? []
  if (stopped.length > 0) acted($, 'removeEnds')
  for (const id of stopped) await $.process.run(['claude', 'stop', id], { timeoutMs: STOP_MS, ...env }).catch(() => undefined)
  mem.agentsSeen = mem.agentsHeard = null
  const who = await whoStands($, one)
  // Only on Windows does the trial move below meet whoever stands there and is not listed.
  if (who === null && now.isUnseen) return void (await step({ kind: 'failed', words: `who stands in it could not be listed. Retry, or by hand: ${command(force.length > 0)}` }))
  const session = who === null ? null : (who.open ?? who.background[0] ?? null)
  if (session !== null) return void (await step({ kind: 'held', session }))
  const main = mainOfTree(folder)
  const spot = await spotOf($, folder).catch(() => null)
  // Renamed there and back: a process standing in the folder refuses it on Windows, and git would half remove it.
  const aside = `${folder}${CHECK_SUFFIX}`
  const moves = async (from: string, to: string) => (now.isGone ? { exitCode: 0 } : gitAt($, main, ['worktree', 'move', from, to]))
  // A session just stopped lets go of the folder a few seconds later: ten tries, a second apart.
  let tries = stopped.length === 0 ? 1 : HOLD_TRIES
  for (let ran = await moves(folder, aside); ran.exitCode !== 0; ran = await moves(folder, aside)) {
    // Only a folder that the system does not give away is held by somebody: anything else that git says no closed terminal mends.
    const why = gitWords(ran)
    if (!why.includes('failed to move')) return void (await step({ kind: 'failed', words: why.includes('submodule') ? `${why}. By hand: ${command(true)}` : why }))
    if ((tries -= 1) === 0) return void (await step({ kind: 'held', session: null, ...(isStartedIn(folder) ? { isOwn: true as const } : {}) }))
    await $.clock.sleep(HOLD_PAUSE_MS)
  }
  if ((await moves(aside, folder)).exitCode !== 0) return void (await step({ kind: 'failed', words: `the folder is now at ${aside}, and nothing else ran. It gets its name back by itself in a minute or two: Retry then.` }))
  // One whose folder is gone goes by name too, never by `git worktree prune`: that forgets every other one that is not there, as on a drive that is not plugged in.
  const removed = await gitAt($, main, [...SEES_ALL, 'worktree', 'remove', ...force, folder], REMOVE_MS)
  const isBroken = removed.exitCode !== 0
  const isHalf = isBroken && (await isForgotten($, main, folder))
  if (!isHalf && (removed.exitCode === null || removed.exitCode === undefined)) return void (await step({ kind: 'failed', words: `it ran past ten minutes: ${folder} may be half removed.` }))
  if (!isHalf && isBroken) return void (await step({ kind: 'failed', words: gitWords(removed) }))
  // Git ends well, too, where it left links, and every folder that holds one.
  const rest = await clearLeft(diskOf($), folder)
  if (spot !== null) await dropSpot($, main, spot)
  // Asked anew, for a session that was stopped may have committed since the look; then by -D, for -d asks the branch's upstream or what is out here, and no default branch.
  const stays = await branchStays($, one)
  const gone = stays === null ? await gitAt($, main, ['branch', '-D', branch]) : null
  const why = gone?.exitCode === 0 ? null : (stays ?? gitWords(gone))
  if (why !== null || rest !== null) return void (await step({ kind: 'kept', why, ...(why !== null && (await unsigned($, one)) !== null ? { isUnsigned: true as const } : {}), ...(rest === null ? {} : { left: `${isBroken ? gitWords(removed).replace(/\.$/, '') : `${rest} is still there`}. Delete the rest by hand: ${folder}` }) }))
  await setRemoval($, piece, () => null)
  await $.ui.toast(`Removed ${piece} and its branch.`).catch(() => undefined)
}
