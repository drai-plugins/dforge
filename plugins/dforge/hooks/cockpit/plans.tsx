// Reading the work: the root, the folders of plans and notes, the branch they are on, and the session's own figures.

import type { CockpitContext, CockpitDesign, CockpitNote, CockpitRun, CockpitShown, CockpitShownRun, CockpitSnapshot, CockpitUsage } from '../../types'
import { accountFrom, effortValue, modelName, startEffort } from './account.mjs'
import { madeFrom, oldName, onRecord, recordsFrom as branchRecords } from './branches.mjs'
import type { BranchRecord, Made } from './branches.mjs'
import { itemsPath, parseItems } from './deferred.mjs'
import type { Item, Place } from './deferred.mjs'
import { staysThere } from './kept.mjs'
import type { Joined } from './kept.mjs'
import { withoutControls } from './meter.mjs'
import { PLANS_FOLDER, WORK_FOLDER, choicesOf, designSeen, folderKey, isClosed, isDesignOver, isOver, notesIn, parseHandoff, parsePlan, parseReport, pieceName, piecesIn, placeOf, planOrder, standsIn, unreadIn, withItems, worktreeFolder } from './model.mjs'
import type { Plan, Report, Stands } from './model.mjs'
import { stands } from './press.mjs'
import { STALE_MS, asideKey, asideKeyIn, asideRuns, isTurnElsewhere, isUnderWay } from './run.mjs'
import { homeOf, slash } from './storage'
import { getPlan, getSnapshot, putSnapshot, getContext, putContext, getUsage, putUsage, getAccount, putAccount, getEngine, putEngine, getRemote, putRemote, getTheme, putTheme, getVersion, putVersion, putRepo, getRun } from './state'
import { handoffNow } from './budget'
import { inOwnersTrees, isPieceTree, mainOf, plansOf, takenElsewhere, timesOf } from './deferred'
import { LIST_MS, OLD_FOLDER, PATIENT_WAITS, PLANLESS_MS, branchReads, branches, copies, listed, mem, spelled, texts } from './memory'
import { cockpitAt, same } from './project'
import { ROOT_NOTE, writtenAs } from './prompt'
import { pieceAt } from './remove'
import { commonOf } from './repo'
import { dirOf } from './resume'
import { changeRuns, checkedRun, isBusy, isHeld, isLive, joinedAt, letGo, owed, planAt, readRun, runsAt, showRunRow, thenTitle } from './run'
import { say, titleOf } from './start'

// The repository root: the nearest folder at or above the session's root that
// holds .git, else the session's root.
async function findRoot($: any, start: string): Promise<string> {
  for (let dir = start; ; ) {
    if (await $.fs.exists(`${dir}/.git`).catch(() => false)) return dir
    const parent = dir.replace(/\/[^/]*$/, '')
    if (parent === dir || parent === '' || /^[A-Za-z]:$/.test(dir)) return start
    dir = parent
  }
}

/** Whether a folder is in a repository, as the files there tell it: Git is not asked. */
export async function isInGit($: any, at: string): Promise<boolean> {
  return $.fs.exists(`${await findRoot($, at)}/.git`).catch(() => true)
}

/** Where a path really is, as the disk names it; the path itself when it cannot be resolved. */
export async function realOf($: any, path: string): Promise<string> {
  const real = (await $.fs.stat(path, { resolve: true }).catch(() => null))?.realPath
  return typeof real === 'string' ? slash(real) : path
}

/** A checkout's root as this process spells it: where it really is, as the disk names it, or as it was first met. */
async function spelledRoot($: any, found: string): Promise<string> {
  const at = await realOf($, found)
  const key = folderKey(at)
  if (!spelled.has(key)) spelled.set(key, at)
  return spelled.get(key)!
}

/** Something moved here: the pane reads at its full pace again. */
export function stir(): void {
  mem.movedAt = null
}

/** The repository root now. When the session moved to another, the old one's readings are dropped. */
export async function currentRoot($: any): Promise<string> {
  const start = slash(await $.session.root())
  if (mem.root !== '' && start === mem.rootStart) return mem.root
  const found = await spelledRoot($, await findRoot($, start))
  const left = mem.root
  mem.root = found
  mem.rootStart = start
  if (left !== '' && left !== found) {
    stir()
    mem.signature = ''
    mem.lastRepoAt = 0
    mem.deferredReadAt = 0
    mem.belowReadAt = 0
    texts.clear()
    listed.clear()
    await putSnapshot($, () => null)
    await putRepo($, () => null)
  }
  return mem.root
}

export async function textOf($: any, path: string, mtimeMs: number): Promise<string> {
  const kept = texts.get(path)
  if (kept !== undefined && kept.mtimeMs === mtimeMs) return kept.text
  const text = await $.fs.read(path)
  texts.set(path, { mtimeMs, text })
  return text
}

/** Whether Git does not say where a checkout stands. While another program holds its HEAD the engine names neither a branch nor a commit; a detached one has its commit. */
export const isUnread = (copy: any): boolean => copy !== null && typeof (copy?.branch ?? copy?.revision) !== 'string'

/** The branch checked out at a root, read now; one that cannot be read again is the last one known. */
export function readBranch($: any, at: string): Promise<string | null | undefined> {
  const inFlight = branchReads.get(at)
  if (inFlight !== undefined) return inFlight
  const reading = (async () => {
    const startedAt = await $.clock.now()
    const found = await $.vcs.detect({ path: at }).catch(() => undefined)
    const readAt = await $.clock.now()
    const branch = isUnread(found) ? branches.get(at)?.branch : found?.branch
    branches.set(at, { branch, readAt, tookMs: readAt - startedAt })
    return branch
  })().finally(() => branchReads.delete(at))
  branchReads.set(at, reading)
  return reading
}

/** The branch for a look at the folders: a checkout that is slow to say is asked less often, as the repository is, and nothing waits for it twice. */
export async function branchAt($: any, at: string): Promise<string | null | undefined> {
  const last = branches.get(at)
  if (last !== undefined && (branchReads.has(at) || (await $.clock.now()) - last.readAt < 20 * last.tookMs)) return last.branch
  return readBranch($, at)
}

/** Where a plan is built, seen from the checkout `at`, `branch` being the one checked out there. */
export async function standsAt($: any, at: string, plan: Plan, branch: string | null | undefined): Promise<Stands> {
  if (plan.worktree === null) return standsIn(plan, at, at, true, branch)
  let copy = copies.get(at)
  if (copy === undefined) {
    const found = await $.vcs.detect({ path: at }).catch(() => null)
    const own = `/${plan.worktree}`
    copy = typeof found?.root === 'string' ? { root: found.root, mainRoot: found.mainRoot ?? found.root } : { root: at, mainRoot: at.endsWith(own) ? at.slice(0, -own.length) : at }
    if (typeof found?.root === 'string') copies.set(at, copy)
  }
  // A folder that cannot be asked about is not a lost one.
  const isThere = await $.fs.exists(`${worktreeFolder({ worktree: plan.worktree }, copy.mainRoot)}/.git`).catch(() => true)
  return standsIn(plan, copy.root, copy.mainRoot, isThere, branch)
}

/** Whether `at` is the very worktree that the plan names: one that does not stand there has another branch out. Asked behind standsAt, which has looked up the checkout. */
export function isOwnTree(at: string, plan: Plan): boolean {
  const copy = copies.get(at)
  return copy !== undefined && plan.worktree !== null && folderKey(worktreeFolder({ worktree: plan.worktree }, copy.mainRoot)) === folderKey(copy.root)
}

/** A folder's files, its path from the repository root. */
export type Listing = { folder: string; files: { name: string; mtimeMs: number }[] }

export const filesOf = (folder: string, entries: any[]): Listing => ({ folder, files: entries.filter(one => one.kind === 'file').map(one => ({ name: one.name, mtimeMs: one.mtimeMs })) })
export async function listFolder($: any, at: string, folder: string): Promise<Listing> {
  return filesOf(folder, await $.fs.list(`${at}/${folder}`))
}

/**
 * The folders that hold the pieces of work: plans/, and each one in work/ and
 * in plans/. Unless `isWhole`, those there that show no plan and hold no note
 * are as they were last listed, one with no plan's file for half a minute.
 * `lost`: the folders that could not be listed.
 */
export async function listPieces($: any, at: string, isWhole: boolean): Promise<{ listings: Listing[]; lost: Set<string> }> {
  const lost = new Set<string>()
  const entriesIn = (folder: string): Promise<any[]> =>
    $.fs.list(`${at}/${folder}`).catch(() => {
      lost.add(folder)
      return []
    })
  const [work, plans] = await Promise.all([entriesIn(WORK_FOLDER), entriesIn(PLANS_FOLDER)])
  const inside = (folder: string, entries: any[]) => entries.filter(one => one.kind === 'dir').map(one => `${folder}/${one.name}`)
  const folders = [...inside(WORK_FOLDER, work), ...inside(PLANS_FOLDER, plans)]
  const names = folders.join('\n')
  const isAll = isWhole || names !== mem.listedNames
  const now = await $.clock.now()
  const isPlanlessDue = now - mem.lastPlanlessAt >= PLANLESS_MS
  // The clock is this checkout's own: a look into another one leaves it.
  if (mem.root === at && (isAll || isPlanlessDue)) mem.lastPlanlessAt = now
  const isKept = (last: Listing) => !isPlanlessDue || last.files.some(one => one.name === 'plan.md')
  const pieces = await Promise.all(
    folders.map(async folder => {
      const last = listed.get(folder)
      if (last !== undefined && !isAll && !mem.shownFolders.has(folder) && isKept(last)) return last
      const found = await listFolder($, at, folder).catch(() => null)
      if (found === null) lost.add(folder)
      // Only what was listed here: an older look that ends later puts nothing back.
      if (mem.root === at) found === null ? listed.delete(folder) : listed.set(folder, found)
      return found
    }),
  )
  if (mem.root === at) mem.listedNames = names
  return { listings: [...pieces.filter(one => one !== null), ...(lost.has(PLANS_FOLDER) ? [] : [filesOf(PLANS_FOLDER, plans)])], lost }
}

/** A plan and what stands beside it, read; the paths from the repository root. `items`: what a run left to the owner, null with no such file. */
export type Found = { path: string; mtimeMs: number; text: string; plan: Plan; items: Item[] | null; note: { path: string; mtimeMs: number } | null; reportPath: string | null; report: Report | null; isClosed: boolean }

// In a piece's folder these three tell of its plan; plans/ itself may hold a report under any name.
const READ_IN_OWN = ['plan.md', 'verify.md', 'deferred.md']
/** Whether a folder is one piece's own, in work/ or in plans/. */
const isOwnFolder = (folder: string) => [WORK_FOLDER, PLANS_FOLDER].some(parent => folder.startsWith(`${parent}/`))

/** When the report beside a plan was written, null for none. */
export const reportedAt = (listings: Listing[], { reportPath }: Found): number | null =>
  reportPath === null ? null : (listings.find(one => one.folder === dirOf(reportPath))?.files.find(one => reportPath.endsWith(`/${one.name}`))?.mtimeMs ?? null)

/**
 * The handoff notes that stand here, the newest first, with what each says of
 * itself: those of a plan that is over, those older than its report, and of a
 * design that has gone on into plans since, are left out. `own`:
 * the root's HANDOFF.md, when this conversation wrote it. What cannot be read
 * joins `failed`.
 */
async function readNotes($: any, at: string, listings: Listing[], found: Found[], own: { mtimeMs: number } | null, failed: Set<string>): Promise<CockpitNote[]> {
  const textAt = (path: string, mtimeMs: number): Promise<string | null> =>
    textOf($, `${at}/${path}`, mtimeMs).catch(() => {
      failed.add(path)
      return null
    })
  // A design written after the note beside it, and no plan there: only such a one is read.
  const designs = listings.flatMap(({ folder, files }) => {
    const [design, note, plan] = ['design.md', 'handoff.md', 'plan.md'].map(name => files.find(one => one.name === name))
    return design !== undefined && note !== undefined && plan === undefined && design.mtimeMs > note.mtimeMs ? [{ path: `${folder}/design.md`, mtimeMs: design.mtimeMs }] : []
  })
  const over = await Promise.all(designs.map(async one => [one.path, { title: '', isOver: isDesignOver((await textAt(one.path, one.mtimeMs)) ?? '') }] as const))
  const plans = Object.fromEntries([...over, ...found.map(one => [one.path, { title: one.plan.title, isOver: isOver(one.plan, one.report), reportedAt: reportedAt(listings, one) }] as const)])
  const root = own === null ? [] : [{ path: ROOT_NOTE, mtimeMs: own.mtimeMs, name: ROOT_NOTE, plan: null, isQuestions: false }]
  const notes = [...root, ...notesIn(listings, plans)].sort((a, b) => b.mtimeMs - a.mtimeMs)
  return Promise.all(
    notes.map(async note => {
      const said = parseHandoff((await textAt(note.path, note.mtimeMs)) ?? '')
      return { ...note, n: said?.n ?? null, date: said?.date ?? null, step: said?.step ?? null }
    }),
  )
}

/** The plans in these folders. `failed`: the files that could not be read, which are tried again at the next look. */
export async function plansIn($: any, at: string, listings: Listing[]): Promise<{ found: Found[]; failed: Set<string> }> {
  const failed = new Set<string>()
  const read = new Map<string, string>()
  const withHeads = await Promise.all(
    listings.map(async listing => {
      const isOwn = isOwnFolder(listing.folder)
      const heads: Record<string, string> = {}
      for (const { name, mtimeMs } of listing.files) {
        if (isOwn ? !READ_IN_OWN.includes(name) : !name.endsWith('.md')) continue
        const path = `${listing.folder}/${name}`
        heads[name] = await textOf($, `${at}/${path}`, mtimeMs).catch(() => {
          failed.add(path)
          return ''
        })
        read.set(path, heads[name]!)
      }
      return { ...listing, heads }
    }),
  )
  return { found: await withPlaces($, at, foundIn(withHeads, read, failed)), failed }
}

/**
 * A plan that was committed before its worktree was made stands in every
 * checkout made from there on with no word of where it is built: one approved
 * and not begun gets these lines from the worktree of its name, where there is
 * one, else its Branch line from the branch that was made for it, where another
 * one is out here. It is shown and refused as built there, and no second build
 * of it starts.
 */
async function withPlaces($: any, at: string, found: Found[]): Promise<Found[]> {
  const isBare = ({ plan, isClosed }: Found) => plan.approved !== null && plan.branch === null && plan.worktree === null && plan.landed === null && !plan.marked && !isClosed
  if (!found.some(isBare)) return found
  const common = await commonOf($, at)
  if (common === null || !common.endsWith('/.git')) return found
  const records = await onConfig($, common)
  return Promise.all(
    found.map(async one => {
      const piece = pieceName(one.path)
      const worktree = `.claude/worktrees/${piece}`
      const folder = `${dirOf(common)}/${worktree}`
      if (!isBare(one) || folderKey(folder) === folderKey(at)) return one
      const branch = await branchFor($, common, piece, records)
      // The plan as it is built there names its branch, also where Git has none on record.
      if (await $.fs.exists(`${folder}/.git`).catch(() => false)) return { ...one, plan: { ...one.plan, worktree, branch: branch ?? (await pieceAt($, folder, piece))?.branch ?? null } }
      if (branch === null || (await branchAt($, at)) === branch) return one
      return { ...one, plan: { ...one.plan, branch } }
    }),
  )
}

/** The branch that Git has for a piece: one on record for it, else that of its old name; null for none. */
export async function branchFor($: any, common: string, piece: string, records: readonly BranchRecord[]): Promise<string | null> {
  for (const branch of [...onRecord(piece, records), oldName(piece)]) if (await hasBranch($, common, branch)) return branch
  return null
}

/** The branches that Git's config has on record as made by dforge (branches.mjs), read once for each change of that file; none where it cannot be read. */
export async function onConfig($: any, common: string): Promise<BranchRecord[]> {
  const [writtenAt = null] = await timesOf($, common, ['config'])
  if (writtenAt === null) return NO_RECORDS
  const kept = recordsRead.get(common)
  if (kept?.writtenAt === writtenAt) return kept.records
  const text: string | null = await $.fs.read(`${common}/config`).catch(() => null)
  const records = branchRecords(text)
  if (text !== null) recordsRead.set(common, { writtenAt, records })
  return records
}
const NO_RECORDS: BranchRecord[] = []
const recordsRead = new Map<string, { writtenAt: number; records: BranchRecord[] }>()

/**
 * The branches that dforge made in the repository of the checkout at `at`, by
 * the records of Git's config and the plans that stand here: in that checkout,
 * the main one, the owner's worktrees and, for each piece on record, its own.
 * The records are always read anew. The plans are lists of folders, and a landing
 * that waits asks each second: they are as last read for `maxAgeMs`, unless a
 * record or what the pane read of this checkout has changed.
 */
export async function madeAt($: any, at: string, maxAgeMs = LIST_MS): Promise<Made> {
  const common = await commonOf($, at)
  if (common === null) return madeFrom([], [], [])
  const now = await $.clock.now()
  const records = await onConfig($, common)
  const shown = foundHere?.root === at ? foundHere.found : null
  const kept = madeRead.get(at)
  if (kept !== undefined && kept.records === records && kept.shown === shown && now - kept.at < maxAgeMs) return kept.made
  // Two that ask at once share one look.
  const made = madeOf($, common, at, records)
  madeRead.set(at, { at: now, records, shown, made })
  return made
}
const madeRead = new Map<string, { at: number; records: BranchRecord[]; shown: Found[] | null; made: Promise<Made> }>()

/** The same, read now. What cannot be read is as if it were not there. */
async function madeOf($: any, common: string, at: string, records: BranchRecord[]): Promise<Made> {
  const main = common.endsWith('/.git') ? dirOf(common) : at
  const pieces = [...new Set(records.map(one => one.piece))]
  const treeOf = (piece: string): string => `${main}/.claude/worktrees/${piece}`
  const [here, theirs, own, there] = await Promise.all([
    Promise.all([...new Set([at, main])].map(folder => plansOf($, folder, false).catch((): Found[] => []))),
    inOwnersTrees($, main, false).catch((): Place<Found>[] => []),
    Promise.all(pieces.map(async piece => ({ piece, plan: await pieceAt($, treeOf(piece), piece).catch(() => null) }))),
    Promise.all(pieces.map(piece => $.fs.exists(`${treeOf(piece)}/.git`).catch(() => true))),
  ])
  const plans = [...here.flat(), ...theirs.flatMap(one => one.found)].map(one => ({ piece: pieceName(one.path), plan: one.plan }))
  return madeFrom(records, [...plans, ...own.flatMap(({ piece, plan }) => (plan === null ? [] : [{ piece, plan }]))], pieces.filter((_, k) => there[k]))
}

/** Whether Git has this branch, told with no process: by its own file, or its line among the packed ones. */
async function hasBranch($: any, common: string, branch: string): Promise<boolean> {
  if (await $.fs.exists(`${common}/refs/heads/${branch}`).catch(() => false)) return true
  const [packedAt = null] = await timesOf($, common, ['packed-refs'])
  return packedAt !== null && (await textOf($, `${common}/packed-refs`, packedAt).catch(() => '')).split(/\r?\n/).some(line => line.endsWith(` refs/heads/${branch}`))
}

/** The plans in folders already read: `read`, the texts by their path, `failed` those that could not be. */
export function foundIn(listings: (Listing & { heads: Record<string, string> })[], read: Map<string, string>, failed = new Set<string>()): Found[] {
  return piecesIn(listings).flatMap(({ plan: file, note, report: reportFile }): Found[] => {
    if (file === null) return []
    const text = read.get(file.path)!
    const left = itemsPath(file.path)
    const items = read.has(left) && !failed.has(left) ? parseItems(read.get(left)!) : null
    // What a phase waits for stands on the phase, so that every reader of the next one sees it.
    const plan = withItems(parsePlan(text), items)
    const reportPath = reportFile?.path ?? null
    const report = reportPath === null ? null : failed.has(reportPath) ? { error: 'could not read' } : parseReport(read.get(reportPath)!)
    return [{ ...file, text, plan, items, note, reportPath, report, isClosed: isClosed(plan, report) }]
  })
}

// The plans left in docs/plans, a folder that dforge does not read.
async function countOldPlans($: any, at: string): Promise<number> {
  try {
    return (await plansIn($, at, [await listFolder($, at, OLD_FOLDER)])).found.length
  } catch {
    return 0
  }
}

/** The plans in docs/dforge/plans that an earlier dforge, or another program, wrote in a form that is not read. */
async function countUnread($: any, at: string): Promise<number> {
  const files = (await $.fs.list(`${at}/${PLANS_FOLDER}`).catch(() => [])).filter((one: any) => one.kind === 'file')
  const heads = Object.fromEntries(await Promise.all(files.filter((one: any) => one.name.endsWith('.md')).map(async (one: any) => [one.name, await textOf($, `${at}/${PLANS_FOLDER}/${one.name}`, one.mtimeMs).catch(() => '')])))
  return unreadIn({ files, heads })
}

/** The run of this checkout whose plan file is gone: nothing else in Plans says that it is on, and ends it. */
export const lostRunOf = (shownRun: CockpitShownRun | null, snapshot: CockpitSnapshot | null): { name: string; isOn: boolean } | null =>
  shownRun === null || snapshot === null || snapshot.isStale || shownRun.run.state === 'finished' || snapshot.plans.includes(shownRun.run.plan) ? null : { name: pieceName(shownRun.run.plan), isOn: isUnderWay(shownRun.run) }

/**
 * The designs in these folders that no plan takes up yet, the newest first, nor
 * one in another checkout. None in a worktree that dforge made for one plan; one
 * of the owner's has its own.
 */
async function readDesigns($: any, at: string, listings: Listing[], failed: Set<string>): Promise<CockpitDesign[]> {
  if (await isPieceTree($, at, await mainOf($, at))) return []
  const found = await Promise.all(
    listings.map(async ({ folder, files }): Promise<CockpitDesign[]> => {
      const file = folder.startsWith(`${WORK_FOLDER}/`) ? files.find(one => one.name === 'design.md') : undefined
      if (file === undefined) return []
      const path = `${folder}/${file.name}`
      const text = await textOf($, `${at}/${path}`, file.mtimeMs).catch(() => {
        failed.add(path)
        return ''
      })
      const hasPlan = files.some(one => one.name === 'plan.md')
      if (!stands('Plan', { design: designSeen(text, [], hasPlan) })) return []
      const design = designSeen(text, (await takenElsewhere($, at, LIST_MS)).get(path) ?? [], hasPlan)
      if (!stands('Plan', { design })) return []
      const { name, parts, open } = design
      return [{ path, mtimeMs: file.mtimeMs, name: name || pieceName(path), parts, ...(open === undefined ? {} : { open }) }]
    }),
  )
  return found.flat().sort((a, b) => b.mtimeMs - a.mtimeMs)
}

const EMPTY = (oldPlans: number, unread: number, notes: CockpitNote[] = [], designs: CockpitDesign[] = []): CockpitSnapshot => ({ plans: [], shown: null, notes, designs, oldPlans, unread, isStale: false })

/**
 * Reads the pieces of work, docs/dforge/work and docs/dforge/plans under the
 * repository root, and the shown plan's files. `known` is the repository's run
 * where the caller has just read it.
 */
export async function readFiles($: any, isForced = false, known?: CockpitRun | null): Promise<void> {
  const no = (mem.filesBegun += 1)
  try {
    await readFolders($, no, isForced, known)
  } finally {
    if (mem.filesReading?.no === no) mem.filesReading = null
  }
}

/** The plan of this session's own work: its run's, also once that has ended, else the one in its hands, else the one it wrote; undefined for none. */
async function ownPlan($: any, at: string, run: CockpitRun | null): Promise<string | undefined> {
  if (isHeld(run, at)) return run!.plan
  return (await handoffNow($)).plan ?? (mem.wrotePlan?.root === at ? mem.wrotePlan.path : undefined)
}

/** Where a plan stands for this checkout. The one that a live run of this session builds stands here on whatever branch its phase tries things. */
async function standsNow($: any, at: string, run: CockpitRun | null, path: string, plan: Plan, branch: string | null | undefined): Promise<Stands> {
  return isLive(run) && isHeld(run, at) && run.plan === path ? 'here' : standsAt($, at, plan, branch)
}

async function readFolders($: any, no: number, isForced: boolean, known: CockpitRun | null | undefined): Promise<void> {
  const at = await currentRoot($)
  // A reading of a root the session has left since is dropped, and so is one that a later one overtook.
  const keep = async (value: CockpitSnapshot, sign = '') => {
    if (mem.root !== at || no < mem.filesKept) return
    mem.filesKept = no
    mem.signature = sign
    if (!same(await getSnapshot($), value)) await putSnapshot($, now => (no === mem.filesKept ? value : now))
  }
  const before = await getSnapshot($)
  const isWhole = isForced || mem.isWholeDue
  mem.isWholeDue = false
  const { listings, lost } = await listPieces($, at, isWhole)
  // A folder that held the shown plan and can no longer be read keeps its last reading.
  if (before?.shown) {
    const { folder } = placeOf(before.shown.path)
    if (lost.has(folder) || lost.has(dirOf(folder))) {
      await keep({ ...before, isStale: true, shown: { ...before.shown, error: 'not found' } })
      return
    }
  }
  const own = await writtenAs($, `${at}/${ROOT_NOTE}`)
  if (lost.has(WORK_FOLDER) && lost.has(PLANS_FOLDER)) {
    await keep(EMPTY(await countOldPlans($, at), 0, await readNotes($, at, [], [], own, new Set())))
    return
  }
  // The listing is compared before any text is looked at: most ticks end here.
  const chosen = await getPlan($)
  // A closed plan is shown only while its run goes on, or is stopped and not dismissed yet. While nobody knows of the runs, the one drawn counts.
  const run = known === undefined ? await readRun($, at).catch(async () => (await getRun($))?.run ?? null) : known
  let kept = run === null || run.state === 'finished' ? undefined : run.plan
  let branch = mem.isBranchNamed ? await branchAt($, at) : undefined
  const mine = await ownPlan($, at, run)
  const sign = JSON.stringify([listings, chosen, mine, kept, String(branch), own?.mtimeMs])
  // The shown plan's worktree comes and goes without a word in these folders.
  const isPlaceNew = before?.shown?.plan ? (await standsNow($, at, run, before.shown.path, before.shown.plan, branch)) !== before.shown.stands : false
  if (!isForced && sign === mem.signature && before !== null && !before.isStale && !isPlaceNew) {
    if (mem.root === at) mem.filesKept = Math.max(mem.filesKept, no)
    // The plans are as they were read: only the run may have come to its end since.
    const isDropped = run !== null && overs?.root === at && overs.plans.has(run.plan) && (await dropOver($, at, overs.plans).catch(() => false))
    if (!isDropped) return
    kept = undefined
  }
  if (!isForced && mem.filesReading?.sign === sign) return
  mem.filesReading = { no, sign }
  const { found, failed } = await plansIn($, at, listings)
  if (mem.root === at) {
    overs = { root: at, plans: oversOf(found) }
    foundHere = { root: at, found }
  }
  if (await dropOver($, at, oversOf(found)).catch(() => false)) kept = undefined
  const [notes, designs] = await Promise.all([readNotes($, at, listings, found, own, failed), readDesigns($, at, listings, failed)])
  // A file or a folder that could not be read is tried again at the next tick.
  const readAs = failed.size > 0 ? '' : sign

  const open = found.filter(one => one.path === kept || !one.isClosed)
  const isNamed = open.some(one => one.plan.branch !== null)
  if (isNamed && !mem.isBranchNamed) branch = await branchAt($, at)
  if (mem.root === at) {
    // Another branch is out: the repository is read at the next tick, also where nothing else happens.
    if (branch !== undefined && mem.foldersBranch !== undefined && branch !== mem.foldersBranch) mem.lastRepoAt = 0
    mem.foldersBranch = branch
    mem.isBranchNamed = isNamed
    mem.shownFolders = new Set([...open.map(one => placeOf(one.path).folder), ...[...notes, ...designs].map(one => dirOf(one.path))])
  }
  const plans = planOrder(open.map(({ path, plan, mtimeMs, note, report }) => ({ path, mtimeMs, ...(note === null ? {} : { noteMtimeMs: note.mtimeMs }), report, ...(plan.branch !== null && plan.branch === branch ? { isOwn: true } : {}) })))
  // The shown plan, listed but no longer readable, keeps its place: it is drawn stale.
  const unread = before?.shown && failed.has(before.shown.path) ? before.shown : null
  if (unread !== null) {
    plans.splice(Math.min(Math.max(0, before!.plans.indexOf(unread.path)), plans.length), 0, unread.path)
    mem.shownFolders.add(placeOf(unread.path).folder)
  }
  const started = await cockpitAt($, at).then(({ plan }) => plan, () => before?.shown?.path)
  // What the owner turned to, then this session's own work, then what the checkout showed last; else the first that is built here.
  const firstHere = async () => {
    for (const one of plans) {
      const its = open.find(plan => plan.path === one)
      // One that cannot be read now was here a moment ago.
      if (its === undefined || (await standsNow($, at, run, one, its.plan, branch)) === 'here') return one
    }
    return plans[0]
  }
  const path = [chosen, mine, started].find(one => one && plans.includes(one)) ?? (await firstHere())
  if (path === undefined) {
    await keep(EMPTY(found.length > 0 ? 0 : await countOldPlans($, at), found.length > 0 ? 0 : await countUnread($, at), notes, designs), readAs)
    return
  }
  const one = open.find(plan => plan.path === path)
  if (one === undefined) {
    await keep({ plans, shown: { ...unread!, error: 'unreadable' }, notes, designs, oldPlans: 0, unread: 0, isStale: true }, readAs)
    return
  }
  const { mtimeMs, plan, text, note: noteFile, report, reportPath } = one
  // A note that cannot be read again keeps its last reading, stale.
  const noteText = noteFile === null ? '' : await textOf($, `${at}/${noteFile.path}`, noteFile.mtimeMs).catch(() => null)
  const lastNote = before?.shown?.path === path ? before.shown.note : null
  const note = noteText === null ? lastNote : parseHandoff(noteText)
  const shown: CockpitShown = { path, mtimeMs, plan, choices: choicesOf(text), error: null, note, ...(noteText === null ? { isNoteStale: true } : {}), report, reportPath, stands: await standsNow($, at, run, path, plan, branch) }
  await keep({ plans, shown, notes, designs, oldPlans: 0, unread: 0, isStale: noteText === null }, readAs)
}

/** A plan that is over for the run it had: why, and whether it is closed, by its line or a clean report. */
type Over = { title: string; why: string; isClosed: boolean }
/** The plans that were over when the folders were last read. */
let overs: { root: string; plans: Map<string, Over> } | null = null

/** All the plans of the checkout when its folders were last read. */
export let foundHere: { root: string; found: Found[] } | null = null

const HAS_REPORT = 'it has its report'
/** The plans among these that are over, by path. A report that cannot be read ends nothing: Verify is owed. */
export const oversOf = (plans: readonly Pick<Found, 'path' | 'plan' | 'report' | 'isClosed'>[]): Map<string, Over> =>
  new Map(
    plans.flatMap(({ path, plan, report }) => {
      const isByLine = plan.closed !== null
      // A plan in a worktree is over at a clean report, though it stays open until it lands.
      return isByLine || isReadable(report) ? [[path, { title: titleOf(plan.title), why: isByLine ? 'its plan is closed' : HAS_REPORT, isClosed: isOver(plan, report) }] as const] : []
    }),
  )
export const isReadable = (report: Report | null): boolean => report !== null && !('error' in report)

/** Whether a run that is over may still get its end from its own session: it finishes there, and starts the plan kept to follow it. */
function isAtWork(run: CockpitRun, at: string, now: number): boolean {
  if (isHeld(run, at)) return isBusy() || mem.acting !== null || mem.wish !== null
  return isTurnElsewhere(run, now) || (run.state === 'finished' && run.then !== undefined && now - run.stampedAt <= STALE_MS)
}

/**
 * `isEnded`: the owner's word or the turn's end decided it here, whatever this
 * session still has in hand; a live run of it goes then too. `starts`: the plan
 * that starts next. `isPress`: the owner's word, which an older dforge's record
 * waits for.
 */
type Dropping = { isEnded?: boolean; starts?: string; isPress?: boolean }

/**
 * Drops the checkout's run when its plan is among `plans`, and those set aside:
 * a stopped one by the report too, a finished one once its plan is closed, as
 * its row is worth reading until then. One line says each. Whether the
 * checkout's own went.
 */
export async function dropOver($: any, at: string, plans: ReadonlyMap<string, Over>, { isEnded = false, starts, isPress = false }: Dropping = {}): Promise<boolean> {
  const session = await $.session.id()
  const overIn = ({ runs, origins }: Joined, now: number) => {
    const mayGo = (key: string) => !staysThere(origins[key], now, session, isPress)
    const run = checkedRun(runs[at], at, now)
    const over = run === null ? undefined : plans.get(run.plan)
    const isDue = run !== null && over !== undefined && !owed.has(at) && mayGo(at) && (run.state === 'stopped' || (over.isClosed && (run.state === 'finished' || (isEnded && isHeld(run, at)))))
    const own = isDue && ((isEnded && isHeld(run, at)) || !isAtWork(run, at, now)) ? run : null
    return { own, asides: Object.keys(asideRuns(runs, at)).filter(plan => plans.has(plan) && mayGo(asideKey(at, plan))) }
  }
  type OverIn = ReturnType<typeof overIn>
  const isNone = ({ own, asides }: OverIn) => own === null && asides.length === 0
  if (isNone(overIn(await joinedAt($, at), await $.clock.now()))) return false
  let gone = null as OverIn | null
  const isWritten = await changeRuns(
    $,
    at,
    (runs, now, joined) => {
      gone = overIn(joined, now)
      if (isNone(gone)) return undefined
      const { [at]: record, ...others } = runs
      return gone.asides.reduce((left, plan) => withoutAside(left, at, plan), gone.own === null ? runs : others)
    },
    PATIENT_WAITS,
    isPress,
  )
  if (!isWritten || gone === null) return false
  const { own, asides } = gone as OverIn
  const tell = (plan: string, then = '') => say($, `the auto run of "${plans.get(plan)!.title}" is over: ${plans.get(plan)!.why}.${then}`)
  if (own !== null) {
    if (isHeld(own, at)) letGo($)
    const dropped = own.then === undefined || own.then === starts ? '' : ` "${await thenTitle($, at, own.then)}" no longer follows it.`
    // Of one that finished with its report its owner has just been told that.
    if (own.state !== 'finished' || dropped !== '' || plans.get(own.plan)!.why !== HAS_REPORT) tell(own.plan, dropped)
  }
  for (const plan of asides) tell(plan)
  await showRunRow($)
  return own !== null
}

/** The same at a press that starts a run, when no pane may have looked: the plans of the runs kept for this checkout, read now. */
export async function dropOverAt($: any, at: string, given: Dropping = {}): Promise<void> {
  const runs = await runsAt($, at)
  const run = checkedRun(runs[at], at, await $.clock.now())
  const paths = new Set([...(run === null || isLive(run) ? [] : [run.plan]), ...Object.keys(asideRuns(runs, at))])
  if (paths.size === 0) return
  const plans = await Promise.all([...paths].map(path => planAt($, at, path).catch(() => null)))
  await dropOver($, at, oversOf(plans.filter(one => one !== null)), { ...given, isPress: true })
}

/** The records without those of `plan` set aside in the checkout, in whatever spelling. */
export function withoutAside(runs: Record<string, unknown>, at: string, plan: string): Record<string, unknown> {
  const key = asideKeyIn(runs, at, plan)
  if (key === null) return runs
  const { [key]: _, ...others } = runs
  return withoutAside(others, at, plan)
}

/** The account's usage windows, from the session's figures; an odd entry costs only itself. */
export function limitsFrom(figures: any): CockpitUsage['limits'] {
  const listed: any[] = Array.isArray(figures?.rateLimits) ? figures.rateLimits : []
  return listed.filter(one => one !== null && typeof one === 'object').map(one => {
    const resetsAt = typeof one.resetsAt === 'string' ? Date.parse(one.resetsAt) : NaN
    return { kind: one.kind, percent: one.percentUsed, resetsAt: Number.isFinite(resetsAt) ? resetsAt : null }
  })
}

export async function readContext($: any, withBreakdown = false): Promise<void> {
  const before = await getContext($)
  let figures: any
  try {
    figures = await $.session.usage()
  } catch (error) {
    if (before !== null && !before.isStale) await putContext($, () => ({ ...before, isStale: true }))
    throw error
  }
  let compactAt: number | null | undefined
  if (withBreakdown) {
    try {
      const detail = (await $.session.usage({ breakdown: 'summary' })).context.breakdown
      if (detail !== undefined) compactAt = detail.isAutoCompactEnabled ? (detail.autoCompactThreshold ?? null) : null
    } catch {
      // No breakdown on this host: the meter shows the budget alone.
    }
  }
  // Without a breakdown the point that stands as this is written stays: a turn's own reading may have come since.
  const context = (now: CockpitContext | null): CockpitContext => ({ ...(typeof figures.context.tokens === 'number' ? { tokens: figures.context.tokens } : {}), window: figures.context.window, compactAt: compactAt === undefined ? (now?.compactAt ?? null) : compactAt, startedAt: figures.startedAt })
  if (!same(before, context(before))) await putContext($, context)
  const limits = limitsFrom(figures)
  const usage = await getUsage($)
  const next: CockpitUsage = { limits, hasReply: usage.hasReply || limits.length > 0 }
  if (!same(usage, next)) await putUsage($, () => next)
}

/** The settings that say where the host compacts, as last counted with; null before the first look. */
let compactSaid: string | null = null

/** Asked each second, for the owner may change them between two turns: the context is counted anew only once one of them has changed. */
export async function readCompaction($: any): Promise<void> {
  const { autoCompactEnabled, autoCompactWindow, modelSettings } = await $.settings.read()
  const said = JSON.stringify([autoCompactEnabled, autoCompactWindow, modelSettings])
  if (said === compactSaid) return
  if (compactSaid !== null) await readContext($, true)
  compactSaid = said
}

// The account file of CLAUDE_CONFIG_DIR, else of home: once a session, and until it could be read.
export async function readAccount($: any): Promise<void> {
  const home = await homeOf($)
  const configDir = String((await $.env.get('CLAUDE_CONFIG_DIR')) || '')
  const before = await getAccount($)
  let file: unknown = null
  try {
    file = JSON.parse(await $.fs.read(`${slash(configDir) || home}/.claude.json`))
  } catch {
    // Never read: the card is gray, with no limit rows. Read before: that reading stays, stale.
  }
  const value = file === null && before?.isRead ? { ...before, isStale: true } : accountFrom(file, configDir, home)
  if (!same(await getAccount($), value)) await putAccount($, () => value)
}

/** The effort that CLAUDE_CODE_EFFORT_LEVEL holds the session to: `auto` and `unset` name none. */
async function envEffort($: any) {
  const level = effortValue(await $.env.get('CLAUDE_CODE_EFFORT_LEVEL').catch(() => null))
  return level === 'auto' || level === 'unset' ? null : level
}

// The session's model, and the effort the last step sent while that model
// holds; else the one last heard of it, the environment's or the one the
// settings keep, for the model or for all.
export async function readEngine($: any): Promise<void> {
  let model: string | null = null
  let effort: string | number | null = null
  try {
    model = (await $.session.model()) || null
  } catch {
    // The first request names it.
  }
  try {
    effort = mem.heardEffort !== null && model !== null && mem.heardEffort.model === modelName(model) ? mem.heardEffort.effort : ((await envEffort($)) ?? startEffort(await $.settings.read(), model))
  } catch {
    // The first request names it.
  }
  const before = await getEngine($)
  const isHeld = before?.model != null && (model === null || modelName(model) === modelName(before.model))
  const value = isHeld ? { model: before.model, effort: before.effort ?? effort } : { model, effort }
  if (!same(await getEngine($), value)) await putEngine($, () => value)
}

// The /config row "Theme", and Remote Control: on with a device attached, or by the row "Enable Remote Control for all sessions".
export async function readRemote($: any): Promise<void> {
  try {
    const rows = await $.config.list()
    const valueOf = (key: string) => rows.find((one: any) => one.key === key)?.value
    const theme = valueOf('theme')
    const named = typeof theme === 'string' ? theme : null
    if ((await getTheme($)) !== named) await putTheme($, () => named)
    const isOn = String(valueOf('remoteControl')) === 'true' || (await $.session.surfaces()).some((one: string) => one !== 'terminal')
    if ((await getRemote($)) !== isOn) await putRemote($, () => isOn)
  } catch {
    // The last answer stands; before the first one the card has no word of it.
  }
}

/** The host's own commands that change what Account says of the owner, or the theme. */
export const OWNERS_COMMANDS = ['login', 'logout', 'config', 'theme']

/** What it may have changed, read anew: of another account no limit is known before its first reply. */
export async function heardOwners($: any): Promise<void> {
  const before = await getAccount($)
  await Promise.all([readAccount($), readRemote($)])
  const now = await getAccount($)
  if (before !== null && now !== null && (before.email !== now.email || before.organization !== now.organization)) await putUsage($, () => ({ limits: [], hasReply: false }))
}

// The version this plugin was loaded at: an update shows after a reload.
export async function readVersion($: any): Promise<void> {
  let version: string | null = null
  try {
    const manifest = JSON.parse(await $.fs.read(`${$.plugin.root}/.claude-plugin/plugin.json`))
    if (typeof manifest.version === 'string') version = String(withoutControls(manifest.version))
  } catch {
    // The header goes without it.
  }
  if ((await getVersion($)) !== version) await putVersion($, () => version)
}
