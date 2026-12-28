import type { CockpitView, OpenAtStart } from '../../types'
import type { IconSet } from './icons.mjs'

export type CardKey = 'account' | 'context' | 'subs' | 'shells' | 'agents' | 'plans' | 'repo'
/** What dforge does by itself and can be turned off. */
export type Switch = 'handOff' | 'handOffInside' | 'offerHandoff' | 'keepWarm' | 'askDialog' | 'away' | 'carryOn' | 'defer' | 'land' | 'holdShell' | 'noAttribution' | 'fetch'
/** What it does by itself at all times. */
export type Safety = 'checkPlan' | 'judgeReads' | 'noPush' | 'leftovers' | 'noQuestions' | 'strays' | 'secondBuild' | 'removeEnds' | 'informs' | 'waits'
export type OlderOptions = { hidden: CardKey[]; limits: boolean; openAtStart: OpenAtStart; collapsed: CardKey[]; budget: number; fetch: boolean }
export type Options = OlderOptions & Record<Switch, boolean> & { icons: IconSet }
/** The budget's lines in words; `second` null where none is told, `noSecond` why, and `noFirst` why the first is not reached. */
export type Lines = { first: string; second: string | null; noFirst: string | null; noSecond: string }
export type Mechanism = { key: Switch | Safety; name: (lines: Lines) => string; when: (lines: Lines) => string }

export const OPEN_AT_START: OpenAtStart[]
export const ESCAPE_FOCUS: Readonly<Record<'reset' | 'icons' | 'automatic' | 'settings' | 'run', string>>
export function escapeStep(view: CockpitView): 'settings' | 'cards' | null
export const CARDS: readonly CardKey[]
export const HIDEABLE: readonly CardKey[]
/** In tokens but for `half`, which is percent of the window. */
export const BUDGET: Readonly<{ least: number; most: number; step: number; half: number }>
export const DEFAULT_OPTIONS: Readonly<Options>
export const OLDER_KEYS: readonly (keyof OlderOptions)[]
export const MECHANISMS: readonly { group: string; isAlways?: boolean; rows: readonly Mechanism[] }[]
export const SWITCHES: readonly Switch[]
export function optionsFrom(stored: Record<string, unknown>): Options
export function givenOptions(stored: Record<string, unknown>): Partial<OlderOptions>
export function withGiven(value: Record<string, unknown>, given: Partial<OlderOptions>): { value: Record<string, unknown>; differs: (keyof OlderOptions)[] }
export function differWords(path: string, options: Options, given: Partial<OlderOptions>, differs: readonly (keyof OlderOptions)[]): string
export function unreadWords(path: string, options: Options): string
export function budgetFrom(text: string): number | null
export function isShare(budget: number): boolean
export function stepBudget(budget: number, isUp: boolean, window: number): { budget: number } | { refused: string }
export function handoffLines(budget: number, window: number): { first: number; second: number | null }
export function whenWords(ms: number | null | undefined, now: number): string
