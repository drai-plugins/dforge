import { expect, test } from 'claude-code/testing'
import type { World } from './register.fixture'
import {
  BG_PLACES, D1, HOME, NOW, STATE, WHERE, WORKTREE, WT_STARTED, answered, detect, inWorktree, keptIn, makesWorktree, paneOf, picks, runSession, setRuns, SETTLE,
  stands, stopsWith, turn, undriven, wtRows,
} from './register.fixture'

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
