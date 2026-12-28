// Types for subs.mjs.
import type { CockpitRun } from '../../types'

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
}

export function hasBegun(record: CockpitRun | null, plan: string, from: number): boolean
export function entriesFrom(value: unknown): Record<string, SubEntry>
export function jobId(folder: unknown): string | null
