// Hand off: the session writes its note, and goes on from it in a cleared conversation, by one press.

import type { CockpitHand, CockpitShownRun } from '../../types'
import { asksOwner } from './agents.mjs'
import { lacksWords, noteLacks, pressPrompt } from './handoff.mjs'
import type { NoteGap } from './handoff.mjs'
import { handoffLines } from './settings.mjs'
import { dueWords } from './view.mjs'
import { getOptions, getContext, getTokens, getHand, putHand } from './state'
import { handoffNow, planInHand } from './budget'
import { wake } from './judge'
import { ARGUMENTS, LIST_MS, SHORT, mem } from './memory'
import { currentRoot, isUnread } from './plans'
import { same } from './project'
import { changedIn, forgetNotes, hasHandedOff, showDue, writtenNote } from './prompt'
import { ONLY_TERMINAL, START_DUE, WORKING, busyRefusal, dirOf, isStarting, pathBeside, resume, resumedFile, runRefusal } from './resume'
import { isLive, ownerFilesAt, within } from './run'
import type { Step } from './run'
import { isCompactedFirst } from './seat'
import { say, whyNot } from './start'
import { later, setAway, submitOwn } from './waits'
import type { Said } from './waits'

/** The owner's Hand off, from the press until the conversation is cleared or the press is over: `isSent` once the session was asked for its note, `isDue` once the turn that wrote it has ended. */
export type Writing = { isSent: boolean; isDue: boolean }

export const WRITING = 'a handoff is being written.'
export const NOT_HANDED = 'not handed off'
/** A second press while the note is written is no refusal of the first: it hears that alone. */
export function notHanded($: any, why: string): void {
  return say($, why === WRITING ? why : `${NOT_HANDED}: ${why}`)
}

/** Draws what Context says of a hand-off: the plan is looked at past the budget alone. */
export async function showHand($: any): Promise<void> {
  const context = await getContext($)
  const { budget, offerHandoff } = await getOptions($)
  const tokens = context?.tokens ?? 0
  const { first, second } = handoffLines(budget, context?.window ?? 0)
  const isPast = (line: number) => context !== null && !isCompactedFirst(context, line) && tokens > line
  const isDue = isPast(first) && !hasHandedOff
  const plan = isDue ? await planInHand($) : null
  const words = isDue && (plan !== null || offerHandoff) ? dueWords({ plan: plan?.plan ?? null, isFar: second !== null && isPast(second), isVerifying: (await handoffNow($)).verify === true }) : null
  const value: CockpitHand = { words, isWriting: mem.writing !== null, lacks: mem.lacking === null ? null : lacksWords(mem.lacking) }
  if (!same(await getHand($), value)) await putHand($, () => value)
}

/** The press is over with nothing cleared: why, and the row of a note that was written all the same. */
export function dropPress($: any, why: string): void {
  mem.writing = null
  notHanded($, why)
  later($, () => showHand($))
  later($, () => showDue($))
}

/** The owner's Stop while the note is written: the note stays where it is, and nothing is cleared for it. Null with none in hand. */
export function stopWriting($: any): string | null {
  if (mem.writing === null) return null
  mem.writing = null
  later($, () => showHand($))
  later($, () => showDue($))
  return 'Hand off stopped: this conversation is not cleared.'
}

/** Why a press starts nothing now; null when it may: Resume's reasons, but for a command that runs. */
async function handRefusal($: any): Promise<string | null> {
  return (await busyRefusal($, true)) ?? runRefusal($, await currentRoot($))
}

/** A press on Hand off, by its button, its key or the command: the wish, or why there is none. */
export async function pressHand($: any): Promise<string | null> {
  if (!mem.isTerminal) return ONLY_TERMINAL
  if (mem.writing !== null) return WRITING
  const [context, spent] = await Promise.all([getContext($), getTokens($)])
  if (typeof context?.tokens !== 'number' && spent.input + spent.cached + spent.output === 0) return 'nothing has been said here yet.'
  const why = await handRefusal($)
  if (why !== null) return why
  // What began while all that was read.
  if (mem.writing !== null) return WRITING
  if (mem.isTurnLive) return WORKING
  if (isStarting()) return START_DUE
  mem.writing = { isSent: false, isDue: false }
  mem.wish = { kind: 'handoff' }
  wake($)
  await showHand($)
  return null
}

/** The press carried out: the session is asked for its note. */
export async function askNote($: any, step: Step): Promise<void> {
  const press = mem.writing
  if (press === null) return
  const turn = mem.turnsBegun
  const why = isStarting(step) ? START_DUE : await handRefusal($)
  const { state, transcriptPath } = await $.session.info()
  const prompt = pressPrompt({ plan: (await planInHand($))?.path ?? null, transcript: transcriptPath ?? '', gaps: mem.lacking ?? [] })
  if (step.isOver || mem.writing !== press) return
  // A prompt on its way makes the engine busy before its turn's first request.
  if (why !== null || mem.isTurnLive || mem.turnsBegun !== turn || (state ?? mem.doing).status === 'busy') return dropPress($, why ?? WORKING)
  // The owner is here, as if they had typed it: what stood open goes into the note.
  forgetNotes()
  mem.wakes = 0
  await setAway($, { askedAt: null, isTold: false }).catch(() => undefined)
  // Before it goes in: its turn may end before this comes back.
  press.isSent = true
  later($, () => showHand($))
  if (!(await submitOwn($, 'press', prompt)) && mem.writing === press) dropPress($, 'the prompt did not go in.')
}

/** A main turn ended while a press stands: the note is due, or the press is over. The turn that a stopped command wakes changes nothing that the first one said. */
export function heardPress($: any, press: Writing, reason: string, { answer, isNew, isAnswer }: Said): void {
  if (reason === 'aborted') return dropPress($, 'the turn was interrupted.')
  if (!press.isDue && reason !== 'answer') return dropPress($, 'the turn failed.')
  if (isNew && isAnswer && asksOwner(answer)) return dropPress($, 'it asks you something: answer, then press Hand off again.')
  press.isDue = true
  wake($)
}

/** What the note at `path`, which this conversation wrote, lacks; null when Git cannot be read. */
async function gapsOf($: any, at: string, { path, text }: { path: string; text: string }): Promise<NoteGap[] | null> {
  const note = path.slice(at.length + 1)
  const plan = (await pathBeside($, at, note)) ?? (await planInHand($))?.path ?? null
  const [planText, copy, changes] = await Promise.all([
    plan === null ? '' : $.fs.read(`${at}/${plan}`).catch(() => ''),
    $.vcs.detect({ path: at }),
    ownerFilesAt($, at, plan ?? `${dirOf(note)}/plan.md`, changedIn(at)),
  ])
  return isUnread(copy) ? null : noteLacks(text, { root: at, branch: copy === null ? undefined : copy.branch, head: copy?.revision ?? null, note, plan, planText, changes })
}

/** The note is written and nothing of it runs any more: it is checked, and Resume's own path clears and sends, all its reasons read anew. */
export async function goOnFromNote($: any, step: Step): Promise<void> {
  const press = mem.writing
  const { state } = await $.session.info()
  // A turn that is on its way ends here again; whatever else keeps the session busy has a name.
  if ((state ?? mem.doing).status === 'busy' && (await busyRefusal($)) === null) return
  const at = await currentRoot($)
  const note = await writtenNote($)
  const isLeft = () => step.isOver || mem.writing !== press || mem.isTurnLive
  // One in another checkout is refused as Resume does, with the line to paste there.
  const gaps = note === null || !note.path.startsWith(`${at}/`) ? [] : await within($, gapsOf($, at, note), LIST_MS).catch(() => null)
  if (isLeft()) return
  if (note === null) return dropPress($, 'no note was written.')
  if (gaps === null) return dropPress($, 'Git cannot be read here.')
  if (gaps.length > 0) {
    mem.lacking = gaps
    mem.rowDue = null
    return dropPress($, `the note lacks: ${lacksWords(gaps)}.`)
  }
  const due = await resumedFile($, at, note)
  if (isLeft()) return
  mem.writing = null
  const isOn = await resume($, due, step, NOT_HANDED).finally(() => later($, () => showHand($)))
  if (!isOn) await showDue($)
}

/** After a turn the owner did not press for: a note that lacks nothing any more takes the row away. */
export async function lookAgain($: any): Promise<void> {
  const note = await writtenNote($)
  const at = await currentRoot($)
  if (note === null || mem.lacking === null || !note.path.startsWith(`${at}/`)) return
  if ((await within($, gapsOf($, at, note), LIST_MS))?.length !== 0) return
  mem.lacking = null
  await showHand($)
}

/** Whether Context has the button: something is due and no auto run is on, which hands off by itself. */
export const hasHandButton = ({ words, isWriting, lacks }: CockpitHand, shownRun: CockpitShownRun | null): boolean =>
  mem.isTerminal && !isWriting && (words !== null || lacks !== null) && !(shownRun !== null && (isLive(shownRun.run) || shownRun.run.auto === true))

export async function onHand($: any): Promise<void> {
  const why = await pressHand($).catch(whyNot)
  if (why !== null) notHanded($, why)
}

/** Whether the short command is this plugin's here. */
export let hasShort = false
/** Asks for the short command, so that a Stop of the owner's need not wait for the end of the turn that it is to stop. One that another command has by then stays that one's, and costs no more than the short form. */
export async function takeShort($: any): Promise<void> {
  hasShort = await $.command
    .register({ name: SHORT, description: 'Short for /dforge:cockpit, and heard at once, in the middle of a turn too', argumentHint: ARGUMENTS, immediate: true })
    .then(() => true, () => false)
}
