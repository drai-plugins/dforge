import type { Made } from './branches.mjs'
import type { Item } from './deferred.mjs'
import type { GateRow, GoodReport, LandsBy, Plan, Report } from './model.mjs'
import type { theirFiles } from './run.mjs'
import type { LandingView, OtherLanding } from './view.mjs'
import type { CockpitLandingStep as LandingStep } from '../../types'

/** A line of a plan's Approvals. `times`: null for as often as needed. `words`: what a tool's input must hold. */
export type Approval = { n: number; command: string | null; tool: string | null; words: string[]; times: number | null; limit: string; answer: 'approved' | 'rejected' | null }
export type Kept = Approval & { used: number }
/** What was last told of a landing: since when, and whether its row was dismissed. */
export type Told = LandingView & { at: number; isDismissed?: boolean }
/** One plan's file: the owner's answers as a session of their own last read them, with their uses, and the words of the `asks` they approved, none in a file from before those were kept; where it is built and how its landing went, as the cockpit last saw it; what was `theirs` beside its run, for a later press to be held against; and `freed`, once the owner was told which parts of its design can start since it landed. */
export type Landing = { root: string; piece: string; path: string; title: string; landsBy: LandsBy | null; asks?: string | null; approvals: Kept[]; branch?: string | null; worktree?: string | null; at?: string | null; landing?: Told | null; theirs?: ReturnType<typeof theirFiles>; freed?: boolean }
/** `isOnCi`: a gate still runs there. `why`: what kept the branch. */
export type Outcome = { kind: 'land' | 'closed' | 'kept' | 'open'; by: LandsBy | null; isOnCi: boolean; why: string | null; isDoubt?: true }

export const LANDINGS_FOLDER: string
export function landingName(mainRoot: string, piece: string): string
export function landingFrom(kept: string | Record<string, unknown>): Landing | null
/** `at` is counted from 0. */
export function approvalLines(text: string): { at: number; end: number; n: number; text: string }[]
export function approvalsOf(text: string): (Approval & { at: number })[]
export function stepKey(one: Approval): string
export function answersTaken<T extends Landing>(before: T | null, text: string, facts: { root: string; piece: string; path: string; title: string }, was?: string | null): T
export function answersLost(text: string, facts: { root: string; piece: string; path: string; title: string }, was?: string | null): Landing
export function usesLostWords(record: Landing, isBroken: boolean): string | null
export function answersChanged(record: Landing | null, text: string): string | null
export function withUse<T extends Landing>(record: T, index: number): T
export function approvalsLeft(record: Landing | null, text: string): (Approval & { at: number; left: number | null })[]
export function verdictOf(record: Landing | null, text: string, call: { tool: string; [field: string]: unknown }): { use: number } | { refuse: string } | null
export function sendWhy(line: unknown): string | null
/** `open`: those not done, a row with no number by its label in quotes; `missing`: those the report has no row for. */
export type AsksLeft = { open: (number | string)[]; missing: number[] }
export function asksLeft(plan: Plan, report: GoodReport, isMet?: (row: GoodReport['rows'][number], report: GoodReport) => boolean): AsksLeft
export function asksLeftWords(left: Partial<AsksLeft>): string
export function gateWhy(plan: Plan, report: GoodReport): string | null
export function gateDoubt(plan: Plan, report: GoodReport, isLanding: boolean): string | null
export function outcomeOf(plan: Plan, report: Report | null, items: readonly Item[]): Outcome | null
export function cutTo(text: string, most: number): string
export function ranElsewhere(plan: Plan, report: GoodReport): GateRow[]
type Copy = { defaultBranch?: string | null; remote?: string | null }
export function baseOf(plan: Plan | null, made: Made, copy: Copy | null, on?: string | null): string | null
export function isOnOwners(plan: Plan, made: Made, copy: Copy | null, on: string | null): boolean
export const NO_REMOTE: string
export const NOT_KNOWN: string
export const NO_FROM: string
export function baseWhy(plan: Plan, made: Made, copy: Copy | null, on: string | null): string | null
export function alongWords(base: string, commits: readonly string[] | null, into?: string): string | null
export function neverLands(plan: Plan): string | null
/** What the cockpit sees of a branch as a Close begins. */
export type CloseLooks = { branch?: string | null; into?: string | null; doubts?: readonly string[]; hasMoved?: boolean; others?: readonly string[]; isPart?: boolean; isAfterRun?: boolean; isLate?: boolean; step?: LandingStep | null }
export function landingStep(given: { isApart: boolean; landing: 'merge' | 'pr' | 'pr-merged'; isBehind: boolean; isBrought: boolean }): LandingStep | null
export function closeLookWords(given: CloseLooks & { landing: 'merge' | 'pr' | 'pr-merged'; skills: string }): string
export function isLandingStep(line: unknown): boolean
export function ownersLine(diff: string | null | undefined, copy: string, live?: string | null): string | null
export function addsPlaceOnly(diff: string | null | undefined, copy: string, live?: string | null): boolean
export function isEvidence(report: string, path: string): boolean
export function coversTip(head: string | null, tip: string | null, files: readonly string[] | null, folder: string): boolean
export function requestInto(line: string | null | undefined): string | null
export function isOpened(line: string | null): boolean
export function landingNow(plan: Plan, report: Report | null, items: readonly Item[], before?: LandingView | null, answered?: LandsBy | null): LandingView | null
export function offerOf(view: LandingView | null | undefined): 'land' | 'pull request' | null
export function landingOffer(plan: Plan, report: Report | null, view: LandingView | null, items: readonly Item[]): 'land' | 'pull request' | null
export const YOU_STOPPED: string
export function isStopped(record: Landing | null | undefined): boolean
export function isLandingOn(view: LandingView | null): boolean
export function toldIn(record: Landing | null | undefined, now: number): LandingView | null
export function stamped<T extends Landing>(record: T, view: LandingView, now: number): T
export function goOnPrompt(view: LandingView | null, path: string): string | null
export function landingWords(title: string, view: LandingView, path: string, next?: string): string
/** `what`: the commit, the link, or why it did not land. */
export function endOfLanding(answer: string | null | undefined): { said: 'landed' | 'pull request' | 'moved' | 'not landed'; what: string } | null
export function withLanding<T extends Landing>(record: T, view: LandingView | null, now: number): T
export function seenNow<T extends Landing>(record: T, plan: Plan, report: Report | null, items: readonly Item[], now: number, isAsleep?: boolean): T
export function isSpent(record: Landing, now: number): boolean
export function otherLandings(records: readonly Landing[], given: { root: string; shown: string | null; now: number }): OtherLanding[]
