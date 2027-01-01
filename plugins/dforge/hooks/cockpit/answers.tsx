// A plan's file: its owner's answers, the uses of what they approved, how its landing went.

import type { Item } from './deferred.mjs'
import { planIn } from './handoff.mjs'
import { LANDINGS_FOLDER, answersLost, answersTaken, approvalsLeft, approvalsOf, isLandingOn, isLandingStep, isSpent, landingFrom, landingName, otherLandings, seenNow, sendWhy, usesLostWords, verdictOf, withUse } from './landing.mjs'
import type { Landing } from './landing.mjs'
import { folderKey, pieceName, parsePlan, placeOf, worktreeFolder } from './model.mjs'
import type { Plan } from './model.mjs'
import { creditIn, creditWords, messageOf } from './attribution.mjs'
import { fileUnread, notDone, usesUnread } from './press.mjs'
import { STALE_MS, NOT_DEFERRED } from './run.mjs'
import { Refused, WRITE_TRIES, homeOf, lookKept, putKept, slash, writeOver } from './storage'
import type { OtherLanding } from './view.mjs'
import { getSnapshot, getLandings, putLandings } from './state'
import { handoffNow } from './budget'
import { keepLanding, landingTurn, stoppedThere } from './landself'
import { copies, listed, mem } from './memory'
import { currentRoot, listFolder, plansIn, realOf } from './plans'
import type { Found } from './plans'
import { acted, isSwitchOn, same, spotOf } from './project'
import { held, isLive, readRun } from './run'
import { refusedBy, say } from './start'
import { copyThere, readWorktree, wokeAt } from './subs'
import { isShown, later } from './waits'

/** The main checkout of the one at `at`, asked of the engine once. */
export async function mainAt($: any, at: string): Promise<string> {
  const known = copies.get(at)
  if (known !== undefined) return slash(known.mainRoot)
  const found = await $.vcs.detect({ path: at }).catch(() => null)
  if (typeof found?.root === 'string') copies.set(at, { root: found.root, mainRoot: found.mainRoot ?? found.root })
  return slash(typeof found?.mainRoot === 'string' ? found.mainRoot : at)
}

export async function landingsFolder($: any): Promise<string> {
  return `${await homeOf($)}/${LANDINGS_FOLDER}`
}
/** The file of the plan `piece` of the main checkout at `mainRoot`. */
export async function landingFile($: any, mainRoot: string, piece: string): Promise<string> {
  return `${await landingsFolder($)}/${landingName(await realOf($, mainRoot), piece)}`
}
/** A plan's file as it stands; null for none, or one that cannot be read. */
export function readLanding($: any, file: string): Promise<Landing | null> {
  return $.fs.read(file).then(landingFrom).catch(() => null)
}
export async function landingAt($: any, mainRoot: string, path: string): Promise<Landing | null> {
  return readLanding($, await landingFile($, mainRoot, pieceName(path)))
}
/** The file with the answers to the plan at `path`, asked from the checkout at `at`. Where Git does not say whose worktree that is it rejects: under another name nobody would find what was used. */
async function answersFile($: any, at: string, path: string): Promise<string> {
  return landingFile($, (await spotOf($, at)).main, pieceName(path))
}

/**
 * Changes a plan's file with compare-and-set, for every session writes it:
 * `change` gets what stands there, and whether that is a file which cannot be
 * read, `isBroken`; it answers the new one, undefined to leave it. The file as
 * it then stands.
 */
export async function changeLanding($: any, file: string, change: (record: Landing | null, isBroken: boolean) => Landing | undefined): Promise<Landing | null> {
  for (let round = 0; round < WRITE_TRIES; round += 1) {
    const kept = await lookKept($, file)
    if (kept.version === null) throw new Refused(fileUnread(file))
    const before = kept.value === null ? null : landingFrom(kept.value)
    const next = change(before, kept.is !== 'none' && before === null)
    if (next === undefined || same(next, before)) return before
    // What cannot be read stays beside it: it may still show a person what was used.
    const isSet = kept.is === 'unreadable' ? (await writeOver($, file, next, kept.version)).isSet : await putKept($, file, next, kept.version)
    landingsSeen.delete(file)
    if (isSet) return next
  }
  throw new Error("a landing's file is busy")
}

/** Whether what happens now is a run's: its turn, or anything while this session holds a live one. A record that cannot be read counts as one. */
export async function isRuns($: any): Promise<boolean> {
  if (mem.isRunsTurn) return true
  if (held === null) return false
  const run = await readRun($, held.root).catch(() => undefined)
  return run === undefined || isLive(run)
}

/**
 * Takes the owner's answers from a plan just written in a session of their own,
 * from its approval on, and never in a run's. `was`: the plan before that write,
 * for only what the write changed is theirs. `isFirst`: only when none were
 * taken yet, as at a start of a plan that no such session has written; from
 * there on it has its file, so that a line the run adds is no first answer. A
 * file from before the asks were kept takes those then. Answers what the owner
 * is told where nobody knows any more which steps have run, null for nothing.
 */
export async function takeAnswers($: any, at: string, path: string, { isFirst = false, was = null }: { isFirst?: boolean; was?: string | null } = {}): Promise<string | null> {
  if (await isRuns($)) return null
  const text = await $.fs.read(`${at}/${path}`).catch(() => null)
  if (text === null) return null
  const plan = parsePlan(text)
  const facts = { root: (await spotOf($, at)).main, piece: pieceName(path), path, title: plan.title }
  let lost: string | null = null
  await changeLanding($, await answersFile($, at, path), (before, isBroken) => {
    lost = null
    if (before !== null) return isFirst && typeof before.asks === 'string' ? undefined : answersTaken(before, text, facts, isFirst ? text : was)
    // A plan that is over gets none, and one that answers nothing needs none before a run.
    if (plan.approved === null || plan.closed !== null || plan.landed !== null) return undefined
    const isLost = isBroken || plan.marked
    const taken = isLost ? answersLost(text, facts, was) : answersTaken(null, text, facts)
    lost = isLost ? usesLostWords(taken, isBroken) : null
    return !isFirst && taken.landsBy === null && taken.approvals.length === 0 ? undefined : taken
  })
  return lost
}

/** The same after a write that was heard: the owner is there, and is told at once. */
export async function hearAnswers($: any, at: string, path: string, was: string | null = null): Promise<void> {
  const lost = await takeAnswers($, at, path, { was }).catch(() => null)
  if (lost !== null) say($, lost)
}

/** The approved steps of a run's plan that are not used up, for its next session's first prompt; none for a plan that names none, whose sessions hear that too (B3.99). */
export async function approvedAt($: any, at: string, path: string): Promise<ReturnType<typeof approvalsLeft>> {
  const text = await $.fs.read(`${at}/${path}`)
  if (approvalsOf(text).length === 0) return []
  return approvalsLeft(await readLanding($, await answersFile($, at, path)), text)
}

/** The calls whose uses are counted under what else the cockpit does with them, and the owner's own dialog. */
export const COUNTED_ABOVE = ['Bash', 'PowerShell', 'AskUserQuestion']
const NOT_COUNTED = "dforge: this use of an approved step could not be counted, so it was not started. Defer the step as dforge:handoff's deferred.md says, and go on."

const BEATEN = 'dforge: another session is landing a plan in this checkout: land nothing now. Put back what you moved aside, say so in one line and end the turn: the cockpit sends this landing again once that one is over.'
const HALTED = 'dforge: the owner stopped this landing: land nothing. Put back what you moved aside, abort a merge in progress, say so in one line and end the turn.'

/** That stop holds no longer, after a fresh load of the plugin neither. */
export function liftHalt($: any): void {
  mem.cutShort = null
  if (!mem.isHalted) return
  mem.isHalted = false
  later($, () => keepLanding($))
}

/** A call at its last step before it starts: a use of an approved step is counted; in a run what no line approves as it stands is refused, and each step that lands in a landing that was stopped, or that another session's is ahead of. */
export async function counted($: any, e: any, next: (e: any) => Promise<any>): Promise<any> {
  const own = landingTurn()
  const isStopped = mem.isTurnLive && isLandingStep(e.command) && (mem.isHalted || (own !== null && (await stoppedThere($, own).catch(() => false))))
  // Its turn heard of the other landing with its second request, and the first may have gone further already.
  const why = isStopped ? HALTED : own?.isBeaten && isLandingStep(e.command) ? BEATEN : await countUse($, e).catch(() => null)
  const credit = why === null ? await creditOf($, e).catch(() => null) : null
  if (credit !== null) {
    acted($, 'noAttribution')
    return { deny: creditWords(credit) }
  }
  if (why === null) return next(e)
  acted($, 'noPush')
  return refusedInRun($, why)
}

/** The line of a commit or a pull request that this call would write and that names an AI or links a session; null for none, and with that switch off. */
async function creditOf($: any, e: any): Promise<string | null> {
  const message = messageOf(e)
  if (message === null || !(await isSwitchOn($, 'noAttribution'))) return null
  const said = creditIn(message.text)
  if (said !== null || message.files.length === 0) return said
  // Git Bash names a drive /d/.
  const plain = (path: string) => slash(path).replace(/^\/([a-zA-Z])\//, '$1:/')
  const isWhole = (path: string) => /^(?:[a-zA-Z]:)?\//.test(path)
  const cwd = slash(await $.session.cwd())
  const folder = message.at === null ? cwd : isWhole(plain(message.at)) ? plain(message.at) : `${cwd}/${plain(message.at)}`
  for (const file of message.files) {
    const read = await $.fs.read(isWhole(plain(file)) ? plain(file) : `${folder}/${plain(file)}`).catch(() => '')
    const found = creditIn(read)
    if (found !== null) return found
  }
  return null
}

/** The refusal of a call in a run: where it says to defer and the owner turned that off, what the session does in its place. */
export async function refusedInRun($: any, why: string): Promise<{ deny: string }> {
  return { deny: !/\bdefer/i.test(why) || (await isSwitchOn($, 'defer')) ? why : `${why} ${NOT_DEFERRED}` }
}

/** Counts the use a call makes of the plan's Approvals; why it may not start, null when it may. With the owner here it is counted for the run that may follow, and nothing is refused. */
async function countUse($: any, e: { tool: string; [field: string]: unknown }): Promise<string | null> {
  const isInRun = await isRuns($)
  // The landing after a run goes by that run's answers.
  const lands = landingTurn()
  const own = isInRun ? (lands === null ? held : { root: lands.at, plan: lands.path }) : null
  const { plan, piece } = await handoffNow($)
  // A session that planned and builds nothing yet has its plan by the work folder alone.
  const path = own?.plan ?? plan ?? (isInRun || piece === undefined ? undefined : planIn(piece))
  if (path === undefined) return null
  const at = own?.root ?? (await currentRoot($))
  const text = await $.fs.read(`${at}/${path}`).catch(() => '')
  if (!isInRun && approvalsOf(text).length === 0) return null
  let verdict = null as ReturnType<typeof verdictOf>
  const isCounted = await (async () => {
    await changeLanding($, await answersFile($, at, path), (record, isBroken) => {
      // A file that is cut off counts nothing.
      if (isBroken) throw new Refused(usesUnread())
      verdict = verdictOf(record, text, e)
      return verdict !== null && 'use' in verdict ? withUse(record!, verdict.use) : undefined
    })
  })().then(() => true, () => false)
  if (!isInRun) return null
  // With no count to be read, what a line of the plan speaks of does not start.
  if (!isCounted && verdict === null && verdictOf(null, text, e) !== null) return NOT_COUNTED
  // Of what no line speaks of, a run sends nothing out: only a landing does, its own or a Close that the owner ordered in it.
  if (verdict === null) return lands === null && mem.closing === null ? sendWhy(e.command) : null
  return 'refuse' in verdict ? verdict.refuse : isCounted ? null : NOT_COUNTED
}

/** A plan with its report and its items, where it is built. */
export type Live = Pick<Found, 'plan' | 'report'> & { items: readonly Item[] }

/** A worktree's plan as its landing is told: what stands there, with where the main copy says it is, and a landing or a pull request that either names. */
export function withMain(main: Plan, { plan, report, items }: Live): Live {
  return { plan: { ...plan, worktree: main.worktree, branch: main.branch ?? plan.branch, landed: main.landed, pullRequest: main.pullRequest ?? plan.pullRequest }, report, items }
}

/** A plan of this main checkout as it lies on the disk, a worktree's with its live copy; null when it is not there. */
async function liveOf($: any, here: string, path: string, { at = null, worktree = null }: { at?: string | null; worktree?: string | null } = {}): Promise<Live | null> {
  const { folder } = placeOf(path)
  const listing = listed.get(folder) ?? (await listFolder($, here, folder).catch(() => null))
  const main = listing === null ? undefined : (await plansIn($, here, [listing])).found.find(one => one.path === path)
  if (main === undefined) {
    // Written in a worktree of the owner's: what is built there, or in one made from it, with what the copy where it lands says.
    const folder = at ?? (worktree === null ? null : worktreeFolder({ worktree }, here))
    const live = folder === null ? null : await foundAt($, folder, path)
    if (live === null) return null
    const copy = await copyThere($, { at: folder!, path, mainRoot: here }, live.plan)
    return copy === null ? live : copy.landed !== null ? { ...live, plan: copy } : withMain(copy, live)
  }
  const own = { plan: main.plan, report: main.report, items: main.items ?? [] }
  if (main.plan.landed !== null) return own
  if (main.plan.worktree === null) {
    // The copy here may be one that Git brought before the plan's branch was made elsewhere: what is built there counts.
    const folder = main.plan.branch !== null || main.plan.from !== null ? null : (at ?? (worktree === null ? null : worktreeFolder({ worktree }, here)))
    const live = folder === null || folderKey(folder) === folderKey(here) ? null : await foundAt($, folder, path)
    if (live === null || live.plan.from === null) return own
    const copy = await copyThere($, { at: folder!, path, mainRoot: here }, live.plan)
    return copy === null ? live : copy.landed !== null ? { ...live, plan: copy } : withMain(copy, live)
  }
  return withMain(main.plan, (await foundAt($, worktreeFolder({ worktree: main.plan.worktree }, here), path)) ?? { ...own, report: null })
}

/** The plan at `path` with its report as the checkout at `at` has them; null for none. */
export async function foundAt($: any, at: string, path: string): Promise<Live | null> {
  const there = await listFolder($, at, placeOf(path).folder).catch(() => null)
  const live = there === null ? undefined : (await plansIn($, at, [there])).found.find(one => one.path === path)
  return live === undefined ? null : { plan: live.plan, report: live.report, items: live.items ?? [] }
}

/** The files as last read, by their path, each while its time holds. */
const landingsSeen = new Map<string, { mtimeMs: number; record: Landing }>()

/** The plan that was on show at that reading: the row of one that has just landed takes its place at once. */
let landingsReadBeside: string | null = null
/** How the landings of this checkout stood at that reading, the one on show too. */
let landingsStood = ''
/** The checkout, its landings and the time of its worktrees' folder as last looked at: what another session landed, made or removed there has changed one of them. */
let movesSeen: { root: string; sign: string } | null = null

/**
 * The landings of the other plans of a main checkout, read each `everyMs` at
 * most: each file follows its plan while that is on the disk, and tells what
 * was last seen of one that is not. One that has done its work goes.
 */
export async function readLandings($: any, everyMs = 0): Promise<void> {
  const now = await $.clock.now()
  const beside = (await getSnapshot($))?.shown?.path ?? null
  if (now - mem.landingsReadAt < everyMs && beside === landingsReadBeside) return
  mem.landingsReadAt = now
  landingsReadBeside = beside
  const here = await currentRoot($)
  const folder = await landingsFolder($)
  // Where no plan has a file yet an idle pane lists nothing more than before.
  const isThere = await $.fs.exists(folder).catch(() => false)
  const files = ((isThere ? await $.fs.list(folder).catch(() => []) : []) as { name: string; kind: string; mtimeMs: number }[]).filter(one => one.kind === 'file' && one.name.endsWith('.json'))
  const isMain = files.length > 0 && folderKey(await mainAt($, here)) === folderKey(here)
  const records: Landing[] = []
  for (const { name, mtimeMs } of isMain ? files : []) {
    const file = `${folder}/${name}`
    const kept = landingsSeen.get(file)
    const record = kept?.mtimeMs === mtimeMs ? kept.record : await readLanding($, file)
    // One that cannot be read now is asked for again at the next look.
    if (record === null) continue
    landingsSeen.set(file, { mtimeMs, record })
    if (folderKey(record.root) !== folderKey(here)) continue
    if (isSpent(record, now)) {
      await $.fs.remove(file).catch(() => undefined)
      continue
    }
    const live = await liveOf($, here, record.path, record).catch(() => null)
    // What would be written here stands for every session: a guess right after a sleep is none.
    const seen = (one: Landing) => (live === null ? one : seenNow(one, live.plan, live.report, live.items, now, wokeAt !== null && now - wokeAt < STALE_MS))
    records.push(seen(record) === record ? record : ((await changeLanding($, file, one => (one === null ? undefined : seen(one))).catch(() => null)) ?? record))
  }
  if (mem.root === here) landingsStood = JSON.stringify(records.map(one => [one.piece, one.landing?.state ?? null]).sort())
  const path = (await getSnapshot($))?.shown?.path
  // The cockpit's own landing after a run is this session's to stop.
  const own = mem.ownLanding !== null && folderKey(mem.ownLanding.mainRoot) === folderKey(here) ? pieceName(mem.ownLanding.path) : null
  const rows: OtherLanding[] = otherLandings(records, { root: here, shown: path === undefined ? null : pieceName(path), now }).map(one => (own === one.piece && isLandingOn(one.landing) ? { ...one, canStop: true } : one))
  if (mem.root !== here) return
  const before = await getLandings($)
  // The refusal of a press stands while its row says the same.
  const value = rows.map(one => {
    const last = before.find(old => old.piece === one.piece && same(old.landing, one.landing))
    return last?.refusal ? { ...one, refusal: last.refusal } : one
  })
  if (!same(before, value)) await putLandings($, () => value)
}

/** Looks for what another session has landed, made or removed here since the last look, by one question to the disk: the repository is read for it at once, once a change. */
export async function seeMoves($: any): Promise<void> {
  const here = mem.root
  const changedAt = (await $.fs.stat(`${here}/.claude/worktrees`).catch(() => null))?.mtimeMs ?? null
  if (mem.root !== here) return
  const sign = JSON.stringify([landingsStood, changedAt])
  if (movesSeen !== null && movesSeen.root === here && movesSeen.sign !== sign) mem.isRepoDue = true
  movesSeen = { root: here, sign }
}

/** The landings as they stand now, where the pane or the card draws them: what the chat says of one, its row says in the same moment, not at the next look. */
export async function drawLandings($: any): Promise<void> {
  if (!(await isShown($).catch(() => false))) return
  await readWorktree($, true).catch(() => undefined)
  await readLandings($).catch(() => undefined)
}

/** Dismiss on another plan's landing: its row goes until there is something new to tell. */
export async function dismissLanding($: any, piece: string): Promise<void> {
  try {
    const file = await landingFile($, await mainAt($, await currentRoot($)), piece)
    await changeLanding($, file, record => (record?.landing ? { ...record, landing: { ...record.landing, isDismissed: true } } : undefined))
    await readLandings($)
  } catch (error) {
    say($, notDone('Not dismissed', refusedBy(error)))
  }
}
