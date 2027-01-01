// Leave, Merge, Pull request and It is merged; one merge at a time.

import type { CockpitLandingStep, CockpitClosing } from '../../types'
import type { Made } from './branches.mjs'
import { CLAIMS_FOLDER, claimFrom, claimText, isMergeStale, MERGE_STALE_MS, mergeClaimName, mergeLostWords, mergeTakenWords, mergeTurnWords, moreTurnWords, moreWords, closeThereWords, closeWhereWords } from './claims.mjs'
import { NO_REMOTE, addsPlaceOnly, ownersLine, answersTaken, baseOf, baseWhy, closeLookWords, landingStep, landingNow, toldIn, withLanding } from './landing.mjs'
import type { CloseLooks } from './landing.mjs'
import { withoutControls } from './meter.mjs'
import { LANDINGS_OF, buildInHand, changesThere, goesByItself, offBase, promptOf, refusalOf, stillWorking } from './press.mjs'
import type { Changes, LandingPress, OffBase, PressFacts, Refusal } from './press.mjs'
import { folderKey, ownersLines, pieceName, parsePlan, parseReport, placeOf, worktreeFolder } from './model.mjs'
import type { GoodReport, Plan } from './model.mjs'
import { closeOf, cutText } from './run.mjs'
import { handoffLines } from './settings.mjs'
import { homeOf, slash } from './storage'
import { notFilledWords } from './view.mjs'
import type { LandingView, OtherLanding } from './view.mjs'
import { getSnapshot, getContext, getRepo, getClosing, putClosing, getWorktree, putWorktree, putLeave, putCopied, putHanded, getLandings, putLandings, putSending } from './state'
import { changeLanding, landingAt, landingFile, mainAt, readLanding, readLandings } from './answers'
import type { Live } from './answers'
import { PLAN_PATH, budgetNow, tell } from './budget'
import { clearConversation, leaveRun, sendOrKeep, submit } from './judge'
import { WENT_ON, alongWhy, builtNext, hasMoved, homeNow, keepLanding, landingPlan, landingTurn, landsApart, landsHere, looseAt, missingWords, standsFor, sweptUp, sweptWords, tipOf, uncovered, unreviewed, waitsWords } from './landself'
import type { OwnLanding } from './landself'
import { holdsStill, mayPress } from './facts'
import type { PressAt } from './facts'
import { COMMAND, HOOK_LIST_MS, MINUTE_MS, mem } from './memory'
import { branchAt, currentRoot, isReadable, listPieces, madeAt, plansIn, readBranch, readContext, readFiles, realOf, standsAt } from './plans'
import { acted } from './project'
import { gitAt } from './remove'
import { readRepo, rulesOf, skillsOf } from './repo'
import { ownSessions } from './resume'
import { isLive, isOnDefault, readRun, thenTitle, within } from './run'
import { focus, reopenRepo } from './seat'
import { NOT_CLEARED, landsIn, refusedBy, say, sayFreed, whyNot, wordsOf } from './start'
import { landingHome, placeWords, planText, requested, subsAgain, withBase } from './subs'
import type { BuiltAt } from './subs'
import { isShown, later } from './waits'
import { firstLine, mainRootOf } from './worktree'

/** Takes this session from its worktree to the main checkout: ExitWorktree keep, and after its silent no-op in a session that did not enter, /cd. Why it did not; null once it went. */
async function leaveWorktree($: any, mainRoot: string): Promise<string | null> {
  const called = await $.tool.call({ tool: 'ExitWorktree', action: 'keep' }).catch((error: unknown) => ({ isError: true, text: String((error as Error)?.message ?? error) }))
  return hasMovedBy(called) ? null : cdTo($, mainRoot)
}

/** Takes this session to the checkout that a plan lands in. ExitWorktree goes back to the folder where the session was started, and from there the host lets it into any worktree. Why it is not there; null once it is. */
export async function goHome($: any, home: string, mainRoot: string): Promise<string | null> {
  const isThere = async () => folderKey(await currentRoot($)) === folderKey(home)
  if (await isThere()) return null
  if (folderKey(home) === folderKey(mainRoot)) return (await leaveWorktree($, mainRoot)) ?? ((await isThere()) ? null : cdTo($, mainRoot))
  if (folderKey(await currentRoot($)) !== folderKey(mainRoot)) await $.tool.call({ tool: 'ExitWorktree', action: 'keep' }).catch(() => undefined)
  if (await isThere()) return null
  return (await enterWorktree($, home)) ?? ((await isThere()) ? null : `this session did not get into ${withoutControls(home)}.`)
}

/** Takes this session into a worktree: EnterWorktree, and where that is refused /cd. Why it did not; null once it went. */
async function enterWorktree($: any, folder: string): Promise<string | null> {
  const called = await $.tool.call({ tool: 'EnterWorktree', path: folder }).catch((error: unknown) => ({ isError: true, text: String((error as Error)?.message ?? error) }))
  return hasMovedBy(called) ? null : cdTo($, folder)
}

export const hasMovedBy = (called: any): boolean => called !== null && called !== undefined && !called.isError && called.deny === undefined

/** /cd to a folder: why the session is not there; null once it is. */
async function cdTo($: any, folder: string): Promise<string | null> {
  // A refusal may come back as words, the session left where it was, or be thrown.
  const ran = await $.command.run({ command: 'cd', args: folder }).then(
    (answer: any) => ({ words: firstLine(answer?.text), isThrown: false }),
    (error: unknown) => ({ words: firstLine((error as Error)?.message ?? error), isThrown: true }),
  )
  if (!ran.isThrown && folderKey(await currentRoot($)) === folderKey(folder)) return null
  return `/cd was refused: ${withoutControls(ran.words.replace(/\.$/, '') || 'the session stayed where it is')}.`
}

/** How long the host waits for a press that is still at work: it gives one ten seconds, and then writes into the chat that dforge did not answer. */
const ANSWER_MS = 1000
/** Answers a press once it is done, or while it goes on: its row says what it does. */
export function answersSoon($: any) {
  return async (press: () => unknown): Promise<void> => void (await within($, Promise.resolve(press()), ANSWER_MS))
}

/** The presses at work: one that leaves, lands or plans sends into this conversation, one removes, one rereads. A second of the same kind meanwhile does nothing. */
export const pressing = new Map<'send' | 'remove' | 'reread' | 'hand', { mayClear: boolean; isLeave: boolean }>()
/** `mayClear`: whether this press may clear the conversation for its prompt, as one in the desktop app never does. */
export async function pressOnce<T>(what: 'send' | 'remove' | 'reread' | 'hand', press: () => Promise<T>, mayClear = true, isLeave = false): Promise<T | undefined> {
  if (pressing.has(what)) return undefined
  pressing.set(what, { mayClear, isLeave })
  try {
    return await press()
  } finally {
    pressing.delete(what)
  }
}

/** The same for Leave, Plan, Plan them and the landings: `tell` puts beside the button why `act` did not go, null once it did, and of a second press that one is at work. */
export async function pressSend(press: 'Leave' | 'Plan' | 'Plan them' | LandingPress, act: () => Promise<string | Refusal | null>, tell: (words: string | null, why: string | Refusal | null) => Promise<unknown>, mayClear = true): Promise<void> {
  const say = (why: string | Refusal | null) => tell(why === null ? null : wordsOf(why), why)
  const other = pressing.get('send')
  const beside = other === undefined ? null : refusalOf(press, { sending: other.isLeave ? 'leave' : 'prompt' })
  if (beside !== null && !('needs' in beside)) await say(beside)
  else await pressOnce('send', async () => say(await act().catch(refusedBy)), mayClear, press === 'Leave')
}

/** Leave: refused as Resume is, else the session goes to the main checkout, which the cockpit then draws. */
export async function pressLeave($: any): Promise<void> {
  await pressSend('Leave', () => leaveHere($), why => putLeave($, now => (now === null ? null : { ...now, refusal: why })))
}
async function leaveHere($: any): Promise<string | Refusal | null> {
  const here = await currentRoot($)
  const mainRoot = await mainRootOf($, here)
  if (folderKey(here) === folderKey(mainRoot)) return null
  const why = (await mayPress($, 'Leave', { root: here, path: '', given: { sending: null } })).refusal ?? (await leaveWorktree($, mainRoot))
  if (why !== null) return why
  await readFiles($, true).catch(() => undefined)
  // The button goes with the worktree, and the ring with it, as after a removal: Repo stands again before the ring is put on its title.
  await reopenRepo($)
  await focus($, 'repo-title')
  return null
}

const COPIED_MS = 2000
const NO_CLIPBOARD = 'Not copied: no clipboard here.'
const NOT_COPIED: Record<string, string> = { 'no-surface': NO_CLIPBOARD, 'no-clipboard': NO_CLIPBOARD, unanswered: 'Perhaps not copied: no answer came.', refused: 'Not copied: another plugin refused it.' }
let copiedNo = 0

/** Puts `text` on the clipboard of that surface: why it is not there, null once it is. */
async function copyOn($: any, text: string, surface: string): Promise<string | null> {
  const failed = (reason?: string) => NOT_COPIED[reason ?? ''] ?? `Not copied: ${whyNot(reason)}`
  return $.ui.copy({ text, surface }).then((answer: any) => (answer.isCopied ? null : failed(answer.reason)), () => failed())
}

/** Copy: the checkout's whole folder goes on the clipboard of the surface it was pressed on, and the button says so for two seconds; else Repo says why, until the next press. */
export async function pressCopy($: any, surface: string): Promise<void> {
  const [repo, id] = await Promise.all([getRepo($), $.session.id()])
  const path = repo?.repo?.path
  if (!path) return
  const no = (copiedNo += 1)
  const refusal = await copyOn($, path, surface)
  // Another conversation shows nothing of this one's press (G3.34).
  if ((await $.session.id()) !== id) return
  await putCopied($, () => ({ path, refusal }))
  // A later press has its own two seconds.
  if (refusal === null) $.clock.after(COPIED_MS, () => void (no === copiedNo && putCopied($, () => null).catch(() => undefined)))
}

/** The prompt that last went into the input, or may have, and when: a second press right behind it adds nothing. */
let filledLast: { line: string; at: number } | null = null
let handedNo = 0

/** Puts `line` into the input unless a draft stands there: why it did not go, null once it did. It goes behind what the app does not tell of. */
async function fillWith($: any, line: string): Promise<string | null> {
  const typed = (await $.prompt.read().catch(() => null))?.text ?? ''
  if (typed.trim() !== '') return 'Nothing added: your input holds text.'
  const { isFilled, refusal } = await $.prompt.fill({ text: line, mode: 'append' }).catch(() => ({ isFilled: false }))
  if (isFilled || refusal === 'unanswered') filledLast = { line, at: await $.clock.now() }
  return isFilled ? null : (notFilledWords(refusal) ?? `Not put in: ${whyNot(null)}`)
}

/** Copy prompt and Put in input: what Resume would send or the sentence to say, for its owner to send. The button says for two seconds that it went; else the card says why not, with the prompt whole, until the next press. */
export async function pressHanded($: any, label: string, at: string, line: string | undefined, surface: string): Promise<void> {
  if (line === undefined) return
  const isCopy = label === 'Copy prompt'
  if (!isCopy && filledLast?.line === line && (await $.clock.now()) - filledLast.at < COPIED_MS) return
  const id = await $.session.id()
  const no = (handedNo += 1)
  const why = await (isCopy ? copyOn($, line, surface) : fillWith($, line))
  // Another conversation shows nothing of this one's press (G3.34).
  if ((await $.session.id()) !== id) return
  await putHanded($, () => ({ at, line, did: why !== null ? null : isCopy ? ('copied' as const) : ('filled' as const), why }))
  // A later press has its own two seconds.
  if (why === null) $.clock.after(COPIED_MS, () => void (no === handedNo && putHanded($, () => null).catch(() => undefined)))
}

/** Whether a turn that has made no request yet is on, for a prompt that has just gone in. */
export async function isTurnDue($: any): Promise<boolean> {
  const { state } = await $.session.info().catch(() => ({ state: undefined }))
  return (state ?? mem.doing).status === 'busy'
}
export async function requestDue($: any): Promise<string | null> {
  return (await isTurnDue($)) ? stillWorking().why : null
}

/**
 * Where a plan that is pressed to land goes: `as`, by press.d.mts; `home`, the checkout that it lands in, in words `place`;
 * where it was `built`; the plan with its base, and its `branch`. What a reading of it leaves for the next ones and for the
 * prompt: Git's `copy` of its home, and what was met there, which the owner's next press goes past once it was told.
 */
export type Lands = { as: NonNullable<PressFacts['landsAs']>; home: string; place: string; built: BuiltAt; plan: Plan | null; branch: string | null; copy?: any; claim?: ToldClaim; words?: ToldWords }
type Landing = (typeof LANDINGS_OF)[LandingPress]

/** Merge, Pull request and It is merged: the Close prompt sent, or why not, shown under the buttons of the row that was pressed, which says `sending…` from the first moment on. `piece`: another plan's row. */
export async function pressLanding($: any, label: LandingPress, piece?: string, mayClear = true): Promise<void> {
  const shown = (await getSnapshot($))?.shown ?? null
  const of = piece ?? (shown === null ? null : pieceName(shown.path))
  let asked: PressAt = { root: '', path: shown?.path ?? '' }
  let isFirst = false
  const act = async (): Promise<string | Refusal | null> => {
    isFirst = true
    await putSending($, () => of)
    const due = piece === undefined ? await shownLanding($, LANDINGS_OF[label]) : await rowLanding($, LANDINGS_OF[label], piece)
    if (due === null) return piece === undefined ? null : whyNot(null)
    asked = { ...due, given: { ...due.given } }
    return landAs($, label, { ...due, given: { ...due.given, sending: null } })
  }
  await pressSend(label, act, async (words, why) => {
    if (of !== null) {
      if (why !== null && typeof why !== 'string' && goesByItself(why)) inWay.set(of, { press: label, why, words: words!, asked })
      else inWay.delete(of)
    }
    if (piece !== undefined) await putLandings($, list => list.map(one => (one.piece === piece ? { ...one, refusal: words } : one)))
    else await putWorktree($, now => (now !== null && now.path === shown?.path && now.land ? { ...now, land: { ...now.land, refusal: words } } : now))
    if (isFirst) await putSending($, () => null)
  }, mayClear)
}

/** The press of a landing as the rules take it. `here`: the checkout that it was pressed in. */
type DueLanding = PressAt & { lands: () => Promise<Lands>; here: string }
/** Worked out once, when it is first asked for. */
const once = <T,>(make: () => Promise<T>): (() => Promise<T>) => {
  let made: Promise<T> | null = null
  return () => (made ??= make())
}

/** That of the plan on show; null where its buttons went since. */
async function shownLanding($: any, landing: Landing): Promise<DueLanding | null> {
  const shown = (await getSnapshot($))?.shown ?? null
  const before = await getWorktree($)
  if (shown === null || shown.plan === null || before?.path !== shown.path || !before.land) return null
  const { path, plan, stands } = shown
  const here = await currentRoot($)
  const mainRoot = await mainRootOf($, here)
  return { root: here, here, path, given: { plan, land: before.land, landing: before.landing ?? null }, lands: once(() => shownLands($, { path, plan, here, mainRoot, isHere: stands === 'here' }, landing)) }
}

/** The same on another plan's row: its file says where it was built, for its folder may stand on its branch alone. Null where that cannot be read. */
async function rowLanding($: any, landing: Landing, piece: string): Promise<DueLanding | null> {
  const here = await currentRoot($)
  const mainRoot = await mainAt($, here)
  const record = await readLanding($, await landingFile($, mainRoot, piece)).catch(() => null)
  if (record === null) return null
  const { path, branch = null } = record
  const row = (await getLandings($)).find(one => one.piece === piece)
  const lands = async (): Promise<Lands> => {
    // One of a worktree of the owner's has no Worktree line: its file says the folder.
    const own = record.at && !record.worktree && (await $.fs.exists(`${record.at}/${path}`).catch(() => false)) ? record.at : null
    const at = record.worktree ? worktreeFolder({ worktree: record.worktree }, mainRoot) : own
    if (at === null) return landsAtHome(mainRoot, { at: mainRoot, path, mainRoot }, here, null, branch)
    const live = await planText($, `${at}/${path}`)
    return landsFrom($, { at, path, mainRoot }, here, (await planText($, `${mainRoot}/${path}`)) ?? live, live, landing)
  }
  return { root: mainRoot, here, path, given: { isRow: true, landing: row?.landing ?? null, canStop: row?.canStop === true }, lands: once(lands) }
}

/** The folder of a plan that stands in a worktree of the owner's alone, whose Worktree line nobody wrote: from the main checkout only its file can say it. */
export const ownPlace = (plan: Plan, at: string, mainRoot: string): { at?: string } => (plan.worktree === null && folderKey(at) !== folderKey(mainRoot) ? { at: slash(at) } : {})

const HERE = 'this checkout'
/** A plan that lands in the checkout that built it. */
const landsAtHome = (home: string, built: BuiltAt, here: string, plan: Plan | null, branch: string | null): Lands =>
  ({ as: 'here', home, place: folderKey(home) === folderKey(here) ? HERE : placeWords(home, built.mainRoot), built, plan, branch })

/** Where the plan on show lands from `here`: from its own worktree, and never from another one that carries a copy of it. `isHere`: it stands here. */
async function shownLands($: any, { path, plan, here, mainRoot, isHere }: { path: string; plan: Plan; here: string; mainRoot: string; isHere: boolean }, landing: Landing): Promise<Lands> {
  const isInside = folderKey(here) !== folderKey(mainRoot)
  if (plan.worktree === null && !(isInside && isHere)) return { ...landsAtHome(mainRoot, { at: mainRoot, path, mainRoot }, here, plan, plan.branch), ...(isInside ? { as: 'elsewhere' } : {}) }
  const at = isInside && isHere ? here : worktreeFolder({ worktree: plan.worktree! }, mainRoot)
  const lands = await landsFrom($, { at, path, mainRoot }, here, plan, folderKey(at) === folderKey(here) ? plan : await planText($, `${at}/${path}`), landing)
  if (!isInside || lands.as === 'here') return lands
  const own = ownPlace(plan, at, mainRoot)
  await changeLanding($, await landingFile($, mainRoot, pieceName(path)), one => (one === null ? undefined : { ...one, ...own })).catch(() => null)
  return lands
}

/** Where a plan lands that a worktree built: in the plan's home. On a new branch of its own checkout that is this one, as the main checkout's own land there. `live`: the plan as it stands where it was built, `plan` as the pane has it. */
async function landsFrom($: any, built: BuiltAt, here: string, plan: Plan | null, live: Plan | null, landing: Landing): Promise<Lands> {
  const { at, mainRoot } = built
  // The copy that the pane has may be from before its branch was made.
  const own = plan?.from ? plan : (live ?? plan)
  const based = landing === 'pr-merged' && own !== null ? await requested($, mainRoot, { ...own, pullRequest: own.pullRequest ?? live?.pullRequest ?? null }) : own
  const home = await landingHome($, built, based)
  const branch = based?.branch ?? null
  if (folderKey(home) === folderKey(at)) return landsAtHome(home, built, here, based, branch)
  // A request leaves that checkout as it is.
  const isApart = landsApart({ at, mainRoot, home }) && landing === 'pr'
  return { as: isApart ? 'apart' : 'home', home, place: placeWords(home, mainRoot), built, plan: based, branch }
}

/** Lands it, or says why not: the session goes first to where this step of the landing is taken. */
async function landAs($: any, press: LandingPress, due: DueLanding): Promise<string | Refusal | null> {
  const { refusal } = await mayPress($, press, due)
  if (refusal !== null) return refusal
  const landing = LANDINGS_OF[press]
  const { as, home, built, plan, branch } = await due.lands()
  const { at, path, mainRoot } = built
  const isApart = as !== 'here' && landsApart({ at, mainRoot, home })
  const step = as === 'here' ? null : landingStep({ isApart, landing, isBehind: isApart && landing === 'merge' && (await isBehindAt($, mainRoot, plan)), isBrought: true })
  const stands = standsFor(step, at, home)
  const left = as === 'here' && folderKey(stands) === folderKey(due.here) ? null : await goHome($, stands, mainRoot)
  if (left !== null) return left
  // What Git then refuses there for a file of the owner's ends the landing.
  const isAway = as === 'here' && branch !== null && (await readBranch($, home)) !== branch
  const unsent = await sendClose($, promptOf(press, { path: `${at}/${path}`, way: { rules: rulesOf($), step, branch: isAway ? branch : null } })!)
  if (as !== 'here' && folderKey(due.here) !== folderKey(mainRoot)) void readRepo($, true).catch(() => undefined)
  return unsent
}

/** Whether the branch that a merge of `plan` goes into has something that the plan's lacks. */
async function isBehindAt($: any, mainRoot: string, plan: Plan | null): Promise<boolean> {
  if (plan === null || plan.branch === null) return false
  const into = await landsIn($, mainRoot, plan, await $.vcs.detect({ path: mainRoot }).catch(() => null), 'merge')
  return into !== null && hasMoved($, { mainRoot, by: 'merge', into }, plan)
}

/** What the last press on a landing was refused for, by its plan, where that goes with its reason. */
const inWay = new Map<string, { press: LandingPress; why: Refusal; words: string; asked: PressAt }>()
let refusalsSeenAt = 0
/** A refusal goes once its reason does: nobody has to press again to hear that. */
export async function lookInWay($: any): Promise<void> {
  const now = await $.clock.now()
  if (inWay.size === 0 || now - refusalsSeenAt < REFUSALS_MS) return
  refusalsSeenAt = now
  for (const [piece, one] of [...inWay]) {
    const { press, why, words, asked } = one
    if ((await holdsStill($, press, why, asked).catch(() => true)) || inWay.get(piece) !== one) continue
    inWay.delete(piece)
    await putWorktree($, seen => (seen !== null && seen.land?.refusal === words && pieceName(seen.path) === piece ? { ...seen, land: { ...seen.land, refusal: null } } : seen))
    await putLandings($, list => list.map(row => (row.piece === piece && row.refusal === words ? { ...row, refusal: null } : row)))
  }
}
const REFUSALS_MS = 15_000

/** How long the making of a worktree may still write into the plan's copy here: its step 2 comes right after the folder. */
const MAKING_MS = 5 * MINUTE_MS
/** What the owner wrote into the main checkout's copy of a plan that the worktree at `folder` builds, and that the live one lacks: the landing takes that copy away. Nothing when nobody wrote into it since the worktree was made. */
async function moreHere($: any, mainRoot: string, folder: string, path: string): Promise<string[]> {
  const [written, made] = await Promise.all([`${mainRoot}/${path}`, `${folder}/.git`].map(file => $.fs.stat(file).then((one: any) => Number(one.mtimeMs), () => null)))
  if (written !== null && made !== null && written - made < MAKING_MS) return []
  const [copy, live] = await Promise.all([mainRoot, folder].map(at => $.fs.read(`${at}/${path}`).catch(() => null)))
  return copy === null || live === null ? [] : ownersLines(copy, live)
}

type ToldWords = { copy: string; said: string }
/** What the owner was last told of it, by the copy it stands in: pressed again while that says the same, the plan lands. */
let toldWords: ToldWords | null = null
/** Those lines, which count as told from here on. */
export async function tellMore($: any, mainRoot: string, folder: string, path: string): Promise<string[]> {
  const more = await moreHere($, mainRoot, folder, path)
  if (more.length > 0) toldWords = { copy: `${mainRoot}/${path}`, said: more.join('\n') }
  return more
}
/** The same, but nothing when the owner was told of them before. */
async function untoldMore($: any, mainRoot: string, folder: string, path: string): Promise<string[]> {
  const before = toldWords
  const more = await tellMore($, mainRoot, folder, path)
  return before?.copy === `${mainRoot}/${path}` && before.said === more.join('\n') ? [] : more
}
/** What a press finds of it, and whether the owner was told before; null when the copy says no more. */
export async function ownWordsAt($: any, lands: Lands): Promise<NonNullable<PressFacts['ownWords']> | null> {
  const { home, built: { at, path, mainRoot } } = lands
  const more = await moreHere($, home, at, path)
  const said = moreWords(more, placeWords(home, mainRoot))
  if (said === null) return null
  lands.words = { copy: `${home}/${path}`, said: more.join('\n') }
  return { said, isTold: toldWords?.copy === lands.words.copy && toldWords.said === lands.words.said }
}
export const tellOwnWords = ({ words }: Lands): void => void (toldWords = words ?? null)

/** The build in hand where a plan lands; null for none. Of this checkout's own auto run another rule has asked already. */
export async function buildThere($: any, { home, place }: Pick<Lands, 'home' | 'place'>): Promise<{ title: string; place: string } | null> {
  const run = place === HERE ? null : await readRun($, home)
  const title = run !== null && isLive(run) ? await thenTitle($, home, run.plan) : await buildAt($, home)
  return title === null ? null : { title, place }
}
/** Why a plan that the checkout at `home` built itself does not land by itself while another is built there; null for none. */
export async function buildRefusal($: any, home: string): Promise<string | null> {
  const build = await buildThere($, { home, place: HERE })
  return build === null ? null : buildInHand(build).why
}

/** Whether the owner stopped this landing, or went on in its conversation, while the cockpit was about to send its prompt. */
export const isTheirs = (own: OwnLanding): boolean => mem.ownLanding !== own || own.isTaken

/** Sends a Close prompt into this session, which then carries it out; why not, null once it went. The cockpit's own, of the landing `own`, is never left in the input: nobody is there to send it. */
export async function sendClose($: any, text: string, own: OwnLanding | null = null): Promise<string | null> {
  // A press has asked that before anything moved.
  const copy = own !== null && closeOf(text)?.landing === 'pr' ? await $.vcs.detect({ path: await currentRoot($) }).catch(() => null) : null
  if (copy !== null && !copy.remote) return `${NO_REMOTE}.`
  // A landing that waited may have gone in since the press was looked at.
  const uncleared = (own === null ? landsHere() : null) ?? (await clearPastLine($, own === null))
  if (uncleared !== null) return uncleared
  await heardClose($, text)
  if (own !== null) {
    if (!isTheirs(own)) return (await submit($, text, own)) ? null : 'the prompt did not go in.'
    mem.closing = null
    return WENT_ON
  }
  if (!(await sendOrKeep($, text, () => false))) await putClosing($, () => null)
  return null
}

/** Clears the conversation for a prompt of the cockpit's, but only past three quarters of the handoff budget; why it could not, null when the prompt may go in. `isPressed`: for the press at work, which may stand on a surface that clears nothing. */
export async function clearPastLine($: any, isPressed = true): Promise<string | null> {
  if (isPressed && pressing.get('send')?.mayClear === false) return null
  if (!(await isPastClearLine($))) return null
  const session = await clearConversation($)
  if (session === null) return NOT_CLEARED
  ownSessions.add(session)
  // A landing that this was done for is the new conversation's.
  await keepLanding($).catch(() => undefined)
  await leaveRun($, 'cleared').catch(() => undefined)
  // The clear took them along; nobody saw it but for a press.
  const again = subsAgain.splice(0)
  if (!isPressed) for (const words of again) say($, words)
  return null
}

/** Whether the context is over 75% of the handoff budget, as the Context card reads it; false with no reading. */
async function isPastClearLine($: any): Promise<boolean> {
  await readContext($).catch(() => undefined)
  const context = await getContext($)
  if (context === null || typeof context.tokens !== 'number') return false
  return context.tokens > 0.75 * handoffLines(await budgetNow($), context.window).first
}

const LISTED = 3
/** The first three of these names, and how many more there are. */
export const firstOf = (names: readonly string[]): string => String(withoutControls(`${names.slice(0, LISTED).join(', ')}${names.length > LISTED ? `, and ${names.length - LISTED} more` : ''}`))

/** The base branch of a plan that a checkout is not on, null while it is; where none is known, as with no remote for a part's parent, main or master. */
function offDefault(copy: any, plan: Plan | null, made: Made): string | null {
  if (!copy) return null
  const wanted = baseOf(plan, made, copy)
  if (wanted) return copy.branch === wanted ? null : wanted
  return isOnDefault(copy) ? null : 'main or master'
}

/** How much of the owner's line in a plan is shown. */
const OWNERS_LINE = 60
const DESIGN_PATH = /^docs\/dforge\/work\/[\w.-]+\/design\.md$/

/**
 * Whether what is uncommitted in the plan or the design at `path` keeps the
 * plan of `branch` from no landing, for dforge writes there and nobody commits
 * it on the owner's branch. In a plan, where it is built: lines that a
 * committed one gets as its worktree is made, and that of its pull request as
 * it is opened; and the owner's answers, where it was committed before them:
 * of the plan that lands only those that stand in it as it is built, `live`,
 * for another is one that they changed since. In a design, anything, for each
 * part that is planned writes into its roadmap: but not when the branch changes
 * that design too, over which Git refuses the merge. Null for what is not in its
 * way, else the path as it is told, a plan's with the first line that is the
 * owner's: nobody sees by the name alone which one dforge did not write.
 */
async function inItsWayAs($: any, mainRoot: string, path: string, branch: string | null, live: string | null): Promise<string | null> {
  if (DESIGN_PATH.test(path)) {
    if (branch === null) return path
    const ran = await gitAt($, mainRoot, ['--no-optional-locks', 'diff', '--name-only', `HEAD...refs/heads/${branch}`, '--', path])
    return ran.exitCode === 0 && ran.stdout.trim() === '' ? null : path
  }
  if (!PLAN_PATH.test(path)) return path
  const ran = await gitAt($, mainRoot, ['--no-optional-locks', 'diff', '-U0', '--no-color', '--no-ext-diff', '--no-textconv', 'HEAD', '--', path])
  if (ran.exitCode !== 0) return path
  const textAt = (file: string): Promise<string> => $.fs.read(file).catch(() => '')
  const [copy, built] = [await textAt(`${mainRoot}/${path}`), live === null ? null : await textAt(live)]
  if (addsPlaceOnly(ran.stdout, copy, built)) return null
  const line = String(withoutControls(ownersLine(ran.stdout, copy, built) ?? '')).trim()
  return line === '' ? path : `${path}, at "${cutText(line, OWNERS_LINE)}"`
}

/** The branch that is out in the checkout that the plan lands in, where it is not the plan's base; null while it is. */
export async function offBaseAt($: any, lands: Lands): Promise<OffBase | null> {
  const { home, place, plan, built: { mainRoot } } = lands
  const copy = (lands.copy = await $.vcs.detect({ path: home }).catch(() => null))
  const made = await madeAt($, mainRoot)
  const wanted = offDefault(copy, await withBase($, mainRoot, plan, made), made)
  return wanted === null ? null : { place, now: copy?.branch ?? null, wanted }
}

/** The tracked files that lie changed there and are in the landing's way; null for none. */
export async function changesIn($: any, { home, place, plan, built }: Lands): Promise<Changes | null> {
  const status = await $.vcs.status({ path: home }).catch(() => null)
  const changed: string[] = Array.isArray(status?.changes) ? status.changes.filter((one: any) => one.state !== 'untracked').map((one: any) => String(one.path)) : []
  const tracked = (await Promise.all(changed.map(path => inItsWayAs($, home, path, plan?.branch ?? null, path === built.path ? `${built.at}/${path}` : null)))).filter((one): one is string => one !== null)
  return tracked.length === 0 ? null : { place, n: tracked.length, names: firstOf(tracked) }
}

/** Whether Git knows a remote there, as far as it says. */
export async function remoteAt($: any, lands: Lands): Promise<boolean> {
  if (lands.copy === undefined) lands.copy = await $.vcs.detect({ path: lands.home }).catch(() => null)
  return lands.copy === null || Boolean(lands.copy.remote)
}

/** Close's step 2 for a landing by itself of `plan`, read in the checkout it lands in, `home`: off the plan's base branch, a build in hand there, tracked files changed; null when none. */
export async function closeRefusal($: any, home: string, plan: Plan | null, built: BuiltAt): Promise<string | null> {
  const lands: Lands = { as: 'home', home, place: placeWords(home, built.mainRoot), built, plan, branch: plan?.branch ?? null }
  const off = await offBaseAt($, lands)
  if (off !== null) return offBase(off).why
  const build = await buildThere($, lands)
  if (build !== null) return buildInHand(build).why
  const changes = await changesIn($, lands)
  return changes === null ? null : changesThere(changes).why
}

/** The title of a plan being built in the checkout at `at`: a phase marked, no report, standing there; null for none. */
export async function buildAt($: any, at: string): Promise<string | null> {
  const { found } = await plansIn($, at, (await listPieces($, at, true)).listings)
  const going = found.filter(one => one.plan.closed === null && one.report === null && one.plan.marked)
  if (going.length === 0) return null
  const branch = await branchAt($, at)
  for (const one of going) if ((await standsAt($, at, one.plan, branch)) === 'here') return String(withoutControls(one.plan.title))
  return null
}

/** The merge claim of the checkout at `at`, which a plan lands in, in the claims' folder. */
export async function mergeFile($: any, at: string): Promise<string> {
  return `${await homeOf($)}/${CLAIMS_FOLDER}/${mergeClaimName(await realOf($, at))}`
}
type ToldClaim = { file: string; path: string; session: string; at: number }
/** The merge claim a press for the plan at `path` was refused for: pressed again for that plan while the claim stands, within its ten minutes, it is taken all the same. */
let toldClaim: ToldClaim | null = null
/** Whether `claim` in `file` is the one that a press for the plan at `path` was refused for, told of within the claim's ten minutes. */
const isToldOf = (file: string, path: string, claim: { session: string } | null, now: number): boolean =>
  toldClaim !== null && toldClaim.file === file && toldClaim.path === path && toldClaim.session === claim?.session && now - toldClaim.at <= MERGE_STALE_MS

/** Another session's merge claim in `file`, fresh; null for none. */
export async function claimInWay($: any, file: string): Promise<{ session: string; at: number } | null> {
  const text = await $.fs.read(file).catch(() => null)
  const claim = text === null ? null : claimFrom(text)
  return claim === null || isMergeStale(claim, await $.clock.now()) || ownSessions.has(claim.session) || claim.session === (await $.session.id()) ? null : claim
}

/** Another session's merge claim of the checkout that the plan lands in, and whether it was told to a press; null for none. */
export async function claimAt($: any, lands: Lands): Promise<NonNullable<PressFacts['claim']> | null> {
  const file = await mergeFile($, lands.home)
  const claim = await claimInWay($, file)
  const at = await $.clock.now()
  if (claim === null) {
    // The claim told of has gone: a later one of the same session refuses anew.
    if (toldClaim?.file === file) toldClaim = null
    return null
  }
  const { path } = lands.built
  lands.claim = { file, path, session: claim.session, at }
  return { ...claim, isTold: isToldOf(file, path, claim, at) }
}
export const tellClaim = ({ claim }: Lands): void => void (toldClaim = claim ?? null)

/** The Close this session carries out in the checkout that the plan lands in, `home`: from its prompt until the plan's copy there, `main`, has its Landed line, a clear, or the session's end, in a run no further than to the next prompt. `at`, `path`: where the plan was built, and its path there. `turn`: its own, by `turnsBegun`. `step`: which part of a landing into a worktree of the owner's its turn carries out, where standsFor says. `isLast`: it is over with that turn, or with the one that runs behind it. `known`: what was last read of its plan, which stands while the merge has the plan's files aside, in a later turn too. */
export type Closing = { mainRoot: string; home: string; main: string; at: string; path: string; landing: 'merge' | 'pr' | 'pr-merged'; isTold: boolean; turn: number; step?: CockpitLandingStep | undefined; isLast?: boolean; known?: { title: string; into: string } | undefined }

/** The owner's next prompt after a Close that they typed into a run: the way out is open no longer, for nobody is at the prompt of the turns to come. One typed before the turn of that Close is over leaves it to that turn, begun or not. */
export function closePassed(text: string): void {
  if (mem.closing === null || !mem.isRunOn || closeOf(text) !== null || text.trim().startsWith(`/${COMMAND}`)) return
  mem.closing = mem.isTurnLive || mem.turnsBegun < mem.closing.turn ? { ...mem.closing, isLast: true } : null
}

/** The stamp under way: the next one, and the giving back, go by the version that it leaves. */
let stamping: Promise<void> | null = null

/** A Close prompt, typed or sent by a press, in the checkout that its plan lands in: this session is closing that plan. */
export async function heardClose($: any, text: string): Promise<void> {
  const close = closeOf(text)
  if (close === null) return
  const here = await currentRoot($)
  const mainRoot = await mainRootOf($, here)
  // Typed, a path may go from this folder on.
  const whole = close.plan.startsWith('docs/dforge/') ? `${here}/${close.plan}` : close.plan
  const at = whole.indexOf('/docs/dforge/')
  if (at === -1) return
  const path = whole.slice(at + 1)
  // And it may name the copy here: what lands is the worktree's, where its Worktree line says.
  const own = await planText($, `${here}/${path}`)
  const folder = own?.worktree ? worktreeFolder({ worktree: own.worktree }, mainRoot) : whole.slice(0, at)
  // In the middle of a landing the merge has the plan's files aside: its home was found before.
  // But a request may have gone to another branch than its plan's base: where it is merged is asked anew.
  const known = mem.closing?.path === path && (close.landing !== 'pr-merged' || mem.closing.landing === 'pr-merged') ? mem.closing.home : mem.ownLanding?.path === path ? homeNow(mem.ownLanding) : null
  const there = (await planText($, `${folder}/${path}`)) ?? own
  const home = known ?? (await landingHome($, { at: folder, path, mainRoot }, close.landing === 'pr-merged' ? await requested($, mainRoot, there) : there))
  if (folderKey(here) !== folderKey(standsFor(close.step, folder, home))) return
  const main = `${home}/${path}`
  // One that its owner typed names none, and is heard where it lands.
  const step = close.step ?? (close.landing !== 'pr' && landsApart({ at: folder, mainRoot, home }) ? 'home' : undefined)
  // The step `branch` lands nothing: it is over with its own turn.
  mem.closing = { mainRoot, home, main, at: folder, path, landing: close.landing, isTold: false, turn: mem.turnsBegun + 1, known: mem.closing?.main === main ? mem.closing.known : undefined, step, ...(step === 'branch' ? { isLast: true } : {}) }
  await showClosing($).catch(() => undefined)
}

/** The row of its plan says that it lands: from its prompt to the end of its turn. The cockpit's own landing after a run has its words in the plan's file. */
async function showClosing($: any): Promise<void> {
  const now = mem.closing
  if (now === null || mem.ownLanding !== null) return
  const plan = await planText($, now.main)
  // A plan that names its base is told at once, whatever the engine is slow at.
  const made = await madeAt($, now.mainRoot)
  const named = now.landing === 'merge' ? baseOf(await withBase($, now.mainRoot, plan, made), made, {}) : null
  const into = named ?? (await landsIn($, now.mainRoot, plan, await $.vcs.detect({ path: now.mainRoot }).catch(() => null), now.landing === 'merge' ? 'merge' : 'pull request')) ?? 'the default branch'
  const piece = pieceName(now.path)
  if (mem.closing?.path !== now.path) return
  if (plan !== null) mem.closing.known = { title: plan.title || piece, into }
  const known = mem.closing.known ?? { title: '', into }
  await putClosing($, (): CockpitClosing => ({ piece, ...known, by: now.landing === 'merge' ? 'merge' : 'pull request' }))
}

/** What stands in the place of the buttons of `piece` while this session lands it. After a reload none is in hand, whatever the state still says. */
export const closingRow = (closes: CockpitClosing | null, piece: string, sending: string | null): { landing: LandingView } | null =>
  closes !== null && mem.closing !== null && sending === null && closes.piece === piece ? { landing: { state: 'landing', by: closes.by, into: closes.into } } : null

/** The other plans' landings as they are drawn, in the pane and on the card above the input alike: those of `getLandings`, the one in this session's hands as `closingRow` has it, also where its plan is neither on show nor told of there, for a merge moves the plan's files aside. One whose plan was never read has no row. `shown`: the path of the plan on show. */
export function landingsDrawn({ landings, closes, sending, shown }: { landings: readonly OtherLanding[]; closes: CockpitClosing | null; sending: string | null; shown: string | null }): OtherLanding[] {
  const rowOf = (piece: string) => {
    const own = closingRow(closes, piece, sending)
    return own === null ? null : { ...own, canStop: true }
  }
  const rows = landings.map(one => ({ ...one, ...rowOf(one.piece) }))
  if (closes === null || closes.title === '' || (shown !== null && pieceName(shown) === closes.piece) || landings.some(one => one.piece === closes.piece)) return rows
  const own = rowOf(closes.piece)
  return own === null ? rows : [...rows, { piece: closes.piece, title: closes.title, ...own }]
}

/** A plan that landed by its owner's word is told in a row of its own, as after a run: the pane goes on to another plan, and no other word stays. */
async function keepLanded($: any, { mainRoot, main, path }: Closing): Promise<void> {
  const text = await $.fs.read(main)
  const plan = parsePlan(text)
  const view = landingNow(plan, null, [])
  if (view === null) return
  const now = await $.clock.now()
  const facts = { root: mainRoot, piece: pieceName(path), path, title: plan.title }
  await changeLanding($, await landingFile($, mainRoot, facts.piece), one => withLanding(one ?? answersTaken(null, text, facts), view, now))
  mem.landingsReadAt = 0
}

/** The same at once: the row says that it is merged before the one of its landing goes. What the owner is still to be told: the parts of its design that can start now. */
export async function tellLanded($: any, done: Closing): Promise<string> {
  await keepLanded($, done).catch(() => undefined)
  const freed = await sayFreed($, done.at, done.mainRoot, done.path, [])
  if (!(await isShown($).catch(() => false))) return freed
  await readFiles($, true).catch(() => undefined)
  await readLandings($).catch(() => undefined)
  return freed
}

/** Whether the closing's plan has landed: its main copy has its Landed line. */
export async function hasLanded($: any, main: string): Promise<boolean> {
  return ((await planText($, main))?.landed ?? null) !== null
}

/** At a closing turn's start: the claim is taken, a stale one or one told of taken over; another session's fresh one leaves the words for the turn. */
export async function takeMerge($: any): Promise<void> {
  if (mem.closing === null) return
  await showClosing($).catch(() => undefined)
  const { home, main, path } = mem.closing
  if (await hasLanded($, main)) {
    mem.closing = null
    return
  }
  // A request opens beside whatever lands meanwhile.
  if (mem.closing?.step === 'request') return tellClosing($)
  const file = await mergeFile($, home)
  const [session, now] = await Promise.all([$.session.id(), $.clock.now()])
  ownSessions.add(session)
  const own = claimText(session, now)
  const made = await $.fs.write(file, own, { ifVersion: 0 })
  if (made?.isSet) {
    holdMerge($, file, made.version)
    await tellClosing($)
    return
  }
  const { version } = await $.fs.stat(file)
  const claim = claimFrom(await $.fs.read(file))
  // The cockpit's own landing takes no claim over by itself, whatever a press was told of.
  const lands = landingTurn()
  const isTold = lands === null && isToldOf(file, path, claim, now)
  if (claim !== null && !ownSessions.has(claim.session) && !isTold && !isMergeStale(claim, now)) {
    if (lands !== null) {
      lands.isBeaten = true
      later($, () => keepLanding($))
    }
    await tell($, mergeTurnWords(claim))
    return
  }
  const over = await $.fs.write(file, own, { ifVersion: version })
  if (!over?.isSet) return
  holdMerge($, file, over.version)
  await tellClosing($)
  // Of a claim pressed over a second time the owner was told.
  if (!isTold && (claim === null || !ownSessions.has(claim.session))) await tell($, mergeTakenWords(claim, now))
}

/** The claim is this turn's from here on: stamped each minute, for a turn that waits at a permission prompt takes no step. */
function holdMerge($: any, file: string, version: number): void {
  mem.mergeHeld?.beat.cancel()
  mem.mergeHeld = { file, version, beat: $.clock.every(MINUTE_MS, () => void stampMerge($).catch(() => undefined)) }
  if (toldClaim?.file === file) toldClaim = null
}

/** Once a Close: where it stands, and what the main checkout's copy of the plan says more, of which a typed one had nobody told. */
async function tellClosing($: any): Promise<void> {
  if (mem.closing === null || mem.closing.isTold) return
  const { mainRoot, home, path, main, at, step } = mem.closing
  await tellWhere($)
  // The copy there goes with the merge alone.
  if (standsFor(step, at, home) === at && step !== undefined) return
  const more = await untoldMore($, home, at, path)
  if (more.length > 0) await tell($, moreTurnWords(more, main, placeWords(home, mainRoot)))
}

/** Once a Close, pressed or typed: where this session stands, whatever folder a cd left its shell in, its rules, and what the cockpit sees of the branch. */
async function tellWhere($: any): Promise<void> {
  if (mem.closing === null || mem.closing.isTold) return
  const now = { ...mem.closing, isTold: true }
  mem.closing = now
  const looks = await within($, closeLooks($, now).catch(() => null), HOOK_LIST_MS)
  acted($, 'informs')
  await tell($, [now.step === 'branch' || now.step === 'request' ? closeThereWords(now.at) : closeWhereWords(now.home, folderKey(now.home) === folderKey(now.mainRoot)), closeLookWords({ ...looks, isLate: looks === null, landing: now.landing, skills: skillsOf($), step: now.step ?? null })].filter(Boolean).join(' '))
}

/** A plan whose files Git took off the disk with its branch, as they stand at that branch's last commit; null when git does not have them. */
async function onItsBranch($: any, mainRoot: string, path: string, branch: string): Promise<Live | null> {
  const [text, report] = await Promise.all([path, placeOf(path).report].map(file => gitAt($, mainRoot, ['show', `refs/heads/${branch}:${file}`])))
  if (text!.exitCode !== 0) return null
  return { plan: parsePlan(text!.stdout), report: report!.exitCode === 0 ? parseReport(report!.stdout) : null, items: [] }
}

/** What the cockpit sees of the branch as a Close begins: what the landing after a run asks before its prompt goes out, for whoever lands it. What the card has told its owner is not asked of them again. */
async function closeLooks($: any, { at, path, mainRoot, home, landing }: Closing): Promise<CloseLooks> {
  const own = landingTurn()
  if (own !== null) return { isAfterRun: true, others: own.loose }
  const [record, here] = [await landingAt($, mainRoot, path), await landingPlan($, { at, path, mainRoot, home })]
  const live = here ?? (record?.branch ? await onItsBranch($, mainRoot, path, record.branch) : null)
  if (live === null) return {}
  const made = await madeAt($, mainRoot)
  const plan = await withBase($, mainRoot, live.plan, made)
  const copy = await $.vcs.detect({ path: mainRoot }).catch(() => null)
  const by = landing === 'merge' ? 'merge' : 'pull request'
  const [base, into] = [baseOf(plan, made, copy), await landsIn($, mainRoot, plan, copy, by)]
  const known = { branch: plan.branch, into, isPart: plan.isPart }
  if (landing === 'pr-merged' || plan.branch === null || into === null) return known
  const place = { at, path, mainRoot, into, by, known: [] } as const
  // Where another branch is out nothing that lies here is of that plan's build.
  const [tip, loose, waits] = [await tipOf($, place, plan), here === null ? null : await looseAt($, place), await builtNext($, at, path, plan.branch)]
  const swept = tip === null || !record?.theirs ? null : await sweptUp($, { ...place, theirs: record.theirs }, tip)
  const card = toldIn(record, await $.clock.now())
  const told = card !== null && 'why' in card ? card.why : null
  const report = tip !== null && isReadable(live.report) ? (live.report as GoodReport) : null
  const doubts = [
    report === null ? null : ((await uncovered($, place, live, tip!)) ?? (report.review.read === null ? null : await unreviewed($, place, report, tip!))),
    plan.from === null || plan.from.branch === base ? null : baseWhy(plan, made, copy, null),
    waits === null ? null : waitsWords(waits),
    // Made from another plan's branch, what lies before it is not its base's, and the line above has said so.
    landing === 'pr' && plan.from?.branch === base ? await alongWhy($, mainRoot, plan, copy) : null,
    loose === null || loose.missing.length === 0 ? null : missingWords(loose.missing),
    swept === null || swept.length === 0 || told === sweptWords(swept) ? null : `its commits hold ${firstOf(swept)}, which the owner had changed and not committed`,
  ].filter((one): one is string => one !== null && one !== told)
  return { ...known, doubts, hasMoved: await hasMoved($, place, plan), others: loose?.others ?? [] }
}

/** At each later step of that turn, and each minute, the claim is stamped anew. */
export function stampMerge($: any): Promise<void> {
  return (stamping ??= stampHeld($).finally(() => (stamping = null)))
}

/** One stamp. The session hears it when another one has taken its claim, before it goes on. */
async function stampHeld($: any): Promise<void> {
  const kept = mem.mergeHeld
  if (kept === null) return
  const done = await $.fs.write(kept.file, claimText(await $.session.id(), await $.clock.now()), { ifVersion: kept.version })
  if (done?.isSet) return void (kept.version = done.version)
  // A stamp that the disk refused may have left the file half written: only another session's claim is a lost one.
  const stat = await $.fs.stat(kept.file).catch(() => null)
  const claim = stat === null ? null : claimFrom(await $.fs.read(kept.file))
  if (claim === null || ownSessions.has(claim.session)) return void (kept.version = stat?.version ?? 0)
  kept.beat.cancel()
  if (mem.mergeHeld !== kept) return
  mem.mergeHeld = null
  await tell($, mergeLostWords(claim))
}

/** At the turn's end, whatever it did, the claim is given back; a plan landed ends the closing, and so does, with its own turn, a prompt that came after it in a run. */
export async function giveMerge($: any): Promise<void> {
  const kept = mem.mergeHeld
  mem.mergeHeld = null
  kept?.beat.cancel()
  await stamping?.catch(() => undefined)
  if (kept !== null) await $.fs.remove(kept.file, { ifVersion: kept.version }).catch(() => undefined)
  const done = mem.closing
  if (done !== null) {
    const isLanded = await hasLanded($, done.main)
    const freed = isLanded && mem.ownLanding === null ? await tellLanded($, done) : ''
    if (freed !== '') say($, freed)
    if (mem.closing === done && (isLanded || (done.isLast === true && mem.turnsBegun >= done.turn))) mem.closing = null
  }
  // One typed in the middle of a turn has its own still to come.
  if (mem.closing === null || mem.turnsBegun >= mem.closing.turn) await hideClosing($)
}

export async function hideClosing($: any): Promise<void> {
  if ((await getClosing($)) !== null) await putClosing($, () => null)
}
