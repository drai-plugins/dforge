// Types for press.mjs.
import type { CockpitRun, CockpitShownRun } from '../../types'
import type { Stands } from './model.mjs'
import type { StatusFacts } from './status.mjs'
import type { AutoRun, LandingView, NoteEnd } from './view.mjs'

export type Press = 'Auto run' | 'Go on' | 'Run in background' | 'Stop' | 'Dismiss' | 'Merge' | 'Pull request' | 'It is merged' | 'Deferred' | 'Resume'
export const PRESSES: readonly Press[]

/** What the rules of a press go by: how the plan stands, and `isTerminal`, without which no press can clear the conversation; `open`, what its report leaves, in words. */
export type PressFacts = StatusFacts & { noteEnd?: NoteEnd; open?: string | null }

/** The one step that leads on: a button, `when` in the words behind it; a line to say, to type, `lead` ahead of it, or to paste; until when to wait; or what else to do, `isAgain` with the same press after it. */
export type Next =
  | { act: string; isAgain?: boolean; press?: readonly Press[] }
  | { press: readonly Press[]; when?: string }
  | { say: string }
  | { type: string; lead?: string }
  | { paste: string }
  | { wait: string }
declare const made: unique symbol
type Words = { why: string; next: Next }
/** Why a press does not go: press.mjs alone makes one. */
export type Refusal = Words & { there?: Words; codex?: Words; ended?: Words; readonly [made]: true }

export function offersOf(facts: PressFacts): Press[]
export function refusalOf(press: Press, facts: PressFacts): Refusal | null
export function shownWhy(press: Press, facts: PressFacts): string | null

export function runSeen(of: { shownRun: CockpitShownRun | null; aside?: CockpitRun | null; path: string; stands: Stands; isRead: boolean; isTerminal: boolean }): AutoRun | null
export function noteEndOf(of: { isUsed: boolean; isTaken: boolean; isReady: boolean; at?: string | null }): NoteEnd
export function isRunTold(facts: Pick<PressFacts, 'run' | 'report' | 'worktree' | 'plan'>): boolean
export function landingSeen(facts: Pick<PressFacts, 'plan' | 'landing' | 'land'>): LandingView | null
