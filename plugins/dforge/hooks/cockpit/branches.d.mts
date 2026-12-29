import type { Plan } from './model.mjs'

/** A branch that Git's config has on record as made by dforge, with the piece it was made for. */
export type BranchRecord = { branch: string; piece: string }
/** The branches that dforge made, each with its piece: madeFrom's, no other map. */
export type Made = ReadonlyMap<string, string>

export function oldName(piece: string): string
export const OLD_REFS: string
export function recordsFrom(configText: string | null | undefined): BranchRecord[]
export function madeFrom(records: readonly BranchRecord[], plans: readonly { piece: string; plan: Plan }[], trees: Iterable<string>): Made
export function pieceOf(branch: string | null | undefined, made: Made): string | null
export function isOwn(plan: Plan | null, branch: string | null | undefined, made: Made): boolean
export function onRecord(piece: string, records: readonly BranchRecord[]): string[]
export function mayDelete(branch: string, piece: string, records: readonly BranchRecord[]): boolean
export function whyKept(branch: string, piece: string, records: readonly BranchRecord[]): string | null
