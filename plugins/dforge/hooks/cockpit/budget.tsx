// The budget reaches the model, decided at main-loop steps.

import type { CockpitHandoff, CockpitOptions } from '../../types'
import { RUN_GOES_ON, budgetWords, secondWords } from './handoff.mjs'
import { kTokens, withoutControls } from './meter.mjs'
import { currentPhase, isInFlight, isOver, planOrder } from './model.mjs'
import type { Plan } from './model.mjs'
import { deferWords } from './run.mjs'
import { BUDGET, handoffLines, isShare } from './settings.mjs'
import type { Switch } from './settings.mjs'
import { getContext, getHandoff, putHandoff } from './state'
import { FULL, mem } from './memory'
import { branchAt, currentRoot, listPieces, plansIn, readContext, standsAt } from './plans'
import { acted, loadOptions, same } from './project'
import { held, isLive, planAt, readRun } from './run'
import { compactionOf, isCompactedFirst } from './seat'

const PIECE = /^docs\/dforge\/(?:work\/[\w.-]+|plans\/[\w.-]+\.md)$/
export const PLAN_PATH = /^docs\/dforge\/(?:work\/[\w.-]+\/plan|plans\/(?:[\w.-]+\/)?[\w.-]+)\.md$/

/** The kept state as read back: the transcript file can be edited, so each field is checked. */
function handoffFrom(value: unknown): CockpitHandoff {
  const kept = (value ?? {}) as Partial<CockpitHandoff>
  const { noted, plan, piece, idle, took, takes } = kept
  const { n, from } = kept.phase ?? {}
  const hasPlan = typeof plan === 'string' && PLAN_PATH.test(plan)
  const isPhase = hasPlan && Number.isInteger(n) && (from === null || (typeof from === 'number' && Number.isFinite(from) && from >= 0))
  return {
    told: kept.told === true,
    noted: noted === 'off' || noted === 'compacted' || (typeof noted === 'number' && Number.isInteger(noted) && !isShare(noted)) ? noted : null,
    ...(kept.defers === false ? { defers: false } : {}),
    ...(kept.cut === true ? { cut: true } : {}),
    ...(hasPlan ? { plan } : {}),
    ...(typeof piece === 'string' && PIECE.test(piece) ? { piece } : {}),
    ...(isPhase ? { phase: { n: n!, from: from! } } : {}),
    ...(hasPlan && !isPhase && typeof idle === 'number' && Number.isFinite(idle) && idle >= 0 ? { idle } : {}),
    ...(hasPlan && kept.verify === true ? { verify: true } : {}),
    ...(typeof took?.path === 'string' && typeof took.mtimeMs === 'number' ? { took: { path: took.path, mtimeMs: took.mtimeMs } } : {}),
    ...(typeof takes?.plan === 'string' && PLAN_PATH.test(takes.plan) && Number.isInteger(takes.n) && Number.isFinite(takes.startedAt) ? { takes: { plan: takes.plan, n: takes.n, startedAt: takes.startedAt } } : {}),
  }
}

export async function handoffNow($: any): Promise<CockpitHandoff> {
  return handoffFrom(await getHandoff($))
}

/** Changes the kept state, with the transcript; one left as it was is not written. */
export async function setHandoff($: any, change: (kept: CockpitHandoff) => CockpitHandoff): Promise<void> {
  const before = await handoffNow($)
  if (!same(before, change(before))) await putHandoff($, kept => change(handoffFrom(kept)))
}

// Off, the note takes back what a session reads in dforge:handoff: half the window with no word of the cockpit's, and a plan's breaks, which are sized by the budget.
function budgetNote(noted: CockpitHandoff['noted'], line: number, compact: number | null): string {
  const goesOn = "and off for the size of the context only when the cockpit tells you to, and not where the plan's Sessions line breaks. After the last phase, or when the work stops, hand off as before."
  if (noted === 'off') return `dforge: the owner turned the handoff at the budget off: h${goesOn}`
  if (noted === 'compacted') return `dforge: the owner set the handoff budget to ${kTokens(line)} tokens, and this conversation is compacted before that, at ${kTokens(compact ?? 0)}: go on through a compaction. H${goesOn}`
  if (noted === null) return 'dforge: the handoff budget is back to half the window, and the breaks of a plan\'s Sessions line hold.'
  return `dforge: the handoff budget is ${kTokens(line)} tokens; hand off at a phase end past it, or where the plan's Sessions line breaks.`
}

/**
 * The titles of the plans in flight, in the switcher's order: approved, no
 * report, a phase done or a note, and built in this checkout. A running auto
 * run's plan counts from its first session.
 */
async function plansInFlight($: any): Promise<string[]> {
  const run = held === null ? null : await readRun($, held.root)
  const running = isLive(run) ? run.plan : null
  const at = await currentRoot($)
  const { found } = await plansIn($, at, (await listPieces($, at, true)).listings)
  const going = found.filter(one => isInFlight(one.plan, one.report, one.note !== null || one.path === running))
  const branch = going.some(one => one.plan.branch !== null) ? await branchAt($, at) : undefined
  const titles = new Map<string, string>()
  for (const { path, plan } of going) if ((await standsAt($, at, plan, branch)) === 'here') titles.set(path, String(withoutControls(plan.title)))
  const entries = going.filter(one => titles.has(one.path)).map(({ path, mtimeMs, note }) => ({ path, mtimeMs, ...(note === null ? {} : { noteMtimeMs: note.mtimeMs }), report: null }))
  return planOrder(entries).map(path => titles.get(path)!)
}

/** Appends one row for the model; false when the session refused it. */
export async function tell($: any, text: string): Promise<boolean> {
  try {
    const answer = await $.session.append({ message: { type: 'user', content: [{ type: 'text', text }] } })
    return !(answer !== null && typeof answer === 'object' && 'deny' in answer)
  } catch {
    return false
  }
}

/** The plan this session is on: its run's, else the one whose phases it marked or a prompt named, whichever came last. Null for none, and for one that is over or is built elsewhere. */
export async function planInHand($: any): Promise<{ path: string; plan: Plan; title: string; isVerify: boolean } | null> {
  const run = held === null ? null : await readRun($, held.root)
  const path = isLive(run) ? run.plan : (await handoffNow($)).plan
  const plan = path === undefined ? null : await planAt($, await currentRoot($), path)
  if (plan === null || plan.isClosed || isOver(plan.plan, plan.report) || (plan.stands !== 'here' && !isLive(run))) return null
  return { path: plan.path, plan: plan.plan, title: String(withoutControls(plan.plan.title)), isVerify: currentPhase(plan.plan.phases) === 'built' }
}

/** What the session is told past a line of the budget, in the words for where it runs and what it is on, by which of the owner's switches; null where that one is off. */
async function pastWords($: any, tokens: number, line: number, isSecond: boolean, options: CockpitOptions): Promise<{ key: Switch; words: string } | null> {
  const key = isSecond ? 'handOffInside' : 'handOff'
  const plan = await planInHand($)
  if (plan !== null && !options[key]) return null
  if (plan === null) mem.others ??= await plansInFlight($)
  const going = plan === null && options[key] ? mem.others! : []
  const told = { tokens, line, plan: plan?.title ?? null, isVerify: plan?.isVerify ?? false, others: going, isTerminal: mem.isTerminal, isAttended: mem.isInteractive, isOffered: options.offerHandoff }
  const words = isSecond ? secondWords(told) : budgetWords(told)
  return words === null ? null : { key: plan !== null || going.length > 0 ? key : 'offerHandoff', words: await inRun($, words) }
}

/** The words of a hand-off as this session hears them: an auto run's is told that it does not end the run. */
export async function inRun($: any, words: string): Promise<string> {
  return (held !== null && isLive(await readRun($, held.root)) ? `${words} ${RUN_GOES_ON}` : words)
}

export async function budgetNow($: any): Promise<number> {
  return (await loadOptions($)).budget
}

/**
 * At a main-loop step, placed or not: one usage call and one look at the
 * settings file, and at a turn's first one whether auto-compaction is on. The
 * note says a budget that differs from the last one noted (none counts as
 * half). Past the budget the session is told once, and once more past the
 * second line; both are re-armed at or under the budget. A refused append is
 * tried again. A wake-up leaves them to the next turn: nobody is there to hand
 * off. What the owner turned off is not told, and a session hears once that the
 * budget is, or deferring in a run.
 */
export async function decideAtStep($: any, isTurnsFirst: boolean): Promise<void> {
  const options = await loadOptions($)
  if (mem.isRunOn && options.defer === ((await handoffNow($)).defers === false) && (await tell($, deferWords(options.defer)))) await heardDefer($, options.defer)
  await readContext($, isTurnsFirst)
  const context = await getContext($)
  if (context === null) return
  const { first, second } = handoffLines(options.budget, context.window)
  const before = await handoffNow($)
  let { told, noted, cut } = before
  const compact = compactionOf(context)
  // Compacted before the budget that the owner set, a session goes on by itself; half the window is what it takes for the budget with no word.
  const due = !options.handOff ? 'off' : isCompactedFirst(context, first) && !isShare(options.budget) ? 'compacted' : first === handoffLines(BUDGET.half, context.window).first ? null : first
  if (due !== noted && (await tell($, budgetNote(due, first, compact)))) {
    noted = due
    acted($, 'informs')
  }
  const { tokens } = context
  if (typeof tokens === 'number') {
    const line = first
    if (tokens <= line || isCompactedFirst(context, line)) {
      told = false
      cut = undefined
      mem.others = null
    } else if (mem.ownTurn === null) {
      // All but full, a context has the run's own rule.
      const isFar = second !== null && !isCompactedFirst(context, second) && tokens > second && tokens < FULL * context.window
      const inside = isFar && !cut ? await pastWords($, tokens, line, true, options) : null
      const past = inside ?? (told ? null : await pastWords($, tokens, line, false, options))
      if (past !== null && (await tell($, past.words))) {
        told = true
        if (inside !== null) cut = true
        acted($, past.key)
      }
    }
  }
  await setHandoff($, ({ cut: _, phase, ...kept }) => ({
    ...kept,
    told,
    noted,
    ...(cut ? { cut } : {}),
    // Counted from the first reading; a context that has shrunk since is counted from there.
    ...(phase === undefined ? {} : { phase: typeof tokens === 'number' && (phase.from === null || phase.from > tokens) ? { n: phase.n, from: tokens } : phase }),
  }))
}

/** What the run's session was last told of deferring: nothing is on, as its rules have it. */
export async function heardDefer($: any, isOn: boolean): Promise<void> {
  await setHandoff($, ({ defers: _, ...kept }) => ({ ...kept, ...(isOn ? {} : { defers: false }) }))
}
