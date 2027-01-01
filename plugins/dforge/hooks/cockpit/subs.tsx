// What the main session says of the runs in the background.

import type { CockpitNote, CockpitOwnLanding, CockpitSubs, CockpitWorktree } from '../../types'
import { sessionsIn, startedFor } from './agents.mjs'
import { isOwn, pieceOf as madeForOf } from './branches.mjs'
import type { Made } from './branches.mjs'
import { itemsPath, parseItems } from './deferred.mjs'
import type { Item } from './deferred.mjs'
import { baseOf, isOpened, requestInto, landingNow, landingOffer, toldIn } from './landing.mjs'
import { startsFile } from './kept.mjs'
import { withoutControls } from './meter.mjs'
import { PLANS_FOLDER, WORK_FOLDER, folderKey, landingState, pieceName, reportSummary, notesIn, parseHandoff, parsePlan, parseReport, placeOf, worktreeFolder } from './model.mjs'
import type { Plan, Report } from './model.mjs'
import { brokenTree, inParts, noTree, notBegunThere, notDone, reasonOf, refusalText } from './press.mjs'
import type { Refusal, Why } from './press.mjs'
import { claudeLines, endingWith, planAt as planPathAt } from './run.mjs'
import { lookKept, slash } from './storage'
import { didBegin, entriesFrom, jobId, newsOf, subRows, subState } from './subs.mjs'
import type { Listed as IsThere, SubEntry, SubState } from './subs.mjs'
import type { WorktreeView } from './view.mjs'
import { getSnapshot, getOptions, getSubs, putSubs, getWorktree, putWorktree } from './state'
import { landingAt, withMain } from './answers'
import type { Live } from './answers'
import { isPieceTree } from './deferred'
import { hasMovedBy } from './land'
import { LIST_MS, MINUTE_MS, REPO_MS, mem } from './memory'
import { currentRoot, isReadable, listFolder, madeAt, textOf } from './plans'
import { acted, same, spotOf } from './project'
import type { Spot } from './project'
import { gitAt, ownersTrees, pieceAt, worktreesFrom } from './remove'
import type { FileEntry, Listed } from './remove'
import { readTrack } from './repo'
import { dirOf, noteWay, ownSessions, resumedNote } from './resume'
import { notify, readRun } from './run'
import { MADE_CONTEXT, landsIn, say, sayFreed, titleOf } from './start'
import { worksAt } from './work'
import { agentsAtHand, agentsInTime, agentsListed, backgroundSaid, changeEntry, firstLine, isBackground, keepPick, mainRootOf, profileOf, startBackground, worktreeOf } from './worktree'
import type { Started } from './worktree'

/** How often each open session looks at the entries, and from which gap on the look came late: the machine slept. */
const SUBS_MS = 5000
const LATE_LOOK_MS = 30_000
/** So long news stands before a session that did not start the run says it: who did may be gone. */
const HEARD_MS = 2 * MINUTE_MS
let subsSeenAt: number | null = null
export let wokeAt: number | null = null
let isSeeingSubs = false
export const startKey = (entry: Pick<SubEntry, 'worktree' | 'at'>): string => `${folderKey(entry.worktree)} ${entry.at}`
/** The starts that this process made, for a clear gives the session another id; and those that it answered as begun, whatever the disk took of that. */
export const startedHere = new Set<string>()
export const answeredHere = new Set<string>()
/** The worktrees whose start was answered in the turn that runs: the line that follows an answer never stands above it. */
export const heldBack = new Set<string>()
/** What was last seen of each start, and since when. */
const subsSeen = new Map<string, { what: string; since: number }>()
/** Lines that came while a step of the cockpit's was in hand, and those to be said again once this session's own auto run has cleared them away. */
export const subsAfter: string[] = []
export const subsAgain: string[] = []

export function saySub($: any, words: string): void {
  say($, words)
  if (mem.isRunOn) subsAgain.push(words)
}

/** Every 5 s, with the pane closed too: what became of each background run that was started here. With none on record this is one question to the disk. */
export async function seeSubs($: any): Promise<void> {
  if (!mem.isInteractive || isSeeingSubs) return
  const now = await $.clock.now()
  if (subsSeenAt !== null && now - subsSeenAt < SUBS_MS) return
  if (subsSeenAt !== null && now - subsSeenAt > LATE_LOOK_MS) wokeAt = now
  subsSeenAt = now
  isSeeingSubs = true
  try {
    // Nobody reads what one of those says.
    if (await isBackground($)) return
    const here = await spotOf($, await currentRoot($))
    const kept = await lookKept($, startsFile(here.main))
    if (kept.is !== 'there') return
    for (const [name, entry] of Object.entries(entriesFrom(kept.value))) {
      // A start at work says itself how it went.
      const at = folderKey(entry.worktree)
      if (!starting.has(at) && !heldBack.has(at)) await seeSub($, { main: here.main, name }, entry, here.name === 'main', now).catch(() => undefined)
    }
  } finally {
    isSeeingSubs = false
  }
}

/** What tells one state from the next, for how long it has been seen. */
const whatOf = (state: SubState): string => `${state.kind} ${state.kind === 'waits' ? state.since : state.kind === 'stopped' ? state.key : 'view' in state ? state.view.state : ''}`

/** How the run of one start stands, from the files of its run and its landing, and of its plan where that may be over. */
async function stateOf($: any, main: string, entry: SubEntry, now: number): Promise<SubState> {
  const [record, file] = [await readRun($, entry.worktree), await landingAt($, main, entry.plan)]
  const view = toldIn(file, now)
  const given = { entry, record, landing: view === null || !file?.landing ? null : { view, at: file.landing.at, isGuess: view.state !== file.landing.state }, wokeAt, now }
  const state = subState(given)
  const isToldOf = entry.told === 'finished' || entry.told.startsWith('landing:')
  if (!['done', 'late', 'refused', 'stopped'].includes(state.kind) || (state.kind === 'done' && isToldOf)) return state
  const plan = await planText($, `${entry.worktree}/${entry.plan}`)
  // Closed before anybody was told why it did not start: that is told first.
  if ((plan?.closed ?? null) !== null) return state.kind === 'refused' && entry.told === 'none' ? state : subState({ ...given, isClosed: true })
  // A run that never began has no end: the report is of a build by hand.
  if (['refused', 'stopped'].includes(state.kind) || plan === null || (state.kind === 'late' && !didBegin(entry))) return state
  // The record of a run that is through goes with its report, which ends it. Where no landing follows none tells of that.
  const report = `${entry.worktree}/${placeOf(entry.plan).report}`
  if (!isReadable(await $.fs.read(report).then(parseReport).catch(() => null))) return state
  return plan.landed === null && (plan.landsBy === null || plan.landsBy === 'keep') ? subState({ ...given, report }) : { kind: 'done' }
}

/** The plans that the session of a start goes on with by itself after this one: the one kept to follow, and the one begun by now. */
async function nextOf($: any, entry: SubEntry): Promise<(string | null)[]> {
  const run = await readRun($, entry.worktree).catch(() => null)
  return run === null ? [] : [run.then ?? null, run.plan].filter(one => one !== entry.plan)
}

export const withFreed = (text: string, freed: string): string => (freed === '' ? text : `${text} ${freed}`)

/** One start: what is news of it is claimed in its entry, and who claims it says it, so that it is told once. */
async function seeSub($: any, spot: Spot, entry: SubEntry, isMain: boolean, now: number): Promise<void> {
  const key = startKey(entry)
  const isThere = await $.fs.exists(entry.worktree).catch(() => true)
  const known = entry.told === 'none' && answeredHere.has(key) ? { ...entry, told: 'begun' } : entry
  const state = await stateOf($, spot.main, known, now)
  const what = whatOf(state)
  const last = subsSeen.get(key)
  const since = last?.what === what ? last.since : now
  subsSeen.set(key, { what, since })
  const news = newsOf(known, state, now - since)
  // A landing removes the worktree before it has landed: that is told first.
  if (!isThere && state.kind !== 'landing' && state.kind !== 'unsure' && !(news !== null && 'view' in state)) {
    await changeEntry($, spot, kept => (kept?.at === entry.at ? null : undefined))
    return
  }
  if (news === null) return
  const isOurs = startedHere.has(key) || entry.by === (await $.session.id())
  if (news.text !== '' && !isOurs && !(isMain && now - since >= HEARD_MS)) return
  const claimed = await changeEntry($, spot, kept => (kept?.at === entry.at && kept.told === entry.told ? { ...kept, told: news.told } : undefined))
  if (claimed !== 'changed' || news.text === '') return
  // One look at who is there tells a session with no run from one that has ended; those of another profile are in no list of this one.
  const said = state.kind === 'late' ? newsOf(known, { ...state, listed: await listedNow($, entry) }, 0)!.text : news.text
  const freed = state.kind === 'landed' && state.view.state === 'landed' ? await sayFreed($, entry.worktree, spot.main, entry.plan, await nextOf($, entry)) : ''
  const text = withFreed(said, freed)
  if (mem.acting === null) saySub($, text)
  else subsAfter.push(text)
  if (news.isQuiet) return
  acted($, 'waits')
  // Beside the word of this session's own run, not in its place.
  await notify($, text, entry.worktree, entry.plan, `sub ${spot.name}`)
}

const NO_SUBS: CockpitSubs = { rows: [], isUnlisted: false, profile: null }
let subsReadAt = 0
let subsReads = 0
/**
 * The background sessions of this project, for their section: read each
 * REPO_MS from the runs' files, with the list of sessions each LIST_MS. That
 * list is a process: it is asked for only while the section is in sight and not
 * hidden, and only where a run was started in the background or a worktree of
 * dforge's stands.
 */
export async function readSubs($: any, isForced = false): Promise<void> {
  const now = await $.clock.now()
  if (!isForced && now - subsReadAt < REPO_MS) return
  if ((await getOptions($)).hidden.includes('subs')) return
  subsReadAt = now
  const no = (subsReads += 1)
  const value = await subsNow($, now).catch(() => null)
  if (value !== null && no === subsReads && !same(await getSubs($), value)) await putSubs($, () => value)
}

async function subsNow($: any, now: number): Promise<CockpitSubs> {
  const here = await currentRoot($)
  const { main } = await spotOf($, here)
  const kept = await lookKept($, startsFile(main))
  const entries = kept.is === 'there' ? entriesFrom(kept.value) : {}
  const own = await ownTrees($, main, now)
  if (Object.keys(entries).length === 0 && own.length === 0) return NO_SUBS
  const [list, profile, session] = [await agentsAtHand($, () => readSubs($, true)), await profileOf($), await $.session.id()]
  const folders = [main, ...new Set([...own, ...Object.values(entries).map(one => one.worktree), ...(await othersTrees($, main))])]
  const isOwnRun = await isBackground($)
  const states: Record<string, SubState> = {}
  for (const [name, entry] of Object.entries(entries)) {
    // The run of this very session is in Plans.
    if (isOwnRun && folderKey(entry.worktree) === folderKey(here)) delete entries[name]
    else states[name] = await stateOf($, main, entry, now)
    // Its landing was told, and its session has gone.
    const isThere = list === null || list.some((one: any) => one?.id === entry.id) || sessionsIn(list, entry.worktree).length > 0 || startedFor(list, entry.worktree, main).length > 0
    if (/^landing:(?!waiting$)/.test(entry.told) && entry.profile === profile && !isThere) await changeEntry($, { main, name }, one => (one?.at === entry.at ? null : undefined))
  }
  // A run of an older dforge has no entry: its own record stands for one.
  for (const worktree of folders.slice(1)) {
    if (Object.values(entries).some(one => folderKey(one.worktree) === folderKey(worktree)) || (isOwnRun && folderKey(worktree) === folderKey(here)) || !sessionsIn(list ?? [], worktree).some(one => one.kind === 'background')) continue
    const record = await readRun($, worktree).catch(() => null)
    if (record === null) continue
    const title = titleOf((await planText($, `${worktree}/${record.plan}`))?.title ?? record.plan)
    const entry: SubEntry = { plan: record.plan, title, worktree, id: null, profile, by: null, at: 0, told: 'begun' }
    entries[worktree] = entry
    states[worktree] = await stateOf($, main, entry, now)
  }
  const ids = [session, ...ownSessions, jobId(await $.env.get('CLAUDE_JOB_DIR').catch(() => ''))].filter(one => one !== null)
  return { rows: subRows({ entries, states, list, folders, own: ids, profile }), isUnlisted: list === null, profile }
}

/** The worktrees of dforge's in a main checkout, as last listed: a folder that comes or goes changes the time of the one it lies in. */
let treesHere: { of: string; changedAt: number; at: number; list: string[] } | null = null
async function ownTrees($: any, main: string, now: number): Promise<string[]> {
  const trees = `${main}/.claude/worktrees`
  const stat = await $.fs.stat(trees).catch(() => null)
  if (stat === null) return []
  if (treesHere?.of === trees && treesHere.changedAt === stat.mtimeMs && now - treesHere.at < LIST_MS) return treesHere.list
  const list = ((await $.fs.list(trees).catch(() => [])) as FileEntry[]).filter(one => one.kind === 'dir').map(one => `${trees}/${one.name}`)
  treesHere = { of: trees, changedAt: stat.mtimeMs, at: now, list }
  return list
}

/** The worktrees that the owner made elsewhere, by what Git keeps of each: no process is started for them. */
async function othersTrees($: any, main: string): Promise<string[]> {
  const kept = ((await $.fs.list(`${main}/.git/worktrees`).catch(() => [])) as FileEntry[]).map(one => `${main}/.git/worktrees/${one.name}/gitdir`)
  const found = await Promise.all(kept.map(path => $.fs.read(path).then((text: string) => slash(dirOf(text.trim())), () => null)))
  return found.filter((one): one is string => one !== null && one !== '')
}

/** Whether the entry's session is there; null where nobody can say. */
async function listedNow($: any, entry: SubEntry): Promise<IsThere> {
  if ((await profileOf($)) !== entry.profile) return null
  const list = await agentsListed($, 0)
  if (list === null) return null
  return sessionsIn(list, entry.worktree).some(one => one.kind === 'background' && (entry.id === null || one.id === entry.id)) ? 'there' : 'gone'
}

/** The background starts at work, by their worktree: whoever asks for another there meanwhile, by a press, a pick or a line, waits for that one. */
const starting = new Map<string, Promise<Started>>()
function startOnce($: any, plan: string, worktree: string): Promise<Started> {
  const at = folderKey(worktree)
  const first = starting.get(at)
  if (first !== undefined) return first
  const ended = startBackground($, plan, worktree).finally(() => starting.delete(at))
  starting.set(at, ended)
  return ended
}

/** What the owner reads of a start: the session, where its run shows, how to see and stop it, or that its run has not begun; or why nothing started, or is not known to have. */
const startedWords = (started: Started): string =>
  started.not !== null
    ? notDone(notStartedLead(started), started.not)
    : started.hasBegun
      ? `Background session ${started.id} started in ${started.worktree}, in ${started.mode} mode: its run is on and shows in the cockpit; claude attach ${started.id} shows it, claude stop ${started.id} stops it.${started.lands}`
      : started.refused
        ? notDone(`Background session ${started.id} is there, and its auto run did not start`, notBegunThere(started.refused, started.id!))
        : `Background session ${started.id} is there, and its run has not begun yet: ${started.isKept ? 'the cockpit says here when it has, or that it has not' : `look in with claude attach ${started.id}`}.${started.lands}`
/** Why nothing started, or is not known to have. */
const notStartedLead = ({ isUnknown }: Pick<Started, 'isUnknown'>): string => (isUnknown ? 'It is not known whether the background session started' : 'Background session not started')

/** At the Stop of a turn whose pick left a start: what holds it once, the words the model goes on with; null when the worktree is not made. */
export async function startAtStop($: any, start: { kind: 'background' | 'move'; plan: string }): Promise<string | null> {
  const place = await worktreeOf($, start.plan)
  if (place === null) return null
  if (start.kind === 'move') return moveIn($, place.worktree, start.plan)
  const at = folderKey(place.worktree)
  heldBack.add(at)
  const started = await startOnce($, start.plan, place.worktree).catch((error: unknown) => {
    heldBack.delete(at)
    throw error
  })
  const profile = await profileOf($)
  if (started.isStarted) {
    const named = profile === null ? '' : ` claude attach and claude stop need this session's profile, ${slash(profile)}, set as CLAUDE_CONFIG_DIR.`
    return `dforge: ${startedWords(started)}${named} Tell the owner so in a few lines${started.hasBegun ? '' : ', not that the plan is being built'}, and give no line to paste.`
  }
  if (started.isUnknown) return `dforge: ${startedWords(started)} Tell the owner so in a few lines, with /dforge:cockpit run ${start.plan} as the way to start it again, and give no other line.`
  if (started.id !== null) return `dforge: nothing was started: ${reasonOf(started.not!)}. Tell the owner so: claude attach ${started.id} shows it.`
  if (started.isOver) return `dforge: nothing was started: ${refusalText(started.not!)} Tell the owner so, and give no line to paste.`
  return backgroundSaid($, start.plan, `dforge: the background session did not start: ${reasonOf(started.not!)}. Give the owner the line that starts it: end your message with`)
}

/** The worktree that this session was moved into, and the plan that it was made for. */
let movedInto: { worktree: string; plan: string } | null = null
/**
 * Whether a run of the plan starts in the worktree just made for it, by a start
 * of the cockpit's: what stands uncommitted there came with its set-up, or is
 * the owner's.
 */
export async function isNewWorktree($: any, at: string, path: string, plan: Plan): Promise<boolean> {
  if (plan.worktree === null || plan.marked) return false
  return (movedInto?.plan === path && folderKey(movedInto.worktree) === folderKey(at)) || (await isBackground($))
}

async function treesAt($: any, at: string): Promise<string[]> {
  return (await $.fs.list(`${at}/.claude/worktrees`).catch(() => [])).filter((one: any) => one.kind === 'dir').map((one: any) => one.name)
}
/**
 * Runs a call of the main agent that may make a worktree
 * for a plan which the owner asked for in words of their own, with no pick in
 * a dialog: once the plan names it, this session moves in when the turn ends,
 * as after a pick, and the answer says so. The shell's own `cd` moves no
 * session: the build went on where no cockpit saw it, and each one offered to
 * start a second.
 */
export async function heardWorktree($: any, e: { tool: string }, named: string, run: () => Promise<any>): Promise<any> {
  const makes = (e.tool === 'Bash' || e.tool === 'PowerShell') && /\bworktree\s+add\b/.test(named)
  if (mem.pendingStart !== null || mem.isRunOn || (!makes && mem.madeTrees.length === 0)) return run()
  const at = await currentRoot($)
  const mainRoot = await mainRootOf($, at)
  const before = makes ? await treesAt($, mainRoot) : []
  const called = await run()
  if (called.deny !== undefined || mem.pendingStart !== null) return called
  if (makes) mem.madeTrees.push(...(await treesAt($, mainRoot)).filter(name => !before.includes(name)))
  if (mem.madeTrees.length === 0) return called
  // The folder has the plan's name, an older one's without its date: the plan's own line decides.
  const older = (await $.fs.list(`${at}/${PLANS_FOLDER}`).catch(() => [])).filter((one: any) => /^[^.]+\.md$/.test(one.name)).map((one: any) => `${PLANS_FOLDER}/${one.name}`)
  const plans = [...(await worksAt($, at)).map(name => `${WORK_FOLDER}/${name}/plan.md`), ...older]
  for (const plan of plans) {
    if (!mem.madeTrees.some(tree => pieceName(plan).endsWith(tree))) continue
    const place = await worktreeOf($, plan).catch(() => null)
    if (place === null || folderKey(place.worktree) === folderKey(at) || !mem.madeTrees.includes(place.worktree.split('/').pop()!)) continue
    mem.madeTrees = []
    mem.pendingStart = { kind: 'move', plan }
    return { ...called, context: [...(called.context ?? []), MADE_CONTEXT] }
  }
  return called
}

/** Takes the shell back to the session's root where a `cd`, for the install, left it in the worktree: the host lets no session enter the folder that its shell stands in, and runs no /cd before the turn is over. */
async function shellHome($: any, worktree: string): Promise<void> {
  for (const tool of ['Bash', 'PowerShell']) {
    const at = `${folderKey(slash(await $.session.cwd().catch(() => '')))}/`
    if (!at.startsWith(`${folderKey(worktree)}/`)) return
    const home = await currentRoot($)
    const command = tool === 'Bash' ? `cd '${home.replaceAll("'", "'\\''")}'` : `Set-Location -LiteralPath '${home.replaceAll("'", "''")}'`
    await $.tool.call({ tool, command, description: 'Go back to the main checkout' }).catch(() => undefined)
  }
}

/** New worktree: this session moves into it and asks Build there; when the move fails, the line to open Claude there. */
async function moveIn($: any, worktree: string, plan: string): Promise<string> {
  await shellHome($, worktree)
  const called = await $.tool.call({ tool: 'EnterWorktree', path: worktree }).catch((error: unknown) => ({ isError: true, text: String((error as Error)?.message ?? error) }))
  if (hasMovedBy(called)) {
    movedInto = { worktree, plan }
    return `dforge: this session now stands in ${worktree}: ask Build for ${worktree}/${plan}, as dforge:planning §5 says.`
  }
  const why = firstLine(called?.text ?? called?.result ?? called?.deny) || 'the move was refused'
  const lines = claudeLines(worktree, quote => quote(`Ask how ${worktree}/${plan} is built (dforge:planning §5).`), await profileOf($))
  return [`dforge: this session could not move into ${worktree} (${why}). End your message with ${endingWith(lines)}:`, ...lines].join('\n')
}

/**
 * An Auto run or New session picked for a plan that stands in a worktree and
 * not here: this session moves in before the turn is over, and the start then
 * finds the plan. A shell's `cd` moves no session, so one that worked there by
 * its shell alone stands here still. What the model says instead when the host
 * does not let it in; null for every other pick.
 */
export async function moveForPick($: any): Promise<string | null> {
  const picked = mem.wish
  if (picked === null || (picked.kind !== 'start' && picked.kind !== 'new') || picked.isPicked !== true) return null
  const here = await currentRoot($)
  if (await $.fs.exists(`${here}/${picked.plan}`).catch(() => true)) return null
  const place = await worktreeOf($, picked.plan)
  if (place === null || folderKey(place.worktree) === folderKey(here)) return null
  const said = await moveIn($, place.worktree, picked.plan)
  if (movedInto?.plan === picked.plan && folderKey(movedInto.worktree) === folderKey(place.worktree)) return null
  if (mem.wish === picked) mem.wish = null
  await keepPick($, null).catch(() => undefined)
  return said
}

/** `/dforge:cockpit run <plan>` in a main checkout for a plan one of its worktrees builds: its background session starts; null for any other plan. */
export async function backgroundRun($: any, written: string): Promise<string | null> {
  const here = await currentRoot($)
  const mainRoot = await mainRootOf($, here)
  const found = planPathAt(written, here)
  if (found === null || folderKey(here) !== folderKey(mainRoot)) return null
  const place = await worktreeOf($, found.plan)
  // A background session is for a worktree of dforge's own; one of the owner's is theirs.
  if (place === null || !(await isPieceTree($, place.worktree, mainRoot))) return null
  if (found.folder !== null && folderKey(found.folder) !== folderKey(place.worktree)) return null
  const started = await startOnce($, found.plan, place.worktree)
  await readWorktree($, true).catch(() => undefined)
  return started.not === null || started.isUnknown ? startedWords(started) : notDone('Auto run not started', started.not)
}

/** Why no session can be started for a plan that is built elsewhere. A session that ended while it made the worktree leaves the folder without the plan: the words that finish it. */
async function noPlace($: any, path: string, plan: Plan | null): Promise<Refusal> {
  const mainRoot = await mainRootOf($, await currentRoot($))
  const isThere = plan !== null && plan.worktree !== null && (await $.fs.exists(`${worktreeFolder({ worktree: plan.worktree }, mainRoot)}/.git`).catch(() => false))
  return isThere ? brokenTree(path) : noTree(path)
}

/** Run in background: the same start for the shown plan. The row says that it starts, then the session's stands there, or why it did not start beside the button. */
export async function pressBackground($: any): Promise<void> {
  const shown = (await getSnapshot($))?.shown ?? null
  if (shown === null) return
  const place = await worktreeOf($, shown.path)
  const isFirst = place !== null && !starting.has(folderKey(place.worktree))
  const start = place === null ? null : startOnce($, shown.path, place.worktree)
  if (start !== null) await readWorktree($, true).catch(() => undefined)
  const started = await start
  const not = started === null ? await noPlace($, shown.path, shown.plan) : started.not
  const said = not === null ? null : inParts(not, { lead: notStartedLead(started ?? {}) })
  // The session's row has no place for what speaks against its landing.
  if (isFirst && started?.isStarted && started.lands !== '') say($, started.lands.trim())
  const before = await getWorktree($)
  await putWorktree($, () => ({ ...(before?.path === shown.path ? before : { path: shown.path, folder: null, view: null, note: null }), said }))
  await readWorktree($, true).catch(() => undefined)
}

/** Since when a listed session is there; one that does not say so is taken for new. */
const sinceIn = (list: readonly any[] | null, id: string): number => Number(list?.find(one => one?.sessionId === id)?.startedAt ?? Infinity)

let worktreeReadAt = 0
let worktreeReadOf: string | null = null
/** How many readings of it have begun: the list of sessions may be long in coming, and only the last one to begin is drawn. */
let worktreeReads = 0
/** The newest note of the plan at `path` that lies in its worktree `folder`, `at` being another checkout; null for none, and where a press on it from here would not go in there. */
async function noteThere($: any, at: string, folder: string, path: string, { title }: Plan): Promise<CockpitNote | null> {
  const listing = await listFolder($, folder, dirOf(path)).catch(() => undefined)
  const newest = listing && notesIn([listing], {}).find(one => one.plan === path)
  if (!newest) return null
  const said = parseHandoff(await textOf($, `${folder}/${newest.path}`, newest.mtimeMs).catch(() => ''))
  const note = { ...newest, name: title || newest.name, n: said?.n ?? null, date: said?.date ?? null, step: said?.step ?? null }
  const { target, drawnAt } = resumedNote(folder, note)
  const { way, home } = await noteWay($, at, target, drawnAt, false)
  return way === null && folderKey(home) !== folderKey(at) ? note : null
}

/**
 * The main checkout's reading of a plan a worktree builds: its report from
 * the live copy, else the run's record of that worktree with the session
 * there, a session with no run yet, or none, and then its handoff note there.
 * Read each REPO_MS at most; the sessions each LIST_MS. `isAsked`: a command
 * goes by it, which waits for the list of sessions as it is now, but not for a late one. What it found
 * is given back too, for a later reading may be the one that is drawn;
 * undefined where none was due.
 */
export async function readWorktree($: any, isForced = false, isAsked = false): Promise<CockpitWorktree | null | undefined> {
  const now = await $.clock.now()
  const drawn = (await getSnapshot($))?.shown?.path ?? null
  // Another plan is read at once: nothing is known of where it is built.
  if (!isForced && now - worktreeReadAt < REPO_MS && drawn === worktreeReadOf) return
  // Nothing draws it while Plans is hidden, and the list of sessions is a process each time (A3.90).
  if (!isForced && (await getOptions($)).hidden.includes('plans')) return
  worktreeReadAt = now
  worktreeReadOf = drawn
  const no = (worktreeReads += 1)
  const shown = (await getSnapshot($))?.shown ?? null
  const plan = shown?.plan ?? null
  const before = await getWorktree($)
  let value: CockpitWorktree | null = null
  // Only a plan on a branch of dforge's asks where this checkout stands: no other reading pays for it.
  const here = shown === null || plan === null || (plan.from === null && (plan.branch === null || plan.worktree === null)) || shown.stands === 'gone' ? null : await currentRoot($)
  const mainRoot = here === null ? null : await mainRootOf($, here)
  if (shown !== null && plan !== null && mainRoot !== null && shown.stands === 'elsewhere' && plan.worktree !== null) {
    const folder = worktreeFolder({ worktree: plan.worktree }, mainRoot)
    const said = before?.path === shown.path ? before.said : null
    const text = await $.fs.read(`${folder}/${placeOf(shown.path).report}`).catch(() => null)
    const report = text === null ? null : parseReport(text)
    let view: WorktreeView
    let note: CockpitNote | null = null
    // One that is there and cannot be read: nobody begins the build again.
    const isReported = report !== null && !isReadable(report)
    if (isReadable(report)) view = { kind: 'report', summary: reportSummary(report as any) }
    else if (starting.has(folderKey(folder))) view = { kind: 'starting' }
    else {
      const list = isAsked ? await agentsInTime($) : await agentsAtHand($, () => readWorktree($, true))
      const sessions = sessionsIn(list ?? [], folder)
      const one = sessions.find(session => session.kind === 'background') ?? sessions[0]
      const record = await readRun($, folder).catch(() => null)
      view = one !== undefined ? (record !== null ? { kind: 'run', record, id: one.id, now: 0 } : { kind: 'session', id: one.id, ...(one.kind === 'background' && now - sinceIn(list, one.sessionId) >= MINUTE_MS ? { isLate: true } : {}) }) : list === null ? { kind: 'unlisted' } : { kind: 'none', said }
      if (isReported) view = { ...view, isReported }
      if (view.kind === 'none') note = await noteThere($, here!, folder, shown.path, plan).catch(() => null)
    }
    const live = isReadable(report) ? await planText($, `${folder}/${shown.path}`) : null
    const landed = live === null ? NO_LANDING : await landOf($, mainRoot, plan, { plan: live, report: report as Report, items: await itemsAt($, folder, shown.path) }, before, shown.path)
    // Why a start came to nothing stands until the worktree shows a session, a run or a report, or the next start.
    value = { path: shown.path, folder, view, said: view.kind === 'none' ? said : null, note, ...landed }
  } else if (shown !== null && plan !== null && here !== null && mainRoot !== null && shown.stands === 'here' && folderKey(here) !== folderKey(mainRoot)) {
    // The worktree's own cockpit: the copy where it lands says whether it is landed.
    const main = await copyThere($, { at: here, path: shown.path, mainRoot }, plan)
    // One that was written in a worktree of the owner's and built there has none: its own lines say it.
    const isKnown = main !== null || plan.worktree === null
    const landed = !isKnown || !isReadable(shown.report) ? NO_LANDING : await landOf($, mainRoot, main, { plan, report: shown.report as Report, items: await itemsAt($, here, shown.path) }, before, shown.path)
    value = landed.land === null && landed.landing === null ? null : { path: shown.path, folder: null, view: null, said: null, note: null, ...landed }
  } else if (shown !== null && plan !== null && plan.worktree === null && here !== null && mainRoot !== null && folderKey(here) === folderKey(mainRoot)) {
    // One the main checkout built itself, on this branch or while another is out.
    const landed = await landOf($, mainRoot, null, { plan, report: shown.report, items: await itemsAt($, here, shown.path) }, before, shown.path)
    value = landed.land === null && landed.landing === null ? null : { path: shown.path, folder: null, view: null, said: null, note: null, ...landed }
  }
  // A merge may bring the plan without its Branch line: its landing is still told, and there is no branch for a press to land.
  if (value !== null && plan?.branch === null) value = { ...value, land: null }
  if (no === worktreeReads && !same(before, value)) await putWorktree($, () => value)
  return value
}

/** Git's last list of the worktrees of a repository, from when on: the pane looks every few seconds, and each list is a process. */
let treesSeen: { of: string; at: number; list: Listed[] } | null = null
/** The worktrees of the main checkout at `mainRoot`, asked for again past `maxAgeMs`; none where Git does not say. */
async function treesOf($: any, mainRoot: string, maxAgeMs: number): Promise<Listed[]> {
  const now = await $.clock.now()
  if (treesSeen !== null && treesSeen.of === mainRoot && now - treesSeen.at < maxAgeMs) return treesSeen.list
  const ran = await gitAt($, mainRoot, ['worktree', 'list', '--porcelain'])
  treesSeen = { of: mainRoot, at: now, list: ran.exitCode === 0 ? worktreesFrom(ran.stdout) : [] }
  return treesSeen.list
}

/** Where a plan stands that is to land: the checkout that built it, its path there, and the main checkout. */
export type BuiltAt = Pick<CockpitOwnLanding, 'at' | 'path' | 'mainRoot'>
/**
 * The checkout that a plan lands in, its home: the one that has its base branch
 * out, for Git merges into a branch only where it is out. That is the main
 * checkout, or a worktree of the owner's that has the plan too, for the plan's
 * files are to come home with it. One built on a new branch of its own checkout
 * lands there, which goes back to the base. Else the main checkout, whose
 * refusal names the branch that is not out.
 */
export async function landingHome($: any, { at, path, mainRoot }: BuiltAt, plan: Plan | null, maxAgeMs = 0): Promise<string> {
  if (plan === null || folderKey(at) === folderKey(mainRoot)) return mainRoot
  const copy = await $.vcs.detect({ path: mainRoot }).catch(() => null)
  const made = await madeAt($, at)
  const base = baseOf(await withBase($, mainRoot, plan, made), made, copy)
  if (base === null || copy.branch === base) return mainRoot
  const trees = await treesOf($, mainRoot, maxAgeMs)
  const out = trees.filter(one => one.branch === base && !one.isPrunable)
  for (const { folder } of out) if (folderKey(folder) !== folderKey(at) && (await planText($, `${slash(folder)}/${path}`)) !== null) return slash(folder)
  const isOwnBranch = plan.worktree === null && isOwn(plan, plan.branch, made)
  return isOwnBranch && trees.length > 0 && out.length === 0 ? at : mainRoot
}

/** The copy of a plan built at `at` that stands where it lands, or, with none there, in whichever other worktree it was written; null for none. A copy from before the build, which Git brings into any checkout made since, says nothing of it and is passed over. */
export async function copyThere($: any, place: BuiltAt, plan: Plan): Promise<Plan | null> {
  const home = await landingHome($, place, plan, LIST_MS)
  if (folderKey(home) === folderKey(place.at)) return null
  const told = async (folder: string) => {
    const copy = await planText($, `${folder}/${place.path}`)
    return (copy?.landed ?? copy?.worktree ?? copy?.branch ?? copy?.from ?? null) === null ? null : copy
  }
  const copy = await told(home)
  if (copy !== null || plan.worktree === null) return copy
  for (const { folder, isPrunable } of await treesOf($, place.mainRoot, LIST_MS)) {
    const other = isPrunable || folderKey(folder) === folderKey(place.at) ? null : await told(slash(folder))
    if (other !== null) return other
  }
  return null
}
/** A checkout in the words of a refusal. */
export const placeWords = (home: string, mainRoot: string): string => (folderKey(home) === folderKey(mainRoot) ? 'the main checkout' : String(withoutControls(home)))

/** A plan's copy read now; null when it cannot be read. */
export function planText($: any, path: string): Promise<Plan | null> {
  return $.fs.read(path).then((text: string) => parsePlan(text)).catch(() => null)
}

/** The items of a plan's list in the checkout at `at`; none with no list. */
export function itemsAt($: any, at: string, path: string): Promise<Item[]> {
  return $.fs.read(`${at}/${itemsPath(path)}`).then(parseItems).catch(() => [])
}

/**
 * A plan with the base that its From line leaves out: one stacked on another
 * plan's branch lands where that plan does, `base`. Any other is as it was, and
 * so is one whose parent is nowhere to be read. The parent is the piece on its
 * Stacked line, else the one that its branch was made for, by `made`.
 */
export async function withBase<P extends Plan | null>($: any, mainRoot: string, plan: P, made: Made): Promise<P> {
  const parentOf = (one: Plan | null): string | null => (one === null ? null : (one.stackedOn ?? madeForOf(one.from?.branch, made)))
  if (plan === null || plan.base !== undefined || parentOf(plan) === null) return plan
  const trees = await ownersTrees($, mainRoot).catch(() => [])
  const seen = new Set<string>()
  let last: Plan | null = plan
  for (let piece = parentOf(plan); piece !== null; piece = parentOf(last)) {
    if (seen.has(piece)) return plan
    seen.add(piece)
    let next: Plan | null = null
    for (const at of [`${mainRoot}/.claude/worktrees/${piece}`, mainRoot, ...trees]) if (next === null) {
      const found = await pieceAt($, at, piece)
      if (found?.from) next = found
    }
    last = next
  }
  const from = last?.from?.branch ?? null
  return from === null || from === 'HEAD' ? plan : { ...plan, base: from }
}

/** The same for one whose pull request is merged: it lands in the branch that the request went to, which is not always its base (E3.463). */
export async function requested($: any, mainRoot: string, plan: Plan | null): Promise<Plan | null> {
  if (plan === null) return null
  const into = requestInto(plan.pullRequest) ?? (await landsIn($, mainRoot, plan, await $.vcs.detect({ path: mainRoot }).catch(() => null), 'pull request'))
  return into === null ? plan : { ...plan, base: into }
}

type LandingShown = Required<Pick<CockpitWorktree, 'land' | 'landing'>>
const NO_LANDING: LandingShown = { land: null, landing: null }

/**
 * What the plan on show offers for its landing, with the refusal of the last
 * press while it offers the same, and where that landing stands. `main`: the
 * main checkout's copy of a plan that a worktree built, null for one the main
 * checkout built itself. The branch is asked of git only when the pull request's
 * state hangs on it.
 */
async function landOf($: any, mainRoot: string, main: Plan | null, live: Live, before: CockpitWorktree | null, path: string): Promise<LandingShown> {
  const record = await landingAt($, mainRoot, path)
  const { plan, report, items } = main === null ? live : withMain(main, live)
  const view = landingNow(plan, report, items, toldIn(record, await $.clock.now()), record?.landsBy)
  let kind = landingOffer(plan, report, view, items)
  let track: Awaited<ReturnType<typeof readTrack>> = null
  if (main !== null && view === null) {
    track = live.plan.worktree === null && main.branch !== null ? await readTrack($, mainRoot, main.branch) : null
    kind = report === null ? null : landingState(main, live.plan, report, track)
  }
  const kept = before?.path === path && before.land?.kind === kind ? before.land!.refusal : null
  // An open pull request is told by its button's own row.
  return { land: kind === null ? null : { kind, ...(kind === 'pull request' && !isOpened(plan.pullRequest) && !track?.isGone ? { isUnopened: true } : {}), refusal: kept }, landing: view?.state === 'pull request' ? null : view }
}

/** A worktree's view as Plans draws it: the minute for a run's countdown. */
export const worktreeShown = (view: WorktreeView | null, minute: number): WorktreeView | null => (view?.kind === 'run' ? { ...view, now: minute } : view)
