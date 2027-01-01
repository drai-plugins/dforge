// The Deferred list: what the runs left to the owner, picked and planned.

import type { CockpitDesigning, CockpitSnapshot } from '../../types'
import { OLD_REFS, pieceOf as madeForOf } from './branches.mjs'
import type { Made } from './branches.mjs'
import { OLD_LIST, deferredGroups, itemsPath, parseItems, pickKey, pickOne, pickedGroups, planItemsPrompt, plansOnce } from './deferred.mjs'
import type { Group, Item, Place } from './deferred.mjs'
import { PLANS_FOLDER, WORK_FOLDER, designOf, folderKey, pieceName, parsePlan, partOf, placeOf, worktreeFolder } from './model.mjs'
import { UNLANDED_FORMAT, unlandedFrom } from './repo.mjs'
import { slash } from './storage'
import { deferredPages, DESIGNS_LIST, handoffPages } from './view.mjs'
import { getSnapshot, getOptions, getDeferred, putDeferred, getPicking, putPicking, putDesigning, NO_DESIGNING } from './state'
import { mainAt } from './answers'
import { BUTTONS } from './draw'
import { sendOrKeep } from './judge'
import { buildAt, clearPastLine, goHome, leaveRefusal, pressOnce } from './land'
import { landsHere } from './landself'
import { LIST_MS, mem } from './memory'
import { currentRoot, filesOf, foundHere, foundIn, listFolder, listPieces, madeAt, plansIn, readBranch, textOf } from './plans'
import type { Found } from './plans'
import { same } from './project'
import { CHECK_TAIL, gitAt, ownersTrees, pieceAt } from './remove'
import type { FileEntry } from './remove'
import { commonOf, readRepo } from './repo'
import { runRefusal } from './resume'
import { focus, openAsked, showView, unfoldPlans } from './seat'
import { OPENED, titleOf, whyNot } from './start'

/** The branches of dforge's that have not landed, as git last listed them; `sign`: what told that they may have changed. */
export type Unlanded = { base: string; branches: ReturnType<typeof unlandedFrom> }
let unlanded: (Unlanded & { sign: string }) | null = null
/** The plans of a branch that is checked out nowhere, as they stood at its last commit. */
const branchPlans = new Map<string, { tip: string; found: Found[] }>()

/** Those of them that origin's default branch, as last fetched, holds, null for no such branch; `sign`: what tells that it may be otherwise. */
export const refsHeld = new Map<string, { sign: string; branches: string[] | null }>()
/** The branches and what is on them are asked of git anew at the next look. */
export function forgetBranches(): void {
  unlanded = null
  refsHeld.clear()
  branchPlans.clear()
  mem.deferredReadAt = 0
}

/** When each of these files of git's was last written, null for one not there. */
export function timesOf($: any, common: string | null, paths: string[]): Promise<(number | null)[]> {
  return Promise.all(paths.map(path => $.fs.stat(`${common}/${path}`).then((one: any) => Number(one.mtimeMs), () => null)))
}

/** What tells, with no process, that the branches of dforge's may have changed: their files, the packed ones, and where the checkouts stand; null when there is none. */
async function branchSign($: any, common: string, made: Made): Promise<string | null> {
  const folder = `${common}/${OLD_REFS.slice(0, -1)}`
  const isThere = await $.fs.exists(folder).catch(() => false)
  const loose = ((isThere ? await $.fs.list(folder).catch(() => []) : []) as { name: string; mtimeMs: number }[]).map(one => [one.name, one.mtimeMs])
  const names = [...made.keys()]
  const files = await timesOf($, common, names.map(name => `refs/heads/${name}`))
  loose.push(...names.flatMap((name, k): [string, number][] => (files[k] === null ? [] : [[name, files[k]!]])))
  const [packedAt = null, tables = null] = await timesOf($, common, ['packed-refs', 'reftable/tables.list'])
  const packed = packedAt === null ? '' : await textOf($, `${common}/packed-refs`, packedAt).catch(() => '')
  const isPacked = packed.includes(` ${OLD_REFS}`) || (names.length > 0 && packed.split(/\r?\n/).some(line => names.some(name => line.endsWith(` refs/heads/${name}`))))
  if (loose.length === 0 && !isPacked && tables === null) return null
  return JSON.stringify([loose, isPacked && packedAt, tables, await timesOf($, common, ['HEAD', 'logs/HEAD', 'worktrees'])])
}

/** The refs that git is asked about: those of the old name, and each other one that dforge made. */
export const madeRefs = (made: Made): string[] => [OLD_REFS, ...[...made.keys()].map(name => `refs/heads/${name}`)]

/** Those branches, asked of git once they may have changed; as last listed when it fails, until they may have changed again. Against the default branch, else the one that the main checkout's plans were made from. */
export async function unlandedAt($: any, mainRoot: string, plans: () => Promise<readonly Found[]>, isForced: boolean): Promise<Unlanded> {
  const common = await commonOf($, mainRoot)
  const made = await madeAt($, mainRoot)
  const at = common === null ? null : await branchSign($, common, made)
  if (at === null) {
    unlanded = null
    return { base: 'HEAD', branches: [] }
  }
  const sign = `${common} ${at}`
  if (!isForced && unlanded?.sign === sign) return unlanded
  const copy = await $.vcs.detect({ path: mainRoot }).catch(() => null)
  const name = copy?.defaultBranch || (await plans()).find(one => one.plan.from !== null)?.plan.from!.branch
  for (const base of [...(name ? [`refs/heads/${name}`, `refs/remotes/origin/${name}`] : []), 'HEAD']) {
    const ran = await gitAt($, mainRoot, ['for-each-ref', `--no-merged=${base}`, `--format=${UNLANDED_FORMAT}`, ...madeRefs(made)])
    if (ran.exitCode !== 0) continue
    unlanded = { sign, base, branches: unlandedFrom(ran.stdout) }
    return unlanded
  }
  unlanded = { base: 'HEAD', branches: [], ...unlanded, sign }
  return unlanded
}

// A piece of work that a changed file is of: its own folder, or its name in plans/.
const PIECE_FILE = new RegExp(`^((?:${WORK_FOLDER}|${PLANS_FOLDER})/[^/]+)/[^/]+$|^${PLANS_FOLDER}/([^/]+?)(?:\\.deferred|\\.verify)?\\.md$`)

/** The plans that a branch checked out nowhere brought, read with git: where it tracks the plans folder, else none. */
async function plansOnBranch($: any, mainRoot: string, base: string, made: Made, { branch, tip }: { branch: string; tip: string }): Promise<Found[]> {
  const kept = branchPlans.get(branch)
  if (kept?.tip === tip) return kept.found
  const ran = await gitAt($, mainRoot, ['diff', '--name-only', '--no-renames', '-z', `${base}...refs/heads/${branch}`, '--', 'docs/dforge'])
  const paths = new Set<string>()
  // A branch that shares nothing with the default one is not asked about again before its next commit.
  for (const file of ran.exitCode === 0 ? String(ran.stdout).split('\0') : []) {
    const [, folder, name] = PIECE_FILE.exec(file) ?? []
    if (folder !== undefined) paths.add(`${folder}/plan.md`)
    else if (name !== undefined) paths.add(`${PLANS_FOLDER}/${name}.md`)
  }
  const textAt = async (path: string): Promise<string | null> => {
    const shown = await gitAt($, mainRoot, ['show', `${tip}:${path}`])
    return shown.exitCode === 0 ? String(shown.stdout) : null
  }
  const pieces = await Promise.all(
    [...paths].map(async path => {
      const text = await textAt(path)
      if (text === null || (madeForOf(branch, made) !== pieceName(path) && parsePlan(text).branch !== branch)) return []
      const beside = [itemsPath(path), placeOf(path).report]
      const texts = await Promise.all(beside.map(textAt))
      return foundBeside(new Map([[path, text], ...beside.flatMap((one, k): [string, string][] => (texts[k] === null ? [] : [[one, texts[k]!]]))]), placeOf(path).folder)
    }),
  )
  const found = ran.exitCode === 0 ? pieces.flat() : (kept?.found ?? [])
  branchPlans.set(branch, { tip, found })
  return found
}

/** One piece's plan from its files' texts. */
const foundBeside = (read: Map<string, string>, folder: string): Found[] => {
  const files = [...read].map(([path, text]) => ({ name: path.slice(folder.length + 1), text }))
  return foundIn([{ folder, files: files.map(({ name }) => ({ name, mtimeMs: 0 })), heads: Object.fromEntries(files.map(({ name, text }) => [name, text])) }], read)
}

/** The plans of the worktree at `at` that `branch` may count for: the one it was made for, `own`, and those the main checkout does not hold or says are built there. */
async function plansInTree($: any, at: string, branch: string, own: string | null, main: ReadonlyMap<string, Found>): Promise<Found[]> {
  const isWanted = (name: string) => name === own || !main.has(name) || main.get(name)!.plan.branch === branch
  const entriesIn = (folder: string): Promise<any[]> => $.fs.list(`${at}/${folder}`).catch(() => [])
  const [work, plans] = await Promise.all([entriesIn(WORK_FOLDER), entriesIn(PLANS_FOLDER)])
  const inside = (folder: string, entries: any[]) => entries.filter(one => one.kind === 'dir' && isWanted(one.name)).map(one => `${folder}/${one.name}`)
  const listings = await Promise.all([...inside(WORK_FOLDER, work), ...inside(PLANS_FOLDER, plans)].map(folder => listFolder($, at, folder).catch(() => null)))
  const older = filesOf(PLANS_FOLDER, plans.filter(one => isWanted(one.name.replace(/(?:\.deferred|\.verify|(?:\.questions)?\.handoff)?\.md$/, ''))))
  return (await plansIn($, at, [...listings.filter(one => one !== null), older])).found
}

/** Every plan of the checkout at `at`, open or closed: as the pane last read them, or with `isForced` anew. */
export async function plansOf($: any, at: string, isForced: boolean): Promise<Found[]> {
  return !isForced && foundHere?.root === at ? foundHere.found : (await plansIn($, at, (await listPieces($, at, true)).listings)).found
}

/** The plans of the owner's worktrees as last read, or being read, for all who ask: a list of folders for each. */
let treesRead: { of: string; at: number; places: Promise<Place<Found>[]> } | null = null
/** The plans that stand in the worktrees of the owner's, where those made there stay (A3.465). */
export async function inOwnersTrees($: any, mainRoot: string, isForced: boolean): Promise<Place<Found>[]> {
  const now = await $.clock.now()
  if (!isForced && treesRead !== null && treesRead.of === mainRoot && now - treesRead.at < LIST_MS) return treesRead.places
  const places = ownersTrees($, mainRoot).catch(() => []).then(trees => Promise.all(trees.map(async (folder): Promise<Place<Found>> => ({ branch: null, folder, found: await plansOf($, folder, isForced).catch(() => []) }))))
  treesRead = { of: mainRoot, at: now, places }
  return places
}

/** Every plan here once, the branches of dforge's that have not landed, and the old list: from the main checkout, its worktrees and git. With `isForced` nothing is taken as last read. */
export async function readItems($: any, isForced: boolean): Promise<{ mainRoot: string; plans: Found[]; places: Place<Found>[]; old: Item[] }> {
  const mainRoot = await mainOf($, await currentRoot($))
  const main = await plansOf($, mainRoot, isForced)
  const oldFile = `${mainRoot}/${OLD_LIST}`
  const old = await $.fs.stat(oldFile).then((one: any) => textOf($, oldFile, one.mtimeMs)).then(parseItems).catch(() => [])
  const { base, branches } = await unlandedAt($, mainRoot, async () => main, isForced)
  const made = await madeAt($, mainRoot)
  const byPiece = new Map(main.map(one => [pieceName(one.path), one]))
  const places = await Promise.all(
    branches.map(async (one): Promise<Place<Found>> => {
      const { branch, folder } = one
      const isThere = folder !== null && folderKey(folder) === folderKey(mainRoot)
      const found = isThere ? [] : folder === null ? await plansOnBranch($, mainRoot, base, made, one) : await plansInTree($, folder, branch, madeForOf(branch, made), byPiece)
      return { branch, folder, found }
    }),
  )
  // Behind the branches: a plan that is being built counts as its own worktree has it.
  places.push(...(await inOwnersTrees($, mainRoot, isForced)))
  return { mainRoot, plans: plansOnce(main, made, places), places, old }
}

/** What the Deferred list holds, read each `everyMs` at most; from a worktree, where all of the main checkout's folders are listed, less often. */
export async function readDeferred($: any, everyMs = 0, isForced = false): Promise<Group[]> {
  const now = await $.clock.now()
  const here = await currentRoot($)
  const isLinked = (await commonOf($, here)) !== `${here}/.git`
  if (!isForced && now - mem.deferredReadAt < Math.max(everyMs, isLinked ? LIST_MS : 0)) return getDeferred($)
  mem.deferredReadAt = now
  const { plans, places, old } = await readItems($, isForced)
  const groups = deferredGroups(plans, places, old)
  if (mem.root === here && !same(await getDeferred($), groups)) await putDeferred($, () => groups)
  return groups
}

export const openPicks = (groups: readonly Group[], picks: readonly string[]): string[] => picks.filter(one => pickedGroups(groups, [one]).length > 0)

/** Opens the Deferred list in the plan's place, its card unfolded, what it holds read anew; the first item takes the keys. */
async function openDeferred($: any): Promise<void> {
  await unfoldPlans($)
  await putDesigning($, () => NO_DESIGNING)
  await putPicking($, () => ({ page: 0, picks: [], said: null }))
  const [first] = await readDeferred($, 0, true).catch(() => getDeferred($))
  await focus($, first === undefined ? BUTTONS['Close list']!.key : `${BUTTONS.Pick!.key}-${pickKey(first.piece, first.items[0]!.n)}`)
}

/** `f`, Deferred and Close list: the list, or the plan again. */
export async function turnDeferred($: any): Promise<void> {
  const isFolded = (await getOptions($)).collapsed.includes('plans')
  if (isFolded || (await getPicking($)) === null) return openDeferred($)
  await putPicking($, () => null)
  await focus($, BUTTONS.Deferred!.key)
}

/** `/dforge:cockpit deferred`: it was typed in the prompt, so a pane that stands is asked for too, and the ring is seen. */
export async function askDeferred($: any, inWhole = false): Promise<string> {
  if ((await getOptions($)).hidden.includes('plans')) return 'The Deferred list stands in the Plans card: show that card in the settings.'
  await showView($, 'cards')
  const opened = await openAsked($, inWhole)
  await openDeferred($)
  return opened.isPlaced ? OPENED : `Cockpit waiting: ${opened.reason ?? 'no surface placed it'}`
}

const NOT_ALONE = 'Items of a kept branch are planned by themselves.'
const NOT_BESIDE = "Another checkout's items are planned apart."
/** A press on a button of the list, or on the one that opens it. */
export async function pressDeferred($: any, label: string, at: string | undefined, mayClear: boolean): Promise<void> {
  if (label === 'Deferred' || label === 'Show' || label === 'Close list') return turnDeferred($)
  const groups = await getDeferred($)
  if (label === 'More') return void (await putPicking($, now => (now === null ? null : { ...now, page: (now.page + 1) % deferredPages(groups), said: null })))
  if (label === 'Pick') {
    return void (await putPicking($, now => {
      if (now === null) return null
      const { picks, hasLetGo } = pickOne(groups, openPicks(groups, now.picks), at!)
      return { ...now, picks, said: !hasLetGo ? null : pickedGroups(groups, [...now.picks, at!]).some(one => one.branch !== null) ? NOT_ALONE : NOT_BESIDE }
    }))
  }
  await pressOnce('send', async () => {
    const said = await planPicked($).catch((error: unknown) => `Not planned: ${whyNot(error)}`)
    await putPicking($, now => (now === null || said === null ? null : { ...now, said }))
  }, mayClear)
}

/** Plan them: one prompt that plans the picked items, a kept branch's where that branch stands; why it was not sent, null once it was. */
async function planPicked($: any): Promise<string | null> {
  const groups = pickedGroups(await readDeferred($, 0, true), (await getPicking($))?.picks ?? [])
  if (groups.length === 0) return 'Pick an item first.'
  const open = groups.find(one => !one.isBuilt && one.items.some(item => item.kind !== 'later'))
  if (open !== undefined) return `Not planned: "${titleOf(open.title)}" is not finished. Tell its session what you decide, and it goes on.`
  const why = await sendPlan($, groups[0]!, isAway => planItemsPrompt(groups, isAway))
  return why === null ? null : `Not planned: ${why}`
}

export const areDesignsOpen = ({ isOpen }: CockpitDesigning, snapshot: CockpitSnapshot | null): boolean => isOpen && (snapshot?.designs ?? []).length > 0

/** The list of the designs without a plan in the plan's place, or the plan again: the ring on its first Plan, or on Show. */
async function showDesigns($: any, isOpen: boolean): Promise<void> {
  await putPicking($, () => null)
  await putDesigning($, () => ({ ...NO_DESIGNING, isOpen }))
  const [first] = (await getSnapshot($))?.designs ?? []
  await focus($, isOpen && first !== undefined ? `${BUTTONS.Plan!.key}-${first.path}` : `${BUTTONS.Show!.key}-${DESIGNS_LIST}`)
}

/** A press on a button of the designs without a plan, in their rows and in their list. */
export async function pressDesign($: any, label: string, at: string | undefined, mayClear: boolean): Promise<void> {
  if (label === 'Show' || label === 'Close list') return showDesigns($, label === 'Show')
  if (label === 'More') {
    const pages = handoffPages((await getSnapshot($))?.designs.length ?? 0)
    return void (await putDesigning($, now => ({ ...now, page: (now.page + 1) % pages, said: null })))
  }
  await pressOnce('send', async () => {
    const why = await planDesign($, at!).catch(whyNot)
    await putDesigning($, now => (why === null ? NO_DESIGNING : { ...now, said: `Not planned: ${why}` }))
  }, mayClear)
}

/** Plan: the prompt that plans the design at `path`, or the next of its parts, by the file as it stands now; why it was not sent, null once it was. */
async function planDesign($: any, path: string): Promise<string | null> {
  const here = await currentRoot($)
  const taken = (await takenElsewhere($, here, 0)).get(path) ?? []
  const { isPlanned, parts, open } = designOf(await $.fs.read(`${here}/${path}`), taken)
  if (isPlanned || (parts === null && open === undefined && taken.includes(WHOLE))) return 'its design no longer waits for a plan.'
  return sendPlan($, { branch: null, folder: await planHome($, here, await mainOf($, here)) }, () => `Plan ${path}${parts === null ? '' : ` part ${parts.next}`} with dforge:planning.`)
}

/**
 * Whether a checkout is a worktree that dforge made for one plan, which goes with
 * it: under `.claude/worktrees/`, where Claude Code puts its own too, and with a
 * plan's date in its name, or, as an older dforge named it, that of a plan which
 * stands in it. A phase's and one that a removal has aside count as their plan's.
 */
export async function isPieceTree($: any, folder: string, mainRoot: string): Promise<boolean> {
  const at = slash(folder)
  if (!folderKey(at).startsWith(`${folderKey(`${mainRoot}/.claude/worktrees`)}/`)) return false
  const name = at.slice(at.lastIndexOf('/') + 1).replace(CHECK_TAIL, '')
  if (/^\d{4}-\d\d-\d\d-/.test(name)) return true
  const names = [name, name.replace(/-p\d+$/, '')]
  const isIts = (piece: string): boolean => names.includes(piece) || names.includes(piece.replace(/^\d{4}-\d\d-\d\d-(?:\d{4}-)?/, ''))
  const [works, plans] = (await Promise.all([WORK_FOLDER, PLANS_FOLDER].map(one => $.fs.list(`${at}/${one}`).catch(() => [])))) as [FileEntry[], FileEntry[]]
  if (plans.some(one => one.name.endsWith('.md') && isIts(one.name.slice(0, -'.md'.length)))) return true
  const there = await Promise.all(works.filter(one => one.kind === 'dir' && isIts(one.name)).map(one => $.fs.exists(`${at}/${WORK_FOLDER}/${one.name}/plan.md`).catch(() => false)))
  return there.includes(true)
}

/** The checkout that a plan made by a session at `here` stays in: that one; for a worktree made for one plan, which Remove takes, the one where that plan was made. */
export async function planHome($: any, here: string, mainRoot: string): Promise<string> {
  if (!(await isPieceTree($, here, mainRoot))) return here
  const piece = here.slice(here.lastIndexOf('/') + 1)
  const having: string[] = []
  for (const at of [mainRoot, ...(await ownersTrees($, mainRoot))]) {
    const plan = await pieceAt($, at, piece)
    if (plan === null) continue
    if (plan.worktree !== null && folderKey(worktreeFolder({ worktree: plan.worktree }, mainRoot)) === folderKey(here)) return at
    having.push(at)
  }
  return having[0] ?? mainRoot
}

/** Stands among the parts that are taken for a design with no roadmap, whose plan stands beside it there. */
export const WHOLE = ''
let takenSeen: { of: string; at: number; parts: Promise<Map<string, string[]>> } | null = null
/** The parts of each design that plans in the other checkouts take, by the design's path; read again past `maxAgeMs`, once for all who ask meanwhile. */
export async function takenElsewhere($: any, here: string, maxAgeMs: number): Promise<Map<string, string[]>> {
  const now = await $.clock.now()
  if (takenSeen !== null && takenSeen.of === here && now - takenSeen.at < maxAgeMs) return takenSeen.parts
  const parts = takenIn($, here)
  const seen = (takenSeen = { of: here, at: now, parts })
  parts.catch(() => void (takenSeen === seen && (takenSeen = null)))
  return parts
}

/** The same, read now from the main checkout and the owner's worktrees. A plan that was given up takes none, nor does a copy of one that the main checkout has as given up: where Git tracks plans, a worktree holds each as of its own first day. */
async function takenIn($: any, here: string): Promise<Map<string, string[]>> {
  const mainRoot = await mainOf($, here)
  const parts = new Map<string, string[]>()
  const givenUp = new Set<string>()
  const isHere = (folder: string): boolean => folderKey(folder) === folderKey(here)
  const readIn = async (folder: string): Promise<void> => {
    const pieces = ((await $.fs.list(`${folder}/${WORK_FOLDER}`).catch(() => [])) as { name: string; kind: string }[]).filter(one => one.kind === 'dir' && !givenUp.has(one.name))
    await Promise.all(pieces.map(async ({ name }) => {
      const file = `${folder}/${WORK_FOLDER}/${name}/plan.md`
      const text = await $.fs.stat(file).then((one: any) => textOf($, file, Number(one.mtimeMs))).catch(() => null)
      const plan = text === null ? null : parsePlan(text)
      const isGivenUp = plan !== null && plan.closed !== null && plan.landed === null
      if (isGivenUp && folder === mainRoot) givenUp.add(name)
      if (plan === null || isGivenUp || isHere(folder)) return
      const own = partOf(text)
      const design = own?.design ?? `${WORK_FOLDER}/${name}/design.md`
      parts.set(design, [...(parts.get(design) ?? []), ...(own?.ids ?? [WHOLE])])
    }))
  }
  await readIn(mainRoot)
  await Promise.all((await ownersTrees($, mainRoot)).filter(one => !isHere(one)).map(readIn))
  return parts
}

/** The main checkout of the one at `here`: only a linked worktree asks the engine for it. */
export async function mainOf($: any, here: string): Promise<string> {
  return ((await commonOf($, here)) === `${here}/.git` ? here : mainAt($, here))
}

/** A prompt that plans, `words` its text, sent from where that is done: the main checkout, or where a kept branch is out, else the main checkout again, which its session switches. Why not, null once it went. */
async function sendPlan($: any, { branch, folder }: Pick<Group, 'branch' | 'folder'>, words: (isAway: boolean) => string): Promise<string | null> {
  const here = await currentRoot($)
  const mainRoot = await mainOf($, here)
  const at = folder ?? mainRoot
  const [isHere, isInMain] = [here, mainRoot].map(one => folderKey(one) === folderKey(at))
  const why = (await leaveRefusal($, here)) ?? (await runRefusal($, at))
  if (why !== null) return why
  const building = branch === null ? null : await buildAt($, at)
  if (building !== null) return `${isHere ? 'this checkout' : isInMain ? 'the main checkout' : 'its worktree'} has a build in hand: "${building}".`
  if (!isHere) {
    const stays = await goHome($, at, mainRoot)
    if (stays !== null) return stays
    void readRepo($, true).catch(() => undefined)
  }
  const isAway = branch !== null && (await readBranch($, at)) !== branch
  // A landing that waited may have gone in meanwhile.
  const uncleared = landsHere() ?? (await clearPastLine($))
  if (uncleared !== null) return uncleared
  await sendOrKeep($, words(isAway), () => false)
  return null
}
