// What the cockpit draws from: each atom, with one function that reads it and one that changes it. The engine lets
// an atom be read and changed only in the file whose constant it is, and reads `lasts` from a literal at the update.
import { atom, read, update } from 'claude-code'

import type { CockpitAccount, CockpitAgents, CockpitAsk, CockpitAwaited, CockpitAway, CockpitCarried, CockpitClosing, CockpitContext, CockpitDeferred, CockpitDesigning, CockpitEngine, CockpitHand, CockpitHanded, CockpitHandoff, CockpitKnown, CockpitNext, CockpitOptions, CockpitPastLimit, CockpitPicking, CockpitRemoval, CockpitRepo, CockpitRun, CockpitShells, CockpitShownRun, CockpitSnapshot, CockpitStrays, CockpitSubs, CockpitTokens, CockpitUsage, CockpitView, CockpitWaiting, CockpitWorktree, Parted } from '../../types'
import type { Account } from './account.mjs'
import { NO_AGENTS } from './agents.mjs'
import { DEFAULT_OPTIONS } from './settings.mjs'
import type { OtherLanding } from './view.mjs'
import type { Picked } from './worktree'

const viewAtom = atom({ plugin: 'dforge', key: 'view' } as const, 'cards' as CockpitView)
// When each thing that dforge does by itself last came, as the page Automatic shows it.
const actedAtom = atom({ plugin: 'dforge', key: 'acted' } as const, {} as Record<string, number>)
// The number of the last change of the seat, for the drawing alone: where the cockpit stands is `seat`, which a clear does not empty.
const seatAtom = atom({ plugin: 'dforge', key: 'seat' } as const, 0)
// What was said in the conversation while the whole view stands over it, until the next press there.
const coveredAtom = atom({ plugin: 'dforge', key: 'covered' } as const, null as Parted | string | null)
/** Why the last press on a Resume sent nothing, until the next press or the end of a turn. */
const notResumedAtom = atom({ plugin: 'dforge', key: 'notResumed' } as const, null as Parted | null)
const planAtom = atom({ plugin: 'dforge', key: 'plan' } as const, null as string | null)
// Bump a tag when its value's fields change: a reload keeps the old value.
const snapshotAtom = atom({ plugin: 'dforge', key: 'snapshot' } as const, null as CockpitSnapshot | null, { shape: 'snapshot-11' })
const optionsAtom = atom({ plugin: 'dforge', key: 'options' } as const, { ...DEFAULT_OPTIONS } as CockpitOptions, { shape: 'options-4' })
const contextAtom = atom({ plugin: 'dforge', key: 'context' } as const, null as CockpitContext | null)
const usageAtom = atom({ plugin: 'dforge', key: 'usage' } as const, { limits: [], hasReply: false } as CockpitUsage)
// What the session's requests took in and put out, kept with the transcript as the handoff state is.
const tokensAtom = atom({ plugin: 'dforge', key: 'tokens' } as const, { input: 0, cached: 0, output: 0 } as CockpitTokens)
// The conversation's agents, kept beside its tokens; what the session waits for, drawn and never stored.
const agentsAtom = atom({ plugin: 'dforge', key: 'agents' } as const, NO_AGENTS as CockpitAgents)
const waitingAtom = atom({ plugin: 'dforge', key: 'waiting' } as const, null as CockpitWaiting | null)
const subsAtom = atom({ plugin: 'dforge', key: 'subs' } as const, { rows: [], isUnlisted: false, profile: null } as CockpitSubs)
// What Shells draws: what runs beside the session, and what only watches.
const shellsAtom = atom({ plugin: 'dforge', key: 'shells' } as const, { running: [], watching: null } as CockpitShells)
const accountAtom = atom({ plugin: 'dforge', key: 'account' } as const, null as Account | null)
const engineAtom = atom({ plugin: 'dforge', key: 'engine' } as const, null as CockpitEngine | null)
const remoteAtom = atom({ plugin: 'dforge', key: 'remote' } as const, null as boolean | null, { shape: 'remote-2' })
// The theme `/config` names, for the palette.
const themeAtom = atom({ plugin: 'dforge', key: 'theme' } as const, null as string | null)
// This plugin's own version, for the header; null when its manifest cannot be read.
const versionAtom = atom({ plugin: 'dforge', key: 'version' } as const, null as string | null)
const repoAtom = atom({ plugin: 'dforge', key: 'repo' } as const, null as CockpitRepo | null)
// The time the limit rows are drawn at, moved on each minute.
const minuteAtom = atom({ plugin: 'dforge', key: 'minute' } as const, 0)
/** The time that the ages of what runs are drawn from: that of the last beat at which one of them reads otherwise. */
const beatAtom = atom({ plugin: 'dforge', key: 'beat' } as const, 0)
// What the model was told of the budget. Every write keeps it with the
// transcript, so a resume brings it back and /clear starts without it.
const handoffAtom = atom({ plugin: 'dforge', key: 'handoff' } as const, { told: false, noted: null } as CockpitHandoff)
// What Context says of a hand-off: what is due, or where the owner's press of Hand off stands.
export const NO_HAND: CockpitHand = { words: null, isWriting: false, lacks: null }
const handAtom = atom({ plugin: 'dforge', key: 'hand' } as const, NO_HAND)
// What a question the owner has not answered hangs on, kept as the state above is.
const awayAtom = atom({ plugin: 'dforge', key: 'away' } as const, { hasSkill: false, askedAt: null, isTold: false } as CockpitAway)

// What the auto run's question is about.
const askAtom = atom({ plugin: 'dforge', key: 'ask' } as const, null as CockpitAsk | null, { shape: 'ask-4' })
// The repository's auto run, for Plans: this session's or another's.
const runAtom = atom({ plugin: 'dforge', key: 'run' } as const, null as CockpitShownRun | null, { shape: 'run-3' })
/** The landing in this session's hands by its owner's word, until its turn is over. */
const closingAtom = atom({ plugin: 'dforge', key: 'closing' } as const, null as CockpitClosing | null)
// A start that waits for a mode to end, and the session that works on the phase marked in this checkout: both for how the plan stands.
const startsAtom = atom({ plugin: 'dforge', key: 'starts' } as const, null as { plan: string; mode: string } | null)
const workerAtom = atom({ plugin: 'dforge', key: 'worker' } as const, null as { plan: string; id: string } | null)
/** The parts that the plan on show waits for, read only while an auto run of it is offered. */
const awaitedAtom = atom({ plugin: 'dforge', key: 'awaited' } as const, null as { path: string; parts: CockpitAwaited[] } | null)
/** The plan whose run a press in the question begins, until it is there or was refused. */
const startingAtom = atom({ plugin: 'dforge', key: 'starting' } as const, null as string | null)
/** What the owner picked in the start question, until it is carried out or taken back: a fresh load of the plugin before that turn's end forgets the rest, and starts it by this. */
const pickedAtom = atom({ plugin: 'dforge', key: 'picked' } as const, null as Picked | null)
/** The plans whose owner said in this conversation where they are built and how they land. */
const placedAtom = atom({ plugin: 'dforge', key: 'placed' } as const, [] as string[])
// The next step the last answer ended with, for Plans.
const nextAtom = atom({ plugin: 'dforge', key: 'next' } as const, null as CockpitNext | null)
// Whether the list of handoffs stands in Plans by the owner's word; null: they have not said.
const listAtom = atom({ plugin: 'dforge', key: 'list' } as const, null as boolean | null)
const pageAtom = atom({ plugin: 'dforge', key: 'page' } as const, 0)
const worktreeAtom = atom({ plugin: 'dforge', key: 'worktree' } as const, null as CockpitWorktree | null)
// Repo in a linked worktree: its name, and why the last Leave did not leave.
const leaveAtom = atom({ plugin: 'dforge', key: 'leave' } as const, null as { piece: string; refusal: Parted | null } | null)
// What the last press of Copy came to: the folder, and why it is not on the clipboard.
const copiedAtom = atom({ plugin: 'dforge', key: 'copied' } as const, null as { path: string; refusal: string | null } | null)
const handedAtom = atom({ plugin: 'dforge', key: 'handed' } as const, null as CockpitHanded | null)
// The landed worktrees in the main checkout's Repo, and where each one's removal stands.
const removalsAtom = atom({ plugin: 'dforge', key: 'removals' } as const, [] as CockpitRemoval[], { shape: 'removals-3' })
const straysAtom = atom({ plugin: 'dforge', key: 'strays' } as const, null as CockpitStrays | null)
// How the branches of the other plans here landed, or why they did not.
const landingsAtom = atom({ plugin: 'dforge', key: 'landings' } as const, [] as OtherLanding[])
// The plan whose landing a press is sending.
const sendingAtom = atom({ plugin: 'dforge', key: 'sending' } as const, null as string | null)
// What the runs left to the owner here, by plan, and the list of it while that stands in Plans: its page and the picks.
const deferredAtom = atom({ plugin: 'dforge', key: 'deferred' } as const, [] as CockpitDeferred[])
const pickingAtom = atom({ plugin: 'dforge', key: 'picking' } as const, null as CockpitPicking | null)
// Whether the list of designs without a plan stands in Plans, its page, and why the last press of Plan sent nothing.
export const NO_DESIGNING: CockpitDesigning = { isOpen: false, page: 0, said: null }
const designingAtom = atom({ plugin: 'dforge', key: 'designing' } as const, NO_DESIGNING)
// The repository's runs set aside, by plan, for Plans.
const asideAtom = atom({ plugin: 'dforge', key: 'aside' } as const, {} as Record<string, CockpitRun>)
// What this process alone knows of the run it follows: the host holds it through a fresh load of this plugin, and a new process has none.
const knownAtom = atom({ plugin: 'dforge', key: 'known' } as const, null as CockpitKnown | null, { shape: 'known-1' })
// The usage limit that stopped the run of a conversation: it outlasts the run's record, which a Stop makes another and a Dismiss takes away, and a fresh load of this plugin.
const pastLimitAtom = atom({ plugin: 'dforge', key: 'pastLimit' } as const, null as CockpitPastLimit | null)
// The same of the landing after that run.
const carriedAtom = atom({ plugin: 'dforge', key: 'carried' } as const, null as CockpitCarried | null, { shape: 'carried-1' })

type Change<T> = (now: T) => T

export function getView($: any): Promise<CockpitView> {
  return read($, viewAtom)
}
export function putView($: any, change: Change<CockpitView>): Promise<CockpitView> {
  return update($, viewAtom, change)
}
export function getActed($: any): Promise<Record<string, number>> {
  return read($, actedAtom)
}
export function putActed($: any, change: Change<Record<string, number>>): Promise<Record<string, number>> {
  return update($, actedAtom, change)
}
export function getSeat($: any): Promise<number> {
  return read($, seatAtom)
}
export function putSeat($: any, change: Change<number>): Promise<number> {
  return update($, seatAtom, change)
}
export function getCovered($: any): Promise<Parted | string | null> {
  return read($, coveredAtom)
}
export function putCovered($: any, change: Change<Parted | string | null>): Promise<Parted | string | null> {
  return update($, coveredAtom, change)
}
export function getNotResumed($: any): Promise<Parted | null> {
  return read($, notResumedAtom)
}
export function putNotResumed($: any, change: Change<Parted | null>): Promise<Parted | null> {
  return update($, notResumedAtom, change)
}
export function getPlan($: any): Promise<string | null> {
  return read($, planAtom)
}
export function putPlan($: any, change: Change<string | null>): Promise<string | null> {
  return update($, planAtom, change)
}
export function getSnapshot($: any): Promise<CockpitSnapshot | null> {
  return read($, snapshotAtom)
}
export function putSnapshot($: any, change: Change<CockpitSnapshot | null>): Promise<CockpitSnapshot | null> {
  return update($, snapshotAtom, change)
}
export function getOptions($: any): Promise<CockpitOptions> {
  return read($, optionsAtom)
}
export function putOptions($: any, change: Change<CockpitOptions>): Promise<CockpitOptions> {
  return update($, optionsAtom, change)
}
export function getContext($: any): Promise<CockpitContext | null> {
  return read($, contextAtom)
}
export function putContext($: any, change: Change<CockpitContext | null>): Promise<CockpitContext | null> {
  return update($, contextAtom, change)
}
export function getUsage($: any): Promise<CockpitUsage> {
  return read($, usageAtom)
}
export function putUsage($: any, change: Change<CockpitUsage>): Promise<CockpitUsage> {
  return update($, usageAtom, change)
}
export function getTokens($: any): Promise<CockpitTokens> {
  return read($, tokensAtom)
}
export function putTokens($: any, change: Change<CockpitTokens>): Promise<CockpitTokens> {
  return update($, tokensAtom, change, { lasts: 'transcript' })
}
export function getAgents($: any): Promise<CockpitAgents> {
  return read($, agentsAtom)
}
export function putAgents($: any, change: Change<CockpitAgents>): Promise<CockpitAgents> {
  return update($, agentsAtom, change, { lasts: 'transcript' })
}
export function getWaiting($: any): Promise<CockpitWaiting | null> {
  return read($, waitingAtom)
}
export function putWaiting($: any, change: Change<CockpitWaiting | null>): Promise<CockpitWaiting | null> {
  return update($, waitingAtom, change)
}
export function getSubs($: any): Promise<CockpitSubs> {
  return read($, subsAtom)
}
export function putSubs($: any, change: Change<CockpitSubs>): Promise<CockpitSubs> {
  return update($, subsAtom, change)
}
export function getShells($: any): Promise<CockpitShells> {
  return read($, shellsAtom)
}
export function putShells($: any, change: Change<CockpitShells>): Promise<CockpitShells> {
  return update($, shellsAtom, change)
}
export function getAccount($: any): Promise<CockpitAccount | null> {
  return read($, accountAtom)
}
export function putAccount($: any, change: Change<CockpitAccount | null>): Promise<CockpitAccount | null> {
  return update($, accountAtom, change)
}
export function getEngine($: any): Promise<CockpitEngine | null> {
  return read($, engineAtom)
}
export function putEngine($: any, change: Change<CockpitEngine | null>): Promise<CockpitEngine | null> {
  return update($, engineAtom, change)
}
export function getRemote($: any): Promise<boolean | null> {
  return read($, remoteAtom)
}
export function putRemote($: any, change: Change<boolean | null>): Promise<boolean | null> {
  return update($, remoteAtom, change)
}
export function getTheme($: any): Promise<string | null> {
  return read($, themeAtom)
}
export function putTheme($: any, change: Change<string | null>): Promise<string | null> {
  return update($, themeAtom, change)
}
export function getVersion($: any): Promise<string | null> {
  return read($, versionAtom)
}
export function putVersion($: any, change: Change<string | null>): Promise<string | null> {
  return update($, versionAtom, change)
}
export function getRepo($: any): Promise<CockpitRepo | null> {
  return read($, repoAtom)
}
export function putRepo($: any, change: Change<CockpitRepo | null>): Promise<CockpitRepo | null> {
  return update($, repoAtom, change)
}
export function getMinute($: any): Promise<number> {
  return read($, minuteAtom)
}
export function putMinute($: any, change: Change<number>): Promise<number> {
  return update($, minuteAtom, change)
}
export function getBeat($: any): Promise<number> {
  return read($, beatAtom)
}
export function putBeat($: any, change: Change<number>): Promise<number> {
  return update($, beatAtom, change)
}
export function getHandoff($: any): Promise<CockpitHandoff> {
  return read($, handoffAtom)
}
export function putHandoff($: any, change: Change<CockpitHandoff>): Promise<CockpitHandoff> {
  return update($, handoffAtom, change, { lasts: 'transcript' })
}
export function getHand($: any): Promise<CockpitHand> {
  return read($, handAtom)
}
export function putHand($: any, change: Change<CockpitHand>): Promise<CockpitHand> {
  return update($, handAtom, change)
}
export function getAway($: any): Promise<CockpitAway> {
  return read($, awayAtom)
}
export function putAway($: any, change: Change<CockpitAway>): Promise<CockpitAway> {
  return update($, awayAtom, change, { lasts: 'transcript' })
}
export function getAsk($: any): Promise<CockpitAsk | null> {
  return read($, askAtom)
}
export function putAsk($: any, change: Change<CockpitAsk | null>): Promise<CockpitAsk | null> {
  return update($, askAtom, change)
}
export function getRun($: any): Promise<CockpitShownRun | null> {
  return read($, runAtom)
}
export function putRun($: any, change: Change<CockpitShownRun | null>): Promise<CockpitShownRun | null> {
  return update($, runAtom, change)
}
export function getClosing($: any): Promise<CockpitClosing | null> {
  return read($, closingAtom)
}
export function putClosing($: any, change: Change<CockpitClosing | null>): Promise<CockpitClosing | null> {
  return update($, closingAtom, change)
}
export function getStarts($: any): Promise<{ plan: string; mode: string } | null> {
  return read($, startsAtom)
}
export function putStarts($: any, change: Change<{ plan: string; mode: string } | null>): Promise<{ plan: string; mode: string } | null> {
  return update($, startsAtom, change)
}
export function getWorker($: any): Promise<{ plan: string; id: string } | null> {
  return read($, workerAtom)
}
export function putWorker($: any, change: Change<{ plan: string; id: string } | null>): Promise<{ plan: string; id: string } | null> {
  return update($, workerAtom, change)
}
export function getAwaited($: any): Promise<{ path: string; parts: CockpitAwaited[] } | null> {
  return read($, awaitedAtom)
}
export function putAwaited($: any, change: Change<{ path: string; parts: CockpitAwaited[] } | null>): Promise<{ path: string; parts: CockpitAwaited[] } | null> {
  return update($, awaitedAtom, change)
}
export function getStarting($: any): Promise<string | null> {
  return read($, startingAtom)
}
export function putStarting($: any, change: Change<string | null>): Promise<string | null> {
  return update($, startingAtom, change)
}
export function getPicked($: any): Promise<Picked | null> {
  return read($, pickedAtom)
}
export function putPicked($: any, change: Change<Picked | null>): Promise<Picked | null> {
  return update($, pickedAtom, change)
}
export function getPlaced($: any): Promise<string[]> {
  return read($, placedAtom)
}
export function putPlaced($: any, change: Change<string[]>): Promise<string[]> {
  return update($, placedAtom, change)
}
export function getNext($: any): Promise<CockpitNext | null> {
  return read($, nextAtom)
}
export function putNext($: any, change: Change<CockpitNext | null>): Promise<CockpitNext | null> {
  return update($, nextAtom, change)
}
export function getList($: any): Promise<boolean | null> {
  return read($, listAtom)
}
export function putList($: any, change: Change<boolean | null>): Promise<boolean | null> {
  return update($, listAtom, change)
}
export function getPage($: any): Promise<number> {
  return read($, pageAtom)
}
export function putPage($: any, change: Change<number>): Promise<number> {
  return update($, pageAtom, change)
}
export function getWorktree($: any): Promise<CockpitWorktree | null> {
  return read($, worktreeAtom)
}
export function putWorktree($: any, change: Change<CockpitWorktree | null>): Promise<CockpitWorktree | null> {
  return update($, worktreeAtom, change)
}
export function getLeave($: any): Promise<{ piece: string; refusal: Parted | null } | null> {
  return read($, leaveAtom)
}
export function putLeave($: any, change: Change<{ piece: string; refusal: Parted | null } | null>): Promise<{ piece: string; refusal: Parted | null } | null> {
  return update($, leaveAtom, change)
}
export function getCopied($: any): Promise<{ path: string; refusal: string | null } | null> {
  return read($, copiedAtom)
}
export function putCopied($: any, change: Change<{ path: string; refusal: string | null } | null>): Promise<{ path: string; refusal: string | null } | null> {
  return update($, copiedAtom, change)
}
export function getHanded($: any): Promise<CockpitHanded | null> {
  return read($, handedAtom)
}
export function putHanded($: any, change: Change<CockpitHanded | null>): Promise<CockpitHanded | null> {
  return update($, handedAtom, change)
}
export function getRemovals($: any): Promise<CockpitRemoval[]> {
  return read($, removalsAtom)
}
export function putRemovals($: any, change: Change<CockpitRemoval[]>): Promise<CockpitRemoval[]> {
  return update($, removalsAtom, change)
}
export function getStrays($: any): Promise<CockpitStrays | null> {
  return read($, straysAtom)
}
export function putStrays($: any, change: Change<CockpitStrays | null>): Promise<CockpitStrays | null> {
  return update($, straysAtom, change)
}
export function getLandings($: any): Promise<OtherLanding[]> {
  return read($, landingsAtom)
}
export function putLandings($: any, change: Change<OtherLanding[]>): Promise<OtherLanding[]> {
  return update($, landingsAtom, change)
}
export function getSending($: any): Promise<string | null> {
  return read($, sendingAtom)
}
export function putSending($: any, change: Change<string | null>): Promise<string | null> {
  return update($, sendingAtom, change)
}
export function getDeferred($: any): Promise<CockpitDeferred[]> {
  return read($, deferredAtom)
}
export function putDeferred($: any, change: Change<CockpitDeferred[]>): Promise<CockpitDeferred[]> {
  return update($, deferredAtom, change)
}
export function getPicking($: any): Promise<CockpitPicking | null> {
  return read($, pickingAtom)
}
export function putPicking($: any, change: Change<CockpitPicking | null>): Promise<CockpitPicking | null> {
  return update($, pickingAtom, change)
}
export function getDesigning($: any): Promise<CockpitDesigning> {
  return read($, designingAtom)
}
export function putDesigning($: any, change: Change<CockpitDesigning>): Promise<CockpitDesigning> {
  return update($, designingAtom, change)
}
export function getAside($: any): Promise<Record<string, CockpitRun>> {
  return read($, asideAtom)
}
export function putAside($: any, change: Change<Record<string, CockpitRun>>): Promise<Record<string, CockpitRun>> {
  return update($, asideAtom, change)
}
export function getKnown($: any): Promise<CockpitKnown | null> {
  return read($, knownAtom)
}
export function putKnown($: any, change: Change<CockpitKnown | null>): Promise<CockpitKnown | null> {
  return update($, knownAtom, change)
}
export function getPastLimit($: any): Promise<CockpitPastLimit | null> {
  return read($, pastLimitAtom)
}
export function putPastLimit($: any, change: Change<CockpitPastLimit | null>): Promise<CockpitPastLimit | null> {
  return update($, pastLimitAtom, change)
}
export function getCarried($: any): Promise<CockpitCarried | null> {
  return read($, carriedAtom)
}
export function putCarried($: any, change: Change<CockpitCarried | null>): Promise<CockpitCarried | null> {
  return update($, carriedAtom, change)
}
