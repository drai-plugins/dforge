// A plan in a worktree: its background session, this session moved in.

import { sessionsIn } from './agents.mjs'
import { startsFile } from './kept.mjs'
import { withoutControls } from './meter.mjs'
import { folderKey, pieceName, parsePlan, parseReport, placeOf, worktreeFolder } from './model.mjs'
import { backgroundArgv, pluginFolder, backgroundWords, refusedThere } from './run.mjs'
import { changeKept, homeOf, lastKept, lookKept, readyState, slash } from './storage'
import { didBegin, entriesFrom, hasBegun, jobId } from './subs.mjs'
import type { SubEntry } from './subs.mjs'
import { getPicked, putPicked } from './state'
import { NOTHING_AGAINST, landsLateWords, landsNotWords, landsSoFar } from './landself'
import { HOOK_LIST_MS, LIST_MS, mem } from './memory'
import { currentRoot, isReadable } from './plans'
import { same, spotOf } from './project'
import type { Spot } from './project'
import { gitAt, worktreesFrom } from './remove'
import { readRun, within } from './run'
import { codexAt, permissionMode, titleOf } from './start'
import { answeredHere, planText, startKey, startedHere } from './subs'

export type Picked = { kind: 'start' | 'new' | 'background' | 'move'; plan: string }
export async function keepPick($: any, pick: Picked | null): Promise<void> {
  if (!same(await getPicked($), pick)) await putPicked($, () => pick)
}
/** Takes up the pick of Auto run or New session that a fresh load of the plugin forgot. */
export async function takePick($: any): Promise<void> {
  const pick = await getPicked($)
  if (mem.wish !== null || mem.modeWait !== null || pick === null || (pick.kind !== 'start' && pick.kind !== 'new')) return
  mem.wish = { kind: pick.kind, plan: pick.plan, isPicked: true }
}

/** Such a pick that has not begun goes with the owner's stop, whichever it is: the words of it, null for none. */
export function dropStart(why: string): string | null {
  if (mem.pendingStart === null) return null
  const what = mem.pendingStart.kind === 'background' ? 'Background session' : 'New worktree'
  mem.pendingStart = null
  return `${what} not started: ${why}.`
}
/** `claude --bg` took 1.2 s when it was tried; the list 0.2 s, and 2.2 s on cores with three busy processes each: far over that no healthy one is cut. A hook's own time stands still while a program runs. */
const START_MS = 30_000
const AGENTS_MS = 15_000

/** The line a background session's start gives in place of what did not start, after `said`. */
export async function backgroundSaid($: any, plan: string, said?: string): Promise<string> {
  const here = await currentRoot($)
  const profile = await profileOf($)
  return backgroundWords({ mainRoot: await mainRootOf($, here), plan, mode: await permissionMode($), profile, plugin: pluginFolder($.plugin.root, { profile, home: await homeOf($) }) }, said)
}

/** Whether this session is itself a background one. */
export async function isBackground($: any): Promise<boolean> {
  return String((await $.env.get('CLAUDE_JOB_DIR').catch(() => '')) || '') !== ''
}
export async function profileOf($: any): Promise<string | null> {
  return String((await $.env.get('CLAUDE_CONFIG_DIR').catch(() => '')) || '') || null
}
export async function mainRootOf($: any, here: string): Promise<string> {
  const copy = await $.vcs.detect({ path: here }).catch(() => null)
  return slash(typeof copy?.mainRoot === 'string' ? copy.mainRoot : here)
}

/** Where a plan picked or named here is built: its worktree, when the live plan is there and the Worktree line of the copy here names it, or that of the main checkout's; null otherwise. */
export async function worktreeOf($: any, plan: string): Promise<{ mainRoot: string; worktree: string } | null> {
  const here = await currentRoot($)
  const mainRoot = await mainRootOf($, here)
  const own = await planText($, `${here}/${plan}`)
  const main = own?.worktree || folderKey(here) === folderKey(mainRoot) ? own : await planText($, `${mainRoot}/${plan}`)
  // One that was made here, in a worktree of the owner's, stands in no other yet.
  if (main === null) return own === null ? aloneIn($, mainRoot, plan) : null
  if (main.worktree === null) return null
  const worktree = worktreeFolder({ worktree: main.worktree }, mainRoot)
  const isLive = await $.fs.read(`${worktree}/${plan}`).then(() => true).catch(() => false)
  return isLive ? { mainRoot, worktree } : null
}

/** The worktree of a plan that the main checkout has no copy of, as one made there: that its Worktree line names, else the only one that has it. */
async function aloneIn($: any, mainRoot: string, path: string): Promise<{ mainRoot: string; worktree: string } | null> {
  const ran = await gitAt($, mainRoot, ['worktree', 'list', '--porcelain']).catch(() => null)
  if (ran?.exitCode !== 0) return null
  const having: { folder: string; isNamed: boolean }[] = []
  for (const one of worktreesFrom(ran.stdout)) {
    if (one.isPrunable || folderKey(one.folder) === folderKey(mainRoot)) continue
    const plan = await $.fs.read(`${slash(one.folder)}/${path}`).then((text: string) => parsePlan(text)).catch(() => null)
    if (plan !== null) having.push({ folder: slash(one.folder), isNamed: plan.worktree !== null && folderKey(worktreeFolder({ worktree: plan.worktree }, mainRoot)) === folderKey(one.folder) })
  }
  const found = having.find(one => one.isNamed) ?? (having.length === 1 ? having[0]! : null)
  return found === null ? null : { mainRoot, worktree: found.folder }
}

/** `claude agents --json` of this session's profile, asked for again past `maxAgeMs`; null when it cannot be read. */
export async function agentsListed($: any, maxAgeMs: number): Promise<unknown[] | null> {
  const now = await $.clock.now()
  if (mem.agentsSeen === null || now - mem.agentsSeen.at >= maxAgeMs) {
    const seen = (mem.agentsSeen = { at: now, list: askAgents($) })
    void seen.list.then(list => void (seen === mem.agentsSeen ? (mem.agentsHeard = { list }) : undefined))
  }
  return mem.agentsSeen.list
}

/**
 * The list for what the pane draws: the last that was heard, while a new one is
 * out, and `again` once that is there. A slow machine takes its time over it, and
 * how a run stands is in files.
 */
export async function agentsAtHand($: any, again: () => Promise<unknown>): Promise<unknown[] | null> {
  const asked = agentsListed($, LIST_MS)
  if (mem.agentsHeard === null) return asked
  const { list } = mem.agentsHeard
  void asked.then(one => (one === list ? undefined : again())).catch(() => undefined)
  return list
}

/** The list for a command, which has not the time of a slow machine: the last that was heard, as the pane goes by, where the new one is late. One that cannot be read is heard as such. */
export async function agentsInTime($: any): Promise<unknown[] | null> {
  return (await within($, agentsListed($, LIST_MS), HOOK_LIST_MS)) ?? mem.agentsHeard?.list ?? null
}

async function askAgents($: any): Promise<unknown[] | null> {
  const profile = await profileOf($)
  const ran = await $.process.run(['claude', 'agents', '--json'], { timeoutMs: AGENTS_MS, ...(profile === null ? {} : { env: { CLAUDE_CONFIG_DIR: profile } }) }).catch(() => null)
  try {
    const list = ran?.exitCode === 0 ? JSON.parse(String(ran.stdout)) : null
    return Array.isArray(list) ? list : null
  } catch {
    return null
  }
}

/** `isStarted`: its session is there. `hasBegun`: so is its run, by its record; `refused`: why that did not start, by its session's own word. `isKept`: the start is on record, so that the cockpit can say later what became of it. `isUnknown`: it may have started all the same. `lands`: that its branch will not land by itself, and why; empty for nothing known. */
export type Started = { isStarted: boolean; hasBegun?: boolean; refused?: string | null; isKept?: boolean; isUnknown?: boolean; id: string | null; why: string | null; mode: string; worktree: string; lands: string }
export const firstLine = (text: unknown): string => String(text ?? '').split(/\r?\n/).map(line => line.trim()).find(line => line !== '' && !/^Starting background service/i.test(line)) ?? ''
/** What an error that was caught says for itself, in one line. */
export const causeOf = (error: unknown): string => firstLine((error as { message?: unknown } | null)?.message ?? error)

/** How long a start waits for its run's record, and how often it looks: of a hook's own 10 s the rest is for the disk. */
const BEGIN_MS = 5000
const BEGIN_STEP_MS = 500
const ENTRY_WAITS = [250]

/**
 * Changes what is on record of the background start of a checkout, by its spot:
 * `change` answers the entry anew, null to forget it, or undefined to leave it.
 * Whether this changed it, left it, or the disk refused, which costs what is
 * told of the run and nothing else. Only a start of the owner's writes anew a
 * file that cannot be read.
 */
export async function changeEntry($: any, { main, name }: Spot, change: (entry: SubEntry | null) => SubEntry | null | undefined, isPress = false): Promise<'changed' | 'left' | 'refused'> {
  const path = startsFile(main)
  try {
    await readyState($, main)
    const { isChanged } = await changeKept(
      $,
      path,
      value => {
        const next = change(entriesFrom(value)[name] ?? null)
        const { [name]: _, ...others } = value
        return next === undefined ? undefined : next === null ? others : { ...others, [name]: next }
      },
      ENTRY_WAITS,
      isPress ? () => lastKept(path) ?? {} : undefined,
    )
    return isChanged ? 'changed' : 'left'
  } catch {
    return 'refused'
  }
}

/** Whether the run of the session just started in `worktree` has begun, as its record says within BEGIN_MS; or why it did not, once its session says so at `spot`. */
async function waitsForRun($: any, worktree: string, plan: string, from: number, spot: Spot | null): Promise<{ hasBegun: boolean; refused: string | null }> {
  for (let waited = 0; ; waited += BEGIN_STEP_MS) {
    if (hasBegun(await readRun($, worktree).catch(() => null), plan, from)) return { hasBegun: true, refused: null }
    const kept = spot === null ? null : await lookKept($, startsFile(spot.main)).catch(() => null)
    const entry = kept?.is === 'there' ? entriesFrom(kept.value)[spot!.name] : undefined
    if (entry?.refused !== undefined && entry.at >= from) return { hasBegun: false, refused: entry.refused }
    if (waited >= BEGIN_MS) return { hasBegun: false, refused: null }
    await $.clock.sleep(BEGIN_STEP_MS)
  }
}

/**
 * The run that this background session builds is on record as one of those, also
 * where the owner started the session by hand: no other session knows of it then.
 * One that is taken up in the open leaves that record: its owner sees it there.
 */
let isOnRecord = false
export async function recordOwn($: any, at: string, plan: string): Promise<void> {
  if (!(await isBackground($))) return void (await changeEntry($, await spotOf($, at), entry => (entry?.plan === plan ? null : undefined)))
  if (isOnRecord) return
  const id = jobId(await $.env.get('CLAUDE_JOB_DIR').catch(() => ''))
  const title = titleOf((await planText($, `${at}/${plan}`))?.title ?? plan)
  // From its session's start on: a later moment would make this very run one from before.
  const since = (await readRun($, at).catch(() => null))?.sessions.at(-1)?.startedAt ?? (await $.clock.now())
  const profile = await profileOf($)
  // The start's own entry stands, with the word that its run began: one of another session of this plan is of a run that is over.
  const kept = await changeEntry($, await spotOf($, at), entry => (entry?.plan === plan && (id === null || entry.id === id) ? (entry.hasRun ? undefined : { ...entry, hasRun: true, refused: undefined }) : { plan, title, worktree: at, id, profile, by: null, at: since, told: 'begun' }))
  isOnRecord = kept !== 'refused'
}

/**
 * That the run this background session was started for did not start, and why:
 * its owner reads no word of this session's, so the main one tells it. A start
 * whose own entry is not written yet gets one. Nothing once its run has begun,
 * and nothing of another plan that somebody asks for in here.
 */
export async function recordRefusal($: any, at: string, plan: string, why: string): Promise<void> {
  if (isOnRecord || !(await isBackground($))) return
  const id = jobId(await $.env.get('CLAUDE_JOB_DIR').catch(() => ''))
  const title = titleOf((await planText($, `${at}/${plan}`))?.title ?? plan)
  const [profile, now, refused] = [await profileOf($), await $.clock.now(), String(withoutControls(refusedThere(why)))]
  await changeEntry($, await spotOf($, at), entry => {
    if (entry === null || (id !== null && entry.id !== null && entry.id !== id)) return { plan, title, worktree: at, id, profile, by: null, at: now, told: 'none', refused }
    return entry.plan !== plan || didBegin(entry) ? undefined : { ...entry, refused }
  }).catch(() => undefined)
}

/**
 * Starts the plan's background session in its worktree: `claude --bg` with the
 * worktree as its folder, this session's mode never wider and its profile.
 * Nothing starts outside a terminal session, from a background session, while
 * a session stands there, or beside a Codex run that the owner was not told of
 * yet. The session is there once the call answers; its run is only once its
 * record says so (H3.04): a session without dforge would else stand idle under
 * a word that its plan is built.
 */
export async function startBackground($: any, plan: string, worktree: string): Promise<Started> {
  const mode = backgroundArgv({ piece: '', mode: await permissionMode($), plan })[5]!
  const refused = (why: string, id: string | null = null): Started => ({ isStarted: false, id, why, mode, worktree, lands: '' })
  if (!mem.isTerminal) return refused('this session has no terminal')
  if (await isBackground($)) return refused('this session is itself a background session, and claude --bg from it reaches a hidden second service')
  const list = await agentsListed($, 0)
  if (list === null) return refused('claude agents could not be read, and a session may stand there already')
  const there = sessionsIn(list, worktree)[0]
  if (there !== undefined) return refused(`session ${there.id} already stands in ${worktree}`, there.id)
  // Its run would start nothing, and the session stand there with no work. One that cannot be read ends nothing: a stopped run goes on beside it.
  if (isReadable(await $.fs.read(`${worktree}/${placeOf(plan).report}`).then(parseReport).catch(() => null))) return refused('it has a report')
  const codex = await codexAt($, worktree, plan)
  if (codex !== null) return refused(codex.replace(/\.$/, ''))
  const from = await $.clock.now()
  const profile = await profileOf($)
  const argv = backgroundArgv({ piece: pieceName(plan), mode: await permissionMode($), plan: `${worktree}/${plan}`, plugin: pluginFolder($.plugin.root, { profile, home: await homeOf($) }) })
  const ran = await $.process.run(argv, { cwd: worktree, timeoutMs: START_MS, ...(profile === null ? {} : { env: { CLAUDE_CONFIG_DIR: profile } }) }).catch(() => null)
  // The host rejects at once what cannot run at all, and at its limit what it cuts then.
  const isCut = ran === null && (await $.clock.now()) - from >= START_MS
  const told = ran?.exitCode === 0 ? (/backgrounded\s*·\s*([0-9a-f]{6,})/i.exec(String(ran.stdout))?.[1] ?? null) : null
  // One that was cut, or answers in other words, may have started all the same: the background session that stands there now is it.
  const after = told === null ? await agentsListed($, 0) : null
  const id = told ?? sessionsIn(after ?? [], worktree).find(one => one.kind === 'background')?.id ?? null
  if (id !== null) {
    // The list has it from now on, until it is asked for anew.
    if (told !== null) {
      mem.agentsHeard = { list: [...list, { id, sessionId: id, kind: 'background', cwd: worktree, startedAt: from }] }
      mem.agentsSeen = { at: await $.clock.now(), list: Promise.resolve(mem.agentsHeard.list) }
    }
    const live = await planText($, `${worktree}/${plan}`)
    const entry: SubEntry = { plan, title: titleOf(live?.title ?? plan), worktree, id, profile, by: await $.session.id(), at: from, told: 'none' }
    const spot = await spotOf($, worktree).catch(() => null)
    // Its session may have been faster, and said there that its run began, or why it did not.
    const isKept = spot !== null && (await changeEntry($, spot, now => (now === null || now.at < from ? entry : didBegin(now) ? { ...entry, hasRun: true } : now.refused !== undefined && (now.id === null || now.id === id) ? { ...entry, refused: now.refused } : entry), true)) !== 'refused'
    startedHere.add(startKey(entry))
    const { not, late } = live === null ? NOTHING_AGAINST : await landsSoFar($, worktree, plan, live)
    const { hasBegun: begun, refused: whyNone } = await waitsForRun($, worktree, plan, from, spot)
    if (begun) answeredHere.add(startKey(entry))
    // The answer says it: no line says it again.
    if ((begun || whyNone !== null) && spot !== null) await changeEntry($, spot, now => (now?.id === id && now.at === from ? { ...now, told: begun ? 'begun' : 'refused' } : undefined))
    return { isStarted: true, hasBegun: begun, refused: whyNone, isKept, id, why: null, mode, worktree, lands: not !== null ? ` ${landsNotWords(live!.title, not)}` : late !== null ? ` ${landsLateWords(live!.title, late)}` : '' }
  }
  if (ran === null && !isCut) return refused('claude could not start')
  const said = firstLine(ran?.stderr) || firstLine(ran?.stdout)
  if (ran?.exitCode) return refused(said || `claude --bg ended with ${ran.exitCode}`)
  const answer = isCut ? `gave no answer in ${START_MS / 1000} s` : `answered "${said}"`
  return { ...refused(`claude --bg ${answer}, and ${after === null ? 'claude agents could not be read' : 'no session shows there yet'}`), isUnknown: true }
}
