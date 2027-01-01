// Starting: why a run does not start or go on, the modes it waits for, and the start itself.

import type { CockpitAsk, CockpitAwaited, CockpitRun } from '../../types'
import { sessionsIn } from './agents.mjs'
import { pieceOf as madeForOf } from './branches.mjs'
import { approvalsOf, baseOf, requestInto } from './landing.mjs'
import { withoutControls } from './meter.mjs'
import { buildingPhases, choicesOf, folderKey, pieceName, parsePlan, partOf, partsAfter, partsBefore, placeOf, settledPhases, worktreeFolder } from './model.mjs'
import type { LandsBy, Plan } from './model.mjs'
import { NUDGE, advance, askedFolder, asideKeyIn, asideRuns, cannotBuild, canStartWords, cannotRun, checkQuestion, mendQuestion, codexWords, countDenials, herePrompt, isCleanStop, isTurnElsewhere, modeRefusal, newRun, newSessionPrompt, oldRunAsk, planAt as planPathAt, plannedSessions, questionPlan, runFrom, sessionWords, standsWords, setAside, startWords, stopWords, takeBack, unknownFiles, withOwnerEdits, withThen, placeSays } from './run.mjs'
import type { Bases, QuestionFacts } from './run.mjs'
import { Refused } from './storage'
import { leftWords } from './view.mjs'
import { putCovered, getSnapshot, getEngine, getRun, getStarts, putStarts, getAwaited, putAwaited, getPlaced, getAside } from './state'
import { approvedAt, changeLanding, landingFile, takeAnswers } from './answers'
import { askRun } from './ask'
import { mainOf, planHome } from './deferred'
import { askNote } from './handoff'
import { PLAN_CHANGED, askedRun, clearConversation, drive, isAskedRun, isSameStop, leaveRun, nextSession, plainStop, sendOrKeep, stoodOf, stopKept, wake } from './judge'
import { firstOf } from './land'
import { NOTHING_AGAINST, landsHere, landsSoFar } from './landself'
import { HOOK_LIST_MS, MINUTE_MS, PATIENT_WAITS, REPO_MS, mem } from './memory'
import { currentRoot, dropOver, dropOverAt, limitsFrom, listPieces, madeAt, oversOf, plansIn, readBranch, readEngine, realOf } from './plans'
import { acted, same } from './project'
import { gitAt } from './remove'
import { ONLY_TERMINAL, resume } from './resume'
import { asDoing, autoRunOf, blockerAt, changeDoing, changeRun, changeRuns, checkedRun, headAt, held, isHeld, isLive, isOnDefault, notify, owe, owed, ownerFilesAt, placed, planAt, planNow, planSoon, readRun, runsAt, runsKeptAt, showRun, tellOwner, uncommittedAt, within } from './run'
import type { AskedRun, Old, PlanAt, Step, Uncommitted, Wish } from './run'
import { pickPlan, setLine, whole } from './seat'
import { isNewWorktree, planText, subsAgain, withBase } from './subs'
import { later } from './waits'
import { isInTurn } from './work'
import { agentsListed, isBackground, keepPick, mainRootOf, recordRefusal } from './worktree'

/** Why a press came to nothing: in the words of what is not kept or not known, where it has any. */
export const whyNot = (error: unknown): string => (error instanceof Refused ? error.message : 'the cockpit could not carry it out. Ask again.')
export const NOT_STARTED_AS = (why: string): string => `Auto run not started: ${why}`
export const NOT_CLEARED = 'the conversation could not be cleared.'
export const TURN_ELSEWHERE = 'Its last session still finishes its turn: go on once that ends.'
/** A line the owner must read: it stays in the transcript, where a toast is gone in seconds. The engine draws `dforge:` ahead of it. */
export function say($: any, text: string): void {
  $.ui.log(text)
  // The whole view stands over the transcript: whoever pressed there reads it there.
  if (whole !== null) void putCovered($, () => String(withoutControls(text))).catch(() => undefined)
}

/** What the owner is told once the step in hand is over: a clear takes along what is said before it. */
export const saidAfter: string[] = []
export function notStarted($: any, why: string): void {
  mem.refusedNow = why
  say($, `Auto run not started: ${why}`)
}
export const NO_CHANGES = 'the uncommitted changes cannot be read, and a run has to know which are yours.'
const ENDED_MEANWHILE = 'you stopped it or went on with it meanwhile.'
const UNREAD = 'the question was not in the words the cockpit reads.'
// What the model reads for a dialog with nobody at the prompt: in a turn of an auto run, and of the landing after it.
export const NOT_ASKED = "dforge: this is an auto run and nobody is at the prompt, so the question was not asked. Take the option you would recommend and write it in the plan's Log as an Owner choice, or defer it as an item, as dforge:handoff's auto-run.md says; then go on."
export const NOT_ASKED_LANDING = 'dforge: the cockpit sent this landing and nobody is at the prompt, so the question was not asked. When the branch cannot land without the answer, land nothing and end with `Not landed: <why>`.'
// What it reads beside a prompt that its owner writes into the run, "go on" aside: on a phone nothing else says that the run waits then.
export const OWNER_WRITES = 'dforge: the owner writes during the auto run: answer them. If your turn ends with the answer, say in it that the auto run waits until they write "go on".'
// What the model reads after the pick: what the cockpit does next, so that it says no more.
export const PICKED = {
  auto: 'dforge: the cockpit starts this auto run once your turn ends, or tells the owner itself why it could not. End the turn now, in one line that says no more than that.',
  new: 'dforge: the cockpit starts the new session once your turn ends, or tells the owner itself why it could not. End the turn now, in one line that says no more than that.',
}
/** What the model reads after an Auto run pick that waits for the mode. */
export const modeContext = (mode: string): string =>
  `dforge: the auto run waits until ${MODE_NAMES[mode] ?? `${mode} mode`} is off; then the cockpit starts it, or tells the owner itself why it could not. A prompt the owner types cancels it. End the turn now, in one line that says no more than that.`
export const OLD_CONTEXT = 'dforge: once your turn ends the cockpit settles with the owner the auto run that this checkout holds, then starts this one or says why not. End the turn now, in one line that says no more than that.'
// A pick of New worktree starts nothing here: the session opened in the worktree asks Build.
export const ELSEWHERE_CONTEXT = "dforge: nothing starts in this session for a new worktree yet: make it as dforge:planning's worktree.md says, steps 1-4, then end the turn with one line that it is made. When the turn ends the cockpit moves this session into it and tells you what comes next; give no line to paste."
// The same for a worktree that no pick asked for, once it is made.
export const MADE_CONTEXT = "dforge: the worktree is made, but this session does not stand in it: a cd takes the shell there and not the session, and the cockpit would not see what is built. Build nothing yet: finish dforge:planning's worktree.md, steps 3 and 4, then end the turn with one line that it is made. When the turn ends the cockpit moves this session into it and tells you what comes next; give no line to paste."
export const BACKGROUND_CONTEXT = "dforge: nothing starts in this session. Unless a part this plan's design says it Depends on has no report (dforge:planning's background.md), make the worktree as worktree.md says, steps 1-4, then end the turn with one line that it is made. When the turn ends the cockpit starts the plan's background session there and tells you what to say; give no line to paste."
export const OTHERS_CONTEXT = "dforge: that plan is another checkout's, so nothing starts here; the owner was told where it starts. Say so in one line and end the turn."
export const MISSED_CONTEXT = 'dforge: the cockpit could not read this pick, so nothing starts; the owner was told how to start it. Say so in one line and end the turn.'
export const MISSED = {
  auto: `Auto run not started: ${UNREAD} Start it with /dforge:cockpit run.`,
  new: `New session not started: ${UNREAD} Type /clear, then ask for the plan to be built.`,
}

/** The owner's word, carried out: a first start, Go on in its two forms, or the attended new session. */
export async function grant($: any, due: Wish, step: Step): Promise<void> {
  // The last turn of a run is still judged after a pick that starts and settles nothing.
  const isOver = () => step.isOver
  const isAuto = 'isAuto' in due && due.isAuto === true
  const refuse = async (why: string): Promise<void> => {
    if (isOver()) return
    if (!isAuto || !('root' in due)) return notStarted($, why)
    // The cockpit's own Go on says why, and the stop is the owner's: nothing tries it again. A run that stands from here on is told as any that stops, not in a line alone that scrolls away; one that they stopped or took on themselves is no news.
    const words = `the auto run did not go on by itself: ${why}`
    say($, words)
    const now = await readRun($, due.root)
    if (now?.auto !== true) return
    await notify($, words, due.root, due.plan)
    const plain = await plainStop($, due.root, now, why)
    if (plain !== null && held !== null) await showRun($, plain)
  }
  if (due.kind === 'nudge') return nudgeRun($, due, step)
  if (due.kind === 'resume') return void (await resume($, due, step))
  if (due.kind === 'handoff') return askNote($, step)
  const lands = landsHere()
  if (lands !== null) return due.kind === 'new' ? say($, `New session not started: ${lands}`) : refuse(lands)
  // A start is for the checkout the session stands in, whatever run it still holds.
  const here = await currentRoot($)
  if (due.kind === 'new') {
    // The path is the model's words until a plan is found at it.
    const plan = await planNow($, here, due.plan)
    const why = plan === null ? `${withoutControls(due.plan)} cannot be read.` : cannotBuild({ ...placed(plan), isClosed: plan.isClosed, blocker: await blockerAt($, here, plan) })
    if (isOver()) return
    if (why !== null) return void say($, `New session not started: ${why}`)
    const session = await clearConversation($)
    if (session === null) return isOver() ? undefined : say($, `New session not started: ${NOT_CLEARED}`)
    // The owner's prompt goes in, whatever becomes of the run's record.
    await leaveRun($, 'cleared').catch(() => undefined)
    return void (await sendOrKeep($, newSessionPrompt(due.plan), isOver))
  }
  if ('isPicked' in due) {
    // A pick in plan mode or dontAsk waits for the mode to change.
    const mode = await permissionMode($)
    if (due.kind === 'start' && due.isPicked && modeRefusal(mode) !== null) return waitForMode($, due, mode!)
    // Nothing that the cockpit starts by itself is written over what cannot be read.
    if (due.follows === true && (await runsKeptAt($, here)).isUnread) return refuse(placeSays('unread'))
    // Only Auto run picked touches the run the checkout holds; any start goes on with the plan's own run set aside, the plan kept to follow a run too.
    const hasAside = asideKeyIn(await runsAt($, here), here, due.plan) !== null
    // One that follows a run by itself has nobody at the prompt to press again.
    const beside = due.kind === 'start' && due.follows !== true ? await besideRefusal($, here, due.plan) : null
    if (isOver()) return
    if (beside !== null) return refuse(beside)
    return due.isPicked || hasAside ? startPicked($, here, due, step) : startRun($, here, due.plan, step, { isFollowing: due.follows === true })
  }

  const at = due.root
  const before = await readRun($, at)
  if (isOver()) return
  if (before === null || before.state !== 'stopped') return refuse('it is no longer stopped.')
  // Ended since the look that found it due: what follows compares with this very reading.
  if (isAuto && before.auto !== true) return refuse(ENDED_MEANWHILE)
  if (!isAskedRun(before, due)) return refuse('the run is no longer the one you were asked about. Ask again.')
  const other = await runElsewhere($, at)
  if (other !== null) return refuse(other)
  if (at !== here) {
    const left: CockpitRun = { ...before, kind: 'moved' }
    if (isHeld(before, at)) {
      await changeRun($, at, now => (now?.state === 'stopped' && isAskedRun(now, due) ? { ...now, kind: 'moved' } : undefined), PATIENT_WAITS, true)
      await showRun($, left)
    }
    return refuse(`${stopWords(left, 0)}.`)
  }
  const plan = await (isAuto ? planSoon($, at, before.plan) : planNow($, at, before.plan))
  if (plan === null) return refuse(`${before.plan} cannot be read.`)
  const over = oversOf([plan])
  if (over.size > 0) {
    // Its line says why; where another session still works on it the run stays, and is told of here.
    if (!(await dropOver($, at, over, { isEnded: true, isPress: !isAuto }))) await refuse(`${over.get(plan.path)!.why}.`)
    return
  }
  const why = standsOf(plan) ?? codexRefusal(at, plan.path, plan.plan)
  if (why !== null) return refuse(why)
  if (isAuto && before.stood !== undefined && before.stood !== stoodOf(plan.text)) {
    acted($, 'strays')
    return refuse(PLAN_CHANGED)
  }
  const mode = modeRefusal(await permissionMode($))
  if (mode !== null) return refuse(mode)
  if (!isHeld(before, at) && isTurnElsewhere(before, await $.clock.now())) return refuse(TURN_ELSEWHERE)
  const changes = await ownerFilesAt($, at, before.plan, [...(before.leftFiles ?? []), ...(due.left ?? [])])
  if (changes === null) return refuse(NO_CHANGES)
  if (isOver()) return
  // Whose the files are is the list's to say, or the owner's: with neither nothing is guessed.
  // Their answer holds against a list that came after the question.
  const isAnswered = due.left !== null
  if (before.leftFiles === undefined && !isAnswered && !isHeld(before, at)) return refuse('its files are no longer as you were asked. Ask again.')
  const answered = isAnswered ? { ...before, leftFiles: due.left! } : before
  const edited = withOwnerEdits(answered, changes, await headAt($, at, null))
  // The plan kept to follow the run stays the owner's to it, uncommitted or not.
  const going = edited.then === undefined ? edited : withThen(edited, edited.then)
  // Today's list and the memory of it go on record together: a commit of the run is held against the second.
  const whose = { ownerFiles: going.ownerFiles, theirs: going.theirs }
  // What a refused clear puts back: with a list in the record Go on would not ask again, so the answer takes its place.
  const undone = before.leftFiles === undefined ? before : answered
  // A hand-off's note says that nothing was left: the files the owner calls the run's are named as the last session's all the same.
  const isUnsure = due.isUnsure === true
  const from: CockpitRun = isUnsure ? { ...going, leftFiles: [], cutFiles: { phase: null, ours: [], unknown: due.left!, isDead: true } } : isAnswered && due.left!.length > 0 ? { ...going, kind: 'closed' } : going
  if (due.kind === 'here') {
    if (!isHeld(before, at)) return
    const run = await changeRun($, at, (now, time) => (now?.state === 'stopped' && isAskedRun(now, due) ? advance({ ...now, ...whose }, { act: 'here' }, time) : undefined), PATIENT_WAITS, true)
    if (!isLive(run)) return
    mem.ended = null
    mem.isResetTold = false
    mem.hasOwnerTyped = false
    mem.leftList = null
    say($, 'the auto run goes on here.')
    await showRun($, run)
    return drive($, herePrompt(before, going.ownerFiles.filter(path => !before.ownerFiles.includes(path))))
  }
  // Clean when its note was written at today's head, nothing is building and only the owner's files are uncommitted.
  const isClean = !isUnsure && (await isCleanAt($, at, plan, from, going.ownerFiles))
  if (isOver()) return
  // Claimed before the clear, so that a second session cannot take it up too; put back when the clear fails.
  const current = await $.session.id()
  let hasClaimed = false
  await changeRun(
    $,
    at,
    (now, time) => {
      hasClaimed = !isOver() && now?.state === 'stopped' && isAskedRun(now, due) && (isHeld(now, at) || !isTurnElsewhere(now, time)) && (!isAuto || isSameStop(now, before))
      return hasClaimed ? { ...undone, ...whose, state: 'running', owner: current, stampedAt: time } : undefined
    },
    PATIENT_WAITS,
    !isAuto,
  )
  if (!hasClaimed || !(await isClaimed($, at, current))) return refuse(isAuto ? ENDED_MEANWHILE : 'it is no longer stopped.')
  const isOn = await nextSession($, isOver, {
    at,
    from,
    note: plan.note,
    join: (_, time, session) => advance(going, isAuto ? { act: 'fresh', isAuto } : { act: 'fresh' }, time, { session }),
    undone,
    putBack: () => undone,
    words: NOT_STARTED_AS,
    isClean,
  })
  if (isOn || !(await unclaim($, at, current, undone))) return
  const kept = await readRun($, at)
  if (held !== null && kept !== null) await showRun($, kept)
  await refuse(NOT_CLEARED)
}

/** Whether the stopped run `from` is clean at Go on: read now, from its note, the head and its plan. */
async function isCleanAt($: any, at: string, plan: PlanAt, from: CockpitRun, ownerFiles: readonly string[]): Promise<boolean> {
  if (plan.note === null) return false
  const [note, head] = await Promise.all([$.fs.read(`${at}/${plan.note}`).catch(() => null), headAt($, at, null)])
  return isCleanStop({ note, head, building: buildingPhases(plan.plan.phases), leftFiles: from.leftFiles, ownerFiles })
}

/** Whether the run on record is the claimer's still, read again after its claim: a session of another profile takes no turns with this one, and may have written in the same moment. */
async function isClaimed($: any, at: string, claimer: string): Promise<boolean> {
  const run = await readRun($, at).catch(() => undefined)
  return run === undefined || run?.owner === claimer
}

/** Takes a claim back after a clear that was refused. False when the disk would not have it: then it is owed, and the owner told. */
async function unclaim($: any, at: string, claimer: string, before: CockpitRun | null): Promise<boolean> {
  try {
    await changeRun($, at, (now, time) => (now?.owner !== claimer ? undefined : before === null ? null : stopKept(now, before, time)), PATIENT_WAITS, true)
    return true
  } catch (error) {
    owe($, at, claimer, await $.clock.now(), () => before)
    if (held !== null && before !== null) await showRun($, before)
    await notStarted($, whyNot(error))
    return false
  }
}

/** The permission mode as settings spell it; undefined where the host serves none. */
export async function permissionMode($: any): Promise<string | undefined> {
  const mode = await $.state.get({ plugin: 'engine', key: 'mode' }).catch(() => null)
  return typeof mode?.value === 'string' ? mode.value : undefined
}

/** What a run's plan built elsewhere answers to a Go on from here; null when it is built here, or cannot be read. */
export const standsOf = (plan: PlanAt | null): string | null => (plan === null ? null : standsWords(placed(plan)))

/** The run this session still builds in the checkout it left for `at`, in the words of a refusal; null for none. */
async function runElsewhere($: any, at: string): Promise<string | null> {
  const other = held === null || held.root === at ? null : await readRun($, held.root)
  return isLive(other) ? `The auto run is on: ${sessionWords(other)}.` : null
}

/** The Run line of a Codex run that the owner was told of here, by its plan: with their next press what they asked for is done all the same. */
const besideTold = new Map<string, number>()
/** How long a session that was named as being at work in a checkout lets the owner's second press go by. */
const BESIDE_MS = 10 * 60_000
/** Why the owner's start waits for a second press, or their Resume that goes into the worktree `at` (`isEntering`): a session of this profile is in the middle of a turn in there. Null for nobody, for one named within ten minutes, and where the list cannot be read. */
export async function besideRefusal($: any, at: string, path: string, isEntering = false): Promise<string | null> {
  const [list, own, now] = await Promise.all([within($, agentsListed($, 0), HOOK_LIST_MS), $.session.id(), $.clock.now()])
  const other = sessionsIn(list ?? [], at).find(one => isInTurn(one, own))
  if (other === undefined) return null
  const key = `${at}\n${path}\n${other.id}`
  const isTold = now - (besideTold.get(key) ?? -Infinity) < BESIDE_MS
  // A Resume may be held back once more, by the note's claim: that press is not to name this session anew.
  if (!isTold) besideTold.set(key, now)
  else if (!isEntering) besideTold.delete(key)
  if (isTold) return null
  return isEntering ? `session ${other.id} is at work in the worktree this goes into, and both would change its files. Press Resume again to go in beside it.` : placeSays('atWork', other.id)
}

const codexTold = new Map<string, string>()

/** Why a press on a plan does nothing beside an auto run of it in Codex, the first time that its Run line is met; null after that, and with no such line. */
export function codexRefusal(at: string, path: string, { codexRun }: Plan, isResume = false): string | null {
  const key = `${at}/${path}`
  if (codexRun === null || codexTold.get(key) === codexRun) return null
  codexTold.set(key, codexRun)
  return codexWords(codexRun, isResume)
}

/** The same for the plan at `path` in the checkout at `at`, read now. */
export async function codexAt($: any, at: string, path: string, isResume = false): Promise<string | null> {
  const plan = await planText($, `${at}/${path}`)
  return plan === null ? null : codexRefusal(at, path, plan, isResume)
}

/**
 * The parts of its design that a plan nobody has begun depends on and that have
 * no report yet, by their names: a part builds on what those left. A report lies
 * here, where parts were built one after another in one checkout, beside the
 * main checkout's copy of the plan, or in the worktree which a copy names. One
 * whose owner closed it, or that landed, is waited for no more, and a design
 * that cannot be read holds nothing up.
 */
async function partsAwaited($: any, at: string, plan: PlanAt): Promise<CockpitAwaited[]> {
  if (settledPhases(plan.plan.phases).length > 0) return []
  const main = await mainRootOf($, at)
  const roots = [...new Set([await planHome($, at, main), main, at])]
  const parents = await parentsOf($, at, plan)
  if (parents.length === 0) return []
  const copy = await $.vcs.detect({ path: main }).catch(() => null)
  const on = plan.plan.from === null ? ((await readBranch($, at)) ?? null) : null
  const made = await madeAt($, at)
  const base = on === null || madeForOf(on, made) !== null ? baseOf(await withBase($, main, plan.plan, made), made, copy) : on
  const awaited = await Promise.all(
    parents.map(async ({ label, path, copies }): Promise<CockpitAwaited[]> => {
      if (path === null) return [label]
      const landed = copies.find(one => one.landed !== null)
      if (landed !== undefined) {
        // Landed in another branch than this part's, its code is here only once that one has the commit too.
        const into = landed.from === null ? null : (requestInto(landed.pullRequest) ?? baseOf(await withBase($, main, landed, made), made, copy))
        const commit = /\b(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b|\b\d{7,40}\b/.exec(landed.landed ?? '')?.[0]
        if (into === null || base === null || into === base || commit === undefined) return []
        // Nor for one whose own branch was made from its parent's: that has the code already.
        const { from, branch, stackedOn } = plan.plan
        if (path !== null && [madeForOf(from?.branch, made), stackedOn].includes(pieceName(path))) return []
        const lacks = async (one: string) => (await gitAt($, main, ['merge-base', '--is-ancestor', commit, `refs/heads/${one}`])).exitCode === 1
        return (await lacks(base)) && (branch === null || (await lacks(branch))) ? [{ label, landedIn: into }] : []
      }
      if (copies.some(one => one.closed !== null)) return []
      const places = [...new Set([...roots, ...copies.flatMap(({ worktree }) => (worktree === null ? [] : [worktreeFolder({ worktree }, main)]))])]
      const has = await Promise.all(places.map(place => $.fs.exists(`${place}/${placeOf(path).report}`).catch(() => true)))
      return has.includes(true) ? [] : [label]
    }),
  )
  return awaited.flat()
}

/** The parts of its design that a plan depends on, each with the plan it has where this one was made, in the main checkout and in the one at `at`; none for a plan that is no part. */
async function parentsOf($: any, at: string, { plan, text }: Pick<PlanAt, 'plan' | 'text'>): Promise<{ label: string; path: string | null; copies: Plan[] }[]> {
  const own = plan.isPart ? partOf(text) : null
  if (own === null || own.ids.length === 0) return []
  const main = await mainRootOf($, at)
  // The roadmap where the plan was made knows its parts; a worktree made for the plan has a copy from that day.
  const roots = [...new Set([await planHome($, at, main), main, at])]
  const design = await firstIn($, roots, own.design)
  return Promise.all(
    partsBefore(design, own.ids).map(async ({ label, folder }) => {
      if (folder === null) return { label, path: null, copies: [] }
      const path = `${folder}/plan.md`
      const copies = await Promise.all(roots.map(root => $.fs.read(`${root}/${path}`).then(parsePlan, () => null)))
      return { label, path, copies: copies.filter((copy): copy is Plan => copy !== null) }
    }),
  )
}

/** The file at `path` as the first of these checkouts has it that has one; empty for none. */
async function firstIn($: any, roots: readonly string[], path: string): Promise<string> {
  for (const root of roots) {
    const text = await $.fs.read(`${root}/${path}`).catch(() => '')
    if (text !== '') return text
  }
  return ''
}

/** Whether nobody has begun, ended or given up a plan that its owner approved. */
const isUnbegun = ({ plan, isClosed, hasReport }: PlanAt): boolean =>
  plan.approved !== null && !isClosed && plan.landed === null && plan.branch === null && !hasReport && settledPhases(plan.phases).length === 0 && buildingPhases(plan.phases).length === 0

/**
 * The parts of its design that can start now that the plan at `path`, built at
 * `at`, has landed, each with the line that starts it, where that plan was made;
 * empty for none. `next`: the plans that the cockpit builds or starts by itself after it.
 */
async function freedBy($: any, at: string, mainRoot: string, path: string, next: (string | null)[]): Promise<string> {
  // The folder of a worktree may have gone with the landing.
  const made = await planHome($, at, mainRoot)
  const home = (await $.fs.exists(`${made}/${path}`)) ? made : mainRoot
  const own = partOf(await $.fs.read(`${home}/${path}`))
  if (own === null || own.ids.length === 0) return ''
  const behind = partsAfter(await firstIn($, [...new Set([home, mainRoot, at])], own.design), own.ids).map(({ label, folder }) => ({ label, path: `${folder}/plan.md` }))
  const isFree = async (one: string): Promise<boolean> => {
    const plan = next.includes(one) ? null : await planAt($, home, one)
    return plan !== null && isUnbegun(plan) && (await partsAwaited($, home, plan)).length === 0
  }
  const free = await Promise.all(behind.map(one => isFree(one.path)))
  const isHere = folderKey(await currentRoot($)) === folderKey(home)
  return canStartWords(behind.filter((_, index) => free[index]).map(one => (isHere ? one : { ...one, path: `${home}/${one.path}` })))
}

/** The same for the one who tells the owner of that landing: empty too where another session, or an earlier look, has said it, which the plan's own file knows, and where that file cannot be read or written. */
export async function sayFreed($: any, at: string, mainRoot: string, path: string, next: (string | null)[]): Promise<string> {
  try {
    const words = await freedBy($, at, mainRoot, path, next)
    if (words === '') return ''
    let isOurs = false
    await changeLanding($, await landingFile($, mainRoot, pieceName(path)), one => {
      isOurs = one !== null && one.freed !== true
      return isOurs ? { ...one!, freed: true } : undefined
    })
    return isOurs ? words : ''
  } catch {
    return ''
  }
}

let awaitedReadAt = 0
let awaitedReadOf: string | null = null
/** What the part on show waits for, to stand beside its Auto run: at once for another plan, else each REPO_MS, for the report of the other part changes nothing in the folders that readFiles compares. */
export async function readAwaited($: any, isForced = false): Promise<void> {
  const [snapshot, shownRun, asides, now] = await Promise.all([getSnapshot($), getRun($), getAside($), $.clock.now()])
  const shown = snapshot?.shown ?? null
  const path = shown?.plan?.isPart && autoRunOf(shownRun, shown, asides) === 'offer' ? shown.path : null
  if (!isForced && path === awaitedReadOf && (path === null || now - awaitedReadAt < REPO_MS)) return
  awaitedReadAt = now
  awaitedReadOf = path
  const at = await currentRoot($)
  const plan = path === null ? null : await planNow($, at, path)
  const value = path === null || plan === null ? null : { path, parts: await partsAwaited($, at, plan) }
  if (awaitedReadOf === path && !same(await getAwaited($), value)) await putAwaited($, () => value)
}

/** Why no run can start on a plan here, the permission mode aside; null when one can. */
export async function refusalOf($: any, at: string, path: string, plan: PlanAt | null, isSetAside = false): Promise<string | null> {
  if (plan === null) return `${path} cannot be read.`
  const other = await runElsewhere($, at)
  if (other !== null) return other
  // The run the owner sets aside stands in no way.
  const run = isSetAside ? null : await readRun($, at)
  if (isLive(run)) return isHeld(run, at) ? `The auto run is on: ${sessionWords(run)}.` : ON_ELSEWHERE
  if (run?.state === 'stopped') return `The auto run of ${run.plan} is stopped: go on with it or dismiss it first.`
  const facts = { ...placed(plan), isTerminal: mem.isTerminal, phasesUnread: plan.plan.phasesUnread, approved: plan.plan.approved, isClosed: plan.isClosed, hasReport: plan.hasReport, blocker: await blockerAt($, at, plan), waitsFor: await partsAwaited($, at, plan) }
  // While Codex has the plan its phase in hand is not half built: the line is told ahead of that.
  return cannotRun({ ...facts, building: [] }) ?? codexRefusal(at, path, plan.plan) ?? cannotRun({ ...facts, building: buildingPhases(plan.plan.phases) })
}

/** What a start dialog takes before its owner sees it: the deny that sends it back, counted for its plan, or the dialog put right; null when it goes to them as it is. */
export async function sendBack($: any, e: unknown): Promise<{ deny: string } | { mended: any } | null> {
  const path = questionPlan(e)
  if (path === null) return null
  const folder = await otherFolder($, e)
  // A plan of another checkout is not looked for here, where one of the same name may stand.
  const facts = folder === null ? await questionFacts($, path) : { ...NOT_HERE, folder }
  if (facts === null) return null
  if (folder === null && (e as any).questions.some((one: any) => one.header === 'Landing')) facts.bases = await basesOf($, path)
  const mended = mendQuestion(e, facts)
  const sent = mended === null ? checkQuestion(e, facts, mem.denials[path] ?? 0) : null
  mem.denials = countDenials(mem.denials, path, sent !== null)
  return mended === null ? sent : { mended }
}

/** The default branch as an option names it: the engine's, else the one of main and master that is here; undefined for none and for both. */
async function defaultNamed($: any, at: string, copy: any): Promise<string | undefined> {
  if (copy.defaultBranch) return copy.defaultBranch
  if (isOnDefault(copy)) return copy.branch
  const ran = await gitAt($, at, ['for-each-ref', '--format=%(refname:short)', 'refs/heads/main', 'refs/heads/master'])
  const names = ran.exitCode === 0 ? String(ran.stdout).split(/\r?\n/).filter(Boolean) : []
  return names.length === 1 ? names[0] : undefined
}

/** Whether the remote has a branch of this name, as last fetched. */
async function isOnRemote($: any, at: string, branch: string): Promise<boolean> {
  const ref = `refs/remotes/origin/${branch}`
  const ran = await gitAt($, at, ['for-each-ref', '--format=%(refname)', ref])
  return ran.exitCode === 0 && String(ran.stdout).split(/\r?\n/).includes(ref)
}

/** The branch a pull request goes to: the plan's `base` where the remote has it, else the default one. */
export async function requestTo($: any, at: string, base: string, copy: any): Promise<string> {
  return !copy?.defaultBranch || base === copy.defaultBranch || (await isOnRemote($, at, base)) ? base : copy.defaultBranch
}

/** The branch a plan's own one lands in, by a merge or a pull request; null where it is not known. */
export async function landsIn($: any, at: string, plan: Plan | null, copy: any, by: LandsBy | null, on: string | null = null): Promise<string | null> {
  const made = await madeAt($, at)
  const base = baseOf(await withBase($, await mainOf($, at), plan, made), made, copy, on)
  return base === null || by !== 'pull request' ? base : requestTo($, at, base, copy)
}

/** The branches that a start dialog's landings go to, for the plan at `path`, by where it is built. */
async function basesOf($: any, path: string): Promise<Bases | undefined> {
  const at = await currentRoot($)
  const [copy, plan] = await Promise.all([$.vcs.detect({ path: at }).catch(() => null), planNow($, at, path)])
  if (copy === null || plan === null) return undefined
  const usual = await defaultNamed($, at, copy)
  const on: string | null = copy.branch ?? null
  // Stacked on a part that is built and has not landed, it goes where that one does.
  const parents = (await parentsOf($, at, plan)).flatMap(({ copies }) => (copies.some(copy => copy.landed !== null) ? [] : copies.flatMap(copy => (copy.stackedOn !== null ? [] : (copy.from?.branch ?? [])))))
  const known = await madeAt($, at, 0)
  const stacked = parents.find(branch => madeForOf(branch, known) === null)
  const made = stacked ?? (on === null || madeForOf(on, known) !== null ? usual : on)
  return {
    here: usual !== undefined && on === usual ? null : usual,
    made,
    hereOnRemote: usual !== undefined && on === usual ? null : usual,
    madeOnRemote: made === undefined ? undefined : await requestTo($, at, made, copy),
  }
}

const NOT_HERE: QuestionFacts = { path: '', stands: 'here', worktree: null, branch: null, approved: '', isClosed: false, hasReport: false, building: [], blocker: null, liveElsewhere: null, aside: false, isLinked: false }

/** The plan of this checkout by its folder's name, with its date or, where only one has it, without; null for none. */
export async function planNamed($: any, name: string): Promise<string | null> {
  const at = await currentRoot($)
  const { found } = await plansIn($, at, (await listPieces($, at, true)).listings)
  const paths = found.map(one => one.path)
  const by = (of: (path: string) => string) => paths.filter(path => of(path).toLowerCase() === name.toLowerCase())
  return [by(pieceName), by(path => pieceName(path).replace(/^\d{4}-\d\d-\d\d(?:-\d{4})?-/, ''))].find(list => list.length === 1)?.[0] ?? null
}

/** A plan by its path as it was written, and the folder of the other checkout it belongs to, null for this one's, by a link too; null for no plan's path. */
export async function planHere($: any, written: string): Promise<{ plan: string; folder: string | null } | null> {
  const at = await currentRoot($)
  const found = planPathAt(written, at)
  if (found === null || found.folder === null) return found
  return folderKey(await realOf($, found.folder)) === folderKey(at) ? { ...found, folder: null } : found
}

/** The other checkout whose plan a start dialog names; null for this one's. */
export async function otherFolder($: any, e: unknown): Promise<string | null> {
  const folder = askedFolder(e)
  return folder === null ? null : ((await planHere($, `${folder}/${questionPlan(e)}`))?.folder ?? null)
}

/** What the checkout tells of a plan a start dialog names; null when the plan cannot be read, which the start then says. */
async function questionFacts($: any, path: string): Promise<QuestionFacts | null> {
  const here = await currentRoot($)
  const plan = await planNow($, here, path)
  if (plan === null) return null
  const [copy, blocker, run, runs, waitsFor] = await Promise.all([$.vcs.detect({ path: here }).catch(() => null), blockerAt($, here, plan), readRun($, here), runsAt($, here), partsAwaited($, here, plan)])
  const liveElsewhere = isLive(run) && !isHeld(run, here) ? ((await planNow($, here, run.plan))?.plan.title ?? run.plan) : null
  const isLinked = typeof copy?.mainRoot === 'string' && typeof copy?.root === 'string' && folderKey(copy.mainRoot) !== folderKey(copy.root)
  return {
    ...placed(plan),
    approved: plan.plan.approved,
    isClosed: plan.isClosed,
    hasReport: plan.hasReport,
    building: buildingPhases(plan.plan.phases),
    phasesUnread: plan.plan.phasesUnread,
    blocker,
    liveElsewhere,
    // Its own stopped run, or one set aside: a pick goes on with it, half-built phases and all.
    aside: (run?.state === 'stopped' && run.plan === path) || Object.hasOwn(asideRuns(runs, here), path),
    isLinked,
    // A design's part: its Where has Background first.
    isPart: plan.plan.isPart,
    place: plan.plan.place,
    // Asked of every plan in Git, but one that is begun or stands in the worktree made for it.
    needsPlace: copy !== null && plan.plan.hasLandsBy === true && !plan.plan.marked && plan.plan.worktree === null && !(await getPlaced($)).includes(path),
    canPush: Boolean(copy?.remote),
    waitsFor,
  }
}

async function startRun($: any, at: string, path: string, step: Step, { old, isFollowing = false }: { old?: Old; isFollowing?: boolean } = {}): Promise<void> {
  const isOver = () => step.isOver
  const plan = await planNow($, at, path)
  const why = (await refusalOf($, at, path, plan, old !== undefined)) ?? modeRefusal(await permissionMode($))
  if (isOver()) return
  if (plan === null || why !== null) return void notStarted($, why ?? '')
  const [head, changes, current] = await Promise.all([headAt($, at, null), uncommittedAt($, at, path), $.session.id()])
  if (isOver()) return
  if (changes === null) return void notStarted($, NO_CHANGES)
  const { files: ownerFiles, conflicts } = changes
  // Git lets nobody switch or commit files by name until then, and the merge is the owner's.
  if (conflicts.length > 0) return void notStarted($, `${firstOf(conflicts)} ${conflicts.length === 1 ? 'has' : 'have'} conflicts of a merge that is not finished. Finish it or abort it first.`)
  const lost = await takeAnswers($, at, path, { isFirst: true }).catch(() => null)
  if (lost !== null) saidAfter.push(lost)
  const planned = plannedSessions(plan.plan)
  const isNew = await isNewWorktree($, at, path, plan.plan)
  if (isOver()) return
  const make = (owner: string, now: number) => newRun({ plan: path, owner, now, planned, phasesDone: plan.phasesDone, head, ownerFiles, isNewWorktree: isNew })
  // Claimed before the clear: two sessions that start at once make one run.
  let hasClaimed = false
  let claimed = null as CockpitRun | null
  if (old === undefined) {
    claimed = await changeRun(
      $,
      at,
      (now, time) => {
        hasClaimed = !isOver() && (now === null || now.state === 'finished')
        return hasClaimed ? make(current, time) : undefined
      },
      PATIENT_WAITS,
      true,
    )
  } else {
    // The old record goes aside whole, and the new run claims the checkout, in one write.
    let isTurnOn = false
    let then: string | undefined
    hasClaimed = await changeRuns(
      $,
      at,
      (runs, time) => {
        const now = checkedRun(runs[at], at, time)
        if (isOver() || owed.has(at) || !isOldOne(now, old, at) || asideKeyIn(runs, at, old.plan) !== null) return undefined
        then = now.then
        // Its last turn still runs in its own session: that turn's files would be counted as yours (as Go on waits).
        isTurnOn = isTurnOnElsewhere(now, at, time)
        if (isTurnOn) return undefined
        claimed = make(current, time)
        return setAside({ ...runs, [at]: isLive(now) ? advance(now, { act: 'stop', kind: 'owner' }, time) : now }, at, claimed, head)
      },
      PATIENT_WAITS,
      true,
    )
    if (isOver()) return
    if (isTurnOn) return void notStarted($, OLD_TURN_ON)
    if (hasClaimed && !(await isClaimed($, at, current))) return void notStarted($, ON_ELSEWHERE)
    if (!hasClaimed) return void $.ui.log(`the auto run of "${titleOf(plan.plan.title)}" was not started: the run this checkout held went on or changed meanwhile, so nothing was set aside.`)
    $.ui.log(`the auto run of "${titleOf(old.title)}" was set aside; the auto run of "${titleOf(plan.plan.title)}" starts.${noLongerFollows(then, path)}`)
  }
  if (isOver()) return
  if (!hasClaimed || claimed === null || !(await isClaimed($, at, current))) return void notStarted($, ON_ELSEWHERE)
  // The owner starts this one, and has seen what was said in a run that is over. Where it follows that run by itself its clear may take along what nobody has read.
  if (!mem.isRunOn && !isFollowing) subsAgain.length = 0
  const isOn = await nextSession($, isOver, {
    at,
    from: claimed,
    note: plan.note,
    join: (_, time, session) => make(session, time),
    putBack: () => null,
    words: NOT_STARTED_AS,
  })
  if (isOn) return sayStart($, at, path, plan.plan).catch(() => undefined)
  // A refused clear leaves the checkout as it was: the old record back in its place.
  if (await (old === undefined ? unclaim($, at, current, null) : putBackAside($, at, current, old.plan))) await notStarted($, NOT_CLEARED)
}

/** What a run goes by that has just started, once in its transcript; nothing for one that was stopped as it did. */
async function sayStart($: any, at: string, path: string, plan: Plan): Promise<void> {
  if (held?.root !== at || held.plan !== path) return
  // The first prompt of a session: no request of its own has named the model yet.
  await readEngine($).catch(() => undefined)
  const [approvals, { not: against, late }, engine, figures] = await Promise.all([approvedAt($, at, path).catch(() => null), landsSoFar($, at, path, plan), getEngine($), $.session.usage().catch(() => null)])
  const week = limitsFrom(figures).find(one => one.kind === 'seven_day')?.percent ?? null
  acted($, 'waits')
  say($, startWords({ approvals, landsBy: plan.landsBy, against, late, model: engine?.model ?? null, effort: engine?.effort ?? null, week }))
}

const ON_ELSEWHERE = 'A run is on in another session.'
export const titleOf = (title: string): string => String(withoutControls(title))
export type StartWish = Extract<Wish, { kind: 'start' | 'new' }>

/** Whether a stopped run's last turn still runs in another session, as Go on asks it for TURN_ELSEWHERE. */
export const isTurnOnElsewhere = (run: CockpitRun, at: string, now: number): boolean => !isHeld(run, at) && isTurnElsewhere(run, now)
/** The words for a plan kept to follow a run that is set aside, and so follows it no more; none when it is the plan that starts. */
export const noLongerFollows = (then: string | undefined, starts: string): string => (then === undefined || then === starts ? '' : ` ${then} no longer follows it.`)
const OLD_TURN_ON = placeSays('turnOn')

/** Whether `run` is still the record the owner settled: its plan, session and count, stopped, or live in this session. */
function isOldOne(run: CockpitRun | null, old: AskedRun, at: string): run is CockpitRun {
  return isAskedRun(run, old) && (run.state === 'stopped' || (isLive(run) && isHeld(run, at)))
}

/** Whether a pick would be settled with the owner first: Auto run for this checkout, which holds a run of another plan, stopped or live here. */
export async function holdsOld($: any, picked: { pick: string; plan: string }): Promise<boolean> {
  if (picked.pick !== 'auto') return false
  const at = await currentRoot($)
  const run = await readRun($, at)
  if (run === null || run.plan === picked.plan || !(run.state === 'stopped' || (isLive(run) && isHeld(run, at)))) return false
  // A stopped one that is over goes with no question.
  const old = run.state === 'stopped' ? await planAt($, at, run.plan) : null
  return old === null || oversOf([old]).size === 0
}

/**
 * Auto run picked for this checkout: the plan's own stopped run, or the one
 * set aside, goes on; a run of another plan, stopped or live here, is settled
 * with the owner first, and one whose plan is over goes with no question.
 */
async function startPicked($: any, at: string, due: StartWish, step: Step): Promise<void> {
  const isOver = () => step.isOver
  // Whatever it would start or take up here, the run this session holds in another checkout would be left with nobody to judge it.
  const other = await runElsewhere($, at)
  if (isOver()) return
  if (other !== null) return void notStarted($, other)
  if (due.old !== undefined) return settleOld($, at, due, due.old, step)
  await dropOverAt($, at, { isEnded: true, starts: due.plan })
  const [run, runs] = [await readRun($, at), await runsAt($, at)]
  if (isOver()) return
  if (run?.state === 'stopped' && run.plan === due.plan) return goOnWith($, at, run, step)
  if (run !== null && run.plan !== due.plan && (run.state === 'stopped' || (isLive(run) && isHeld(run, at)))) {
    const old = await planNow($, at, run.plan)
    if (isOver()) return
    return askAboutOld($, at, due, run, old)
  }
  if (Object.hasOwn(asideRuns(runs, at), due.plan)) return takeUp($, at, due.plan, null, step)
  return startRun($, at, due.plan, step, { isFollowing: due.follows === true })
}

/** Whether the cockpit's question about the checkout's run stands open. */
export let isAskingOld = false

/** How many uncommitted files are the old run's own: the new plan's folder and the owner's files left out. */
async function oldFiles($: any, at: string, run: CockpitRun, plan: string): Promise<number> {
  const files = await ownerFilesAt($, at, plan, run.leftFiles ?? [])
  if (files === null) return 0
  const isUnder = (path: string, list: readonly string[]) => list.some(one => one === path || (one.endsWith('/') && path.startsWith(one)))
  return files.filter(path => (run.leftFiles === undefined ? !isUnder(path, run.ownerFiles) : isUnder(path, run.leftFiles))).length
}

/**
 * Asks the owner what becomes of the checkout's run, once the turn is over
 * (Owner choice 2): the question is the cockpit's own and stays open until it
 * is answered or dismissed, outside any step. The answer comes back as a wish.
 */
async function askAboutOld($: any, at: string, due: StartWish, run: CockpitRun, old: PlanAt | null): Promise<void> {
  if (isAskingOld) return
  isAskingOld = true
  try {
    const [files, plan] = await Promise.all([oldFiles($, at, run, due.plan), planNow($, at, due.plan)])
    const newTitle = plan === null ? due.plan : titleOf(plan.plan.title)
    const oldTitle = old === null ? null : old.plan.title
    const { question, options } = oldRunAsk(run, oldTitle, newTitle, await $.clock.now(), files)
    void (async () => {
      let answer: string | null = null
      try {
        answer = await $.ui.ask(question, { options, header: 'Auto run' })
      } catch {
        // Dismissed: nothing starts.
      } finally {
        isAskingOld = false
      }
      const act = answer === 'Set it aside' ? 'aside' : answer === 'Go on with it first' ? 'first' : null
      if (act === null) return void $.ui.log(`the auto run of "${newTitle}" was not started: ${answer === null ? 'the question about the run this checkout holds was closed' : 'you picked Not now'}.`)
      mem.wish = { ...due, old: { ...askedRun(run), title: oldTitle ?? run.plan, act } }
      wake($)
    })()
  } catch (error) {
    isAskingOld = false
    throw error
  }
}

/** The owner's answer about the checkout's run, carried out: set aside for the new plan, or gone on with first and the new plan kept to follow it. */
async function settleOld($: any, at: string, due: StartWish, old: Old, step: Step): Promise<void> {
  const isOver = () => step.isOver
  if (old.act === 'aside') {
    // The new plan has a run set aside itself: the two change places, and it goes on.
    if (Object.hasOwn(asideRuns(await runsAt($, at), at), due.plan)) return takeUp($, at, due.plan, old, step)
    return startRun($, at, due.plan, step, { old, isFollowing: due.follows === true })
  }
  let isKept = false
  const run = await changeRun(
    $,
    at,
    now => {
      isKept = !isOver() && isOldOne(now, old, at)
      return isKept ? withThen(now!, due.plan) : undefined
    },
    PATIENT_WAITS,
    true,
  )
  if (isOver()) return
  if (!isKept || run === null) return void $.ui.log(`the auto run of ${due.plan} was not started: the run this checkout holds went on or changed meanwhile.`)
  $.ui.log(`the auto run of "${titleOf(old.title)}" goes on first; the auto run of ${due.plan} starts by itself once it finishes.`)
  if (isLive(run)) return nudgeRun($, { root: at, owner: run.owner }, step, true)
  return goOnWith($, at, run, step)
}

/** The run of `plan` set aside comes back to the checkout and goes on; `old`, when the owner set the checkout's run aside for it, goes aside in its place. */
async function takeUp($: any, at: string, plan: string, old: Old | null, step: Step): Promise<void> {
  const isOver = () => step.isOver
  let back = null as CockpitRun | null
  let isTurnOn = false
  let then: string | undefined
  const head = await headAt($, at, null)
  if (isOver()) return
  const isTaken = await changeRuns(
    $,
    at,
    (runs, time) => {
      const now = checkedRun(runs[at], at, time)
      const isFree = old === null ? now === null || now.state === 'finished' : isOldOne(now, old, at) && asideKeyIn(runs, at, old.plan) === null
      const record = runFrom(runs[asideKeyIn(runs, at, plan) ?? ''], 0)
      if (isOver() || owed.has(at) || !isFree || record === null) return undefined
      isTurnOn = old !== null && isTurnOnElsewhere(now!, at, time)
      if (isTurnOn) return undefined
      then = old === null ? undefined : now?.then
      back = record
      const base = old === null || now === null ? runs : setAside({ ...runs, [at]: isLive(now) ? advance(now, { act: 'stop', kind: 'owner' }, time) : now }, at, record, head)
      return takeBack(base, at, plan, head) ?? undefined
    },
    PATIENT_WAITS,
    true,
  )
  if (isOver()) return
  if (isTurnOn) return void notStarted($, OLD_TURN_ON)
  if (!isTaken || back === null) return void $.ui.log(`the auto run of ${plan} was not taken up: the run this checkout holds went on or changed meanwhile.`)
  if (old !== null) $.ui.log(`the auto run of "${titleOf(old.title)}" was set aside; the auto run of ${plan}, set aside before, goes on.${noLongerFollows(then, plan)}`)
  return goOnWith($, at, back, step)
}

/**
 * A stopped run goes on in a fresh session, as Go on does: when its files were
 * never listed and some stand there, the pane asks whose they are first. In a
 * background session nobody sees a question: its first prompt has them as not
 * known whose, and says how to tell the run's from the owner's.
 */
async function goOnWith($: any, at: string, run: CockpitRun, step: Step): Promise<void> {
  const goes = (left: string[] | null, more: { isUnsure?: true } = {}) => grant($, { kind: 'fresh', root: at, left, ...more, ...askedRun(run) }, step)
  if (run.leftFiles !== undefined || isHeld(run, at)) return goes(null)
  const open = await uncommittedAt($, at, run.plan)
  const unknown = open === null ? null : unknownFiles(run, open.files)
  if (step.isOver) return
  if (unknown?.length === 0) return goes([])
  if (unknown !== null && (await isBackground($))) return goes(unknown, { isUnsure: true })
  const said = await askRun($)
  $.ui.log(said === OPENED ? `the auto run of ${run.plan} goes on once you say in the cockpit whose its uncommitted files are.` : said)
}

/** Puts the record set aside back after a start that did not happen; false when the disk would not have it, and the owner is told. */
async function putBackAside($: any, at: string, claimer: string, plan: string): Promise<boolean> {
  try {
    await changeRuns($, at, runs => ((runs[at] as CockpitRun | undefined)?.owner === claimer ? (takeBack(runs, at, plan) ?? undefined) : undefined), PATIENT_WAITS, true)
    return true
  } catch (error) {
    await notStarted($, whyNot(error))
    return false
  }
}

/** The run that waits for its owner goes on: the nudge their Go on sends; `isAny` nudges a live run whatever it does. */
async function nudgeRun($: any, due: { root: string; owner: string }, step: Step, isAny = false): Promise<void> {
  const isOver = () => step.isOver
  let isNudged = false
  const run = await changeRun(
    $,
    due.root,
    (now, time) => {
      isNudged = !isOver() && isLive(now) && now.owner === due.owner && isHeld(now, due.root) && (isAny || now.waitingFor === 'you')
      return isNudged ? advance(now!, { act: 'nudge' }, time) : undefined
    },
    PATIENT_WAITS,
    true,
  )
  if (!isNudged || !isLive(run) || isOver()) return
  mem.ended = null
  mem.hasOwnerTyped = false
  await showRun($, run)
  await drive($, NUDGE, isOver)
}

const MODE_NAMES: Record<string, string> = { plan: 'plan mode', dontAsk: 'dontAsk mode' }
const MODE_MS = 5000

async function waitForMode($: any, due: StartWish, mode: string): Promise<void> {
  const plan = await planNow($, await currentRoot($), due.plan)
  mem.modeWait?.look.cancel()
  mem.modeWait = { due, title: plan === null ? due.plan : titleOf(plan.plan.title), look: $.clock.every(MODE_MS, () => void modeChanged($).catch(() => undefined)) }
  await keepPick($, { kind: 'start', plan: due.plan }).catch(() => undefined)
  await tellMode($, due.plan, mode)
  say($, `the auto run of "${mem.modeWait.title}" starts once ${MODE_NAMES[mode] ?? `${mode} mode`} is off; a prompt you type cancels it.`)
}

/** What the start waits for, in the line under the prompt and in Plans. */
async function tellMode($: any, plan: string, mode: string): Promise<void> {
  const name = MODE_NAMES[mode] ?? `${mode} mode`
  setLine($, `auto run starts once ${name} is off · type to cancel`)
  const value = { plan, mode: name }
  if (!same(await getStarts($), value)) await putStarts($, () => value)
}

/** The mode changed, or the look came round: a mode that allows a run lets the waiting pick go. */
export async function modeChanged($: any): Promise<void> {
  if (mem.modeWait === null) return
  const mode = await permissionMode($)
  if (modeRefusal(mode) !== null) return tellMode($, mem.modeWait.due.plan, mode!)
  const { due } = mem.modeWait
  endModeWait($)
  mem.wish = due
  wake($)
}

/** The waiting pick goes: the line under the prompt is the run's again, or none. */
function endModeWait($: any): void {
  if (mem.modeWait === null) return
  mem.modeWait.look.cancel()
  mem.modeWait = null
  setLine($, undefined)
  later($, async () => {
    await putStarts($, now => (mem.modeWait === null ? null : now))
    if (mem.modeWait === null && mem.wish === null) await keepPick($, null)
    const run = held === null ? null : await readRun($, held.root)
    if (run !== null && held !== null && isHeld(run, held.root)) await showRun($, run)
  })
}

/** A typed prompt, an interrupted turn, your Stop or a conversation that is left drops the waiting pick. */
export function dropModeWait($: any, why: string): void {
  if (mem.modeWait === null) return
  const { title } = mem.modeWait
  endModeWait($)
  say($, `the waiting auto run of "${title}" was dropped: ${why}.`)
}

/** The session's state moved: a run waits on its owner, or goes on. */
export async function heardState($: any): Promise<void> {
  if (held === null) return
  const { root: at, owner } = held
  mem.waitTimer?.cancel()
  mem.waitTimer = null
  // Told by what the session does, whatever the disk takes of it.
  if (mem.doing.status === 'waiting') mem.waitTimer = $.clock.after(MINUTE_MS, () => void tellWaiting($, at, owner).catch(() => undefined))
  // `doing` is read as the record is written: an older state never lands after a newer one.
  const run = await changeDoing($, at, (now, time) => (isLive(now) && now.owner === owner ? asDoing(now, time) : undefined))
  if (isLive(run) && run.owner === owner && held?.owner === owner) await showRun($, run)
}

/** The run has waited on its owner for a minute. */
async function tellWaiting($: any, at: string, owner: string): Promise<void> {
  mem.waitTimer = null
  const run = await readRun($, at)
  if (held?.owner !== owner || mem.doing.status !== 'waiting' || !isLive(run) || run.owner !== owner) return
  await tellOwner($, await showRun($, asDoing(run, await $.clock.now()) ?? run), at, run.plan)
}

export const OPENED = 'Cockpit opened.'
export const CLOSED = 'Cockpit closed.'

/** The question about a plan: a first start, or how the stopped `run` goes on; `open`: the uncommitted files that its session gave no list of. */
export async function askAbout($: any, at: string, path: string, plan: PlanAt | null, run: CockpitRun | null, ways: CockpitAsk['ways'], open: Uncommitted | null = null): Promise<CockpitAsk> {
  const [copy, status, mode] = await Promise.all([$.vcs.detect({ path: at }).catch(() => null), $.vcs.status({ path: at }).catch(() => null), permissionMode($)])
  const soFar = run === null && plan !== null ? await landsSoFar($, at, path, plan.plan) : NOTHING_AGAINST
  return {
    plan: path,
    root: at,
    title: plan?.plan.title ?? path,
    left: plan === null ? null : leftWords(plan.plan),
    branch: copy?.branch ?? null,
    revision: copy?.revision ?? null,
    changes: Array.isArray(status?.changes) ? status.changes.length : null,
    mode: mode ?? null,
    refused: modeRefusal(mode),
    ways,
    kind: run?.kind ?? null,
    ...(run?.why === undefined ? {} : { why: run.why }),
    owner: run?.owner ?? null,
    sessions: run?.sessions.length ?? 0,
    choices: run === null || plan === null ? [] : choicesOf(plan.text),
    unlisted: run === null || open === null ? null : unknownFiles(run, open.files),
    folders: open?.folders ?? {},
    steps: plan === null ? 0 : approvalsOf(plan.text).filter(one => one.answer === 'approved' && (one.command !== null || one.tool !== null)).length,
    lands: soFar.not,
    late: soFar.late,
    landsBy: plan?.plan.landsBy ?? null,
    into: await landsIn($, at, plan?.plan ?? null, copy, plan?.plan.landsBy ?? null, copy?.branch ?? null),
  }
}

/**
 * `/dforge:cockpit run <plan>`: that plan on show, and the question of its auto run. The first prompt of a
 * background session gives it too, with nobody there to answer: that one is a pick of Auto run, granted once
 * the session is idle, with the pick's own checks.
 */
export async function runPlanned($: any, path: string): Promise<string> {
  const lands = landsHere()
  if (lands !== null) return NOT_STARTED_AS(lands)
  // Asked for in a turn of that very run, a start would be refused only once the turn is over.
  const own = held?.plan === path && held.root === (await currentRoot($)) ? await readRun($, held.root) : null
  if (isLive(own) && isHeld(own, held!.root)) return `The auto run is on: ${sessionWords(own)}.`
  const facts = await questionFacts($, path)
  const cannot = (building: readonly number[]): string | null =>
    facts === null ? `${path} cannot be read.` : !mem.isTerminal ? ONLY_TERMINAL : facts.liveElsewhere !== null ? ON_ELSEWHERE : facts.aside ? cannotBuild({ ...facts, path, blocker: null }) : cannotRun({ ...facts, path, isTerminal: mem.isTerminal, building })
  let why = cannot([])
  if (why === null) {
    const codex = await codexAt($, await currentRoot($), path)
    // A background session's first prompt: the press that started it has met the line, in the main checkout.
    why = codex === null || (await isBackground($)) ? cannot(facts!.building) : codex
  }
  if (why !== null) {
    await recordRefusal($, await currentRoot($), path, why)
    return NOT_STARTED_AS(why)
  }
  if (!(await isBackground($))) {
    // The run of another plan here is asked about first, by the cockpit's own question.
    const at = await currentRoot($)
    await dropOverAt($, at)
    const run = await readRun($, at)
    if (run === null || run.plan === path || run.state === 'finished') {
      await pickPlan($, path)
      return askRun($, false, path)
    }
  }
  mem.wish = { kind: 'start', plan: path, isPicked: true, isTyped: true }
  wake($)
  return mem.isTurnLive ? `The auto run of ${path} starts once this turn ends.` : `Auto run starting: ${path}.`
}
