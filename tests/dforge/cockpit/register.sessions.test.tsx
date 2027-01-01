import { expect, test } from 'claude-code/testing'
import type { File } from './register.fixture'
import {
  setPicked, NOW, FOLDER, PLAN_TEXT, NOTE_TEXT, REPORT_TEXT, FINISHED_REPORT, BUILT, CLOSED, UNMARKED, OTHER, OLDER, D1, NOTE, REPORT, SECOND, HOME, detect,
  status, CLEAN, world, START, TURN, STEP, stepTurn, sessionStart, turnEnd, run, words, itemRowsOf, rowText, headline, label, place, opened, start, DAY, LONG,
  passes, spawns, ends, background, described, leaves, moved, inSettings, past, remind, remindPlain, noted, HALF, CSV, mainStep, crossesAgain, closedSession,
  shellText, taskEnds, MINUTE, wakeWords, wakeUps, SERVER, waitsFor, awayWords, usesSkill, ownerWrites, working, endsWith, opens, breaksOff, HELD, DONE,
  shell, ROW, ROOT_NOTE, OTHER_NOTE, writtenAt, writesNote, ownerTypes, handsOff, turnSays, FIRST_PROMPT, NEXT_PROMPT, READY, LABELS, QUESTION, record,
  prompts, SETTLE, runSession, says, turn, builds, wholeNote, picks, started, answered, asked, turnWith, WATCH, CI, changed, askText, named, doneIn, paneOf,
  withRun, stands, WORK, PIECE, PIECE_PLAN, PIECE_NOTE, PIECE_REPORT, STUDIO, ON, HERE, put, listsOf, listedNotes, PICKED_AUTO, sends, next, changes, starts,
  stopsWith, reports, commits, presses, notes, without, asks, told, lands, setOptions, setRuns, pickedOf, buildAsked, runsBy, norm, shownOf, outputOf,
  startsWriting, writes,
} from './register.fixture'


test('control characters in a plan title never reach the model', async ($, on) => {
  const w = await closedSession($, on, { tokens: 560_000, files: { [D1]: PLAN_TEXT.replace('# Export orders to CSV', '# Export\u001b[2J\u202E orders to CSV') } })
  await mainStep($)
  expect(w.said()).toEqual([remind('560k', '500k', `"${CSV}"`)])
})

test('with the pane closed the reminder names the plans of the root the session moved to', async ($, on) => {
  const w = await closedSession($, on, { tokens: 560_000 })
  await mainStep($)
  moved(w, '/wt')
  w.tokens = 300_000
  await mainStep($)
  w.tokens = 560_000
  await mainStep($)
  expect(w.said()).toEqual([remind('560k', '500k', `"${CSV}"`), remind('560k', '500k', '"Moved plan"')])
})

test('one reminder above the budget with the pane closed, and none again until a reading at or under it', async ($, on) => {
  const w = await closedSession($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT }, tokens: 560_000 })
  await mainStep($)
  expect(w.said()).toEqual([remind('560k', '500k', `"${CSV}"`)])
  const lists = w.calls.filter(call => call.startsWith('list ')).length
  w.tokens = 600_000
  await mainStep($)
  expect(w.said().length).toBe(1)
  // Told: the folder is not listed again.
  expect(w.calls.filter(call => call.startsWith('list ')).length).toBe(lists)
  w.tokens = 500_000
  await mainStep($)
  expect(w.said().length).toBe(1)
  w.tokens = 510_000
  await mainStep($)
  expect(w.said()).toEqual([remind('560k', '500k', `"${CSV}"`), remind('510k', '500k', `"${CSV}"`)])
  expect(w.calls.filter(call => /^vcs\.|^session\.repo|^write |^process /.test(call))).toEqual([])
})

test('a crossing in a turn\'s last reply reminds at the next turn\'s first step', async ($, on) => {
  const w = await closedSession($, on, { tokens: 400_000 })
  await mainStep($)
  expect(w.said()).toEqual([])
  w.tokens = 560_000
  await turnEnd($, TURN)
  expect(w.said()).toEqual([])
  await mainStep($)
  expect(w.said()).toEqual([remind('560k', '500k', `"${CSV}"`)])
})

test('with no token reading (a fresh or compacted context) nothing, until a reading', async ($, on) => {
  const w = await closedSession($, on, { tokens: undefined })
  await mainStep($)
  expect(w.said()).toEqual([])
  w.tokens = 560_000
  await mainStep($)
  expect(w.said().length).toBe(1)
  await $.session.compact({ trigger: 'auto', messages: [{ role: 'user', text: 'a', toolUses: [] }] } as any)
  w.tokens = undefined
  await mainStep($)
  w.tokens = 300_000
  await mainStep($)
  expect(w.said().length).toBe(1)
  w.tokens = 560_000
  await mainStep($)
  expect(w.said().length).toBe(2)
})

test('the reminder names one plan, two, or a count past two', async ($, on) => {
  const w = await closedSession($, on, { tokens: 560_000 })
  const again = async () => {
    w.tokens = 300_000
    await mainStep($)
    w.tokens = 560_000
    await mainStep($)
  }
  await mainStep($)
  w.files[`/repo/${SECOND}`] = { text: OTHER('Other plan'), mtimeMs: NOW - 90_000 }
  await again()
  w.files[`/repo/${FOLDER}/2026-11-20-third.md`] = { text: OTHER('Third plan'), mtimeMs: NOW - 99_000 }
  await again()
  expect(w.said()).toEqual([remind('560k', '500k', `"${CSV}"`), remind('560k', '500k', `"${CSV}" or "Other plan"`), remind('560k', '500k', 'one of the 3 plans in flight here')])
})

test('a subagent\'s step decides nothing', async ($, on) => {
  const w = await closedSession($, on, { tokens: 560_000 })
  await stepTurn($, { ...STEP, agentId: 'agent-1' })
  expect(w.said()).toEqual([])
  expect(w.calls.filter(call => call === 'usage')).toEqual([])
  await mainStep($)
  expect(w.said()).toEqual([remind('560k', '500k', `"${CSV}"`)])
})

test('an unapproved plan, an unmarked one or one with a report is not in flight; one that comes into flight is named at the next crossing', async ($, on) => {
  const w = await closedSession($, on, {
    tokens: 560_000,
    files: {
      [D1]: UNMARKED,
      [`${FOLDER}/2026-11-02-importer.md`]: { text: OLDER.replace('## Milestone 1: Queue', '## Phases\n\n### Phase 1: Queue (done)'), mtimeMs: NOW - 99_000 },
      [`${FOLDER}/2026-12-05-done.md`]: { text: OTHER('Done plan'), mtimeMs: NOW - 80_000 },
      [`${FOLDER}/2026-12-05-done.verify.md`]: { text: FINISHED_REPORT.replace('2026-12-10-export-csv.md', '2026-12-05-done.md'), mtimeMs: NOW - 70_000 },
    },
  })
  await mainStep($)
  await mainStep($)
  expect(w.said()).toEqual([remindPlain('560k', '500k')])
  w.files[`/repo/${NOTE}`] = { text: NOTE_TEXT, mtimeMs: NOW }
  await crossesAgain($, w)
  expect(w.said()).toEqual([remindPlain('560k', '500k'), remind('560k', '500k', `"${CSV}"`)])
})

test('a budget lowered under the context reminds at the next step; one raised above it re-arms', async ($, on) => {
  const w = world(on)
  const pane = await inSettings($)
  await mainStep($)
  expect(w.said()).toEqual([])
  for (let i = 0; i < 6; i += 1) await pane.press({ key: 'budget-lower' })
  expect(w.said()).toEqual([])
  await mainStep($)
  expect(w.said()).toEqual([noted('350k'), remind('380k', '350k', `"${CSV}"`)])
  for (let i = 0; i < 2; i += 1) await pane.press({ key: 'budget-raise' })
  await mainStep($)
  for (let i = 0; i < 2; i += 1) await pane.press({ key: 'budget-lower' })
  await mainStep($)
  expect(w.said()).toEqual([noted('350k'), remind('380k', '350k', `"${CSV}"`), noted('400k'), noted('350k'), remind('380k', '350k', `"${CSV}"`)])
})

test('a refused append is told again at the next step', async ($, on) => {
  const w = await closedSession($, on, { tokens: 450_000 })
  setOptions(w, { budget: 40 })
  w.denyAppend = true
  await mainStep($)
  expect(w.said()).toEqual([])
  w.denyAppend = false
  await mainStep($)
  expect(w.said()).toEqual([noted('400k'), remind('450k', '400k', `"${CSV}"`)])
})

test('the note, none at half the window, one with the last value after presses, back to half, and again after a compaction', async ($, on) => {
  const w = world(on)
  const pane = await inSettings($)
  const compact = (input: Record<string, unknown>) => $.session.compact({ messages: [{ role: 'user', text: 'a', toolUses: [] }], ...input } as any)
  await mainStep($)
  expect(w.said()).toEqual([])
  for (let i = 0; i < 3; i += 1) await pane.press({ key: 'budget-lower' })
  await pane.press({ key: 'budget-raise' })
  await mainStep($)
  await mainStep($)
  expect(w.said()).toEqual([noted('450k')])
  await pane.press({ key: 'budget-raise' })
  await pane.press({ key: 'budget-raise' })
  await mainStep($)
  expect(w.said()).toEqual([noted('450k'), HALF])
  await pane.press({ key: 'budget-lower' })
  await pane.press({ key: 'budget-lower' })
  await mainStep($)
  expect(w.said().length).toBe(3)
  // A precompute, a skipped compaction and a subagent's compaction forget nothing.
  await compact({ trigger: 'precompute' })
  w.skipCompact = true
  await compact({ trigger: 'manual' }).catch(() => undefined)
  w.skipCompact = false
  await compact({ trigger: 'auto', agentId: 'agent-1' })
  await mainStep($)
  expect(w.said().length).toBe(3)
  await compact({ trigger: 'auto' })
  await mainStep($)
  expect(w.said()).toEqual([noted('450k'), HALF, noted('450k'), noted('450k')])
})

test('a budget stored by another session is used at the next step', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  setOptions(w, { budget: 40 })
  await mainStep($)
  expect(w.said()).toEqual([noted('400k')])
  expect(await headline(pane, 'context')).toBe('▲ 380k of 400k')
})

test('shells: a command in the background stands there from its start, in a turn and between two, with an age that moves, until its end is heard', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  await stepTurn($, STEP)
  await $.tool.run({ tool: 'Bash', tool_use_id: 'u1', command: 'b1', description: 'Run the tests', run_in_background: true } as any)
  await w.clock.advance(30_000)
  expect([await headline(pane, 'shells'), await shellText(pane)]).toEqual(['1 running', ['● Run the tests 30s']])
  // The session waits for it between two turns alone, and so the card above the input will say.
  const waits = () => w.waitingSets.at(-1)?.value?.shown.map((one: any) => one.name) ?? []
  expect(waits()).toEqual([])
  const tests = [described('b1', 'Run the tests')]
  await $.classic.Stop({ stop_hook_active: false, background_tasks: tests } as any)
  await turnEnd($, TURN)
  await w.clock.advance(11_000)
  expect([await shellText(pane), waits()]).toEqual([['● Run the tests 40s'], ['Run the tests']])
  await mainStep($)
  await w.clock.advance(4000)
  expect([await shellText(pane), waits()]).toEqual([['● Run the tests 45s'], []])
  // Cut short before it says what is left: what ran before still does, until its end is heard.
  await turnEnd($, { ...TURN, reason: 'aborted', isAborted: true })
  await w.clock.advance(1000)
  expect([await shellText(pane), waits()]).toEqual([['● Run the tests 45s'], ['Run the tests']])
  await mainStep($)
  await taskEnds($, 'b1')
  await w.clock.advance(1000)
  expect(await pane.find({ key: 'shells' })).toBeUndefined()
})

test('shells: a call in the foreground stands there after ten seconds, a question to the owner or not, a subagent\'s never', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  await mainStep($)
  const call = $.tool.run({ tool: 'PowerShell', tool_use_id: 'u1', command: 'npm test' } as any)
  const theirs = $.tool.run({ tool: 'Bash', tool_use_id: 'u2', command: 'theirs', agentId: 'a' } as any)
  await w.clock.advance(9000)
  expect(await shellText(pane)).toEqual([])
  await w.clock.advance(2000)
  expect(await shellText(pane)).toEqual(['● npm test 10s'])
  // What the session waits for is another matter: with a question open it waits for the owner.
  const counts = () => w.waitingSets.at(-1)?.value?.counts ?? null
  await says($, w, 'waiting', 'permission prompt')
  await w.clock.advance(1000)
  expect([await shellText(pane), counts()]).toEqual([['● npm test 10s'], null])
  await says($, w, 'busy')
  // An agent is Agents' alone.
  const agent = $.tool.run({ tool: 'Agent', tool_use_id: 'u3', description: 'Review', prompt: 'x' } as any)
  await w.clock.advance(10_000)
  expect([await shellText(pane), counts()]).toEqual([['● npm test 20s'], [['agent', 1], ['shell', 1]]])
  w.finish['npm test']!()
  w.finish.theirs!()
  w.finish.Review!()
  await Promise.all([call, theirs, agent])
  await w.clock.advance(1000)
  expect([await shellText(pane), counts()]).toEqual([[], null])
})

test("waiting: a cleared conversation waits for nothing of the last one's", async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  await leaves($, w, [background('b1', 'npm test')])
  await w.clock.advance(1000)
  expect((await shellText(pane)).length).toBe(1)
  await $.session.end({ reason: 'clear', sessionId: 's1', resume: { id: 's1' } } as any)
  await w.clock.advance(1000)
  expect(await shellText(pane)).toEqual([])
})

test('waiting: an ended task leaves', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  await leaves($, w, [background('b1', 'npm test'), background('b2', 'npm run dev')])
  await w.clock.advance(1000)
  expect([await headline(pane, 'shells'), await shellText(pane)]).toEqual(['2 running', ['● npm test 0s', '● npm run dev 0s']])
  await taskEnds($, 'b2')
  await w.clock.advance(1000)
  expect(await shellText(pane)).toEqual(['● npm test 0s'])
  // A row of a task this session does not wait for changes nothing.
  await taskEnds($, 'b9')
  await w.clock.advance(1000)
  expect(await shellText(pane)).toEqual(['● npm test 5s'])
  await taskEnds($, 'b1', 'killed')
  await w.clock.advance(1000)
  expect([await shellText(pane), w.waitingSets.at(-1)?.value]).toEqual([[], null])
  // The engine's list with an ended task in it: that one is not waited for.
  await leaves($, w, [{ ...background('b3', 'npm test'), status: 'completed' }])
  await w.clock.advance(1000)
  expect(await shellText(pane)).toEqual([])
})

test('waiting: an ended task wakes nothing', LONG, async ($, on) => {
  const w = await waitsFor($, on, {}, [SERVER, background('b2', 'npm test')])
  await taskEnds($, 'b1', 'failed')
  await taskEnds($, 'b2', 'killed')
  await w.clock.advance(12 * MINUTE)
  expect(wakeUps(w)).toEqual([])
})

test('waiting: a shell stopped from the tasks dialog leaves within five seconds, by the last line of its output (G3.469)', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  await mainStep($)
  for (const id of ['b1', 'b2', 'b3']) await startsWriting($, w, { id })
  await starts($, w, { id: 'b4' })
  await leaves($, w, [background('b1', 'npm test'), background('b2', 'npm run dev'), background('b3', 'npm run build'), background('b4', 'npm run lint')])
  await w.clock.advance(4000)
  expect(await headline(pane, 'shells')).toBe('4 running')
  // The first is stopped, the second writes on, the third ended as the engine tells by a turn; of the fourth nobody knows where it writes.
  writes(w, 'b1', 'tick\n\n[killed]\n')
  writes(w, 'b2', 'the old one was [killed]\n')
  writes(w, 'b3', 'tick\n\n[exited with code 0]\n')
  await w.clock.advance(5000)
  expect((await shellText(pane)).map(text => text.replace(/ \d+s$/, ''))).toEqual(['● npm run dev', '● npm run build', '● npm run lint'])
  expect(w.waitingSets.at(-1)?.value?.counts).toEqual([['shell', 3]])
  // One whose file is gone runs on for all that is known.
  delete w.files[outputOf('b2')]
  await w.clock.advance(5000)
  expect((await shellText(pane)).length).toBe(3)
})

test('waiting: a shell whose output says [killed] for less than two seconds, and goes on, stays (G3.469)', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  await mainStep($)
  await startsWriting($, w, { id: 'b1' })
  await leaves($, w, [background('b1', 'npm test')])
  await w.clock.advance(4000)
  // What the command itself prints may read so for a moment.
  for (let n = 1; n <= 4; n += 1) {
    writes(w, 'b1', `${'tick\n'.repeat(n)}\n[killed]\n`)
    await w.clock.advance(1900)
  }
  expect(await headline(pane, 'shells')).toBe('1 running')
  await w.clock.advance(4000)
  expect(await headline(pane, 'shells')).not.toBe('1 running')
})

test('waiting: a shell stopped from the tasks dialog wakes nothing, with the cockpit closed too (G3.469)', LONG, async ($, on) => {
  const w = await closedSession($, on, { ttl: '1h', life: 15 })
  await mainStep($)
  await startsWriting($, w, { id: 'b1' })
  await leaves($, w, [SERVER])
  await w.clock.advance(MINUTE)
  writes(w, 'b1', 'tick\n\n[killed]\n')
  await w.clock.advance(12 * MINUTE)
  expect(wakeUps(w)).toEqual([])
})

test("waiting: a command's text is never stored", async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  await leaves($, w, [background('b1', 'deploy --token s3cret')])
  await w.clock.advance(5000)
  expect((await shellText(pane)).join('')).toContain('deploy s3cret')
  expect(JSON.stringify([w.stored, w.agentSets, w.tokenSets])).not.toContain('s3cret')
  // The two values that hold it are the session's own: no write of them lasts.
  for (const sets of [w.waitingSets, w.shellSets]) {
    expect(JSON.stringify(sets)).toContain('s3cret')
    for (const one of sets) expect(one.lasts).toBe(undefined)
  }
})

test('a resume brings told and noted back, and every write of them lasts with the transcript', async ($, on) => {
  const w = await closedSession($, on, { tokens: 450_000 })
  setOptions(w, { budget: 40 })
  await mainStep($)
  expect(w.said()).toEqual([noted('400k'), remind('450k', '400k', `"${CSV}"`)])
  w.sessionId = 's2'
  await sessionStart($, START)
  await mainStep($)
  expect(w.said().length).toBe(2)
  w.tokens = 300_000
  await mainStep($)
  await $.session.compact({ trigger: 'auto', messages: [{ role: 'user', text: 'a', toolUses: [] }] } as any)
  await mainStep($)
  expect(w.said().length).toBe(3)
  expect(w.sets.length).toBeGreaterThanOrEqual(3)
  for (const one of w.sets) expect(one.lasts).toBe('transcript')
})

test('wake-up: one at 50 minutes, ten before the cache expires, with the pane closed', LONG, async ($, on) => {
  const w = await waitsFor($, on, { life: 60 })
  await passes(w, 50 * MINUTE - 1000)
  expect(wakeUps(w)).toEqual([])
  await passes(w, 1000)
  expect(wakeUps(w)).toEqual([wakeWords(50, '1 shell')])
  // One that started no turn is not repeated.
  await passes(w, 12 * MINUTE)
  expect(wakeUps(w).length).toBe(1)
})

test('watch: no wake-up for a comment watch alone', LONG, async ($, on) => {
  const w = await waitsFor($, on, {}, [WATCH])
  await w.clock.advance(20 * MINUTE)
  expect(wakeUps(w)).toEqual([])
})

test('wake-up: three in a row and no fourth, also when work that ended started a turn between them; from zero once the owner writes', LONG, async ($, on) => {
  const w = await waitsFor($, on)
  await passes(w, 5 * MINUTE)
  await leaves($, w, [SERVER, background('b2', 'npm test')])
  await passes(w, 2 * MINUTE)
  expect(wakeUps(w).length).toBe(1)
  // b2 ends: its turn renews the cache by itself.
  await leaves($, w, [SERVER])
  await passes(w, 5 * MINUTE)
  expect(wakeUps(w)).toEqual([wakeWords(5, '1 shell'), wakeWords(5, '1 shell')])
  await leaves($, w, [SERVER])
  await passes(w, 5 * MINUTE)
  expect(wakeUps(w).at(-1)).toBe(wakeWords(10, '1 shell'))
  await leaves($, w, [SERVER])
  await passes(w, 16 * MINUTE)
  expect(wakeUps(w).length).toBe(3)
  await $.prompt.submit({ text: 'a task ended', origin: { kind: 'task-notification' } } as any)
  await leaves($, w, [SERVER])
  await passes(w, 5 * MINUTE)
  expect(wakeUps(w).length).toBe(3)
  await $.prompt.submit({ text: 'go on', origin: { kind: 'composer' } } as any)
  await leaves($, w, [SERVER])
  await passes(w, 5 * MINUTE)
  expect(wakeUps(w).length).toBe(4)
})

test('wake-up: a request between turns moves the expiry, and the timer with it', async ($, on) => {
  const w = await waitsFor($, on)
  await passes(w, 3 * MINUTE)
  w.expiresAt = w.clock.now() + 15 * MINUTE
  await passes(w, 5 * MINUTE - 1000)
  expect(wakeUps(w)).toEqual([])
  await passes(w, 1000)
  expect(wakeUps(w)).toEqual([wakeWords(8, '1 shell')])
})

test('wake-up: for an agent too, while the engine says busy for it, and none for one that ended unheard', async ($, on) => {
  const w = await closedSession($, on, { ttl: '1h', life: 15 })
  const agent = { id: 'a', type: 'subagent', status: 'running', description: 'Build phase 3' }
  await spawns($, w, 'a', 'Build phase 3')
  await leaves($, w, [agent])
  w.doing = { status: 'busy' }
  await passes(w, 5 * MINUTE)
  expect(wakeUps(w)).toEqual([wakeWords(5, '1 agent')])
  await leaves($, w, [agent])
  w.agents = w.agents.map(one => ({ ...one, status: 'killed' }))
  await passes(w, 6 * MINUTE)
  expect(wakeUps(w).length).toBe(1)
})

test('wake-up: none while a question is open; one once it is closed, and none after the cache expired', LONG, async ($, on) => {
  const w = await waitsFor($, on)
  await says($, w, 'waiting', 'dialog open')
  await passes(w, 7 * MINUTE)
  expect(wakeUps(w)).toEqual([])
  await says($, w, 'idle')
  await passes(w, MINUTE)
  expect(wakeUps(w).length).toBe(1)
  await leaves($, w, [SERVER])
  await says($, w, 'waiting', 'dialog open')
  await passes(w, 16 * MINUTE)
  await says($, w, 'idle')
  await passes(w, 5 * MINUTE)
  expect(wakeUps(w).length).toBe(1)
})

test('wake-up: none once the work has ended, nor for an interrupted turn or a failed one', LONG, async ($, on) => {
  const w = await waitsFor($, on)
  await passes(w, 2 * MINUTE)
  await leaves($, w, [])
  await passes(w, 6 * MINUTE)
  expect(wakeUps(w)).toEqual([])
  for (const reason of ['aborted', 'error']) {
    // The timer of the turn before is pending as this one begins.
    await leaves($, w, [SERVER])
    await passes(w, MINUTE)
    await mainStep($)
    await $.classic.Stop({ stop_hook_active: false, background_tasks: [SERVER] } as any)
    await turnEnd($, { ...TURN, reason, isAborted: reason === 'aborted' })
    await passes(w, 6 * MINUTE)
    expect({ reason, wakeUps: wakeUps(w) }).toEqual({ reason, wakeUps: [] })
  }
})

for (const [what, given] of [
  ['of five minutes', { ttl: '5m', life: 5 }],
  ['the host does not report', { ttl: null }],
] as const) {
  test(`wake-up: none for a cache ${what}`, async ($, on) => {
    const w = await waitsFor($, on, given)
    await passes(w, 6 * MINUTE)
    expect(wakeUps(w)).toEqual([])
  })
}

test('wake-up: none once the cache has expired, as on a machine that slept', async ($, on) => {
  const w = await waitsFor($, on)
  w.expiresAt = w.clock.now() + 4 * MINUTE
  await passes(w, 8 * MINUTE)
  expect(wakeUps(w)).toEqual([])
})

test('wake-up: none in an auto run, which looks after its own session', async ($, on) => {
  const w = await started($, on, { ttl: '1h', life: 15 })
  await leaves($, w, [SERVER])
  await passes(w, 6 * MINUTE)
  expect(wakeUps(w)).toEqual([])
})

test('wake-up: one in the conversation of a run that was stopped', async ($, on) => {
  const w = await started($, on, { ttl: '1h', life: 15 })
  await answered($, 'stop')
  await leaves($, w, [SERVER])
  await passes(w, 5 * MINUTE)
  expect([record(w).state, wakeUps(w)]).toEqual(['stopped', [wakeWords(5, '1 shell')]])
})

test('wake-up: one after the turn that finished a run and left work, judged only when the timer is set', LONG, async ($, on) => {
  const w = await started($, on, { ttl: '1h', life: 60 })
  w.files[`/repo/${REPORT}`] = { text: REPORT_TEXT, mtimeMs: NOW + 99_999 }
  await leaves($, w, [SERVER])
  await passes(w, 50 * MINUTE)
  expect([record(w).state, wakeUps(w)]).toEqual(['finished', [wakeWords(50, '1 shell')]])
})

test('wake-up: none in a session that is not interactive', async ($, on) => {
  const w = world(on, { ttl: '1h', life: 15 })
  setOptions(w, { openAtStart: 'never' })
  await sessionStart($, { ...START, isInteractive: false })
  await leaves($, w, [SERVER])
  await passes(w, 6 * MINUTE)
  expect(wakeUps(w)).toEqual([])
})

test('wake-up: the timer and the count go with the conversation', LONG, async ($, on) => {
  const w = await waitsFor($, on)
  await passes(w, 3 * MINUTE)
  await $.session.end({ reason: 'clear', sessionId: 's1', resume: { id: 's1' } } as any)
  await passes(w, 4 * MINUTE)
  expect(wakeUps(w)).toEqual([])
  for (let n = 1; n <= 3; n += 1) {
    await leaves($, w, [SERVER])
    await passes(w, 5 * MINUTE)
    expect(wakeUps(w).length).toBe(n)
  }
  await $.session.end({ reason: 'clear', sessionId: 's2', resume: { id: 's2' } } as any)
  await leaves($, w, [SERVER])
  await passes(w, 5 * MINUTE)
  expect(wakeUps(w).length).toBe(4)
})

test('wake-up: one that does not go in is not counted, and leaves the next turn its reminder', LONG, async ($, on) => {
  const w = await waitsFor($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT }, dropPrompts: true })
  await passes(w, 5 * MINUTE)
  expect(wakeUps(w)).toEqual([])
  w.dropPrompts = false
  w.tokens = 560_000
  for (let n = 1; n <= 3; n += 1) {
    await leaves($, w, [SERVER])
    if (n === 1) expect(w.said()).toEqual([remind('560k', '500k', `"${CSV}"`)])
    await passes(w, 5 * MINUTE)
    expect(wakeUps(w).length).toBe(n)
  }
})

test('wake-up: no budget reminder in its turn, and the reminder in the next one', async ($, on) => {
  const w = await waitsFor($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT } })
  await passes(w, 5 * MINUTE)
  w.tokens = 560_000
  await leaves($, w, [SERVER])
  expect([wakeUps(w).length, w.said()]).toEqual([1, []])
  await leaves($, w, [SERVER])
  expect(w.said()).toEqual([remind('560k', '500k', `"${CSV}"`)])
})

const ASK_NOW = 'dforge: that message now stands whole on the owner\'s screen. Open the host\'s question dialog for what it asks, as your next step and with no word before it, for what stands before a dialog in one reply is shown only in short. The owner has this switched on for every question, one they wanted in plain text too: that text they have now, and in the dialog they answer it. Ask at most four questions, the weightiest, each with two to four ready answers, the recommended one first and marked so; the approval of a plan is one, `Yes, as recommended` first. When it is where a plan is built or how its branch lands, ask both in one dialog: header `Where` with `This checkout`, `New branch` and `New worktree`, header `Landing` with `keep`, `merge` and `pull request`; a branch made here lands in `feat/export-csv`, so name that one. Put nothing into a question that only the message says. Asks it nothing that has ready answers, or have you no such dialog, write only: The question stands above.'

test('ask: a message that asks its owner ends whole, and is held once to open the dialog; an answer frees the next round (B3.369)', async ($, on) => {
  const w = await working($, on)
  const asks = 'Two ways lead there, and the first is smaller. Shall I build it?'
  expect(await stopsWith($, [], 'It is built, and all tests pass.')).toBe(undefined)
  expect(await stopsWith($, [], 'The text of `Are you sure?` is changed.')).toBe(undefined)
  expect(await stopsWith($, [], asks)).toBe(ASK_NOW)
  expect(await stopsWith($, [], 'The question stands above. Or not?')).toBe(undefined)
  await opens($, w)
  w.answer({ answers: { x: 'Yes' } })
  await w.clock.advance(0)
  expect(await stopsWith($, [], 'And under which name?')).toBe(ASK_NOW)
})

test('ask: where the dialog does not come, the message that asked is the answer: its question stands, and the owner who is away gets the handoff (B3.369)', LONG, async ($, on) => {
  const w = await runSession($, on, { ttl: '1h', life: 15 })
  await usesSkill($)
  await mainStep($)
  expect(await stopsWith($, [], 'Comma or semicolon?')).toBe(ASK_NOW)
  await endsWith($, 'The question stands above.')
  await w.clock.advance(5 * MINUTE)
  expect(wakeUps(w)).toEqual([awayWords(5)])
})

for (const [name, given, isInteractive] of [
  ['no dforge skill was used and the project has no docs/dforge', { skill: null, files: {} }, true],
  ['the switch is off, no dforge skill used', { skill: null, files: { [D1]: PLAN_TEXT }, options: { askDialog: false } }, true],
  ['the switch is off', { options: { askDialog: false } }, true],
  ['nobody is at the prompt', {}, false],
] as const) {
  test(`ask: a question stands in the text alone where ${name} (B3.369)`, async ($, on) => {
    world(on, { ttl: '1h', ...given } as any)
    await start($, 'terminal', isInteractive)
    if (!('skill' in given)) await usesSkill($)
    await mainStep($)
    expect(await stopsWith($, [], 'Shall I build it?')).toBe(undefined)
  })
}

for (const [name, given] of [
  ['here', { files: { [D1]: PLAN_TEXT } }],
  ["in the main checkout alone", { files: { [`/main/${D1}`]: PLAN_TEXT }, detect: detect({ mainRoot: '/main' }) }],
] as const) {
  test(`ask: with no dforge skill used a question opens in the dialog too, where the project's docs/dforge stands ${name} (B3.369)`, async ($, on) => {
    world(on, { ttl: '1h', ...given } as any)
    await start($, 'terminal', true)
    await mainStep($)
    expect(await stopsWith($, [], 'Shall I build it here?')).toBe(ASK_NOW)
    expect(await stopsWith($, [], 'Shall I build it here?')).toBe(undefined)
  })
}

test("ask: the dialog's words name the branch that a new one lands in: the default one from another piece's branch, none outside Git (B3.369)", async ($, on) => {
  const w = await working($, on)
  w.detect = detect({ branch: 'dforge/other', defaultBranch: 'trunk' })
  expect(await stopsWith($, [], 'Shall I build it?')).toBe(ASK_NOW.replace('feat/export-csv', 'trunk'))
  await opens($, w)
  w.answer({ answers: { x: 'Yes' } })
  await w.clock.advance(0)
  w.detect = null as any
  expect(await stopsWith($, [], 'And now?')).toBe(ASK_NOW.replace(/ When it is where.*?name that one\./, ''))
})

test('away, dialog: closed ten minutes before the cache expires, with the words the skill knows', async ($, on) => {
  const w = await working($, on)
  const call = await opens($, w)
  await passes(w, 2 * MINUTE - 1000)
  expect(call.result).toBe(undefined)
  await passes(w, 1000)
  expect(call.result).toEqual({ deny: awayWords(2, true) })
  expect(w.prompts).toEqual([])
})

test('away, dialog: answered in time its answer is the one read, the start question\'s pick too, and nothing follows', LONG, async ($, on) => {
  const w = await runSession($, on, { ttl: '1h' })
  await usesSkill($, 'dforge:planning')
  const questions = [{ question: QUESTION, header: 'Build', multiSelect: false, options: LABELS.map(label => ({ label, description: 'x' })) }]
  const call = await opens($, w, {}, questions)
  await passes(w, 2 * MINUTE - 1000)
  const result = { questions, answers: { [QUESTION]: 'Auto run' } }
  w.answer(result)
  await passes(w, 0)
  expect(call.result).toEqual({ result, context: [PICKED_AUTO] })
  await says($, w, 'busy')
  await turnEnd($, { ...TURN, answer: 'The cockpit starts it.' })
  await says($, w, 'idle')
  await passes(w, SETTLE)
  expect([w.clears, record(w).state]).toEqual([1, 'running'])
})

test('away, dialog: an answer given between the timer and the close wins', async ($, on) => {
  const w = await working($, on)
  const call = await opens($, w)
  await passes(w, MINUTE)
  // The mode is the last thing asked for before the close.
  w.onMode = () => w.answer({ answers: { x: 'Comma' } })
  await passes(w, MINUTE)
  expect(call.result).toEqual({ result: { answers: { x: 'Comma' } } })
})

test('away, dialog: stays open while an agent runs, and is closed a minute after it ended at the latest', LONG, async ($, on) => {
  const w = await working($, on)
  await spawns($, w, 'a', 'Build phase 3')
  const call = await opens($, w)
  await passes(w, 4 * MINUTE)
  expect(call.result).toBe(undefined)
  await ends($, w, 'a')
  await passes(w, MINUTE)
  expect(call.result).toEqual({ deny: awayWords(5, true) })
  expect(wakeUps(w)).toEqual([])
})

test('away, dialog: an agent that outlasts the cache leaves it open', LONG, async ($, on) => {
  const w = await working($, on)
  await spawns($, w, 'a', 'Build phase 3')
  const call = await opens($, w)
  w.expiresAt = w.clock.now() + 3 * MINUTE
  await passes(w, 4 * MINUTE)
  await ends($, w, 'a')
  await passes(w, 2 * MINUTE)
  expect(call.result).toBe(undefined)
})

for (const mode of ['default', 'acceptEdits', 'plan', 'dontAsk', undefined]) {
  test(`away: nothing in the mode ${mode}, not a dialog nor a question in chat`, LONG, async ($, on) => {
    const w = await working($, on, { mode: mode as any })
    const call = await opens($, w)
    await passes(w, 3 * MINUTE)
    expect(call.result).toBe(undefined)
    w.answer()
    await says($, w, 'idle')
    await endsWith($, 'Comma or semicolon?')
    await passes(w, 14 * MINUTE)
    expect(wakeUps(w)).toEqual([])
  })
}

test('away, dialog: the mode counts as it is when the time comes', async ($, on) => {
  const w = await working($, on, { mode: 'default' })
  const call = await opens($, w)
  await passes(w, MINUTE)
  w.mode = 'bypassPermissions'
  await passes(w, MINUTE)
  expect(call.result).toEqual({ deny: awayWords(2, true) })
})

for (const [what, given, over] of [
  ['in a conversation with no dforge skill', { skill: false }, {}],
  ['of a subagent', {}, { agentId: 'a' }],
  ['in a session that is not interactive', { isInteractive: false }, {}],
  ['with a cache of five minutes', { ttl: '5m', life: 5 }, {}],
  ['with a cache the host does not report', { ttl: null }, {}],
] as const) {
  test(`away, dialog: stays open ${what}`, LONG, async ($, on) => {
    const { skill = true, isInteractive = true, ...rest } = given as any
    const w = world(on, { ttl: '1h', life: 15, ...rest })
    setOptions(w, { openAtStart: 'never' })
    await sessionStart($, { ...START, isInteractive })
    await usesSkill($, 'dforge:planning', skill ? 'dforge' : 'other')
    const call = await opens($, w, over)
    await passes(w, 3 * MINUTE)
    expect(call.result).toBe(undefined)
  })
}

test('away, dialog: stays open once the cache has expired, as on a machine that slept', async ($, on) => {
  const w = await working($, on)
  const call = await opens($, w)
  w.expiresAt = w.clock.now() + 30_000
  await passes(w, 3 * MINUTE)
  expect(call.result).toBe(undefined)
})

test('away: nothing in an auto run of this session: its dialog is refused before it opens, and one in a turn of the owner\'s stays open', LONG, async ($, on) => {
  const w = await started($, on, { ttl: '1h' })
  await usesSkill($)
  const refused = await opens($, w)
  expect(refused.result.deny).toStartWith('dforge: this is an auto run and nobody is at the prompt')
  await endsWith($, 'It takes the comma.')
  await ownerTypes($, 'ask me')
  const call = await opens($, w)
  await passes(w, 3 * MINUTE)
  expect([call.result, record(w).state]).toEqual([undefined, 'waiting'])
})

test('away: nothing while another session runs one in the checkout; once that session is gone, the handoff', LONG, async ($, on) => {
  const w = await working($, on)
  const lives = () => setRuns(w, { '/repo': { plan: SECOND, owner: 'else', stampedAt: w.clock.now(), state: 'running', planned: 2, cap: 5, sessions: [{ id: 'else' }], phasesDone: 0, head: null, ownerFiles: [], retries: 0, nudged: false } })
  await endsWith($, 'Comma or semicolon?')
  for (let minute = 0; minute < 8; minute += 1) {
    lives()
    await passes(w, MINUTE)
  }
  expect(wakeUps(w)).toEqual([])
  await passes(w, 5 * MINUTE)
  expect(wakeUps(w).length).toBe(1)
})

test('away: one handoff until the owner answers or writes; a dialog the engine resolved is no answer', LONG, async ($, on) => {
  const w = await working($, on)
  const first = await opens($, w)
  await passes(w, 2 * MINUTE)
  expect(first.result.deny).toBe(awayWords(2, true))
  await says($, w, 'idle')
  await endsWith($, 'Handed off. Comma or semicolon?')
  await passes(w, 14 * MINUTE)
  expect(wakeUps(w)).toEqual([])

  const second = await opens($, w)
  await passes(w, 3 * MINUTE)
  expect(second.result).toBe(undefined)
  w.answer({ answers: {}, afkTimeoutMs: 60_000 })
  const third = await opens($, w)
  await passes(w, 3 * MINUTE)
  expect(third.result).toBe(undefined)
  w.answer({ answers: { x: 'Comma' } })
  const fourth = await opens($, w)
  await passes(w, 2 * MINUTE)
  expect(fourth.result).toEqual({ deny: awayWords(2, true) })
  for (const { lasts } of w.awaySets) expect(lasts).toBe('transcript')
})

test('away: no budget reminder in the turn that hands off, and the reminder in the next one', LONG, async ($, on) => {
  const w = await working($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT } })
  await opens($, w)
  await passes(w, 2 * MINUTE)
  w.tokens = 560_000
  await mainStep($)
  await turnEnd($, TURN)
  expect(w.said()).toEqual([])
  await mainStep($)
  expect(w.said()).toEqual([remind('560k', '500k', `"${CSV}"`)])
})

test('away, chat: one prompt at 50 minutes after an answer that asks, and no second', LONG, async ($, on) => {
  const w = await working($, on, { life: 60 })
  await endsWith($, 'Comma or semicolon?')
  await passes(w, 50 * MINUTE - 1000)
  expect(wakeUps(w)).toEqual([])
  await passes(w, 1000)
  expect(wakeUps(w)).toEqual([awayWords(50)])
  await endsWith($, 'Shall I go on?')
  await passes(w, 59 * MINUTE)
  expect(wakeUps(w).length).toBe(1)
  await ownerWrites($)
  await endsWith($, 'Comma or semicolon?')
  await passes(w, 50 * MINUTE)
  expect(wakeUps(w)).toEqual([awayWords(50), awayWords(50)])
})

test('away, chat: none after an answer that asks nothing, an interrupted turn, or a conversation with no dforge skill', LONG, async ($, on) => {
  const w = await closedSession($, on, { ttl: '1h', life: 15 })
  await endsWith($, 'Comma or semicolon?')
  await passes(w, 14 * MINUTE)
  await usesSkill($, 'review', 'other')
  await endsWith($, 'Comma or semicolon?')
  await passes(w, 14 * MINUTE)
  await usesSkill($)
  await endsWith($, 'Done: `a ? b : c` is fixed.')
  await passes(w, 14 * MINUTE)
  await endsWith($, 'Comma or semicolon?', [], { reason: 'aborted', isAborted: true })
  await passes(w, 14 * MINUTE)
  expect(wakeUps(w)).toEqual([])
})

test('away, chat: none once the owner wrote, and none while a draft stands in the box', LONG, async ($, on) => {
  const w = await working($, on)
  await endsWith($, 'Comma or semicolon?')
  await passes(w, 4 * MINUTE)
  await ownerWrites($, 'comma')
  await endsWith($, 'Done.')
  await passes(w, 14 * MINUTE)
  expect(wakeUps(w)).toEqual([])

  await endsWith($, 'Anything else?')
  w.draft = 'yes, the'
  await passes(w, 7 * MINUTE)
  expect(wakeUps(w)).toEqual([])
  w.draft = ''
  await passes(w, MINUTE)
  expect(wakeUps(w)).toEqual([awayWords(8)])
})

test('away, chat: what the owner typed while the turn ran answers its question once the next turn begins', LONG, async ($, on) => {
  const w = await working($, on)
  await mainStep($)
  await ownerWrites($, 'use the comma')
  await turnEnd($, { ...TURN, answer: 'Comma or semicolon?' })
  await endsWith($, 'Done, with the comma.')
  await passes(w, 14 * MINUTE)
  expect(wakeUps(w)).toEqual([])
})

test('away, chat: none in a session that is not interactive, nor after a clear', LONG, async ($, on) => {
  const w = world(on, { ttl: '1h', life: 15 })
  setOptions(w, { openAtStart: 'never' })
  await sessionStart($, { ...START, isInteractive: false })
  await usesSkill($)
  await endsWith($, 'Comma or semicolon?')
  await passes(w, 14 * MINUTE)
  await sessionStart($, START)
  await usesSkill($)
  await endsWith($, 'Comma or semicolon?')
  await passes(w, 2 * MINUTE)
  await $.session.end({ reason: 'clear', sessionId: 's1', resume: { id: 's1' } } as any)
  await passes(w, 12 * MINUTE)
  expect(wakeUps(w)).toEqual([])
})

test('away, chat: the question still stands after a resume', LONG, async ($, on) => {
  const w = await working($, on)
  await endsWith($, 'Comma or semicolon?')
  await passes(w, 2 * MINUTE)
  // The mod is loaded again: what it kept with the transcript is all it has.
  await sessionStart($, START)
  await passes(w, 3 * MINUTE)
  expect(wakeUps(w)).toEqual([awayWords(5)])
})

test('away, chat: a shell left running gets its three wake-ups first, then the question is handed off', LONG, async ($, on) => {
  const w = await working($, on)
  await endsWith($, 'Comma or semicolon?', [SERVER])
  for (let n = 1; n <= 3; n += 1) {
    await passes(w, 5 * MINUTE)
    expect(wakeUps(w).at(-1)).toBe(wakeWords(5 * n, '1 shell'))
    await endsWith($, 'It still runs.', [SERVER])
  }
  await passes(w, 5 * MINUTE)
  expect(wakeUps(w).length).toBe(4)
  expect(wakeUps(w).at(-1)).toBe(awayWords(20))
})

test('away, chat: an agent that ends after 20 minutes starts a turn, and the handoff comes 50 minutes after it', LONG, async ($, on) => {
  const w = await working($, on, { life: 60 })
  await spawns($, w, 'a', 'Build phase 3')
  await endsWith($, 'Comma or semicolon?', [{ id: 'a', type: 'subagent', status: 'running', description: 'Build phase 3' }])
  await passes(w, 20 * MINUTE)
  await ends($, w, 'a')
  await endsWith($, 'The agent is done.')
  await passes(w, 50 * MINUTE - 1000)
  expect(wakeUps(w)).toEqual([])
  await passes(w, 1000)
  expect(wakeUps(w)).toEqual([awayWords(70)])
})

test('away, chat: a prompt that does not go in is not counted', LONG, async ($, on) => {
  const w = await working($, on, { dropPrompts: true })
  await endsWith($, 'Comma or semicolon?')
  await passes(w, 5 * MINUTE)
  w.dropPrompts = false
  await endsWith($, 'A task ended.')
  await passes(w, 5 * MINUTE)
  expect(wakeUps(w)).toEqual([awayWords(10)])
})

test('away, chat: nothing after three wake-ups and the handoff, though the work still runs', LONG, async ($, on) => {
  const w = await working($, on)
  await endsWith($, 'Comma or semicolon?', [SERVER])
  for (let n = 1; n <= 4; n += 1) {
    await passes(w, 5 * MINUTE)
    await endsWith($, 'It still runs.', [SERVER])
  }
  expect(wakeUps(w).at(-1)).toBe(awayWords(20))
  await passes(w, 14 * MINUTE)
  expect(wakeUps(w).length).toBe(4)
})

test('away, chat: a wake-up that asks is a question too, and the handoff follows at the next expiry', LONG, async ($, on) => {
  const w = await working($, on)
  await endsWith($, 'The server is up.', [SERVER])
  await passes(w, 5 * MINUTE)
  expect(wakeUps(w)).toEqual([wakeWords(5, '1 shell')])
  await endsWith($, 'It has ended. Shall I start it again?')
  await passes(w, 5 * MINUTE)
  expect(wakeUps(w).slice(1)).toEqual([awayWords(5)])
})

for (const first of [true, false]) {
  test(`away, dialog: closed over a shell, three wake-ups at most come after it, with the true minutes, ${first ? 'in the first turn' : 'in a later one'}`, LONG, async ($, on) => {
    const w = await working($, on)
    if (!first) {
      await endsWith($, 'The server is up.')
      await passes(w, 3 * MINUTE)
    }
    const call = await opens($, w)
    await passes(w, 2 * MINUTE)
    expect(call.result).toEqual({ deny: awayWords(2, true) })
    await says($, w, 'idle')
    for (let n = 1; n <= 4; n += 1) {
      // The first is the request that reads the refusal and hands off, in the same turn.
      await endsWith($, n === 1 ? 'Handed off.' : 'It still runs.', [SERVER])
      await passes(w, 2 * MINUTE)
      const count = Math.min(n, 3)
      expect(wakeUps(w)).toEqual([2, 4, 6].slice(0, count).map(minutes => wakeWords(minutes, '1 shell')))
    }
  })
}

test('away, chat: a turn that fails under an open question drops nothing: the next look comes five minutes later, not before', LONG, async ($, on) => {
  const w = await working($, on, { life: 60 })
  await endsWith($, 'Comma or semicolon?')
  await passes(w, 50 * MINUTE)
  expect(wakeUps(w)).toEqual([awayWords(50)])
  // The handoff's own turn fails: it is tried again in the same window, once.
  await breaksOff($, w, 'error')
  await passes(w, 5 * MINUTE - 1000)
  expect(wakeUps(w).length).toBe(1)
  await passes(w, 1000)
  expect(wakeUps(w)).toEqual([awayWords(50), awayWords(55)])
  await breaksOff($, w, 'error')
  await passes(w, 20 * MINUTE)
  expect(wakeUps(w).length).toBe(2)
})

test('away, chat: a failed wake-up and a failed turn of a task are followed by the next step, five minutes on at the earliest', LONG, async ($, on) => {
  const w = await working($, on, { life: 60 })
  await endsWith($, 'Comma or semicolon?', [SERVER])
  await passes(w, 50 * MINUTE)
  expect(wakeUps(w)).toEqual([wakeWords(50, '1 shell')])
  await breaksOff($, w, 'error')
  await passes(w, 5 * MINUTE - 1000)
  expect(wakeUps(w).length).toBe(1)
  await passes(w, 1000)
  expect(wakeUps(w).slice(1)).toEqual([awayWords(55)])

  await ownerWrites($)
  await endsWith($, 'Comma or semicolon?')
  await passes(w, 20 * MINUTE)
  await breaksOff($, w, 'error')
  await passes(w, 30 * MINUTE - 1000)
  expect(wakeUps(w).length).toBe(2)
  await passes(w, 1000)
  expect(wakeUps(w).slice(2)).toEqual([awayWords(50)])
})

test('away, chat: after an interrupted turn nothing comes in that window; after one that renewed the cache, 50 minutes later', LONG, async ($, on) => {
  const w = await working($, on, { life: 60 })
  await endsWith($, 'Comma or semicolon?', [SERVER])
  await passes(w, 50 * MINUTE)
  expect(wakeUps(w).length).toBe(1)
  await breaksOff($, w, 'aborted')
  await passes(w, 20 * MINUTE)
  expect(wakeUps(w).length).toBe(1)

  await ownerWrites($)
  await endsWith($, 'Comma or semicolon?')
  await passes(w, 30 * MINUTE)
  await breaksOff($, w, 'aborted', true)
  await passes(w, 50 * MINUTE - 1000)
  expect(wakeUps(w).length).toBe(1)
  await passes(w, 1000)
  expect(wakeUps(w).slice(1)).toEqual([awayWords(80)])
})

test('away, dialog: a handoff whose turn failed is tried again, as a question open since the dialog was', LONG, async ($, on) => {
  const w = await working($, on)
  const call = await opens($, w)
  await passes(w, 2 * MINUTE)
  expect(call.result).toEqual({ deny: awayWords(2, true) })
  await says($, w, 'idle')
  await turnEnd($, { ...TURN, answer: '', reason: 'error' })
  await passes(w, 5 * MINUTE - 1000)
  expect(wakeUps(w)).toEqual([])
  await passes(w, 1000)
  expect(wakeUps(w)).toEqual([awayWords(7)])
  for (const { lasts } of w.awaySets) expect(lasts).toBe('transcript')
})

test('away: a handoff that the model refuses is not asked for again', LONG, async ($, on) => {
  const w = await working($, on)
  await endsWith($, 'Comma or semicolon?')
  await passes(w, 5 * MINUTE)
  await endsWith($, '', [], { reason: 'refusal' })
  await passes(w, 14 * MINUTE)
  expect(wakeUps(w)).toEqual([awayWords(5)])
})

test('wake-up: again after the owner answered a dialog, though three were spent', LONG, async ($, on) => {
  const w = await working($, on)
  for (let n = 1; n <= 3; n += 1) {
    await endsWith($, 'It still runs.', [SERVER])
    await passes(w, 5 * MINUTE)
  }
  expect(wakeUps(w).length).toBe(3)
  await opens($, w)
  w.answer({ answers: { x: 'Comma' } })
  await passes(w, 0)
  await says($, w, 'idle')
  await endsWith($, 'With the comma, then.', [SERVER])
  await passes(w, 5 * MINUTE)
  expect(wakeUps(w).length).toBe(4)
})

test('foreground: a call of the main agent that asks for more than 2 minutes goes out with 2', async ($, on) => {
  const w = await closedSession($, on, { shellAnswer: DONE, mode: 'default' })
  await shell($)
  await shell($, { tool: 'PowerShell', timeout: 120_001 })
  expect(w.ran).toEqual([{ tool: 'Bash', timeout: 120_000 }, { tool: 'PowerShell', timeout: 120_000 }])
})

test('foreground: a short call, one in the background and a subagent\'s are left as they are', async ($, on) => {
  const w = await closedSession($, on, { shellAnswer: DONE, mode: 'bypassPermissions' })
  await shell($, { timeout: 60_000 })
  await shell($, { timeout: 120_000 })
  await shell($, { timeout: undefined })
  await shell($, { run_in_background: true })
  await shell($, { agentId: 'a' })
  expect(w.ran.map(one => one.timeout)).toEqual([60_000, 120_000, undefined, 600_000, 600_000])
})

test('foreground: left alone in a session that is not interactive', async ($, on) => {
  const w = world(on, { shellAnswer: DONE, mode: 'default' })
  await sessionStart($, { ...START, isInteractive: false })
  await shell($)
  expect(w.ran.map(one => one.timeout)).toEqual([600_000])
})

test('foreground: left alone where background tasks are disabled, since the host would kill it', async ($, on) => {
  const w = await closedSession($, on, { shellAnswer: DONE, mode: 'default', env: { HOME, CLAUDE_CONFIG_DIR: '', CLAUDE_CODE_DISABLE_BACKGROUND_TASKS: '1' } })
  await shell($)
  expect(w.ran.map(one => one.timeout)).toEqual([600_000])
})

test('foreground: after a cut call that was killed the next one is left alone; after one that failed by itself it is not', async ($, on) => {
  const w = await closedSession($, on, { shellAnswer: DONE, mode: 'default' })
  w.shellAnswer = { isError: true, result: 'Error: Exit code 1\nTests failed', text: 'Exit code 1\nTests failed' }
  await shell($)
  w.shellAnswer = { isError: true, result: 'Error: Exit code 143\nCommand timed out after 2m 0s', text: 'Exit code 143\nCommand timed out after 2m 0s' }
  await shell($)
  await shell($)
  expect(w.ran.map(one => one.timeout)).toEqual([120_000, 120_000, 600_000])
})

for (const mode of ['auto', 'plan']) {
  test(`foreground: in ${mode} mode, where a changed call would be refused, the model is told to send it again`, async ($, on) => {
    const w = await closedSession($, on, { shellAnswer: DONE, mode })
    expect((await shell($)).deny).toBe(HELD)
    expect(w.ran).toEqual([])
    await shell($, { timeout: 120_000 })
    await shell($, { agentId: 'a' })
    expect(w.ran.map(one => one.timeout)).toEqual([120_000, 600_000])
  })
}

test('next row: waits for a hand-off and the work', async ($, on) => {
  const w = await handsOff($, on)
  // A turn that names the note and leaves a shell running: no row until the shell's end is heard.
  await writesNote($, w)
  await $.classic.Stop({ stop_hook_active: false, background_tasks: [SERVER] } as any)
  await turnSays($, `Handed off: ${NOTE}.`)
  await w.clock.advance(5000)
  expect(w.said()).toEqual([])
  await taskEnds($, 'b1')
  await w.clock.advance(1000)
  expect((w.rows() as any[]).map(row => [row.message.type, row.message.name, row.message.data])).toEqual([['system', 'dforge.next', undefined]])
  // Once: the turn its end starts shows it no more.
  await mainStep($)
  await turnSays($, 'The CI run is green.')
  expect(w.said()).toEqual([ROW])
  // Left running and ended by a turn of its own: the row comes at that turn's end.
  await ownerTypes($)
  await w.clock.advance(MINUTE)
  await mainStep($)
  await writesNote($, w)
  await $.classic.Stop({ stop_hook_active: false, background_tasks: [SERVER] } as any)
  await turnSays($, `Handed off: ${NOTE}.`)
  expect(w.said()).toEqual([ROW])
  await mainStep($)
  await $.classic.Stop({ stop_hook_active: false, background_tasks: [] } as any)
  await turnSays($, 'The CI run is green.')
  expect(w.said()).toEqual([ROW, ROW])
  // A note written and not named hands nothing off, and an answer after it brings no row.
  await ownerTypes($)
  await w.clock.advance(MINUTE)
  await mainStep($)
  await writesNote($, w)
  await turnSays($, 'Phase 2 is committed and the note is written.')
  await mainStep($)
  await turnSays($, 'The CI run is green.')
  expect(w.said()).toEqual([ROW, ROW])
})

test('watch: a comment watch holds no next step of a run, and a CI monitor still does', async ($, on) => {
  const w = await started($, on)
  await turnWith($, w, [CI], READY)
  expect(w.clears).toBe(1)
  await mainStep($)
  builds(w)
  await turnWith($, w, [WATCH], READY)
  expect([w.clears, prompts(w).at(-1)]).toEqual([2, NEXT_PROMPT])
})

test('watch: it is no wait in the pane, and the handoff row shows beside it; a CI monitor is, and holds the row back', async ($, on) => {
  const w = await handsOff($, on)
  const pane = await paneOf($)
  await answered($, '')
  await writesNote($, w)
  await $.classic.Stop({ stop_hook_active: false, background_tasks: [CI, WATCH] } as any)
  await turnSays($, `Handed off: ${NOTE}.`)
  await w.clock.advance(1000)
  expect([await shellText(pane), w.said()]).toEqual([['● the CI run 0s', '1 monitor', '👀 comments on an artifact · only watching'], []])
  await mainStep($)
  await $.classic.Stop({ stop_hook_active: false, background_tasks: [WATCH] } as any)
  await turnSays($, 'The CI run is green.')
  await w.clock.advance(1000)
  expect([await shellText(pane), w.said()]).toEqual([['👀 comments on an artifact'], [ROW]])
})

test('/dforge:cockpit run asks in the pane before it starts, and Cancel starts nothing', async ($, on) => {
  const w = await runSession($, on)
  let pane = await asked($, w)
  await pane.press({ key: 'run-cancel' })
  expect(await pane.find({ key: 'run-start' })).toBe(undefined)
  expect(w.clears).toBe(0)
  await pane.unmount()
  pane = await asked($, w)
  await pane.press({ key: 'run-start' })
  await w.clock.advance(SETTLE)
  expect([w.clears, prompts(w), record(w).state]).toEqual([1, [FIRST_PROMPT], 'running'])
  expect(await answered($, 'run')).toBe('Auto run not started: The auto run is on: session 1 of 3. Let it end, or stop it with /dforge:cockpit stop.')
})

test('/dforge:cockpit run starts a half-built plan from its note', async ($, on) => {
  const w = await runSession($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT } })
  const pane = await asked($, w)
  await pane.press({ key: 'run-start' })
  await w.clock.advance(SETTLE)
  expect([prompts(w), record(w).planned, record(w).phasesDone]).toEqual([[NEXT_PROMPT], 2, 2])
})

test('/dforge:cockpit run says why it cannot, and plan mode shows no Start', async ($, on) => {
  const w = await runSession($, on, { files: {} })
  expect(await answered($, 'run')).toBe('No open plan in docs/dforge. Say what you want to build.')
  w.files[`/repo/${D1}`] = { text: UNMARKED, mtimeMs: NOW }
  w.dirs.add(`/repo/${FOLDER}`)
  w.mode = 'plan'
  const pane = await asked($, w)
  expect(await pane.find({ key: 'run-start' })).toBe(undefined)
  expect((await itemRowsOf(pane, 'run-row-')).map(row => row.map(one => (Array.isArray(one) ? one[0] : `[${one.button}]`)).join(''))).toContain('× Plan mode cannot build. Change it with shift+tab, then')
  w.files[`/repo/${REPORT}`] = { text: REPORT_TEXT, mtimeMs: NOW }
  expect(await answered($, 'run')).toBe(`Auto run not started: It has a report: asks 5 and 6 are not done: see the report. Say: Continue ${D1}.`)
  await sessionStart($, { ...START, surface: 'desktop' })
  expect(await answered($, 'run')).toBe('Auto run not started: Only in the terminal. Open this project there.')
  expect(await answered($, 'stop')).toBe('No auto run and no landing is on here. There is nothing to stop.')
  expect(await answered($, 'nonsense')).toBe('Usage: /dforge:cockpit [full | settings | run [<plan>] | stop | resume | handoff | budget <tokens> | deferred]')
})

/** What a part's cell says behind its name: none of the three places that tell what waits has room for it. */
const LONG_CELL = "all assets in one list, with the mockup's cards, tabs by kind, search, filters that show how many each leaves, order; the quick look with the figure and the facts from the model files; save, and hide with Undo; reached from the start page"

test('run: a part of a design is not started before those it depends on have their reports, by the command and by the dialog (C3.78)', async ($, on) => {
  const LIST = `${WORK}/2026-12-01-0900-remote/design.md`
  const [FIRST, TREE] = [`${WORK}/2026-12-01-0901-kernels`, '.claude/worktrees/2026-12-01-0901-kernels']
  const PARTS = `# Remote\n\n**Status:** partly planned — 2 of 2 parts\n\n## Asked\n\n1. a\n\n## Roadmap\n\n| Part | Asks | Areas it changes | Depends on | Folder |\n|---|---|---|---|---|\n| 1 Kernels: ${LONG_CELL} | 1 | a | - | \`${FIRST}\` |\n| 2 Terminal | 1 | b | 1 | \`${WORK}/${PIECE}\` |\n`
  const part = (text: string) => STUDIO(text).replace('**Approved:**', `**Design:** ${LIST} · part 2 of 2\n**Approved:**`)
  const first = (lines = '') => OTHER('Kernels').replace('**Approved:** 2026-12-01', `**Approved:** 2026-12-01${lines}`)
  const w = await runSession($, on, { files: { [PIECE_PLAN]: part(UNMARKED), [LIST]: PARTS, [`${FIRST}/plan.md`]: first(`\n**Branch:** dforge/2026-12-01-0901-kernels\n**Worktree:** ${TREE}`) } })
  const WAITS = 'Part "1 Kernels" has no report yet, and this one depends on it.'
  expect(await answered($, `run ${PIECE_PLAN}`)).toContain(WAITS)
  const sent = await sends($, w, [buildAsked(PIECE_PLAN)], 'This session')
  expect([sent.deny, shownOf(w).labels]).toEqual([undefined, [['This session', 'New session']]])
  expect(shownOf(w, 'This session').says).toContain(`No Auto run: ${WAITS}`)
  expect([w.clears, prompts(w)]).toEqual([0, []])
  await turn($, w, 'Asked again.')
  // Its report lies in the worktree that the main checkout's copy names.
  put(w, `${TREE}/${FIRST}/verify.md`, REPORT_TEXT)
  await runsBy($, w, PIECE_PLAN)
  await w.clock.advance(SETTLE)
  expect([w.logs, record(w)?.plan]).toEqual([[], PIECE_PLAN])
})

test("run: a part whose parent has landed in another branch than its own waits, by that branch's name, until its own has the commit; the design is read where the part stands (C3.467)", async ($, on) => {
  const LIST = `${WORK}/2026-12-01-0900-remote/design.md`
  const FIRST = `${WORK}/2026-12-01-0901-kernels`
  const PARTS = (folder: string) => `# Remote\n\n**Status:** partly planned — 2 of 2 parts\n\n## Asked\n\n1. a\n\n## Roadmap\n\n| Part | Asks | Areas it changes | Depends on | Folder |\n|---|---|---|---|---|\n| 1 Kernels | 1 | a | - | ${folder} |\n| 2 Terminal | 1 | b | 1 | \`${WORK}/${PIECE}\` |\n`
  const part = STUDIO(UNMARKED).replace('**Approved:**', `**Design:** ${LIST} · part 2 of 2\n**Approved:**`)
  const first = OTHER('Kernels').replace('**Approved:** 2026-12-01', '**Approved:** 2026-12-01\n**From:** feat/x at abc1234\n**Landed:** 2026-12-02 def5678, from aaa1111')
  const w = await runSession($, on, {
    detect: (path: string) => detect(norm(path).startsWith('/main') ? { root: '/main', mainRoot: '/main', branch: 'main' } : { mainRoot: '/main', branch: 'feat/y' }),
    files: { [PIECE_PLAN]: part, [LIST]: PARTS(`\`${FIRST}\``), [`/main/${LIST}`]: PARTS(''), [`${FIRST}/plan.md`]: first, [`${FIRST}/verify.md`]: REPORT_TEXT },
  })
  let exitCode = 1
  const asked: string[] = []
  w.onProc = argv => (argv.includes('--is-ancestor') ? (asked.push(argv.slice(-2).join(' ')), { exitCode, stdout: '', stderr: '' }) : undefined)
  expect(await answered($, `run ${PIECE_PLAN}`)).toContain('Part "1 Kernels" has landed in feat/x, which this one is not built on, and this one depends on it.')
  expect(asked[0]).toBe('def5678 refs/heads/feat/y')
  exitCode = 0
  await runsBy($, w, PIECE_PLAN)
  await w.clock.advance(SETTLE)
  expect(record(w)?.plan).toBe(PIECE_PLAN)
})

test("run: a part whose own branch has the commit of its parent, which its base lacks, does not wait (C3.467)", async ($, on) => {
  const LIST = `${WORK}/2026-12-01-0900-remote/design.md`
  const FIRST = `${WORK}/2026-12-01-0901-kernels`
  const roadmap = `# Remote\n\n**Status:** partly planned — 2 of 2 parts\n\n## Asked\n\n1. a\n\n## Roadmap\n\n| Part | Asks | Areas it changes | Depends on | Folder |\n|---|---|---|---|---|\n| 1 Kernels | 1 | a | - | \`${FIRST}\` |\n| 2 Terminal | 1 | b | 1 | \`${WORK}/${PIECE}\` |\n`
  const part = STUDIO(UNMARKED).replace('**Approved:**', `**Design:** ${LIST} · part 2 of 2\n**Branch:** dforge/terminal\n**From:** feat/y at abc1234\n**Approved:**`)
  const first = OTHER('Kernels').replace('**Approved:** 2026-12-01', '**Approved:** 2026-12-01\n**From:** feat/x at abc1234\n**Landed:** 2026-12-02 def5678, from aaa1111')
  const w = await runSession($, on, { detect: detect({ branch: 'dforge/terminal' }), files: { [PIECE_PLAN]: part, [LIST]: roadmap, [`${FIRST}/plan.md`]: first, [`${FIRST}/verify.md`]: REPORT_TEXT } })
  const holds = new Set<string>()
  w.onProc = argv => (argv.includes('--is-ancestor') ? { exitCode: holds.has(argv.at(-1)!) ? 0 : 1, stdout: '', stderr: '' } : undefined)
  expect(await answered($, `run ${PIECE_PLAN}`)).toContain('Part "1 Kernels" has landed in feat/x, which this one is not built on')
  holds.add('refs/heads/dforge/terminal')
  await runsBy($, w, PIECE_PLAN)
  await w.clock.advance(SETTLE)
  expect(record(w)?.plan).toBe(PIECE_PLAN)
})

test("run: a part does not start behind one whose request went to another branch than its base, but does behind one that it is stacked on (C3.467, E3.468)", async ($, on) => {
  const LIST = `${WORK}/2026-12-01-0900-remote/design.md`
  const FIRST = `${WORK}/2026-12-01-0901-kernels`
  const roadmap = `# Remote\n\n**Status:** partly planned — 2 of 2 parts\n\n## Asked\n\n1. a\n\n## Roadmap\n\n| Part | Asks | Areas it changes | Depends on | Folder |\n|---|---|---|---|---|\n| 1 Kernels | 1 | a | - | \`${FIRST}\` |\n| 2 Terminal | 1 | b | 1 | \`${WORK}/${PIECE}\` |\n`
  const part = STUDIO(UNMARKED).replace('**Approved:**', `**Design:** ${LIST} · part 2 of 2\n**Approved:**`)
  const first = OTHER('Kernels').replace('**Approved:** 2026-12-01', '**Approved:** 2026-12-01\n**From:** feat/y at abc1234\n**Pull request:** https://github.com/acme/orders/pull/7 into main\n**Landed:** 2026-12-02 def5678, from aaa1111')
  const w = await runSession($, on, { detect: detect({ branch: 'feat/y' }), files: { [PIECE_PLAN]: part, [LIST]: roadmap, [`${FIRST}/plan.md`]: first, [`${FIRST}/verify.md`]: REPORT_TEXT } })
  w.onProc = argv => (argv.includes('--is-ancestor') ? { exitCode: 1, stdout: '', stderr: '' } : undefined)
  expect(await answered($, `run ${PIECE_PLAN}`)).toContain('Part "1 Kernels" has landed in main, which this one is not built on')
  // This one's branch was made from its parent's, and so has the code wherever that landed.
  const piece = FIRST.slice(WORK.length + 1)
  put(w, PIECE_PLAN, part.replace('**Approved:**', `**From:** dforge/${piece} at abc1234\n**Approved:**`), NOW + 9000)
  await runsBy($, w, PIECE_PLAN)
  await w.clock.advance(SETTLE)
  expect(record(w)?.plan).toBe(PIECE_PLAN)
})

test('run: a part that waits for another says so under its Auto run before anybody presses, and no longer once the report is there (C3.455)', async ($, on) => {
  const LIST = `${WORK}/2026-12-01-0900-remote/design.md`
  const FIRST = `${WORK}/2026-12-01-0901-kernels`
  const PARTS = `# Remote\n\n**Status:** partly planned — 2 of 2 parts\n\n## Asked\n\n1. a\n\n## Roadmap\n\n| Part | Asks | Areas it changes | Depends on | Folder |\n|---|---|---|---|---|\n| 1 Kernels: ${LONG_CELL} | 1 | a | - | \`${FIRST}\` |\n| 2 Terminal | 1 | b | 1 | \`${WORK}/${PIECE}\` |\n`
  const part = STUDIO(UNMARKED).replace('**Approved:**', `**Design:** ${LIST} · part 2 of 2\n**Approved:**`)
  const w = await runSession($, on, { files: { [PIECE_PLAN]: part, [LIST]: PARTS, [`${FIRST}/plan.md`]: OTHER('Kernels') } })
  setPicked(w, { '/repo': PIECE_PLAN })
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(3000)
  const seen = async () => [(await rowText(pane, 'plans')).join(' ').replace(/\s+/g, ' ').includes('Part "1 Kernels" has no report yet, and this one depends on it.'), (await pane.find({ key: 'run-ask' })) !== undefined]
  expect(await seen()).toEqual([true, true])
  put(w, `${FIRST}/verify.md`, REPORT_TEXT)
  await w.clock.advance(6000)
  expect([await seen(), w.clears, prompts(w)]).toEqual([[false, true], 0, []])
})

test("run: the question counts the steps that the plan's Approvals allow, and no line without the owner's word", async ($, on) => {
  const text = UNMARKED.replace('## Phases', '## Approvals\n\n1. `git push -u origin feat/export-csv`, 5 times: publishes the branch — approved\n2. `gh release create v2`: publishes it — rejected\n3. `gh workflow run ci.yml`: one run — approved\n4. `npm publish`: publishes it\n\n## Phases')
  const w = await runSession($, on, { files: { [D1]: text } })
  const pane = await asked($, w)
  const said = (await itemRowsOf(pane, 'run-row-')).map(row => row.map(one => (Array.isArray(one) ? one[0] : '')).join('')).join(' ')
  expect(said).toContain('but for the 2 steps approved in the plan')
})

test('run: parts built one after another in one worktree find the reports beside them, though the main checkout knows none of their plans (C3.78)', async ($, on) => {
  const LIST = `${WORK}/2026-12-01-0900-remote/design.md`
  const [FIRST, SECOND_PART] = [`${WORK}/2026-12-01-0901-kernels`, `${WORK}/2026-12-01-0902-ssh`]
  const PARTS = `# Remote\n\n**Status:** planned\n\n## Asked\n\n1. a\n\n## Roadmap\n\n| Part | Asks | Areas it changes | Depends on | Folder |\n|---|---|---|---|---|\n| 1 Kernels | 1 | a | - | \`${FIRST}\` |\n| 2 jump hosts and ssh_config | 1 | b | 1 | \`${SECOND_PART}\` |\n| 3 Terminal | 1 | c | 1, 2 | \`${WORK}/${PIECE}\` |\n`
  const part = STUDIO(UNMARKED).replace('**Approved:**', `**Design:** ${LIST} · part 3 of 3\n**Approved:**`)
  const w = await runSession($, on, { detect: (path: string) => detect(norm(path).startsWith('/main') ? { root: '/main', mainRoot: '/main', branch: 'main' } : { mainRoot: '/main' }), files: { [PIECE_PLAN]: part, [LIST]: PARTS, [`${FIRST}/plan.md`]: OTHER('Kernels'), [`${FIRST}/verify.md`]: REPORT_TEXT, [`${SECOND_PART}/plan.md`]: OTHER('Hosts') } })
  expect(await answered($, `run ${PIECE_PLAN}`)).toContain('Part "2 jump hosts and ssh_config" has no report yet, and this one depends on it.')
  put(w, `${SECOND_PART}/verify.md`, REPORT_TEXT)
  await runsBy($, w, PIECE_PLAN)
  await w.clock.advance(SETTLE)
  expect([w.logs, record(w)?.plan]).toEqual([[], PIECE_PLAN])
})

test('the time to a limit\'s reset is drawn again each minute in the row', async ($, on) => {
  const w = await withRun($, on, { state: 'stopped', kind: 'limit', limit: 'five_hour', resetsAt: NOW + 7_800_000 })
  const pane = await paneOf($)
  expect(await rowText(pane, 'plans')).toContain('   5-hour limit reached, resets in 2h10m')
  await w.clock.advance(60_000)
  expect(await rowText(pane, 'plans')).toContain('   5-hour limit reached, resets in 2h9m')
})

test('work: the Plans card reads a plan from its own folder, with its note and its report', async ($, on) => {
  const w = world(on, { files: { [PIECE_PLAN]: STUDIO(PLAN_TEXT), [PIECE_NOTE]: NOTE_TEXT, [`${WORK}/${PIECE}/design.md`]: OTHER('A design is no plan'), [`${WORK}/2026-12-16-0900-idea/design.md`]: OTHER('Nor here') } })
  const pane = await opened($)
  expect((await rowText(pane, 'plans'))[0]).toBe('Search roadmap')
  expect([await place(pane), await headline(pane, 'plans')]).toEqual(['', '2 of 4'])
  expect((await rowText(pane, 'plans')).join('\n')).toContain('write the streaming writer test')
  put(w, PIECE_PLAN, STUDIO(BUILT(PLAN_TEXT)), NOW + 1)
  put(w, PIECE_REPORT, REPORT_TEXT, NOW + 1)
  await w.clock.advance(1000)
  expect(await headline(pane, 'plans')).toBe('4 of 6 asks')
  put(w, PIECE_REPORT, FINISHED_REPORT, NOW + 2)
  await w.clock.advance(1000)
  expect(await rowText(pane, 'plans')).toEqual(['Say what you want to build.'])
})

test('work: a plan of the older layout and one in a folder of its own stand side by side', async ($, on) => {
  const w = world(on, { files: { [D1]: { text: PLAN_TEXT, mtimeMs: NOW - 2000 }, [PIECE_PLAN]: { text: STUDIO(PLAN_TEXT), mtimeMs: NOW - 1000 } } })
  const pane = await opened($)
  expect([await place(pane), (await rowText(pane, 'plans'))[0]]).toEqual(['1 of 2', 'Search roadmap'])
  await pane.press({ key: 'plan-next' })
  expect((await rowText(pane, 'plans'))[0]).toBe('Export orders to CSV')
  await pane.press({ key: 'plan-next' })
  expect(pickedOf(w)).toEqual({ '/repo': PIECE_PLAN })
  // The folder of the older layout may go: the other one is read on.
  delete w.files[`/repo/${D1}`]
  w.dirs.delete(`/repo/${FOLDER}`)
  await w.clock.advance(1000)
  expect([await place(pane), (await rowText(pane, 'plans'))[0]]).toEqual(['', 'Search roadmap'])
})

test('work: a folder that can no longer be read keeps its plan, stale, and is tried again', async ($, on) => {
  const w = world(on, { files: { [PIECE_PLAN]: STUDIO(PLAN_TEXT) } })
  const pane = await opened($)
  for (const folder of [`/repo/${WORK}/${PIECE}`, `/repo/${WORK}`]) {
    w.failList.add(folder)
    await w.clock.advance(1000)
    expect([await headline(pane, 'plans'), (await rowText(pane, 'plans'))[0]]).toEqual(['stale', 'Search roadmap'])
    w.failList.clear()
    await w.clock.advance(1000)
    expect(await headline(pane, 'plans')).toBe('2 of 4')
  }
})

test('work: a branch that is slow to read holds the card no longer than the folder, and is asked less often', async ($, on) => {
  const w = world(on, { files: { [PIECE_PLAN]: STUDIO(ON(HERE, PLAN_TEXT)) }, status: CLEAN })
  const pane = await opened($)
  let release = () => {}
  w.hold = new Promise(resolve => (release = resolve))
  await w.clock.advance(1000)
  put(w, PIECE_PLAN, STUDIO(ON(HERE, PLAN_TEXT)).replace('# Search roadmap', '# A new title'))
  await w.clock.advance(2000)
  expect((await rowText(pane, 'plans'))[0]).toBe('A new title')
  w.hold = null
  release()
  await w.clock.advance(0)
  // Three seconds it took: nobody asks for the branch alone for a minute.
  const before = w.calls.length
  await w.clock.advance(20_000)
  const calls = w.calls.slice(before)
  expect(calls.filter(call => call === 'vcs.detect').length - calls.filter(call => call === 'vcs.status').length).toBe(0)
})

test('work: an auto run goes over three sessions to its report, its own files never the owner\'s', async ($, on) => {
  const w = await runSession($, on, { files: { [PIECE_PLAN]: STUDIO(UNMARKED) }, status: { changes: [{ path: `${WORK}/${PIECE}/`, state: 'untracked' }, { path: 'src/a.ts', state: 'modified' }], unpublished: 0 } })
  await picks($, w, 'Auto run', {}, 'Build', `How should ${PIECE_PLAN} be built?`)
  await turn($, w, 'The cockpit starts it.')
  expect(record(w)).toMatchObject({ plan: PIECE_PLAN, owner: 'n1', state: 'running', planned: 3, ownerFiles: ['src/a.ts'] })
  expect(prompts(w).at(-1)).toContain(`Build ${PIECE_PLAN} as an auto run`)
  const built = [STUDIO(ON(HERE, PLAN_TEXT)), STUDIO(ON(HERE, BUILT(PLAN_TEXT)))]
  for (const [n, text] of built.entries()) {
    await turn($, w, `Built.\n\n\`Continue from /repo/${PIECE_NOTE}: go on.\``, 'answer', () => {
      put(w, PIECE_PLAN, text, NOW + n + 1)
      commits(w)
      put(w, PIECE_NOTE, wholeNote(w, PIECE_PLAN), NOW + 30 * DAY + n)
    })
    expect([record(w).owner, record(w).state]).toEqual([`n${n + 2}`, 'running'])
    expect(prompts(w).at(-1)).toContain(`Continue from ${PIECE_NOTE} as an auto run`)
  }
  await turn($, w, 'Verified.', 'answer', () => {
    delete w.files[`/repo/${PIECE_NOTE}`]
    put(w, PIECE_REPORT, REPORT_TEXT, NOW + 9)
  })
  expect([record(w).state, w.clears]).toEqual(['finished', 3])
  expect(doneIn(w)).toEqual(['process claude agents --json'])
})

test('notes: those of open plans, of questions, of folders with no plan and in folders of plans/, the newest first; none of a plan that is closed, has a clean report, or has one that was written since', async ($, on) => {
  const QUESTIONS = PIECE_NOTE.replace('handoff.md', 'questions.handoff.md')
  const IDEA = `${WORK}/2026-12-13-0800-gallery-characters/handoff.md`
  const SUB = `${FOLDER}/2026-12-10-photo-sorting`
  const MENDED = `${WORK}/2026-12-01-0902-mended`
  const at = (text: string, i: number): File => ({ text, mtimeMs: NOW - 60_000 * i })
  const w = world(on, {
    files: {
      [D1]: PLAN_TEXT, [NOTE]: at(NOTE_TEXT, 1),
      [PIECE_PLAN]: STUDIO(PLAN_TEXT), [PIECE_NOTE]: at(NOTE_TEXT.replace('handoff 2', 'handoff 5'), 2), [QUESTIONS]: at(NOTE_TEXT, 3),
      [IDEA]: at(NOTE_TEXT, 4),
      [`${SUB}/plan.md`]: OTHER('Plant physics'), [`${SUB}/handoff.md`]: at('No heading here.\n', 5), [`${SUB}/2026-12-11-notes.md`]: 'x',
      [SECOND]: CLOSED(OTHER('Closed one').replace('2026-12-01', '2026-12-10'), '2026-12-11 — done'), [OTHER_NOTE]: at(NOTE_TEXT, 6),
      [`${WORK}/2026-12-01-0900-verified/plan.md`]: OTHER('Verified'), [`${WORK}/2026-12-01-0900-verified/verify.md`]: REPORT_TEXT, [`${WORK}/2026-12-01-0900-verified/handoff.md`]: at(NOTE_TEXT, 7),
      [`${WORK}/2026-12-01-0901-clean/plan.md`]: `# Clean\n\n## Asked\n\n${[1, 2, 3, 4, 5, 6].map(n => `${n}. Thing`).join('\n')}\n`, [`${WORK}/2026-12-01-0901-clean/verify.md`]: at(FINISHED_REPORT, 9), [`${WORK}/2026-12-01-0901-clean/handoff.md`]: at(NOTE_TEXT, 8),
      [`${MENDED}/plan.md`]: OTHER('Mended'), [`${MENDED}/verify.md`]: at(REPORT_TEXT, 9), [`${MENDED}/handoff.md`]: at(NOTE_TEXT, 8),
      // Nobody here wrote it.
      [ROOT_NOTE]: at(NOTE_TEXT, 0),
    },
  })
  await opened($)
  const SUB_ROW = [`${SUB}/handoff.md`, 'Plant physics', null, `${SUB}/plan.md`, false]
  const rows = [[NOTE, CSV, 2, D1, false], [PIECE_NOTE, 'Search roadmap', 5, PIECE_PLAN, false], [QUESTIONS, 'Search roadmap', 2, PIECE_PLAN, true], [IDEA, 'gallery-characters', 2, null, false], SUB_ROW, [`${MENDED}/handoff.md`, 'Mended', 2, `${MENDED}/plan.md`, false]]
  expect(listedNotes(w)).toEqual(rows)
  expect(w.snapshot.notes[0]).toEqual({ path: NOTE, mtimeMs: NOW - 60_000, name: CSV, n: 2, date: '2026-12-12', step: 'Phase 3: write the streaming writer test', plan: D1, isQuestions: false })
  // The plan beside it is one of the cockpit's too, and nothing else of its folder is read.
  expect([w.snapshot.plans.includes(`${SUB}/plan.md`), w.calls.some(call => call.endsWith('2026-12-11-notes.md'))]).toEqual([true, false])
  put(w, `${SUB}/plan.md`, OTHER('Plant physics').replace('**Approved:** 2026-12-01', '**Approved:** 2026-12-01\n**Closed:** 2026-12-14 — done'), NOW + 1)
  await w.clock.advance(1000)
  expect(listedNotes(w)).toEqual(rows.filter(row => row !== SUB_ROW))
})

test('notes: a folder with a note is listed at every look; one that goes leaves, and with no open plan they are still there', async ($, on) => {
  const IDEA = `${WORK}/2026-12-13-0800-gallery-characters/handoff.md`
  const w = world(on, { files: { [IDEA]: NOTE_TEXT, [`${WORK}/2026-12-13-0900-other/design.md`]: '# An idea\n' } })
  await opened($)
  expect([w.snapshot.shown, listedNotes(w).length]).toEqual([null, 1])
  put(w, IDEA, NOTE_TEXT.replace('handoff 2', 'handoff 3'))
  await w.clock.advance(1000)
  expect(listedNotes(w)[0][2]).toBe(3)
  const from = w.calls.length
  await w.clock.advance(1000)
  expect(listsOf(w, from).filter(one => one.startsWith(`${WORK}/`))).toEqual([`${WORK}/2026-12-13-0800-gallery-characters`])
  delete w.files[`/repo/${IDEA}`]
  await w.clock.advance(1000)
  expect(listedNotes(w)).toEqual([])
})

test('notes: one that cannot be read is read again the next second, its time unchanged', async ($, on) => {
  const w = world(on, { files: { [D1]: PLAN_TEXT, [PIECE_NOTE]: NOTE_TEXT }, failRead: new Set([`/repo/${PIECE_NOTE}`]) })
  await opened($)
  expect(listedNotes(w)).toEqual([[PIECE_NOTE, 'search-roadmap', null, null, false]])
  w.failRead.clear()
  await w.clock.advance(1000)
  expect(listedNotes(w)).toEqual([[PIECE_NOTE, 'search-roadmap', 2, null, false]])
})

test("notes: HANDOFF.md at the root when this conversation wrote it, after the owner's next prompt too, until another session writes it", async ($, on) => {
  const w = await handsOff($, on, { files: { [ROOT_NOTE]: NOTE_TEXT } })
  await answered($, '')
  await w.clock.advance(1000)
  expect(listedNotes(w)).toEqual([])
  await writesNote($, w, ROOT_NOTE)
  await ownerTypes($)
  await w.clock.advance(1000)
  expect(listedNotes(w)).toEqual([[ROOT_NOTE, ROOT_NOTE, 2, null, false]])
  put(w, ROOT_NOTE, NOTE_TEXT, writtenAt + 1)
  await w.clock.advance(1000)
  expect(listedNotes(w)).toEqual([])
})

// What the owner must read stays in the conversation.
test('lines: a refused press shows in the question until the next press, and in the transcript', async ($, on) => {
  const w = await runSession($, on)
  w.failClears = 2
  const pane = await asked($, w)
  await pane.press({ key: 'run-start' })
  await w.clock.advance(SETTLE + 2000)
  expect((await askText(pane)).join(' ').replace(/ +/g, ' ')).toContain('Not started: the conversation could not be cleared. Type /clear, then press again.')
  expect(w.logs.at(-1)).toBe('Auto run not started: the conversation could not be cleared. Type /clear, then press again.')
  await pane.press({ key: 'run-start' })
  expect((await askText(pane)).some(row => row.startsWith('Not started:'))).toBe(false)
  await w.clock.advance(SETTLE)
  expect([w.clears, record(w)?.state, w.toasts]).toEqual([1, 'running', []])
})

test('lines: a Stop, a Go on and a Dismiss pressed in the pane each write a line', async ($, on) => {
  const w = await started($, on)
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(1000)
  await pane.press({ key: 'run-stop' })
  await w.clock.advance(SETTLE)
  expect(w.logs.at(-1)).toBe('Auto run stopped.')
  await pane.press({ key: 'run-ask' })
  await w.clock.advance(0)
  await pane.press({ key: 'run-here' })
  await w.clock.advance(SETTLE)
  expect([record(w).state, w.logs.at(-1)]).toEqual(['running', 'the auto run goes on here.'])
  await pane.press({ key: 'run-stop' })
  await w.clock.advance(SETTLE)
  await pane.press({ key: 'run-dismiss' })
  await w.clock.advance(SETTLE)
  expect([record(w), w.logs.at(-1), w.toasts]).toEqual([null, 'Auto run dismissed.', []])
})
