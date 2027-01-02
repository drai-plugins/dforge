// Which piece of work the session is on, and what its phases take.
import type { TurnUsage } from 'claude-code'

import type { CockpitHandoff, CockpitRun, CockpitTokens } from '../../types'
import { sessionsIn } from './agents.mjs'
import { compactedWords, goesOnWith, isNextTooBig, largestPhase, madeWork, marksMade, phaseEndWords, pieceOf, planIn, promptNote, promptWork, withPhase, workNamed, worksInWork } from './handoff.mjs'
import type { PlanSizes } from './handoff.mjs'
import { cockpitFrom } from './kept.mjs'
import { WORK_FOLDER, buildingPhases, currentPhase, parsePlan, placeOf } from './model.mjs'
import type { Plan } from './model.mjs'
import { promptOf } from './press.mjs'
import { isLimitWait, isUnderWay, rulesAgain, codexSays } from './run.mjs'
import { handoffLines } from './settings.mjs'
import { getContext, putContext, putTokens } from './state'
import { approvedAt, hearAnswers } from './answers'
import { handoffNow, heardDefer, inRun, setHandoff, tell } from './budget'
import { isCodexTold, tellCodex } from './facts'
import { showHand } from './handoff'
import { plainStop } from './judge'
import { hasMovedBy } from './land'
import { BUSY_WAITS, HOOK_LIST_MS, mem } from './memory'
import { currentRoot, readContext, standsAt, textOf } from './plans'
import { acted, changeCockpit, isSwitchOn, loadOptions } from './project'
import { heardFile } from './prompt'
import { skillsOf } from './repo'
import { claimTyped, copyNow, ownSessions, takerOf } from './resume'
import { held, isHeld, isLive, isTalkedIn, readRun, within } from './run'
import { isCompactedFirst } from './seat'
import { say } from './start'
import { heardWorktree } from './subs'
import { later } from './waits'
import { agentsListed } from './worktree'

/** The kept sizes of the project's phases, whichever of its checkouts they were built in, changed; what they are then. */
async function keepSizes($: any, at: string, change: (sizes: PlanSizes[]) => PlanSizes[]): Promise<PlanSizes[]> {
  let sizes: PlanSizes[] = []
  await changeCockpit($, at, value => ({ ...value, sizes: (sizes = change(cockpitFrom(value).sizes)) }), BUSY_WAITS)
  return sizes
}

/** Adds what the phase in hand took since it was last counted: at its end, at a turn's, and before a compaction, so that a session that breaks off leaves its part. */
export async function countPhase($: any, at: string): Promise<void> {
  const tokens = (await getContext($))?.tokens
  if (typeof tokens !== 'number') return
  let took: { plan: string; n: number; tokens: number } | null = null
  await setHandoff($, kept => {
    const { plan, phase } = kept
    took = null
    if (plan === undefined || phase === undefined) return kept
    if (phase.from !== null && tokens > phase.from) took = { plan, n: phase.n, tokens: tokens - phase.from }
    return { ...kept, phase: { n: phase.n, from: tokens } }
  })
  if (took !== null) await keepSizes($, at, sizes => withPhase(sizes, { ...took!, isDone: false }))
}

/** When each file of a piece was written, by its whole path; null for one that is not there. */
type Files = Map<string, number | null>

/** A piece's files as they stand: when each was written, its plan's text and its phases; null with no plan that can be read. */
async function pieceNow($: any, at: string, piece: string): Promise<{ times: string; files: Files; text: string | null; phases: Plan['phases'] }> {
  const plan = planIn(piece)
  const paths = piece === plan ? [plan] : ['plan.md', 'design.md', 'handoff.md', 'verify.md', 'deferred.md'].map(name => `${piece}/${name}`)
  const times: (number | null)[] = await Promise.all(paths.map(path => $.fs.stat(`${at}/${path}`).then((one: any) => one.mtimeMs, () => null)))
  const text = times[0] == null ? null : await textOf($, `${at}/${plan}`, times[0]).catch(() => null)
  return { times: times.join(' '), files: new Map(paths.map((path, i) => [`${at}/${path}`, times[i]!])), text, phases: text === null ? null : parsePlan(text).phases }
}

/** The folders of the pieces of work, by name. */
export async function worksAt($: any, at: string): Promise<string[]> {
  return (await $.fs.list(`${at}/${WORK_FOLDER}`).catch(() => [])).filter((one: any) => one.kind === 'dir').map((one: any) => one.name)
}

/** What a shell left in a piece's files, `was` as they stood before it: each that it changed is heard as a Write's is. */
async function heardFiles($: any, now: Files, was: Files | null): Promise<string[]> {
  const changed = [...now].filter(([file, time]) => time !== null && time !== (was?.get(file) ?? null))
  const said = await Promise.all(changed.map(([file]) => heardFile($, file)))
  return said.filter(one => one !== null)
}

/**
 * Runs a call of the main agent that may change a piece of work, `named` being
 * what it says: the piece it made or changed is the one the session is on, and the plan
 * whose phase it marked is its plan. At a phase's end the next one is weighed:
 * what is said of it goes with the call's own result, ahead of any other step.
 */
export async function heardWork($: any, e: { tool: string; agentId?: string }, named: string, run: () => Promise<any>): Promise<any> {
  if (e.agentId !== undefined) return run()
  const write = () => heardWorktree($, e, named, run)
  const before = await (async () => {
    const pieces = workNamed(named, (await handoffNow($)).piece ?? null)
    if (pieces.length === 0) return []
    const at = await currentRoot($)
    return Promise.all(pieces.map(async piece => ({ at, piece, ...(await pieceNow($, at, piece)) })))
  })().catch(() => [])
  const works = worksInWork(named) ? await worksAt($, await currentRoot($)).catch(() => null) : null
  const called = await write()
  if (called.deny !== undefined) return called
  const made = works === null ? null : madeWork(named, works, await worksAt($, await currentRoot($)).catch(() => works))
  if (made !== null) await setHandoff($, kept => ({ ...kept, piece: made })).catch(() => undefined)
  if (made !== null && !before.some(one => one.piece === made)) await hearAnswers($, await currentRoot($), planIn(made))
  const said: string[] = []
  if (made !== null && !before.some(one => one.piece === made)) said.push(...(await pieceNow($, await currentRoot($), made).then(now => heardFiles($, now.files, null)).catch(() => [])))
  for (const { at, piece, times, files, text: was, phases } of before) {
    const words = await (async () => {
      const now = await pieceNow($, at, piece)
      if (now.times === times) return null
      if (e.tool === 'Bash' || e.tool === 'PowerShell') said.push(...(await heardFiles($, now.files, files)))
      await hearAnswers($, at, planIn(piece), was)
      const { begun, ended } = phases === null ? { begun: null, ended: [] } : marksMade(phases, now.phases)
      if (begun !== null || ended.length > 0) return marked($, at, piece, begun, ended)
      await setHandoff($, kept => ({ ...kept, piece }))
      return null
    })().catch(() => null)
    if (words !== null) said.push(words)
  }
  return said.length === 0 ? called : { ...called, context: [...(called.context ?? []), ...said] }
}

/** The session marked phases of a plan: what they took is kept, and at the end of one the answer is what it is told when the next would not fit; null for nothing. */
async function marked($: any, at: string, piece: string, begun: number | null, ended: number[]): Promise<string | null> {
  const plan = planIn(piece)
  await readContext($).catch(() => undefined)
  await countPhase($, at).catch(() => undefined)
  const context = await getContext($)
  const tokens = context?.tokens ?? null
  const { told } = await handoffNow($)
  let between = 0
  await setHandoff($, ({ phase, verify, idle, ...kept }) => {
    between = kept.plan === plan && idle !== undefined && tokens !== null ? tokens - idle : 0
    const inHand = kept.plan === plan && phase !== undefined && !ended.includes(phase.n) ? phase : undefined
    const next = begun === null ? inHand : { n: begun, from: tokens }
    const isIdle = next === undefined && tokens !== null && ended.length > 0
    return { ...kept, plan, piece, ...(next === undefined ? {} : { phase: next }), ...(isIdle ? { idle: tokens } : {}), ...(kept.plan === plan && verify ? { verify } : {}) }
  })
  // Read since the last phase's end, with none in hand: it was for this one, whether it was marked first or not.
  const next = ended[0] ?? begun
  if (between > 0 && next !== null) await keepSizes($, at, now => withPhase(now, { plan, n: next, tokens: between, isDone: false })).catch(() => undefined)
  if (ended.length === 0) return null
  const sizes = await keepSizes($, at, now => ended.reduce((all, n) => withPhase(all, { plan, n, tokens: 0, isDone: true }), now)).catch(() => [])
  if (context === null || tokens === null || told) return null
  const { budget, handOff } = await loadOptions($)
  const size = { tokens, largest: largestPhase(sizes, plan), line: handoffLines(budget, context.window).first }
  if (!handOff || isCompactedFirst(context, size.line) || !isNextTooBig(size)) return null
  acted($, 'handOff')
  return inRun($, phaseEndWords(size))
}

/** Whether a prompt that names a piece of work only plans there, and goes on with no plan. */
const isPlanning = (text: string): boolean => /^`?Plan /.test(text)

/** The note that this conversation goes on from, as it stands: its Resume would only begin again. */
async function keepNote($: any, text: string): Promise<void> {
  const at = await currentRoot($)
  const path = promptNote(text, at)
  if (path === null) return
  const { mtimeMs } = await $.fs.stat(`${at}/${path}`)
  await setHandoff($, kept => ({ ...kept, took: { path, mtimeMs } }))
}

/** A line that goes on with a plan takes up the phase marked there, whichever plan the conversation was on: kept with the session's start, for a conversation that is opened again has nobody at work on it. */
async function keepTaken($: any, text: string): Promise<void> {
  const at = await currentRoot($)
  const piece = goesOnWith(text) || promptNote(text, at) !== null ? promptWork(text, at) : null
  if (piece === null) return
  const n = buildingPhases((await pieceNow($, at, piece)).phases).at(-1)
  const startedAt = n === undefined ? undefined : (await $.session.usage()).startedAt
  await setHandoff($, ({ takes: _, ...kept }) => (n === undefined || startedAt === undefined ? kept : { ...kept, takes: { plan: planIn(piece), n, startedAt } }))
}

/** The kept state with no plan, and nothing that was one's. */
const offPlan = ({ plan: _plan, phase: _phase, verify: _verify, idle: _idle, ...kept }: CockpitHandoff): CockpitHandoff => kept

/** A prompt that starts on a piece of work says which plan the session is on, until it marks a phase itself; the phase in hand there is taken up with it. */
export async function heardPrompt($: any, text: string): Promise<void> {
  await keepNote($, text).catch(() => undefined)
  await keepTaken($, text).catch(() => undefined)
  await onPlanOf($, text, mem.isTurnLive)
}

/** A turn begins: a line typed over the one before it is heard now. */
export async function heardNext($: any): Promise<void> {
  const text = mem.lineNext
  mem.lineNext = null
  if (text !== null) await onPlanOf($, text, false)
}

/**
 * Puts the session on the plan that a prompt names. Over another plan only a
 * line that goes on with one does, for Verify marks no phase and would stay on
 * the plan before it to its end; `isOverTurn`: typed while a turn still works
 * on that one, it waits for its own.
 */
async function onPlanOf($: any, text: string, isOverTurn: boolean): Promise<void> {
  const { plan: before, phase: left } = await handoffNow($)
  const at = await currentRoot($)
  const piece = promptWork(text, at)
  if (piece === null) return
  const goesOn = /^`?(?:Continue|Build) /.test(text)
  // The last such line counts, also one that stays with the plan in hand.
  if (goesOn) mem.lineNext = null
  if (before === planIn(piece)) return
  const { phases, times, text: planned } = await pieceNow($, at, piece)
  const hasPlan = times.split(' ')[0] !== '' && !isPlanning(text)
  if (before !== undefined) {
    // One that is built elsewhere is heard once the session has gone in there.
    if (!goesOn || planned === null) return
    if ((await standsAt($, at, parsePlan(planned), (await copyNow($, at))?.branch)) === 'elsewhere') {
      // By a note here too, whose line no one else keeps.
      mem.lineThere ??= promptOf('Continue', { path: planIn(piece) })
      return
    }
    if (isOverTurn) {
      mem.lineNext = text
      return
    }
    // What it took is counted already, at the end of the turn before or on the way into a worktree.
    if (left !== undefined) mem.leftPhases.add(`${before} ${left.n}`)
  }
  const n = buildingPhases(phases).at(-1)
  // A session that begins with every phase built is the one that verifies, whichever way it reads the skill.
  const verify = hasPlan && currentPhase(phases) === 'built' ? { verify: true as const } : {}
  await setHandoff($, kept => ({ ...offPlan(kept), piece, ...(hasPlan ? { plan: planIn(piece), ...verify, ...(n === undefined ? {} : { phase: { n, from: null } }) } : {}) }))
}

/** Whether a session of `claude agents` is in the middle of a turn, at a dialog too, and is none of this process. */
export const isInTurn = (one: { sessionId: string; status: string }, own: string): boolean => ['busy', 'waiting'].includes(one.status) && one.sessionId !== own && !ownSessions.has(one.sessionId)

/** The owner goes on with a piece of work by a line of theirs: who else is on it, in words for the session, and the note is claimed. Null for nobody else. */
export async function takesUp($: any, text: string): Promise<string | null> {
  const other = await elseOn($, text).catch(() => null)
  if (other !== null) {
    acted($, 'secondBuild')
    say($, `${other}: this one asks you before it changes a file.`)
  }
  // A session that was just named for the handoff keeps its claim: the owner has not answered yet, and a press elsewhere is told of that one.
  if (!other?.includes(TOOK)) later($, () => claimTyped($, text))
  return other === null ? null : `dforge: ${other}. Say so and ask the owner before you change a file.`
}

/** Whether the plan here that a line of the owner's goes on with is built elsewhere, by its own lines, or lies in another worktree alone. */
export async function isBuiltAway($: any, at: string, text: string): Promise<boolean> {
  const piece = goesOnWith(text) ? promptWork(text, at) : null
  if (piece === null) return false
  const { text: planned } = await pieceNow($, at, piece)
  return planned === null || (await standsAt($, at, parsePlan(planned), (await copyNow($, at))?.branch)) === 'elsewhere'
}

/** The owner's line as it is heard at `at`, where the session went in: one of a note there; one of a plan whose own lines say that it is built there, from its note where it has one. Null for any other. */
async function lineAt($: any, at: string, text: string): Promise<string | null> {
  if (promptNote(text, at) !== null) return text
  const piece = promptWork(text, at)
  const planned = piece === null ? null : (await pieceNow($, at, piece)).text
  if (planned === null) return null
  const plan = parsePlan(planned)
  // A copy that Git laid in some other worktree has no lines, or names another branch.
  if ((plan.branch === null && plan.worktree === null) || (await standsAt($, at, plan, (await copyNow($, at))?.branch)) !== 'here') return null
  const { note } = placeOf(planIn(piece!))
  return (await $.fs.exists(`${at}/${note}`).catch(() => false)) ? `Continue from ${at}/${note}` : text
}

/** The model took the session into another worktree. Where that is the one of the work that its owner's line names, the line is heard as if it had been typed there: `called`, with who else is on it. */
export async function heardThere($: any, called: any): Promise<any> {
  if (mem.lineThere === null || !hasMovedBy(called)) return called
  const at = await currentRoot($)
  const text = await lineAt($, at, mem.lineThere)
  if (text === null) return called
  mem.lineThere = null
  // The copy in the folder it left was heard as the line was sent, and a plan is not heard over itself.
  const heard = promptWork(text, at)
  await countPhase($, at).catch(() => undefined)
  await setHandoff($, kept => {
    if (heard === null || kept.plan !== planIn(heard)) return kept
    return offPlan(kept)
  })
  const other = await takesUp($, text)
  await keepNote($, text).catch(() => undefined)
  await keepTaken($, text).catch(() => undefined)
  await onPlanOf($, text, false).catch(() => undefined)
  return other === null ? called : { ...called, context: [...(called.context ?? []), other] }
}

/** By these words elseOn names the session that the handoff belongs to. */
const TOOK = 'took this handoff'

/**
 * Who else is on the piece of work that a prompt of the owner's starts here:
 * its auto run in another session or, by the plan's own line, in Codex, or a
 * session in the middle of a turn in this checkout, at a dialog too, while a
 * phase is marked that this session did not begin, or that took the handoff and
 * has marked none yet. Null for nobody, and where this session holds the run.
 * What cannot be read is said as well.
 */
async function elseOn($: any, text: string): Promise<string | null> {
  const at = await currentRoot($)
  const piece = promptWork(text, at)
  if (piece === null) return null
  const run = await readRun($, at).catch(() => undefined)
  if (run === undefined ? held?.root === at : isHeld(run, at)) return null
  if (run === undefined) return 'an auto run may be on here, for its record could not be read'
  if (run !== null && pieceOf(run.plan) === piece && isUnderWay(run)) return runBeside($, at, run, !isPlanning(text))
  const { text: planned, phases } = await pieceNow($, at, piece)
  // Of Codex the plan's own line alone knows, which nothing stamps: asked once, as at a press.
  const inCodex = planned === null || isPlanning(text) ? null : parsePlan(planned)
  if (inCodex !== null && !isCodexTold(at, planIn(piece), inCodex)) {
    tellCodex(at, planIn(piece), inCodex)
    return codexSays(inCodex.codexRun!)
  }
  const n = buildingPhases(phases).at(-1)
  const { plan, phase } = await handoffNow($)
  if (n !== undefined && ((plan === planIn(piece) && phase?.n === n) || mem.leftPhases.has(`${planIn(piece)} ${n}`))) return null
  const taker = n === undefined ? await takerOf($, at, promptNote(text, at) ?? placeOf(planIn(piece)).note).catch(() => null) : null
  if (n === undefined && taker === null) return null
  // The owner's prompt waits for this list: no longer than a hook of theirs may.
  const [list, own] = await Promise.all([within($, agentsListed($, 0), HOOK_LIST_MS), $.session.id()])
  const mark = `phase ${n} is marked as being built`
  if (list === null) return `${taker === null ? mark : `session ${taker.slice(0, 8)} ${TOOK}`}, and whether another session works here could not be seen`
  const other = sessionsIn(list, at).find(one => isInTurn(one, own) && (taker === null || one.sessionId === taker))
  if (other === undefined) return null
  return taker === null ? `session ${other.id} works in this checkout, and ${mark}` : `session ${other.id} ${TOOK} and works in this checkout`
}

/**
 * The auto run of the plan that is under way in another session, in words. One
 * that waits for a limit is the owner's once they go on with the plan here
 * (`isGoneOn`), as after words typed in its own session: at its reset it would
 * build beside this one. Their prompt waits for that, so it is tried for a
 * second and a half: a wait that still stands then is told as one, and nothing
 * ends it behind the words.
 */
async function runBeside($: any, at: string, run: CockpitRun, isGoneOn: boolean): Promise<string> {
  const plain = isGoneOn && isLimitWait(run) ? await within($, plainStop($, at, run, 'you went on with it in another session.', BUSY_WAITS), HOOK_LIST_MS) : null
  const left = plain ?? run
  if (isLimitWait(left)) return 'an auto run of this plan waits for a usage limit in another session, and goes on by itself'
  return isUnderWay(left) ? 'an auto run of this plan is on in another session' : 'an auto run of this plan waited for a usage limit in another session, and goes on by itself no more'
}

/** Context has no figure after a compaction until the next reply. It is dropped and not read: until the hook is done, the host still answers with the old one. */
async function dropTokens($: any): Promise<void> {
  const context = await getContext($)
  if (context === null) return
  const { tokens: _, ...kept } = context
  await putContext($, () => kept)
  await showHand($)
}

/** After a compaction that stands: the budget's note is forgotten, a phase is counted from the next reading, and the session is told once which files it was on, a run's with the rules that bind it. */
export async function compactedNow($: any): Promise<void> {
  const at = await currentRoot($)
  await countPhase($, at).catch(() => undefined)
  await dropTokens($).catch(() => undefined)
  await setHandoff($, ({ idle: _, ...kept }) => ({ ...kept, noted: null, ...(kept.phase === undefined ? {} : { phase: { n: kept.phase.n, from: null } }) }))
  const kept = await handoffNow($)
  const run = held === null ? null : await readRun($, held.root).catch(() => null)
  const named = isLive(run) ? run.plan : kept.plan
  const piece = named === undefined ? kept.piece : pieceOf(named)
  if (piece === undefined) return
  const isThere = async (path: string): Promise<string | null> => ((await $.fs.exists(`${at}/${path}`).catch(() => false)) ? path : null)
  const plan = await isThere(named ?? planIn(piece))
  const text = plan === null ? '' : await $.fs.read(`${at}/${plan}`).catch(() => '')
  const design = /^\*\*Design:\*\*.*?(docs\/dforge\/work\/[\w.-]+\/design\.md)/m.exec(text)?.[1] ?? (piece.endsWith('.md') ? null : `${piece}/design.md`)
  const words = compactedWords({ plan, note: await isThere(placeOf(planIn(piece)).note), design: design === null ? null : await isThere(design) })
  const defers = await isSwitchOn($, 'defer')
  const rules = isLive(run) ? rulesAgain(run, { approvals: await approvedAt($, at, run.plan).catch(() => null), skills: skillsOf($), isAlone: !mem.hasOwnerTyped && !isTalkedIn(run), defers }) : null
  if (words === null && rules === null) return
  if (rules !== null) await heardDefer($, defers)
  await tell($, [words ?? 'dforge: this conversation was compacted.', ...(rules === null ? [] : [rules])].join('\n'))
  acted($, 'informs')
}

/** The kept counts as read back: the transcript file can be edited, so each is checked. */
export function tokensFrom(value: unknown): CockpitTokens {
  const kept = (value ?? {}) as Partial<CockpitTokens>
  const count = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0)
  return { input: count(kept.input), cached: count(kept.cached), output: count(kept.output) }
}

/** Cached and cache-written input count as input. */
export const inputOf = (usage: TurnUsage) => usage.input_tokens + usage.cache_read_input_tokens + usage.cache_creation_input_tokens

/** Adds one request's tokens, the main loop's or a subagent's. */
export async function countTokens($: any, usage: TurnUsage): Promise<void> {
  const input = inputOf(usage)
  await putTokens($, kept => {
      const now = tokensFrom(kept)
      return { input: now.input + input, cached: now.cached + usage.cache_read_input_tokens, output: now.output + usage.output_tokens }
    }
  )
}
