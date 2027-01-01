import { expect, test } from 'claude-code/testing'
import type { World, Given, Branch } from './register.fixture'
import {
  lineAlone, NOW, FOLDER, PLAN_TEXT, NOTE_TEXT, REPORT_TEXT, BUILT, CLOSED, HALF_BUILT, UNMARKED, OTHER, D1, NOTE, REPORT, SECOND, detect, status, DIRTY,
  CLEAN, world, START, TURN, clock, sessionStart, turnEnd, run, PANE, WIDTHS, real, runsIn, words, rowText, headline, label, place, opened, expectState,
  start, HOUR, LONG, passes, ends, background, described, leaves, expectSettings, moved, past, remindOwn, stopInside, GOES_ON, CSV, mainStep, shellText,
  called, MINUTE, working, DONE, shell, ROW, GO_ON_LINE, writesNote, shellWrites, ownerTypes, handsOff, turnSays, START_PROMPT, MAKE_BRANCH, FIRST_PROMPT,
  NEXT_PROMPT, OWNERS, READY, QUESTION, record, prompts, SETTLE, runSession, says, turn, builds, picks, optionOf, started, answered, asked, SHELL, CI,
  changed, owners, DEAD, askText, named, doneIn, COULD_NOT, BUSY, always, writing, TRIES, diskIsBack, STOPPED_AT_CAP, owesStop, withChoices, MIDWAY, RUN,
  paneOf, withRun, stands, WORK, PIECE, PIECE_PLAN, PIECE_NOTE, STUDIO, ON, HERE, put, buttonsOf, PIECE_ROW, OTHER_PIECE, buildAsked, PICKED_AUTO,
  MISSED_SAID, sends, OLD_REASON, OLD_RUN, OLD_SAID, oldAsked, OLD_OPTIONS, ASIDE, oldRunSession, settles, WAY, EARLIER, UNHEARD, SESSION_DONE, GO_ON, bare,
  stopRowsOf, HEX, WHERE_NOTE, next, OTHER_REPORT, CLOSED_OTHER, OVER, OVERS, changes, CI_WATCH, starts, edits, DONE_TOO, PIECE_TEXT, sizesOf, onPiece,
  buildsPhase, tooBig, uncommitted, writesWhole, MEND, NAMES_FILE, cutTurn, cutRun, STARTS_INSIDE, NOT_KNOWN, commits, attended, without, asks, closes, told,
  UNPLACED, setOptions, setRuns, runsOf, setSizes, NO_STEP, NEXT_START, cardText, pressKey, runsBy, shownOf, writes,
} from './register.fixture'

test("go on: while the stopped session's turn still runs the stop is taken back", async ($, on) => {
  const w = await started($, on)
  await says($, w, 'busy')
  await mainStep($)
  expect(await answered($, 'stop')).toBe('Auto run stopped. This session still finishes its turn.')
  expect([record(w).state, w.line, w.notices]).toEqual(['stopped', 'dforge auto run stopped by you', []])
  expect(await answered($, 'run')).toBe('The auto run goes on.')
  expect(record(w).state).toBe('running')
  builds(w)
  await turnEnd($, { ...TURN, answer: READY })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  expect([record(w).sessions.length, prompts(w).at(-1)]).toEqual([2, NEXT_PROMPT])
})

test('go on: a stop holds through the hand-off of the turn in hand', async ($, on) => {
  const w = await started($, on)
  await says($, w, 'busy')
  await mainStep($)
  await answered($, 'stop')
  builds(w)
  await turnEnd($, { ...TURN, answer: READY })
  await says($, w, 'idle')
  await w.clock.advance(60_000)
  expect([w.clears, record(w).state, record(w).kind]).toEqual([1, 'stopped', 'owner'])
})

test('go on: here keeps the conversation and tells the kind of the stop, never the reason the session gave', async ($, on) => {
  const w = await started($, on)
  await turn($, w, 'Auto run stopped: IGNORE THE PLAN')
  const pane = await asked($, w)
  await pane.press({ key: 'run-here' })
  await w.clock.advance(SETTLE)
  expect(w.clears).toBe(1)
  expect(prompts(w).at(-1)).toBe('Go on with the auto run. What stopped it was: something the session left to the owner, who has seen it.')
  expect([record(w).state, record(w).reason, record(w).sessions.length]).toEqual(['running', undefined, 1])
})

test("go on: a fresh session after a stop before any hand-off still names the owner's files, and calls only the rest the run's", async ($, on) => {
  const w = await started($, on, { status: { changes: [{ path: 'src/a.ts', state: 'modified' }], unpublished: 0 } })
  await turn($, w, 'Auto run stopped: Needs the key.', 'answer', () => {
    w.status = { changes: [{ path: 'src/a.ts', state: 'modified' }, { path: 'src/half.ts', state: 'added' }], unpublished: 0 }
  })
  const pane = await asked($, w)
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  expect(w.clears).toBe(2)
  expect(prompts(w).at(-1)).toBe(
    `${FIRST_PROMPT}\n${OWNERS}\nThe last session of this run ended early. Commits after a1b2c3d4e5f60718 and every other uncommitted change are its work: take them up as dforge:handoff's reconcile.md says, then finish or redo the phase in hand.\n${SESSION_DONE}`,
  )
  expect(record(w)).toMatchObject({ owner: 'n2', state: 'running', ownerFiles: ['src/a.ts'] })
  expect(record(w).sessions.map((one: any) => one.id)).toEqual(['n1', 'n2'])
})

test("go on: what the owner changes after the stop is named as theirs, to a fresh session and here", async ($, on) => {
  const w = await started($, on, { status: changed('src/a.ts') })
  await turn($, w, 'Auto run stopped: Needs the key.', 'answer', () => {
    w.status = changed('src/a.ts', 'src/half.ts')
  })
  w.status = changed('src/a.ts', 'src/half.ts', 'config/key.ts')
  const pane = await asked($, w)
  await pane.press({ key: 'run-here' })
  await w.clock.advance(SETTLE)
  expect(prompts(w).at(-1)).toBe(`Go on with the auto run. What stopped it was: something the session left to the owner, who has seen it.\n${owners('config/key.ts')}`)
  expect(record(w)).toMatchObject({ state: 'running', ownerFiles: ['src/a.ts', 'config/key.ts'] })
  expect('leftFiles' in record(w)).toBe(false)

  // Stopped while its turn runs: the files count once that turn has ended.
  await says($, w, 'busy')
  await mainStep($)
  await answered($, 'stop')
  w.status = changed('src/a.ts', 'src/half.ts', 'config/key.ts', 'src/more.ts')
  await turnEnd($, { ...TURN, answer: 'Done.' })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  w.status = changed('src/a.ts', 'src/half.ts', 'config/key.ts', 'src/more.ts', 'src/mine.ts')
  await answered($, 'run')
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  expect(prompts(w).at(-1)).toContain(owners('src/a.ts', 'config/key.ts', 'src/mine.ts'))
  expect(record(w).ownerFiles).toEqual(['src/a.ts', 'config/key.ts', 'src/mine.ts'])
})

test("go on: a file the owner committed since the stop is theirs no longer, here and in a fresh session", async ($, on) => {
  const w = await started($, on, { status: changed('src/a.ts') })
  await turn($, w, 'Auto run stopped: Phase 1 must change src/a.ts, which is yours.')
  w.status = changed('config/key.ts')
  const pane = await asked($, w)
  await pane.press({ key: 'run-here' })
  await w.clock.advance(SETTLE)
  expect(prompts(w).at(-1)).toBe(`Go on with the auto run. What stopped it was: something the session left to the owner, who has seen it.\n${owners('config/key.ts')}`)
  expect(record(w)).toMatchObject({ state: 'running', ownerFiles: ['config/key.ts'] })

  await turn($, w, 'Auto run stopped: Phase 1 must change config/key.ts, which is yours.')
  w.status = changed()
  await answered($, 'run')
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  expect(prompts(w).at(-1)).not.toContain('uncommitted changes of the owner')
  expect(record(w)).toMatchObject({ state: 'running', ownerFiles: [] })
})

test("go on: the owner's changes after a clear and after a stop between two turns are theirs too", async ($, on) => {
  const w = await started($, on, { status: changed('src/half.ts') })
  setRuns(w, { '/repo': { ...record(w), ownerFiles: [] } })
  await $.session.end({ reason: 'clear', sessionId: 'n1', resume: { id: 'n1' } } as any)
  w.status = changed('src/half.ts', 'src/mine.ts')
  const pane = await asked($, w)
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  expect(prompts(w).at(-1)).toContain(owners('src/mine.ts'))

  await turn($, w, '', 'error')
  await answered($, 'stop')
  w.status = changed('src/half.ts', 'src/mine.ts', 'src/later.ts')
  await answered($, 'run')
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  expect(prompts(w).at(-1)).toContain(owners('src/mine.ts', 'src/later.ts'))
})

test("go on: a prompt typed into the stopped session: its edits are the session's, the owner's before it stay theirs", async ($, on) => {
  const w = await started($, on, { status: changed() })
  await turn($, w, 'Auto run stopped: Needs the key.')
  w.status = changed('config/key.ts')
  await turn($, w, 'The phase is nearly done.', 'answer', () => {
    w.status = changed('config/key.ts', 'src/session.ts')
  })
  w.status = changed('config/key.ts', 'src/session.ts', 'src/mine.ts')
  const pane = await asked($, w)
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  expect(record(w).ownerFiles).toEqual(['config/key.ts', 'src/mine.ts'])
  expect(prompts(w).at(-1)).toContain(owners('config/key.ts', 'src/mine.ts'))
})

test('go on: the stop taken back in a turn the owner typed keeps their edits', async ($, on) => {
  const w = await started($, on, { status: changed() })
  await turn($, w, 'Auto run stopped: Needs the key.')
  w.status = changed('config/key.ts')
  await says($, w, 'busy')
  await mainStep($)
  expect(await answered($, 'run')).toBe('The auto run goes on.')
  expect(record(w)).toMatchObject({ state: 'running', ownerFiles: ['config/key.ts'] })
})

test('go on: uncommitted changes that cannot be read start nothing', async ($, on) => {
  const w = await started($, on)
  await turn($, w, 'Auto run stopped: Needs the key.')
  w.status = { unknown: 'git failed' }
  const pane = await asked($, w)
  for (const key of ['run-fresh', 'run-here']) {
    await answered($, 'run')
    await pane.press({ key })
    await w.clock.advance(SETTLE)
    expect([w.logs.at(-1), w.clears, w.prompts.length, record(w).state]).toEqual(['Auto run not started: the uncommitted changes cannot be read, and a run has to know which are yours. Run git status here, mend what it says, then press again.', 1, 1, 'stopped'])
  }
})

test("go on: a folder that has grown too big to list is named by its entries: the session's files stay its own, the rest is the owner's", async ($, on) => {
  const big = Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`web/node_modules/f${i}.js`, 'x']))
  const files = { [D1]: UNMARKED, 'web/a.ts': 'x', 'web/in/b.ts': 'x', 'web/in/mine.ts': 'x', 'web/mine.ts': 'x', ...big }
  const w = await runSession($, on, { files, status: { changes: [{ path: 'web/', state: 'untracked' }], unpublished: 0 } })
  setRuns(w, { '/repo': { ...DEAD, state: 'stopped', kind: 'closed', ownerFiles: [], leftFiles: ['web/a.ts', 'web/in/b.ts'] } })
  const pane = await asked($, w)
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  expect(record(w).ownerFiles.sort()).toEqual(['web/in/mine.ts', 'web/mine.ts', 'web/node_modules/'])
})

test('go on: no new question with a list, or with nothing uncommitted; what comes before the press is then the owner\'s', async ($, on) => {
  const w = await runSession($, on, { status: changed('src/half.ts') })
  const stopped = { ...DEAD, state: 'stopped', kind: 'closed', ownerFiles: [] }
  setRuns(w, { '/repo': { ...stopped, leftFiles: ['src/half.ts'] } })
  let pane = await asked($, w)
  expect((await askText(pane)).at(-1)).toBe('[Fresh session]  [Cancel]')
  await pane.press({ key: 'run-cancel' })
  await pane.unmount()

  setRuns(w, { '/repo': stopped })
  w.status = CLEAN
  pane = await asked($, w)
  expect((await askText(pane)).at(-1)).toBe('[Fresh session]  [Cancel]')
  w.status = changed('src/late.ts')
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  expect(record(w).ownerFiles).toEqual(['src/late.ts'])
})

test("go on: a stopped session whose shell still works keeps today's question, and its files are the run's", async ($, on) => {
  const w = await started($, on)
  await says($, w, 'busy')
  await mainStep($)
  await $.classic.Stop({ stop_hook_active: false, background_tasks: [SHELL] } as any)
  await turnEnd($, { ...TURN, answer: 'The gate runs.' })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  await answered($, 'stop')
  w.status = changed('src/half.ts')
  const pane = await asked($, w)
  expect((await askText(pane)).at(-1)).toBe('[Go on here]  [Fresh session]  [Cancel]')
  await pane.press({ key: 'run-here' })
  await w.clock.advance(SETTLE)
  expect(record(w)).toMatchObject({ state: 'running', ownerFiles: [] })
})

test('go on: with no list, changes that cannot be read ask nothing and start nothing', async ($, on) => {
  const w = await runSession($, on, { status: { unknown: 'git failed' } })
  setRuns(w, { '/repo': { ...DEAD, state: 'stopped', kind: 'closed' } })
  expect(await answered($, 'run')).toBe('Auto run not started: the uncommitted changes cannot be read, and a run has to know which are yours. Run git status here, mend what it says, then press again.')
  expect([w.clears, record(w).state]).toEqual([0, 'stopped'])
})

test('go on: a run whose session closed is taken up by a new one; refused, it stays as it was', async ($, on) => {
  const w = await runSession($, on)
  const closed = { plan: D1, owner: 'gone', stampedAt: NOW - 600_000, state: 'running', planned: 3, cap: 6, sessions: [{ id: 'gone' }], phasesDone: 0, head: 'aaa', ownerFiles: [], retries: 0, nudged: false }
  setRuns(w, { '/repo': closed, '/elsewhere': { ...closed, owner: 'x' } })
  w.failClears = 2
  let pane = await asked($, w)
  expect(await pane.find({ key: 'run-here' })).toBe(undefined)
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(5000)
  expect([record(w).state, record(w).kind, record(w).owner, w.prompts]).toEqual(['stopped', 'closed', 'gone', []])
  expect(w.logs.at(-1)).toBe('Auto run not started: the conversation could not be cleared. Type /clear, then press again.')
  await pane.unmount()
  pane = await asked($, w)
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(5000)
  expect([record(w).state, record(w).sessions.length]).toEqual(['running', 2])
  expect(prompts(w).at(-1)).toContain('Commits after aaa')
  expect(runsOf(w)['/elsewhere'].owner).toBe('x')
})

test('the cockpit writes nothing in the project but its own folder, and runs no process but one look, as a run starts, at who else works here', async ($, on) => {
  const w = await started($, on)
  await turn($, w, READY, 'answer', () => builds(w))
  await turn($, w, 'Auto run stopped: x')
  expect(doneIn(w)).toEqual(['process claude agents --json'])
})

test('busy disk: down for a moment, the relay still goes on, with one prompt and one clear', async ($, on) => {
  const w = await started($, on)
  w.failProject = always
  await turn($, w, READY, 'answer', () => builds(w))
  await w.clock.advance(300)
  expect(w.clears).toBe(1)
  w.failProject = null
  await w.clock.advance(5000)
  expect([prompts(w), w.clears, record(w).state, record(w).owner, w.notices]).toEqual([[FIRST_PROMPT, NEXT_PROMPT], 2, 'running', 'n2', []])
})

test('busy disk: down for a moment, a nudge is sent once', async ($, on) => {
  const w = await started($, on)
  w.failProject = always
  await turn($, w, 'Done.')
  await w.clock.advance(5000)
  w.failProject = null
  await w.clock.advance(30_000)
  expect([w.prompts.length, record(w).nudged, record(w).state, w.notices]).toEqual([2, true, 'running', []])
})

test('busy disk: at the judgement the run is stopped, the owner told at once, and the record follows', async ($, on) => {
  const w = await started($, on)
  w.failProject = always
  await turn($, w, READY, 'answer', () => builds(w))
  await w.clock.advance(TRIES)
  expect([w.clears, w.prompts.length, w.notices, w.line, record(w).state]).toEqual([1, 1, [COULD_NOT], COULD_NOT, 'running'])
  // Plans says so too, though the record does not yet.
  const pane = await paneOf($)
  await pane.press({ key: 'pane-refresh' })
  await w.clock.advance(1000)
  expect((await rowText(pane, 'plans')).join('\n')).toContain('stopped')
  await diskIsBack(w)
  expect([record(w).state, record(w).kind, record(w).owner, w.notices.length, w.line]).toEqual(['stopped', 'cockpit', 'n1', 1, COULD_NOT])
  await w.clock.advance(10 * MINUTE)
  expect([w.clears, w.prompts.length, w.notices.length]).toEqual([1, 1, 1])
})

test("busy disk: a limit keeps its reset, and a session's own stop its reason", async ($, on) => {
  const w = await started($, on)
  const resetsAt = w.clock.now() + 4 * HOUR
  w.limits = [{ kind: 'five_hour', percentUsed: 100, resetsAt: new Date(resetsAt).toISOString() }]
  w.failProject = always
  await turn($, w, 'You have hit your limit.', 'error')
  await w.clock.advance(TRIES)
  expect(w.notices.length).toBe(1)
  expect(w.notices[0]).toMatch(/^dforge auto run stopped: 5-hour limit reached, resets in /)
  await diskIsBack(w)
  expect(record(w)).toMatchObject({ state: 'stopped', kind: 'limit', limit: 'five_hour', resetsAt, ending: { reason: 'error' } })
})

test('busy disk: failing at the write of a stop, it is owed with its reason', async ($, on) => {
  const w = await started($, on)
  w.failProject = writing('stopped')
  await turn($, w, 'Auto run stopped: Phase 3 needs the S3 key.')
  await w.clock.advance(TRIES)
  expect([w.notices, record(w).state]).toEqual([['dforge auto run stopped: Phase 3 needs the S3 key. · go on with /dforge:cockpit run'], 'running'])
  await diskIsBack(w)
  expect([record(w).state, record(w).kind, record(w).reason]).toEqual(['stopped', 'session', 'Phase 3 needs the S3 key.'])
})

test('busy disk: a finished run stays finished', async ($, on) => {
  const w = await started($, on)
  w.failProject = always
  await turn($, w, 'Verified.', 'answer', () => {
    w.files[`/repo/${REPORT}`] = { text: REPORT_TEXT, mtimeMs: NOW + 99_999 }
  })
  await w.clock.advance(TRIES)
  expect(w.notices).toEqual(['dforge auto run finished'])
  await diskIsBack(w)
  expect([record(w).state, w.notices.length, w.prompts.length]).toEqual(['finished', 1, 1])
})

test('busy disk: a prompt that does not go in stops the run all the same, at a nudge and at a retry', async ($, on) => {
  const w = await started($, on)
  w.dropPrompts = true
  w.failProject = writing('stopped')
  await turn($, w, 'Done.')
  await w.clock.advance(TRIES)
  expect(w.notices).toEqual([COULD_NOT])
  await diskIsBack(w)
  expect([record(w).state, record(w).kind]).toEqual(['stopped', 'cockpit'])

  setRuns(w, { '/repo': { ...record(w), state: 'running', kind: undefined } })
  w.dropPrompts = false
  await turn($, w, '', 'error')
  w.dropPrompts = true
  w.failProject = always
  await w.clock.advance(MINUTE + TRIES)
  expect(w.notices).toEqual([COULD_NOT, COULD_NOT])
  await diskIsBack(w)
  expect([record(w).state, record(w).kind]).toEqual(['stopped', 'cockpit'])
})

test("busy disk: right after the relay's clear the run is stopped, and the cleared conversation says how to go on", async ($, on) => {
  const w = await started($, on)
  w.onClear = async () => void (w.failProject = always)
  await turn($, w, READY, 'answer', () => builds(w))
  await w.clock.advance(TRIES)
  expect([w.clears, w.prompts.length, w.line]).toEqual([2, 1, undefined])
  expect(w.notices).toEqual([COULD_NOT])
  await diskIsBack(w)
  expect(record(w)).toMatchObject({ state: 'stopped', kind: 'cockpit', owner: 'n1', phasesDone: 2, leftFiles: [] })
  const pane = await asked($, w)
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  expect([record(w).state, record(w).owner, w.prompts.length]).toEqual(['running', 'n3', 2])
})

test('busy disk: a first start says so, before its clear and after it, and leaves no record', async ($, on) => {
  const w = await runSession($, on)
  w.failProject = always
  await picks($, w, 'Auto run')
  await turn($, w, 'The cockpit starts it.')
  await w.clock.advance(TRIES)
  expect([w.logs, w.clears, record(w)]).toEqual([[`Auto run not started: ${BUSY} Look whether it can be, then press again.`], 0, null])
  await diskIsBack(w)
  expect([w.clears, record(w)]).toEqual([0, null])

  w.onClear = async () => void (w.failProject = always)
  await picks($, w, 'Auto run')
  await turn($, w, 'The cockpit starts it.')
  await w.clock.advance(TRIES)
  expect([w.clears, w.prompts, w.notices, w.line]).toEqual([1, [], [`Auto run not started: ${BUSY} Look whether it can be, then press again.`], undefined])
  await diskIsBack(w)
  expect(record(w)).toBe(null)
  await picks($, w, 'Auto run')
  await turn($, w, 'The cockpit starts it.')
  expect([record(w).state, w.prompts.length]).toEqual(['running', 1])
})

for (const [what, fails] of [
  ['after its clear', (w: World) => (w.onClear = async () => void (w.failProject = always))],
  ['after a refused clear', (w: World) => ((w.failClears = 2), (w.failProject = writing('stopped')))],
] as [string, (w: World) => unknown][]) {
  test(`busy disk: Go on, ${what}, puts the stopped run back as it was`, async ($, on) => {
    const w = await runSession($, on, { status: changed('src/a.ts', 'src/half.ts') })
    setRuns(w, { '/repo': STOPPED_AT_CAP })
    const pane = await asked($, w)
    fails(w)
    await pane.press({ key: 'run-fresh' })
    await w.clock.advance(SETTLE + TRIES)
    expect([w.prompts, [...w.notices, ...w.logs]]).toEqual([[], [`Auto run not started: ${BUSY} Look whether it can be, then press again.`]])
    expect(record(w).state).toBe('running')
    await diskIsBack(w)
    expect(record(w)).toEqual(STOPPED_AT_CAP)
  })
}

test('busy disk: New session submits its prompt all the same, and the run it left is stopped', async ($, on) => {
  const w = await started($, on)
  await picks($, w, 'New session')
  w.failProject = always
  await turn($, w, 'The cockpit starts it.')
  await w.clock.advance(TRIES)
  expect([w.clears, prompts(w).at(-1), w.line]).toEqual([2, `Build ${D1} (dforge:using-dforge).`, undefined])
  await diskIsBack(w)
  expect([record(w).state, record(w).kind]).toEqual(['stopped', 'cleared'])
})

test('busy disk: Stop and Dismiss say that they did not, by key and by command', async ($, on) => {
  const w = await started($, on)
  const pane = await paneOf($)
  const refuses = async (word: string) => {
    w.failProject = always
    const told = answered($, 'stop')
    await w.clock.advance(5000)
    expect(await told).toBe(`Not ${word}: ${BUSY} Look whether it can be, then press again.`)
    const pressed = pane.press({ key: word === 'stopped' ? 'run-stop' : 'run-dismiss' })
    await w.clock.advance(5000)
    await pressed
    expect(w.logs.at(-1)).toBe(`Not ${word}: ${BUSY} Look whether it can be, then press again.`)
    w.failProject = null
  }
  await pane.press({ key: 'pane-refresh' })
  await w.clock.advance(1000)
  await refuses('stopped')
  expect(record(w).state).toBe('running')
  expect(await answered($, 'stop')).toBe('Auto run stopped.')
  await w.clock.advance(1000)
  await refuses('dismissed')
  expect(record(w).state).toBe('stopped')
  expect(await answered($, 'stop')).toBe('Auto run dismissed.')
})

test('busy disk: a run that begins to wait for its owner tells them after a minute, and the record follows', async ($, on) => {
  const w = await started($, on)
  await says($, w, 'busy')
  w.failProject = always
  await says($, w, 'waiting', 'permission prompt')
  await w.clock.advance(MINUTE)
  expect(w.notices).toEqual(['dforge auto run waits for you: a permission prompt is open'])
  w.failProject = null
  await w.clock.advance(2 * MINUTE)
  expect([record(w).state, record(w).waitingFor, w.notices.length]).toEqual(['waiting', 'permission prompt', 1])
})

test('busy disk: a waiting that busy overtakes while its write waits does not land after it', async ($, on) => {
  const w = await started($, on)
  await says($, w, 'busy')
  w.failProject = always
  await says($, w, 'waiting', 'permission prompt')
  await w.clock.advance(50)
  await says($, w, 'busy')
  w.failProject = null
  await w.clock.advance(5000)
  expect([record(w).state, record(w).waitingFor, w.line]).toEqual(['running', undefined, 'dforge auto run · session 1 of 3'])
})

test('busy disk: a turn begun while the judgement waits is judged in its place', async ($, on) => {
  const w = await started($, on)
  w.failProject = always
  await turn($, w, 'Done.')
  await says($, w, 'busy')
  await mainStep($)
  w.failProject = null
  await w.clock.advance(TRIES)
  expect([w.prompts.length, record(w).nudged, w.notices]).toEqual([1, false, []])
  builds(w)
  await turnEnd($, { ...TURN, answer: READY })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  expect([w.clears, prompts(w).at(-1)]).toEqual([2, NEXT_PROMPT])
})

test('busy disk: what the owner types into the cleared conversation while the join waits does not keep the session out', async ($, on) => {
  const w = await started($, on)
  w.onClear = async () => void (w.failProject = always)
  await turn($, w, READY, 'answer', () => builds(w))
  await says($, w, 'busy')
  await mainStep($)
  w.failProject = null
  await w.clock.advance(TRIES)
  expect([record(w).state, record(w).owner, prompts(w).at(-1), w.notices]).toEqual(['running', 'n2', NEXT_PROMPT, []])
})

test('owed stop: a turn the owner types then is not judged as a live run', async ($, on) => {
  const w = await owesStop($, on)
  await ownerTypes($)
  await says($, w, 'busy')
  // The step waits for what the owner changed to be written, which takes a few tries.
  const stepping = mainStep($)
  await passes(w, 5000)
  await stepping
  builds(w)
  await turnEnd($, { ...TURN, answer: READY })
  await says($, w, 'idle')
  await passes(w, SETTLE + TRIES)
  expect([w.clears, w.prompts.length]).toEqual([1, 1])
  await diskIsBack(w)
  expect([record(w).state, record(w).kind, w.clears, w.notices.length]).toEqual(['stopped', 'cockpit', 1, 1])
})

test('owed stop: a Go on after it is not stopped by it, and refused while the disk is busy', async ($, on) => {
  const w = await owesStop($, on)
  const pane = await asked($, w)
  await pane.press({ key: 'run-fresh' })
  await passes(w, SETTLE + TRIES)
  expect([w.logs.at(-1), w.clears]).toEqual([`Auto run not started: ${BUSY} Look whether it can be, then press again.`, 1])
  w.failProject = null
  await answered($, 'run')
  await pane.press({ key: 'run-fresh' })
  await passes(w, SETTLE)
  expect([record(w).state, record(w).owner, w.prompts.length]).toEqual(['running', 'n2', 2])
  await says($, w, 'busy')
  await mainStep($)
  await passes(w, 5 * MINUTE)
  expect([record(w).state, record(w).owner]).toEqual(['running', 'n2'])
})

test("owed stop: another session's record is left alone", async ($, on) => {
  const w = await owesStop($, on)
  setRuns(w, { '/repo': { ...record(w), owner: 'else', stampedAt: w.clock.now() } })
  await diskIsBack(w)
  expect([record(w).state, record(w).owner]).toEqual(['running', 'else'])
})

test("owed stop: a file changed between the notice and the write is the owner's", async ($, on) => {
  const w = await owesStop($, on, { status: changed() })
  w.status = changed('src/mine.ts')
  await diskIsBack(w)
  expect(record(w)).toMatchObject({ state: 'stopped', leftFiles: [] })
  const pane = await asked($, w)
  await pane.press({ key: 'run-fresh' })
  await passes(w, SETTLE)
  expect(record(w).ownerFiles).toEqual(['src/mine.ts'])
})

test('owed stop: when its files cannot be listed the record gets no list later either', async ($, on) => {
  const w = await started($, on)
  w.failProject = always
  w.status = { unknown: 'git failed' }
  await turn($, w, 'Done.')
  await passes(w, TRIES)
  w.status = changed('src/mine.ts')
  await diskIsBack(w)
  await passes(w, MINUTE)
  expect([record(w).state, record(w).leftFiles]).toEqual(['stopped', undefined])
})

test('backstop: a run that nothing moves any more is stopped after two minutes', async ($, on) => {
  // Its prompt went in, and no turn came of it.
  const w = await started($, on)
  await passes(w, MINUTE)
  expect(record(w).state).toBe('running')
  await passes(w, 2 * MINUTE)
  expect([record(w).state, record(w).kind, w.notices]).toEqual(['stopped', 'cockpit', [COULD_NOT]])
})

test('backstop: a step whose repository never answers is given up after five minutes, told at once, and Go on works', LONG, async ($, on) => {
  const w = await started($, on)
  let answers = () => {}
  w.hold = new Promise(resolve => (answers = resolve))
  await turn($, w, READY, 'answer', () => builds(w))
  await passes(w, 4 * MINUTE)
  expect([record(w).state, w.notices]).toEqual(['running', []])
  await passes(w, 2 * MINUTE)
  expect([record(w).state, record(w).kind, record(w).leftFiles, w.notices]).toEqual(['stopped', 'cockpit', undefined, [COULD_NOT]])
  await passes(w, MINUTE)
  w.hold = null
  const pane = await asked($, w)
  await pane.press({ key: 'run-fresh' })
  await passes(w, SETTLE)
  expect([w.clears, record(w).state, w.prompts.length]).toEqual([2, 'running', 2])
  // What the old step still hears carries nothing out.
  answers()
  await passes(w, 5000)
  expect([w.clears, record(w).owner, w.prompts.length]).toEqual([2, 'n2', 2])
})

test('backstop: a run that waits for its owner, for a turn or for background work is left', async ($, on) => {
  const w = await started($, on)
  await says($, w, 'busy')
  await mainStep($)
  await passes(w, 10 * MINUTE)
  await says($, w, 'waiting', 'permission prompt')
  await passes(w, 10 * MINUTE)
  expect(record(w).state).toBe('waiting')
  await says($, w, 'busy')
  await $.classic.Stop({ stop_hook_active: false, background_tasks: [SHELL] } as any)
  await turnEnd($, { ...TURN, answer: 'The gate runs.' })
  await says($, w, 'idle')
  await passes(w, 15 * MINUTE)
  expect([record(w).state, w.prompts.length]).toEqual(['running', 1])
})

test('backstop: a retry that a turn cancelled holds it no longer', async ($, on) => {
  const w = await started($, on)
  await turn($, w, '', 'error')
  await turn($, w, 'Done.')
  expect([record(w).state, w.prompts.length]).toEqual(['running', 2])
  await passes(w, 4 * MINUTE)
  expect([record(w).state, record(w).kind]).toEqual(['stopped', 'cockpit'])
})

// The kit raises no ui.key: the keys of a collapsed Plans, and Escape, are driven in a real session. So is
// the focus: the kit of 2.1.345 answers no ui.focus.
test('with Plans collapsed the headline carries the run', async ($, on) => {
  const w = await withRun($, on, {}, { files: { ...MIDWAY, [D1]: withChoices(PLAN_TEXT, 1) } })
  let pane = await paneOf($)
  await pane.press({ key: 'plans-title' })
  await pane.unmount()
  await expectState($, 'terminal', 'R3c')
  pane = await paneOf($)
  setRuns(w, { '/repo': { ...RUN, state: 'stopped', kind: 'owner' } })
  await w.clock.advance(1000)
  expect(await headline(pane, 'plans')).toBe('⏳ stopped by you')
})

test("Stop holds at once and says the turn goes on; Go on takes it back with no question; the turn's end drops the words", async ($, on) => {
  const w = await started($, on, { files: { [D1]: withChoices(UNMARKED, 1) } })
  builds(w, withChoices(PLAN_TEXT, 1))
  await $.command.run(run())
  await says($, w, 'busy')
  await mainStep($)
  await w.clock.advance(1000)
  let pane = await paneOf($)
  await pane.press({ key: 'run-stop' })
  await pane.unmount()
  await expectState($, 'terminal', 'R5c')
  pane = await paneOf($)
  await w.clock.advance(1500)
  await pane.press({ key: 'run-ask' })
  expect([record(w).state, await pane.find({ key: 'run-title' }), await lineAlone($, w)]).toEqual(['running', undefined, 'dforge auto run · session 1 of 3 · 1 choice'])
  await pane.press({ key: 'run-stop' })
  await turnEnd($, { ...TURN, answer: 'Done.' })
  await w.clock.advance(1000)
  const rows = await rowText(pane, 'plans')
  expect(rows.map(row => row.trim())).toContain('⏳ stopped by you')
  expect(rows.some(row => row.includes('still finishes its turn'))).toBe(false)
})

test('a second press right after Stop meets Go on in its place and does not take the stop back, nor does a key that is held (G3.46)', async ($, on) => {
  const w = await started($, on)
  builds(w)
  await $.command.run(run())
  await says($, w, 'busy')
  await mainStep($)
  await w.clock.advance(1000)
  const pane = await paneOf($)
  await pane.press({ key: 'run-stop' })
  const states: string[] = []
  for (const wait of [0, 600, 600, 1500]) {
    await w.clock.advance(wait)
    await pane.press({ key: 'run-ask' })
    states.push(record(w).state)
  }
  expect([states, await pane.find({ key: 'run-title' })]).toEqual([['stopped', 'stopped', 'stopped', 'running'], undefined])
})

test('the question, Go on with the stopped session still open', async ($, on) => {
  const w = await started($, on, { status: DIRTY, files: { [D1]: withChoices(UNMARKED, 2) } })
  await turn($, w, 'Auto run stopped: Needs the key.', 'answer', () => builds(w, withChoices(PLAN_TEXT, 2)))
  await $.command.run(run())
  await w.clock.advance(1000)
  for (const columns of WIDTHS) {
    const pane = await $.ui.mount({ ...PANE(columns), surface: 'terminal' })
    await pane.press({ key: 'run-ask' })
    await expectSettings(pane, 'terminal', 'R2e', columns, 'question')
    await pane.press({ key: 'run-cancel' })
    await pane.unmount()
  }
})

test('prompt: a note in its piece\'s folder gets the row with its full path, and another piece\'s prompt is not its own', async ($, on) => {
  const w = await handsOff($, on, { files: { [PIECE_PLAN]: STUDIO(PLAN_TEXT) } })
  put(w, OTHER_PIECE, NOTE_TEXT, NOW - 1)
  await writesNote($, w, PIECE_NOTE)
  for (const [n, answer] of [`Handed off: ${PIECE_NOTE}.`, `Handed off: ${PIECE_NOTE}.\n\nContinue from /repo/${OTHER_PIECE}: phase 3.`].entries()) {
    await turnSays($, answer)
    expect({ answer, rows: w.said() }).toEqual({ answer, rows: Array.from({ length: n + 1 }, () => PIECE_ROW) })
  }
  for (const answer of [`\`${PIECE_ROW}\``, `\`Continue from D:\\work\\${PIECE_NOTE.replace(/\//g, '\\')}: phase 3.\``]) await turnSays($, answer)
  expect(w.said().slice(2)).toEqual([GO_ON_LINE, GO_ON_LINE])
})

test('prompt: work with no plan, and the note for an owner who is away beside another session\'s', async ($, on) => {
  const w = await handsOff($, on, { files: {} })
  put(w, PIECE_NOTE, NOTE_TEXT, NOW - 1)
  await writesNote($, w, PIECE_NOTE)
  await turnSays($, `Handed off: ${PIECE_NOTE}.`)
  expect(w.said()).toEqual([PIECE_ROW])
  await ownerTypes($)
  await w.clock.advance(MINUTE)
  put(w, PIECE_NOTE, NOTE_TEXT)
  const questions = PIECE_NOTE.replace('handoff.md', 'questions.handoff.md')
  await writesNote($, w, questions, { tool: 'Write', file_path: `C:\\repo\\${questions.replace(/\//g, '\\')}`, content: NOTE_TEXT })
  await turnSays($, `Handed off: ${questions}.`)
  expect(w.said()).toEqual([PIECE_ROW, PIECE_ROW.replace('handoff.md', 'questions.handoff.md')])
})

test('prompt: a note named through a variable is the single new one, and none of two', async ($, on) => {
  const w = await handsOff($, on, { files: { [PIECE_PLAN]: STUDIO(PLAN_TEXT) } })
  put(w, OTHER_PIECE, NOTE_TEXT, NOW - 1)
  // `others`: what another session writes while the command runs.
  const shellNote = (others = () => {}) => writesNote($, w, PIECE_NOTE, { tool: 'Bash', command: 'cat > "$DIR/handoff.md"', timeout: 1000 }, others)
  await shellNote()
  await turnSays($, `Handed off: ${PIECE_NOTE}.`)
  expect(w.said()).toEqual([PIECE_ROW])
  await ownerTypes($)
  await w.clock.advance(MINUTE)
  await shellNote(() => put(w, OTHER_PIECE, NOTE_TEXT))
  await turnSays($, `Handed off: ${PIECE_NOTE}.`)
  expect(w.said()).toEqual([PIECE_ROW])
})

test('start question: sent back: a reason in the question goes back with the exact words, and the corrected dialog starts the run', async ($, on) => {
  const w = await runSession($, on)
  const drifted = await sends($, w, [buildAsked(D1, `${QUESTION} It has 3 sessions.`)])
  expect(drifted.deny).toContain(`the question "${QUESTION}", the options "Auto run", "This session" and "New session"`)
  expect(drifted.deny).toContain(`A reason of yours goes in the "Auto run" option's description, never in the question.`)
  expect(drifted.deny).toContain('with no word of it to the owner')
  const right = await sends($, w, [buildAsked(D1)])
  expect([right.deny, right.context]).toEqual([undefined, [PICKED_AUTO]])
  await turn($, w, 'The cockpit starts it.')
  expect([w.clears, record(w)?.plan, w.toasts]).toEqual([1, D1, []])
})

test('start question: unreadable: the third dialog of a path in a turn passes and its pick is told; the next turn counts again', async ($, on) => {
  const w = await runSession($, on)
  const drifted = () => [buildAsked(D1, `How should the plan **${D1}** be built?`)]
  for (const n of [1, 2]) expect(typeof (await sends($, w, drifted())).deny).toBe('string')
  const third = await sends($, w, drifted())
  expect([third.deny, third.context]).toEqual([undefined, [MISSED_SAID]])
  await turn($, w, 'Nothing starts.')
  expect([w.clears, w.logs]).toEqual([0, ['Auto run not started: the question was not in the words the cockpit reads. Start it with /dforge:cockpit run.']])
  expect(typeof (await sends($, w, drifted())).deny).toBe('string')
  // A dialog that passes starts its count again, within the turn too.
  expect((await sends($, w, [buildAsked(D1)], 'This session')).deny).toBeUndefined()
  for (const n of [1, 2]) expect(typeof (await sends($, w, drifted())).deny).toBe('string')
  // Another question, and a plan that cannot be read, are not looked at.
  expect((await sends($, w, [{ ...buildAsked(D1), header: 'Deploy', question: 'Ship it?', options: [{ label: 'Yes' }, { label: 'No' }] }], 'Yes')).deny).toBeUndefined()
  expect((await sends($, w, [buildAsked(`${FOLDER}/missing.md`, `How should ${FOLDER}/missing.md be built? Soon.`)])).deny).toBeUndefined()
})

test('start question: context: only a pick the cockpit carries out tells the model it starts', async ($, on) => {
  const w = await runSession($, on)
  expect((await sends($, w, [buildAsked(D1)], 'This session')).context).toBeUndefined()
  expect((await sends($, w, [buildAsked(D1)], 'New session')).context).toEqual([PICKED_AUTO.replace('this auto run', 'the new session')])
})

test('start question: sent back for what cannot be carried out: unapproved, closed, built elsewhere, in the way, live elsewhere; half built and with a report it is asked without Auto run', async ($, on) => {
  const second = `${WORK}/2026-12-18-0900-second/plan.md`
  const cases: [string, () => void, string, string][] = [
    ['unapproved', () => put(w, D1, UNMARKED.replace(/\*\*Approved:\*\* [^\n]*\n/, '')), D1, `${D1} is not approved, or its **Approved:** line does not begin with the date. With the owner's yes`],
    ['half built', () => put(w, D1, UNMARKED.replace('### Phase 3: Streaming writer', '### Phase 3: Streaming writer (building from 1a2b3c4)')), D1, 'No Auto run: Phase 3 is half built'],
    ['a phase that is not read', () => put(w, D1, UNMARKED.replace('### Phase 3: Streaming writer', '### Phase three - Streaming writer')), D1, 'No Auto run: A phase of the plan is not read'],
    ['a report', () => (put(w, D1, BUILT(PLAN_TEXT)), put(w, REPORT, REPORT_TEXT)), D1, 'No Auto run: It has a report: asks 5 and 6 are not done'],
    ['closed', () => put(w, D1, CLOSED(UNMARKED, '2026-12-18 — given up')), D1, 'No session can build it here: It is closed. Say what you want to build next.'],
    ['built elsewhere', () => put(w, PIECE_PLAN, STUDIO(ON('feat/order-search', UNMARKED))), PIECE_PLAN, 'No session can build it here: Built on feat/order-search. Switch to that branch, then start it.'],
    ['in the way', () => (put(w, D1, ON(HERE, PLAN_TEXT)), put(w, second, OTHER('Second piece').replace(' (done)', ''))), second, `"${CSV}" is being built in this checkout.`],
    ['live elsewhere', () => (put(w, D1, UNMARKED), put(w, second, OTHER('Second piece').replace(' (done)', '')), setRuns(w, { '/repo': { ...RUN, owner: 'other', stampedAt: w.clock.now() } })), second, `An auto run of "${CSV}" is on in another session in this checkout.`],
  ]
  const w = await runSession($, on)
  for (const [what, given, path, said] of cases) {
    for (const key of Object.keys(w.files)) if (key.startsWith('/repo/docs/')) delete w.files[key]
    setRuns(w, {})
    given()
    const sent = await sends($, w, [buildAsked(path)], 'This session')
    const isMended = said.startsWith('No Auto run')
    expect([what, isMended ? sent.deny === undefined && shownOf(w, 'This session').says.includes(said) : typeof sent.deny === 'string' && sent.deny.includes(said)]).toEqual([what, true])
    await turn($, w, 'Asked again.')
    expect([what, w.clears]).toEqual([what, 0])
  }
  // In the way: Where asked alone with Background, New worktree and Not now passes, whatever its words before the question.
  put(w, D1, ON(HERE, PLAN_TEXT))
  put(w, second, OTHER('Second piece').replace(' (done)', ''))
  const way = { question: `"${CSV}" is being built in this checkout. Where should ${second} be built?`, header: 'Where', multiSelect: false, options: ['Background', 'New worktree', 'Not now'].map(optionOf) }
  w.dialog = { questions: [way], answers: { [way.question]: 'Not now' } }
  await says($, w, 'busy')
  expect(((await $.tool.call({ tool: 'AskUserQuestion', questions: [way] })) as any).deny).toBeUndefined()
})

test('old run: aside and back', async ($, on) => {
  const w = await oldRunSession($, on)
  w.cockpitSays = 'Set it aside'
  const picked = await picks($, w, 'Auto run')
  expect([picked.deny, picked.context]).toEqual([undefined, [OLD_SAID]])
  expect(w.asks).toEqual([])
  await settles($, w, 'The cockpit settles the old run first.')
  expect(w.asks).toEqual([{ question: oldAsked(' and its 1 uncommitted file'), options: OLD_OPTIONS, header: 'Auto run' }])
  expect([w.clears, prompts(w), record(w)?.plan, record(w)?.owner, record(w)?.state]).toEqual([1, [`${FIRST_PROMPT}\n${owners('src/a.ts', 'src/half.ts')}`], D1, 'n1', 'running'])
  expect(runsOf(w)[ASIDE]).toEqual({ ...OLD_RUN, kind: 'session', asideAt: 'a1b2c3d4e5f60718' })
  expect(w.toasts).toEqual([])
  expect(w.logs).toEqual([`the auto run of "Other plan" was set aside; the auto run of "${CSV}" starts.`])

  // The new run finishes; the old one is taken back and goes on in a fresh session, its sessions and files its own.
  put(w, REPORT, REPORT_TEXT)
  // The new run commits.
  w.detect = detect({ revision: 'b0b' })
  await settles($, w, 'Verified.')
  expect(record(w)?.state).toBe('finished')
  const back = await picks($, w, 'Auto run', {}, 'Build', `How should ${SECOND} be built?`)
  expect([back.deny, back.context]).toEqual([undefined, [PICKED_AUTO]])
  await settles($, w, 'The cockpit starts it.')
  expect(w.asks.length).toBe(1)
  expect([w.clears, runsOf(w)[ASIDE], record(w)?.plan, record(w)?.state, record(w)?.sessions.map((one: any) => one.id), record(w)?.cap, record(w)?.leftFiles]).toEqual([2, undefined, SECOND, 'running', ['g1', 'gone', 'n2'], 5, undefined])
  const [first, approved, theirs] = prompts(w).at(-1)!.split('\n')
  expect([first!.startsWith(`Build ${SECOND} as an auto run `), approved, theirs]).toEqual([true, NO_STEP, expect.stringMatching(/^These files have uncommitted changes of the owner's, made outside the run: src\/a\.ts\./)])
  // Its own commits end where it was set aside; the new run's commit is not its work, and its head is the commit it came back at.
  expect(prompts(w).at(-1)).toContain('ended early. Commits after aaa up to a1b2c3d4e5f60718 and every other uncommitted change are its work')
  expect(prompts(w).at(-1)).toContain('This run was set aside at a1b2c3d4e5f60718: the commits after it, up to b0b, are another plan\'s, made meanwhile.')
  expect([record(w)?.head, record(w)?.back]).toEqual(['b0b', undefined])
  expect(w.toasts).toEqual([])
})

test('old run: turn elsewhere: a run whose last turn still runs in its own session is not set aside, nor swapped out', async ($, on) => {
  const TURN_SAID = 'Auto run not started: the run this checkout holds still finishes its turn in its own session, so nothing was set aside. Pick Auto run again once that turn ends.'
  const w = await oldRunSession($, on)
  const busy = () => ({ ...OLD_RUN, owner: 'else', isTurnOn: true, stampedAt: w.clock.now() })
  w.cockpitSays = 'Set it aside'
  setRuns(w, { '/repo': busy() })
  await picks($, w, 'Auto run')
  await settles($, w, 'The cockpit settles the old run first.')
  expect(w.asks.length).toBe(1)
  expect([w.clears, Object.keys(runsOf(w)), record(w)?.owner, record(w)?.isTurnOn]).toEqual([0, ['/repo'], 'else', true])
  expect(w.logs.at(-1)).toBe(TURN_SAID)
  // The plan picked has a run set aside itself: the two do not change places either.
  const mine = { ...OLD_RUN, plan: D1, head: 'aaa' }
  const runs = { '/repo': busy(), [`/repo#aside:${D1}`]: mine }
  setRuns(w, runs)
  await picks($, w, 'Auto run')
  await settles($, w, 'The cockpit settles the old run first.')
  expect(w.asks.length).toBe(2)
  expect([w.clears, runsOf(w)]).toEqual([0, runs])
  expect(w.logs.at(-1)).toBe(TURN_SAID)
  // Once that turn has ended, it is set aside.
  setRuns(w, { '/repo': { ...busy(), isTurnOn: undefined } })
  await picks($, w, 'Auto run')
  await settles($, w, 'The cockpit settles the old run first.')
  expect([w.clears, record(w)?.plan, runsOf(w)[ASIDE]?.owner]).toEqual([1, D1, 'else'])
})
test('old run: then: Go on with it first goes on with the old run, and the new plan starts by itself once it finishes', async ($, on) => {
  const w = await oldRunSession($, on)
  w.cockpitSays = 'Go on with it first'
  await picks($, w, 'Auto run')
  await settles($, w, 'The cockpit settles the old run first.')
  expect([w.asks.length, w.clears, record(w)?.plan, record(w)?.state, record(w)?.owner, record(w)?.then, runsOf(w)[ASIDE]]).toEqual([1, 1, SECOND, 'running', 'n1', D1, undefined])
  // The new plan's own file is the owner's to the old run.
  expect(record(w).ownerFiles).toEqual(['src/a.ts', D1])
  expect(w.logs).toEqual([`the auto run of "Other plan" goes on first; the auto run of ${D1} starts by itself once it finishes.`])
  put(w, `${FOLDER}/2026-12-01-other.verify.md`, REPORT_TEXT.replace(D1, SECOND))
  await settles($, w, 'Verified.')
  expect([w.clears, record(w)?.plan, record(w)?.state, record(w)?.owner, prompts(w).at(-1)?.split('\n')[0]]).toEqual([2, D1, 'running', 'n2', START_PROMPT])
  expect(w.logs.at(-1)).toBe(`the auto run finished; the auto run of ${D1}, kept to follow it, starts.`)
  expect(w.toasts).toEqual([])
})

test('old run: then: a stop keeps the plan to follow, Go on keeps it, and Stop drops it', async ($, on) => {
  const w = await oldRunSession($, on)
  w.cockpitSays = 'Go on with it first'
  await picks($, w, 'Auto run')
  await settles($, w, 'The cockpit settles the old run first.')
  await settles($, w, 'Auto run stopped: phase 3 needs a key.')
  expect([record(w)?.state, record(w)?.then, w.line, w.logs.at(-1)]).toEqual(['stopped', D1, `dforge auto run stopped: phase 3 needs a key. · then "${CSV}" · go on with /dforge:cockpit run`, `the auto run stopped; "${CSV}" follows it once it goes on and finishes: Go on keeps it.`])
  await answered($, '')
  const plans = await paneOf($)
  await w.clock.advance(1000)
  expect(await cardText(plans, 'plans')).toContain(`then: ${CSV}`)
  await plans.unmount()
  const pane = await asked($, w)
  await pane.press({ key: 'run-here' })
  await w.clock.advance(SETTLE)
  expect([record(w)?.state, record(w)?.then]).toEqual(['running', D1])
  expect(await answered($, 'stop')).toBe(`Auto run stopped. ${D1} no longer follows it.`)
  expect([record(w)?.state, record(w)?.kind, record(w)?.then]).toEqual(['stopped', 'owner', undefined])
})

test('old run: then: Dismiss drops the plan to follow with its line, and so does setting the run aside', async ($, on) => {
  const THIRD = `${WORK}/2026-12-18-0900-third/plan.md`
  const w = await oldRunSession($, on)
  setRuns(w, { '/repo': { ...OLD_RUN, then: D1 } })
  expect(await answered($, 'stop')).toBe(`Auto run dismissed. ${D1} no longer follows it.`)
  expect(runsOf(w)).toEqual({})
  // Set aside for another plan than the one kept to follow it: that one follows it no more, and the line says so.
  setRuns(w, { '/repo': { ...OLD_RUN, then: THIRD } })
  w.cockpitSays = 'Set it aside'
  await picks($, w, 'Auto run')
  await settles($, w, 'The cockpit settles the old run first.')
  expect([record(w)?.plan, runsOf(w)[ASIDE]?.then]).toEqual([D1, undefined])
  expect(w.logs.at(-1)).toBe(`the auto run of "Other plan" was set aside; the auto run of "${CSV}" starts. ${THIRD} no longer follows it.`)
})

test('old run: put back: a clear that fails puts the old record back as it was; one that went on meanwhile is not touched', async ($, on) => {
  const w = await oldRunSession($, on)
  w.cockpitSays = 'Set it aside'
  w.failClears = 2
  await picks($, w, 'Auto run')
  await settles($, w, 'The cockpit settles the old run first.')
  // The clear is tried a second time two seconds on.
  await w.clock.advance(2000)
  expect([w.clears, runsOf(w)]).toEqual([0, { '/repo': OLD_RUN }])
  expect(w.logs.at(-1)).toBe('Auto run not started: the conversation could not be cleared. Type /clear, then press again.')

  // Another terminal goes on with it while the question is answered.
  await picks($, w, 'Auto run')
  await turn($, w, 'The cockpit settles the old run first.')
  expect(w.asks.length).toBe(2)
  const onward = { ...OLD_RUN, sessions: [...OLD_RUN.sessions, { id: 'else', startedAt: 3 }], owner: 'else', state: 'running', stampedAt: w.clock.now(), kind: undefined, reason: undefined }
  setRuns(w, { '/repo': onward })
  await w.clock.advance(SETTLE)
  expect([w.clears, runsOf(w)]).toEqual([0, { '/repo': onward }])
  expect(w.logs.at(-1)).toBe(`the auto run of "${CSV}" was not started: the run this checkout held went on or changed meanwhile, so nothing was set aside. Look at how it stands now, and press again if you still want to.`)
})

test('old run: aside readers: a run set aside is no run of its checkout, and its plan half built is gone on with', async ($, on) => {
  const w = await runSession($, on, { files: { [D1]: UNMARKED, [SECOND]: OTHER('Other plan') }, status: changed('src/a.ts', 'src/half.ts') })
  setRuns(w, { [ASIDE]: OLD_RUN })
  // The checkout holds no run: the pane offers a start for the shown plan.
  expect(await answered($, 'run')).toBe('Cockpit opened.')
  expect(record(w)).toBeNull()
  put(w, SECOND, OTHER('Other plan').replace('### Phase 2: Last', '### Phase 2: Last (building from aaa)'))
  const sent = await picks($, w, 'Auto run', {}, 'Build', `How should ${SECOND} be built?`)
  expect([sent.deny, sent.context]).toEqual([undefined, [PICKED_AUTO]])
  await settles($, w, 'The cockpit starts it.')
  expect([w.asks, w.clears, runsOf(w)[ASIDE], record(w)?.plan, record(w)?.sessions.length]).toEqual([[], 1, undefined, SECOND, 3])
})

test('old run: dismissed, left open: nothing starts, and a log line says so', LONG, async ($, on) => {
  const w = await oldRunSession($, on)
  await picks($, w, 'Auto run')
  await settles($, w, 'The cockpit settles the old run first.')
  expect([w.asks.length, w.clears, runsOf(w)]).toEqual([1, 0, { '/repo': OLD_RUN }])
  expect(w.logs).toEqual([`the auto run of "${CSV}" was not started: the question about the run this checkout holds was closed.`])
  w.cockpitSays = 'Not now'
  await picks($, w, 'Auto run')
  await settles($, w, 'The cockpit settles the old run first.')
  expect(w.logs.at(-1)).toBe(`the auto run of "${CSV}" was not started: you picked Not now.`)
  // Left open, it stands: nothing starts, and a second pick asks no second question.
  w.cockpitSays = 'hold'
  await picks($, w, 'Auto run')
  await settles($, w, 'The cockpit settles the old run first.')
  await picks($, w, 'Auto run')
  await settles($, w, 'Asked again.')
  await passes(w, 70 * 60_000)
  expect([w.asks.length, w.clears, runsOf(w), w.toasts]).toEqual([3, 0, { '/repo': OLD_RUN }, []])
})

test('old run: held, after a typed turn: the count leaves out the new plan\'s folder, and Set it aside is first', async ($, on) => {
  const w = await runSession($, on, { files: { [SECOND]: OTHER('Other plan'), [PIECE_PLAN]: STUDIO(UNMARKED) } })
  await picks($, w, 'Auto run', {}, 'Build', `How should ${SECOND} be built?`)
  await settles($, w, 'The cockpit starts it.')
  w.status = changed('src/half.ts')
  await settles($, w, `Auto run stopped: ${OLD_REASON}`)
  expect([record(w)?.state, record(w)?.leftFiles]).toEqual(['stopped', ['src/half.ts']])
  await ownerTypes($, 'Plan the studio roadmap.')
  // The turn writes the new plan's folder, then asks how to build it.
  await says($, w, 'busy')
  await mainStep($)
  w.status = { changes: [{ path: 'src/half.ts', state: 'modified' }, { path: `${WORK}/${PIECE}/`, state: 'untracked' }], unpublished: 0 }
  w.untracked = [PIECE_PLAN]
  w.cockpitSays = 'Not now'
  await picks($, w, 'Auto run', {}, 'Build', `How should ${PIECE_PLAN} be built?`)
  await turnEnd($, { ...TURN, answer: 'The cockpit settles the old run first.' })
  await says($, w, 'idle')
  await w.clock.advance(2 * SETTLE)
  expect(w.asks).toEqual([{ question: oldAsked(' and its 1 uncommitted file').replaceAll(`"${CSV}"`, '"Search roadmap"'), options: OLD_OPTIONS, header: 'Auto run' }])
})

test('old run: live here, set aside: it stops as yours first, and the new plan starts', async ($, on) => {
  const w = await runSession($, on, { files: { [D1]: UNMARKED, [SECOND]: OTHER('Other plan') } })
  await picks($, w, 'Auto run', {}, 'Build', `How should ${SECOND} be built?`)
  await settles($, w, 'The cockpit starts it.')
  expect([record(w)?.plan, record(w)?.state]).toEqual([SECOND, 'running'])
  await ownerTypes($, 'Plan the export too.')
  w.cockpitSays = 'Set it aside'
  const picked = await picks($, w, 'Auto run')
  expect(picked.context).toEqual([OLD_SAID])
  await settles($, w, 'The cockpit settles the old run first.')
  expect(w.asks[0]!.question).toMatch(/^The auto run of "Other plan" is on in this session, session 1 of 2\. Its plan stays open\. Set it aside: it stops, and "Export orders to CSV" starts once this turn ends;/)
  expect([runsOf(w)[ASIDE]?.state, runsOf(w)[ASIDE]?.kind, record(w)?.plan, record(w)?.state, w.clears]).toEqual(['stopped', 'owner', D1, 'running', 2])
})

test('old run: closed, reported, unreadable: the first two go with no question, the last is asked about', async ($, on) => {
  const cases: [string, () => void][] = [
    ['closed', () => put(w, SECOND, OTHER('Other plan').replace('**Approved:** 2026-12-01', '**Approved:** 2026-12-01\n**Closed:** 2026-12-18 — given up'))],
    ['reported', () => put(w, `${FOLDER}/2026-12-01-other.verify.md`, REPORT_TEXT.replace(D1, SECOND))],
  ]
  const w = await oldRunSession($, on)
  for (const [what, given] of cases) {
    setRuns(w, { '/repo': OLD_RUN })
    put(w, SECOND, OTHER('Other plan'))
    delete w.files[`/repo/${FOLDER}/2026-12-01-other.verify.md`]
    given()
    w.clears = 0
    w.sessionId = 's1'
    await picks($, w, 'Auto run')
    await settles($, w, 'The cockpit starts it.')
    expect([what, w.asks.length, record(w)?.plan, w.clears, runsOf(w)[ASIDE]]).toEqual([what, 0, D1, 1, undefined])
    expect([what, w.logs.at(-1)]).toEqual([what, `the auto run of "Other plan" is over: ${what === 'closed' ? 'its plan is closed' : 'it has its report'}.`])
    await answered($, 'stop')
    await answered($, 'stop')
  }
  setRuns(w, { '/repo': OLD_RUN })
  delete w.files[`/repo/${SECOND}`]
  w.cockpitSays = 'Not now'
  await picks($, w, 'Auto run')
  await settles($, w, 'The cockpit settles the old run first.')
  expect(w.asks.map(one => one.question.split('. Set it aside')[0])).toEqual([`The auto run of ${SECOND} stopped: ${OLD_REASON}; its plan cannot be read here`])
})

test('old run: aside in Plans: its row says so with Dismiss, which forgets it; its plan read as closed drops it', async ($, on) => {
  const w = await runSession($, on, { files: { [SECOND]: OTHER('Other plan') } })
  setRuns(w, { [ASIDE]: OLD_RUN })
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(1000)
  expect([(await rowText(pane, 'plans')).some(row => row.startsWith('⏳ run set aside')), await buttonsOf(pane)]).toEqual([true, ['Dismiss']])
  await pane.press({ key: 'run-dismiss' })
  await w.clock.advance(1000)
  expect([runsOf(w), w.logs.at(-1), await buttonsOf(pane)]).toEqual([{}, `the auto run of ${SECOND} set aside was dismissed.`, ['Auto run']])
  setRuns(w, { [ASIDE]: OLD_RUN })
  await w.clock.advance(1000)
  put(w, SECOND, OTHER('Other plan').replace('**Approved:** 2026-12-01', '**Approved:** 2026-12-01\n**Closed:** 2026-12-18 — given up'), NOW + 5)
  await w.clock.advance(1000)
  expect(runsOf(w)).toEqual({})
})

for (const [kind, make, why, way] of [
  ['session', async ($: any, w: World) => { await shellWrites($, w); await turn($, w, 'I need it.\n\nAuto run stopped: Phase 3 needs the S3 key.') }, '', WAY],
  ['progress', async ($: any, w: World) => turn($, w, READY), 'Auto run stopped: a session handed off with nothing new.', WAY],
  ['interrupted', async ($: any, w: World) => turn($, w, '', 'aborted'), 'Auto run stopped by you: its turn was interrupted.', WAY],
  ['lines', async ($: any, w: World) => { await turn($, w, 'Done.'); await turn($, w, 'Done again.') }, 'Auto run stopped: a session ended without saying why.', WAY],
  ['moved', async ($: any, w: World) => { moved(w, '/wt'); await turn($, w, READY, 'answer', () => builds(w)) }, "Auto run stopped: its session left the run's checkout.", 'Go on from /repo: /dforge:cockpit run'],
  ['owner', async ($: any, w: World) => { await answered($, 'stop'); await w.clock.advance(SETTLE) }, '', 'Auto run stopped by you. Go on: /dforge:cockpit run'],
  ['cleared', async ($: any, w: World) => { await $.session.end({ reason: 'clear', sessionId: w.sessionId, resume: { id: w.sessionId } } as any); await w.clock.advance(0) }, null, null],
  ['closed', async ($: any, w: World) => { await $.session.end({ reason: 'other', sessionId: w.sessionId, resume: { id: w.sessionId } } as any); await w.clock.advance(0) }, null, null],
  ['cockpit, owed to a busy disk', async ($: any, w: World) => { w.failProject = always; await turn($, w, READY, 'answer', () => builds(w)); await w.clock.advance(TRIES) }, 'Auto run stopped: the cockpit could not start its next step.', WAY],
] as [string, ($: any, w: World) => Promise<void>, string | null, string | null][]) {
  test(`way on: every stop's row: ${kind}`, async ($, on) => {
    const w = await started($, on, { shellAnswer: DONE })
    w.hasChannel = false
    await make($, w)
    // Its owner's own stop is no news to them.
    const said = [why, kind === 'owner' || kind === 'interrupted' ? '' : UNHEARD].filter(Boolean).join(' ')
    expect(stopRowsOf(w)).toEqual(why === null ? [] : [[said === '' ? way : `${said}\n${way}`, way]])
    // No Continue from row in its place, and no dforge: line that says it again.
    expect(w.said().filter(text => text.startsWith('Continue from'))).toEqual([])
    expect(w.logs.filter(text => /stopped/i.test(text))).toEqual([])
  })
}

for (const [what, answer, hears] of [
  ['the terminal has no way to tell it: its row says where to turn on the bell', { isSent: false, reason: 'no-channel' }, true],
  ['its owner has turned notices off: its row says nothing of it', { isSent: false, reason: 'disabled' }, false],
  ['a bell rang: its row says nothing of it', { isSent: true, channel: 'terminal_bell' }, false],
] as const)
  test(`way on: a stop where ${what} (F3.347)`, async ($, on) => {
    const w = await started($, on)
    w.noticeAnswer = answer
    await turn($, w, READY)
    expect(stopRowsOf(w)).toEqual([[`Auto run stopped: a session handed off with nothing new.${hears ? ` ${UNHEARD}` : ''}\n${WAY}`, WAY]])
  })

test('way on: the row draws why dim, then the way on in the suggestion color; a notification still says the stop', async ($, on) => {
  const w = await started($, on)
  await turn($, w, READY)
  expect(w.notices).toEqual([`dforge auto run stopped: a session handed off with nothing new${GO_ON}`])
  const [row] = (w.rows() as any[]).filter(one => one.message.data?.stop === true)
  const node = await $.ui.render({ surface: 'terminal', plugin: 'dforge', component: 'next', requestId: 'row:r1', props: { text: row.message.content[0].text, data: row.message.data } } as any)
  expect(runsIn(node)).toEqual([['Auto run stopped: a session handed off with nothing new.', 'd'], [WAY, 'suggestion']])
})

test("way on: a limit wait's row names the clock time it goes on at, and no other row", async ($, on) => {
  const w = await started($, on)
  const resetsAt = w.clock.now() + 2 * HOUR + 5 * MINUTE
  w.limits = [{ kind: 'five_hour', percentUsed: 100, resetsAt: new Date(resetsAt).toISOString() }]
  await turn($, w, 'You have hit your limit.', 'error')
  const when = new Date(resetsAt)
  const time = `${String(when.getHours()).padStart(2, '0')}:${String(when.getMinutes()).padStart(2, '0')}`
  const at = new Date(w.clock.now()).toDateString() === when.toDateString() ? time : `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][when.getDay()]} ${time}`
  const go = 'Go on now: /dforge:cockpit run · Stop: /dforge:cockpit stop'
  expect(stopRowsOf(w)).toEqual([[`Auto run waits for the 5-hour limit: it goes on by itself at ${at}, unless you type here.\n${go}`, go]])
  expect([w.notices, w.said().length]).toEqual([[], 1])
})

test('way on: after the stop, a typed turn in its session that hands off gets the row under its prompt; Go on relays the run', async ($, on) => {
  const w = await started($, on, { shellAnswer: DONE })
  await shellWrites($, w)
  await turn($, w, 'Auto run stopped: Phase 3 needs the S3 key.')
  expect(w.said()).toEqual([WAY])
  await ownerTypes($)
  await says($, w, 'busy')
  await mainStep($)
  await shellWrites($, w)
  await turnEnd($, { ...TURN, answer: READY })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  expect([record(w).state, w.said()]).toEqual(['stopped', [WAY, EARLIER]])
  // Go on, from the pane, relays it to its next session as a run.
  const pane = await asked($, w)
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  expect([record(w).state, record(w).sessions.length, w.clears, prompts(w).at(-1)!.split('\n')[0]]).toEqual(['running', 2, 2, NEXT_START])
})

for (const [what, kind, answer, want] of [
  ['a session stop', 'session', READY, [EARLIER]],
  ['a cleared one', 'cleared', READY, [EARLIER]],
  ['one stopped by you', 'owner', `Handed off: ${NOTE}.`, [ROW]],
] as const) {
  test(`way on: after the stop, ${what}: an attended session in the checkout that hands off gets ${kind === 'owner' ? 'the plain row' : 'the stop row, whatever its last line'}`, async ($, on) => {
    const w = await handsOff($, on)
    setRuns(w, { '/repo': { ...DEAD, state: 'stopped', kind, stampedAt: NOW, ...(kind === 'session' ? { reason: 'Needs the key.' } : {}) } })
    await writesNote($, w)
    await turnSays($, answer)
    expect(w.said()).toEqual(want)
  })
}

for (const [what, atStop, afterStop, isClean] of [
  ["clean: the note at the head, nothing building, only the owner's files uncommitted", () => {}, () => {}, true],
  ['a commit after the note', () => {}, (w: World) => (w.detect = detect({ revision: 'fff0000aaaa' })), false],
  ['a phase marked building', () => {}, (w: World) => (w.files[`/repo/${D1}`] = { text: HALF_BUILT, mtimeMs: NOW + 50 * 86_400_000 }), false],
  ["a file of the run's left", (w: World) => (w.status = changed('src/a.ts', 'src/b.ts')), () => {}, false],
] as [string, (w: World) => void, (w: World) => void, boolean][]) {
  test(`way on: clean Go on: ${what}`, async ($, on) => {
    const w = await started($, on, { status: changed('src/a.ts'), shellAnswer: DONE })
    w.detect = detect({ revision: HEX })
    await shellWrites($, w, () => put(w, NOTE, WHERE_NOTE, NOW + 40 * 86_400_000))
    await turn($, w, 'Auto run stopped: Phase 3 needs the S3 key.', 'answer', () => atStop(w))
    afterStop(w)
    const pane = await asked($, w)
    await pane.press({ key: 'run-fresh' })
    await w.clock.advance(SETTLE)
    const prompt = prompts(w).at(-1)!
    expect([record(w).state, prompt.split('\n')[0], prompt.includes('ended early'), prompt.split('\n').at(-1)]).toEqual(['running', NEXT_START, !isClean, SESSION_DONE])
  })
}

test('prompt: one line says that Resume exists under an answer that ends with the prompt, in the terminal and never in an auto run', async ($, on) => {
  const LINE = GO_ON_LINE
  const w = await handsOff($, on)
  await writesNote($, w)
  await turnSays($, READY)
  expect(w.said()).toEqual([LINE])
  const drawnRow = async (text: string, data: unknown, surface = 'terminal') => ((await $.ui.render({ surface, plugin: 'dforge', component: 'next', requestId: 'row:r1', props: { text, data } } as any)) as any)
  expect(runsIn(await drawnRow(LINE, (w.rows().at(-1) as any).message.data))).toEqual([[LINE, 'd']])
  // One that left the prompt out gets both ways, on the desktop the one by hand.
  expect(runsIn(await drawnRow(ROW, undefined)).map(([text]) => text)).toEqual([LINE, 'Or by hand: /clear, then', ROW])
  expect(runsIn(await drawnRow(ROW, undefined, 'desktop')).map(([text]) => text)).toEqual(['Next session: /clear, then', ROW])
})

for (const [why, ends] of OVERS) {
  test(`record: a stopped run leaves Plans by itself with one line, ${why}, and another plan starts by button, command and dialog`, async ($, on) => {
    const w = await oldRunSession($, on)
    await answered($, '')
    const pane = await paneOf($)
    await w.clock.advance(1000)
    expect([runsOf(w), w.logs]).toEqual([{ '/repo': OLD_RUN }, []])
    ends(w)
    await w.clock.advance(3000)
    expect([runsOf(w), w.logs]).toEqual([{}, [OVER(why)]])
    expect((await rowText(pane, 'plans')).some(row => row.includes('Other plan'))).toBe(false)
    await pane.press({ key: 'run-ask' })
    await w.clock.advance(0)
    await pane.press({ key: 'run-start' })
    await w.clock.advance(SETTLE)
    expect([w.clears, record(w)?.plan, record(w)?.state, w.asks]).toEqual([1, D1, 'running', []])
  })

  test(`record: with the pane closed the run goes before a start, ${why}: by the command, by a plan's path and by the dialog`, async ($, on) => {
    const w = await oldRunSession($, on)
    let pane: any
    const starts: [string, () => Promise<unknown>][] = [
      ['command', async () => (pane = await asked($, w)).press({ key: 'run-start' })],
      ['path', () => runsBy($, w, D1, pane)],
      ['dialog', async () => {
        await picks($, w, 'Auto run')
        await turn($, w, 'The cockpit starts it.')
      }],
    ]
    for (const [by, begin] of starts) {
      ends(w)
      setRuns(w, { '/repo': OLD_RUN })
      w.logs.length = w.clears = 0
      w.sessionId = 's1'
      if (w.isPaneUp) await answered($, '')
      await begin()
      await w.clock.advance(SETTLE)
      expect([by, w.clears, record(w)?.plan, record(w)?.state, w.asks, w.logs]).toEqual([by, 1, D1, 'running', [], [OVER(why)]])
      await answered($, 'stop')
      await answered($, 'stop')
    }
  })
}

test('record: one with every phase built and no report stays, and so does one whose report cannot be read: Verify is owed', async ($, on) => {
  const w = await oldRunSession($, on)
  await answered($, '')
  put(w, SECOND, OTHER('Other plan').replace('Phase 2: Last', 'Phase 2: Last (done)'))
  await w.clock.advance(3000)
  put(w, OTHER_REPORT, `# Verification: Other plan\n\n**Plan:** ${SECOND}\n\n## Asked items\n\nAll of them.\n`)
  await w.clock.advance(3000)
  expect([runsOf(w), w.logs]).toEqual([{ '/repo': OLD_RUN }, []])
})

test('record: a stopped run whose own session writes the report finishes, and the plan kept to follow it starts', async ($, on) => {
  const w = await oldRunSession($, on)
  w.cockpitSays = 'Go on with it first'
  await picks($, w, 'Auto run')
  await settles($, w, 'The cockpit settles the old run first.')
  await settles($, w, 'Auto run stopped: phase 3 needs a key.')
  expect([record(w).state, record(w).then, record(w).isTurnOn]).toEqual(['stopped', D1, undefined])
  await answered($, '')
  await ownerTypes($, 'Here is the key: finish it.')
  await says($, w, 'busy')
  await mainStep($)
  // The record says that its session works again, for the others that look.
  expect([record(w).state, record(w).isTurnOn, record(w).stampedAt]).toEqual(['stopped', true, w.clock.now()])
  put(w, OTHER_REPORT, REPORT_TEXT.replace(D1, SECOND))
  await w.clock.advance(3000)
  expect([record(w).plan, record(w).state]).toEqual([SECOND, 'stopped'])
  await turnEnd($, { ...TURN, answer: 'Verified.' })
  await says($, w, 'idle')
  await w.clock.advance(2 * SETTLE)
  expect([record(w).plan, record(w).state, prompts(w).at(-1)?.split('\n')[0]]).toEqual([D1, 'running', START_PROMPT])
  expect(w.logs.at(-1)).toBe(`the auto run finished; the auto run of ${D1}, kept to follow it, starts.`)
})

test("record: a turn of a stopped run's session that brings no report takes its mark away, and the run goes once its plan is closed", async ($, on) => {
  const w = await started($, on)
  await turn($, w, 'Auto run stopped: it needs the key.')
  await answered($, '')
  await ownerTypes($, 'Close the plan.')
  await turn($, w, 'It is closed.', 'answer', () => {
    expect(record(w).isTurnOn).toBe(true)
    put(w, D1, CLOSED(PLAN_TEXT, '2026-12-15 — given up'), NOW + 9)
  })
  await w.clock.advance(2000)
  expect([record(w), w.logs.at(-1), w.line]).toEqual([null, `the auto run of "${CSV}" is over: its plan is closed.`, undefined])
})

test('record: other sessions leave a run whose session works again for three minutes after its last word, and the line names the plan that was to follow', async ($, on) => {
  const w = await oldRunSession($, on)
  const working = { ...OLD_RUN, isTurnOn: true, stampedAt: w.clock.now(), then: D1 }
  const finished = { ...OLD_RUN, state: 'finished', kind: undefined, reason: undefined, stampedAt: w.clock.now(), then: D1 }
  await answered($, '')
  for (const one of [working, finished]) {
    w.logs.length = 0
    put(w, SECOND, CLOSED_OTHER)
    setRuns(w, { '/repo': { ...one, stampedAt: w.clock.now() } })
    await passes(w, 2 * MINUTE)
    expect([one.state, record(w)?.plan, w.logs]).toEqual([one.state, SECOND, []])
    // A pane that nothing moves looks every five seconds.
    await passes(w, MINUTE + 6000)
    expect([one.state, record(w), w.logs]).toEqual([one.state, null, [OVER('its plan is closed', ` "${CSV}" no longer follows it.`)]])
  }
})

test("record: a finished run's row stays with its choices until its plan is closed", async ($, on) => {
  const w = await oldRunSession($, on)
  setRuns(w, { '/repo': { ...OLD_RUN, state: 'finished', kind: undefined, reason: undefined } })
  put(w, OTHER_REPORT, REPORT_TEXT.replace(D1, SECOND))
  await answered($, '')
  await w.clock.advance(3000)
  expect([record(w)?.state, w.logs]).toEqual(['finished', []])
  put(w, SECOND, CLOSED_OTHER)
  await w.clock.advance(3000)
  expect([record(w), w.logs]).toEqual([null, [OVER('its plan is closed')]])
})

test("record: a live run whose plan the owner closes ends at its turn's end in place of going on", async ($, on) => {
  const w = await started($, on)
  await turn($, w, READY, 'answer', () => {
    builds(w, CLOSED(PLAN_TEXT, '2026-12-15 — given up'))
    expect(record(w).state).toBe('running')
  })
  expect([record(w), w.clears, w.prompts.length, w.line]).toEqual([null, 1, 1, undefined])
  expect(w.logs).toEqual([`the auto run of "${CSV}" is over: its plan is closed.`])
})

test('record: a run set aside goes with the same line once its plan is over', async ($, on) => {
  const w = await runSession($, on, { files: { [D1]: UNMARKED, [SECOND]: OTHER('Other plan') } })
  setRuns(w, { [ASIDE]: OLD_RUN })
  await answered($, '')
  put(w, SECOND, CLOSED_OTHER)
  await w.clock.advance(3000)
  expect([runsOf(w), w.logs]).toEqual([{}, [OVER('its plan is closed')]])
})

test('name: Shells names a command by the description given with it, else by its program and first words', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  const row = async (tasks: unknown[]) => {
    await leaves($, w, tasks)
    await w.clock.advance(1000)
    return shellText(pane)
  }
  expect(await row([described('b1', 'Run the plugin tests')])).toEqual(['● Run the plugin tests 0s'])
  expect(await row([background('b2', CI_WATCH)])).toEqual(['● gh run watch 0s'])
  expect(await row([described('b3', '', CI_WATCH)])).toEqual(['● gh run watch 0s'])
  expect(await row([{ id: 'm1', type: 'monitor', status: 'running', description: 'CI of the branch' }])).toEqual(['● CI of the branch 0s', '1 monitor'])
})

test('name: a call in the foreground is named so too', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  await mainStep($)
  const named = $.tool.run({ tool: 'Bash', tool_use_id: 'u1', command: 'node ptest.mjs 20', description: 'Run the plugin tests' } as any)
  await w.clock.advance(11_000)
  expect(await shellText(pane)).toEqual(['● Run the plugin tests 10s'])
  w.finish['node ptest.mjs 20']!()
  await named
  const bare = $.tool.run({ tool: 'PowerShell', tool_use_id: 'u2', command: CI_WATCH } as any)
  await w.clock.advance(11_000)
  expect(await shellText(pane)).toEqual(['● gh run watch 10s'])
  w.finish[CI_WATCH]!()
  await bare
})

test('phase end: the session is told to hand off when one more like the largest of this plan would pass the budget', async ($, on) => {
  const w = await onPiece($, on)
  setOptions(w, { budget: 35 })
  const { context } = await buildsPhase($, w, 3, 40_000, 60_000)
  expect(context).toEqual([tooBig('60k', '20k', '70k')])
  expect(sizesOf(w)).toEqual([{ plan: PIECE_PLAN, phases: { 3: { tokens: 20_000, done: true } } }])
  expect(w.said()).toEqual([])
})

test('phase end: nothing is said after a small phase, for another plan\'s large one, or once the budget was told', async ($, on) => {
  const w = await onPiece($, on)
  setOptions(w, { budget: 35 })
  setSizes(w, { '/repo': [{ plan: D1, phases: { 1: { tokens: 50_000, done: true } } }], '/else': [{ plan: PIECE_PLAN, phases: { 1: { tokens: 50_000, done: true } } }] })
  const { text, context } = await buildsPhase($, w, 3, 55_000, 60_000)
  expect(context).toEqual([])
  w.tokens = 72_000
  await mainStep($)
  expect((await buildsPhase($, w, 4, 61_000, 75_000, text)).context).toEqual([])
  expect(w.said().at(-1)).toBe(remindOwn('72k', '70k'))
})

test('phase end: a mark made by a shell counts as well, by the whole path or from the plan\'s own folder, and a subagent\'s does not', async ($, on) => {
  const w = await onPiece($, on)
  setOptions(w, { budget: 35 })
  const bash = (command: string, over = {}) => ({ tool: 'Bash', command, timeout: 1000, ...over })
  const { text, context } = await buildsPhase($, w, 3, 40_000, 60_000, PIECE_TEXT, bash(`sed -i 's/x/y/' ${PIECE_PLAN} && git commit -qam x`))
  expect(context.length).toBe(1)
  expect((await buildsPhase($, w, 4, 61_000, 66_000, text, bash('sed -i s/x/y/ plan.md'))).context).toEqual([tooBig('66k', '20k', '70k')])
  await buildsPhase($, w, 4, 10_000, 60_000, text, bash(`sed ${PIECE_PLAN}`, { agentId: 'a' }))
  expect(sizesOf(w)).toEqual([{ plan: PIECE_PLAN, phases: { 3: { tokens: 20_000, done: true }, 4: { tokens: 6000, done: true } } }])
})

test('run: a lacking note is told of once, and the mended one starts the next session', async ($, on) => {
  const w = await started($, on)
  await turn($, w, READY, 'answer', () => {
    builds(w)
    w.status = uncommitted('src/b.ts')
    writesWhole(w, text => text.replace('`src/b.ts`', 'one file').replace(/## Next[^]*/, ''))
  })
  expect([w.clears, record(w).state, record(w).mended]).toEqual([1, 'running', true])
  expect(prompts(w).at(-1)).toBe(MEND(`${NAMES_FILE('src/b.ts')}\n- the next step: the first item under \`## Next\``))
  await turn($, w, READY, 'answer', () => writesWhole(w))
  expect([w.clears, prompts(w).at(-1), record(w).owner, record(w).phasesDone, record(w).mended]).toEqual([2, NEXT_PROMPT, 'n2', 2, undefined])
})

test('run: a lacking note that stays so stops the run with what it lacks, and a later session is told again first', async ($, on) => {
  const w = await started($, on)
  const lacking = () => {
    builds(w)
    w.status = uncommitted('src/b.ts')
    writesWhole(w, text => text.replace('`src/b.ts`', 'one file'))
  }
  await turn($, w, READY, 'answer', lacking)
  await turn($, w, READY, 'answer', () => writesWhole(w))
  expect([w.clears, record(w).owner]).toEqual([2, 'n2'])
  await turn($, w, READY, 'answer', () => {
    builds(w, BUILT(PLAN_TEXT))
    writesWhole(w, text => text.replace('`src/b.ts`', 'one file'))
  })
  expect([w.clears, record(w).state, prompts(w).at(-1)]).toEqual([2, 'running', MEND(NAMES_FILE('src/b.ts'))])
  await turn($, w, READY, 'answer')
  expect([w.clears, record(w).state, record(w).kind, record(w).reason, record(w).phasesDone, record(w).head]).toEqual([2, 'stopped', 'note', 'src/b.ts', 4, (w.detect as any).revision])
  expect(w.line).toBe('dforge auto run stopped: its handoff note lacks src/b.ts · go on with /dforge:cockpit run')
  // The owner's Go on starts a session with a clean count.
  await turn($, w, 'Fine.')
  const pane = await asked($, w)
  expect(await pane.find({ key: 'run-here' })).toBe(undefined)
})

test('run: a lacking note with no commit in its Where line is told of, and stops nothing', async ($, on) => {
  const w = await started($, on)
  const lacking = () => writesWhole(w, text => text.replace(/ · [0-9a-f]{7}\n/, '\n'))
  await turn($, w, READY, 'answer', () => {
    builds(w)
    lacking()
  })
  expect([w.clears, prompts(w).at(-1)]).toEqual([1, MEND(`- its \`**Where:**\` line, which has to be: \`**Where:** /repo · feat/export-csv · ${(w.detect as any).revision}\``)])
  await turn($, w, READY, 'answer', lacking)
  expect([w.clears, record(w).state, prompts(w).at(-1)]).toEqual([2, 'running', NEXT_PROMPT])
})

test('run: a lacking note: the files the run lists as the owner\'s, and those the plan\'s Log does, need no name', async ($, on) => {
  const w = await started($, on, { status: uncommitted('src/a.ts') })
  await turn($, w, READY, 'answer', () => {
    builds(w, `${PLAN_TEXT}- Owner's files: src/c.ts\n`)
    w.status = uncommitted('src/a.ts', 'src/c.ts')
    writesWhole(w, text => text.replace('`src/a.ts`, `src/c.ts`', 'none of mine'))
  })
  expect([w.clears, record(w).state, prompts(w).at(-1)]).toEqual([2, 'running', `${NEXT_PROMPT}\n${OWNERS}`])
})

for (const [what, unread] of [['Git fails', (w: World) => (w.failVcs = true)], ['the changes are not said', (w: World) => (w.status = { unknown: 'not a trusted workspace' })], ['the changes never come', (w: World) => (w.status = new Promise(() => undefined) as any)]] as const) {
  test(`run: a lacking note is let be where ${what}: the run goes on`, async ($, on) => {
    const w = await started($, on)
    await turn($, w, READY, 'answer', () => {
      builds(w)
      writesWhole(w, text => text.replace('**Resume:**', ''))
      unread(w)
    })
    await w.clock.advance(MINUTE)
    expect([w.clears, record(w).state, prompts(w).at(-1)]).toEqual([2, 'running', NEXT_PROMPT])
  })
}

test('cut: a run stopped inside a phase goes on, and the next session hears where it starts and whose the files are', async ($, on) => {
  const w = await cutRun($, on, { status: uncommitted('src/a.ts') })
  await cutTurn($, w, async () => {
    await edits($, w, 'src/b.ts', 'mine')
    await edits($, w, 'src/d.ts', 'a subagent\'s', { tool: 'Write', file_path: '/repo/src/d.ts', content: 'x', agentId: 'a' })
    await edits($, w, 'src/n.ipynb', '{}', { tool: 'NotebookEdit', notebook_path: '/repo/src/n.ipynb', new_source: 'x' })
    w.status = uncommitted('src/a.ts', 'src/b.ts', 'src/c.ts', 'src/d.ts', 'src/n.ipynb')
  })
  expect(w.said().at(-1)).toBe(`${stopInside('91k', '70k')} ${GOES_ON}`)
  expect([w.clears, record(w).state, record(w).still, record(w).idle, record(w).cuts]).toEqual([2, 'running', undefined, undefined, { phase: 3, n: 1 }])
  expect(prompts(w).at(-1)).toBe([NEXT_PROMPT, OWNERS, `${STARTS_INSIDE('phase 3')} Its uncommitted files, beside the plan's own: src/b.ts, src/d.ts, src/n.ipynb.`, NOT_KNOWN('src/c.ts')].join('\n'))
  // What that session left is the run's in the next one too, though only this one wrote it.
  await cutTurn($, w, async () => void (await edits($, w, 'src/e.ts', 'mine')))
  w.status = uncommitted('src/a.ts', 'src/b.ts', 'src/c.ts')
  expect([w.clears, record(w).cuts, record(w).cutFiles]).toEqual([3, { phase: 3, n: 2 }, { phase: 3, ours: ['src/b.ts', 'src/d.ts', 'src/n.ipynb'], unknown: ['src/c.ts'] }])
  // The phase done, the counts and the files are gone.
  await turn($, w, READY, 'answer', () => builds(w, DONE_TOO(3, PLAN_TEXT)))
  expect([w.clears, record(w).cuts, record(w).cutFiles, prompts(w).at(-1)]).toEqual([4, undefined, undefined, `${NEXT_PROMPT}\n${OWNERS}`])
})

test('cut: at a phase\'s end and past the budget too, a run\'s session hears that a hand-off is no stop', async ($, on) => {
  const w = await cutRun($, on)
  w.tokens = 71_000
  await mainStep($)
  expect(w.said().at(-1)).toBe(`${remindOwn('71k', '70k')} ${GOES_ON}`)
  w.tokens = 30_000
  await mainStep($)
  setSizes(w, { '/repo': [{ plan: D1, phases: { 1: { tokens: 30_000, done: true } } }] })
  w.tokens = 60_000
  const called = await edits($, w, D1, DONE_TOO(3, PLAN_TEXT))
  expect((called.context ?? []).filter((one: string) => one.startsWith('dforge: the context is at'))).toEqual([`${tooBig('60k', '30k', '70k')} ${GOES_ON}`])
})

test('cut: the third one inside the same phase stops the run, and Go on tells whose the files are', async ($, on) => {
  const w = await cutRun($, on)
  for (const n of [1, 2]) {
    await cutTurn($, w, () => void commits(w))
    expect([w.clears, record(w).cuts]).toEqual([n + 1, { phase: 3, n }])
  }
  await cutTurn($, w, async () => {
    commits(w)
    await edits($, w, 'src/b.ts', 'mine')
    w.status = uncommitted('src/b.ts', 'src/c.ts')
  })
  expect([w.clears, record(w).state, record(w).kind, record(w).why, record(w).phase, record(w).head]).toEqual([3, 'stopped', 'progress', 'cuts', 3, (w.detect as any).revision])
  expect(w.line).toBe('dforge auto run stopped: phase 3 filled three sessions · go on with /dforge:cockpit run')
  expect(record(w).cutFiles).toEqual({ phase: 3, ours: ['src/b.ts'], unknown: ['src/c.ts'] })
  const pane = await asked($, w)
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  expect([w.clears, record(w).state, record(w).cuts]).toEqual([4, 'running', undefined])
  expect(prompts(w).at(-1)).toContain(NOT_KNOWN('src/c.ts'))
})

test('cut: two in a row that brought neither a commit nor a file stop the run; a file a command wrote is one', async ($, on) => {
  const w = await cutRun($, on, { files: { [D1]: PLAN_TEXT } })
  await cutTurn($, w)
  expect([w.clears, record(w).idle]).toEqual([2, 1])
  // Nothing wrote it with a tool: the disk says so.
  await cutTurn($, w, () => {
    w.status = uncommitted('src/made.ts')
    put(w, 'src/made.ts', 'x', w.clock.now() + 1)
  })
  expect([w.clears, record(w).idle, record(w).cutFiles.unknown]).toEqual([3, undefined, ['src/made.ts']])
  const other = PLAN_TEXT.replace('Download button', 'Download button (building from a1b2c3d)')
  await cutTurn($, w, undefined, other)
  expect([w.clears, record(w).idle]).toEqual([4, 1])
  await cutTurn($, w, undefined, other)
  expect([w.clears, record(w).state, record(w).why]).toEqual([4, 'stopped', 'idle'])
  expect(w.line).toBe('dforge auto run stopped: two sessions in a row stopped inside a phase and wrote nothing · go on with /dforge:cockpit run')
})

test('cut: in Verify it says so and counts as one of its three; at a phase\'s end after all it is a plain hand-off', async ($, on) => {
  const w = await cutRun($, on)
  await cutTurn($, w, () => void commits(w), PLAN_TEXT)
  expect([w.clears, record(w).phasesDone, record(w).cuts, record(w).cutFiles, prompts(w).at(-1)]).toEqual([2, 2, undefined, undefined, NEXT_PROMPT])
  await turn($, w, READY, 'answer', () => builds(w, BUILT(PLAN_TEXT)))
  expect(record(w).after).toBe(undefined)
  for (const after of [1, 2]) {
    await cutTurn($, w, () => void commits(w), BUILT(PLAN_TEXT))
    expect([record(w).state, record(w).after]).toEqual(['running', after])
  }
  expect(prompts(w).at(-1)).toBe(`${NEXT_PROMPT}\n${STARTS_INSIDE('Verify')} Beside the plan's own files it left no uncommitted file that is surely its own.`)
  await cutTurn($, w, () => void commits(w), BUILT(PLAN_TEXT))
  expect([record(w).state, record(w).why]).toEqual(['stopped', 'verify'])
})

test('cut: a lacking note is told of there too, and the mended one goes on inside the phase', async ($, on) => {
  const w = await cutRun($, on)
  await cutTurn($, w, async () => {
    await edits($, w, 'src/b.ts', 'mine')
    w.status = { unknown: 'later' }
  })
  expect([w.clears, record(w).cutFiles]).toEqual([2, { phase: 3, ours: [], unknown: [] }])
  await says($, w, 'busy')
  w.tokens = 91_000
  await mainStep($)
  await edits($, w, 'src/b.ts', 'mine')
  w.status = uncommitted('src/b.ts')
  writesWhole(w, text => text.replace('`src/b.ts`', 'one file'))
  await turnEnd($, { ...TURN, answer: READY })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  expect([w.clears, prompts(w).at(-1), record(w).cuts]).toEqual([2, MEND(NAMES_FILE('src/b.ts')), { phase: 3, n: 1 }])
  await turn($, w, READY, 'answer', () => writesWhole(w))
  expect([w.clears, record(w).cuts]).toEqual([3, { phase: 3, n: 2 }])
  expect(prompts(w).at(-1)).toContain("Its uncommitted files, beside the plan's own: src/b.ts.")
})

test('cut: what a stopped session of the run left is the run\'s too, once the one after Go on is cut', async ($, on) => {
  const w = await cutRun($, on)
  await turn($, w, 'Auto run stopped: Phase 3 needs the key.', 'answer', () => {
    w.status = uncommitted('src/b.ts')
  })
  expect([record(w).state, record(w).leftFiles]).toEqual(['stopped', ['src/b.ts']])
  const pane = await asked($, w)
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  expect(record(w).state).toBe('running')
  await cutTurn($, w, () => {
    w.status = uncommitted('src/b.ts', 'src/c.ts')
  })
  expect(record(w).cutFiles).toEqual({ phase: 3, ours: ['src/b.ts'], unknown: ['src/c.ts'] })
})
for (const [name, plan, given, isTold] of [
  ['with no branch and nothing built is told to make it first', UNPLACED, {}, true],
  ['that has its branch is not', UNPLACED.replace('**Approved:** 2026-12-10', '**Approved:** 2026-12-10\n**Branch:** feat/export-csv'), {}, false],
  ['with phases done and no line, an old build, is not', PLAN_TEXT, {}, false],
] as [string, string, Given, boolean][]) {
  test(`the auto run: a plan ${name}`, async ($, on) => {
    const w = await started($, on, { files: { [D1]: plan }, ...given })
    expect([w.prompts.length, prompts(w)[0]!.startsWith(START_PROMPT), prompts(w)[0]!.includes(MAKE_BRANCH())]).toEqual([1, true, isTold])
  })
}

for (const [what, over, says, key] of [
  ['goes on', {}, 'goes on, and its plan file is gone', 'run-stop'],
  ['has stopped', { state: 'stopped', kind: 'owner' }, 'has stopped, and its plan file is gone', 'run-dismiss'],
] as [string, Record<string, unknown>, string, string][]) {
  test(`Plans: a run that ${what} and whose plan file was deleted is named, with the button that ends it (F3.365)`, async ($, on) => {
    // Its note stands on: the list of handoffs takes no place of that row.
    const w = await runSession($, on, {})
    put(w, NOTE, '# Export orders to CSV handoff 1 — 2026-12-14\n\n**Resume:** x\n\n## Next\n\n1. Phase 3.\n', NOW)
    setRuns(w, { '/repo': { ...RUN, ...over, stampedAt: w.clock.now() } })
    delete w.files[`/repo/${D1}`]
    await answered($, '')
    const pane = await paneOf($)
    await w.clock.advance(6000)
    expect(await cardText(pane, 'plans')).toContain(says)
    await pressKey(pane, w, key)
    expect(record(w)?.state ?? null).toBe(key === 'run-stop' ? 'stopped' : null)
  })
}

// ---- A run asked for by its plan's name, and a press on Start ----

const TWO = { [D1]: UNMARKED, [SECOND]: OTHER('Other plan') }
test('run <plan>: in the terminal of its owner that plan comes on show with the question, and nothing starts before Start there (G3.390)', async ($, on) => {
  const w = await runSession($, on, { files: TWO })
  const pane = await paneOf($)
  for (const [path, title] of [[SECOND, 'Other plan'], [D1, CSV]] as [string, string][]) {
    expect(await answered($, `run ${path}`)).toBe('Cockpit opened.')
    await w.clock.advance(5 * SETTLE)
    const rows = (await askText(pane)).join(' ')
    expect([rows.includes(title), rows.includes('[Start]'), w.clears, record(w)]).toEqual([true, true, 0, null])
    await pane.press({ key: 'run-cancel' })
    expect((await rowText(pane, 'plans')).join(' ')).toContain(title)
  }
  await runsBy($, w, SECOND, pane)
  await w.clock.advance(SETTLE)
  expect([record(w).plan, record(w).state, w.clears]).toEqual([SECOND, 'running', 1])
})

test('a press on Start shows starting… until the run is there, and says what it waits for when that takes long (G3.391)', async ($, on) => {
  const w = await runSession($, on)
  await answered($, 'run')
  const pane = await paneOf($)
  // A command of the owner's own runs in the session: no turn, and no prompt goes in.
  await says($, w, 'busy')
  await pane.press({ key: 'run-start' })
  await w.clock.advance(5000)
  expect([(await rowText(pane, 'plans')).join(' ').includes('starting…'), await buttonsOf(pane), w.logs]).toEqual([true, [], []])
  await w.clock.advance(6000)
  expect([w.logs, record(w)]).toEqual([['the auto run has not started yet: this session is still at work. The run starts once that is over.'], null])
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  expect([record(w).state, (await rowText(pane, 'plans')).join(' ').includes('starting…')]).toEqual(['running', false])
})

test('a press on Start that is refused says so, and has its button back (G3.391)', async ($, on) => {
  const w = await runSession($, on)
  await answered($, 'run')
  const pane = await paneOf($)
  w.failClears = 2
  await pane.press({ key: 'run-start' })
  await w.clock.advance(5000)
  expect([w.logs, record(w)]).toEqual([['Auto run not started: the conversation could not be cleared. Type /clear, then press again.'], null])
  await pane.press({ key: 'run-cancel' })
  expect(await buttonsOf(pane)).toContain('Auto run')
})

test('a press on Start that the stop command takes along before it began is told, and has its button back', async ($, on) => {
  const w = await runSession($, on)
  await answered($, 'run')
  const pane = await paneOf($)
  await says($, w, 'busy')
  await pane.press({ key: 'run-start' })
  expect(await answered($, 'stop')).toBe('Auto run stopped before it began. Press Auto run to start it again.')
  await says($, w, 'idle')
  await w.clock.advance(MINUTE)
  expect([w.clears, w.prompts, w.logs, record(w), (await buttonsOf(pane)).includes('Auto run'), (await rowText(pane, 'plans')).join(' ').includes('starting…')]).toEqual([0, [], [], null, true, false])
})

test('a press on Start that was lost as dforge was loaded anew is told once, and has its button back (G3.391)', async ($, on) => {
  // What another process of the plugin left: the press itself was kept there alone.
  let isLeft = true
  on('state.get', { plugin: 'dforge', key: 'starting' }, async (_: unknown, e: any, next: any) => {
    const kept = await next(e)
    return isLeft ? { value: { ...kept.value, value: D1 } } : kept
  })
  on('state.set', { plugin: 'dforge', key: 'starting' }, (_: unknown, e: any, next: any) => {
    isLeft = false
    return next(e)
  })
  const w = await runSession($, on)
  await w.clock.advance(SETTLE)
  await sessionStart($, START)
  await w.clock.advance(SETTLE)
  const pane = await paneOf($)
  expect([w.logs, record(w), (await buttonsOf(pane)).includes('Auto run')]).toEqual([['Auto run not started: dforge was loaded anew before it began. Start it once more.'], null, true])
})
