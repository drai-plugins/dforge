import { expect, test } from 'claude-code/testing'
import { claimName } from './claims.mjs'
import type { World, Given } from './register.fixture'
import {
  NOW, FOLDER, PLAN_TEXT, NOTE_TEXT, FINISHED_REPORT, BUILT, CLOSED, UNMARKED, D1, NOTE, detect, CLEAN, world, START, TURN, sessionStart, turnEnd, run, PANE,
  words, rowText, headline, opened, expectState, DAY, LONG, passes, spawns, described, leaves, DUE, OFFER, past, remind, remindPlain, NOTE_DUE, remindOwn,
  stopInside, CSV, mainStep, crossesAgain, closedSession, shellText, taskEnds, MINUTE, wakeUps, usesSkill, working, DONE, ROW, GO_ON_LINE, writesNote,
  ownerTypes, handsOff, turnSays, NEXT_PROMPT, READY, record, prompts, SETTLE, says, turn, builds, wholeNote, started, answered, asked, CI, RUN, paneOf, WORK,
  PIECE, PIECE_PLAN, PIECE_NOTE, PIECE_REPORT, put, LIVE_THERE, CLAIMS, claims, REFUSALS, PLAN_NEXT, VERIFIED, GATE, DEV, starts, stopsWith, actsOf, heldTurn,
  heldRunTurn, wokenTurn, STOPPED_LINE, listOf, reports, agentLeaves, edits, BUILDING, DONE_TOO, PIECE_TEXT, sizesOf, onPiece, crossesAgainTo, buildsPhase,
  tooBig, compacts, clearedTo, uncommitted, NAMES_FILE, HAND_SAID, TALK, TALK_NOTE, PRESS, attended, handRow, handButtons, presses, notes, noteTurn, LACKS,
  WHERE_LINE, without, asks, told, setOptions, setRuns, setSizes, cachedBy, buttonsOf, pressKey, pickItem, MAIN_COPY, ROADMAP, HALF_BUILT, ON_CI,
  OLD_RUN, OTHER, WORKTREE, inWorktree, placedAt,
} from './register.fixture'

test('leftover: at a hand-off of the run the command named runs on, the other is stopped and said, and the next session begins within a minute', async ($, on) => {
  const w = await started($, on)
  const [list, again] = await heldRunTurn($, w, [GATE, DEV], READY, 'Stays: b1 — it waits for CI')
  expect([list?.startsWith(listOf('b1 · Run the gate', 'b2 · Serve the app')), again]).toEqual([true, undefined])
  expect([w.killed, w.logs.filter(one => /running/.test(one))]).toEqual([['b2'], ['stopped what was left running: Serve the app', 'left running: Run the gate (it waits for CI)']])
  expect([w.clears, record(w).state]).toEqual([2, 'running'])
  // The next session is told of it by its id, and of the stopped one nothing (D3.452).
  expect([prompts(w).at(-1)!.startsWith(NEXT_PROMPT), /still running from an earlier session of this run: `b1`\./i.test(prompts(w).at(-1)!), prompts(w).at(-1)!.includes('b2')]).toEqual([true, true, false])
  expect(await actsOf(w)).toHaveProperty('leftovers')
})

test('behind: each session of a run whose plan has such a gate is told that nobody waits for it, and of no other plan (D3.453)', async ($, on) => {
  const gate = (mark: string) => `${UNMARKED.trimEnd()}\n\n## Gates\n\n- Guards: \`bash guards.sh\` — budget 420 s${mark}\n`
  const w = await started($, on, { files: { [D1]: gate(', behind phases 1-3, in its own checkout') } })
  const told = () => prompts(w).map(text => /^The plan has a gate that runs `behind` the phases: /m.test(text))
  expect(told()).toEqual([true])
  await turn($, w, READY, 'answer', () => {
    put(w, D1, gate(''), w.clock.now() + 1)
    builds(w)
  })
  expect(told()).toEqual([true, false])
})

test('leftover: a command of another session, or that no call was heard for, is neither listed nor stopped', async ($, on) => {
  const w = await started($, on)
  await says($, w, 'busy')
  await mainStep($)
  builds(w)
  expect(await heldTurn($, w, [GATE], READY, '')).toEqual([undefined])
  expect([w.killed, w.clears]).toEqual([[], 1])
  await says($, w, 'busy')
  await mainStep($)
  await starts($, w, DEV)
  const [list] = await heldTurn($, w, [GATE, DEV], READY, 'Nothing has to run on.')
  expect([list?.startsWith(listOf('b2 · Serve the app')), w.killed]).toEqual([true, ['b2']])
})

test('leftover: the list comes once a turn, and not for one that ends with neither a hand-off, a stop nor a report', async ($, on) => {
  const w = await started($, on)
  await says($, w, 'busy')
  await mainStep($)
  await starts($, w, GATE)
  expect(await heldTurn($, w, [GATE], 'The gate runs.', '')).toEqual([undefined])
  await says($, w, 'busy')
  await mainStep($)
  builds(w)
  const [list, again] = await heldTurn($, w, [GATE], READY, READY)
  expect([list === undefined, again, w.killed, w.clears]).toEqual([false, undefined, ['b1'], 2])
})

test('leftover: what the hand-off itself names runs on with no list', async ($, on) => {
  const w = await started($, on)
  expect(await heldRunTurn($, w, [GATE], READY.replace('\n\n', '\n\nStays: b1 — it waits for CI\n\n'), '')).toEqual([undefined])
  expect([w.killed, w.logs.filter(one => /running/.test(one)), w.clears]).toEqual([[], ['left running: Run the gate (it waits for CI)'], 2])
})

test('leftover: what the hand-off names and what the second answer names both run on, the rest is stopped', async ($, on) => {
  const w = await started($, on)
  const third = described('b3', 'Render it', 'node render.mjs')
  const [list] = await heldRunTurn($, w, [GATE, DEV, third], READY.replace('\n\n', '\n\nStays: b1 — it waits for CI\nStays: the old one — x\n\n'), 'Stays: b3 — it takes hours')
  expect([list?.startsWith(listOf('b2 · Serve the app', 'b3 · Render it')), w.killed]).toEqual([true, ['b2']])
})

test('leftover: a second answer without the last line still hands off, with its row and its button in an attended session', async ($, on) => {
  const w = await handsOff($, on)
  await writesNote($, w)
  await starts($, w, GATE)
  await heldTurn($, w, [GATE], `Handed off.\n\n\`${ROW}\``, 'The gate is not needed any more.')
  expect([w.killed, w.said(), w.logs]).toEqual([['b1'], [GO_ON_LINE], ['stopped what was left running: Run the gate']])
})

test('leftover: a stop stays a stop, also with the prompt under it and a second answer with the prompt alone', async ($, on) => {
  const w = await started($, on)
  await heldRunTurn($, w, [GATE], `${STOPPED_LINE}\n\`Continue from ${NOTE}: phase 3.\``, `\`Continue from ${NOTE}: phase 3.\``)
  expect([record(w).state, record(w).kind, record(w).reason, w.clears, w.killed]).toEqual(['stopped', 'session', "the key is the owner's.", 1, ['b1']])
})

test('leftover: a stop line in the second answer wins over a hand-off in the first', async ($, on) => {
  const w = await started($, on)
  await heldRunTurn($, w, [GATE], READY, STOPPED_LINE)
  expect([record(w).state, record(w).kind, w.clears]).toEqual(['stopped', 'session', 1])
})

test('leftover: after a report the next-step button and the open question are there', LONG, async ($, on) => {
  const w = await working($, on, { shellAnswer: DONE, mode: 'auto' })
  await mainStep($)
  await reports($, w)
  await starts($, w, GATE)
  const [list] = await heldTurn($, w, [GATE], VERIFIED(PLAN_NEXT, ' Shall I land it?'), 'Nothing has to run on.')
  expect([list === undefined, w.killed]).toEqual([false, ['b1']])
  // The question still stands: the owner is away, so the session hands off.
  w.expiresAt = w.clock.now() + 15 * MINUTE
  await w.clock.advance(16 * MINUTE)
  expect(prompts(w).filter(one => one.startsWith('dforge: the owner has not answered')).length).toBe(1)
  const pane = await paneOf($)
  await answered($, '')
  await w.clock.advance(1000)
  expect((await rowText(pane, 'plans')).join('\n')).toContain(PLAN_NEXT.slice(0, 20))
})

test('leftover: a report is asked about in the turn that wrote it, and not in the next', async ($, on) => {
  const w = await closedSession($, on, { shellAnswer: DONE })
  await mainStep($)
  await reports($, w)
  expect(await heldTurn($, w, [], VERIFIED(PLAN_NEXT), '')).toEqual([undefined])
  await ownerTypes($, 'Start the server.')
  await mainStep($)
  await starts($, w, DEV)
  expect(await heldTurn($, w, [DEV], 'It runs.', '')).toEqual([undefined])
  expect(w.killed).toEqual([])
})

test('leftover: a Stays line that matches nothing stops nothing, says so, and the run goes on', async ($, on) => {
  const w = await started($, on)
  await heldRunTurn($, w, [GATE, DEV], READY, 'Stays: vite — you use it')
  expect([w.killed, w.logs.filter(one => /running|stopped/.test(one)), w.clears]).toEqual([[], ['nothing was stopped: "Stays: vite" names nothing on the list', 'left running: Run the gate, Serve the app'], 2])
})

test('leftover: a kept command is like a watch: it blocks no Resume, holds no row, wakes nobody and only watches in Shells', LONG, async ($, on) => {
  const w = await handsOff($, on, { ttl: '1h', life: 60 })
  const pane = await paneOf($)
  await answered($, '')
  await writesNote($, w)
  await starts($, w, GATE)
  await heldTurn($, w, [GATE], `Handed off: ${NOTE}.\n\n\`Continue from /repo/${NOTE}\``, 'Stays: b1 — it waits for CI')
  expect([w.said().length, await headline(pane, 'shells'), await shellText(pane)]).toEqual([1, 'only watching', ['👀 Run the gate']])
  await passes(w, 55 * MINUTE)
  expect(wakeUps(w)).toEqual([])
  expect(await answered($, 'resume')).toStartWith('Clearing, then: ')
})

test('leftover: a kept command is not listed at the next hand-off of the run, while one the run left unheard of is', async ($, on) => {
  const w = await started($, on)
  await heldRunTurn($, w, [GATE], READY, 'Stays: b1 — it waits for CI')
  expect(w.clears).toBe(2)
  // The next session's turn starts a command and fails; the one after it hands off.
  await says($, w, 'busy')
  await mainStep($)
  await starts($, w, DEV)
  w.files[`/repo/${D1}`] = { text: BUILT(PLAN_TEXT), mtimeMs: NOW + 9999 }
  w.files[`/repo/${NOTE}`] = { text: wholeNote(w), mtimeMs: NOW + 40 * 86_400_000 }
  const [list] = await heldTurn($, w, [GATE, DEV], READY, 'Nothing has to run on.')
  expect([list?.startsWith(listOf('b2 · Serve the app')), w.killed, w.clears]).toEqual([true, ['b2'], 3])
})

test('leftover: a command that an earlier session of the run left is still the run\'s; one from before a clear of yours is not', async ($, on) => {
  const w = await started($, on)
  // A session whose window is full hands nothing off: its turn is not asked, and a fresh one goes on.
  await says($, w, 'busy')
  w.stopReason = 'model_context_window_exceeded'
  await mainStep($)
  await starts($, w, GATE)
  await turnEnd($, { ...TURN, answer: '', reason: 'error' })
  await says($, w, 'idle')
  w.stopReason = null
  await w.clock.advance(10_000)
  expect(w.clears).toBe(2)
  await says($, w, 'busy')
  await mainStep($)
  expect(await stopsWith($, [GATE], READY)).toContain('\n- b1 · Run the gate · 10s\n')
  await turnEnd($, { ...TURN, answer: '', reason: 'aborted', isAborted: true })
  w.sessionId = 'mine'
  await $.session.end({ reason: 'clear', sessionId: 'n2', resume: { id: 'n2' } } as any)
  await mainStep($)
  expect(await stopsWith($, [GATE], READY)).toBe(undefined)
})

test('leftover: an agent\'s command that is stopped wakes a turn, and the hand-off stands through it', async ($, on) => {
  const w = await started($, on)
  await says($, w, 'busy')
  await mainStep($)
  await agentLeaves($, w)
  builds(w)
  await heldTurn($, w, [GATE], READY, 'Nothing has to run on.')
  expect([w.killed, w.clears]).toEqual([['b1'], 1])
  await wokenTurn($, w, 'The agent says that its command was stopped.')
  expect([w.clears, prompts(w).at(-1), w.prompts.length]).toEqual([2, NEXT_PROMPT, 2])
})

test('leftover: with no turn woken by it the run goes on by itself within a minute', async ($, on) => {
  const w = await started($, on)
  await says($, w, 'busy')
  await mainStep($)
  await agentLeaves($, w)
  builds(w)
  await heldTurn($, w, [GATE], READY, 'Nothing has to run on.')
  await w.clock.advance(MINUTE)
  expect([w.clears, prompts(w).at(-1)]).toEqual([2, NEXT_PROMPT])
})

test('leftover: a stop stands through a woken turn, and a stop line in that turn wins over a hand-off', async ($, on) => {
  const w = await started($, on)
  for (const [first, woken, reason] of [[STOPPED_LINE, 'The agent has ended.', "the key is the owner's."], [READY, 'Auto run stopped: the agent broke it.', 'the agent broke it.']] as const) {
    await says($, w, 'busy')
    await mainStep($)
    await agentLeaves($, w)
    builds(w)
    await heldTurn($, w, [GATE], first, 'Nothing has to run on.')
    await wokenTurn($, w, woken)
    expect([record(w).state, record(w).reason, w.clears]).toEqual(['stopped', reason, 1])
    if (first !== STOPPED_LINE) continue
    // Gone on with here, the session's next ending is its own.
    const pane = await asked($, w)
    await pane.press({ key: 'run-here' })
    await w.clock.advance(SETTLE)
    expect(record(w).state).toBe('running')
  }
})

test('leftover: a report keeps its button through a woken turn, and a hand-off its row, which is drawn once', LONG, async ($, on) => {
  const w = await working($, on, { shellAnswer: DONE })
  await mainStep($)
  await reports($, w)
  await agentLeaves($, w)
  await heldTurn($, w, [GATE], VERIFIED(PLAN_NEXT), 'Nothing has to run on.')
  await wokenTurn($, w, 'The agent has ended.')
  expect(await answered($, 'resume')).toBe(`Clearing, then: ${PLAN_NEXT}`)
  await w.clock.advance(SETTLE)
  await ownerTypes($)
  await w.clock.advance(MINUTE)
  await mainStep($)
  await writesNote($, w)
  await agentLeaves($, w)
  await heldTurn($, w, [GATE], `Handed off: ${NOTE}.\n\n\`${ROW}\``, 'Nothing has to run on.')
  await wokenTurn($, w, 'The agent has ended.')
  await wokenTurn($, w, `It ended once more.\n\n\`${ROW}\``)
  expect(w.said()).toEqual([GO_ON_LINE])
})

test('leftover: your Escape in a woken turn stops the run, and your prompt takes the ending\'s place', async ($, on) => {
  const w = await started($, on)
  const leavesOne = async () => {
    await says($, w, 'busy')
    await mainStep($)
    await agentLeaves($, w)
    builds(w)
    await heldTurn($, w, [GATE], READY, 'Nothing has to run on.')
  }
  await leavesOne()
  await ownerTypes($, 'Wait: what did the agent find?')
  await turn($, w, 'It found nothing.')
  expect([record(w).state, record(w).waitingFor, w.clears]).toEqual(['waiting', 'you', 1])
  await leavesOne()
  await wokenTurn($, w, '', 'aborted')
  expect([record(w).state, record(w).kind, w.clears]).toEqual(['stopped', 'interrupted', 1])
})

test('leftover: a command of an agent that still works is not listed', async ($, on) => {
  const w = await started($, on)
  await says($, w, 'busy')
  await mainStep($)
  await spawns($, w, 'a', 'Build it', 'general-purpose')
  await starts($, w, GATE, 'a')
  expect(await heldTurn($, w, [{ id: 'a', type: 'subagent', status: 'running', description: 'Build it' }, GATE], READY, '')).toEqual([undefined])
  expect([w.killed, w.clears]).toEqual([[], 1])
})

test('leftover: once the last one that is not kept ends, the run goes on at once', async ($, on) => {
  const w = await started($, on)
  await says($, w, 'busy')
  await mainStep($)
  builds(w)
  await heldTurn($, w, [GATE], READY, '')
  await w.clock.advance(MINUTE)
  expect(w.clears).toBe(1)
  await taskEnds($, 'b1')
  await w.clock.advance(SETTLE)
  expect([w.clears, prompts(w).at(-1)]).toEqual([2, NEXT_PROMPT])
})

test('leftover: a turn that failed or was cut short is not held, and what it left running is not forgotten', async ($, on) => {
  const w = await handsOff($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT } })
  await starts($, w, GATE)
  for (const reason of ['aborted', 'error']) {
    await turnSays($, '', { reason, isAborted: reason === 'aborted' })
    expect(await answered($, 'resume')).toBe('Not resumed: a background command still runs (b1). Press again once it has ended, or stop it: ↓, Enter, x.')
    await mainStep($)
  }
  expect(w.killed).toEqual([])
  await turnSays($, '', { reason: 'aborted', isAborted: true })
  await taskEnds($, 'b1')
  expect(await answered($, 'resume')).toStartWith('Clearing, then: ')
})

test('leftover: a held turn that is then cut short, or fails, does not forget what it left running', async ($, on) => {
  const w = await handsOff($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT } })
  await starts($, w, GATE)
  for (const reason of ['aborted', 'error']) {
    const [list] = await heldTurn($, w, [GATE], READY, '', { reason })
    expect([list === undefined, w.killed]).toEqual([false, []])
    expect(await answered($, 'resume')).toBe('Not resumed: a background command still runs (Run the gate). Press again once it has ended, or stop it: ↓, Enter, x.')
    await ownerTypes($)
    await w.clock.advance(MINUTE)
    await mainStep($)
  }
})

test('leftover: a turn that a kept command wakes and that has nothing for the owner leaves the button', LONG, async ($, on) => {
  const w = await working($, on, { shellAnswer: DONE, mode: 'auto' })
  await mainStep($)
  await reports($, w)
  await starts($, w, GATE)
  await heldTurn($, w, [GATE], VERIFIED(PLAN_NEXT), 'Stays: b1 — it waits for CI')
  await wokenTurn($, w, 'CI is still at work.', 'answer', [GATE])
  expect(await answered($, 'resume')).toBe(`Clearing, then: ${PLAN_NEXT}`)
})

test('leftover: the question of the turn that a kept command wakes is the owner\'s to answer', LONG, async ($, on) => {
  const w = await working($, on, { shellAnswer: DONE, mode: 'auto' })
  await mainStep($)
  await reports($, w)
  await starts($, w, GATE)
  await heldTurn($, w, [GATE], VERIFIED(PLAN_NEXT), 'Stays: b1 — it waits for CI')
  await taskEnds($, 'b1')
  await wokenTurn($, w, 'CI is green. Shall I merge it?')
  w.expiresAt = w.clock.now() + 15 * MINUTE
  await w.clock.advance(16 * MINUTE)
  expect(prompts(w).filter(one => one.startsWith('dforge: the owner has not answered')).length).toBe(1)
})

test('leftover: what the turn that a kept command wakes leaves running at its own hand-off is listed', async ($, on) => {
  const w = await handsOff($, on)
  await writesNote($, w)
  await starts($, w, GATE)
  await heldTurn($, w, [GATE], READY, 'Stays: b1 — it waits for CI')
  await taskEnds($, 'b1')
  await mainStep($)
  await writesNote($, w)
  await starts($, w, DEV)
  const [list] = await heldTurn($, w, [DEV], READY, 'Nothing has to run on.')
  expect([list?.startsWith(listOf('b2 · Serve the app')), w.killed]).toEqual([true, ['b2']])
})

test('leftover: a second answer that fails is tried again, and the hand-off still stands', async ($, on) => {
  const w = await started($, on)
  const [list] = await heldRunTurn($, w, [GATE], READY, '', { reason: 'error' })
  expect([list === undefined, w.killed, w.clears]).toEqual([false, [], 1])
  await w.clock.advance(MINUTE)
  await says($, w, 'busy')
  await mainStep($)
  expect(await stopsWith($, [GATE], 'Nothing has to run on.')).toBe(undefined)
  await turnEnd($, { ...TURN, answer: 'Nothing has to run on.' })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  expect([w.killed, w.clears, prompts(w).at(-1)]).toEqual([['b1'], 2, NEXT_PROMPT])
})

test('leftover: a Monitor of the session is listed too, and a turn another hook holds is asked once it ends', async ($, on) => {
  const w = await started($, on)
  await says($, w, 'busy')
  await mainStep($)
  w.shellAnswer = { result: { taskId: 'm1', timeoutMs: 0 } }
  await $.tool.call({ tool: 'Monitor', tool_use_id: 'm', description: 'the CI run', command: 'gh run watch 1', timeout_ms: 1000 })
  w.shellAnswer = null
  builds(w)
  const [list] = await heldTurn($, w, [CI], READY, 'Nothing has to run on.')
  expect([list?.startsWith(listOf('m1 · the CI run')), w.killed, w.clears]).toEqual([true, ['m1'], 2])
})

test('budget: a session on no plan is told once, in its own words, in the terminal, on the desktop and with nobody at the prompt', async ($, on) => {
  const w = world(on, { files: {}, tokens: 560_000 })
  setOptions(w, { openAtStart: 'never' })
  for (const [over, due] of [[{}, DUE], [{ surface: 'desktop' }, OFFER], [{ surface: null, isInteractive: false }, OFFER]] as const) {
    const before = w.said().length
    await sessionStart($, { ...START, ...over })
    await crossesAgain($, w)
    await mainStep($)
    expect(w.said().slice(before)).toEqual([remindPlain('560k', '500k', due)])
  }
})

for (const isOpen of [false, true]) {
  test(`budget: a session on a plan is told of that one alone, beside another in flight, with the pane ${isOpen ? 'open' : 'closed'}`, async ($, on) => {
    const files = { [PIECE_PLAN]: PIECE_TEXT, [D1]: PLAN_TEXT }
    const w = isOpen ? world(on, { files, shellAnswer: DONE }) : await closedSession($, on, { files, shellAnswer: DONE })
    if (isOpen) await opened($)
    await mainStep($)
    await edits($, w, PIECE_PLAN, BUILDING(3))
    w.tokens = 560_000
    await mainStep($)
    await mainStep($)
    expect(w.said()).toEqual([remindOwn('560k', '500k')])
  })
}

test('budget: the plan is the one a prompt named last, from its note or by its path, and none of another checkout', async ($, on) => {
  const w = await closedSession($, on, { files: { [PIECE_PLAN]: PIECE_TEXT, [PIECE_NOTE]: NOTE_TEXT, [D1]: PLAN_TEXT } })
  const both = remind('560k', '500k', `"Search roadmap" or "${CSV}"`)
  for (const [text, words] of [
    [`Continue from /other/${PIECE_NOTE}: phase 3.`, both],
    [`Read ${PIECE_PLAN}`, both],
    [`Continue from /repo/${PIECE_NOTE}: phase 3, write it.`, remindOwn('560k', '500k')],
    [`Build ${D1} (dforge:using-dforge).`, remindOwn('560k', '500k')],
  ]) {
    await ownerTypes($, text)
    await crossesAgain($, w)
    expect(w.said().at(-1)).toBe(words!)
    await turnSays($, 'ok')
  }
  expect((w.sets.at(-1)!.value as any).plan).toBe(D1)
})

for (const [what, before] of [['open', PLAN_TEXT], ['closed', CLOSED(PLAN_TEXT, '2026-12-18 — done')]] as const) {
  test(`plan: a conversation that goes on with another plan is on that one, in its Verify too, the one before it ${what}`, async ($, on) => {
    const w = await closedSession($, on, { files: { [PIECE_PLAN]: BUILT(PIECE_TEXT), [PIECE_NOTE]: NOTE_TEXT, [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT, [`${FOLDER}/2026-12-01-other.md`]: OTHER('Portable media stack') } })
    await ownerTypes($, `Build ${D1} (dforge:using-dforge).`)
    await edits($, w, D1, HALF_BUILT)
    await edits($, w, D1, before)
    // No line that goes on with another: a talk of it, a plan to write, one that is not there.
    for (const text of [`Read ${PIECE_PLAN}`, `Plan ${WORK}/${PIECE}/design.md part 2 with dforge:planning.`, `Continue ${WORK}/2026-12-18-0900-gone/plan.md: Verify.`]) await ownerTypes($, text)
    expect((w.sets.at(-1)!.value as any).plan).toBe(D1)
    await ownerTypes($, `Continue from /repo/${PIECE_NOTE}: Verify.`)
    await crossesAgain($, w)
    await compacts($)
    const [budget, compacted] = w.said().slice(-2)
    expect(budget).toStartWith(`${past('560k', '500k')} Finish the step of Verify in hand`)
    expect(compacted).toBe(`dforge: this conversation was compacted. Before you go on, read again what it was on: the plan ${PIECE_PLAN}, the handoff note ${PIECE_NOTE}.`)
    expect((w.sets.at(-1)!.value as any).phase).toBe(undefined)
  })
}

/** A session that builds phase 3 of D1, its turn running, with another plan to verify. */
async function buildsFirst($: any, on: any, given: Given = {}) {
  const w = await closedSession($, on, { files: { [PIECE_PLAN]: BUILT(PIECE_TEXT), [PIECE_NOTE]: NOTE_TEXT, [D1]: PLAN_TEXT }, tokens: 40_000, ...given })
  await ownerTypes($, `Build ${D1} (dforge:using-dforge).`)
  await mainStep($)
  await edits($, w, D1, HALF_BUILT)
  return { w, kept: () => w.sets.at(-1)!.value as any }
}

test('plan: a line typed over a turn counts from its own turn on: the phase in hand keeps its whole size, and its end does not take the session back', async ($, on) => {
  const { w, kept } = await buildsFirst($, on)
  await ownerTypes($, `Continue from /repo/${PIECE_NOTE}: Verify.`)
  w.tokens = 140_000
  await mainStep($)
  await compacts($)
  expect(w.said().at(-1)).toContain(`the plan ${D1}`)
  await edits($, w, D1, DONE_TOO(3, HALF_BUILT))
  expect(sizesOf(w)).toEqual([{ plan: D1, phases: { 3: { tokens: 100_000, done: true } } }])
  await turnSays($, 'Done.')
  await mainStep($)
  expect(kept()).toMatchObject({ plan: PIECE_PLAN, verify: true })
})

test('plan: of two lines typed over a turn the last one counts, and one that names the plan in hand stays on it', async ($, on) => {
  const { kept } = await buildsFirst($, on)
  await ownerTypes($, `Continue from /repo/${PIECE_NOTE}: Verify.`)
  await ownerTypes($, `Continue ${D1}: phase 3.`)
  await turnSays($, 'Done.')
  await mainStep($)
  expect(kept()).toMatchObject({ plan: D1, phase: { n: 3 } })
})

test('plan: a line taken back out of the queue, with other words typed once the turn is over, leaves the session on its plan', async ($, on) => {
  const { kept } = await buildsFirst($, on)
  await ownerTypes($, `Continue from /repo/${PIECE_NOTE}: Verify.`)
  await turnSays($, '', { reason: 'aborted', isAborted: true } as any)
  await ownerTypes($, 'no, first finish the phase in hand')
  await mainStep($)
  expect(kept()).toMatchObject({ plan: D1, phase: { n: 3 } })
})

test('plan: what was read since the last phase of the first plan is not the next one\'s', async ($, on) => {
  const { w, kept } = await buildsFirst($, on)
  w.tokens = 60_000
  await mainStep($)
  await edits($, w, D1, DONE_TOO(3, HALF_BUILT))
  expect(kept().idle).toBe(60_000)
  await turnSays($, 'ok')
  await ownerTypes($, `Continue from /repo/${PIECE_NOTE}: Verify.`)
  expect([kept().plan, kept().idle]).toEqual([PIECE_PLAN, undefined])
})

test('plan: as a session goes on with another, the phase it leaves is counted, nothing of the first plan stays, and it is its own when it comes back', async ($, on) => {
  const busy = { pid: 4, id: 'bbbb2222', sessionId: 'bbbb2222-0000', cwd: '/repo', kind: 'interactive', name: 'x', status: 'busy', startedAt: NOW }
  const { w, kept } = await buildsFirst($, on, { agentsList: [busy] as any, shellAnswer: DONE })
  w.tokens = 60_000
  await mainStep($)
  await turnSays($, 'ok')
  // By the plan's own path behind `from` too.
  await ownerTypes($, `Continue from ${PIECE_PLAN}: Verify.`)
  expect(sizesOf(w)).toEqual([{ plan: D1, phases: { 3: { tokens: 20_000 } } }])
  expect(kept()).toMatchObject({ plan: PIECE_PLAN, verify: true })
  expect(kept().phase).toBe(undefined)
  await mainStep($)
  await turnSays($, 'ok')
  w.logs.length = 0
  await ownerTypes($, `Continue ${D1}`)
  await w.clock.advance(0)
  expect(w.logs).toEqual([])
  expect(kept()).toMatchObject({ plan: D1, phase: { n: 3 } })
  expect(kept().verify).toBe(undefined)
})

for (const [by, line] of [['its path', `Continue ${D1}: fix F3`], ['a note here', `Continue from /repo/${NOTE}: phase 3.`]] as const) test(`plan: one that is built in a worktree is not the session's until it has gone in there, by ${by}`, async ($, on) => {
  const w = await closedSession($, on, { files: { [PIECE_PLAN]: BUILDING(3), [PIECE_NOTE]: NOTE_TEXT }, shellAnswer: DONE })
  inWorktree(w, HALF_BUILT)
  put(w, NOTE, NOTE_TEXT, NOW + 5)
  placedAt(w, '/repo')
  await ownerTypes($, `Continue ${PIECE_PLAN}`)
  await mainStep($)
  await turnSays($, 'ok')
  await ownerTypes($, line)
  await mainStep($)
  const plan = () => (w.sets.at(-1)!.value as any).plan
  expect(plan()).toBe(PIECE_PLAN)
  w.onEnter = () => void (w.sessionRoot = WORKTREE)
  w.enterAnswer = { result: {} } as any
  await $.tool.call({ tool: 'EnterWorktree', path: WORKTREE } as any)
  await w.clock.advance(0)
  expect(plan()).toBe(D1)
})

test('budget: a plan that is closed is no plan of the session any more', async ($, on) => {
  const w = await onPiece($, on, { window: 1_000_000 })
  await ownerTypes($, `Build ${PIECE_PLAN} (dforge:using-dforge).`)
  put(w, PIECE_PLAN, CLOSED(PIECE_TEXT.replace('2026-12-17', '2026-12-10'), '2026-12-18 — done'))
  await crossesAgain($, w)
  expect(w.said()).toEqual([remindPlain('560k', '500k')])
})

test('budget: no scan at each request', async ($, on) => {
  const w = await closedSession($, on, { files: { [D1]: UNMARKED }, tokens: 510_000 })
  const lists = () => w.calls.filter(call => call === `list /repo/${FOLDER}`).length
  for (let n = 0; n < 20; n += 1) await mainStep($)
  expect([lists(), w.said().length]).toEqual([1, 1])
  w.denyAppend = true
  await crossesAgain($, w, 510_000)
  await mainStep($)
  await mainStep($)
  expect(lists()).toBe(2)
  w.denyAppend = false
  await mainStep($)
  expect([lists(), w.said().length]).toEqual([2, 2])
})

test('lines: past the second one a build is told to stop inside its phase, once, and a session on no plan is reminded again', async ($, on) => {
  const w = await onPiece($, on)
  setOptions(w, { budget: 35 })
  const at = async (tokens: number) => {
    w.tokens = tokens
    await mainStep($)
    return w.said().length
  }
  expect([await at(70_000), await at(71_000), await at(90_000), await at(91_000), await at(120_000)]).toEqual([1, 2, 2, 3, 3])
  expect(w.said()[2]).toBe(`dforge: the context is far past the handoff budget (91k of 70k). If you are building or verifying "Search roadmap": s${stopInside('', '').split('). S')[1]} If not, f${DUE}`)
  await at(60_000)
  await edits($, w, PIECE_PLAN, BUILDING(3))
  expect([await at(71_000), await at(91_000), await at(95_000)]).toEqual([4, 5, 5])
  expect(w.said().slice(3)).toEqual([remindOwn('71k', '70k'), stopInside('91k', '70k')])
  // One step that passes both says the second alone.
  await at(60_000)
  expect(await at(92_000)).toBe(6)
  expect(w.said().at(-1)).toBe(stopInside('92k', '70k'))
})

test('lines: no second one where auto-compaction comes first, with the pane closed too, none at 95% or over, and none on an unknown size', async ($, on) => {
  const w = await onPiece($, on, { compactAt: 80_000, tokens: undefined })
  setOptions(w, { budget: 35 })
  await ownerTypes($, `Build ${PIECE_PLAN} (dforge:using-dforge).`)
  await mainStep($)
  const [note] = w.said()
  expect(w.said()).toEqual([note!])
  w.tokens = 71_000
  await mainStep($)
  w.tokens = 95_000
  await mainStep($)
  expect(w.said().slice(1)).toEqual([remindOwn('71k', '70k')])
  // Turned off between two turns: the next turn's first request hears of it.
  await turnEnd($, TURN)
  w.compactAt = undefined
  await mainStep($)
  expect(w.said().at(-1)).toBe(stopInside('95k', '70k'))
  await crossesAgainTo($, w, 191_000)
  expect(w.said().at(-1)).toBe(remindOwn('191k', '70k'))
})

test("lines: a slow reading at a turn's end does not take the next turn's compaction point back", async ($, on) => {
  const w = await onPiece($, on)
  setOptions(w, { budget: 35 })
  await ownerTypes($, `Build ${PIECE_PLAN} (dforge:using-dforge).`)
  await mainStep($)
  await edits($, w, PIECE_PLAN, BUILDING(3))
  let release = () => undefined as void
  w.holdUsage = new Promise<void>(done => (release = done))
  w.tokens = 35_000
  await turnEnd($, TURN)
  await w.clock.advance(1000)
  w.holdUsage = null
  w.compactAt = 80_000
  await mainStep($)
  release()
  await w.clock.advance(1000)
  w.tokens = 95_000
  await mainStep($)
  // Past the second line too, but auto-compaction comes before that.
  expect(w.said().at(-1)).toBe(remindOwn('95k', '70k'))
})

test('lines: Verify is told its own words', async ($, on) => {
  const w = await onPiece($, on, { files: { [PIECE_PLAN]: BUILT(PIECE_TEXT) } })
  setOptions(w, { budget: 35 })
  await ownerTypes($, `Build ${PIECE_PLAN} (dforge:using-dforge).`)
  for (const tokens of [71_000, 91_000]) {
    w.tokens = tokens
    await mainStep($)
  }
  expect(w.said()[1]).toBe(`${past('71k', '70k')} Finish the step of Verify in hand, commit its fixes, run dforge:handoff and stop. When only the report is left, write it now instead, and stop. ${NOTE_DUE}`)
  expect(w.said()[2]).toContain('Stop inside Verify now: commit its fixes, name in the note the gates and the findings')
})

test('lines: a report that is not clean leaves its plan in hand, a clean one does not (B3.06)', async ($, on) => {
  const w = await onPiece($, on, { files: { [PIECE_PLAN]: BUILT(PIECE_TEXT), [PIECE_REPORT]: ON_CI } })
  setOptions(w, { budget: 35 })
  await ownerTypes($, `Continue ${PIECE_PLAN}: read the run.`)
  await crossesAgainTo($, w, 71_000)
  expect(w.said().at(-1)).toContain('Finish the step of Verify in hand')
  put(w, PIECE_REPORT, FINISHED_REPORT, NOW + 1)
  await crossesAgainTo($, w, 72_000)
  expect(w.said().at(-1)).not.toContain('Verify')
})

test('size: a phase built over two sessions is kept with the sum of both, each from where it took it up', async ($, on) => {
  const w = await onPiece($, on)
  await edits($, w, PIECE_PLAN, BUILDING(3))
  w.tokens = 70_000
  await turnEnd($, TURN)
  expect(sizesOf(w)).toEqual([{ plan: PIECE_PLAN, phases: { 3: { tokens: 30_000 } } }])
  // The next session starts with what a fresh one has.
  await $.session.end({ reason: 'clear', sessionId: 's1' } as any)
  clearedTo(w, 's2')
  await ownerTypes($, `Continue from /repo/${PIECE_NOTE}: phase 3, go on.`)
  w.tokens = undefined
  await mainStep($)
  w.tokens = 25_000
  await mainStep($)
  w.tokens = 35_000
  await edits($, w, PIECE_PLAN, DONE_TOO(3, PIECE_TEXT))
  expect(sizesOf(w)).toEqual([{ plan: PIECE_PLAN, phases: { 3: { tokens: 40_000, done: true } } }])
})

test('size: what is read between two phases is the next one\'s, marked before the reading or after it', async ($, on) => {
  const w = await onPiece($, on)
  setOptions(w, { budget: 35 })
  const { text, context } = await buildsPhase($, w, 3, 40_000, 45_000)
  expect(context).toEqual([])
  // Its files read first, then the mark.
  const after = await buildsPhase($, w, 4, 57_000, 59_000, text)
  expect(after.context).toEqual([tooBig('59k', '14k', '70k')])
  expect(sizesOf(w)[0].phases).toEqual({ 3: { tokens: 5000, done: true }, 4: { tokens: 14_000, done: true } })
})

test('size: a phase marked done alone, never as being built, is counted from the end of the one before it', async ($, on) => {
  const w = await onPiece($, on)
  setOptions(w, { budget: 35 })
  const { text } = await buildsPhase($, w, 3, 40_000, 45_000)
  w.tokens = 57_000
  await edits($, w, PIECE_PLAN, DONE_TOO(4, text))
  expect(sizesOf(w)[0].phases[4]).toEqual({ tokens: 12_000, done: true })
})

test('size: after a compaction between two phases the next one is counted from its mark', async ($, on) => {
  const w = await onPiece($, on)
  const { text } = await buildsPhase($, w, 3, 40_000, 45_000)
  await compacts($)
  w.tokens = 50_000
  await mainStep($)
  await buildsPhase($, w, 4, 50_000, 52_000, text)
  expect(sizesOf(w)[0].phases[4]).toEqual({ tokens: 2000, done: true })
})

test('size: a compaction inside a phase loses none of what came before it', async ($, on) => {
  const w = await onPiece($, on)
  await edits($, w, PIECE_PLAN, BUILDING(3))
  w.tokens = 90_000
  await mainStep($)
  await compacts($)
  w.tokens = 30_000
  await mainStep($)
  w.tokens = 45_000
  await edits($, w, PIECE_PLAN, DONE_TOO(3, PIECE_TEXT))
  expect(sizesOf(w)[0].phases).toEqual({ 3: { tokens: 65_000, done: true } })
})

test('size: the planner hears the middle and the largest phase built in this repository', async ($, on) => {
  const w = await onPiece($, on, { window: 1_000_000 })
  const plans = async () => (await $.skill.prompt({ skill: 'dforge:planning', text: 'Plan.', frontmatter: {}, source: 'plugin', pluginName: 'dforge' } as any)).text
  expect(await plans()).not.toContain('phases built in this repository')
  setSizes(w, { '/repo': [{ plan: D1, phases: { 1: { tokens: 50_000, done: true }, 2: { tokens: 90_000, done: true }, 3: { tokens: 160_000, done: true } } }] })
  await mainStep($)
  expect(await plans()).toContain('dforge: the last 3 phases built in this repository took 90k tokens in the middle and 160k at most (15% of this window is 150k).')
})

test('compaction: the session is told once to read again the plan, the note and the design it was on', async ($, on) => {
  const design = `${WORK}/2026-12-16-0900-owner-list/design.md`
  const w = await onPiece($, on, { files: { [PIECE_PLAN]: PIECE_TEXT.replace('**Panel:**', `**Design:** ${design} · part A\n**Panel:**`), [PIECE_NOTE]: NOTE_TEXT, [design]: '# Owner list' } })
  await ownerTypes($, `Continue from /repo/${PIECE_NOTE}: phase 3.`)
  await mainStep($)
  await compacts($)
  const words = `dforge: this conversation was compacted. Before you go on, read again what it was on: the plan ${PIECE_PLAN}, the handoff note ${PIECE_NOTE}, the design ${design}.`
  expect(w.said()).toEqual([words])
  await mainStep($)
  await mainStep($)
  expect(w.said()).toEqual([words])
  await compacts($, 'auto')
  expect(w.said()).toEqual([words, words])
})

test('compaction: a talk whose folder a command made, its name built from the clock, is told of that design', async ($, on) => {
  const design = `${WORK}/2026-12-20-2353-bag-discount/design.md`
  const w = await onPiece($, on, { files: {} })
  await edits($, w, design, '# Discount', { tool: 'Bash', command: `d=${WORK}/$(date +%Y-%m-%d-%H%M)-bag-discount; mkdir -p ${WORK} && mkdir "$d" && cat > "$d/design.md" < x` })
  await compacts($)
  expect(w.said()).toEqual([`dforge: this conversation was compacted. Before you go on, read again what it was on: the design ${design}.`])
})

test('compaction: a talk is told of its design, a session on nothing of nothing, and one that is skipped says nothing', async ($, on) => {
  const design = `${WORK}/2026-12-20-0900-talk/design.md`
  const w = await onPiece($, on, { files: {} })
  await compacts($)
  await edits($, w, design, '# Talk', { tool: 'Write', file_path: `/repo/${design}`, content: '# Talk' })
  await compacts($, 'precompute')
  w.skipCompact = true
  await compacts($).catch(() => undefined)
  w.skipCompact = false
  expect(w.said()).toEqual([])
  await compacts($)
  expect(w.said()).toEqual([`dforge: this conversation was compacted. Before you go on, read again what it was on: the design ${design}.`])
})

test("compaction: one by hand takes the old context's figure along, and the hand-off that it asked for", async ($, on) => {
  const { w, pane } = await attended($, on, { tokens: 900_000 })
  const shown = async () => [await headline(pane, 'context'), await handButtons(pane)]
  const old = ['▲ 900k of 500k', ['Hand off']]
  await compacts($, 'precompute')
  expect(await shown()).toEqual(old)
  // The host swaps the conversation once every hook is done: until then it still has the old figure.
  await compacts($)
  expect(await shown()).toEqual(['no reading yet', []])
  w.tokens = undefined
  await w.clock.advance(MINUTE)
  expect(await shown()).toEqual(['no reading yet', []])
  w.tokens = 40_000
  await mainStep($)
  expect(await shown()).toEqual(['40k of 500k', []])
})
// The kit raises no ui.key: what `h` does is handKey's test in tests/dforge, and the key itself is driven in a real session.

for (const [how, press, given] of [
  ['its button', async (_: any, pane: any) => pane.press({ key: 'hand-off' }), {}],
  ['the command, with Context folded', async ($: any) => answered($, 'handoff'), { options: { collapsed: ['context'] } }],
] as [string, ($: any, pane: any) => Promise<any>, Given][]) {
  test(`hand off: one press, by ${how}`, async ($, on) => {
    const { w, pane } = await attended($, on, given)
    if (how === 'its button') expect([await handRow(pane), await handButtons(pane), (await pane.find({ key: 'hand-off' })).props.hotkey]).toEqual([['▲ hand off now, before phase 3'], ['Hand off'], 'h'])
    await press($, pane)
    await w.clock.advance(SETTLE)
    expect(w.prompts).toEqual([{ text: PRESS(D1), asUser: true }])
    if (how === 'its button') expect([await handRow(pane), await handButtons(pane)]).toEqual([['⏳ the session writes its note'], []])
    await noteTurn($, w)
    expect([w.clears, w.prompts.at(-1), w.prompts.length, w.logs, w.said().filter(text => /Go on|Continue/.test(text)), claims(w)]).toEqual([1, { text: ROW, asUser: true }, 2, [], [], ['n1']])
    w.tokens = 20_000
    await w.clock.advance(2000)
    expect(await handRow(pane)).toEqual([])
  })
}

test('hand off: a session that has handed off by itself has nothing to do in Context, and Resume is the way on, until its owner writes', async ($, on) => {
  const { w, pane } = await attended($, on, { status: uncommitted() })
  const shown = async () => [await handRow(pane), await handButtons(pane), await buttonsOf(pane)]
  expect(await shown()).toEqual([['▲ hand off now, before phase 3'], ['Hand off'], ['Auto run']])
  // A note that the answer does not name hands nothing off.
  w.usage = cachedBy(97)
  await noteTurn($, w, { answer: 'The note is on its way.' })
  expect((await shown())[0]).toEqual(['▲ hand off now, before phase 3'])
  await noteTurn($, w)
  expect(await shown()).toEqual([[], [], ['Auto run', 'Resume']])
  await pane.unmount()
  await expectState($, 'terminal', 'X13', cards => [cards[0]])
  await ownerTypes($, 'one more thing')
  await w.clock.advance(1000)
  expect(await handRow(await paneOf($))).toEqual(['▲ hand off now, before phase 3'])
})

/** A turn that no owner asked for: the news of a task. */
async function newsTurn($: any, w: World, answer: string) {
  await says($, w, 'busy')
  await $.prompt.submit({ text: 'an agent ended', origin: { kind: 'task-notification' } } as any)
  await turn($, w, answer)
}
for (const [what, act, isDue, given] of [
  ['works on', ($, w) => newsTurn($, w, 'Went on: phase 4 is built too.'), true, {}],
  ['ends with the prompt again', ($, w) => newsTurn($, w, READY), false, {}],
  ['is sent to plan an item under 75% of its budget', async ($, w, pane) => {
    await pressKey(pane, w, 'deferred')
    await pickItem(pane, w, PIECE, 1)
    await pressKey(pane, w, 'deferred-plan')
    expect([w.clears, prompts(w).length]).toEqual([0, 1])
    w.tokens = 560_000
    await turn($, w, 'The plan for the item is written.')
  }, true, { tokens: 300_000, detect: MAIN_COPY, files: { [D1]: PLAN_TEXT, ...ROADMAP } }],
] as [string, ($: any, w: World, pane: any) => Promise<unknown>, boolean, Given][]) {
  test(`hand off: a session that has handed off and then ${what}, with no word of its owner's, is ${isDue ? 'due again' : 'due nothing'}`, async ($, on) => {
    const { w, pane } = await attended($, on, { status: uncommitted(), ...given })
    await noteTurn($, w)
    expect([await handRow(pane), await handButtons(pane)]).toEqual([[], []])
    await act($, w, pane)
    await w.clock.advance(5000)
    expect([(await handRow(pane))[0]?.startsWith('▲ hand off') ?? false, await handButtons(pane)]).toEqual([isDue, isDue ? ['Hand off'] : []])
  })
}

test('hand off: the wake-up that keeps the cache beside an agent brings nothing back once the session has handed off', async ($, on) => {
  const { w, pane } = await attended($, on, { status: uncommitted(), ttl: '1h', life: 15 })
  await spawns($, w, 'a', 'Map the code')
  const agent = { id: 'a', type: 'subagent', status: 'running', description: 'Map the code' }
  await noteTurn($, w, { act: () => $.classic.Stop({ stop_hook_active: false, background_tasks: [agent] } as any) })
  await w.clock.advance(6 * MINUTE)
  expect(wakeUps(w).length).toBe(1)
  await turn($, w, 'The agent still runs.')
  await w.clock.advance(5000)
  expect([await handRow(pane), await handButtons(pane)]).toEqual([[], []])
})

test('hand off: under the budget by the command alone, with no button', async ($, on) => {
  const { w, pane } = await attended($, on, { tokens: 100_000 })
  expect([await handRow(pane), await handButtons(pane)]).toEqual([[], []])
  expect(await presses($, w)).toBe(HAND_SAID)
  await noteTurn($, w)
  expect([w.clears, prompts(w).at(-1)]).toEqual([1, ROW])
})

test('hand off: with Context hidden the command works; on the desktop there is no button and no command, and beside an auto run it says why', async ($, on) => {
  const { w, pane } = await attended($, on, { options: { hidden: ['context'] } })
  setRuns(w, { '/repo': { ...RUN, owner: 'else', stampedAt: w.clock.now() } })
  expect(await answered($, 'handoff')).toBe(`Not handed off: the auto run of "${CSV}" is on. Stop it first.`)
  setRuns(w, {})
  expect(await presses($, w)).toBe(HAND_SAID)
  await sessionStart($, { ...START, surface: 'desktop' })
  await w.clock.advance(1000)
  expect(await answered($, 'handoff')).toBe('Only in the terminal. Open this project there.')
  const desktop = await $.ui.mount({ ...PANE(), surface: 'desktop' })
  expect(await handButtons(desktop)).toEqual([])
  await pane.unmount()
})

test('hand off: a talk on no plan names its design.md, and goes on from the note in its own folder', async ($, on) => {
  const { w, pane } = await attended($, on, { plan: null, files: { [D1]: PLAN_TEXT, [`${TALK}/design.md`]: '# A talk\n' } })
  expect([await handRow(pane), await handButtons(pane)]).toEqual([[], ['Hand off']])
  expect(await presses($, w)).toBe(HAND_SAID)
  expect(prompts(w)).toEqual([PRESS(null)])
  await says($, w, 'busy')
  await mainStep($)
  await notes($, w, text => text, TALK_NOTE, null)
  await turnEnd($, { ...TURN, answer: READY.replace(NOTE, TALK_NOTE) })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  expect([w.logs, w.clears, prompts(w).at(-1)]).toEqual([[], 1, ROW.replace(NOTE, TALK_NOTE)])
})
for (const [name, words, change, row] of [
  ['the folder', 'the folder', without('/repo · feat/export-csv', 'feat/export-csv'), WHERE_LINE],
  ['the right folder', 'the right folder', without('** /repo ·', '** /other ·'), WHERE_LINE],
  ['the branch', 'the branch', without(' · feat/export-csv'), WHERE_LINE],
  ['the right branch', 'the right branch', without('feat/export-csv', 'feat/other'), WHERE_LINE],
  ['the commit', 'the commit', without(' · a1b2c3d'), WHERE_LINE],
  ['the right commit', 'the right commit', without('a1b2c3d', 'fff0000'), WHERE_LINE],
  ['the Resume line', 'the Resume line', without(/\n\*\*Resume:\*\*.*/), "its `**Resume:**` line, as dforge:handoff's note.md has it"],
  ['an uncommitted file', 'src/b.ts', without('`src/b.ts`', 'one file'), NAMES_FILE('src/b.ts').slice(2)],
  ['the plan', 'the plan', without(/\n- The plan: .*/), `the plan's path: ${D1}`],
  ['the next step', 'the next step', without(/\n## Next[\s\S]*$/, '\n'), 'the next step: the first item under `## Next`'],
] as [string, string, (text: string) => string, string][]) {
  test(`hand off: lacks ${name}: nothing is cleared, Context names it, and the next press tells the session`, async ($, on) => {
    const { w, pane } = await attended($, on, { status: uncommitted('src/b.ts') })
    await presses($, w)
    await noteTurn($, w, { change: text => { const less = change(text); expect(less).not.toBe(text); return less } })
    expect([w.clears, w.logs, (await handRow(pane)).map(one => one.trim()).join(' '), await handButtons(pane)]).toEqual([0, [LACKS(words)], `▲ the note lacks: ${words}`, ['Hand off']])
    await pane.press({ key: 'hand-off' })
    await w.clock.advance(SETTLE)
    expect([prompts(w).at(-1), await handRow(pane)]).toEqual([PRESS(D1, `- ${row}`), ['⏳ the session writes its note']])
    await noteTurn($, w)
    expect([w.clears, w.logs.length, prompts(w).at(-1)]).toEqual([1, 1, ROW])
  })
}

test('hand off: lacks the asks, on no plan and with no design', async ($, on) => {
  const { w } = await attended($, on, { plan: null })
  await presses($, w)
  await says($, w, 'busy')
  await mainStep($)
  await notes($, w, without(/see \S*design\.md/), TALK_NOTE, null)
  await turnEnd($, { ...TURN, answer: READY.replace(NOTE, TALK_NOTE) })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  expect([w.clears, w.logs]).toEqual([0, [LACKS('the asks')]])
})

test('hand off: lacks more than three: three are named and the session is told all; the row goes with your next prompt, or with a whole note', async ($, on) => {
  const { w, pane } = await attended($, on, { status: uncommitted('a.ts', 'b.ts', 'c.ts', 'd.ts') })
  await presses($, w)
  await noteTurn($, w, { change: without(/\n- Uncommitted: .*/) })
  expect(await handRow(pane)).toEqual(['▲ the note lacks: a.ts, b.ts, c.ts,', '  +1 more'])
  await presses($, w)
  expect(prompts(w).at(-1)).toBe(PRESS(D1, NAMES_FILE('a.ts, b.ts, c.ts, d.ts')))
  await noteTurn($, w, { change: without(/\n- Uncommitted: .*/) })
  // A turn of its own that mends it clears nothing, and takes the row away: the session has handed off, and Resume is the way on.
  await noteTurn($, w)
  expect([w.clears, await handRow(pane), await buttonsOf(pane)]).toEqual([0, [], ['Auto run', 'Resume']])
  await presses($, w)
  await noteTurn($, w, { change: without(/\n- Uncommitted: .*/) })
  expect((await handRow(pane))[0]).toContain('the note lacks')
  await ownerTypes($)
  await w.clock.advance(0)
  expect(await handRow(pane)).toEqual(['▲ hand off now, before phase 3'])
})
for (const [name, why, run] of [
  ['a failed turn', 'the turn failed. Press Hand off again.', ($: any, w: World) => noteTurn($, w, { reason: 'error', answer: '' })],
  ['an Escape', 'the turn was interrupted. Press Hand off again.', ($: any, w: World) => noteTurn($, w, { reason: 'aborted', answer: '' })],
  ['your own prompt', 'you typed a prompt. Press Hand off again.', ($: any, w: World) => noteTurn($, w, { act: () => ownerTypes($, 'and the tests?') })],
  ['your prompt once the note is written', 'you typed a prompt. Press Hand off again.', async ($: any, w: World) => {
    await says($, w, 'busy')
    await mainStep($)
    await notes($, w)
    await turnEnd($, { ...TURN, answer: READY })
    await ownerTypes($)
    await says($, w, 'idle')
    await w.clock.advance(SETTLE)
  }],
  ['an answer that asks you something', 'it asks you something: answer, then press Hand off again.', ($: any, w: World) => noteTurn($, w, { answer: asks.replace('x/handoff.md', NOTE) })],
  ['a turn that named the note and then failed', 'the turn failed. Press Hand off again.', ($: any, w: World) => noteTurn($, w, { reason: 'error' })],
  ['a turn that named the note and was then interrupted', 'the turn was interrupted. Press Hand off again.', ($: any, w: World) => noteTurn($, w, { reason: 'aborted' })],
  ['no note', 'no note was written. Press Hand off again.', ($: any, w: World) => turn($, w, 'There is nothing to hand off.')],
  ['Git that cannot be read', 'Git cannot be read here. Run git status here, mend what it says, then press again.', ($: any, w: World) => noteTurn($, w, { act: () => void (w.status = { unknown: 'later' }) })],
  ['a HEAD that another program holds', 'Git cannot be read here. Run git status here, mend what it says, then press again.', ($: any, w: World) => noteTurn($, w, { act: () => void (w.detect = detect({ branch: null, revision: null })) })],
] as [string, string, ($: any, w: World) => Promise<unknown>][]) {
  test(`hand off: ${name} clears nothing and says why`, async ($, on) => {
    const { w, pane } = await attended($, on)
    await presses($, w)
    await run($, w)
    await w.clock.advance(10_000)
    expect([w.clears, w.logs, prompts(w).length, await handRow(pane), await handButtons(pane)]).toEqual([0, [`not handed off: ${why}`], 1, ['▲ hand off now, before phase 3'], ['Hand off']])
    // Nothing of that press is left: the next one goes through.
    Object.assign(w, { status: CLEAN, detect: detect() })
    expect(await presses($, w)).toBe(HAND_SAID)
    expect(prompts(w).at(-1)).toBe(PRESS(D1))
    await noteTurn($, w)
    expect([w.clears, prompts(w).at(-1)]).toEqual([1, ROW])
  })
}

test('hand off: the stop command while the note is written ends that press: the note stays, and nothing is cleared', async ($, on) => {
  const { w, pane } = await attended($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT } })
  await presses($, w)
  expect(await answered($, 'stop')).toBe('Hand off stopped: this conversation is not cleared.')
  await noteTurn($, w)
  expect([w.clears, prompts(w).length, w.logs]).toEqual([0, 1, []])
  // The next one is a press like any other.
  expect(await answered($, 'stop')).toBe('No auto run and no landing is on here. There is nothing to stop.')
  await pane.press({ key: 'run-ask' })
  expect(w.logs.filter(line => line.includes('a handoff is being written'))).toEqual([])
})

test('hand off: a Dismiss in the second after the press takes the stopped run away and leaves the press: the note is asked for, and the conversation is cleared after it', async ($, on) => {
  const { w, pane } = await attended($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT } })
  setRuns(w, { '/repo': { ...OLD_RUN, plan: D1, stampedAt: w.clock.now() } })
  await w.clock.advance(SETTLE)
  await answered($, 'handoff')
  await pane.press({ key: 'run-dismiss' })
  await w.clock.advance(SETTLE)
  expect([w.logs, record(w), w.prompts]).toEqual([['Auto run dismissed.'], null, [{ text: PRESS(D1), asUser: true }]])
  await noteTurn($, w)
  expect([w.clears, prompts(w).at(-1)]).toEqual([1, ROW])
})

test('hand off: while the note is written e and a and the commands start nothing, and say so', async ($, on) => {
  const { w, pane } = await attended($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT } })
  await presses($, w)
  const WRITING = 'a handoff is being written. Wait for it, or stop it with /dforge:cockpit stop.'
  expect(await answered($, 'handoff')).toBe('A handoff is being written. Wait for it, or stop it with /dforge:cockpit stop.')
  expect(await answered($, 'resume')).toBe(`Not resumed: ${WRITING}`)
  const NO_RUN = `Auto run not started: ${WRITING}`
  for (const args of ['run', `run ${D1}`]) expect(await answered($, args)).toBe(NO_RUN)
  await pane.press({ key: 'resume' })
  await pane.press({ key: 'run-ask' })
  await w.clock.advance(SETTLE)
  expect([w.logs, w.clears, prompts(w).length]).toEqual([[`not resumed: ${WRITING}`, NO_RUN], 0, 1])
  await noteTurn($, w)
  expect([w.clears, prompts(w).at(-1)]).toEqual([1, ROW])
})

for (const [name, why, act] of [
  ['text typed meanwhile', 'the input holds text you have not sent. Send or clear it, then press again.', (_: any, w: World) => void (w.draft = 'and then')],
  ['an agent still running', 'Map the code still runs. Press again once it has ended.', async ($: any, w: World) => {
    w.agents = [{ id: 'a1', status: 'running' }]
    await spawns($, w, 'a1', 'Map the code')
  }],
  ['a dialog', 'a dialog is open: answer it first.', (_: any, w: World) => void (w.doing = { status: 'waiting', waitingFor: 'dialog' })],
  ['an auto run', `the auto run of "${CSV}" is on. Stop it first.`, (_: any, w: World) => setRuns(w, { '/repo': { ...LIVE_THERE, plan: D1, stampedAt: w.clock.now() + DAY } })],
] as [string, string, ($: any, w: World) => unknown][]) {
  test(`hand off: refused, ${name} once the note is written`, async ($, on) => {
    const { w, pane } = await attended($, on)
    await presses($, w)
    await says($, w, 'busy')
    await mainStep($)
    await notes($, w)
    await turnEnd($, { ...TURN, answer: READY })
    await says($, w, 'idle')
    await act($, w)
    await w.clock.advance(SETTLE)
    expect([w.clears, w.logs, claims(w), (await handRow(pane))[0]]).toEqual([0, [`not handed off: ${why}`], [], '▲ hand off now, before phase 3'])
  })
}

test('hand off: refused at the press, a conversation in which nothing was said, and none once something was (B3.420)', async ($, on) => {
  const w = world(on, { files: {}, tokens: undefined, limits: [] })
  await opened($)
  expect(await presses($, w)).toBe('Not handed off: nothing has been said here yet. There is nothing to hand off: say what to do.')
  expect([w.prompts, w.clears]).toEqual([[], 0])
  w.tokens = 40_000
  await turnEnd($, TURN)
  expect(await presses($, w)).toBe('The session writes its note, then goes on from it in a cleared conversation.')
})

test('hand off: refused, a claim of the note by another session', async ($, on) => {
  const { w } = await attended($, on)
  await presses($, w)
  await noteTurn($, w, { act: () => {
    const file = `${CLAIMS}/${claimName(`/repo/${NOTE}`, w.files[`/repo/${NOTE}`]!.text)}`
    w.files[file] = { text: JSON.stringify({ session: '4f2a9c', at: NOW }), mtimeMs: w.clock.now() }
  } })
  expect([w.clears, w.logs.map(text => text.replace(/\d\d:\d\d/, 'then')), claims(w)]).toEqual([0, ['not handed off: session 4f2a… took this note at then. Press again to take it all the same.'], ['4f2a9c']])
})

test('hand off: refused, a conversation that will not clear', async ($, on) => {
  const { w } = await attended($, on)
  await presses($, w)
  await noteTurn($, w, { act: () => void (w.failClears = 2) })
  await w.clock.advance(5000)
  expect([w.clears, w.logs]).toEqual([0, ['not handed off: the conversation could not be cleared. Type /clear, then press Resume.']])
})

for (const [name, why, act] of REFUSALS.filter(([name]) => ['a dialog', 'a turn', 'an agent', 'unsent text', 'a run that is on elsewhere'].includes(name)).map(([name, why, , act]) => [name, why, act] as const)) {
  test(`hand off: refused at the press, ${name}`, async ($, on) => {
    const { w } = await attended($, on)
    await act?.($, w)
    expect(await presses($, w)).toBe(`Not handed off: ${why}`)
    expect([w.clears, w.prompts]).toEqual([0, []])
  })
}

test('hand off: refused, what comes between the press and the prompt: your words in the box, and a turn that begins', async ($, on) => {
  const { w } = await attended($, on)
  await answered($, 'handoff')
  w.draft = 'and then'
  await w.clock.advance(SETTLE)
  w.draft = ''
  await answered($, 'handoff')
  await mainStep($)
  await w.clock.advance(SETTLE)
  expect([w.prompts, w.logs]).toEqual([[], ['not handed off: the input holds text you have not sent. Send or clear it, then press again.', 'not handed off: this session is still working. Press again once its turn is over.']])
})

test('hand off: waits for what is stopped: a command is stopped or kept, and the conversation cleared after that', async ($, on) => {
  const { w } = await attended($, on)
  await starts($, w, GATE)
  await starts($, w, DEV)
  await leaves($, w, [GATE, DEV])
  await turnEnd($, { ...TURN, answer: 'Both run.' })
  // A command that runs stands in no press's way.
  expect(await presses($, w)).toBe(HAND_SAID)
  await says($, w, 'busy')
  await mainStep($)
  await starts($, w, GATE)
  await starts($, w, DEV)
  await notes($, w)
  const [list] = await heldTurn($, w, [GATE, DEV], 'The note is written.', 'Stays: b1 — it waits for CI')
  expect([list?.startsWith(listOf('b1 · Run the gate', 'b2 · Serve the app')), w.killed, w.clears, prompts(w).at(-1)]).toEqual([true, ['b2'], 1, ROW])
})

test("hand off: waits for what is stopped: an agent's command wakes its turn in the old conversation, never the new one", async ($, on) => {
  const { w, pane } = await attended($, on)
  await presses($, w)
  await says($, w, 'busy')
  await mainStep($)
  await starts($, w, GATE, 'a9')
  await notes($, w)
  await heldTurn($, w, [GATE], READY, 'It is not needed.')
  expect([w.killed, w.clears, await handRow(pane)]).toEqual([['b1'], 0, ['⏳ the session writes its note']])
  await says($, w, 'busy')
  await mainStep($)
  await w.clock.advance(20_000)
  expect(w.clears).toBe(0)
  await turnEnd($, { ...TURN, answer: 'The agent has ended. Anything else?' })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  expect([w.clears, prompts(w).at(-1), w.logs.filter(text => text.startsWith('not'))]).toEqual([1, ROW, []])
})

test('hand off: no budget word in the turn of the press, and the questions before it are the note\'s', async ($, on) => {
  const { w } = await attended($, on, { tokens: 100_000 })
  await turn($, w, 'Comma or semicolon?')
  await presses($, w)
  w.tokens = 560_000
  await noteTurn($, w)
  expect([w.said(), w.clears, prompts(w).at(-1)]).toEqual([[], 1, ROW])
})

for (const [name, key, at, given, act] of [
  ['on a plan', 'O1', 0, { files: { [D1]: HALF_BUILT } }],
  ['past the second line', 'O1', 1, { files: { [D1]: HALF_BUILT }, tokens: 610_000 }],
  ['before Verify', 'O2', 0, { files: { [D1]: HALF_BUILT } }, async (_: any, w: World) => put(w, D1, BUILT(PLAN_TEXT), NOW + 9)],
  ['in Verify', 'O2', 1, { files: { [D1]: HALF_BUILT } }, ($: any, w: World) => usesSkill($, 'dforge:verifying').then(() => put(w, D1, BUILT(PLAN_TEXT), NOW + 9))],
  ['in Verify, begun with every phase built and its skill only read (G3.384)', 'O2', 1, { files: { [D1]: BUILT(PLAN_TEXT) } }],
  ['on no plan', 'O3', 0, { plan: null }, async ($: any, w: World) => {
    w.usage = cachedBy(95)
    await mainStep($)
  }],
  ['its note being written', 'O4', 0, {}, ($: any, w: World) => presses($, w)],
] as [string, string, number, Given & { plan?: string | null }, (($: any, w: World) => Promise<unknown>)?][]) {
  test(`hand off: ${key} in an attended terminal: ${name}`, async ($, on) => {
    const { w, pane } = await attended($, on, given)
    await pane.unmount()
    await act?.($, w)
    await w.clock.advance(1000)
    await expectState($, 'terminal', key, cards => [cards[at]])
  })
}
