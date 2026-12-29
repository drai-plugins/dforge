// Types for subs.mjs.
import type { CockpitRun, CockpitSub } from '../../types'
import type { LandingView } from './view.mjs'

/** What is kept of a background session's start, under the name of its checkout. */
export type SubEntry = {
  /** The plan's path from the repository root. */
  plan: string
  title: string
  worktree: string
  /** What `claude attach` takes; null where nobody knows it. */
  id: string | null
  /** The profile it runs under, where one is set. */
  profile: string | null
  /** The session that started it; null for one the owner started by hand. */
  by: string | null
  /** From when on its run counts as begun: the moment before the start. */
  at: number
  /** The last state that the main session was told of. */
  told: string
  /** Its run has begun: the session's own word, for nobody else may have looked while it went. */
  hasRun?: boolean
  /** Why its run did not start, in the words of the main session: the session's own word, until a run of it begins. */
  refused?: string
}

/** Whether its session is in the list of sessions. */
export type Listed = 'there' | 'gone' | null
export type SubState =
  | { kind: 'starting' | 'landing' | 'done' }
  | { kind: 'late'; listed: Listed }
  | { kind: 'refused'; why: string }
  | { kind: 'running' | 'talks'; record: CockpitRun }
  /** Its session has not stamped since the machine slept; with no record it was landing its branch. */
  | { kind: 'unsure'; record: CockpitRun | null }
  /** At a prompt, in the run or in the turn that lands it. `isLong`: for a minute, which counts as news. */
  | { kind: 'waits'; since: number | null; isLong: boolean; why: string; record?: CockpitRun }
  /** With no landing to follow: its branch is kept, or is the owner's to land. */
  | { kind: 'finished'; report: string }
  | { kind: 'limit'; resetsAt: number; limit: string; until: string; record: CockpitRun }
  /** `why` follows the word "stopped"; `isOwn`: by the owner's hand; `isGone`: with its session. */
  | { kind: 'stopped'; why: string; isOwn: boolean; isGone: boolean; key: string; record: CockpitRun }
  | { kind: 'waits to land'; view: Extract<LandingView, { why: string }> }
  | { kind: 'landed'; view: LandingView }

export function subState(given: { entry: SubEntry; record: CockpitRun | null; landing?: { view: LandingView; at: number; isGuess?: boolean } | null; listed?: Listed; isClosed?: boolean; report?: string | null; wokeAt?: number | null; now: number }): SubState
export function newsOf(entry: SubEntry, state: SubState, seenFor: number): { told: string; text: string; isQuiet: boolean } | null
export function hasBegun(record: CockpitRun | null, plan: string, from: number): boolean
export function didBegin(entry: SubEntry): boolean
export function entriesFrom(value: unknown): Record<string, SubEntry>
export function jobId(folder: unknown): string | null
export function subRows(input: { entries: Record<string, SubEntry>; states: Record<string, SubState>; list: readonly unknown[] | null; folders: readonly string[]; own: readonly string[]; profile: string | null }): CockpitSub[]
