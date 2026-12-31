import type { CockpitAwaited, CockpitLandingStep as LandingStep, CockpitRun, CockpitRunStop } from '../../types'
import type { Approval } from './landing.mjs'
import type { Effort } from './account.mjs'
import type { LandsBy, NoteStands, Plan, Stands } from './model.mjs'

export type Run = CockpitRun
/** What a main turn that ended left behind. */
export type Seen = {
  reason: string
  answer: string
  /** False: the plan stayed out of reach, however often it was asked for. */
  isPlanRead?: boolean
  /** Its report is there and can be read. */
  hasReport: boolean
  /** The plan has its Closed line. */
  isClosed?: boolean
  /** False: the owner turned off that a run goes on by itself after a limit, an error or a full context. */
  carriesOn?: boolean
  limit: { kind: string; resetsAt: number | null } | null
  isContextFull: boolean
  /** The note was written since the session began. */
  isNoteFresh: boolean
  /** What that note lacks, as runLacks says it. */
  lacks?: { words: string; isSoft: boolean } | null
  /** The session was told to stop inside its phase. */
  isCut?: boolean
  /** The phase marked as being built; null for none. */
  phase?: number | null
  /** A file that is not the owner's was written since the session began. */
  hasWritten?: boolean
  /** The session stands in another checkout than the run's. */
  isMoved: boolean
  /** The branch checked out, null on a detached head, the one its plan names, and whether it is the default one; null where Git does not say. */
  branch?: { on: string | null; plan: string | null; isDefault: boolean } | null
  phasesDone: number
  /** Every phase of the plan is marked done. */
  isBuilt: boolean
  /** What the phases left need, as stuckWords says it, when none of them can be built. */
  stuck?: string | null
  head: string | null
  /** The turn answered a prompt the owner typed: it is never nudged. */
  isOwnerTurn?: boolean
  /** Why the turn's last step stopped, as the engine says it. */
  stopReason?: string | null
  /** The main loop's StopFailure of the turn, its `error`. */
  failure?: string | null
}
export type Stop = { act: 'stop'; kind: CockpitRunStop; reason?: string; limit?: string; resetsAt?: number | null; isTurnOn?: true; why?: CockpitRun['why']; stray?: CockpitRun['stray']; phase?: number; auto?: true }
/** `over`: the plan was closed, and the run's record goes. A relay carries the counts of hand-offs with no phase done, before and after every phase is built. */
/** `isCut`: inside a phase or Verify; `cuts`, how often that phase was cut; `idle`, the cuts in a row that wrote nothing. */
export type Relay = { act: 'relay'; still?: number; after?: number; isCut?: true; idle?: number; cuts?: { phase: number; n: number } }
export type Step = { act: 'finish' | 'over' | 'nudge' | 'wait' | 'mend' } | Relay | { act: 'retry'; wait: number } | Stop
/** `isAuto`: the cockpit's own Go on, of a stop it carries on by itself. */
export type OwnerStep = { act: 'fresh' | 'here' | 'unstop'; isAuto?: true }

export const STALE_MS: number
export const MORE_SESSIONS: number
/** The waits before each retry after the first API errors in a row; once an hour follows. */
export const RETRY_WAITS: readonly number[]
export const RETRY: string
export const NUDGE: string
export function waitingNudge(what: string): string
export function plannedSessions(plan: Plan): number
export function newRun(input: { plan: string; owner: string; now: number; planned: number; phasesDone: number; head: string | null; ownerFiles: string[]; isNewWorktree?: boolean }): Run
export function runFrom(value: unknown, now: number): Run | null
export function isUnderWay(run: Run | null): boolean
export function isTurnElsewhere(run: Run, now: number): boolean
export function fullLimit(limits: readonly { kind: string; percent: number; resetsAt: number | null }[], now?: number): { kind: string; resetsAt: number | null } | null
export function failureIn(failed: { error: string; agent_id?: string; error_details?: string; last_assistant_message?: string }): string | null
export function decide(run: Run, seen: Seen): Step
export function isInside(run: Run, seen: Pick<Seen, 'isCut' | 'isBuilt' | 'phasesDone' | 'phase'>): boolean
export function withoutUnset<T extends object>(record: T): T
export function handoffPrompt(note: string, step: string | null): string
export function claudeLines(folder: string, args: (quote: (text: string) => string) => string, profile: string | null): string[]
export function endingWith(lines: readonly string[]): string
export function profileWords(profile: string): string
export function pasteLine(folder: string, note: string, step: string | null, profile?: string | null): string
export function standsRefusal(stands: NoteStands, note: string, step: string | null, profile?: string | null): string | null
export function hasPrompt(answer: string, path: string): boolean
export function isEnding(answer: string): boolean
/** The answer that counts of a held turn's two, or of an ending and the turn it woke. */
export function endingOf(first: string, second: string): string
/** The counts a hand-off leaves in the record. */
export function relayed(run: Run, step: Relay): Pick<Run, 'still' | 'after' | 'idle' | 'cuts' | 'cutFiles'>
export function isPathIn(path: string, files: readonly string[]): boolean
/** The record with one thing more in its `did`. */
export function withDeed(run: Run, deed: NonNullable<Run['did']>[number]): Run
export function advance(run: Run, step: Step | OwnerStep, now: number, at?: { session?: string; phasesDone?: number; head?: string | null; why?: string | null }): Run
export function goOn(run: Run, seen: { isTurnRunning: boolean; isSessionOpen: boolean }): 'unstop' | { here: boolean; fresh: true } | null
/** What a run's session hears again after a compaction: `isAlone`, its owner has not written into its turn. */
export function rulesAgain(run: Run, over?: { approvals?: readonly (Approval & { left: number | null })[] | null; skills?: string | null; isAlone?: boolean; defers?: boolean }): string
export function freshPrompt(run: Run, note: string | null, isClean?: boolean, approvals?: readonly (Approval & { left: number | null })[] | null, branch?: { piece: string; branch: string | null } | null, built?: { on: string; before: string | null } | null, skills?: string | null, defers?: boolean, runsOn?: readonly string[], isBehind?: boolean): string
export function deferWords(defers: boolean): string
export const NOT_DEFERRED: string
export function cutText(text: string, length: number): string
export function noteHead(text: string | null | undefined): string | null
export function isCleanStop(input: { note: string | null; head: string | null; building: readonly number[]; leftFiles: readonly string[] | undefined; ownerFiles: readonly string[] }): boolean
export const EARLIER: string
/** The rows a stop leaves in the transcript: why (empty where the session's own line says it) and the way on; null for none. */
export function stopRow(run: Run, now: number, root: string): { why: string; way: string } | null
export function herePrompt(run: Run, edits?: readonly string[]): string
export function withOwnerEdits(run: Run, now: readonly string[], head?: string | null): Run
export function theirFiles(run: Run): { since: string | null; files: string[] }[]
export function unknownFiles(run: Run, now: readonly string[]): string[]
export function startWords(input: { approvals: readonly { command: string | null; tool: string | null; left: number | null }[] | null; landsBy: LandsBy | null; against?: string | null; late?: string | null; model: string | null; effort: Effort | null; week: number | null }): string
export function newSessionPrompt(plan: string): string
export function startPick(input: unknown, result: unknown): { pick: 'auto' | 'new'; plan: string; isWorktree: boolean } | null
export function missedPick(input: unknown, result: unknown): 'auto' | 'new' | null
/** Background's description, which a main checkout's Where gives word for word. */
export const BACKGROUND_WHY: string
/** The cockpit's line under dforge:planning. */
export const PLANNING_LINE: string
export const PLACED_LINE: string
export function backgroundPick(input: unknown, result: unknown): string | null
export function worktreePick(input: unknown, result: unknown): string | null
export function backgroundWords(given: { mainRoot: string; plan: string; mode: string | undefined; profile: string | null; plugin?: string | null }, said?: string): string
export function runNameOf(args: string | undefined): string | null
export function runPlanOf(args: string | undefined): string | null | undefined
/** A plan's path from its checkout's root, and the folder of another checkout than `root`'s; null when it is no plan's. */
export function planAt(path: string, root: string): { plan: string; folder: string | null } | null
export function elsewhereWords(path: string, folder: string): string
export function askedFolder(input: unknown): string | null
/** A plan's path, and where it is built as its Branch and Worktree lines say. */
type Place = { path: string; stands: Stands; worktree: string | null; branch: string | null }
/** `blocker`: the title of the plan in its way; null for none. */
type Start = Place & { isClosed: boolean; blocker: string | null }
export function standsWords(plan: Place): string | null
export function cannotBuild(plan: Start): string | null
export function refusalWords(why: string): string
export function codexSays(line: string): string
export function codexWords(line: string, isResume?: boolean): string
export function waitsWords(parts: readonly CockpitAwaited[]): string
export function canStartWords(parts: readonly { label: string; path: string }[]): string
export function cannotRun(plan: Start & { isTerminal: boolean; approved: string | null; hasReport: boolean; building: readonly number[]; waitsFor?: readonly CockpitAwaited[]; phasesUnread?: readonly string[] }): string | null
export function modeRefusal(mode: string | undefined): string | null
export function holdsPlan(path: string, plan: string): boolean
export function ownerFilesOf(changes: readonly { path: string }[] | undefined, plan: string): string[]
export function stopWords(run: Run, now: number): string
export function limitName(run: Run): string
export function stoppedFor(run: Run, now: number): string
export function stoppedWords(run: Run, title: string, now: number, isTerminal: boolean): string
export function isLimitWait(run: Run): boolean
export function limitWaitWords(run: Run, now: number): [string, string]
export function resetWords(run: Run): string
export function waitWords(run: Pick<Run, 'waitingFor'>): string
export function retryWords(retryAt: number, now: number): string
export function sessionWords(run: Run): string
export function choiceWords(n: number): string
export function statusText(run: Run, choices: number, now: number, retryAt?: number | null, then?: string | null, waits?: { what: string; by: number } | null): string
/** The branch that a landing goes to, for a build in this checkout, null where nothing is left to land, and for one on a branch of its own; the same two for a pull request, as the remote has them. Undefined for one that nobody could name. */
export type Bases = { here: string | null | undefined; made: string | undefined; hereOnRemote: string | null | undefined; madeOnRemote: string | undefined }
/** What the checkout tells of the plan a start dialog names: `needsPlace` whether its owner has still to say where it is built and how it lands, `canPush` whether there is a remote, `liveElsewhere` the title of a run live in another session here, `aside` whether the plan has a run here a pick goes on with, stopped or set aside, `folder` the other checkout that the dialog's path names. */
export type QuestionFacts = Start & { approved: string | null; hasReport: boolean; building: readonly number[]; phasesUnread?: readonly string[]; liveElsewhere: string | null; aside: boolean; isLinked: boolean; isPart?: boolean; place?: { name: string; why: string } | null; needsPlace?: boolean; canPush?: boolean; folder?: string | null; waitsFor?: readonly CockpitAwaited[]; bases?: Bases }
export function questionPlan(input: unknown): string | null
export const PLACED: Readonly<Record<'blocked' | 'builtOn' | 'atWork' | 'unread' | 'mayBeOn' | 'older' | 'turnOn' | 'lands', readonly [own: string, there: string]>>
export function placeSays(kind: keyof typeof PLACED, ...values: string[]): string
export function refusedThere(why: string): string
export function checkQuestion(input: unknown, facts: QuestionFacts, denials?: number): { deny: string } | null
/** The dialog with what the cockpit knows itself put right; null for one that is right, and for one that goes back. */
export function mendQuestion<T>(input: T, facts: QuestionFacts): T | null
export function mendedWords(input: unknown): string
/** The plan whose place and landing a dialog's answers settle; null for Not now, a question without its answer and any other dialog. */
export function placedPick(input: unknown, result: unknown): string | null
export function countDenials(counts: Readonly<Record<string, number>>, path: string, isDenied: boolean): Record<string, number>
export function oldRunAsk(run: Run, oldTitle: string | null, newTitle: string, now: number, files?: number): { question: string; options: string[] }
export function withThen(run: Run, plan: string): Run
export function dueThen(run: Run): string | null
export function asideKey(root: string, plan: string): string
export function keptAt<T>(map: Readonly<Record<string, T>>, root: string): T | undefined
export function asideKeyIn(runs: Readonly<Record<string, unknown>>, root: string, plan: string): string | null
export function recordsAt(runs: Readonly<Record<string, unknown>>, root: string): { key: string; isAside: boolean; record: unknown }[]
export function asideRuns<T>(runs: Readonly<Record<string, T>>, root: string): Record<string, T>
export function setAside(runs: Readonly<Record<string, unknown>>, root: string, next: Run, head?: string | null): Record<string, unknown>
export function takeBack(runs: Readonly<Record<string, unknown>>, root: string, plan: string, head?: string | null): Record<string, unknown> | null
export function clockWords(at: number, now: number): string
export function backgroundArgv(seen: { piece: string; mode: string | null | undefined; plan: string; plugin?: string | null }): string[]
export function pluginFolder(root: string | null | undefined, at: { profile: string | null; home: string }): string | null
export type Landing = 'merge' | 'pr' | 'pr-merged'
export function landingPrompt(planPath: string, landing: Landing, more?: { rules?: string | null; isAfterRun?: boolean; moved?: string | null; branch?: string | null; step?: LandingStep | null }): string
export function landingAsk(planPath: string, rules: string): string
export function landingFalse(planPath: string, against: string, rules: string): string
export function closeOf(text: string | null | undefined): { plan: string; landing: Landing; step?: LandingStep } | null
