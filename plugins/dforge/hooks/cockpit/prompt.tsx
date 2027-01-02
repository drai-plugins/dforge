// The handoff prompt: a note was written, and the session does not say how to go on.

import type { CockpitRun } from '../../types'
import { agentTotals, isHeldFile, plainPath, readingJudge, readingWords } from './agents.mjs'
import { checkWords, kindOf, problemsOf } from './check.mjs'
import { itemNumbers, parseItems } from './deferred.mjs'
import { folderKey, insideOf, namedNote, namesNote, noteNames, parseHandoff, parsePlan, placeOf } from './model.mjs'
import { promptOf } from './press.mjs'
import { EARLIER, hasPrompt } from './run.mjs'
import { slash } from './storage'
import { GO_ON_LINE, RESUME_LINE } from './view.mjs'
import { isRuns } from './answers'
import { readItems } from './deferred'
import { mem } from './memory'
import { currentRoot, isInGit, listPieces, realOf } from './plans'
import { acted } from './project'
import { dirOf } from './resume'
import { keepKnown, readRun } from './run'
import { agentsNow, dropEnded, later, otherWork } from './waits'

export const ROOT_NOTE = 'HANDOFF.md'
/**
 * The notes this conversation wrote, the last one last, by their whole
 * path: each as its call left it, and whether the owner has written nothing
 * since.
 */
export const written = new Map<string, { mtimeMs: number; isNew: boolean }>()

/** The last answer, but for a wake-up's, named the note it wrote, with no press of Hand off that asked for it: past the budget nothing is due here but Resume, until an answer that does not or a word of the owner's. */
export let hasHandedOff = false

/** The handoff notes in this checkout now, by their whole path. */
async function notesNow($: any): Promise<{ path: string; mtimeMs: number }[]> {
  const at = await currentRoot($)
  const { listings } = await listPieces($, at, true)
  const notes = listings.flatMap(({ folder, files }) => files.filter(one => /(^|\.)handoff\.md$/.test(one.name)).map(one => ({ path: `${at}/${folder}/${one.name}`, mtimeMs: one.mtimeMs })))
  const own = await $.fs.stat(`${at}/${ROOT_NOTE}`).catch(() => null)
  return own?.kind === 'file' ? [...notes, { path: `${at}/${ROOT_NOTE}`, mtimeMs: own.mtimeMs }] : notes
}

/**
 * Runs a call that may write a handoff note, `named` being what it says: one
 * that it names and leaves changed is this conversation's, by a Write or an
 * Edit only when that went through. Another checkout may hold a note of the
 * same name: the one here did not change then.
 */
export async function heardNote<T extends object>($: any, named: unknown, isShell: boolean, run: () => Promise<T>): Promise<T> {
  // As JSON, with its escapes undone: the `n` of a line's end is no part of a name.
  const text = JSON.stringify(named ?? '').replace(/\\\\/g, '/').replace(/\\[nrt]/g, ' ')
  const names = noteNames(text)
  if (names.length === 0) return run()
  const before = await notesNow($).catch(() => null)
  const ran: { deny?: unknown; isError?: unknown } & T = await run()
  if (before === null || (!isShell && (ran.deny !== undefined || ran.isError))) return ran
  const last = new Map(before.map(one => [one.path, one.mtimeMs]))
  const left = (await notesNow($).catch(() => [])).filter(one => last.get(one.path) !== one.mtimeMs)
  const whole = left.filter(one => namesNote(text, one.path))
  const notes = whole.length > 0 ? whole : [namedNote(left, names)].filter(one => one !== null)
  for (const { path, mtimeMs } of notes.sort((a, b) => a.mtimeMs - b.mtimeMs)) {
    written.delete(path)
    written.set(path, { mtimeMs, isNew: true })
  }
  return ran
}

/** What the model was last told of each file that the cockpit does not read whole, by its path in one spelling. */
export const toldProblems = new Map<string, string[]>()

/** What to tell of a file just written: each line of a plan, a design, a report or a deferred.md that is not read, with its right form; null when there is nothing new to say. */
async function problemsAt($: any, file: string): Promise<string | null> {
  const whole = slash(file)
  const path = /^(?:.*\/)?(docs\/dforge\/.+)$/.exec(whole)?.[1]
  const kind = path === undefined ? null : kindOf(path)
  if (kind === null) return null
  if (kind === 'plan') mem.wrotePlan = { root: whole.slice(0, whole.length - path!.length - 1), path: path! }
  const text = await $.fs.read(file)
  acted($, 'checkPlan')
  const beside = kind === 'verify' ? await $.fs.read(`${dirOf(whole)}/plan.md`).catch(() => null) : null
  // The items a Takes line may name; none is said to be missing when they cannot be read.
  const known = kind === 'plan' && parsePlan(text).takes !== null ? await readItems($, true).then(({ plans, old }) => itemNumbers(plans, old)).catch(() => null) : null
  const items = kind === 'verify' ? await $.fs.read(`${dirOf(whole)}/deferred.md`).then(parseItems).catch(() => []) : null
  // What only the owner answers is told while they are here, and in no run.
  const isOwnerHere = mem.isInteractive && !(await isRuns($))
  const hasGit = kind !== 'plan' || !isOwnerHere || (await isInGit($, whole === path ? await currentRoot($) : whole.slice(0, -path!.length - 1)))
  const problems = problemsOf(kind, text, { plan: beside === null ? null : parsePlan(beside), known, items, isOwnerHere, isInGit: hasGit })
  const words = problems.map(one => one.words)
  const told = toldProblems.get(folderKey(whole)) ?? []
  toldProblems.set(folderKey(whole), words)
  return words.every(one => told.includes(one)) ? null : checkWords(path!, problems)
}

/** A file was just written, by a tool or a shell: what problemsAt says of it. A report is what the turn in hand ends with. */
export async function heardFile($: any, file: string): Promise<string | null> {
  if (/(?:^|\/)docs\/dforge\/(?:.+[./])?verify\.md$/.test(slash(file))) mem.newReport = file
  if (/(?:^|\/)docs\/dforge\/(?:.+[./])?deferred\.md$/.test(slash(file))) {
    // Its plan may be over, and those are read again only at a turn's end.
    mem.isWholeDue = true
    if (mem.isRunOn) acted($, 'defer')
  }
  return problemsAt($, file).catch(() => null)
}

/** A Write or an Edit, and what its file leaves unread: nothing is refused, for a plan is often written in steps. */
export async function checkWritten($: any, e: { file_path: string }, next: any): Promise<any> {
  const called = await next(e)
  if (called.deny !== undefined || called.isError) return called
  const said = await heardFile($, e.file_path)
  return said === null ? called : { ...called, context: [...(called.context ?? []), said] }
}

/** What refuses a change of the main session's to a file while a judge reads the checkout; null when it may go in. */
async function judgeHolds($: any, file: string): Promise<string | null> {
  const reading = async () => readingJudge(await agentsNow($), await $.clock.now())
  if ((await reading()) === null) return null
  // One that died says nothing of its end.
  await dropEnded($).catch(() => undefined)
  const judge = await reading()
  if (judge === null) return null
  const at = await currentRoot($)
  const whole = await wholePath($, file)
  const real = `${await realOf($, dirOf(whole))}${whole.slice(whole.lastIndexOf('/'))}`
  return isHeldFile(real, at) ? readingWords(judge) : null
}

/** The files that a Write or an Edit of this conversation changed, a subagent's too, by their whole path. */
const changedFiles = new Set<string>()

/** Those of them in the checkout `at`, by their path from its root. A folder, which stands for the files in it, keeps the stroke at its end. */
export function changedIn(at: string, files: ReadonlySet<string> = changedFiles): string[] {
  return [...files].flatMap(path => {
    const inside = insideOf(path, at)
    return inside === null ? [] : [path.endsWith('/') ? `${inside}/` : inside]
  })
}

async function wholePath($: any, file: string): Promise<string> {
  return plainPath(/^(?:[A-Za-z]:)?[\\/]/.test(file) ? file : `${slash(await $.session.root())}/${file}`)
}

/** A change of a file: the main session's waits for the judge that reads, and goes on to `write` else. One that went in is this conversation's. */
export async function changeFile($: any, file: string, e: { agentId?: string }, write: () => Promise<any>): Promise<any> {
  const held = e.agentId === undefined ? await judgeHolds($, file).catch(() => null) : null
  if (held !== null) {
    acted($, 'judgeReads')
    return { deny: held }
  }
  const called = await write()
  if (called.deny === undefined && !called.isError) await wholePath($, file).then(path => hasChanged($, path), () => undefined)
  return called
}

function hasChanged($: any, path: string): void {
  changedFiles.add(path)
  if (!mem.isRunOn || mem.runFiles.files.has(path)) return
  mem.runFiles.files.add(path)
  later($, () => keepKnown($))
}

/** The owner wrote: what was handed off before that is past. */
export function forgetNotes(): void {
  for (const one of written.values()) one.isNew = false
  mem.rowDue = null
  hasHandedOff = false
  mem.hasOwnerQueued = false
  mem.questionAt = null
  mem.ending = null
  mem.restsUntil = 0
  mem.lacking = null
}

/** The conversation is left, and what it wrote with it. */
export function forgetWritten(): void {
  forgetNotes()
  mem.others = null
  mem.writing = null
  mem.lineThere = mem.lineNext = null
  mem.leftPhases.clear()
  written.clear()
  changedFiles.clear()
  toldProblems.clear()
}

/** The note at `path` when this conversation wrote it and the file still stands as that call left it; else null. */
export async function writtenAs($: any, path: string): Promise<{ path: string; mtimeMs: number } | null> {
  const mtimeMs = written.get(path)?.mtimeMs
  if (mtimeMs === undefined) return null
  const now = await $.fs.stat(path).catch(() => null)
  return now?.kind === 'file' && now.mtimeMs === mtimeMs ? { path, mtimeMs } : null
}

/** The last note this conversation wrote since the owner last wrote: its path, its text and when it was written. */
export async function writtenNote($: any): Promise<{ path: string; text: string; mtimeMs: number } | null> {
  for (const path of [...written.keys()].reverse()) {
    const note = written.get(path)?.isNew ? await writtenAs($, path) : null
    if (note !== null) return { ...note, text: await $.fs.read(path) }
  }
  return null
}

/**
 * Shows the prompt of the next session under an answer that does not end with
 * it: a row the model never reads. None while the owner has a question to
 * answer here that was asked after the note was written, unless the session
 * `isOver`: told to hand off without them, or its auto run stopped.
 */
export async function showPrompt($: any, answer: string, isOver: boolean): Promise<void> {
  const note = await writtenNote($)
  if (note === null || hasPrompt(answer, note.path)) return
  await appendPrompt($, note, isOver)
}

async function appendPrompt($: any, note: { path: string; text: string; mtimeMs: number }, isOver: boolean, isStop = false, hasLine = false): Promise<boolean> {
  if (!isOver && mem.questionAt !== null && mem.questionAt >= note.mtimeMs) return false
  if (isStop && (await stoppedFor($, note.path)) !== null) {
    await appendStop($, { why: '', way: EARLIER })
    return true
  }
  // The answer ended with the prompt: one line says that the cockpit can do it, but for a run that went on meanwhile.
  const isRun = (await stoppedFor($, note.path, true)) !== null
  if (hasLine) {
    if (!isStop && mem.isTerminal) await $.session.append({ message: { type: 'system', name: 'dforge.next', content: [{ type: 'text', text: isRun ? GO_ON_LINE : RESUME_LINE }], data: { resume: true, isRun } } })
    return true
  }
  const text = promptOf('Resume', { path: note.path, step: parseHandoff(note.text)?.step ?? null })
  await $.session.append({ message: { type: 'system', name: 'dforge.next', content: [{ type: 'text', text }], ...(isRun ? { data: { isRun } } : {}) } })
  return true
}

/** The run of the checkout, stopped, whose plan's note is at `path`; null for none, and, unless `isAny`, for a stop of the owner's own, who works by hand. */
async function stoppedFor($: any, path: string, isAny = false): Promise<CockpitRun | null> {
  const at = await currentRoot($)
  const run = await readRun($, at).catch(() => null)
  if (run === null || run.state !== 'stopped' || (run.kind === 'owner' && !isAny)) return null
  return slash(`${at}/${placeOf(run.plan).note}`) === slash(path) ? run : null
}

/** A stop's row in the transcript: why, dim, then the way on. */
export async function appendStop($: any, { why, way }: { why: string; way: string }): Promise<void> {
  const text = why === '' ? way : `${why}\n${way}`
  await $.session.append({ message: { type: 'system', name: 'dforge.next', content: [{ type: 'text', text }], data: { stop: true, way } } }).catch(() => undefined)
}

/**
 * At a main turn's end: an answer that names the note this conversation wrote hands off, and its row is due; one
 * that does not name it hands nothing off. Then the due row, if nothing runs. `wasPressed`: a press of Hand off
 * asked for this turn.
 */
export async function handOff($: any, answer: string, isOver: boolean, wasPressed: boolean): Promise<void> {
  const note = await writtenNote($)
  const isNamed = note !== null && namedNote([note], noteNames(answer.replace(/\\/g, '/'))) !== null
  if (isNamed) {
    // While the run of its plan stays stopped, the row says how it goes on, whatever the answer's last line.
    mem.rowDue = { isOver, isStop: (await stoppedFor($, note.path)) !== null, hasLine: hasPrompt(answer, note.path) }
  }
  // Each answer says it anew, but for a wake-up's, which only keeps the cache warm.
  if (mem.ownTurn !== 'wake') hasHandedOff = isNamed && !wasPressed
  await showDue($)
}

/** The due row, once: no turn runs, and no work of this conversation, agents included. */
export async function showDue($: any): Promise<void> {
  // A press of Hand off takes the note up itself.
  if (mem.rowDue === null || mem.writing !== null || mem.isTurnLive || otherWork().length > 0 || (await $.clock.now()) < mem.restsUntil) return
  if (agentTotals(await agentsNow($)).running.length > 0) return
  const note = await writtenNote($)
  if (note === null) return void (mem.rowDue = null)
  if (await appendPrompt($, note, mem.rowDue.isOver, mem.rowDue.isStop, mem.rowDue.hasLine)) mem.rowDue = null
}
