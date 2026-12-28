import { expect, test } from 'claude-code/testing'
import type { World } from './register.fixture'
import {
  BG_PLACES, D1, HOME, LANDING_VIEW, NOW, RUN, STATE, WHERE, WORKTREE, WT_STARTED, answered, builds, detect, inWorktree, keptIn, makesWorktree,
  paneOf, picks, put, putLanding, record, runSession, says, setRuns, SETTLE, stands, started, stopsWith, turn, undriven, wtRows,
} from './register.fixture'
import { keptText } from './kept.mjs'

// What the cockpit knows and says of the runs that a background session builds.

const STARTS = `${STATE}/background.json`
const NAME = 'export-csv'
const MAIN = { detect: detect({ mainRoot: '/repo' }) }
/** The one entry on record, and nothing where there is none. */
const entryOf = (w: World): any => Object.entries(keptIn(w, STARTS)).map(([name, one]) => ({ name: name.replace(/-[0-9a-f]{8}$/, ''), ...(one as object) }))[0]
const NOT_YET = 'Background session 5f3a9c1e is there, and its run has not begun yet: the cockpit says here when it has, or that it has not.'
const picksBackground = ($: any, w: World) => picks($, w, 'Background (Recommended)', {}, 'Where', WHERE, BG_PLACES)

test('subs: a session whose run does not begin is called started by no start: not by the pick, the typed line or the button; each waits 5 s for the record (H3.04)', async ($, on) => {
  const w = await runSession($, on, MAIN)
  w.mode = 'acceptEdits'
  w.bgBegins = null
  await picksBackground($, w)
  makesWorktree(w)
  let said: unknown
  const stop = stopsWith($, [], 'Made.').then(one => (said = one))
  await w.clock.advance(4900)
  expect(said).toBe(undefined)
  await w.clock.advance(100)
  await stop
  expect(undriven(said)).toBe(`dforge: ${NOT_YET} Tell the owner so in a few lines, not that the plan is being built, and give no line to paste.`)
  expect(entryOf(w)).toEqual({ name: NAME, plan: D1, title: 'Export orders to CSV', worktree: WORKTREE, id: '5f3a9c1e', profile: null, by: 's1', at: NOW, told: 'none' })
  await turn($, w, 'It is there.')
  const typed = answered($, `run ${D1}`)
  await w.clock.advance(5000)
  expect(undriven(await typed)).toBe(NOT_YET)
  inWorktree(w)
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(35_000)
  const press = pane.press({ key: 'run-background' })
  await w.clock.advance(5000)
  await press
  expect([(await wtRows(pane))[0], w.bgCalls.length, w.logs.filter(line => /started|is on/.test(line))]).toEqual(['⏳ session 5f3a9c1e, no run yet', 3, []])
})

test('subs: one whose run begins 3 s after the answer is called started, and the start waits no longer (H3.04)', async ($, on) => {
  const w = await runSession($, on, MAIN)
  w.mode = 'acceptEdits'
  w.bgBegins = 2900
  await picksBackground($, w)
  makesWorktree(w)
  // An older run of the plan, whose session died, is no beginning.
  setRuns(w, { [WORKTREE]: { plan: D1, owner: 's0', stampedAt: NOW - 9_000_000, state: 'running', planned: 3, cap: 6, sessions: [{ id: 's0', startedAt: NOW - 9_000_000 }], phasesDone: 0, head: null, ownerFiles: [], retries: 0, nudged: false } })
  const stop = stopsWith($, [], 'Made.')
  await w.clock.advance(3000)
  expect(undriven(await stop)).toBe(`dforge: ${WT_STARTED('acceptEdits')} Tell the owner so in a few lines, and give no line to paste.`)
  expect(entryOf(w)?.told).toBe('begun')
})

test('subs: where the disk keeps no word of a start the session is started all the same, and nothing is promised', async ($, on) => {
  const w = await runSession($, on, MAIN)
  w.mode = 'acceptEdits'
  w.bgBegins = null
  w.failWrite = STARTS
  await picksBackground($, w)
  makesWorktree(w)
  const stop = stopsWith($, [], 'Made.')
  await w.clock.advance(6000)
  expect(undriven(await stop)).toContain('Background session 5f3a9c1e is there, and its run has not begun yet: look in with claude attach 5f3a9c1e. Tell the owner')
  expect([w.bgCalls.length, entryOf(w)]).toEqual([1, undefined])
})

for (const [name, folder, id] of [['the id of its own folder', `${HOME}/.claude/jobs/5f3a9c1e`, '5f3a9c1e'], ['none where that names no id', 'C:\\jobs\\1', null]] as const)
  test(`subs: a background session that the owner started by hand puts its run on record itself, with ${name}`, async ($, on) => {
    const w = await runSession($, on, { env: { HOME, CLAUDE_CONFIG_DIR: '', CLAUDE_JOB_DIR: folder } })
    makesWorktree(w)
    stands(w, WORKTREE)
    await answered($, `run ${D1}`)
    await w.clock.advance(SETTLE)
    expect([w.clears, entryOf(w)]).toEqual([1, { name: NAME, plan: D1, title: 'Export orders to CSV', worktree: WORKTREE, id, profile: null, by: null, at: expect.any(Number), told: 'begun' }])
  })

/** A background run on record, as the session `by` started it, and its own record in the worktree. */
const ENTRY = { plan: D1, title: 'Export orders to CSV', worktree: WORKTREE, id: '5f3a9c1e', profile: null, by: 's1', at: NOW - 600_000, told: 'begun' }
const putsEntry = (w: World, over: Record<string, unknown> = {}) => put(w, STARTS, keptText({ [`${NAME}-00000000`]: { ...ENTRY, ...over } }), NOW)
const runs = (w: World, over: Record<string, unknown> = {}) =>
  setRuns(w, { [WORKTREE]: { ...RUN, plan: D1, owner: '5f3a9c1e-0000', stampedAt: w.clock.now(), sessions: [{ id: '5f3a9c1e-0000', startedAt: NOW - 599_000 }], ...over } })
const subs = async ($: any, on: any, over: Record<string, unknown> = {}, given = {}) => {
  const w = await runSession($, on, { ...MAIN, ...given })
  makesWorktree(w)
  putsEntry(w, over)
  runs(w)
  return w
}
const THE_RUN = 'The auto run of "Export orders to CSV"'
const saidOf = (w: World) => w.logs.filter(line => line.includes('Export orders to CSV'))
const WAITED = `${THE_RUN} waits for you: a permission prompt is open. Answer it: claude attach 5f3a9c1e`
const STOPPED = `${THE_RUN} stopped: phase 3 was cut three times. Go on: claude attach 5f3a9c1e, then /dforge:cockpit run`

test('subs: with the pane closed the session that started the run says once each: a prompt a minute old, the next one too, a stop, and the merge; a line and a notice, by files alone (told once)', async ($, on) => {
  const w = await subs($, on)
  const started: string[] = []
  w.holdProc = argv => void started.push(argv.join(' '))
  await w.clock.advance(20_000)
  expect(saidOf(w)).toEqual([])
  const waits = { state: 'waiting', waitingFor: 'permission prompt' }
  runs(w, { ...waits, waitedAt: w.clock.now() })
  await w.clock.advance(55_000)
  expect(saidOf(w)).toEqual([])
  await w.clock.advance(10_000)
  expect(saidOf(w)).toEqual([WAITED])
  runs(w, { ...waits, waitedAt: w.clock.now() })
  await w.clock.advance(66_000)
  expect(saidOf(w)).toEqual([WAITED, WAITED])
  const at = w.clock.now()
  runs(w, { state: 'stopped', kind: 'session', reason: 'phase 3 was cut three times', at, did: [{ act: 'stop', at }] })
  await w.clock.advance(20_000)
  // A stopped run is stamped anew by whoever works there: no other stop.
  runs(w, { state: 'stopped', kind: 'session', reason: 'phase 3 was cut three times', at, did: [{ act: 'stop', at }] })
  await w.clock.advance(20_000)
  const stopped = saidOf(w)[2]!
  expect([saidOf(w).length, stopped]).toEqual([3, STOPPED])
  runs(w, { state: 'finished' })
  // The landing takes the worktree away before it has landed.
  putLanding(w, { landing: { ...LANDING_VIEW, at: w.clock.now() } })
  for (const path of [...w.dirs].filter(one => one.startsWith(WORKTREE))) w.dirs.delete(path)
  await w.clock.advance(10_000)
  putLanding(w, { landing: { state: 'landed', by: 'merge', into: 'main', at: w.clock.now() } })
  await w.clock.advance(6000)
  expect([saidOf(w).length, /merged into main/.test(saidOf(w)[3] ?? '')]).toEqual([4, true])
  await w.clock.advance(10_000)
  expect([w.notices, started, entryOf(w)]).toEqual([saidOf(w), [], undefined])
})

test('subs: a run that has not begun is said below the message of the turn that started it, once a minute has passed, by one look at the list; one that begins then is said too (told once)', async ($, on) => {
  const w = await runSession($, on, MAIN)
  w.mode = 'acceptEdits'
  w.bgBegins = null
  await picksBackground($, w)
  makesWorktree(w)
  const stop = stopsWith($, [], 'Made.')
  await w.clock.advance(5000)
  await stop
  // The turn that carries the answer to the owner still runs: nothing stands above its message.
  runs(w, { sessions: [{ id: '5f3a9c1e-0000', startedAt: w.clock.now() }] })
  await w.clock.advance(20_000)
  expect(saidOf(w)).toEqual([])
  setRuns(w, {})
  delete w.files[Object.keys(w.files).find(path => path.includes('/.dforge/runs/export-csv'))!]
  await turn($, w, 'It is there.')
  w.agentsList = [{ id: '5f3a9c1e', kind: 'background', cwd: WORKTREE, sessionId: '5f3a9c1e-0000', name: '2026-12-10-export-csv', startedAt: NOW, status: 'idle' }]
  const asked: string[] = []
  w.holdProc = argv => void asked.push(argv.slice(0, 2).join(' '))
  await w.clock.advance(60_000)
  const late = `${THE_RUN} has not begun: session 5f3a9c1e is there for a minute with no run. Look in: claude attach 5f3a9c1e · Stop it: claude stop 5f3a9c1e`
  expect(saidOf(w)).toEqual([late])
  await w.clock.advance(30_000)
  runs(w, { sessions: [{ id: '5f3a9c1e-0000', startedAt: w.clock.now() }] })
  await w.clock.advance(30_000)
  expect([saidOf(w), w.notices, asked]).toEqual([[late, `${THE_RUN} has begun in the background, session 5f3a9c1e.`], [late], ['claude agents']])
})

test('subs: another session of the main checkout says it after two minutes, once, for the one that started the run may be gone; a background session says nothing (told once)', async ($, on) => {
  const w = await subs($, on, { by: 's0' })
  const at = w.clock.now()
  const stops = () => runs(w, { state: 'stopped', kind: 'session', reason: 'phase 3 was cut three times', at, did: [{ act: 'stop', at }] })
  stops()
  await w.clock.advance(115_000)
  expect(saidOf(w)).toEqual([])
  await w.clock.advance(15_000)
  expect(saidOf(w).length).toBe(1)
  await w.clock.advance(150_000)
  expect(saidOf(w).length).toBe(1)
  // The next stop is claimed by yet another session as this one is about to: that one says it.
  const later = w.clock.now()
  runs(w, { state: 'stopped', kind: 'session', reason: 'phase 4 was cut three times', at: later, did: [{ act: 'goOn', at: later - 1 }, { act: 'stop', at: later }] })
  await w.clock.advance(110_000)
  w.onWrite = () => putsEntry(w, { by: 's0', told: `stopped:1:session:${later - 1}` })
  await w.clock.advance(150_000)
  expect([saidOf(w).length, w.onWrite, entryOf(w).told]).toEqual([1, null, `stopped:1:session:${later - 1}`])
})

test('subs: a background session says nothing of another run', async ($, on) => {
  const w = await subs($, on, {}, { env: { HOME, CLAUDE_CONFIG_DIR: '', CLAUDE_JOB_DIR: `${HOME}/.claude/jobs/8d21c0aa` } })
  runs(w, { state: 'stopped', kind: 'session', reason: 'phase 3 was cut three times', at: w.clock.now() })
  await w.clock.advance(200_000)
  expect([saidOf(w), entryOf(w).told]).toEqual([[], 'begun'])
})

test("subs: what is said in a session that is itself in an auto run is said again after that run's next clear, which takes the first one along", async ($, on) => {
  const w = await started($, on, { ...MAIN, tokens: 100_000 })
  await says($, w, 'busy')
  makesWorktree(w)
  putsEntry(w, { by: w.sessionId })
  setRuns(w, { '/repo': record(w), [WORKTREE]: { ...RUN, plan: D1, owner: '5f3a9c1e-0000', stampedAt: w.clock.now(), state: 'stopped', kind: 'session', reason: 'phase 3 was cut three times', at: w.clock.now(), sessions: [{ id: '5f3a9c1e-0000', startedAt: NOW - 599_000 }] } })
  await w.clock.advance(10_000)
  const stopped = () => saidOf(w).filter(line => line.startsWith(`${THE_RUN} stopped: phase 3`))
  expect([stopped().length, w.clears]).toEqual([1, 1])
  await turn($, w, 'Continue from docs/dforge/2026-12-10-export-csv.handoff.md: phase 3.', 'answer', () => builds(w))
  await w.clock.advance(SETTLE)
  expect([stopped().length, w.clears]).toEqual([2, 2])
})

test('subs: with nothing on record the look is one question to the disk every 5 s, and no process', async ($, on) => {
  const w = await runSession($, on, MAIN)
  await w.clock.advance(10_000)
  w.calls.length = 0
  await w.clock.advance(20_000)
  expect([w.calls.filter(call => call.includes('background.json')).length <= 4, w.calls.filter(call => call.includes(WORKTREE)), w.procs]).toEqual([true, [], []])
})

test("subs: a run's record has when its wait began: a second prompt right after the first has a time of its own, and one that is answered has none", async ($, on) => {
  const w = await started($, on, { tokens: 100_000 })
  await says($, w, 'busy')
  await says($, w, 'waiting', 'permission prompt')
  await w.clock.advance(SETTLE)
  const first = record(w).waitedAt
  await w.clock.advance(130_000)
  expect([typeof first, record(w).waitedAt]).toEqual(['number', first])
  // No time for the disk between the two.
  w.doing = { status: 'busy' }
  void $.session.state({ status: 'busy' })
  await says($, w, 'waiting', 'permission prompt')
  await w.clock.advance(SETTLE)
  const second = record(w).waitedAt
  await w.clock.advance(130_000)
  expect([second > first, record(w).waitedAt]).toEqual([true, second])
  await says($, w, 'busy')
  await w.clock.advance(SETTLE)
  expect([record(w).state, 'waitedAt' in record(w)]).toEqual(['running', false])
})
