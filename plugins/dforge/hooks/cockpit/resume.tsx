// Resume: the conversation is cleared and goes on from a note, or from the step an answer ended with.

import type { CockpitHandoff, CockpitNext, CockpitNote, CockpitShownRun, CockpitSnapshot, CockpitWorktree } from '../../types'
import { agentName, agentTotals, asksOwner, nameOf } from './agents.mjs'
import { CLAIMS_FOLDER, claimFrom, claimName, claimText, claimWords, staleClaims } from './claims.mjs'
import type { Claim } from './claims.mjs'
import { lineUnder, promptNote } from './handoff.mjs'
import { withoutControls } from './meter.mjs'
import { buildingPhases, folderKey, hasForm, isOver, pieceName, nextPrompt, noteStands, notesIn, notesOf, parseHandoff, parsePlan, phaseWords, placeOf, promptForm, whereOf, worktreeFolder } from './model.mjs'
import type { Plan } from './model.mjs'
import { busyWith, noteEndOf, offersOf, planInWay, refusalText, runThere, stands as standsAlone, startDue, stillWorking } from './press.mjs'
import type { Busy, NoWay, Refusal, RunThere } from './press.mjs'
import { handoffPrompt, isUnderWay, pasteLine, stoppedWords } from './run.mjs'
import { homeOf, slash } from './storage'
import { escapeList, DESIGNS_LIST, HANDOFFS_LIST, handoffPages } from './view.mjs'
import type { NextStep, NoteEnd } from './view.mjs'
import { getView, putNotResumed, getPlan, getSnapshot, getOptions, getContext, getTokens, getHandoff, getRun, getWorker, getNext, putNext, getList, putList, putPage, getWorktree, getPicking, putPicking, getDesigning, putDesigning, NO_DESIGNING } from './state'
import { areDesignsOpen, mainOf, planHome } from './deferred'
import { BUTTONS } from './draw'
import { mayPress, sinceThen } from './facts'
import { NOT_HANDED, hasShort } from './handoff'
import { clearConversation, leaveRun, sendOrKeep, wake } from './judge'
import { goHome } from './land'
import { landsHere } from './landself'
import { COMMAND, SETTLE_MS, SHORT, mem } from './memory'
import { branchAt, currentRoot, foundHere, isUnread, listFolder, lostRunOf, oversOf, plansIn, readFiles, realOf, reportedAt, standsAt } from './plans'
import { acted, same } from './project'
import { written, writtenAs } from './prompt'
import { linkedTrees } from './remove'
import { readRepo } from './repo'
import { factsNow, held, isBusy, isLive, readRun, thenTitle } from './run'
import type { Step } from './run'
import { focus, openAsked, pickPlan, seat, showView, unfoldPlans } from './seat'
import { NOT_CLEARED, OPENED, isAskingOld, isTurnOnElsewhere, say, titleOf, whyNot, wordsOf } from './start'
import { readWorktree } from './subs'
import { agentsNow, dropEnded, isPlaced, later, otherWork } from './waits'
import { heardPrompt, tokensFrom } from './work'
import { profileOf } from './worktree'

/** What a press sends, as it was drawn: the prompt of the note at `path`, or a step that names the design or the plan there, in the checkout at `root`. `plan`: the one beside that note, where the list knew it. */
type ResumeTarget = { kind: 'note' | 'plan' | 'build'; root: string; path: string; text: string; plan?: string | null }
/** `drawnAt`: when the note was written that was drawn; null for a step of an answer. */
export type Resumed = { target: ResumeTarget; drawnAt: number | null }

const NOT_RESUMED = 'not resumed'
export function notResumed($: any, why: string | Refusal): void {
  const words = wordsOf(why)
  say($, `${NOT_RESUMED}: ${words}`)
  void putNotResumed($, () => String(withoutControls(words))).catch(() => undefined)
}

/** What this session is in the middle of, so that nothing may be cleared in it; null for nothing. A watch is no work; with `isBeforeNote` a command is none either: the session that writes its note stops or names it. */
export async function busyNow($: any, isBeforeNote = false): Promise<Busy | null> {
  const { state } = await $.session.info().catch(() => ({ state: undefined }))
  if ((state ?? mem.doing).status === 'waiting') return { is: 'dialog' }
  if (mem.isTurnLive) return { is: 'turn' }
  await dropEnded($).catch(() => undefined)
  const [agent] = agentTotals(await agentsNow($)).running
  if (agent !== undefined) return { is: 'agent', name: agentName(agent) }
  const [task] = isBeforeNote ? [] : otherWork()
  if (task !== undefined) return { is: 'command', name: nameOf(task.name) }
  // The command that asks may still stand in the box.
  const typed = (await $.prompt.read().catch(() => null))?.text.trim() ?? ''
  const isAsking = (hasShort ? [COMMAND, SHORT] : [COMMAND]).some(name => ['resume', 'handoff'].some(one => typed === `/${name} ${one}`))
  return typed === '' || isAsking ? null : { is: 'text' }
}

/** Whether anything was said in this conversation that a note could hold. */
export async function hasTalked($: any): Promise<boolean> {
  const [context, { input, cached, output }] = await Promise.all([getContext($), getTokens($)])
  return typeof context?.tokens === 'number' || input + cached + output !== 0
}

/** The reasons of a Resume as a Leave, a Plan and a landing say them, which add their own next step: they do not ask press.mjs for theirs yet. */
const bare = (refusal: Refusal): string => (refusal.why.endsWith(':') ? refusalText(refusal) : refusal.why)
export async function busyRefusal($: any): Promise<string | null> {
  const lands = landsHere()
  if (lands !== null) return lands
  const busy = await busyNow($)
  return busy === null ? null : bare(busyWith(busy))
}
export async function runRefusal($: any, at: string): Promise<string | null> {
  const run = await runInWay($, at)
  return run === null ? null : run.title === null ? bare(runThere(run)) : refusalText(runThere(run))
}

/** The auto run in the way of a Resume, in one of these checkouts or held by this session; null for none. */
export async function runInWay($: any, ...at: string[]): Promise<RunThere | null> {
  const now = await $.clock.now()
  for (const one of new Set([...at, ...(held === null ? [] : [held.root])])) {
    const run = await readRun($, one)
    // A stop the cockpit carries on by itself waits for a limit, or is about to go on.
    if (run !== null && (isLive(run) || run.auto === true)) return { title: await thenTitle($, one, run.plan) }
    if (run !== null && isTurnOnElsewhere(run, one, now)) return { title: null }
  }
  return null
}

/** Whether a start, or another press, is on its way beside the step `own`. */
export const isStarting = (own: Step | null = null): boolean => mem.wish !== null || mem.modeWait !== null || isAskingOld || (mem.acting !== own && mem.acting?.isStart === true)
/** What has begun here that a press does not go beside. */
export const begunNow = (): 'turn' | 'start' | null => (mem.isTurnLive ? 'turn' : isStarting() ? 'start' : null)

export const dirOf = (path: string): string => path.replace(/\/[^/]*$/, '')

/** The path of the plan beside a note, read now: null for a note with none, undefined when it cannot be read. */
export async function pathBeside($: any, at: string, note: string): Promise<string | null | undefined> {
  if (!note.includes('/')) return null
  const listing = await listFolder($, at, dirOf(note)).catch(() => undefined)
  return listing === undefined ? undefined : (notesIn([listing], {}).find(one => one.path === note)?.plan ?? null)
}

/** A plan alone, whether its report is clean, and when a report was written, null for none. */
type PlanAlone = { plan: Plan; isOver: boolean; reportedAt: number | null }

/** The plan at `path`, read now, with what its report says; undefined when it cannot be read. */
async function planAlone($: any, at: string, path: string): Promise<PlanAlone | undefined> {
  const [text, listing] = await Promise.all([$.fs.read(`${at}/${path}`).catch(() => undefined), listFolder($, at, dirOf(path)).catch(() => undefined)])
  if (text === undefined || listing === undefined) return undefined
  const one = (await plansIn($, at, [listing])).found.find(plan => plan.path === path)
  if (one === undefined) return undefined
  const plan = parsePlan(text)
  return { plan, isOver: isOver(plan, one.report), reportedAt: reportedAt([listing], one) }
}

/** How many worktrees the repository has, read from its .git, with no process. One that cannot be read counts as a second. */
async function worktreesAt($: any, mainRoot: string): Promise<number> {
  const folder = `${mainRoot}/.git/worktrees`
  if (!(await $.fs.exists(folder).catch(() => true))) return 1
  const entries = await $.fs.list(folder).catch(() => [{ kind: 'dir' }])
  return 1 + entries.filter((one: { kind: string }) => one.kind === 'dir').length
}

/** The checkout as the engine tells it now; undefined when it cannot: the last reading is no answer for a press. */
export async function copyNow($: any, at: string): Promise<{ root?: string; mainRoot?: string | null; branch?: string | null } | null | undefined> {
  const copy = await $.vcs.detect({ path: at }).catch(() => undefined)
  return isUnread(copy) ? undefined : copy
}

/** What a press finds: what is in its way, or null; and where the work goes on, the checkout, the plan's path in it, null for none, and the plan as it was read there. */
type Way = { way: NoWay | null; home: string; path: string | null; plan: Plan | null }

/**
 * The worktree that a press at `at` goes into: `folder`, where that is a linked
 * one of this repository by Git's records, `branch` is out there and no auto run
 * is on in it; else null.
 */
async function entersAt($: any, at: string, { folder, branch }: { folder: string; branch: string | null }): Promise<string | null> {
  if (branch === null) return null
  const key = folderKey(await realOf($, folder))
  const trees = await Promise.all((await linkedTrees($, await mainOf($, at))).map(one => realOf($, one)))
  const home = trees.find(one => folderKey(one) === key)
  if (home === undefined || key === folderKey(at)) return null
  const copy = await copyNow($, home)
  return copy?.branch === branch && folderKey(await realOf($, slash(copy.root ?? ''))) === key && (await runInWay($, home)) === null ? home : null
}

/** Whether the note `target` draws can be gone on from now, and where: here, or in the worktree that it names, unless `isHanding`, for a note that was just written is checked against this checkout alone. */
export async function noteWay($: any, at: string, { root: drawnIn, path, text, plan: drawnPlan = null }: ResumeTarget, drawnAt: number | null, isHanding: boolean): Promise<Way> {
  const refused = (way: NoWay): Way => ({ way, home: at, path: null, plan: null })
  const file = `${drawnIn}/${path}`
  const stat = await $.fs.stat(file).catch(() => null)
  if (stat === null && !(await $.fs.exists(file).catch(() => true))) return refused({ is: 'note gone', plan: drawnPlan })
  const content = stat === null ? null : await $.fs.read(file).catch(() => null)
  if (content === null) return refused({ is: 'note unread', plan: drawnPlan })
  const step = parseHandoff(content)?.step ?? null
  // What was drawn is what is sent.
  if (stat.mtimeMs !== drawnAt || handoffPrompt(file, step) !== text) return refused({ is: 'note changed' })
  const beside = await pathBeside($, drawnIn, path)
  const own = typeof beside === 'string' ? await planAlone($, drawnIn, beside) : beside
  const planPath = beside ?? null
  const over = planInWay(own, planPath ?? '', stat.mtimeMs)
  if (over !== null) return refused(over)
  const said = whereOf(content)
  const where = { ...said, folder: said.folder === null ? null : await realOf($, said.folder) }
  const plan = own?.plan ?? null
  let stands: ReturnType<typeof noteStands>
  // The session has moved to another checkout since it was drawn: that is the note's place.
  if (drawnIn !== at) stands = { kind: 'folder', folder: drawnIn }
  else {
    const copy = await copyNow($, at)
    if (copy === undefined) return refused({ is: 'branch unread' })
    const mainRoot = slash(copy?.mainRoot ?? copy?.root ?? at)
    stands = noteStands({
      where,
      plan: plan === null ? null : { branch: plan.branch, folder: plan.worktree === null ? null : worktreeFolder({ worktree: plan.worktree }, mainRoot) },
      root: at,
      branch: copy?.branch,
      worktrees: await worktreesAt($, mainRoot),
    })
  }
  if (stands.kind === 'folder' && !isHanding && (drawnIn === at || where.folder === null || folderKey(where.folder) === folderKey(drawnIn))) {
    const there = planPath === null ? null : await planAlone($, stands.folder, planPath)
    // A newer note of the same plan there is the live one, by either of its names.
    const times = await Promise.all([...new Set([path, ...(planPath === null ? [] : notesOf(planPath))])].map(async one => Number((await $.fs.stat(`${stands.folder}/${one}`).catch(() => null))?.mtimeMs ?? 0)))
    const home = there === undefined || times.some(one => one > stat.mtimeMs) ? null : await entersAt($, at, { folder: stands.folder, branch: there?.plan.branch ?? plan?.branch ?? where.branch })
    if (home !== null) return { way: planInWay(there, planPath ?? '', stat.mtimeMs), home, path: planPath, plan: there?.plan ?? null }
  }
  return { way: await placeInWay($, stands, file, step), home: at, path: planPath, plan }
}

/** That a note is not for this checkout, where it is not; `file`: its whole path. */
async function placeInWay($: any, stands: ReturnType<typeof noteStands>, file: string, step: string | null): Promise<NoWay | null> {
  if (stands.kind === 'folder') return { is: 'folder', line: pasteLine(stands.folder, file, step, await profileOf($)) }
  if (stands.kind === 'branch') return { is: 'branch', branch: stands.branch, now: stands.now }
  return stands.kind === 'unknown' ? { is: 'unknown', note: file } : null
}

/** Whether a step that an answer ended with can be sent now, and where: here, or in the worktree that its plan is built in. */
async function stepWay($: any, at: string, kind: 'plan' | 'build', path: string): Promise<Way> {
  const copy = await copyNow($, at)
  if (copy === undefined) return { way: { is: 'branch unread' }, home: at, path: null, plan: null }
  const own = slash(copy?.root ?? at)
  const mainRoot = slash(copy?.mainRoot ?? own)
  if (kind === 'plan') {
    const home = await planHome($, own, mainRoot)
    const isThere = await $.fs.exists(`${home}/${path}`).catch(() => false)
    const run = isThere && folderKey(home) !== folderKey(own) ? await runInWay($, home) : null
    return { way: !isThere ? { is: 'design gone' } : run === null ? null : { is: 'run', run }, home, path: null, plan: null }
  }
  const found = await planAlone($, at, path)
  const over = planInWay(found, path)
  if (over !== null) return { way: over, home: at, path, plan: null }
  const { plan } = found!
  const stands = await standsAt($, at, plan, copy?.branch)
  if (stands === 'elsewhere' && plan.worktree !== null) {
    const folder = worktreeFolder({ worktree: plan.worktree }, mainRoot)
    const there = await planAlone($, folder, path)
    const home = there === undefined ? null : await entersAt($, at, { folder, branch: there.plan.branch ?? plan.branch })
    if (home !== null) return { way: planInWay(there, path), home, path, plan: there!.plan }
  }
  return { way: stands === 'here' ? null : { is: 'elsewhere', path, plan, stands }, home: at, path, plan }
}

/** What a press finds in what it goes on from, all of it read now. */
export async function resumeWay($: any, at: string, { target, drawnAt }: Resumed, isHanding = false): Promise<Way> {
  return target.kind === 'note' ? noteWay($, at, target, drawnAt, isHanding) : stepWay($, at, target.kind, target.path)
}

/** The next step an answer ends with, when it can be sent or pasted here: read at the turn's end. */
export async function readNext($: any, answer: string): Promise<void> {
  await putNotResumed($, () => null)
  const prompt = nextPrompt(answer)
  const at = prompt !== null && hasForm(prompt) ? await currentRoot($) : null
  const form = at === null ? null : promptForm(prompt!, at)
  const isOffered = form !== null && (form.kind === 'copy' || (await stepWay($, at!, form.kind, form.path)).way === null)
  const value: CockpitNext | null = isOffered ? { kind: form.kind, text: prompt!.text, path: form.kind === 'copy' ? null : form.path, isAsking: asksOwner(answer) } : null
  if (!same(await getNext($), value)) await putNext($, () => value)
}

/** The sessions of this process: a claim of theirs is the owner's own. */
export const ownSessions = new Set<string>()
/** The claim a press was refused for, `session` null for one that could not be read: pressed again, the note is taken all the same. */
let toldOf: { file: string; session: string | null } | null = null

/** A claim made: its file, the version it stands at, and the text it took the place of. */
type Taken = { file: string; version: number; before: string | null }

/** The claim of the note at the whole `path`: its file, and the text of one by this session. */
async function claimOf($: any, path: string): Promise<{ file: string; own: string; now: number }> {
  const home = await homeOf($)
  if (home === '') throw new Error('no home folder is known')
  const [session, now, real, content] = await Promise.all([$.session.id(), $.clock.now(), realOf($, path), $.fs.read(path)])
  ownSessions.add(session)
  return { file: `${home}/${CLAIMS_FOLDER}/${claimName(real, content)}`, own: claimText(session, now), now }
}

/** A handoff that its owner goes on with by its line is claimed as by a press, whoever had it: a Resume pressed in another session is told. Whether the one that had it is still at work here, elseOn says first. */
export async function claimTyped($: any, text: string): Promise<void> {
  const at = await currentRoot($)
  const note = promptNote(text, at)
  if (note === null) return
  const { file, own } = await claimOf($, `${at}/${note}`)
  await $.fs.write(file, own)
}

/** The session of another process that took the handoff `note` at `at` as it stands, by a press or by its line. */
export async function takerOf($: any, at: string, note: string): Promise<string | null> {
  const { file } = await claimOf($, `${at}/${note}`)
  const claim = claimFrom(await $.fs.read(file))
  return claim === null || ownSessions.has(claim.session) ? null : claim.session
}

/** Claims the note for this session, so that one alone goes on from it; or why it did not. */
async function takeNote($: any, { root: at, path, text }: ResumeTarget): Promise<Taken | { why: string }> {
  try {
    const { file, own, now } = await claimOf($, `${at}/${path}`)
    const made = await $.fs.write(file, own, { ifVersion: 0 })
    if (made.isSet) return { file, version: made.version, before: null }
    const refused = (claim: Claim | null) => {
      toldOf = { file, session: claim?.session ?? null }
      return { why: claimWords(claim, now) }
    }
    // First what it stands at, then its text: one that changes in between is no longer at that version.
    const { version } = await $.fs.stat(file)
    if (typeof version !== 'number') throw new Error('its version is not known')
    const before = await $.fs.read(file)
    const claim = claimFrom(before)
    const isOwn = claim !== null && ownSessions.has(claim.session)
    const isTold = toldOf !== null && toldOf.file === file && toldOf.session === (claim?.session ?? null)
    if (!isOwn && !isTold) return refused(claim)
    const over = await $.fs.write(file, own, { ifVersion: version })
    if (!over.isSet) return refused(claimFrom(await $.fs.read(file)))
    toldOf = null
    return { file, version: over.version, before }
  } catch (error) {
    const reason = nameOf(error instanceof Error ? error.message : String(error))
    return { why: `the claim cannot be written (${reason}). Type /clear, then paste: ${text}` }
  }
}

/** Gives the claim back after a clear that did not happen: what it took the place of stands again. */
async function giveBack($: any, { file, version, before }: Taken): Promise<void> {
  await (before === null ? $.fs.remove(file, { ifVersion: version }) : $.fs.write(file, before, { ifVersion: version })).catch(() => undefined)
}

/** Deletes the claims of notes that are older than thirty days. */
async function dropStaleClaims($: any): Promise<void> {
  const folder = `${await homeOf($)}/${CLAIMS_FOLDER}`
  for (const name of staleClaims(await $.fs.list(folder), await $.clock.now())) await $.fs.remove(`${folder}/${name}`).catch(() => undefined)
}

/** The owner's Resume, carried out: everything is looked at again, the note claimed, the session taken to where the work is, the conversation cleared and the prompt sent. */
export async function resume($: any, due: Resumed, step: Step, lead = NOT_RESUMED): Promise<boolean> {
  const turn = mem.turnsBegun
  const isTurnBegun = () => mem.isTurnLive || mem.turnsBegun !== turn
  // A prompt on its way makes the engine busy before its turn's first request, and a clear asked for then would wait for that turn and take it away.
  // The command that asked is over by now: no more is busy with that.
  let isTaken = false
  const isBusyNow = async () => {
    const { state } = await $.session.info().catch(() => ({ state: undefined }))
    return (isTaken = (state ?? mem.doing).status === 'busy')
  }
  const isOver = async () => step.isOver || isTurnBegun() || (await isBusyNow()) || isTurnBegun()
  const refuse = async (why: string | Refusal): Promise<false> => {
    if (step.isOver) return false
    say($, `${lead}: ${wordsOf(why)}`)
    await readRefused($)
    return false
  }
  if (isStarting(step)) return refuse(startDue())
  const here = await currentRoot($)
  const { target } = due
  // The press was told of Codex and of a session at work, and its own step is the start that is on its way.
  const given = { isCodexTold: true, atWork: null, begun: null }
  const { refusal, home: { root: home, path: plan } } = await mayPress($, 'Resume', { root: here, path: target.path, due, isHanding: lead === NOT_HANDED, given })
  if (refusal !== null || (await isBusyNow())) return refuse(refusal ?? stillWorking())
  const mainRoot = await mainOf($, here)
  const taken = target.kind === 'note' ? await takeNote($, target) : null
  if (taken !== null && 'why' in taken) return refuse(taken.why)
  const isAway = folderKey(home) !== folderKey(here)
  // Nothing is left behind of a press that did not go through; where the session could not go back, or a turn has it, the words say where it is.
  const undo = async (why: string | Refusal): Promise<false> => {
    const said = wordsOf(why)
    if (taken !== null) await giveBack($, taken)
    const now = await currentRoot($)
    if (isAway) void readRepo($, true).catch(() => undefined)
    if (folderKey(now) === folderKey(here)) return refuse(said)
    // Said of a press that was given up too.
    say($, `${lead}: ${said} This session stands in ${withoutControls(now)} now.`)
    await readFiles($, true).catch(() => undefined)
    return false
  }
  if (isAway) {
    const left = (await isOver()) ? stillWorking() : await goHome($, home, mainRoot)
    if (left !== null) return undo(left)
    void readRepo($, true).catch(() => undefined)
  }
  const session = await clearConversation($, isOver)
  if (session === null) {
    const said = isTaken || isTurnBegun() ? stillWorking() : NOT_CLEARED
    // A turn's folder is never changed under it.
    if (isAway && !isTurnBegun() && !(await isBusyNow()) && !isTurnBegun()) await goHome($, here, mainRoot)
    return undo(said)
  }
  ownSessions.add(session)
  if (taken !== null) await $.fs.write(taken.file, claimText(session, await $.clock.now()), { ifVersion: taken.version }).catch(() => undefined)
  await leaveRun($, 'cleared').catch(() => undefined)
  // The line of a note that lies elsewhere names no plan of this checkout.
  if (isAway && plan !== null) await heardPrompt($, `Continue ${plan}`).catch(() => undefined)
  await sendOrKeep($, isAway && target.kind !== 'note' ? lineUnder(target.text, home) : target.text, () => step.isOver)
  later($, () => showResumed($, isAway ? { kind: 'build', root: home, path: plan } : target))
  if (taken !== null) later($, () => dropStaleClaims($))
  return true
}

/** Plans shows the plan that goes on, in the list's place, and not the one picked before. A part that is still to be planned has none. */
async function showResumed($: any, { kind, root: at, path }: Pick<ResumeTarget, 'kind' | 'root'> & { path: string | null }): Promise<void> {
  if (at !== mem.root) return
  const plan = kind === 'build' ? path : ((await getSnapshot($))?.notes.find(one => one.path === path)?.plan ?? null)
  if (kind === 'plan' || plan === null) return
  await showList($, false)
  await pickPlan($, plan)
}

/** A press on a Resume, by a button, its key or the command: the wish, or why there is none. */
async function pressResume($: any, due: Resumed): Promise<Refusal | null> {
  const { refusal, facts } = await mayPress($, 'Resume', { root: await currentRoot($), path: due.target.path, due })
  const why = refusal ?? sinceThen('Resume', facts)
  if (why !== null) return why
  mem.wish = { kind: 'resume', ...due }
  wake($)
  return null
}

export const resumedNote = (at: string, note: CockpitNote): Resumed => ({ target: { kind: 'note', root: at, path: note.path, text: handoffPrompt(`${at}/${note.path}`, note.step), plan: note.plan }, drawnAt: note.mtimeMs })

/** The step of an answer as a press sends it; null for a line that is only to copy. */
const resumedStep = (at: string, next: CockpitNext): Resumed | null => (next.kind === 'copy' || next.path === null ? null : { target: { kind: next.kind, root: at, path: next.path, text: next.text }, drawnAt: null })

/** A note this conversation wrote that the list does not hold, since its plan is over or its name is another: the press says what is in its way. */
export async function resumedFile($: any, at: string, { path, mtimeMs }: { path: string; mtimeMs: number }): Promise<Resumed> {
  // The folder nearest to it: a worktree under .claude/worktrees/ lies in the main checkout.
  const place = path.lastIndexOf('/docs/dforge/')
  const root = place !== -1 ? path.slice(0, place) : path.startsWith(`${at}/`) ? at : dirOf(path)
  const text = await $.fs.read(path).catch(() => '')
  return { target: { kind: 'note', root, path: path.slice(root.length + 1), text: handoffPrompt(path, parseHandoff(text)?.step ?? null) }, drawnAt: mtimeMs }
}

/** What this conversation ended with: the note written since the owner last wrote, else the step its last answer ended with, else an earlier note of its own; null for none of them. */
async function endedWith($: any, at: string, notes: readonly CockpitNote[]): Promise<Resumed | null> {
  let earlier: CockpitNote | null = null
  for (const [path, { isNew }] of [...written].reverse()) {
    const stands = await writtenAs($, path)
    if (stands === null) continue
    const note = notes.find(one => `${at}/${one.path}` === path)
    // The one just handed off is the one meant, also when no list holds it: never another plan's in its place.
    if (isNew) return note === undefined ? resumedFile($, at, stands) : resumedNote(at, note)
    earlier ??= note ?? null
  }
  const next = await getNext($)
  const step = next === null ? null : resumedStep(at, next)
  if (step !== null) return step
  return earlier === null ? null : resumedNote(at, earlier)
}

/** `/dforge:cockpit resume`: what this conversation ended with, else the only note there is; of several the list. */
export async function askResume($: any): Promise<string> {
  const at = await currentRoot($)
  // What no note changes is said before one is looked for.
  const { refusal } = await mayPress($, 'Resume', { root: at, path: '', given: { part: 'first' } })
  if (refusal !== null) return mem.isTerminal ? `Not resumed: ${refusalText(refusal)}` : refusalText(refusal)
  await readFiles($, true)
  const worktree = await readWorktree($, true, true).catch(() => null)
  const snapshot = await getSnapshot($)
  const { notes, own } = waitingNotes(snapshot, thereIn(worktree ?? null))
  const ended = await endedWith($, at, snapshot?.notes ?? [])
  // Its own older note of that plan gave way to the one in the worktree, as in what is drawn.
  const isOlder = own !== null && ended?.target.root === at && snapshot!.notes.some(one => one.plan === own.plan && one.path === ended.target.path)
  const due = (isOlder ? null : ended) ?? (own !== null && isOlder ? resumedNote(own.root, own.note) : notes.length === 1 ? resumedNote(own?.root ?? at, notes[0]!) : null)
  if (due === null) return notes.length === 0 ? 'No handoff note here.' : openList($)
  const why = await pressResume($, due)
  return why === null ? `Clearing, then: ${due.target.text}` : `Not resumed: ${refusalText(why)}`
}

/**
 * For a session that starts with the cockpit closed, where nothing else shows it:
 * what waits in this checkout, in one line, once no dialog of the host's stands
 * over the start. Nothing for a session at work: its first prompt may well be
 * that handoff's. `isRead`: its start has read the folders.
 */
export async function sayWaiting($: any, isRead: boolean): Promise<void> {
  const { state } = await $.session.info().catch(() => ({ state: undefined }))
  const { status } = state ?? mem.doing
  if (status === 'waiting') return void $.clock.after(SETTLE_MS, () => void sayWaiting($, isRead).catch(() => undefined))
  // Opened since, the pane or the card shows it.
  if (status !== 'idle' || isBusy() || mem.wish !== null || seat !== 'closed' || (await isPlaced($))) return
  if (!isRead) await readFiles($, true)
  const line = await waitsHere($, await currentRoot($))
  if (line === null || isBusy()) return
  acted($, 'waits')
  say($, line)
}

/** The run that stopped at `at` with its plan still open: to go on past it leaves it stopped. Else the handoffs that wait there, else a phase that is marked as being built there, which another terminal may be at; what an auto run is on with waits for nobody. */
async function waitsHere($: any, at: string): Promise<string | null> {
  const run = await readRun($, at)
  const found = foundHere?.root === at ? foundHere.found : []
  const isFree = (plan: string | null) => run === null || !isUnderWay(run) || run.plan !== plan
  // A plan that Codex builds is not to be gone on with here: only its line is said, once nothing else waits.
  const inCodex = (path: string | null) => found.find(one => one.path === path && one.plan.codexRun !== null)
  const isStopped = run?.state === 'stopped' && !isUnderWay(run)
  const last = isStopped ? found.find(one => one.path === run.plan && oversOf([one]).size === 0) : undefined
  // Built elsewhere by now, it is not gone on with here.
  const stopped = last !== undefined && (await standsAt($, at, last.plan, await branchAt($, at))) === 'here' ? last : undefined
  let codex = stopped && inCodex(stopped.path)
  if (stopped !== undefined && codex === undefined) return stoppedWords(run!, titleOf(stopped.plan.title), await $.clock.now(), mem.isTerminal)
  const waiting = ((await getSnapshot($))?.notes ?? []).filter(one => isFree(one.plan))
  codex ??= waiting.map(one => inCodex(one.plan)).find(one => one !== undefined)
  const n = waiting.filter(one => inCodex(one.plan) === undefined).length
  if (n > 0) return `${n === 1 ? '1 handoff waits' : `${n} handoffs wait`} here · /dforge:cockpit ${mem.isTerminal ? 'resume' : `shows ${n === 1 ? 'it' : 'them'}`}`
  for (const one of found) {
    const { path, plan, isClosed } = one
    const building = buildingPhases(plan.phases)
    if (isClosed || building.length === 0 || !isFree(path) || (await standsAt($, at, plan, await branchAt($, at))) !== 'here') continue
    if (plan.codexRun !== null) {
      codex ??= one
      continue
    }
    return `${phaseWords(building)} of "${titleOf(plan.title)}" ${building.length === 1 ? 'is' : 'are'} marked as being built here · not in another terminal? Say Continue ${pieceName(path)}`
  }
  return codex === undefined ? null : `the Run line of "${titleOf(codex.plan.title)}" says "${withoutControls(codex.plan.codexRun!)}" · go on here only once that run is over`
}

/** The list of handoffs, in the Plans card. */
export async function openList($: any, inWhole = false): Promise<string> {
  const options = await getOptions($)
  if (options.hidden.includes('plans')) return 'Several handoff notes are here: show the Plans card in the settings to choose one.'
  await showList($, true)
  await unfoldPlans($)
  await showView($, 'cards')
  // Asked for a pane that stands too: the command was typed in the prompt.
  const opened = await openAsked($, inWhole)
  await focus($, await notesRing($))
  return opened.isPlaced ? OPENED : `Cockpit waiting: ${opened.reason ?? 'no surface placed it'}`
}

export async function showList($: any, isOpen: boolean): Promise<void> {
  // One list stands in the plan's place at a time.
  await putPicking($, () => null)
  await putDesigning($, () => NO_DESIGNING)
  await putPage($, () => 0)
  await putList($, () => isOpen)
}

/** Where the ring goes with the list of handoffs: to its first button, which brings it into sight; once it has closed, to the button that opens it. */
async function notesRing($: any): Promise<string> {
  const { isList, others, resumes } = await shelfNow($)
  if (!isList) return others > 0 ? BUTTONS.Handoffs!.key : 'plans-title'
  const [first] = resumes.keys()
  if (first === undefined) return `${BUTTONS['Close list']!.key}-${HANDOFFS_LIST}`
  return first === '' ? BUTTONS.Resume!.key : `${BUTTONS.Resume!.key}-${first}`
}

/**
 * Gives the plan its place again, as Escape does, and says where the ring goes
 * then; null where Escape finds none there.
 */
export async function leaveList($: any): Promise<string | null> {
  const [{ collapsed }, picking, designing, snapshot, isAsked, { isList }] = await Promise.all([getOptions($), getPicking($), getDesigning($), getSnapshot($), getList($), shelfNow($)])
  const list = escapeList({ collapsed, isPicking: picking !== null, isDesigning: areDesignsOpen(designing, snapshot), isHandoffs: isList && isAsked === true })
  if (list === null) return null
  if (list === 'handoffs') {
    await showList($, false)
    return notesRing($)
  }
  await putPicking($, () => null)
  await putDesigning($, () => NO_DESIGNING)
  return list === 'deferred' ? BUTTONS.Deferred!.key : `${BUTTONS.Show!.key}-${DESIGNS_LIST}`
}

/**
 * What Plans says of the handoffs here: the list in the plan's place, or
 * what stands beside the plan. `resumes`: what each Resume sends, as it is
 * drawn, by the name of its button, '' for the one on show.
 */
export type Shelf = { isList: boolean; notes: readonly CockpitNote[]; there: CockpitNote | null; usedPlan: string | null; noteEnd: NoteEnd; others: number; next: NextStep | null; resumes: Map<string, Resumed> }
type ShelfSeen = { snapshot: CockpitSnapshot | null; shownRun: CockpitShownRun | null; step: CockpitNext | null; list: boolean | null; isNew: boolean; canResume: boolean; took: CockpitHandoff['took']; worker: { plan: string; id: string } | null; there: NoteThere | null }

/** The note of a plan in its worktree, `root`. */
type NoteThere = { plan: string; root: string; note: CockpitNote }
export const thereIn = (worktree: CockpitWorktree | null): NoteThere | null =>
  worktree === null || worktree.note === null || worktree.folder === null ? null : { plan: worktree.path, root: worktree.folder, note: worktree.note }

/** The notes that wait, the newest first: those of this checkout, with the one in the worktree of the plan on show in the place of that plan's own, unless one of these is as new. `own`: that one, null where it does not stand there. */
function waitingNotes(snapshot: CockpitSnapshot | null, there: NoteThere | null): { notes: readonly CockpitNote[]; own: NoteThere | null } {
  const here = snapshot?.notes ?? []
  // Gone into that worktree, the session has the note in its own folder: the reading of it from outside may stand a moment longer.
  if (there === null || snapshot?.shown?.path !== there.plan || snapshot.shown.stands !== 'elsewhere' || here.some(one => one.plan === there.plan && one.mtimeMs >= there.note.mtimeMs)) return { notes: here, own: null }
  return { notes: [...here.filter(one => one.plan !== there.plan), there.note].sort((a, b) => b.mtimeMs - a.mtimeMs), own: there }
}

export function shelfOf({ snapshot, shownRun, step: said, list, isNew, canResume, took, worker, there: seen }: ShelfSeen): Shelf {
  const { notes, own: there } = waitingNotes(snapshot, seen)
  const resumeOf = (note: CockpitNote) => resumedNote(note === there?.note ? there.root : mem.root, note)
  const shown = snapshot?.shown ?? null
  const run = shownRun?.run ?? null
  // One that waits for a limit goes on by itself: the note is its own until then.
  const usedPlan = run !== null && (isLive(run) || run.auto === true) ? run.plan : null
  // A run goes its own way from the step its last session ended with.
  const due = usedPlan === null ? said : null
  const resumes = new Map<string, Resumed>()
  // A run whose plan file is gone has its row, and the button that ends it, before any note.
  const isDue = shown === null ? due === null && lostRunOf(shownRun, snapshot) === null : isNew && run === null && due === null && (snapshot?.notes.length ?? 0) > 1
  if (notes.length > 0 && (list ?? isDue)) {
    for (const note of notes) if (standsAlone('Resume', { noteEnd: noteEndOf({ isUsed: note.plan !== null && note.plan === usedPlan, isTaken: false, isReady: canResume }) })) resumes.set(notes.length === 1 ? '' : note.path, resumeOf(note))
    return { isList: true, notes, there: null, usedPlan, noteEnd: null, others: 0, next: null, resumes }
  }

  const path = there !== null ? there.note.path : shown === null ? null : placeOf(shown.path).note
  // Only the note whose step is the one drawn: what you see is what is sent.
  const own = there !== null ? there.note : notes.find(one => one.path === path && !shown!.isNoteStale && one.step === shown!.note?.step)
  const isTaken = own !== undefined && own.path === took?.path && own.mtimeMs === took.mtimeMs
  const isSent = canResume && own !== undefined && !isTaken && worker?.plan !== shown?.path
  // An answer that ends with going on with this very plan, and gives no reason, says what its note's Resume does, and that knows more.
  const isSame = isSent && due !== null && due.kind === 'build' && due.path === shown?.path && !/\.md: \S/.test(due.text)
  const step = isSame ? null : due
  const sent = canResume && step !== null ? resumedStep(mem.root, step) : null
  if (sent !== null) resumes.set('', sent)
  // Beside a session at work on the marked phase nobody goes on from its note.
  const noteEnd = noteEndOf({ isUsed: shown !== null && shown.path === usedPlan, isTaken, isReady: isSent, at: sent === null ? null : (own?.path ?? null) })
  if (own !== undefined && standsAlone('Resume', { noteEnd })) resumes.set(sent === null ? '' : own.path, resumeOf(own))
  return { isList: false, notes, there: there?.note ?? null, usedPlan, noteEnd, others: notes.filter(one => one.path !== path).length, next: step === null ? null : { text: step.text, isAsking: step.isAsking, canResume: sent !== null }, resumes }
}

/** The note in the worktree as the plan's rows and the card draw one, in the place of this checkout's; nothing where that one stands. */
export const drawnNote = ({ there }: Shelf) => (there === null ? {} : { note: { n: there.n, next: there.step, step: there.step }, isNoteStale: false, isNoteThere: true })

/** The shelf as the pane would draw it now, for a key. */
export async function shelfNow($: any): Promise<Shelf> {
  const [snapshot, shownRun, step, list, spent, picked, handoff, worker, worktree] = await Promise.all([getSnapshot($), getRun($), getNext($), getList($), getTokens($), getPlan($), getHandoff($), getWorker($), getWorktree($)])
  return shelfOf({ snapshot, shownRun, step, list, isNew: isNewChat(spent, picked), canResume: mem.isTerminal, took: handoff.took, worker, there: thereIn(worktree) })
}

/** A conversation with no turn yet, in which no plan was picked: its counts are kept with it. */
export const isNewChat = (spent: unknown, picked: string | null): boolean => {
  const { input, output } = tokensFrom(spent)
  return input + output === 0 && picked === null
}

/** A press on a button of the handoffs: a Resume sends what was drawn beside it. */
export async function pressHandoff($: any, label: string, due: Resumed | undefined): Promise<void> {
  if (label === 'More') {
    const pages = handoffPages((await shelfNow($)).notes.length)
    await putPage($, page => (page + 1) % pages)
    return
  }
  if (label === 'Handoffs' || label === 'Close list') return turnList($)
  if (due === undefined) return
  const why = await pressResume($, due).catch(whyNot)
  if (why === null) return
  notResumed($, why)
  await readRefused($)
}

/** After a press that sent nothing: what was drawn is read anew at once, a note in a worktree too. */
async function readRefused($: any): Promise<void> {
  await readFiles($, true).catch(() => undefined)
  await readWorktree($, true).catch(() => undefined)
}

/** Whether another list stands where the handoffs' would. */
async function isListUnder($: any): Promise<boolean> {
  return (await getPicking($)) !== null || areDesignsOpen(await getDesigning($), await getSnapshot($))
}

/** Opens the list, unfolding its card, or closes it. */
async function turnList($: any): Promise<void> {
  const isFolded = (await getOptions($)).collapsed.includes('plans')
  const { isList } = await shelfNow($)
  await showList($, isFolded || (await isListUnder($)) || !isList)
  await unfoldPlans($)
  await focus($, await notesRing($))
}

/** What the keys of the handoffs do where no button has them: `e` with Plans folded, `l` to open the list there and to close it; undefined for nothing. */
export async function hiddenHandoff($: any, hotkey: string): Promise<{ label: string; due?: Resumed } | undefined> {
  const [view, options, snapshot] = await Promise.all([getView($), getOptions($), getSnapshot($)])
  if (view !== 'cards' || options.hidden.includes('plans') || snapshot === null) return undefined
  const isFolded = options.collapsed.includes('plans')
  const [{ isList, notes, others, resumes, next, noteEnd }, facts] = await Promise.all([shelfNow($), factsNow($)])
  if (hotkey === 'l') return notes.length > 0 && (isFolded || isList || others === 0 || (await isListUnder($))) ? { label: 'Handoffs' } : undefined
  // Folded, the key is the button's that would stand there: beside a plan on show the one that its state offers.
  const isOffered = isList || next?.canResume === true || facts === null || offersOf({ ...facts, noteEnd }).includes('Resume')
  const due = isFolded && isOffered ? resumes.get('') : undefined
  return due === undefined ? undefined : { label: 'Resume', due }
}
