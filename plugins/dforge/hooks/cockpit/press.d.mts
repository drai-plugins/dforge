// Types for press.mjs.
import type { CockpitLandingStep, CockpitRemoval, CockpitRun, CockpitSeen, CockpitShownRun, Parted, Worded } from '../../types'
import type { Claim } from './claims.mjs'
import type { Group } from './deferred.mjs'
import type { NoteGap } from './handoff.mjs'
import type { DesignSeen, Plan, Report, Stands } from './model.mjs'
import type { StatusFacts } from './status.mjs'
import type { AutoRun, LandingView, NoteEnd, WorktreeView } from './view.mjs'

/** The buttons whose rules say whether they stand in Plans. */
type Drawn = 'Auto run' | 'Go on' | 'Run in background' | 'Stop' | 'Dismiss' | 'Merge' | 'Pull request' | 'It is merged' | 'Deferred' | 'Resume'
/** The buttons of a landed worktree in Repo. */
export type RemovePress = 'Remove' | 'Force remove' | 'Retry' | 'Keep it' | 'OK'
export type Press = Drawn | RemovePress | 'Start' | 'Fresh session' | 'Go on here' | 'Take up' | 'This session' | 'New session' | 'Codex' | 'Hand off' | 'Leave' | 'Plan' | 'Plan them' | 'Landing' | 'Landing to come'
export const PRESSES: readonly Drawn[]
/** Each press that has rules. */
export const RULED: readonly Press[]

/**
 * The run on record in the checkout: `isHere`, this session holds it, and `isAtWork` while it is busy; `isTurnOn`, its last turn
 * still goes on in another session; `isAsked` and `isSame`, whether it is the run, and the very stop, that the press is about.
 */
export type OnRecord = { run: CockpitRun; isHere: boolean; isAtWork: boolean; isTurnOn: boolean; isAsked: boolean; isSame: boolean; title: string }
/**
 * What only a press reads, each `undefined` until then. `lands`: the landing that this session carries out. `runsUnread`: the file
 * of auto runs that cannot be read. `atWork`: another session in a turn there. `builds`: the run that this session has on in another
 * checkout. `hasLeft`: the folder of the stopped run, where this session stands elsewhere. `stood`: the sum of the plan's text.
 * `isAnswered`: the owner said whose the files are. Of a start in the background: whether this session `isBackground` itself, the
 * session that `standsThere` in the worktree, and whether the plan's run has stopped there, `hasRunThere`.
 */
/** What this session is in the middle of. */
export type Busy = { is: 'dialog' | 'turn' | 'text' } | { is: 'agent' | 'command'; name: string }
/** The auto run that is on in a checkout, by its plan's title; without one the last turn of a stopped run, in another session. */
export type RunThere = { title: string | null }
/** What is in the way of a Resume in its note, its step or its plan, and in the place where it goes on. `line`: the whole line to paste. */
export type NoWay =
  | { is: 'note gone' | 'note unread'; plan: string | null }
  | { is: 'note changed' | 'plan unread' | 'plan closed' | 'branch unread' | 'design gone' }
  | { is: 'plan reported'; path: string }
  | { is: 'folder'; line: string }
  | { is: 'branch'; branch: string | null; now: string | null }
  | { is: 'unknown'; note: string }
  | { is: 'run'; run: RunThere }
  | { is: 'elsewhere'; path: string; plan: Plan; stands: Stands; isOffBranch: boolean }
/**
 * Of a Resume and a Hand off: what the session is `busy` with, the run that is on in the checkout, `way`, what the note and its plan
 * have in the way, whether it goes `isInto` another worktree where somebody can be at work, whether anything was said here, what has
 * `begun` while that was read, and for the button of Hand off whether one `isDue`.
 */
type Clearing = { busy?: Busy | null; runInWay?: RunThere | null; way?: NoWay | null; isInto?: boolean; hasTalked?: boolean; begun?: 'turn' | 'start' | null; isDue?: boolean }
/**
 * Of Leave, Plan and Plan them: what a press at work does here, `sending`; `isTurnDue`, whether the host has a prompt that no request
 * was made for; the `design` that Plan is for, and whether a plan of it stands beside it by now, `hasPlan`; how many items are `picked`, and the plan of one that is not finished; and where a plan
 * goes on a kept branch, `isOnBranch`, the `build` in hand in that `place`.
 */
type Planning = { sending?: 'leave' | 'prompt' | null; isTurnDue?: boolean; design?: DesignSeen; hasPlan?: boolean; picked?: { n: number; unfinished: string | null }; isOnBranch?: boolean; build?: { title: string; place: string } | null }
/**
 * Of Merge, Pull request and It is merged: where the plan goes, `landsAs`: `here`, in the checkout that built it, `home`, into another one,
 * `apart`, by a request that leaves that one as it is, `elsewhere`, from no place that this session can land it from; the other branch
 * that is out where it goes, `offBase`, what lies changed there, `dirty`, and the `build` in hand; another session's `claim` of that
 * checkout, and `ownWords`, what the owner wrote into the copy there, each with whether it was told before; whether Git knows a remote.
 */
type Landing = { landsAs?: 'here' | 'home' | 'apart' | 'elsewhere'; offBase?: OffBase | null; dirty?: Changes | null; claim?: { session: string; at: number; isTold: boolean } | null; ownWords?: { said: string; isTold: boolean } | null; hasRemote?: boolean }
export type OffBase = { place: string; now: string | null; wanted: string }
export type Changes = { place: string; n: number; names: string }
/**
 * Of a landing by itself: what the `answers` in the plan differ in from those that its owner gave; the `outcome` of its report;
 * whether Settings `mayLand` by itself; what is wrong with the `base` that its branch was made from; what a push takes `along`;
 * another plan, `nextOnIt`, that goes on its branch; the branch's last commit, `tip`, and what the report and the review lack of it,
 * `uncovered` and `unreviewed`; files of the owner's that its commits hold, `swept`; what lies uncommitted and is `missing` there,
 * beside the `others` that lie there; and the branch that is out where it was built, `offBranch`, where that is not its own.
 */
type Itself = { answers?: string | null; outcome?: { kind: string; why: string | null } | null; mayLand?: boolean; base?: string | null; along?: { said: string; isUnknown: boolean } | null; nextOnIt?: string | null; tip?: string | null; uncovered?: string | null; unreviewed?: string | null; swept?: string | 'unread' | null; missing?: string | 'unread' | null; others?: string[]; offBranch?: { now: string | null } | null }
/** Of Remove and the buttons under it: where the `removal` stands that it is about, null once its row is gone, and the other worktree that a press is at work on, `removing`, with whether it only looks. */
type Removing = { removal?: CockpitRemoval['step'] | null; removing?: { piece: string; isLook: boolean } | null }
type Moment = Clearing & Planning & Landing & Itself & Removing & {
  lands?: { title: string; command: string } | null
  isWriting?: boolean
  runsUnread?: string | null
  atWork?: { id: string; isTold: boolean } | null
  builds?: CockpitRun | null
  onRecord?: OnRecord | null
  blocker?: string | null
  isCodexTold?: boolean
  mode?: string | null
  changes?: { files: string[] | null; folders: Record<string, number>; conflicts: { n: number; words: string } }
  isOlder?: boolean
  hasLeft?: string | null
  stood?: string
  isAnswered?: boolean
  isBackground?: boolean
  standsThere?: { id: string; worktree: string } | 'unread' | null
  hasRunThere?: boolean
}
export type By = 'press' | 'goOn' | 'follows' | 'landing'
/** What the rules of a press go by: how the plan stands, and the facts of the moment. `by`: who asks, the owner without it; `isTyped`: by the command; `part`: the rules that are asked, of a landing by itself by what they do to it; `isRow`: in the row of another plan, whose landing this session `canStop`. */
export type PressFacts = Omit<Partial<StatusFacts>, 'plan' | 'land'> & Moment & { plan?: Plan | null; land?: StatusFacts['land']; noteEnd?: NoteEnd; by?: By; isTyped?: boolean; part?: 'first' | 'rest' | 'record' | 'soon' | 'ends' | 'home'; isRow?: boolean; canStop?: boolean }
export type FactName = keyof Moment | 'plan' | 'waitsFor'

/** The one step that leads on: a button, `when` in the words behind it; a line to say, to type, `lead` ahead of it, or to paste; until when to wait; or what else to do, `isAgain` with the same press after it, `isStill` where that is the owner's to want. */
export type Next =
  | { act: string; isAgain?: boolean; isStill?: boolean; press?: readonly Press[] }
  | { press: readonly Press[]; when?: string }
  | { say: string }
  | { type: string; lead?: string }
  /** Whole, with the words ahead of it. */
  | { paste: string }
  | { wait: string }
declare const made: unique symbol
type Words = { why: string; next: Next }
declare const came: unique symbol
type Readers = { there?: Words; codex?: Words; ended?: Words; isMendable?: true }
/** Why a press does not go: press.mjs alone makes one. `again`: once it is told, the owner's next press goes all the same. `isMendable`, of a landing: a session goes on with it. */
export type Refusal = Words & Readers & { again?: 'atWork' | 'codex' | 'claim' | 'ownWords'; readonly [made]: true }
/** What an action came to that no rule held back and that did not go through: press.mjs alone makes one too. */
export type Outcome = Words & Readers & { again?: undefined; readonly [came]: true }
export type Why = Refusal | Outcome

export function builtAt(of: { plan: Pick<Plan, 'worktree'>; path: string; stands: Stands; isOffBranch?: boolean }): string
export function offersOf(facts: PressFacts): Press[]
export function stands(press: Press, facts: PressFacts): boolean
export function lostOffers(lost: { isOn: boolean }): Press[]
export function refusalOf(press: Press, facts: PressFacts): Refusal | { needs: FactName } | null
export function goesByItself(refusal: Why): boolean
export function askedAgain(refusal: Why, facts: PressFacts): Refusal | { needs: FactName } | null
export function shownWhy(press: 'Start', facts: PressFacts): string | null
export function shownWhy(press: Exclude<Press, 'Start'>, facts: PressFacts): Parted | null
/** What the dialog that asks how a plan is built cannot offer, and why: null for what it can. */
export type NotOffered = { build: string | null; fresh: string | null; run: string | null }
export function notOffered(facts: PressFacts, isKept?: boolean): NotOffered
export type LandingPress = 'Merge' | 'Pull request' | 'It is merged'
export const LANDINGS_OF: Readonly<Record<LandingPress, 'merge' | 'pr' | 'pr-merged'>>
/**
 * `path`: the plan, or the note of a Resume, whose `step` comes with it. `way`, of a landing: the rules it goes by, the branch to go to
 * first, the step to take, and the branch that has `moved`; `by`, of one that follows a run: its plan's answer. `transcript`, `gaps`: of a
 * Hand off. `Continue` and `Settle`, what a sentence tells the owner to say: `why`, or the `landing` it is about; the deferred item `n`.
 */
type PromptFacts = { path?: string | null; design?: DesignSeen; groups?: readonly Group[]; isAway?: boolean; by?: 'merge' | 'pr'; way?: { rules: string; branch?: string | null; step?: CockpitLandingStep | null; moved?: string | null }; step?: string | null; transcript?: string; gaps?: readonly NoteGap[]; landing?: LandingView | null; why?: string | null; n?: number; kind?: string | null }
export function promptOf(press: 'New session' | 'Resume' | 'Landing' | 'Hand off' | LandingPress, facts: PromptFacts): string
export function promptOf(press: 'Continue', facts: PromptFacts & { landing?: undefined }): string
export function promptOf(press: Press | 'Continue' | 'Settle', facts: PromptFacts): string | null
export type Reader = 'here' | 'there' | 'codex' | 'waiting' | 'ended' | 'goOn' | 'follows'
export function refusalText(refusal: Why, reader?: Reader): Worded
export function inTwo(text: string): Parted | string
export function inParts(refusal: Why, of?: { lead?: string; reader?: Exclude<Reader, 'waiting'> }): Parted
export function notDone(lead: string, refusal: Why, reader?: Reader): Worded
export function reasonOf(refusal: Why): string
export function landsNext(refusal: Why): string
export function landingWords(title: string, view: LandingView, path: string, next?: string): string
export function toMend(why: string, of: { path: string }): Refusal
export function notAnswered(why: string): Refusal
export function landsOff(): Refusal
export function planUnread(): Refusal
export function reportUnread(path: string): Refusal
export function movedOn(into: string): Refusal
export function stillRuns(names: string, n: number, why: string): Refusal
export function waitsOnIt(title: string): string

export function nothingOn(): Refusal
export function stoppedAgain(): Refusal
export function stoppedEarly(kind: 'resume' | 'start' | 'new', path: string): Refusal
export function needsForce(seen: Pick<CockpitSeen, 'status'> & { inner?: CockpitSeen['inner'] }): boolean
export function removalOffers(removal: CockpitRemoval['step'] | null): RemovePress[]
export function heldOpen(by: { session: string | null; isOwn?: boolean }): Refusal
export function removalCut(branch: string | null): Refusal
export function isModeInWay(mode: string | null | undefined): boolean
export function leftOpen(of: { plan: Plan; report: Report | null; worktree?: WorktreeView | null; land?: StatusFacts['land'] }): { words: string; why: string } | null
export function noteBeingWritten(): Refusal
export function stillWorking(): Refusal
export function startDue(): Refusal
export function pickedApart(isOfBranch: boolean): Refusal
export function busyWith(busy: Busy): Refusal
export function runThere(run: RunThere): Refusal
export function buildInHand(build: { title: string; place: string }): Refusal
export function offBase(off: OffBase): Refusal
export function changesThere(changes: Changes): Refusal
export function planInWay(beside: { plan: Plan; isOver: boolean; reportedAt: number | null } | null | undefined, path: string, notedAt?: number): NoWay | null
export function landsFirst(lands: { title: string; command: string }): Refusal
export function noTree(path: string): Refusal
export function brokenTree(path: string): Refusal
export function runsUnread(file: string): Refusal
export function runMayBeOn(file: string): Refusal
export function olderRun(): Refusal
export function noRepository(folder: string): Refusal
export function usesUnread(): Refusal
export function oldTurnOn(): Refusal
export function oldChanged(so?: string): Refusal
export function takenFirst(): Refusal
export function notOurs(path: string, folder: string): Refusal
export function noSuchPlan(name: string, command: string): Refusal
export function noPlan(): Refusal
export function noNotes(): Refusal
export function cardHidden(list: 'deferred' | 'handoffs'): Refusal

export function notCarriedOut(): Outcome
export function notCleared(of?: { instead?: Press; say?: string }): Outcome
export function promptLost(press: 'Hand off' | 'Landing'): Outcome
export function promptKept(isFilled: boolean, text: string): Outcome
export function notMoved(folder: string, words: string | null): Outcome
export function notHandedOff(is: 'interrupted' | 'failed' | 'typed' | 'asks' | 'no note' | 'git unread'): Outcome
export function notHandedOff(is: 'lacks', lacks: string): Outcome
export function noteTaken(claim: Claim | null, now: number): Outcome
export function claimUnwritten(reason: string, text: string): Outcome
export function fileUnread(path: string): Outcome
export function fileUnwritten(path: string, why: string): Outcome
export function folderUnread(folder: string): Outcome
export function folderLinked(folder: string): Outcome
export function loadedAnew(): Outcome
export function pickUnread(pick: 'auto' | 'new'): Outcome
export function pickDropped(why: string, path: string): Outcome
export function notInBackground(words: string | null): Outcome
export function maybeInBackground(words: string): Outcome
export function notBegunThere(why: string, id: string): Outcome
export function gitRefused(words: string, byHand?: string | null): Outcome
export function holdersUnlisted(byHand: string): Outcome
export function folderAside(aside: string): Outcome
export function removalTooLong(folder: string): Outcome
export function folderUnknown(folder: string, prunes: string): Outcome
export function stillAside(aside: string): Outcome
export function removedElsewhere(): Outcome
export function lockedGone(): Outcome
export function landingEnded(is: 'stopped' | 'went on' | 'interrupted' | 'cut off' | 'other work' | 'silent' | 'left' | 'closed'): Outcome

export function runSeen(of: { shownRun: CockpitShownRun | null; aside?: CockpitRun | null; path: string; stands: Stands; isRead: boolean; isTerminal: boolean }): AutoRun | null
export function noteEndOf(of: { isUsed: boolean; isTaken: boolean; isReady: boolean; at?: string | null }): NoteEnd
export function isRunTold(facts: Pick<PressFacts, 'run' | 'report' | 'worktree' | 'plan'>): boolean
export function landingSeen(facts: Pick<PressFacts, 'plan' | 'landing' | 'land'>): LandingView | null
