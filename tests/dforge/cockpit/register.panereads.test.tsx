import { expect, test } from 'claude-code/testing'
import { NUDGE, PLANNING_LINE } from './run.mjs'
import type { Given, World } from './register.fixture'
import {
  NOW, FOLDER, PLAN_TEXT, NOTE_TEXT, REPORT_TEXT, FINISHED_REPORT, FAILED_GATE, BUILT, CLOSED, HALF_BUILT, UNMARKED, OTHER, D1, NOTE, REPORT, SECOND,
  ACCOUNT_FILE, detect, status, CLEAN, world, START, TURN, STEP, stepTurn, sessionStart, turnEnd, run, PANE, SURFACES, WIDTHS, words, rowsOf, itemRowsOf,
  rowText, headline, label, headerText, place, opened, expectState, HOUR, limitsOf, closedPlans, spawns, uses, ends, background, leaves, taskEnds,
  expectSettings, moved, shownTitle, mainStep, MINUTE, DONE, shellWrites, ownerTypes, NEXT_PROMPT, READY, QUESTION, record, prompts, SETTLE, runSession, says,
  turn, builds, picks, isSentBack, started, answered, asked, AWAY_LINE, CI, askText, REASON, withChoices, MIDWAY, RUN, paneOf, withRun, NOT_HERE, START_THERE, GONE,
  makesWorktree, losesWorktree, WHERE, WHERE_ASKED, WORK, PIECE_PLAN, STUDIO, ON, HERE, put, listsOf, buttonsOf, manyPieces, HEX, WHERE_NOTE, next, attended,
  asks, setOptions, optionsSet, setRuns, setPicked, pickedOf, KEEPS_FETCH, eachSecond, handRow, handButtons, NEXT_START, pageTitle, LANDS, shownOf,
} from './register.fixture'

test('an account, a context or a note that cannot be reread keeps its reading, stale', async ($, on) => {
  const w = world(on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT } })
  const pane = await opened($)
  const account = await rowText(pane, 'account')
  const context = await rowText(pane, 'context')
  const plans = await rowText(pane, 'plans')
  w.failRead.add(ACCOUNT_FILE)
  w.failUsage = true
  w.failRead.add(`/repo/${NOTE}`)
  w.files[`/repo/${NOTE}`] = { text: NOTE_TEXT, mtimeMs: NOW + 1 }
  await pane.press({ key: 'pane-refresh' })
  expect(await headline(pane, 'account')).toBe('stale · Max')
  expect(await rowText(pane, 'account')).toEqual(account)
  expect(await headline(pane, 'context')).toBe('stale · 380k of 500k')
  expect(await rowText(pane, 'context')).toEqual(context)
  expect(await headline(pane, 'plans')).toBe('stale · 2 of 4')
  // The last reading is no text to send: the note has no Resume meanwhile.
  expect(await buttonsOf(pane)).toEqual(['Auto run'])
  expect((await rowText(pane, 'plans')).map(row => row.trim())).toEqual(plans.map(row => row.trim()))
  w.failRead.clear()
  w.failUsage = false
  await pane.press({ key: 'pane-refresh' })
  expect(await headline(pane, 'account')).toBe('Max')
  expect(await headline(pane, 'context')).toBe('380k of 500k')
  expect(await headline(pane, 'plans')).toBe('2 of 4')
})

test('a repository answer about a root the session has left is dropped', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  const detects = w.vcsPaths.length
  let release = () => {}
  w.hold = new Promise<void>(resolve => {
    release = resolve
  })
  const refreshed = pane.press({ key: 'pane-refresh' })
  for (let i = 0; i < 200 && w.vcsPaths.length === detects; i += 1) await pane.find({ key: 'header' })
  expect(w.vcsPaths.at(-1)).toBe('/repo')
  moved(w, '/wt')
  w.detect = detect({ root: '/wt', branch: 'moved' })
  const ticked = w.clock.advance(1000)
  for (let i = 0; i < 200 && (await rowText(pane, 'plans'))[0] !== 'Moved plan'; i += 1);
  w.hold = null
  release()
  await refreshed
  await ticked
  expect(await pane.find({ key: 'repo' })).toBe(undefined)
  await w.clock.advance(1000)
  expect((await rowText(pane, 'repo'))[0]).toMatch(/^🌿 moved  /)
})

test('a plan file is read again only when its mtime changes, in the pane and at a step', async ($, on) => {
  const w = world(on, { tokens: 560_000, files: { [D1]: UNMARKED } })
  const reads = () => w.calls.filter(call => call === `read /repo/${D1}`).length
  await opened($)
  expect(reads()).toBe(1)
  await w.clock.advance(3000)
  await mainStep($)
  await mainStep($)
  expect(reads()).toBe(1)
  w.files[`/repo/${D1}`] = { text: UNMARKED, mtimeMs: NOW + 1 }
  await w.clock.advance(1000)
  expect(reads()).toBe(2)
})

test('a file that could not be read is read again the next second, its time unchanged', async ($, on) => {
  const w = world(on, { files: { [D1]: PLAN_TEXT, [SECOND]: { text: OTHER('Other plan'), mtimeMs: NOW - 90_000 } } })
  w.failRead.add(`/repo/${SECOND}`)
  const pane = await opened($)
  expect(await place(pane)).toBe('')
  w.failRead.clear()
  await w.clock.advance(1000)
  expect(await place(pane)).toBe('1 of 2')
})

test('a repository that is slow to read is read less often, 20 times what its last read took', async ($, on) => {
  const w = world(on)
  await opened($)
  const reads = () => w.calls.filter(call => call === 'vcs.detect').length
  let release = () => {}
  w.hold = new Promise(resolve => {
    release = resolve
  })
  await w.clock.advance(5000)
  expect(reads()).toBe(2)
  await w.clock.advance(1000)
  release()
  w.hold = null
  for (let i = 0; i < 20; i += 1) await Promise.resolve()
  await w.clock.advance(18_000)
  expect(reads()).toBe(2)
  await w.clock.advance(2000)
  expect(reads()).toBe(3)
  await w.clock.advance(5000)
  expect(reads()).toBe(4)
})

test('a full read of the repository, as at Refresh, that takes long keeps none of the next ones waiting: a change of the session is there within 5 seconds (F3.348)', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  const said = async () => (await rowText(pane, 'repo')).join(' ').includes('7 untracked')
  let release = () => {}
  w.hold = new Promise(resolve => {
    release = resolve
  })
  const pressed = pane.press({ key: 'pane-refresh' })
  await w.clock.advance(800)
  w.hold = null
  release()
  await pressed
  for (let i = 0; i < 20; i += 1) await w.clock.advance(0)
  w.status = status({ untracked: 7 }, 0)
  expect(await said()).toBe(false)
  await w.clock.advance(5000)
  expect(await said()).toBe(true)
})

test('a second repository read waits for the one in flight', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  const count = (name: string) => w.calls.filter(call => call === name).length
  const detects = count('vcs.detect')
  const breakdowns = count('usage breakdown')
  let release = () => {}
  w.hold = new Promise<void>(resolve => {
    release = resolve
  })
  const refreshed = pane.press({ key: 'pane-refresh' })
  for (let i = 0; i < 200 && count('vcs.detect') === detects; i += 1) await pane.find({ key: 'header' })
  const completed = turnEnd($, TURN)
  for (let i = 0; i < 200 && count('usage breakdown') < breakdowns + 2; i += 1) await pane.find({ key: 'header' })
  for (let i = 0; i < 20; i += 1) await pane.find({ key: 'header' })
  expect(count('usage breakdown')).toBe(breakdowns + 2)
  expect(count('vcs.detect')).toBe(detects + 1)
  w.hold = null
  release()
  await refreshed
  await completed
  expect(count('vcs.detect')).toBe(detects + 1)
})

test('a value of the host that one card cannot take leaves the other cards, their buttons and the settings', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  const cards = async () => [await headline(pane, 'account'), (await rowText(pane, 'plans')).length, await buttonsOf(pane)]
  const [, rows, buttons] = await cards()
  w.limits = [{ percentUsed: 12 } as any]
  await turnEnd($, TURN)
  expect(await cards()).toEqual(['could not be drawn', rows, buttons])
  w.limits = []
  await turnEnd($, TURN)
  expect(await cards()).toEqual(['Max', rows, buttons])
})

test('while placed, the folder each second, the repository every 5 s and at a turn end, the account once', async ($, on) => {
  const w = world(on)
  await opened($)
  const count = (pattern: RegExp) => w.calls.filter(call => pattern.test(call)).length
  const lists = count(/^list \/repo\/docs\/dforge\/plans$/)
  const repo = count(/^vcs\.status$/)
  expect(repo).toBe(1)
  expect(count(/\.claude\.json$/)).toBe(1)
  await w.clock.advance(4000)
  expect(count(/^list \/repo\/docs\/dforge\/plans$/)).toBe(lists + 4)
  expect(count(/^vcs\.status$/)).toBe(1)
  await w.clock.advance(1000)
  expect(count(/^vcs\.status$/)).toBe(2)
  await turnEnd($, TURN)
  expect(count(/^vcs\.status$/)).toBe(3)
  await w.clock.advance(10_000)
  expect(count(/\.claude\.json$/)).toBe(1)
  expect(w.calls.filter(call => call.startsWith('write '))).toEqual(KEEPS_FETCH)
  expect(count(/^process (?!git branch --list )/)).toBe(0)
})

test('the time to a reset is redrawn each minute', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  expect(await rowText(pane, 'account')).toContain('    2h45m left  on pace')
  await w.clock.advance(60_000)
  expect(await rowText(pane, 'account')).toContain('    2h44m left  on pace')
})

test('Account: a session that stands idle while its five hours end no longer says that they are used up (G3.08)', async ($, on) => {
  const w = world(on, { limits: limitsOf(['five_hour', 95, MINUTE], ['seven_day', 41, 96 * HOUR]) })
  const pane = await opened($)
  expect(await headline(pane, 'account')).toBe('▲ 5h 95% · Max')
  await w.clock.advance(MINUTE)
  expect(await headline(pane, 'account')).toBe('Max')
  expect((await rowText(pane, 'account'))[1]).toBe('5h  has reset since the last reply')
  // The next reply names the new window.
  w.limits = limitsOf(['five_hour', 2, 5 * HOUR], ['seven_day', 41, 96 * HOUR])
  await turnEnd($, TURN)
  expect((await rowText(pane, 'account'))[1]).toMatch(/^5h {2}▰▱+ +2%$/)
})

test('a change shows within a second, and the context is read at a turn end', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  w.files[`/repo/${D1}`] = { text: PLAN_TEXT.replace('### Phase 3: Streaming writer', '### Phase 3: Streaming writer (done)'), mtimeMs: NOW + 1 }
  await w.clock.advance(1000)
  expect(await headline(pane, 'plans')).toBe('3 of 4')
  w.tokens = 420_000
  await turnEnd($, TURN)
  expect(await headline(pane, 'context')).toBe('420k of 500k')
})

test('while the pane is closed only a start reads the folders, once, for what waits there, and a main-loop step the context alone, and at a turn\'s first one whether auto-compaction is on', async ($, on) => {
  const w = world(on)
  setOptions(w, { openAtStart: 'never' })
  await sessionStart($, START)
  await w.clock.advance(6000)
  await stepTurn($, { ...STEP, agentId: 'agent-1' })
  await stepTurn($, STEP)
  await stepTurn($, { ...STEP, index: 1 })
  await turnEnd($, TURN)
  expect(w.calls.filter(call => /^(list|read|exists) |^usage|^vcs\.|^session\.repo/.test(call))).toEqual([
    'exists /repo/.git',
    ...['list /repo/docs/dforge/work', 'list /repo/docs/dforge/plans', `read /repo/${D1}`],
    ...['usage', 'usage breakdown', 'usage'],
  ])
})

test('on the desktop a pane that waited and is then placed reads everything', async ($, on) => {
  const w = world(on, { isPlaced: false })
  await sessionStart($, { ...START, surface: 'desktop' })
  expect(w.calls.filter(call => /^(list|read) |^usage|^vcs\./.test(call))).toEqual([])
  w.isPlaced = true
  await w.clock.advance(1000)
  const pane = await $.ui.mount({ ...PANE(), surface: 'terminal' })
  expect((await rowText(pane, 'plans'))[0]).toBe('Export orders to CSV')
  expect(await headline(pane, 'context')).toBe('380k of 500k')
  expect(await headline(pane, 'repo')).toBe('● dirty')
  expect(await headline(pane, 'account')).toBe('Max')
})

test('a session switch rereads everything, the account included', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  w.files[`/repo/${D1}`] = { text: PLAN_TEXT.replace('Export orders to CSV', 'Export orders to TSV'), mtimeMs: NOW - 60_000 }
  w.files[ACCOUNT_FILE] = { text: JSON.stringify({ oauthAccount: { emailAddress: 'dev@example.com', planDisplayName: 'Claude Pro' } }), mtimeMs: NOW }
  w.sessionId = 's2'
  await w.clock.advance(1000)
  expect((await rowText(pane, 'plans'))[0]).toBe('Export orders to TSV')
  expect(await headline(pane, 'account')).toBe('Pro')
})

test('the repository is read one call at a time; git only `branch --list`', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  await pane.press({ key: 'pane-refresh' })
  await w.clock.advance(5000)
  await turnEnd($, TURN)
  const vcs = w.calls.filter(call => /^vcs\./.test(call))
  for (let i = 0; i < vcs.length; i += 2) expect([vcs[i], vcs[i + 1]]).toEqual(['vcs.detect', 'vcs.status'])
  const ran = w.calls.filter(call => call.startsWith('process '))
  expect(ran.length).toBeGreaterThan(0)
  for (const call of ran) expect(call).toBe('process git branch --list feat/export-csv --format=%(upstream:short)%09%(upstream:track,nobracket)')
})

// ---- The command, collapsing, the switcher, Refresh ----

test('the command opens with focus, closes, and answers its usage', async ($, on) => {
  const w = world(on)
  setOptions(w, { openAtStart: 'never' })
  await sessionStart($, START)
  expect((await $.command.run(run('nonsense'))).text).toBe('Usage: /dforge:cockpit [full | settings | run [<plan>] | stop | resume | handoff | budget <tokens> | deferred]')
  expect((await $.command.run(run())).text).toBe('Cockpit opened.')
  expect(w.calls).toContain('open dforge-cockpit focus')
  expect((await $.command.run(run())).text).toBe('Cockpit closed.')
})

test('/cockpit is the short form of the command, which the engine runs in the middle of a turn: it takes the same words, says at once what is to be read, and leaves the turn alone', async ($, on) => {
  const w = await runSession($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT } })
  const words = '[full | settings | run [<plan>] | stop | resume | handoff | budget <tokens> | deferred]'
  expect(w.commands).toEqual({ cockpit: { name: 'cockpit', description: expect.any(String), argumentHint: words, immediate: true } })
  await says($, w, 'busy')
  await mainStep($)
  const read = { nonsense: `Usage: /cockpit ${words}`, resume: 'Not resumed: this session is still working. Press again once its turn is over.', handoff: 'Not handed off: this session is still working. Press again once its turn is over.' }
  const seen = { settings: 'Cockpit opened.', deferred: 'Cockpit opened.', run: 'Cockpit opened.', '': 'Cockpit closed.' }
  for (const [args, said] of Object.entries({ ...read, ...seen })) expect([args, await answered($, args, true)]).toEqual([args, said])
  expect(w.logs).toEqual(Object.values(read))
  await turnEnd($, TURN)
  await says($, w, 'idle')
  await w.clock.advance(5 * SETTLE)
  expect([w.clearCalls, w.prompts, w.killed, record(w)]).toEqual([0, [], [], null])
})

test("a /cockpit of another's stays theirs, also one that came since the last start: nothing is said of it, and the long form works", async ($, on) => {
  on('command.run', { command: 'cockpit' }, () => ({ text: 'theirs' }))
  const w = await runSession($, on, { takenNames: ['cockpit'] })
  expect([await answered($, 'stop', true), await answered($, '')]).toEqual(['theirs', 'Cockpit opened.'])
  w.takenNames = []
  await sessionStart($, START)
  expect(await answered($, 'nonsense', true)).toStartWith('Usage: ')
  w.takenNames = ['cockpit']
  await sessionStart($, START)
  expect([await answered($, 'stop', true), w.logs, w.toasts]).toEqual(['theirs', [], []])
})

test('on the desktop a pane opened at start and still waiting for room is not closed by the command, which says what it waits for', async ($, on) => {
  const w = world(on, { isPlaced: false })
  await sessionStart($, { ...START, surface: 'desktop' })
  expect(w.calls).toContain('open dforge-cockpit')
  expect((await $.command.run(run())).text).toBe('Cockpit waiting: the terminal is too narrow')
  expect(w.calls.some(call => call.startsWith('close '))).toBe(false)
  expect((await $.command.run(run('settings'))).text).toBe('Cockpit waiting: the terminal is too narrow')
})

test('/dforge:cockpit settings opens the pane on settings, or switches an open one', async ($, on) => {
  const w = world(on)
  setOptions(w, { openAtStart: 'never' })
  await sessionStart($, START)
  expect((await $.command.run(run('settings'))).text).toBe('Cockpit opened.')
  const pane = await $.ui.mount({ ...PANE(), surface: 'terminal' })
  expect(await pageTitle(pane)).toBe('dforge · settings')
  await pane.press({ key: 'settings-back' })
  expect((await $.command.run(run('settings'))).text).toBe('Cockpit opened.')
  expect(await pageTitle(pane)).toBe('dforge · settings')
  expect(w.isPaneUp).toBe(true)
})

test('a card title collapses and opens the card, and the set is stored', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  await pane.press({ key: 'plans-title' })
  expect(await rowsOf(pane, 'plans')).toEqual([])
  expect(optionsSet(w).collapsed).toEqual(['plans'])
  expect(await label(pane, 'plans-title')).toBe('▸ Plans')
  await pane.press({ key: 'plans-title' })
  expect((await rowsOf(pane, 'plans')).length).toBeGreaterThan(5)
  expect(optionsSet(w).collapsed).toEqual([])
})

test('the plans step in order, the shown one is held by path, and a removed one falls back', async ($, on) => {
  const w = world(on, { files: { [`${FOLDER}/a.md`]: { text: OTHER('Plan A'), mtimeMs: NOW - 1000 }, [`${FOLDER}/b.md`]: { text: OTHER('Plan B'), mtimeMs: NOW - 2000 } } })
  const pane = await opened($)
  expect((await rowText(pane, 'plans'))[0]).toBe('Plan A')
  await pane.press({ key: 'plan-next' })
  expect((await rowText(pane, 'plans'))[0]).toBe('Plan B')
  expect(pickedOf(w)).toEqual({ '/repo': `${FOLDER}/b.md` })
  w.files[`/repo/${FOLDER}/b.md`] = { text: OTHER('Plan B'), mtimeMs: NOW + 500 }
  await w.clock.advance(1000)
  expect((await rowText(pane, 'plans'))[0]).toBe('Plan B')
  expect(await place(pane)).toBe('1 of 2')
  delete w.files[`/repo/${FOLDER}/b.md`]
  await w.clock.advance(1000)
  expect((await rowText(pane, 'plans'))[0]).toBe('Plan A')
  expect(await place(pane)).toBe('')
})

test("the header's arrows step one plan on and one plan back, round both ends, and from the Deferred list to the plan on show", async ($, on) => {
  const titled = (name: string, age: number) => ({ text: OTHER(`Plan ${name}`), mtimeMs: NOW - age * 1000 })
  world(on, { files: { [`${FOLDER}/a.md`]: titled('A', 1), [`${FOLDER}/b.md`]: titled('B', 2), [`${FOLDER}/c.md`]: titled('C', 3) } })
  const pane = await opened($)
  const after = async (key: string) => {
    await pane.press({ key })
    return `${await place(pane)}: ${(await rowText(pane, 'plans'))[0]}`
  }
  expect([await after('plan-next'), await after('plan-previous'), await after('plan-previous'), await after('plan-next')]).toEqual(['2 of 3: Plan B', '1 of 3: Plan A', '3 of 3: Plan C', '1 of 3: Plan A'])
  await answered($, 'deferred')
  expect(await place(pane)).toBe('3 plans')
  expect(await after('plan-next')).toBe('1 of 3: Plan A')
})

test('a closed plan, by its line or by a clean report, is neither shown nor counted, and there is no way to one', async ($, on) => {
  const w = world(on, {
    files: {
      [`${FOLDER}/a.md`]: { text: OTHER('Plan A'), mtimeMs: NOW - 1000 },
      [`${FOLDER}/b.md`]: { text: OTHER('Plan B'), mtimeMs: NOW - 2000 },
      ...closedPlans('2026-12-01', '2026-12-03'),
      [`${FOLDER}/r.md`]: { text: OTHER('Reported'), mtimeMs: NOW },
      [`${FOLDER}/r.verify.md`]: { text: FINISHED_REPORT, mtimeMs: NOW },
    },
  })
  const pane = await opened($)
  const seen: (string | undefined)[] = []
  for (let i = 0; i < 3; i += 1) {
    seen.push(`${await place(pane)}: ${await shownTitle(pane)}`)
    await pane.press({ key: 'plan-next' })
  }
  expect(seen).toEqual(['1 of 2: Plan A', '2 of 2: Plan B', '1 of 2: Plan A'])
  expect(JSON.stringify(await pane.drawn())).not.toMatch(/closed|open plan/i)
  delete w.files[`/repo/${FOLDER}/a.md`]
  delete w.files[`/repo/${FOLDER}/b.md`]
  await w.clock.advance(1000)
  expect([await place(pane), await rowText(pane, 'plans'), await headline(pane, 'plans')]).toEqual(['', ['Say what you want to build.'], 'none'])
  // One opened again comes back by itself.
  w.files[`/repo/${FOLDER}/closed-1.md`] = { text: OTHER('Closed 1'), mtimeMs: NOW + 1 }
  await w.clock.advance(1000)
  expect([await place(pane), await shownTitle(pane)]).toEqual(['', 'Closed 1'])
})

test("the header names the plugin's version, at both widths, and leaves it out when the manifest cannot be read", async ($, on) => {
  const w = world(on)
  let pane = await opened($)
  const name = async () => /^ dforge ( v\S+)?/.exec(await headerText(pane))?.[0]
  expect(await name()).toBe(' dforge  v1.12.0')
  await pane.unmount()
  pane = await $.ui.mount({ ...PANE(40), surface: 'terminal' })
  expect(await name()).toBe(' dforge  v1.12.0')
  // After an update and a reload, the new one.
  w.manifest = JSON.stringify({ version: '1.13.0' })
  await pane.press({ key: 'pane-refresh' })
  expect(await name()).toBe(' dforge  v1.13.0')
  for (const broken of [null, 'not JSON', '{}', '{"version":7}']) {
    w.manifest = broken
    await pane.press({ key: 'pane-refresh' })
    expect(await name()).toBe(' dforge ')
  }
})

test('when the shown plan is closed the next open one takes its place', async ($, on) => {
  const w = world(on, { files: { [D1]: PLAN_TEXT, [SECOND]: { text: OTHER('Other plan'), mtimeMs: NOW - 90_000 } } })
  setPicked(w, { '/repo': D1 })
  const pane = await opened($)
  expect(await shownTitle(pane)).toBe('Export orders to CSV')
  w.files[`/repo/${D1}`] = { text: CLOSED(PLAN_TEXT, '2026-12-15 — given up'), mtimeMs: NOW + 1 }
  await w.clock.advance(1000)
  expect([await place(pane), await shownTitle(pane)]).toEqual(['', 'Other plan'])
})

test('Repo follows a branch that was switched outside as soon as Plans does, also where nothing else happens (G3.431)', async ($, on) => {
  const w = world(on, { files: { [D1]: ON(HERE, PLAN_TEXT) }, detect: detect({ branch: HERE }) })
  const pane = await opened($)
  await w.clock.advance(72_000)
  w.detect = detect({ branch: 'feat/two' })
  await w.clock.advance(8000)
  expect((await rowText(pane, 'repo')).join(' ')).toContain('feat/two')
})

test('Refresh toasts at once, then names the cards that changed', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  await pane.press({ key: 'pane-refresh' })
  expect(w.toasts.slice(-2)).toEqual(['Rereading…', 'Reread: no change'])
  w.files[`/repo/${D1}`] = { text: BUILT(PLAN_TEXT), mtimeMs: NOW + 1 }
  w.status = CLEAN
  await pane.press({ key: 'pane-refresh' })
  expect(w.toasts.slice(-2)).toEqual(['Rereading…', 'Reread: Plans, Repo changed'])
  w.files[ACCOUNT_FILE] = { text: JSON.stringify({ oauthAccount: { emailAddress: 'dev@example.com', planDisplayName: 'Claude Pro' } }), mtimeMs: NOW }
  await pane.press({ key: 'pane-refresh' })
  expect(w.toasts.at(-1)).toBe('Reread: Account changed')
})

test('Settings opens the view, and Back returns to the cards', async ($, on) => {
  world(on)
  const pane = await opened($)
  await pane.press({ key: 'pane-settings' })
  expect(await pane.find({ key: 'plans' })).toBeUndefined()
  await pane.press({ key: 'settings-back' })
  expect(await headline(pane, 'plans')).toBe('2 of 4')
})

test('tokens: every request counts, a subagent\'s too, cached input apart, and the counts last with the transcript', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  const counted = async () => [(await rowText(pane, 'context')).slice(1), w.tokenSets.at(-1)?.value]
  expect(await counted()).toEqual([[], undefined])
  w.usage = { input_tokens: 100, cache_read_input_tokens: 6000, cache_creation_input_tokens: 1900, output_tokens: 250 }
  await mainStep($)
  expect(await counted()).toEqual([['🔥 75% cache hit, low'], { input: 8000, cached: 6000, output: 250 }])
  w.usage = { ...w.usage, cache_read_input_tokens: 7500, cache_creation_input_tokens: 400 }
  await stepTurn($, { ...STEP, agentId: 'agent-1' })
  await Promise.all([stepTurn($, { ...STEP, agentId: 'agent-2' }), stepTurn($, { ...STEP, agentId: 'agent-3' })])
  const inAll = [['🔥 89% cache hit'], { input: 32_000, cached: 28_500, output: 1000 }]
  expect(await counted()).toEqual(inAll)
  w.usage = null
  await mainStep($)
  expect(await counted()).toEqual(inAll)
  expect(w.tokenSets.length).toBeGreaterThanOrEqual(4)
  for (const one of w.tokenSets) expect(one.lasts).toBe('transcript')
})

/** The agents by their type as they are counted: how often each was called, and its tokens. */
const typesIn = (w: World) => w.agentSets.at(-1)?.value.types.map((one: any) => [one.type, one.count, one.input, one.output])

test('agents: none is drawn before one starts, a refused one is none, and the count lasts with the transcript', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  await spawns($, w, 'refused', 'No')
  // The engine's own fork: its tokens count once an agent brings the card.
  await uses($, w, 'fork', 1000, 10)
  expect(await pane.find({ key: 'agents' })).toBeUndefined()
  await spawns($, w, 'a', 'Look')
  await uses($, w, 'a', 5000, 50)
  expect([await headline(pane, 'agents'), (await rowText(pane, 'agents')).map(one => one.replace(/[ █]+/g, ' ').trim())]).toEqual(['1 running · 1 call', ['● Look 0s', '', '■ Explore 1']])
  expect(typesIn(w)).toEqual([['other', 0, 1000, 10], ['Explore', 1, 5000, 50]])
  for (const one of w.agentSets) expect(one.lasts).toBe('transcript')
})

test('agents: the age of one that runs goes on every five seconds, and nothing is drawn anew while none does (G3.30)', async ($, on) => {
  const w = world(on)
  let beats = 0
  on('state.set', { plugin: 'dforge', key: 'beat' }, (_: unknown, e: any, next: any) => {
    beats += 1
    return next(e)
  })
  let looks = 0
  on('state.get', { plugin: 'dforge', key: 'beat' }, (_: unknown, e: any, next: any) => {
    looks += 1
    return next(e)
  })
  const pane = await opened($)
  await w.clock.advance(2000)
  const drawn = looks
  await w.clock.advance(13_000)
  expect([beats, looks - drawn]).toEqual([0, 0])
  await spawns($, w, 'a', 'Look')
  const age = async () => /\S+$/.exec((await rowText(pane, 'agents'))[0]!)?.[0]
  const seen = [await age()]
  // In steps that the poll of each second does not rest in.
  for (const ms of [12_000, 16_000, 16_000, 16_000]) {
    await w.clock.advance(ms)
    seen.push(await age())
  }
  // An age is told to the nearest five seconds: it is another every five.
  expect([seen, beats]).toEqual([['0s', '10s', '30s', '45s', '1m00s'], 12])
  await ends($, w, 'a')
  await w.clock.advance(15_000)
  expect(beats).toBe(12)
  // The same of a command in the background.
  await leaves($, w, [background('b1', 'npm test')])
  await w.clock.advance(11_000)
  expect([await rowText(pane, 'shells'), beats > 12]).toEqual([[expect.stringMatching(/^● npm test +10s$/)], true])
  await taskEnds($, 'b1')
  await w.clock.advance(1000)
  const last = beats
  await w.clock.advance(15_000)
  expect(beats).toBe(last)
})

test("agents: one that ended unheard leaves at the next tick, and one woken with no spawn counts by its type", async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  await spawns($, w, 'a', 'Look')
  await w.clock.advance(5000)
  expect(await headline(pane, 'agents')).toBe('1 running · 1 call')
  w.agents = [{ ...w.agents[0]!, status: 'killed' }]
  await w.clock.advance(1000)
  expect(await headline(pane, 'agents')).toBe('1 call')
  // With none running the engine is not asked.
  const asked = w.listed
  await w.clock.advance(5000)
  expect(w.listed).toBe(asked)
  w.agents = [{ ...w.agents[0]!, status: 'running' }]
  await uses($, w, 'a', 5000, 50)
  expect([await headline(pane, 'agents'), (await rowText(pane, 'agents')).at(-1), typesIn(w)]).toEqual(['1 running · 1 call', '■ Explore 1', [['Explore', 1, 5000, 50]]])
  // A request that ends after its agent did is still of its type, and starts nothing.
  await ends($, w, 'a')
  await uses($, w, 'a', 1000, 10)
  expect([await headline(pane, 'agents'), (await rowText(pane, 'agents')).at(-1), typesIn(w)]).toEqual(['1 call', '■ Explore 1', [['Explore', 1, 6000, 60]]])
})

test("agents: a resumed one runs again and is one agent, and a workflow's is counted and not drawn", async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  await spawns($, w, 'a', 'Look')
  await ends($, w, 'a')
  await spawns($, w, 'a', 'Look', 'Explore', { resume: { agentId: 'a' } })
  expect(await headline(pane, 'agents')).toBe('1 running · 1 call')
  await ends($, w, 'a')
  await spawns($, w, 'w', 'tiny', 'workflow-subagent', { workflow: { runId: 'wf_1', agentIndex: 1 } })
  w.agents = []
  await w.clock.advance(2000)
  expect(await headline(pane, 'agents')).toBe('2 calls')
})

test('no cap: a run past the cap its record keeps relays on, and leaves no prompt row', async ($, on) => {
  const w = await started($, on, { shellAnswer: DONE })
  setRuns(w, { '/repo': { ...record(w), cap: 1 } })
  await shellWrites($, w)
  await turn($, w, `Handoff ready: ${NOTE}`)
  expect([record(w).state, record(w).kind, record(w).sessions.length, w.clears, w.said()]).toEqual(['running', undefined, 2, 2, []])
  expect(prompts(w).at(-1)).toBe(NEXT_PROMPT)
})

test('progress: across sessions, through real relays: the counts kept across clears, a mark taken back counted once', async ($, on) => {
  const w = await started($, on)
  await turn($, w, READY, 'answer', () => builds(w))
  expect([record(w).state, record(w).phasesDone, record(w).still, w.clears]).toEqual(['running', 2, undefined, 2])
  // A commit and no phase: the session may pass once.
  await turn($, w, READY, 'answer', () => builds(w))
  expect([record(w).state, record(w).still, w.clears]).toEqual(['running', 1, 3])
  // A done mark taken back: no phase above the record's, which keeps its count; the second in a row stops.
  await turn($, w, READY, 'answer', () => builds(w, UNMARKED))
  const head = (w.detect as any).revision
  expect([record(w).state, record(w).kind, record(w).why, record(w).phasesDone, record(w).head, w.clears]).toEqual(['stopped', 'progress', 'still', 2, head, 3])
  expect(w.line).toBe('dforge auto run stopped: two sessions in a row finished no phase · go on with /dforge:cockpit run')
  // The owner's Go on starts the count again, from the stop's head.
  const pane = await asked($, w)
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  // Its note has no head to judge it clean by: the prompt goes on with the reconcile line.
  expect([record(w).state, record(w).still, record(w).why, record(w).head, prompts(w).at(-1)!.split('\n')[0]]).toEqual(['running', undefined, undefined, head, NEXT_START])
  await turn($, w, READY, 'answer', () => builds(w))
  expect([record(w).state, record(w).still]).toEqual(['running', 1])
})

test('the planning skill is told of the cockpit in the terminal, every dforge skill of the unanswered question where a person is, and no other skill', async ($, on) => {
  const w = world(on)
  const body = { skill: 'dforge:planning', text: 'Plan.', frontmatter: {}, source: 'plugin', pluginName: 'dforge' }
  await sessionStart($, { ...START, surface: 'desktop' })
  expect((await $.skill.prompt(body as any)).text).toBe(`Plan.\n\n${AWAY_LINE}`)
  await sessionStart($, { ...START, surface: null, isInteractive: false } as any)
  expect((await $.skill.prompt(body as any)).text).toBe('Plan.')
  await sessionStart($, START)
  expect((await $.skill.prompt(body as any)).text).toBe(`Plan.\n\n${PLANNING_LINE}\n\n${AWAY_LINE}`)
  for (const skill of ['dforge:ui', 'dforge:handoff', 'brainstorming']) expect((await $.skill.prompt({ ...body, skill } as any)).text).toBe(`Plan.\n\n${AWAY_LINE}`)
  expect((await $.skill.prompt({ ...body, pluginName: 'other' } as any)).text).toBe('Plan.')
  expect(w.clears).toBe(0)
})

test('a plan with a phase marked building gets no first run, from the pane, the command or the question, whoever marked it', async ($, on) => {
  const why = 'Phase 3 is half built: finish it, or say Continue 2026-12-10-export-csv.'
  const w = await runSession($, on, { files: { [D1]: HALF_BUILT } })
  expect(await answered($, 'run')).toBe(`Auto run not started: ${why}`)
  // The owner is not offered it, and reads why.
  expect((await picks($, w, 'This session')).deny).toBe(undefined)
  expect([shownOf(w).labels, shownOf(w, 'This session').says]).toEqual([[['This session', 'New session']], `x No Auto run: ${why}`])
  await turn($, w, 'Asked again.')
  expect([w.toasts, w.clears, record(w)]).toEqual([[], 0, null])
  // An attended session may take it up.
  await picks($, w, 'New session', {}, 'Build', QUESTION, ['This session', 'New session'])
  await turn($, w, 'The cockpit starts it.')
  expect([w.clears, prompts(w)]).toEqual([1, [`Build ${D1} (dforge:using-dforge).`]])
})

test('the words of a half-built plan go once its file changes, and Auto run comes back when nothing is marked', async ($, on) => {
  const w = world(on, { files: { [D1]: HALF_BUILT }, startedAt: NOW })
  w.engine = $
  await sessionStart($, START)
  const pane = await paneOf($)
  const left = async () => (await rowText(pane, 'plans')).some(row => row.includes('left half built'))
  const offers = async () => (await itemRowsOf(pane, 'plans-row-')).flat().some(one => !Array.isArray(one) && one.button === 'Auto run')
  expect([await left(), await offers()]).toEqual([true, false])
  // A run on record says what it is doing, or why it stopped.
  setRuns(w, { '/repo': { ...RUN, owner: 'else', state: 'stopped', kind: 'closed' } })
  await w.clock.advance(1000)
  expect(await left()).toBe(false)
  setRuns(w, {})
  await w.clock.advance(1000)
  expect(await left()).toBe(true)
  w.files[`/repo/${D1}`] = { text: `${HALF_BUILT}- 2026-12-15: taken up\n`, mtimeMs: NOW + 1 }
  await w.clock.advance(1000)
  expect([await left(), await offers()]).toEqual([false, false])
  w.files[`/repo/${D1}`] = { text: PLAN_TEXT, mtimeMs: NOW + 2 }
  await w.clock.advance(1000)
  expect([await left(), await offers()]).toEqual([false, true])
})

test('a finished run leaves no line under the prompt once its plan is closed, for there is no Dismiss', async ($, on) => {
  const w = await started($, on)
  await turn($, w, 'Verified.', 'answer', () => {
    w.files[`/repo/${REPORT}`] = { text: REPORT_TEXT, mtimeMs: NOW + 99_999 }
  })
  expect([record(w).state, w.line]).toEqual(['finished', 'dforge auto run finished'])
  w.files[`/repo/${D1}`] = { text: CLOSED(PLAN_TEXT, '2026-12-15 — accepted'), mtimeMs: NOW + 99_999 }
  await w.clock.advance(60_000)
  expect(w.line).toBeUndefined()
})

test('the record of a run that finished with its report goes by itself, and nobody is told a second time that it is over', async ($, on) => {
  const w = await started($, on)
  await answered($, '')
  await turn($, w, 'Verified.', 'answer', () => put(w, REPORT, FINISHED_REPORT, NOW + 1000))
  await w.clock.advance(60_000)
  expect([record(w), w.notices, w.logs]).toEqual([null, ['dforge auto run finished'], []])
})

test('a run that finishes on a clean report says so once and leaves no line', async ($, on) => {
  const w = await started($, on)
  await turn($, w, 'Verified.', 'answer', () => {
    w.files[`/repo/${REPORT}`] = { text: FINISHED_REPORT, mtimeMs: NOW + 99_999 }
  })
  expect([record(w).state, w.line, w.notices]).toEqual(['finished', undefined, ['dforge auto run finished']])
})

test("a session that stops lists its untracked folder by its files, so that the owner's later one in it is theirs", async ($, on) => {
  const w = await started($, on, { untracked: ['web/app.ts'] })
  await turn($, w, 'Auto run stopped: Needs the key.', 'answer', () => {
    w.status = { changes: [{ path: 'web/', state: 'untracked' }], unpublished: 0 }
  })
  expect(record(w).leftFiles).toEqual(['web/app.ts'])
  w.untracked = ['web/app.ts', 'web/mine.ts']
  const pane = await asked($, w)
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  expect(record(w).ownerFiles).toEqual(['web/mine.ts'])
})

test('no cap: a run an older dforge stopped at its cap goes on in a fresh session, the question saying there is none', async ($, on) => {
  const w = await started($, on)
  // As growth's record stands: stopped at its cap, its note written at the head, its list kept: a clean stop.
  builds(w)
  w.detect = detect({ revision: HEX })
  w.files[`/repo/${NOTE}`] = { text: WHERE_NOTE, mtimeMs: NOW + 40 * 86_400_000 }
  setRuns(w, { '/repo': { ...record(w), state: 'stopped', kind: 'cap', cap: 1, planned: 2, leftFiles: [] } })
  const pane = await asked($, w)
  expect((await askText(pane)).join(' ')).toContain('This dforge has no session cap: the run goes on to its report.')
  expect(await pane.find({ key: 'run-here' })).toBe(undefined)
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  expect([prompts(w).at(-1), record(w).cap, record(w).state]).toEqual([NEXT_PROMPT, 4, 'running'])
})

test('stop: a run of another session is stopped from here, and dismissing it forgets it', async ($, on) => {
  const w = await runSession($, on)
  setRuns(w, { '/repo': { plan: D1, owner: 'else', stampedAt: NOW, state: 'running', planned: 3, cap: 6, sessions: [{ id: 'else' }], phasesDone: 0, head: 'aaa', ownerFiles: [], retries: 0, nudged: false } })
  expect(await answered($, 'run')).toBe('Auto run not started: A run is on in another session. Let it end, or stop it with /dforge:cockpit stop.')
  expect(await answered($, 'stop')).toBe('Auto run stopped.')
  expect([record(w).state, record(w).kind]).toEqual(['stopped', 'owner'])
  // Its session says nothing more: three minutes on, it is dead.
  await w.clock.advance(4 * MINUTE)
  expect(await answered($, 'stop')).toBe('Auto run dismissed.')
  expect([record(w), w.line]).toEqual([null, undefined])
})

for (const [key, what, over, files] of [
  ['R1', 'offered, half built', null, MIDWAY],
  ['R1b', 'offered on a fresh plan', null, { [D1]: UNMARKED }],
  ['R1c', 'offered with only Verify left', null, { [D1]: BUILT(PLAN_TEXT) }],
  ['R3', 'running', {}, { ...MIDWAY, [D1]: withChoices(PLAN_TEXT, 1) }],
  ['R3b', 'running, the worst case', { planned: 12, cap: 15, sessions: Array.from({ length: 14 }, (_, i) => ({ id: `s${i}` })) }, { ...MIDWAY, [D1]: withChoices(PLAN_TEXT, 11) }],
  ['R4', 'waiting on the owner', { state: 'waiting', waitingFor: 'permission prompt' }, { ...MIDWAY, [D1]: withChoices(PLAN_TEXT, 1) }],
  ['R5', 'stopped by the session', { state: 'stopped', kind: 'session', reason: 'Phase 3 needs the staging S3 key, which is not in this checkout.' }, { ...MIDWAY, [D1]: withChoices(PLAN_TEXT, 1) }],
  ['R5a', 'stopped, the longest reason', { state: 'stopped', kind: 'session', reason: REASON }, { ...MIDWAY, [D1]: withChoices(PLAN_TEXT, 11) }],
  ['R5b', 'stopped at a usage limit', { state: 'stopped', kind: 'limit', limit: 'five_hour', resetsAt: NOW + 7_800_000 }, { ...MIDWAY, [D1]: withChoices(PLAN_TEXT, 1) }],
  ['R5e', 'waiting for a usage limit to reset', { state: 'stopped', kind: 'limit', limit: 'five_hour', resetsAt: NOW + 7_800_000, auto: true, waitsIn: 's1' }, { ...MIDWAY, [D1]: withChoices(PLAN_TEXT, 1) }],
  ['R6', 'finished, with choices', { state: 'finished', sessions: [{ id: 'a' }, { id: 'b' }, { id: 's1' }] }, { [D1]: withChoices(BUILT(PLAN_TEXT), 2), [REPORT]: FAILED_GATE }],
  ['R6b', 'finished, with many', { state: 'finished', sessions: Array.from({ length: 14 }, (_, i) => ({ id: `s${i}` })) }, { [D1]: withChoices(BUILT(PLAN_TEXT), 5), [REPORT]: FAILED_GATE }],
  ['R7', 'a run in another session', { owner: 'else' }, MIDWAY],
] as [string, string, Record<string, unknown> | null, Record<string, string>][]) {
  test(`${key}: ${what}`, async ($, on) => {
    await withRun($, on, over, { files })
    await expectState($, 'terminal', key)
  })
}

for (const [key, what, given, over] of [
  ['R2', 'a first start', {}, null],
  ['R2c', 'in a mode that asks, the checkout clean', { mode: 'default', status: CLEAN }, null],
  ['R2d', 'refused in plan mode', { mode: 'plan' }, null],
  ['R2f', 'Go on, the stopped session closed', {}, { state: 'stopped', kind: 'closed', owner: 'gone', leftFiles: [] }],
  ['R2g', 'Go on, at the session cap', {}, { state: 'stopped', kind: 'cap', sessions: Array.from({ length: 6 }, (_, i) => ({ id: `s${i}` })), leftFiles: [] }],
] as [string, string, Given, Record<string, unknown> | null][]) {
  test(`${key}: the question, ${what}`, async ($, on) => {
    // The pictures are of a plan that lands: its line says so.
    const w = await withRun($, on, over, { files: { ...MIDWAY, [D1]: LANDS('merge', withChoices(PLAN_TEXT, 2)) }, ...given })
    for (const columns of WIDTHS) {
      const pane = await $.ui.mount({ ...PANE(columns), surface: 'terminal' })
      await pane.press({ key: 'run-ask' })
      await w.clock.advance(0)
      await expectSettings(pane, 'terminal', key, columns, 'question')
      await pane.press({ key: 'run-back' })
      await pane.unmount()
    }
    expect([w.clears, w.prompts]).toEqual([0, []])
  })
}

test('the row is on the run\'s own plan, and no other plan offers a run until it is over', async ($, on) => {
  const files = { ...MIDWAY, [SECOND]: { text: OTHER('Other plan'), mtimeMs: NOW - 90_000 } }
  const w = await withRun($, on, {}, { files })
  const pane = await paneOf($)
  const buttons = async () => (await itemRowsOf(pane, 'plans-row-')).flat().flatMap(one => (Array.isArray(one) ? [] : [one.button]))
  expect(await buttons()).toEqual(['Stop'])
  await pane.press({ key: 'plan-next' })
  // The other plan's note is one press away.
  expect(await buttons()).toEqual(['Handoffs'])
  setRuns(w, { '/repo': { ...RUN, state: 'stopped', kind: 'owner' } })
  await w.clock.advance(1000)
  expect(await buttons()).toEqual(['Handoffs'])
  setRuns(w, { '/repo': { ...RUN, state: 'finished' } })
  await w.clock.advance(1000)
  expect(await buttons()).toEqual(['Auto run', 'Handoffs'])
})

test('Dismiss forgets the run, and a button does only what it says when the run moved under it', async ($, on) => {
  const w = await withRun($, on, { state: 'stopped', kind: 'owner' })
  const pane = await paneOf($)
  // Another session went on with it since the row was drawn.
  setRuns(w, { '/repo': { ...RUN, owner: 'else' } })
  await pane.press({ key: 'run-dismiss' })
  expect(record(w)).toMatchObject({ owner: 'else', state: 'running' })
  setRuns(w, { '/repo': { ...RUN, state: 'stopped', kind: 'owner' } })
  await w.clock.advance(1000)
  await pane.press({ key: 'run-dismiss' })
  expect(record(w)).toBe(null)
  expect((await itemRowsOf(pane, 'plans-row-')).flat()).toContainEqual({ button: 'Auto run', runs: null })
})

test('the desktop offers no run, and shows a stopped one it cannot go on with; the prompt of the note is there to take along', async ($, on) => {
  const w = world(on, { files: MIDWAY })
  const pane = await opened($, 'desktop')
  const buttons = async () => (await itemRowsOf(pane, 'plans-row-')).flat().flatMap(one => (Array.isArray(one) ? [] : [one.button]))
  expect(await buttons()).toEqual(['Copy prompt', 'Put in input'])
  setRuns(w, { '/repo': { ...RUN, owner: 'else', state: 'stopped', kind: 'closed' } })
  await w.clock.advance(1000)
  expect(await buttons()).toEqual(['Dismiss', 'Copy prompt', 'Put in input'])
})

test("a run's hand-off past the budget: a session beside it is due its own, with no button", async ($, on) => {
  const w = await withRun($, on, null, { files: { [D1]: UNMARKED }, tokens: 560_000 })
  const pane = await paneOf($)
  const context = async () => [await handRow(pane), await handButtons(pane)]
  // This session is on no plan, whatever Plans shows: the figure is red, and Hand off stands under the bar. Beside a run of another session there is no button, and the words say it.
  expect(await context()).toEqual([[], ['Hand off']])
  setRuns(w, { '/repo': { ...RUN, owner: 'else' } })
  await w.clock.advance(1000)
  expect(await context()).toEqual([['▲ handoff due'], []])
})

for (const surface of SURFACES) {
  test(`P3, P3b on ${surface}: a plan built in a worktree, then the worktree gone, with no word in the plans folder`, async ($, on) => {
    const w = world(on, { files: { [D1]: PLAN_TEXT }, startedAt: NOW + 1_000_000 })
    makesWorktree(w, HALF_BUILT)
    await sessionStart($, { ...START, surface })
    await expectState($, surface, 'P3')
    losesWorktree(w)
    await w.clock.advance(1000)
    await expectState($, surface, 'P3b')
  })
}

test('a plan built elsewhere, or with its worktree gone, is refused by the command and the question', async ($, on) => {
  const w = await runSession($, on)
  makesWorktree(w)
  for (const [why, said] of [[START_THERE, NOT_HERE], [GONE, `Auto run not started: ${GONE}`]]) {
    expect(await answered($, 'run')).toBe(said)
    for (const label of ['Auto run', 'New session']) {
      expect(isSentBack(await picks($, w, label), `No session can build it here: ${why}`)).toBe(true)
      await turn($, w, 'Asked again.')
      expect([w.toasts, w.clears]).toEqual([[], 0])
    }
    losesWorktree(w)
  }
})

test('a stopped run of this checkout whose plan moved to a worktree is not gone on with here', async ($, on) => {
  const w = await runSession($, on)
  setRuns(w, { '/repo': { ...RUN, owner: 'gone', state: 'stopped', kind: 'closed' } })
  const pane = await asked($, w)
  makesWorktree(w)
  expect(await answered($, 'run')).toBe(NOT_HERE)
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  expect([w.logs.at(-1), w.clears, record(w).state]).toEqual([NOT_HERE, 0, 'stopped'])
})

test('a switch of branch shows within 5 seconds in an idle pane, and a plan with no Branch line asks for none', async ($, on) => {
  const w = world(on, { files: { [PIECE_PLAN]: STUDIO(ON(HERE, PLAN_TEXT)) }, status: CLEAN })
  const pane = await opened($)
  await w.clock.advance(70_000)
  w.detect = detect({ branch: 'main' })
  await w.clock.advance(5000)
  expect(await headline(pane, 'plans')).toBe('other branch')
  put(w, PIECE_PLAN, STUDIO(PLAN_TEXT))
  await w.clock.advance(10_000)
  const before = w.calls.length
  await eachSecond(w, 20_000)
  const asked = w.calls.slice(before).filter(call => call === 'vcs.detect').length
  expect([await headline(pane, 'plans'), asked <= 1]).toEqual(['2 of 4', true])
})

test('an idle minute lists two folders and the open pieces, those with no plan twice; the closed ones after a turn, on Refresh and when a folder comes or goes', async ($, on) => {
  const w = world(on, { files: manyPieces(), status: CLEAN })
  const pane = await opened($)
  expect(await place(pane)).toBe('1 of 3')
  await w.clock.advance(70_000)
  let from = w.calls.length
  await eachSecond(w, MINUTE)
  const idle = listsOf(w, from)
  const [closed, ideas] = [/closed/, /idea/].map(kind => idle.filter(one => kind.test(one)))
  expect([idle.length - ideas!.length <= 60, closed, Math.max(...ideas!.map(one => ideas!.filter(other => other === one).length)) <= 2]).toEqual([true, [], true])
  expect(w.calls.slice(from).filter(call => call.startsWith('read '))).toEqual([])

  // Reopened by hand, a closed piece shows after the next turn.
  const reopened = `${WORK}/2026-12-01-1010-closed/plan.md`
  put(w, reopened, OTHER('Reopened'))
  await w.clock.advance(10_000)
  expect(await place(pane)).toBe('1 of 3')
  await turnEnd($, TURN)
  await w.clock.advance(1000)
  expect(await place(pane)).toBe('1 of 4')
  from = w.calls.length
  await w.clock.advance(1000)
  expect(listsOf(w, from).length).toBe(6)

  put(w, `${WORK}/2026-12-01-2010-idea/plan.md`, OTHER('From an idea'))
  await pane.press({ key: 'pane-refresh' })
  expect(await place(pane)).toBe('1 of 5')

  put(w, `${WORK}/2026-12-01-2011-idea/plan.md`, OTHER('From another idea'))
  await w.clock.advance(1000)
  expect(await place(pane)).toBe('1 of 5')
  await w.clock.advance(30_000)
  expect(await place(pane)).toBe('1 of 6')
  put(w, `${WORK}/2026-12-18-0900-new/plan.md`, OTHER('New'))
  await w.clock.advance(1000)
  expect(await place(pane)).toBe('1 of 7')
})

const OTHER_WITH_NOTE = { [SECOND]: { text: OTHER('Other plan'), mtimeMs: NOW + 5 }, [SECOND.replace('.md', '.handoff.md')]: { text: NOTE_TEXT, mtimeMs: NOW + 9 } }

test("shown: a run that starts turns the pane to its plan, whatever stood there, and that plan stays when the run is over with an ask open (G3.380)", async ($, on) => {
  const { w, pane } = await attended($, on, { plan: null, tokens: 40_000, files: { [D1]: UNMARKED, ...OTHER_WITH_NOTE } })
  await pane.press({ key: 'plan-next' })
  await pane.press({ key: 'plan-next' })
  expect(await shownTitle(pane)).toBe('Other plan')
  await picks($, w, 'Auto run')
  await turn($, w, 'The cockpit starts it.')
  await w.clock.advance(1000)
  expect([record(w).state, await shownTitle(pane)]).toEqual(['running', 'Export orders to CSV'])
  await turn($, w, 'Verified.', 'answer', () => put(w, REPORT, REPORT_TEXT, NOW + 199_999))
  await w.clock.advance(1000)
  expect([record(w).state, await shownTitle(pane)]).toEqual(['finished', 'Export orders to CSV'])
  // The owner's own look round is theirs.
  await pane.press({ key: 'plan-next' })
  await w.clock.advance(1000)
  expect(await shownTitle(pane)).toBe('Other plan')
})

test('shown: a live run keeps its row, its Stop and its phases while its phase tries things on another branch (G3.381)', async ($, on) => {
  const { w, pane } = await attended($, on, { plan: null, tokens: 40_000, files: { [D1]: ON(HERE, UNMARKED) } })
  await picks($, w, 'Auto run')
  await turn($, w, 'The cockpit starts it.')
  w.detect = detect({ branch: 'trial/export-csv' })
  await w.clock.advance(1000)
  await pane.press({ key: 'pane-refresh' })
  const rows = await itemRowsOf(pane, 'plans-row-')
  expect(rows.flat().flatMap(one => (Array.isArray(one) ? [] : [one.button]))).toContain('Stop')
  expect((await rowText(pane, 'plans')).join('\n')).not.toContain('Its phases show where that branch is')
})

test('shown: a session sees the plan it writes, and no other that has a newer note (G3.382)', async ($, on) => {
  const w = world(on, { shellAnswer: DONE, files: OTHER_WITH_NOTE })
  const pane = await opened($)
  expect(await shownTitle(pane)).toBe('Other plan')
  await mainStep($)
  w.onRun = () => put(w, PIECE_PLAN, STUDIO(UNMARKED), NOW + 1)
  await $.tool.call({ tool: 'Write', tool_use_id: 'w1', file_path: `/repo/${PIECE_PLAN}`, content: 'x' })
  await w.clock.advance(1000)
  expect(await shownTitle(pane)).toBe('Search roadmap')
})

test("shown: the plan of the branch that is checked out opens first, whatever note or report another has, and the owner's own turn comes before it (G3.420)", async ($, on) => {
  const own = ON(HERE, STUDIO(UNMARKED))
  const w = world(on, { files: { ...OTHER_WITH_NOTE, [PIECE_PLAN]: { text: own, mtimeMs: NOW - 99_000 } } })
  const pane = await opened($)
  expect(await shownTitle(pane)).toBe('Search roadmap')
  await pane.press({ key: 'plan-next' })
  await w.clock.advance(1000)
  expect(await shownTitle(pane)).toBe('Other plan')
})

test('waits: a run whose owner wrote into it waits for them, though a shell runs on, and names no time at which it goes on (G3.383)', async ($, on) => {
  const w = await started($, on)
  await ownerTypes($, 'How far are you?')
  await says($, w, 'busy')
  await leaves($, w, [CI])
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  expect([record(w).state, record(w).waitingFor]).toEqual(['waiting', 'you'])
  expect(w.line).toBe('dforge auto run waits: you are talking in its session · type go on, or press a in the cockpit')
})

// Typing never stops a run.
test("the owner's turns are never nudged: the run waits for them, past the backstop, until Go on sends the nudge", async ($, on) => {
  const w = await started($, on)
  await ownerTypes($, 'How far are you?')
  await turn($, w, 'Half way.')
  expect([record(w).state, record(w).waitingFor, w.prompts.length]).toEqual(['waiting', 'you', 1])
  await ownerTypes($, 'And the tests?')
  await turn($, w, 'They pass.')
  expect([record(w).state, record(w).waitingFor, w.prompts.length]).toEqual(['waiting', 'you', 1])
  await w.clock.advance(5 * 60_000)
  expect([record(w).state, record(w).waitingFor, w.prompts.length, w.notices]).toEqual(['waiting', 'you', 1, []])
  expect(w.line).toBe('dforge auto run waits: you are talking in its session · type go on, or press a in the cockpit')
  expect(await answered($, 'run')).toBe('The auto run goes on.')
  await w.clock.advance(SETTLE)
  expect([record(w).state, record(w).nudged, prompts(w).at(-1)]).toEqual(['running', true, NUDGE])
  // A turn of the run's own with neither line after the nudge stops it, as before.
  await turn($, w, 'Done.')
  expect([record(w).state, record(w).kind]).toEqual(['stopped', 'lines'])
})

test('report: one that cannot be read does not finish a run; one that can does', async ($, on) => {
  const w = await started($, on)
  await turn($, w, 'Verified.', 'answer', () => put(w, REPORT, '# Verification: Export orders to CSV\n\nAll of it works.\n', NOW + 99_999))
  expect([record(w).state, record(w).nudged, prompts(w).at(-1)]).toEqual(['running', true, NUDGE])
  await turn($, w, 'Verified.', 'answer', () => put(w, REPORT, REPORT_TEXT, NOW + 199_999))
  expect(record(w).state).toBe('finished')
})

test("reader: a design's part is one by its Design line in any form: its Where has Background first", async ($, on) => {
  const w = await runSession($, on)
  put(w, D1, PLAN_TEXT.replace('**Approved:**', '**Design**: docs/dforge/work/2026-12-09-orders/design.md · part 1 of 2\n**Approved:**'))
  w.dialog = { questions: [WHERE_ASKED], answers: { [WHERE]: 'This checkout' } }
  await says($, w, 'busy')
  await $.tool.call({ tool: 'AskUserQuestion', questions: [WHERE_ASKED] })
  expect(shownOf(w).labels[0][0]).toBe('Background (Recommended)')
})

test('the handoff skill is told where this conversation\'s transcript is, with nobody at the prompt too', async ($, on) => {
  const w = world(on, { transcript: 'C:\\Users\\dev\\.claude\\projects\\x\\s1.jsonl' })
  const asks = async (skill: string) => (await $.skill.prompt({ skill, text: 'x', frontmatter: {}, source: 'plugin', pluginName: 'dforge' } as any)).text
  const line = "This conversation's transcript, for the note: C:/Users/dev/.claude/projects/x/s1.jsonl"
  await sessionStart($, { ...START, surface: null, isInteractive: false } as any)
  expect([await asks('dforge:handoff'), await asks('dforge:ui')]).toEqual([`x\n\n${line}`, 'x'])
  await sessionStart($, START)
  expect(await asks('handoff')).toBe(`x\n\n${line}\n\n${AWAY_LINE}`)
  w.transcript = ''
  expect(await asks('handoff')).toBe(`x\n\n${AWAY_LINE}`)
})
