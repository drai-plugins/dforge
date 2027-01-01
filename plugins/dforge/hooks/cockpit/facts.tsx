// What a press goes by: each fact read anew as a rule of press.mjs asks for it, and the one way to ask whether a press goes.

import type { CockpitRun } from '../../types'
import { sessionsIn } from './agents.mjs'
import { folderKey, parseReport, pieceName, placeOf } from './model.mjs'
import type { Plan } from './model.mjs'
import { asideRuns, isTurnElsewhere } from './run.mjs'
import { askedAgain, refusalOf, refusalText } from './press.mjs'
import type { FactName, OnRecord, Press, PressFacts, Refusal, Why } from './press.mjs'
import { hasShort } from './handoff'
import { landingFact } from './landself'
import type { ItselfAt } from './landself'
import { stoodOf } from './judge'
import { buildAt, buildThere, changesIn, claimAt, firstOf, isTurnDue, offBaseAt, ownWordsAt, pressing, remoteAt, tellClaim, tellOwnWords } from './land'
import type { Lands } from './land'
import { COMMAND, HOOK_LIST_MS, SHORT, mem } from './memory'
import { foundHere } from './plans'
import { blockerAt, factsNow, held, inOlder, isBusy, isHeld, isLive, ownerFilesAt, planNow, planSoon, readRun, runsAt, runsKeptAt, settledRun, uncommittedAt, within } from './run'
import type { PlanAt } from './run'
import { partsAwaited, permissionMode } from './start'
import { planText } from './subs'
import { isInTurn } from './work'
import { agentsListed, isBackground } from './worktree'
import { begunNow, busyNow, hasTalked, runInWay, resumeWay } from './resume'
import type { Resumed } from './resume'

/**
 * What is pressed and who asks. `root`: the checkout; `path`: the plan. `isSetAside`: the run on record there gives way
 * to this start. `of`: whether the record is the run that the press was asked about, and still the stop it was due for.
 * `isThere`: `root` is the worktree that the plan is built in, and the press was here, in the main checkout.
 * `plan`: the plan, where the press has read it already, with what it says in `given`.
 * `to`: the checkout that a plan is made in, and how the owner knows it.
 * `due`: what a Resume sends, `isHanding` for the note that was just written for a Hand off.
 * `lands`: of a landing, where the plan goes, worked out once nothing in this session holds it back.
 * `itself`: of a landing by itself, the plan as it was just read where it was built, and what it knows of its landing.
 * `left`: what the owner said of the files that a stopped session left. `given`: what the press itself has settled.
 */
export type PressAt = {
  root: string
  path: string
  isSetAside?: boolean
  isThere?: boolean
  plan?: PlanAt | null
  of?: { isAsked: (run: CockpitRun) => boolean; isSame: (run: CockpitRun) => boolean }
  to?: { root: string; place: string }
  due?: Resumed
  isHanding?: boolean
  lands?: () => Promise<Lands>
  itself?: ItselfAt
  left?: readonly string[]
  given?: PressFacts
}
/** `plan`: the plan as this press read it, where a rule asked for it. `home`: the checkout where a Resume goes on, with the path of its plan there, null for none. */
export type Pressed = { refusal: Refusal | null; facts: PressFacts; plan: PlanAt | null; home: Home }
type Home = { root: string; path: string | null }

/** How long a session that was named as being at work in a checkout lets the owner's second press go by. */
const BESIDE_MS = 10 * 60_000
const besideTold = new Map<string, number>()
/** The Run line of a Codex run that the owner was told of here, by its plan: with their next press what they asked for is done all the same. */
const codexTold = new Map<string, string>()

/** Whether the owner was told here that Codex has the plan, by the line that stands there now; with none there is nothing to tell. */
export const isCodexTold = (at: string, path: string, { codexRun }: Plan): boolean => codexRun === null || codexTold.get(`${at}/${path}`) === codexRun
export const tellCodex = (at: string, path: string, { codexRun }: Plan): void => void (codexRun !== null && codexTold.set(`${at}/${path}`, codexRun))

/** A session of this profile in the middle of a turn in the checkout at `at`, and whether it was named here within ten minutes; null for nobody, and where the list cannot be read. */
export async function atWorkIn($: any, at: string, path: string): Promise<{ id: string; isTold: boolean } | null> {
  const [list, own, now] = await Promise.all([within($, agentsListed($, 0), HOOK_LIST_MS), $.session.id(), $.clock.now()])
  const other = sessionsIn(list ?? [], at).find(one => isInTurn(one, own))
  return other === undefined ? null : { id: other.id, isTold: now - (besideTold.get(besideKey(at, path, other.id)) ?? -Infinity) < BESIDE_MS }
}
const besideKey = (at: string, path: string, id: string): string => `${at}\n${path}\n${id}`
export async function tellAtWork($: any, at: string, path: string, id: string): Promise<void> {
  besideTold.set(besideKey(at, path, id), await $.clock.now())
}
/** The press that went by it is over: the next one is told again. */
export const forgetAtWork = (at: string, path: string, id: string): void => void besideTold.delete(besideKey(at, path, id))

/** A stored record as the rules take it: read now, or the very one that a change of it is written against. */
export function onRecordOf(run: CockpitRun | null, { root, path, of }: PressAt, now: number): { onRecord: OnRecord | null; run: PressFacts['run'] } {
  if (run === null) return { onRecord: null, run: 'offer' }
  const isHere = isHeld(run, root)
  const title = (foundHere?.root === root ? foundHere.found.find(one => one.path === run.plan)?.plan.title : undefined) ?? pieceName(run.plan)
  return {
    onRecord: { run, isHere, title, isAtWork: isHere && isBusy(), isTurnOn: !isHere && isTurnElsewhere(run, now), isAsked: of?.isAsked(run) ?? true, isSame: of?.isSame(run) ?? true },
    run: run.plan !== path ? null : run.state === 'finished' ? 'offer' : { record: run, isElsewhere: isLive(run) && !isHere, isTurnRunning: isHere && mem.isTurnLive, canGoOn: mem.isTerminal, retryAt: null },
  }
}

/** The run on record in the checkout, and whether the plan has a stopped one of its own there, which a start goes on with: that one, or one set aside. */
export async function keptRun($: any, at: string, path: string): Promise<{ run: CockpitRun | null; isKept: boolean; now: number }> {
  const [runs, now] = [await runsAt($, at), await $.clock.now()]
  const { run } = settledRun(runs, at, now)
  return { run, now, isKept: (run?.state === 'stopped' && run.plan === path) || Object.hasOwn(asideRuns(runs, at), path) }
}

/** A plan as its worktree has it. One that is on show and has its report there goes by the copy shown: its landing hangs on that one, and the words are those of its row. */
async function thereFact($: any, { root, path }: PressAt): Promise<PressFacts> {
  const [report, drawn] = await Promise.all([$.fs.read(`${root}/${placeOf(path).report}`).then(parseReport).catch(() => null), factsNow($)])
  if (report === null || drawn?.path !== path || drawn.plan === null) return { plan: await planText($, `${root}/${path}`), report, land: undefined }
  return { plan: drawn.plan, report, land: undefined, ...(drawn.worktree?.kind === 'report' ? { worktree: drawn.worktree, land: drawn.land ?? null, landing: drawn.landing ?? null } : {}) }
}

/** What a plan that was read says of itself. What is known of its worktree and of its landing is what Plans last read, where the plan is on show with the same report. */
export async function saidBy($: any, path: string, plan: PlanAt | null): Promise<PressFacts & { at: PlanAt | null }> {
  const drawn = await factsNow($)
  const isShown = drawn?.path === path
  const starts = { path, isTerminal: mem.isTerminal, startsAfter: mem.modeWait?.due.plan === path ? 'its mode' : null }
  if (plan === null || plan.text === '') return { ...starts, plan: null, at: null }
  const hasLooked = isShown && (drawn.report != null) === plan.hasReport
  return { ...starts, plan: plan.plan, report: plan.report, stands: plan.stands, isOffBranch: plan.isOffBranch, worktree: isShown ? (drawn.worktree ?? null) : null, land: hasLooked ? (drawn.land ?? null) : undefined, landing: hasLooked ? (drawn.landing ?? null) : null, isInSubs: isShown && drawn.isInSubs === true, stood: stoodOf(plan.text), at: plan }
}

/** One fact, read now, by its name; what was read along with it comes too. */
async function readFact($: any, press: Press, name: FactName, at: PressAt, plan: PlanAt | null, facts: PressFacts): Promise<PressFacts & { at?: PlanAt | null; home?: Home }> {
  const { root, path } = at
  switch (name) {
    case 'lands': return { lands: mem.ownLanding?.isSent === true ? { title: mem.ownLanding.title, command: hasShort ? SHORT : COMMAND } : null }
    case 'isWriting': return { isWriting: mem.writing !== null }
    case 'runsUnread': {
      const kept = await runsKeptAt($, root)
      return { runsUnread: kept.isUnread ? kept.path : null }
    }
    case 'atWork': return { atWork: await atWorkIn($, root, path) }
    case 'plan': return at.isThere ? thereFact($, at) : saidBy($, path, at.given?.by === 'goOn' ? await planSoon($, root, path) : await planNow($, root, path))
    case 'builds': {
      const other = held === null || held.root === root ? null : await readRun($, held.root)
      return { builds: isLive(other) ? other : null }
    }
    case 'onRecord': return at.isSetAside ? { onRecord: null, run: 'offer' } : onRecordOf(await readRun($, root), at, await $.clock.now())
    case 'waitsFor': return { waitsFor: await partsAwaited($, root, plan!) }
    case 'blocker': return { blocker: await blockerAt($, root, plan!) }
    case 'isCodexTold': return { isCodexTold: isCodexTold(root, path, facts.plan!) }
    case 'mode': return { mode: (await permissionMode($)) ?? null }
    case 'isOlder': return { isOlder: (await inOlder($, root)) !== null }
    case 'isBackground': return { isBackground: await isBackground($) }
    case 'standsThere': {
      const list = await agentsListed($, 0)
      const one = sessionsIn(list ?? [], root)[0]
      return { standsThere: list === null ? 'unread' : one === undefined ? null : { id: one.id, worktree: root } }
    }
    case 'busy': return { busy: await busyNow($, press === 'Hand off') }
    case 'runInWay': return { runInWay: await runInWay($, root, at.to?.root ?? root) }
    case 'hasPlan': return { hasPlan: await $.fs.exists(`${root}/${placeOf(path).folder}/plan.md`).catch(() => false) }
    case 'isTurnDue': return { isTurnDue: await isTurnDue($) }
    case 'sending': {
      const other = pressing.get('send')
      return { sending: other === undefined ? null : other.isLeave ? 'leave' : 'prompt' }
    }
    case 'landsAs': return { landsAs: (await at.lands!()).as }
    case 'offBase': return { offBase: await offBaseAt($, await at.lands!()) }
    case 'dirty': return { dirty: await changesIn($, await at.lands!()) }
    case 'claim': return { claim: await claimAt($, await at.lands!()) }
    case 'ownWords': return { ownWords: await ownWordsAt($, await at.lands!()) }
    case 'hasRemote': return { hasRemote: await remoteAt($, await at.lands!()) }
    case 'build': {
      if (at.lands !== undefined) return { build: await buildThere($, await at.lands()) }
      const title = await buildAt($, at.to!.root)
      return { build: title === null ? null : { title, place: at.to!.place } }
    }
    case 'hasTalked': return { hasTalked: await hasTalked($) }
    case 'begun': return { begun: begunNow() }
    case 'way': {
      const { way, home, path: there, plan: beside } = await resumeWay($, root, at.due!, at.isHanding === true)
      return { way, plan: beside, isInto: at.due!.target.kind !== 'plan' && folderKey(home) !== folderKey(root), home: { root: home, path: there } }
    }
    // A record that cannot be read there ends no start: its session says what is wrong with it.
    case 'hasRunThere': return { hasRunThere: await keptRun($, root, path).then(({ isKept }) => isKept, () => true) }
    case 'changes': {
      if (at.left !== undefined) return { changes: { files: await ownerFilesAt($, root, path, at.left), folders: {}, conflicts: { n: 0, words: '' } } }
      const open = await uncommittedAt($, root, path)
      return { changes: { files: open?.files ?? null, folders: open?.folders ?? {}, conflicts: { n: open?.conflicts.length ?? 0, words: firstOf(open?.conflicts ?? []) } } }
    }
    default: return at.itself === undefined ? (at.given ?? {}) : landingFact($, name, at.itself, facts)
  }
}

type Asked = ReturnType<typeof refusalOf>
/** What `ask` answers once each fact that it goes by was read, each as it asks for it, and no more. */
async function answered($: any, press: Press, asked: PressAt, ask: (facts: PressFacts) => Asked): Promise<Pressed & { at: PressAt }> {
  let at = asked
  let home: Home = { root: at.root, path: null }
  // Not read is not the same as none: a rule that goes by it asks.
  let facts: PressFacts = { path: at.path, plan: undefined, isTerminal: mem.isTerminal, waitsFor: undefined, ...at.given }
  let plan: PlanAt | null = at.plan ?? null
  for (;;) {
    const refusal = ask(facts)
    if (refusal === null || !('needs' in refusal)) return { refusal, facts, plan, home, at }
    const { at: read, home: found, ...more } = await readFact($, press, refusal.needs, at, plan, facts)
    if (read !== undefined) plan = read
    // What is asked from here on is asked of the place that it goes on in.
    if (found !== undefined) {
      home = found
      at = { ...at, root: found.root, path: found.path ?? at.path }
    }
    if (more[refusal.needs] === undefined) throw new Error(`the cockpit does not know "${refusal.needs}"`)
    facts = { ...facts, ...more }
  }
}

/**
 * Whether `press` goes: its rules in their order, each fact read as the first
 * of them asks for it, and no more. What lets a second press of the owner's go
 * is told from here on.
 */
export async function mayPress($: any, press: Press, asked: PressAt): Promise<Pressed> {
  const { at, ...found } = await answered($, press, asked, facts => refusalOf(press, facts))
  const { refusal, facts } = found
  if (refusal?.again === 'codex') tellCodex(at.root, at.path, facts.plan!)
  if (refusal?.again === 'claim') tellClaim(await at.lands!())
  if (refusal?.again === 'ownWords') tellOwnWords(await at.lands!())
  if (refusal?.again === 'atWork') await tellAtWork($, at.root, at.path, facts.atWork!.id)
  // A Resume may be held back once more, by its note's claim: that press is not to name this session anew.
  else if (facts.atWork?.isTold && press !== 'Resume') forgetAtWork(at.root, at.path, facts.atWork.id)
  return found
}

/** Whether `refusal`, which `press` met, still holds in the same words: its own rule asked anew, and no other. */
export async function holdsStill($: any, press: Press, refusal: Why, asked: PressAt): Promise<boolean> {
  const { refusal: now } = await answered($, press, asked, facts => askedAgain(refusal, facts))
  return now !== null && refusalText(now) === refusalText(refusal)
}

/** Why `press` does not go by `run`, the very record that a change of it is written against: what else it goes by is in `facts`, and nothing is read here. */
export function refusedOn(press: Press, run: CockpitRun, at: PressAt, now: number, facts: PressFacts): Refusal | null {
  const answer = refusalOf(press, { ...facts, path: at.path, ...onRecordOf(run, at, now) })
  if (answer !== null && 'needs' in answer) throw new Error(`the cockpit does not know "${answer.needs}"`)
  return answer
}

/** Why `press` does not go after all, its `facts` read a moment ago: a turn, a start or a note that began meanwhile. Asked at once before the press is kept, with nothing in between. */
export function sinceThen(press: Press, facts: PressFacts): Refusal | null {
  const answer = refusalOf(press, { ...facts, isWriting: mem.writing !== null, begun: begunNow() })
  return answer === null || 'needs' in answer ? null : answer
}
