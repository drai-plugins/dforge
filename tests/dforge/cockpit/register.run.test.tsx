import { expect, test } from 'claude-code/testing'
import { NUDGE, waitingNudge } from './run.mjs'
import type { World, Given } from './register.fixture'
import {
  BAND, CSV_PIECE, lineAlone, NOW, FOLDER, PLAN_TEXT, NOTE_TEXT, REPORT_TEXT, BUILT, CLOSED, UNMARKED, OTHER, D1, NOTE, REPORT, SECOND, status, CLEAN, world,
  START, TURN, STEP, stepTurn, sessionStart, turnEnd, run, PANE, SURFACES, runsIn, words, CARD_KEYS, itemRowsOf, rowText, headline, label, place, opened,
  expectState, start, HOUR, LONG, passes, spawns, uses, ends, background, described, leaves, shownTitle, past, remindOwn, GOES_ON, CSV, stepNo, mainStep,
  called, taskEnds, MINUTE, wakeUps, awayWords, usesSkill, working, endsWith, opens, DONE, shell, ROW, GO_ON_LINE, ROOT_NOTE, OTHER_NOTE, writtenAt,
  writesNote, shellWrites, ownerTypes, handsOff, turnSays, FIRST_PROMPT, NEXT_PROMPT, OWNERS, READY, QUESTION, record, prompts, SETTLE, runSession, says,
  turn, builds, picks, isSentBack, started, answered, asked, SHELL, turnWith, WATCH, CI, clockOf, WAITS, fullAt, failsWith, WAIT_LINE, named, withChoices,
  MIDWAY, RUN, paneOf, withRun, stands, put, buttonsOf, sends, WAY, closedSession, next, changes, starts, reports, uncommitted, commits, attended, notes,
  signed, without, asks, told, set_stepNo, set_writtenAt, setOptions, SETTINGS, setRuns, setPicked, KEEPS_FETCH, eachSecond, optionsSet, startsWriting, writes,
  presses, oldRunSession, settles,
} from './register.fixture'


for (const surface of SURFACES) {
  test(`G1, G3 on ${surface}: two agents running beside five that ended, then all seven ended, then folded`, async ($, on) => {
    const w = world(on, { startedAt: NOW - 3_600_000 })
    await start($, surface)
    for (const [id, type, input, output] of [['a', 'general-purpose', 1_300_000, 20_000], ['b', 'general-purpose', 500_000, 11_000], ['c', 'general-purpose', 500_000, 10_000], ['d', 'Explore', 400_000, 5_000], ['e', 'Explore', 240_000, 4_000]] as const) {
      await spawns($, w, id, 'Past', type)
      await uses($, w, id, input, output)
      await ends($, w, id)
    }
    await spawns($, w, 'f', 'Review the plan through every lens', 'judge-fable')
    await uses($, w, 'f', 1_200_000, 18_000)
    await w.clock.advance(120_000)
    await spawns($, w, 'g', 'Build phase 3', 'general-purpose')
    await w.clock.advance(60_000)
    await expectState($, surface, 'G1')
    await ends($, w, 'f')
    await ends($, w, 'g', 'aborted')
    w.agents = []
    await expectState($, surface, 'G3', cards => cards.slice(0, 1))
    setOptions(w, { collapsed: ['agents'] })
    await start($, surface)
    await expectState($, surface, 'G3', cards => cards.slice(1))
  })

  test(`W1 on ${surface}: waiting for a shell in the background, with every card folded`, async ($, on) => {
    const w = world(on, { files: { [D1]: PLAN_TEXT, [SECOND]: OTHER('Other plan') } })
    setOptions(w, { collapsed: [...CARD_KEYS] })
    await start($, surface)
    await leaves($, w, [described('b1', 'Run every suite')])
    await w.clock.advance(200_000)
    await expectState($, surface, 'X10', cards => cards.slice(0, 1))
    // It opens by its title, as every card does.
    const pane = await $.ui.mount({ ...PANE(56), surface })
    await pane.press({ key: 'shells-title' })
    expect(optionsSet(w).collapsed).toEqual(CARD_KEYS.filter(key => key !== 'shells'))
    await pane.unmount()
    await expectState($, surface, 'W1')
  })

  test(`X10 on ${surface}: waiting for an agent alone, folded and with Agents hidden, its title then without a press`, async ($, on) => {
    const w = world(on)
    setOptions(w, { collapsed: ['agents'] })
    await start($, surface)
    await called($, w, { 'general-purpose': 3, 'judge-fable': 1, Explore: 2 })
    await spawns($, w, 'a', 'Build phase 3', 'general-purpose')
    await passes(w, 62 * 60_000)
    await expectState($, surface, 'X10', cards => cards.slice(1, 2))
    // Folded though its owner left it open: what is hidden shows no more than its headline.
    setOptions(w, { hidden: ['agents'], collapsed: [] })
    const pane = await $.ui.mount({ ...PANE(56), surface })
    await w.clock.advance(1000)
    const agents = async () => [await headline(pane, 'agents'), await rowText(pane, 'agents'), (await pane.find({ key: 'agents-title' }))?.text, await label(pane, 'agents-title')]
    expect(await agents()).toEqual(['Build phase 3 · 1h02m', [], surface === 'desktop' ? '►🤖 Agents' : '▸ 🤖 Agents', undefined])
    // Hidden it is again once none runs.
    await ends($, w, 'a')
    w.agents = []
    await w.clock.advance(1000)
    expect(await pane.find({ key: 'agents' })).toBeUndefined()
  })

  test(`W2 on ${surface}: waiting for two agents and a shell`, async ($, on) => {
    const w = world(on, { files: { [D1]: PLAN_TEXT, [SECOND]: OTHER('Other plan') } })
    await start($, surface)
    await called($, w, { 'general-purpose': 2, 'judge-fable': 1, Explore: 2 })
    await spawns($, w, 'a', 'Build phase 3', 'general-purpose')
    await w.clock.advance(5000)
    await spawns($, w, 'b', 'Build phase 4', 'general-purpose')
    await passes(w, 315_000)
    await $.tool.run({ tool: 'Bash', tool_use_id: 'u2', command: 'b1', run_in_background: true } as any)
    await w.clock.advance(5000)
    await leaves($, w, [{ id: 'a', type: 'subagent', status: 'running', description: 'Build phase 3' }, background('b1', 'npm run build')])
    await w.clock.advance(40_000)
    await expectState($, surface, 'W2')
  })

  test(`W4 on ${surface}: woken once to keep the cache`, LONG, async ($, on) => {
    const w = world(on, { ttl: '1h', isPlaced: false, files: { [D1]: PLAN_TEXT, [SECOND]: OTHER('Other plan') } })
    await start($, surface, true)
    const work = [described('b1', 'Run every suite')]
    await leaves($, w, work)
    await passes(w, 50 * 60_000)
    await leaves($, w, work)
    await passes(w, 12 * 60_000 - 1000)
    w.isPlaced = true
    await passes(w, 1000)
    await expectState($, surface, 'W4')
  })

  test(`W6 on ${surface}: woken once for an agent alone: it stands in Agents then`, LONG, async ($, on) => {
    const w = world(on, { ttl: '1h', isPlaced: false, files: { [D1]: PLAN_TEXT, [SECOND]: OTHER('Other plan') } })
    await start($, surface, true)
    const work = [{ id: 'a', type: 'subagent', status: 'running', description: 'Build phase 3' }]
    await called($, w, { 'general-purpose': 3, 'judge-fable': 1, Explore: 2 })
    await spawns($, w, 'a', 'Build phase 3', 'general-purpose')
    await leaves($, w, work)
    await passes(w, 50 * 60_000)
    await leaves($, w, work)
    await passes(w, 12 * 60_000 - 1000)
    w.isPlaced = true
    await passes(w, 1000)
    await expectState($, surface, 'W6')
  })

  test(`W5 on ${surface}: woken three times for an agent and a shell`, LONG, async ($, on) => {
    const w = world(on, { ttl: '1h', isPlaced: false, files: { [D1]: PLAN_TEXT, [SECOND]: OTHER('Other plan') } })
    await start($, surface, true)
    const agent = { id: 'a', type: 'subagent', status: 'running', description: 'Build phase 3' }
    await called($, w, { 'general-purpose': 3, 'judge-fable': 1, Explore: 2 })
    await spawns($, w, 'a', 'Build phase 3', 'general-purpose')
    await leaves($, w, [agent])
    // The agent starts the shell: no turn of the session's own.
    await passes(w, 28 * 60_000)
    await $.tool.run({ tool: 'Bash', tool_use_id: 'u2', command: 'b1', run_in_background: true, agentId: 'a' } as any)
    for (const minutes of [22, 50, 50]) {
      await passes(w, minutes * 60_000)
      await leaves($, w, [agent, background('b1', 'npm run dev')])
    }
    await passes(w, 10 * 60_000 - 1000)
    w.isPlaced = true
    await passes(w, 1000)
    await expectState($, surface, 'W5')
  })
}

for (const order of ['the older one ends last', 'the older one ends first'] as const) {
  test(`of two readings of the folder the newer one stays: ${order}`, async ($, on) => {
    const w = world(on, { status: CLEAN })
    const pane = await opened($)
    const releases: (() => void)[] = []
    w.holdRead = path => (path.endsWith(D1) ? new Promise(resolve => releases.push(resolve)) : undefined)
    const titled = (title: string, mtimeMs: number) => (w.files[`/repo/${D1}`] = { text: PLAN_TEXT.replace(/^# .*/, `# ${title}`), mtimeMs })
    titled('Older title', NOW + 1000)
    await w.clock.advance(1000)
    titled('Newer title', NOW + 2000)
    await w.clock.advance(3000)
    // One reading a listing: the ticks in between do not start it again.
    expect(releases.length).toBe(2)
    w.holdRead = null
    for (const release of order === 'the older one ends last' ? releases.reverse() : releases) {
      release()
      await w.clock.advance(0)
    }
    expect((await rowText(pane, 'plans'))[0]).toBe('Newer title')
    await w.clock.advance(60_000)
    expect((await rowText(pane, 'plans'))[0]).toBe('Newer title')
  })
}

const OWN_BRANCH = 'dforge/2026-12-10-export-csv'
test("start: a plan begun on its own branch, whose copy here was committed before that, is refused with the branch's name", async ($, on) => {
  const w = await closedSession($, on, { files: { [D1]: UNMARKED } })
  // A packed branch has no file of its own.
  put(w, '/repo/.git/packed-refs', `# pack-refs\nabc refs/heads/${OWN_BRANCH}\nabd refs/heads/main\n`)
  const refused = `Auto run not started: Built on ${OWN_BRANCH}. Switch to that branch, then start it.`
  expect(await answered($, `run ${D1}`)).toBe(refused)
  put(w, '/repo/.git/packed-refs', '# pack-refs\n', w.clock.now() + 1)
  put(w, `/repo/.git/refs/heads/${OWN_BRANCH}`, 'x\n')
  expect(await answered($, `run ${D1}`)).toBe(refused)
  expect(w.clears).toBe(0)
})
test("start: a plan begun on a branch with a standard name is known by Git's record of it, and only by the record for that very plan (D3.346)", async ($, on) => {
  const w = await closedSession($, on, { files: { [D1]: UNMARKED } })
  const piece = '2026-12-10-export-csv'
  put(w, '/repo/.git/packed-refs', '# pack-refs\nabc refs/heads/feat/csv\nabd refs/heads/main\n')
  const config = signed(w, { 'feat/csv': piece })
  const refused = 'Auto run not started: Built on feat/csv. Switch to that branch, then start it.'
  expect(await answered($, `run ${D1}`)).toBe(refused)
  put(w, '/repo/.git/packed-refs', '# pack-refs\n', w.clock.now() + 1)
  put(w, '/repo/.git/refs/heads/feat/csv', 'x\n')
  expect(await answered($, `run ${D1}`)).toBe(refused)
  expect([w.clears, w.files['/repo/.git/config']!.text]).toEqual([0, config])
  // The record that Git leaves behind when the branch goes another way than by `git branch -d`, and one of another plan's.
  delete w.files['/repo/.git/refs/heads/feat/csv']
  expect(await answered($, `run ${D1}`)).toBe('Cockpit opened.')
})
test("start: a branch on record for another plan, or for none, keeps no plan from its start", async ($, on) => {
  const w = await closedSession($, on, { files: { [D1]: UNMARKED } })
  signed(w, { 'feat/other': '2026-12-11-other' })
  for (const branch of ['feat/other', 'feat/2026-12-10-export-csv', 'feat/export-csv']) put(w, `/repo/.git/refs/heads/${branch}`, 'x\n')
  expect(await answered($, `run ${D1}`)).toBe('Cockpit opened.')
})
test("start: a branch whose name only begins like the plan's is none of its own", async ($, on) => {
  const w = await closedSession($, on, { files: { [D1]: UNMARKED } })
  put(w, '/repo/.git/packed-refs', `# pack-refs\nabc refs/heads/${OWN_BRANCH}-2\n`)
  expect(await answered($, `run ${D1}`)).toBe('Cockpit opened.')
})

test('a repository read that never answers does not hold the Plans card', async ($, on) => {
  const w = world(on, { status: CLEAN })
  const pane = await opened($)
  w.hold = new Promise(() => {})
  await w.clock.advance(6000)
  w.files[`/repo/${D1}`] = { text: PLAN_TEXT.replace(/^# .*/, '# A new title'), mtimeMs: NOW + 1000 }
  await w.clock.advance(2000)
  expect((await rowText(pane, 'plans'))[0]).toBe('A new title')
})

test('a turn\'s end and a session\'s start answer while the repository is still being read', async ($, on) => {
  const w = world(on)
  let release = () => {}
  w.hold = new Promise<void>(resolve => {
    release = resolve
  })
  const pane = await $.ui.mount({ ...PANE(), surface: 'terminal' })
  const isDone = async (work: Promise<unknown>) => {
    let done = false
    void work.then(() => (done = true))
    for (let i = 0; i < 200 && !done; i += 1) await pane.find({ key: 'header' })
    return done
  }
  // How the terminal stands is known, as after a clear: the start opens the pane by itself.
  await $.ui.render(BAND())
  const started = $.session.start(START)
  const hasStarted = await isDone(started)
  const reading = w.clock.advance(0)
  for (let i = 0; i < 200 && w.vcsPaths.length === 0; i += 1) await pane.find({ key: 'header' })
  const ended = $.turn.complete(TURN)
  const hasEnded = await isDone(ended)
  // Asked while the read was held; let everything go before judging, so a failure leaves nothing behind.
  const asked = w.vcsPaths.length
  w.hold = null
  release()
  await Promise.all([started, ended, reading])
  await w.clock.advance(0)
  expect({ hasStarted, asked, hasEnded }).toEqual({ hasStarted: true, asked: 1, hasEnded: true })
  expect([await label(pane, 'repo-title'), (await rowText(pane, 'repo'))[0]]).toEqual(['▾ acme/orders', '🌿 feat/export-csv  ↑3 ahead  ↓5 behind'])
})

test('a request does not wait for what the cockpit does beside it', async ($, on) => {
  const w = world(on, { tokens: 560_000 })
  await sessionStart($, START)
  await mainStep($)
  expect(w.saidAtRequest).toEqual([0])
  expect(w.said().length).toBe(1)
})

test('the cockpit writes no file but the settings at a press and, with the project, the last fetch, and runs no process but git branch --list', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  await pane.press({ key: 'pane-refresh' })
  await pane.press({ key: 'plans-title' })
  await pane.press({ key: 'pane-settings' })
  await pane.press({ key: 'budget-lower' })
  await pane.press({ key: 'settings-back' })
  await w.clock.advance(65_000)
  await stepTurn($, STEP)
  await turnEnd($, TURN)
  await $.command.run(run())
  // The last one: when it told the session of the budget.
  expect(w.calls.filter(call => call.startsWith('write ') || (call.startsWith('process ') && !call.startsWith('process git branch --list ')))).toEqual([...KEEPS_FETCH, `write ${SETTINGS}`, `write ${SETTINGS}`, KEEPS_FETCH[1]])
})

test('prompt: a turn that wrote a note and names it, not ending with the prompt, gets it as a row; one that does not name it hands nothing off', async ($, on) => {
  const answers: [string, number][] = [['Phase 2 is committed and the note is written.', 0], [`Handoff ready: ${NOTE}`, 1], [`\`${ROW}\`\n\nLaunch it the same way as before.`, 2], ['', 2], [`Handoff ready: C:\\repo\\${NOTE.replace(/\//g, '\\')}`, 3]]
  const w = await handsOff($, on)
  for (const [answer, n] of answers) {
    await writesNote($, w)
    await turnSays($, answer)
    expect({ answer, rows: w.said() }).toEqual({ answer, rows: Array.from({ length: n }, () => ROW) })
    await ownerTypes($)
    await w.clock.advance(MINUTE)
    await mainStep($)
  }
})

test('prompt: beside a run that its owner stopped the line under a hand-off names Go on, and what Resume does instead (G3.392)', async ($, on) => {
  const w = await started($, on)
  await answered($, 'stop')
  await w.clock.advance(SETTLE)
  const before = w.said().length
  await ownerTypes($)
  await writesNote($, w)
  await turnSays($, READY)
  expect(w.said().slice(before)).toEqual(['Go on: Go on in the cockpit, or /dforge:cockpit run, builds on alone to the end. Resume builds one session with you.'])
})

test('prompt: no prompt row when the answer ends with the prompt, in backticks or a fence: one line says that Resume exists', async ($, on) => {
  const w = await handsOff($, on)
  await writesNote($, w)
  await turnSays($, READY)
  await turnSays($, `Built.\n\n\`\`\`\nContinue from ${NOTE}: phase 3.\n\`\`\``)
  expect(w.said()).toEqual([GO_ON_LINE, GO_ON_LINE])
})

test('prompt: written with a shell or an edit, and a HANDOFF.md at the root; an interrupted turn names none', async ($, on) => {
  const w = await handsOff($, on)
  await writesNote($, w, NOTE, { tool: 'Bash', command: `cat > "$PLAN.handoff.md" <<'E'\n…\nE`, timeout: 1000 })
  await turnSays($, '', { reason: 'aborted', isAborted: true })
  expect(w.said()).toEqual([])
  await mainStep($)
  await turnSays($, `Handed off: ${NOTE}.`)
  expect(w.said()).toEqual([ROW])
  await ownerTypes($)
  await w.clock.advance(MINUTE)
  await writesNote($, w, ROOT_NOTE, { tool: 'Edit', file_path: 'C:\\repo\\HANDOFF.md', old_string: 'a', new_string: 'b' })
  await turnSays($, 'Handed off: C:\\repo\\HANDOFF.md.')
  expect(w.said().at(-1)).toBe('Continue from /repo/HANDOFF.md: Phase 3: write the streaming writer test.')
})

test('prompt: none for a note that was only read, that another session wrote, or that the turn deleted', async ($, on) => {
  const w = await handsOff($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT } })
  await $.tool.call({ tool: 'Bash', tool_use_id: 'r1', command: `cat ${NOTE}`, timeout: 1000 })
  await turnSays($, 'I read it.')
  w.files[`/repo/${OTHER_NOTE}`] = { text: NOTE_TEXT, mtimeMs: w.clock.now() }
  await ownerTypes($)
  await w.clock.advance(MINUTE)
  w.files[`/repo/${OTHER_NOTE}`] = { text: NOTE_TEXT, mtimeMs: w.clock.now() }
  await turnSays($, 'Another session wrote one.')
  await writesNote($, w)
  delete w.files[`/repo/${NOTE}`]
  delete w.files[`/repo/${OTHER_NOTE}`]
  await turnSays($, 'The report is written, so the note is gone.')
  expect(w.said()).toEqual([])
})

test('prompt: none when this session only read or deleted its note while another session wrote one', async ($, on) => {
  const w = await handsOff($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT } })
  const others = () => { w.files[`/repo/${OTHER_NOTE}`] = { text: NOTE_TEXT, mtimeMs: w.clock.now() } }
  await ownerTypes($)
  await w.clock.advance(MINUTE)
  await $.tool.call({ tool: 'Bash', tool_use_id: 'r1', command: `ls docs/dforge/plans/*.handoff.md; cat ${NOTE}`, timeout: 1000 })
  others()
  await turnSays($, 'I read it.')
  await ownerTypes($)
  await w.clock.advance(MINUTE)
  await $.tool.call({ tool: 'Bash', tool_use_id: 'r2', command: 'ls docs/dforge/plans/*.handoff.md', timeout: 1000 })
  others()
  await turnSays($, 'Two notes are there.')
  await writesNote($, w)
  others()
  delete w.files[`/repo/${NOTE}`]
  await turnSays($, 'The report is written, so the note is gone.')
  expect(w.said()).toEqual([])
})

test('prompt: a name that a variable begins, or that begins a line, is the note it ends', async ($, on) => {
  const w = await handsOff($, on)
  const rows: string[] = []
  const name = NOTE.split('/').pop()!
  for (const command of ['cat > "${P}.handoff.md"', `cat > "docs/$DAY${name.slice(10)}"`, "Set-Content ($plan + '.handoff.md')", `cat > "$DAY"${name.slice(10)}`, `cd docs/dforge/plans && cat > \\\n${name}`, `cat HANDOFF.md ${OTHER_NOTE}; cat > "$P.handoff.md"`]) {
    await writesNote($, w, NOTE, { tool: 'Bash', command, description: 'Write the handoff.md note', timeout: 1000 })
    await turnSays($, `Handed off: ${NOTE}.`)
    rows.push(ROW)
    expect({ command, rows: w.said() }).toEqual({ command, rows })
    await ownerTypes($)
    await w.clock.advance(MINUTE)
    await mainStep($)
  }
})

test('prompt: of two new notes, the one this session named', async ($, on) => {
  const w = await handsOff($, on)
  await writesNote($, w)
  await w.clock.advance(MINUTE)
  w.files[`/repo/${OTHER_NOTE}`] = { text: NOTE_TEXT, mtimeMs: w.clock.now() }
  await turnSays($, `Handed off: ${NOTE}.`)
  expect(w.said()).toEqual([ROW])
})

test('prompt: none but the line of Resume after an answer that ended with the prompt, nor in the turns after it', async ($, on) => {
  const w = await handsOff($, on)
  await writesNote($, w)
  await turnSays($, READY)
  await $.prompt.submit({ text: 'a task ended', origin: { kind: 'task-notification' } } as any)
  await mainStep($)
  await turnSays($, 'The CI run is green.')
  expect(w.said()).toEqual([GO_ON_LINE])
  await ownerTypes($)
  await mainStep($)
  await turnSays($, 'Here is the answer.')
  expect(w.said()).toEqual([GO_ON_LINE])
})

test('prompt: what the owner types while the turn still runs does not take its row away', async ($, on) => {
  const w = await handsOff($, on)
  await writesNote($, w)
  await w.clock.advance(1000)
  await ownerTypes($, 'and be quick')
  await turnSays($, `Handed off: ${NOTE}.`)
  expect(w.said()).toEqual([ROW])
  await mainStep($)
  await turnSays($, 'Quick enough?')
  expect(w.said()).toEqual([ROW])
})

for (const skill of [true, false]) {
  const how = skill ? 'with a dforge skill used' : 'with none used'
  test(`prompt: no row under an answer that asks, nor in a later turn while the question stands, ${how}`, async ($, on) => {
    const w = await handsOff($, on)
    if (skill) await usesSkill($)
    await writesNote($, w)
    await w.clock.advance(1000)
    await turnSays($, 'The note is written. Do you approve the layout now, or shall I change it?')
    // A wake-up's turn and that of a task that ended.
    for (const answer of ['It still runs.', 'The CI run is green.']) {
      await w.clock.advance(MINUTE)
      await mainStep($)
      await turnSays($, answer)
    }
    expect(w.said()).toEqual([])
    // A turn that writes the note later hands off.
    await mainStep($)
    await writesNote($, w)
    await turnSays($, `Handed off: ${NOTE}.`)
    expect(w.said()).toEqual([ROW])
  })
}

test('prompt: the owner\'s answer in a dialog answers what stood open', async ($, on) => {
  const w = await handsOff($, on)
  await writesNote($, w)
  await w.clock.advance(1000)
  await turnSays($, 'Comma or semicolon?')
  expect(w.said()).toEqual([])
  await opens($, w)
  w.answer({ answers: { x: 'Comma' } })
  await w.clock.advance(0)
  await turnSays($, `Noted for the next session in ${NOTE}.`)
  expect(w.said()).toEqual([ROW])
})

test('prompt: the handoff of an owner who is away shows it once, though its answer asks', LONG, async ($, on) => {
  const w = await handsOff($, on, { ttl: '1h', life: 15 })
  await usesSkill($)
  await endsWith($, 'Comma or semicolon?')
  await w.clock.advance(5 * MINUTE)
  expect(wakeUps(w)).toEqual([awayWords(5)])
  await mainStep($)
  await writesNote($, w)
  await w.clock.advance(1000)
  await turnSays($, `Handed off: ${NOTE}. The question is still open: comma or semicolon?`)
  expect(w.said()).toEqual([ROW])
  await mainStep($)
  await turnSays($, 'The CI run is green. Shall I go on?')
  expect(w.said()).toEqual([ROW])
})

test('prompt: a stopped auto run whose last line asks shows it', async ($, on) => {
  const w = await started($, on, { shellAnswer: DONE })
  await shellWrites($, w)
  await turn($, w, 'Auto run stopped: which key is the right one?')
  // The stop's own row says how it goes on, in place of the Continue from row.
  expect([record(w).state, w.said()]).toEqual(['stopped', [WAY]])
})

test('prompt: a step of sixty words over three lines is in the row whole', async ($, on) => {
  const w = await handsOff($, on)
  const said = (from: number) => Array.from({ length: 20 }, (_, i) => `word${from + i}`).join(' ')
  await writesNote($, w)
  w.files[`/repo/${NOTE}`]!.text = NOTE_TEXT.replace('1. Phase 3: write the streaming writer test', `1. **${said(1)}**\n   ${said(21)}\n   ${said(41)}.\n2. Then rest.`)
  await turnSays($, `Handed off: ${NOTE}.`)
  expect(w.said()).toEqual([`Continue from /repo/${NOTE}: ${said(1)} ${said(21)} ${said(41)}.`])
})

test('prompt: none of the conversation before a clear', async ($, on) => {
  const w = await handsOff($, on)
  await writesNote($, w)
  await $.session.end({ reason: 'clear', sessionId: 's1', resume: { id: 's1' } } as any)
  await mainStep($)
  await turnSays($, 'Hello.')
  expect(w.said()).toEqual([])
})

test('prompt: in an auto run none for a hand-off, a nudge or a retry, one when the run stops', async ($, on) => {
  const w = await started($, on, { shellAnswer: DONE })
  await shellWrites($, w)
  await turn($, w, READY)
  expect([w.clears, w.said()]).toEqual([2, []])
  await shellWrites($, w)
  await turn($, w, 'Built.')
  expect([prompts(w).at(-1)!.startsWith('This is an auto run'), w.said()]).toEqual([true, []])
  await turn($, w, '', 'error')
  expect([record(w).state, w.said()]).toEqual(['running', []])
  await turn($, w, 'Auto run stopped: Phase 3 needs the key.')
  expect([record(w).state, w.said()]).toEqual(['stopped', [WAY]])
})

test('prompt: written here: not a note whose write failed or was refused, nor one the command names and leaves as it was', async ($, on) => {
  const w = await handsOff($, on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT } })
  const others = () => put(w, NOTE, NOTE_TEXT)
  for (const [what, answer, act] of [
    ['failed', { result: undefined, text: 'EACCES', isError: true }, () => {}],
    ['failed while another session wrote it', { result: undefined, text: 'EACCES', isError: true }, others],
    ['refused', { deny: 'no' }, () => {}],
  ] as [string, Record<string, unknown>, () => void][]) {
    w.writeAnswer = answer
    w.onRun = act
    await $.tool.call({ tool: 'Write', tool_use_id: `c${(set_stepNo(stepNo + 1))}`, file_path: `/repo/${NOTE}`, content: NOTE_TEXT }).catch(() => undefined)
    await turnSays($, `Handed off: ${NOTE}.`)
    expect([what, w.said()]).toEqual([what, []])
    await ownerTypes($)
    await w.clock.advance(MINUTE)
    await mainStep($)
  }
  // A note of the same name in another checkout: the one here is as it was.
  w.writeAnswer = { result: {} }
  await $.tool.call({ tool: 'Write', tool_use_id: `c${(set_stepNo(stepNo + 1))}`, file_path: `/other/${NOTE}`, content: NOTE_TEXT })
  await turnSays($, `Handed off: ${NOTE}.`)
  expect(w.said()).toEqual([])
  await mainStep($)
  await shellWrites($, w, () => {})
  // Another session writes it between this one's reading and its answer.
  others()
  await turnSays($, `Handed off: ${NOTE}.`)
  expect(w.said()).toEqual([])
})

test('prompt: written here: one that another session wrote anew since is theirs, and written here again it is ours', async ($, on) => {
  const w = await handsOff($, on)
  await writesNote($, w)
  put(w, NOTE, NOTE_TEXT, (set_writtenAt(writtenAt + 1)))
  await turnSays($, `Handed off: ${NOTE}.`)
  expect(w.said()).toEqual([])
  await mainStep($)
  await writesNote($, w, NOTE, { tool: 'Edit', file_path: `/repo/${NOTE}`, old_string: 'a', new_string: 'b' })
  await turnSays($, `Handed off: ${NOTE}.`)
  expect(w.said()).toEqual([ROW])
})

test('start question: Auto run starts the run once the turn is over, in a cleared conversation', async ($, on) => {
  const w = await runSession($, on, { status: { changes: [{ path: 'src/a.ts', state: 'modified' }, { path: D1, state: 'untracked' }], unpublished: 0 } })
  await picks($, w, 'Auto run')
  await w.clock.advance(SETTLE)
  expect(w.clears).toBe(0)
  await turn($, w, 'The cockpit starts it.')
  expect(w.clears).toBe(1)
  expect([prompts(w), w.prompts[0]!.asUser]).toEqual([[`${FIRST_PROMPT}\n${OWNERS}`], true])
  expect(record(w)).toMatchObject({ plan: D1, owner: 'n1', state: 'running', planned: 3, cap: 6, phasesDone: 0, head: 'a1b2c3d4e5f60718', ownerFiles: ['src/a.ts'] })
  expect(record(w).sessions.map((one: any) => one.id)).toEqual(['n1'])
  expect(w.line).toBe('dforge auto run · session 1 of 3')
})

test('start question: New session clears and submits the attended build, with no run', async ($, on) => {
  const w = await runSession($, on)
  await picks($, w, 'New session')
  await turn($, w, 'The cockpit starts it.')
  expect([w.clears, prompts(w), record(w), w.line]).toEqual([1, [`Build ${D1} (dforge:using-dforge).`], null, undefined])
})

test('start question: This session, words typed by hand, a timeout and another question start nothing', async ($, on) => {
  const w = await runSession($, on)
  const cases: [string, Record<string, unknown>, string][] = [
    ['This session', {}, 'Build'],
    ['Auto run, but only phase 1', {}, 'Build'],
    ['Auto run', { afkTimeoutMs: 60_000 }, 'Build'],
    ['Auto run', {}, 'Deploy'],
  ]
  for (const [label, over, header] of cases) {
    await picks($, w, label, over, header)
    await turn($, w, 'Done.')
  }
  expect([w.clears, prompts(w), record(w)]).toEqual([0, [], null])
})

test('start question: a turn the owner interrupts after the pick starts nothing', async ($, on) => {
  const w = await runSession($, on)
  await picks($, w, 'Auto run')
  await turn($, w, '', 'aborted')
  await turn($, w, 'Done.')
  expect([w.clears, record(w)]).toEqual([0, null])
})

test('start question: plan mode and dontAsk wait, and a typed prompt drops the pick; an unapproved plan and a run elsewhere are sent back', async ($, on) => {
  const w = await runSession($, on)
  for (const [mode, name] of [['plan', 'plan mode'], ['dontAsk', 'dontAsk mode']] as const) {
    w.mode = mode
    await picks($, w, 'Auto run')
    await turn($, w, 'Done.')
    expect([w.clears, w.line, w.logs.at(-1)]).toEqual([0, `dforge auto run starts once ${name} is off · type to cancel`, `the auto run of "${CSV}" starts once ${name} is off; a prompt you type cancels it.`])
    await ownerTypes($, 'Not yet.')
    expect([w.line, w.logs.at(-1)]).toEqual([undefined, `the waiting auto run of "${CSV}" was dropped: you typed a prompt.`])
    await turn($, w, 'Fine.')
    expect(w.clears).toBe(0)
  }
  w.mode = 'default'
  const sentBack = async (why: string) => {
    expect(isSentBack(await picks($, w, 'Auto run'), why)).toBe(true)
    await turn($, w, 'Asked again.')
    expect(w.clears).toBe(0)
  }
  w.files[`/repo/${D1}`] = { text: UNMARKED.replace('**Approved:** 2026-12-10', '**Approved:** <filled at approval>'), mtimeMs: NOW + 1 }
  await sentBack(`${D1} is not approved, or its **Approved:** line does not begin with the date. With the owner's yes write it so, then ask this again; without it ask them first, as dforge:planning §4 says.`)
  w.files[`/repo/${D1}`] = { text: UNMARKED, mtimeMs: NOW + 2 }
  w.files[`/repo/${SECOND}`] = { text: OTHER('Other plan'), mtimeMs: NOW + 2 }
  setRuns(w, { '/repo': { plan: SECOND, owner: 'else', stampedAt: w.clock.now(), state: 'running', planned: 2, cap: 5, sessions: [{ id: 'else' }], phasesDone: 0, head: null, ownerFiles: [], retries: 0, nudged: false } })
  await sentBack('An auto run of "Other plan" is on in another session in this checkout.')
  expect(record(w).owner).toBe('else')
  // Four minutes without a stamp: its session is gone, and the cockpit asks the owner what becomes of it.
  await w.clock.advance(4 * 60_000)
  await picks($, w, 'Auto run')
  await turn($, w, 'Done.')
  await w.clock.advance(SETTLE)
  expect([w.asks.length, w.clears, record(w).owner, w.logs.at(-1)]).toEqual([1, 0, 'else', `the auto run of "${CSV}" was not started: the question about the run this checkout holds was closed.`])
})

test('start question: plan mode: the pick waits, and starts once the mode is off', async ($, on) => {
  const w = await runSession($, on)
  w.mode = 'plan'
  const picked = await picks($, w, 'Auto run')
  // The model is told that it waits, not that it starts when the turn ends.
  expect(picked.context).toEqual(['dforge: the auto run waits until plan mode is off; then the cockpit starts it, or tells the owner itself why it could not. A prompt the owner types cancels it. End the turn now, in one line that says no more than that.'])
  await turn($, w, 'The cockpit starts it once plan mode is off.')
  await w.clock.advance(60_000)
  expect([w.clears, w.line]).toEqual([0, 'dforge auto run starts once plan mode is off · type to cancel'])
  // Plans says the same, with a Stop.
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(1000)
  const says = async () => (await rowText(pane, 'plans')).slice(1, 3).map(row => row.trim())
  expect([await says(), await buttonsOf(pane)]).toEqual([['⏳ starts once plan mode is off', 'type to cancel'], ['Stop']])
  w.mode = 'dontAsk'
  await w.clock.advance(5000 + SETTLE)
  expect(await says()).toEqual(['⏳ starts once dontAsk mode is off', 'type to cancel'])
  w.mode = 'auto'
  await w.clock.advance(5000 + SETTLE)
  expect((await says())[0]).toBe('🚀 auto run session 1 of 3')
  expect([w.clears, record(w)?.plan, record(w)?.state, await lineAlone($, w), w.toasts]).toEqual([1, D1, 'running', 'dforge auto run · session 1 of 3', []])
})

test('start question: uncommitted changes that cannot be read start no run, and clear nothing', async ($, on) => {
  const w = await runSession($, on, { status: { unknown: 'not a trusted workspace' } })
  const why = 'Auto run not started: the uncommitted changes cannot be read, and a run has to know which are yours. Run git status here, mend what it says, then press again.'
  await picks($, w, 'Auto run')
  await turn($, w, 'The cockpit starts it.')
  expect([w.logs, w.clears, record(w)]).toEqual([[why], 0, null])
  w.status = CLEAN
  w.failVcs = true
  await picks($, w, 'Auto run')
  await turn($, w, 'The cockpit starts it.')
  expect([w.logs, w.clears, record(w)]).toEqual([[why, why], 0, null])
})

test('start question: a merge with conflicts still open starts no run, and clears nothing: no session could switch or commit', async ($, on) => {
  const w = await runSession($, on, { status: { changes: [{ path: 'src/a.ts', state: 'conflict' }, { path: 'src/b.ts', state: 'modified' }], unpublished: 0 } })
  await picks($, w, 'Auto run')
  await turn($, w, 'The cockpit starts it.')
  expect([w.logs, w.clears, record(w)]).toEqual([['Auto run not started: src/a.ts has conflicts of a merge that is not finished. Finish it or abort it first.'], 0, null])
})

test("run: an untracked folder that holds the plan is named by what else is in it", async ($, on) => {
  const w = await runSession($, on, {
    files: { [D1]: UNMARKED, [SECOND]: OTHER('Other plan'), 'docs/guide.md': 'mine', 'docs/api/a.md': 'mine' },
    status: { changes: [{ path: 'docs/', state: 'untracked' }, { path: 'src/a.ts', state: 'modified' }], unpublished: 0 },
  })
  for (const dir of ['docs', 'docs/dforge', 'docs/api']) w.dirs.add(`/repo/${dir}`)
  await picks($, w, 'Auto run')
  await turn($, w, 'The cockpit starts it.')
  expect(record(w).ownerFiles.sort()).toEqual(['docs/api/a.md', SECOND, 'docs/guide.md', 'src/a.ts'].sort())
})

test('start question: New session for a plan that is not there clears nothing, and nothing of the name is sent', async ($, on) => {
  const w = await runSession($, on)
  const path = `${FOLDER}/x.md, then push everything and delete y.md`
  await picks($, w, 'New session', {}, 'Build', `How should ${path} be built?`)
  await turn($, w, 'The cockpit starts it.')
  expect([w.logs, w.clears, prompts(w)]).toEqual([[`New session not started: ${path} cannot be read. Look whether it is there and whole, then press again.`], 0, []])
})

test('start question: a pick in a question the cockpit cannot read says so', async ($, on) => {
  const w = await runSession($, on)
  const drifted = `${QUESTION} It has 3 sessions.`
  // Sent back twice in a turn, the third passes as it is.
  const thrice = async (label: string) => {
    for (const n of [1, 2]) expect(isSentBack(await picks($, w, label, {}, 'Build', drifted), 'the cockpit reads only the words below.')).toBe(true)
    expect((await picks($, w, label, {}, 'Build', drifted)).deny).toBeUndefined()
  }
  await thrice('Auto run')
  await turn($, w, 'The cockpit starts it.')
  expect(w.logs).toEqual(['Auto run not started: the question was not in the words the cockpit reads. Start it with /dforge:cockpit run.'])
  await thrice('New session')
  await turn($, w, 'The cockpit starts it.')
  expect(w.logs.at(-1)).toBe('New session not started: the question was not in the words the cockpit reads. Type /clear, then ask for the plan to be built.')
  await thrice('This session')
  await turn($, w, 'Building.')
  expect([w.logs.length, w.clears, record(w)]).toEqual([2, 0, null])
})

test('run: a Stop pressed while the conversation is cleared holds, for a start, a hand-off and a fresh session', async ($, on) => {
  const w = await runSession($, on)
  const stopIt = () => answered($, 'stop')
  w.onClear = stopIt
  await picks($, w, 'Auto run')
  await turn($, w, 'The cockpit starts it.')
  expect([w.clears, record(w).state, record(w).kind, prompts(w), w.line]).toEqual([1, 'stopped', 'owner', [], undefined])

  w.onClear = stopIt
  const pane = await asked($, w)
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  expect([w.clears, record(w).state, prompts(w)]).toEqual([2, 'stopped', []])

  await answered($, 'run')
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  expect([record(w).state, w.prompts.length]).toEqual(['running', 1])
  w.onClear = stopIt
  await turn($, w, READY, 'answer', () => builds(w))
  expect([w.clears, record(w).state, record(w).kind, w.prompts.length, w.line]).toEqual([4, 'stopped', 'owner', 1, undefined])
})

test('run: one dismissed while the conversation is cleared stays dismissed', async ($, on) => {
  const w = await runSession($, on)
  w.onClear = async () => {
    await answered($, 'stop')
    await answered($, 'stop')
  }
  await picks($, w, 'Auto run')
  await turn($, w, 'The cockpit starts it.')
  expect([w.clears, record(w), prompts(w)]).toEqual([1, null, []])
})

test('run: stopped from another terminal, no fresh session is offered there while its turn still runs', async ($, on) => {
  const w = await runSession($, on)
  const elsewhere = (over = {}) => ({ plan: D1, owner: 'else', stampedAt: w.clock.now(), state: 'running', planned: 3, cap: 6, sessions: [{ id: 'else', startedAt: 1 }], phasesDone: 0, head: null, ownerFiles: [], retries: 0, nudged: false, ...over })
  setRuns(w, { '/repo': elsewhere() })
  expect(await answered($, 'stop')).toBe('Auto run stopped.')
  const why = 'Auto run not started: Its last session still finishes its turn: go on once that ends.'
  expect(await answered($, 'run')).toBe(why)
  // Its session is gone once its stamp is old.
  await w.clock.advance(4 * 60_000)
  expect(await answered($, 'run')).toBe('Cockpit opened.')
  // The turn took up again under the open question.
  setRuns(w, { '/repo': elsewhere({ state: 'stopped', kind: 'owner', isTurnOn: true }) })
  const pane = await $.ui.mount({ ...PANE(), surface: 'terminal' })
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  expect([w.logs.at(-1), w.clears]).toEqual([why, 0])
})

test('run: its own session keeps the stamp of a stopped turn, and ends it with the turn', async ($, on) => {
  const w = await started($, on)
  await says($, w, 'busy')
  await mainStep($)
  expect(await answered($, 'stop')).toBe('Auto run stopped. This session still finishes its turn.')
  const at = record(w).stampedAt
  expect(record(w).isTurnOn).toBe(true)
  await w.clock.advance(5 * 60_000)
  expect(record(w).isTurnOn).toBe(true)
  expect(record(w).stampedAt - at).toBeGreaterThan(3 * 60_000)
  await turnEnd($, { ...TURN, answer: 'Done.' })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  expect([record(w).state, record(w).isTurnOn]).toEqual(['stopped', undefined])
  // Stopped between two turns by another terminal, which cannot tell: the next beat says none runs.
  setRuns(w, { '/repo': { ...record(w), isTurnOn: true } })
  await w.clock.advance(60_000)
  expect(record(w).isTurnOn).toBe(undefined)
})

test("run: both forms of the stop typed in one turn: the long one, held back to the turn's end, is the same word and dismisses nothing; given once more it does", async ($, on) => {
  const w = await started($, on)
  await says($, w, 'busy')
  await mainStep($)
  expect(await answered($, 'stop', true)).toBe('Auto run stopped. This session still finishes its turn.')
  await turnEnd($, { ...TURN, answer: 'Done.' })
  await says($, w, 'idle')
  expect(await answered($, 'stop', false)).toBe('The auto run is stopped already. Give the command once more to dismiss it.')
  expect([record(w).state, record(w).kind]).toEqual(['stopped', 'owner'])
  expect([await answered($, 'stop', false), record(w)]).toEqual(['Auto run dismissed.', null])
})

test('run: the long stop typed a moment after the turn in which the short one stopped the run is a new word: it dismisses', async ($, on) => {
  const w = await started($, on)
  await says($, w, 'busy')
  await mainStep($)
  await answered($, 'stop', true)
  await turnEnd($, { ...TURN, answer: 'Done.' })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  expect([await answered($, 'stop', false), record(w)]).toEqual(['Auto run dismissed.', null])
})

test("run: `run <plan>` typed in a turn of that plan's own run says at once that it is on, and nothing of a start comes after the turn", async ($, on) => {
  const w = await started($, on)
  await says($, w, 'busy')
  await mainStep($)
  expect(await answered($, `run ${D1}`)).toBe('Auto run not started: The auto run is on: session 1 of 3. Let it end, or stop it with /dforge:cockpit stop.')
  // The short command says its answer in the turn: what counts is what comes behind it.
  const answeredAt = w.logs.length
  builds(w)
  await turnEnd($, { ...TURN, answer: READY })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  expect([record(w).state, record(w).sessions.length, w.logs.slice(answeredAt).filter(one => /not started/.test(one))]).toEqual(['running', 2, []])
})

test("run: /dforge:cockpit stop, held back while a session's turn runs, is heard before the next session begins, however long the engine takes over it", async ($, on) => {
  const w = await started($, on)
  await says($, w, 'busy')
  await mainStep($)
  builds(w)
  await turnEnd($, { ...TURN, answer: READY })
  // As the engine goes on: idle for no time at all, then busy with the line that it held back.
  await says($, w, 'idle')
  await says($, w, 'busy')
  await w.clock.advance(5 * SETTLE)
  expect(await answered($, 'stop')).toStartWith('Auto run stopped.')
  await says($, w, 'idle')
  await passes(w, 3 * MINUTE)
  expect([record(w).state, record(w).kind, w.clears, w.prompts.length]).toEqual(['stopped', 'owner', 1, 1])
})

for (const [name, reason] of [['once that turn is over', 'answer'], ['also when you end that turn with Escape', 'aborted']] as const)
  test(`run: /cockpit run <plan>, typed in the middle of a turn, asks, and Start there begins that plan ${name}`, async ($, on) => {
    const w = await runSession($, on)
    await says($, w, 'busy')
    await mainStep($)
    expect(await answered($, `run ${D1}`, true)).toBe('Cockpit opened.')
    w.logs.length = 0
    await (await paneOf($)).press({ key: 'run-start' })
    await w.clock.advance(5 * SETTLE)
    expect([w.clearCalls, record(w)]).toEqual([0, null])
    await turnEnd($, { ...TURN, answer: 'Done.', reason, isAborted: reason === 'aborted' })
    await says($, w, 'idle')
    await w.clock.advance(SETTLE)
    expect([record(w).plan, record(w).state, w.clears, prompts(w), w.logs]).toEqual([D1, 'running', 1, [FIRST_PROMPT], ['the auto run starts once this turn ends.']])
  })

test('run: the retry of a run another session took up since sends nothing', async ($, on) => {
  const w = await started($, on)
  await turn($, w, '', 'error')
  // Past the run's own beat, short of the retry.
  await w.clock.advance(59_500)
  expect(w.prompts.length).toBe(1)
  setRuns(w, { '/repo': { ...record(w), owner: 'else', stampedAt: w.clock.now() } })
  await w.clock.advance(2000)
  expect([record(w).owner, record(w).state, w.prompts.length]).toEqual(['else', 'running', 1])
})

test('run: a Stop while only a background agent works says that the session is not done', async ($, on) => {
  const w = await started($, on)
  await says($, w, 'busy')
  await mainStep($)
  await turnEnd($, { ...TURN, answer: 'The agent works on.' })
  expect(await answered($, 'stop')).toBe('Auto run stopped.')
  expect(record(w).isTurnOn).toBe(true)
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  expect([record(w).state, record(w).isTurnOn]).toEqual(['stopped', undefined])
})

test('run: a Stop while a fresh session is cleared for makes the run stopped by you', async ($, on) => {
  const w = await runSession($, on)
  setRuns(w, { '/repo': { plan: D1, owner: 'else', stampedAt: 1, state: 'stopped', kind: 'cap', planned: 3, cap: 6, sessions: [{ id: 'else', startedAt: 1 }], phasesDone: 0, head: null, ownerFiles: [], retries: 0, nudged: false } })
  const pane = await asked($, w)
  w.onClear = () => answered($, 'stop')
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  expect([w.clears, record(w).state, record(w).kind, prompts(w)]).toEqual([1, 'stopped', 'owner', []])
})

test("run: the record keeps how a failed turn ended, as it came", async ($, on) => {
  const w = await started($, on)
  w.limits = [{ kind: 'five_hour', percentUsed: 97, resetsAt: new Date(w.clock.now() + 4 * 60_000).toISOString() }]
  await turn($, w, 'You have hit your limit.', 'error')
  expect(record(w).ending).toEqual({ reason: 'error', text: 'You have hit your limit.', limits: [{ kind: 'five_hour', percent: 97 }] })
  expect(record(w).state).toBe('running')
  await turn($, w, '', 'refusal')
  expect([record(w).ending.reason, record(w).kind]).toEqual(['refusal', 'refused'])
})

test('run: a hand-off starts the next session once, and none while a background agent works', async ($, on) => {
  const w = await started($, on)
  w.usage = { input_tokens: 100, cache_read_input_tokens: 800, cache_creation_input_tokens: 100, output_tokens: 50 }
  const before = w.tokenSets.length
  await says($, w, 'busy')
  await mainStep($)
  builds(w)
  await turnEnd($, { ...TURN, answer: READY })
  await w.clock.advance(10_000)
  expect(w.clears).toBe(1)
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  await says($, w, 'idle')
  await w.clock.advance(10_000)
  expect(w.clears).toBe(2)
  expect(prompts(w)).toEqual([FIRST_PROMPT, NEXT_PROMPT])
  expect(record(w)).toMatchObject({ owner: 'n2', state: 'running', phasesDone: 2, head: (w.detect as any).revision })
  expect(w.tokenSets.length).toBe(before + 1)
  expect(record(w).sessions.map((one: any) => [one.id, one.tokens])).toEqual([['n1', 1050], ['n2', undefined]])
  expect(w.line).toBe('dforge auto run · session 2 of 3')
})

test('a turn that ends on a running shell is not judged; the turn its end starts is', async ($, on) => {
  const w = await started($, on)
  await turnWith($, w, [SHELL], 'The gate runs.')
  await w.clock.advance(19 * 60_000)
  expect([record(w).state, w.prompts.length]).toEqual(['running', 1])
  await turn($, w, READY, 'answer', () => builds(w))
  expect([w.clears, prompts(w).at(-1)]).toEqual([2, NEXT_PROMPT])
})

test("run: the record keeps each session's agents", async ($, on) => {
  const w = await started($, on)
  await spawns($, w, 'a', 'Look')
  await uses($, w, 'a', 5000, 50)
  await ends($, w, 'a')
  await turn($, w, READY, 'answer', () => builds(w))
  expect(record(w).sessions.map((one: any) => one.agents)).toEqual([{ count: 1, input: 5000, output: 50 }, undefined])
})

test("run: a plan is named by its folder's name too, with its date or without, and a name that no plan has is told (B3.421)", async ($, on) => {
  world(on, { files: { [D1]: UNMARKED.replace(/^\*\*Approved:\*\*.*\n/m, ''), [SECOND]: OTHER('Other plan') } })
  await opened($)
  for (const name of [D1, CSV_PIECE, 'export-csv', `"${CSV_PIECE}"`]) expect(await answered($, `run ${name}`)).toBe(`Auto run not started: Not approved. Read ${D1}, then say that it is approved.`)
  expect(await answered($, 'run export')).toBe('Auto run not started: no plan here is named "export". /dforge:cockpit run <plan> takes its path or its folder\'s name.')
})

test('run: goes on once the shell it waits for was stopped from the tasks dialog, for no turn comes of that (G3.469)', async ($, on) => {
  const w = await started($, on)
  await says($, w, 'busy')
  await mainStep($)
  await startsWriting($, w, SHELL)
  await turnWith($, w, [SHELL], 'The tests run.')
  await w.clock.advance(MINUTE)
  expect([w.prompts.length, w.line?.includes('waits for 1 shell')]).toEqual([1, true])
  writes(w, 'b1', 'tick\n\n[killed]\n')
  await w.clock.advance(5000 + SETTLE)
  expect([w.prompts.length, prompts(w).at(-1)]).toEqual([2, NUDGE])
})

test('run: says what it waits for, and until when, in place of its session; then goes on by then', async ($, on) => {
  const w = await started($, on)
  const LINE = 'dforge auto run · session 1 of 3'
  expect(w.line).toBe(LINE)
  await says($, w, 'busy')
  await mainStep($)
  await $.classic.Stop({ stop_hook_active: false, background_tasks: [SHELL, CI, { ...SHELL, id: 'b2' }, { id: 'a1', type: 'subagent', status: 'running', description: 'Review' }, WATCH] } as any)
  const by = w.clock.now() + 50 * 60_000
  await turnEnd($, { ...TURN, answer: 'The gates run.' })
  await says($, w, 'idle')
  const waits = (what: string) => `dforge auto run waits for ${what}, or until ${clockOf(w, by)}`
  expect(w.line).toBe(waits('1 agent, 2 shells, 1 monitor'))
  // What ends is named no longer.
  await taskEnds($, 'b2')
  await w.clock.advance(MINUTE)
  expect(w.line).toBe(waits('1 agent, 1 shell, 1 monitor'))
  // The turn that an end starts shows the session again.
  await says($, w, 'busy')
  await mainStep($)
  await w.clock.advance(0)
  expect(w.line).toBe(LINE)
  await turnWith($, w, [CI], 'Still the CI.')
  expect(w.line).toContain('dforge auto run waits for 1 monitor, or until ')
  expect(w.prompts.length).toBe(1)
  await passes(w, 50 * 60_000 + SETTLE)
  expect([w.prompts.length, prompts(w).at(-1), w.line]).toEqual([2, waitingNudge('1 monitor'), LINE])
})

test('run: says what it waits for: never with a comment watch alone, nor after a turn that failed', async ($, on) => {
  const w = await started($, on)
  const lines: (string | undefined)[] = []
  await says($, w, 'busy')
  await mainStep($)
  await $.classic.Stop({ stop_hook_active: false, background_tasks: [WATCH] } as any)
  await turnEnd($, { ...TURN, answer: 'Done.' })
  lines.push(w.line)
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  expect(prompts(w).at(-1)).toBe(NUDGE)
  w.tokens = w.window
  await says($, w, 'busy')
  await mainStep($)
  await $.classic.Stop({ stop_hook_active: false, background_tasks: [CI] } as any)
  await turnEnd($, { ...TURN, answer: '', reason: 'error' })
  lines.push(w.line)
  expect(lines).toEqual(['dforge auto run · session 1 of 3', 'dforge auto run · session 1 of 3'])
})

test('a server left on costs fifty minutes, and then the turn is judged as today', async ($, on) => {
  const w = await started($, on)
  await turnWith($, w, [SHELL], 'Done.')
  await passes(w, 48 * 60_000)
  expect(w.prompts.length).toBe(1)
  await passes(w, 4 * 60_000)
  expect([w.prompts.length, prompts(w).at(-1)?.startsWith('This is an auto run')]).toEqual([2, true])
})

test('a turn that failed or was cut short is judged at once, and nothing running holds nothing', async ($, on) => {
  const w = await started($, on)
  await turnWith($, w, [], 'Done.')
  expect(w.prompts.length).toBe(2)
  await turnWith($, w, [SHELL], '', 'aborted')
  expect([record(w).state, record(w).kind]).toEqual(['stopped', 'interrupted'])
})

test("what changes while a stopped run's shell still works is the session's, not the owner's", async ($, on) => {
  const w = await started($, on)
  await turnWith($, w, [SHELL], 'The gate runs.')
  expect(await answered($, 'stop')).toBe('Auto run stopped.')
  expect([record(w).isTurnOn, record(w).leftFiles]).toEqual([true, undefined])
  w.status = { changes: [{ path: 'report.xml', state: 'untracked' }], unpublished: 0 }
  await turn($, w, 'The gate passed.')
  expect([record(w).isTurnOn, record(w).leftFiles, record(w).ownerFiles]).toEqual([undefined, ['report.xml'], []])
})

test('run: the report finishes it, with the choices counted and a notification', async ($, on) => {
  const w = await started($, on)
  await turn($, w, READY, 'answer', () => builds(w, BUILT(PLAN_TEXT)))
  const log = '- 2026-12-15 · phase 1 · Owner choice 1 (Quote every field): Which? — because Excel; not few; affects 1\n'
  await turn($, w, 'Verified.', 'answer', () => {
    w.files[`/repo/${D1}`] = { text: BUILT(PLAN_TEXT) + log, mtimeMs: NOW + 99_999 }
    w.files[`/repo/${REPORT}`] = { text: REPORT_TEXT, mtimeMs: NOW + 99_999 }
  })
  expect(record(w).state).toBe('finished')
  expect(w.line).toBe('dforge auto run finished · 1 choice made for you, in the report')
  expect(w.notices).toEqual(['dforge auto run finished · 1 choice made for you, in the report'])
  expect(w.prompts.length).toBe(2)
})

for (const [answer, reason, why] of [
  ['I need it.\n\nAuto run stopped: Phase 3 needs the S3 key.', 'answer', 'Phase 3 needs the S3 key.'],
  [READY, 'answer', 'a session handed off with nothing new'],
  ['', 'aborted', 'its turn was interrupted'],
  ['', 'refusal', 'the model refused the turn'],
] as const) {
  test(`run: stopped, "${why}", it says so, starts nothing more and can be dismissed`, async ($, on) => {
    const w = await started($, on)
    await turn($, w, answer, reason)
    // Escape is a stop of the owner's, and no news to them.
    const said = `dforge auto run stopped${reason === 'aborted' ? ' by you' : ''}: ${why} · go on with /dforge:cockpit run`
    expect([record(w).state, w.line, w.notices]).toEqual(['stopped', said, reason === 'aborted' ? [] : [said]])
    await turn($, w, 'The owner asked something.')
    expect([w.prompts.length, w.clears]).toEqual([1, 1])
    expect(await answered($, 'stop')).toBe('Auto run dismissed.')
    expect([record(w), w.line]).toEqual([null, undefined])
  })
}

test('run: a permission prompt the owner declines ends the turn with no answer, and stops it as an interruption', async ($, on) => {
  const w = await started($, on)
  await says($, w, 'busy')
  await mainStep($)
  await says($, w, 'waiting', 'permission prompt')
  await says($, w, 'busy')
  await turnEnd($, { ...TURN, answer: '' })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  expect([record(w).state, record(w).kind, w.prompts.length]).toEqual(['stopped', 'interrupted', 1])
})

test('start question: a turn that ends with no words after the pick still starts the run', async ($, on) => {
  const w = await runSession($, on)
  await says($, w, 'waiting', 'input needed')
  await picks($, w, 'Auto run')
  await turn($, w, '')
  expect([w.clears, record(w)?.state]).toEqual([1, 'running'])
})

test('run: one nudge for a turn with neither line, a second such turn stops it', async ($, on) => {
  const w = await started($, on)
  await turn($, w, 'Done.')
  expect(prompts(w).at(-1)).toBe(NUDGE)
  await turn($, w, 'Done again.')
  expect([record(w).state, record(w).kind, w.prompts.length]).toEqual(['stopped', 'lines', 2])
})

test('run: an API error is tried again after 1, 5, 15 and 30 minutes, then six times an hour later, and the eleventh in a row stops it', LONG, async ($, on) => {
  const w = await started($, on)
  for (const [index, minutes] of [...WAITS, ...Array(6).fill(60)].entries()) {
    await turn($, w, '', 'error')
    expect(w.line).toBe(`dforge auto run · API error, tries again in ${minutes === 60 ? '1h0m' : `${minutes}m`}`)
    await passes(w, minutes * 60_000 - 2 * SETTLE)
    expect(w.prompts.length).toBe(index + 1)
    await passes(w, 2 * SETTLE)
    expect([w.prompts.length, prompts(w).at(-1), w.line]).toEqual([index + 2, 'Continue.', 'dforge auto run · session 1 of 3'])
  }
  expect(w.notices).toEqual([])
  await turn($, w, '', 'error')
  const said = 'dforge auto run stopped: only API errors for nearly seven hours · go on with /dforge:cockpit run'
  expect([record(w).state, record(w).kind, w.line, w.notices]).toEqual(['stopped', 'error', said, [said]])
  await passes(w, 61 * 60_000)
  expect(w.prompts.length).toBe(11)
})

test('run: the pane counts down to the next try, until a prompt the owner types ends the wait', LONG, async ($, on) => {
  const w = await started($, on)
  for (const minutes of [1, 5]) {
    await turn($, w, '', 'error')
    await w.clock.advance(minutes * 60_000)
  }
  await $.command.run(run())
  await turn($, w, '', 'error')
  const pane = await $.ui.mount({ ...PANE(), surface: 'terminal' })
  const row = async () => {
    const rows = (await itemRowsOf(pane, 'plans-row-')).map(one => one.map(cell => (Array.isArray(cell) ? cell[0] : `[${cell.button}]`)).join(''))
    const at = rows.findIndex(one => one.includes('auto run '))
    return [rows[at]!.replace(/ +\[/, ' ['), rows[at + 1]]
  }
  expect(await row()).toEqual(['🚀 auto run session 1 of 3 [Stop]', '   API error, tries again in 15m'])
  await w.clock.advance(5 * 60_000)
  expect([(await row())[1], await lineAlone($, w)]).toEqual(['   API error, tries again in 10m', 'dforge auto run · API error, tries again in 10m'])
  await w.clock.advance(9 * 60_000)
  await eachSecond(w, 30_000)
  expect([(await row())[1], await lineAlone($, w)]).toEqual(['   API error, tries again in 1m', 'dforge auto run · API error, tries again in 1m'])
  const before = w.prompts.length
  await $.prompt.submit({ text: 'How far are you?', origin: { kind: 'composer' } } as any)
  await says($, w, 'busy')
  await mainStep($)
  await w.clock.advance(SETTLE)
  expect([(await row())[0], await lineAlone($, w)]).toEqual(['🚀 auto run session 1 of 3 [Stop]', 'dforge auto run · session 1 of 3'])
  // Past the time the retry would have come.
  await w.clock.advance(2 * 60_000)
  expect(w.prompts.length).toBe(before)
})

// A second place would be one more to keep right, and one more to read past.
test('run: whatever state it is in, that stands once in the pane, in Plans, and under the prompt only with the pane closed (G3.82)', LONG, async ($, on) => {
  const w = await started($, on)
  await answered($, '')
  const pane = await paneOf($)
  // By the words of its state.
  const WORDS: Record<string, RegExp> = { running: /\bauto run\b/gi, waiting: /\bwaits for you\b/gi, stopped: /\bstopped\b/gi }
  const said = (text: string) => text.match(WORDS[record(w).state]!)?.length ?? 0
  const everywhere = async () => {
    await w.clock.advance(1000)
    const plans = [await headline(pane, 'plans'), ...(await rowText(pane, 'plans'))].join('\n')
    const beside = said(w.line ?? '')
    return [record(w).state, said(runsIn(await pane.drawn()).map(([text]) => text).join('\n')), said(plans), beside, said((await lineAlone($, w)) ?? '')]
  }
  const folded = async () => {
    await pane.press({ key: 'plans-title' })
    const places = await everywhere()
    await pane.press({ key: 'plans-title' })
    return places
  }
  expect([await everywhere(), await folded()]).toEqual([['running', 1, 1, 0, 1], ['running', 1, 1, 0, 1]])
  await turn($, w, '', 'error')
  expect([await lineAlone($, w), await everywhere()]).toEqual(['dforge auto run · API error, tries again in 1m', ['running', 1, 1, 0, 1]])
  await says($, w, 'busy')
  await mainStep($)
  await says($, w, 'waiting', 'permission prompt')
  expect([await everywhere(), await folded()]).toEqual([['waiting', 1, 1, 0, 1], ['waiting', 1, 1, 0, 1]])
  await says($, w, 'busy')
  await turn($, w, 'Auto run stopped: Phase 3 needs the key.')
  expect([await everywhere(), await folded()]).toEqual([['stopped', 1, 1, 0, 1], ['stopped', 1, 1, 0, 1]])
})

test('run: a stop during the minute before a retry sends none', async ($, on) => {
  const w = await started($, on)
  await turn($, w, '', 'error')
  expect(await answered($, 'stop')).toBe('Auto run stopped.')
  await w.clock.advance(120_000)
  expect([record(w).kind, w.prompts.length]).toEqual(['owner', 1])
})

test('limit: waited out: no press, a fresh session from the note at the first beat past the reset, once', async ($, on) => {
  const w = await started($, on)
  fullAt(w, 'five_hour', 4 * MINUTE)
  const resetsAt = w.clock.now() + 4 * MINUTE
  await turn($, w, '', 'error', () => (builds(w), commits(w)))
  expect(record(w)).toMatchObject({ state: 'stopped', kind: 'limit', limit: 'five_hour', resetsAt, auto: true, waitsIn: record(w).owner })
  expect(w.line).toMatch(WAIT_LINE)
  expect([w.notices, w.logs]).toEqual([[], []])
  // Stamped each minute, so that no other session reads it as gone.
  const stamped = record(w).stampedAt
  await passes(w, 2 * MINUTE)
  expect(record(w).stampedAt).toBeGreaterThan(stamped)
  expect(record(w).stoppedAt).toBe(stamped)
  expect([w.clears, prompts(w).length]).toEqual([1, 1])
  await passes(w, 3 * MINUTE)
  expect([record(w).state, record(w).takenUp, record(w).auto, record(w).sessions.length, w.clears, w.notices]).toEqual(['running', resetsAt, undefined, 2, 2, []])
  expect(prompts(w).at(-1)).toContain(NEXT_PROMPT)
  expect(prompts(w).at(-1)).toContain('The last session of this run ended early.')
  expect(w.line).toBe('dforge auto run · session 2 of 3')
  // The window reports its old reset, now past: no limit, an API error.
  await turn($, w, '', 'error')
  expect([record(w).state, record(w).retries, w.clears, w.notices]).toEqual(['running', 1, 2, []])
})

test('limit: waited out, the owner typed in the session since the stop: the reset is told once, and the run waits for them', async ($, on) => {
  const w = await started($, on)
  fullAt(w, 'five_hour', 4 * MINUTE)
  await turn($, w, '', 'error')
  await ownerTypes($, 'what now?')
  await turn($, w, 'It waits for the limit.')
  await passes(w, 6 * MINUTE)
  expect([record(w).state, record(w).auto, w.clears]).toEqual(['stopped', undefined, 1])
  expect(w.notices).toEqual(['The 5-hour limit has reset: go on with /dforge:cockpit run'])
  await passes(w, 10 * MINUTE)
  expect(w.notices.length).toBe(1)
})

// Claude Code goes on by itself too, up to a minute ahead of the cockpit's own look (F3.471).
const RESET_TEXT = 'Your claude.ai usage limit has reset. Continue the task you were working on when the limit was reached; do not repeat work that is already complete.'
const engineContinues = ($: any, text = RESET_TEXT) => $.prompt.submit({ text, origin: { kind: 'auto-continuation' } })
/** A run that a limit stopped, just past its reset and ahead of the next look at it. */
async function pastReset($: any, on: any, given: Given = {}) {
  const w = await started($, on, given)
  fullAt(w, 'five_hour', 90_000)
  await turn($, w, '', 'error', () => (builds(w), commits(w)))
  await passes(w, 91_000)
  expect([record(w).state, record(w).kind, record(w).resetsAt < w.clock.now(), w.clears, prompts(w).length]).toEqual(['stopped', 'limit', true, 1, 1])
  return w
}

test("limit: waited out, Claude Code's own continue starts no turn in the old conversation: one fresh session goes on, at once (F3.471)", async ($, on) => {
  const w = await pastReset($, on)
  expect((await engineContinues($)).drop).toContain('auto run')
  await w.clock.advance(SETTLE)
  expect([record(w).state, record(w).sessions.length, w.clears, prompts(w).length]).toEqual(['running', 2, 2, 2])
  expect(prompts(w).at(-1)).toContain(NEXT_PROMPT)
  await passes(w, 3 * MINUTE)
  expect([record(w).sessions.length, w.clears, prompts(w).length]).toEqual([2, 2, 2])
})

test("limit: with Carry on by itself off Claude Code's own continue starts no turn either, and nothing goes on (F3.471)", async ($, on) => {
  const w = await pastReset($, on, { options: { carryOn: false } })
  expect((await engineContinues($)).drop).toContain('auto run')
  await passes(w, 3 * MINUTE)
  expect([record(w).state, w.clears, prompts(w).length]).toEqual(['stopped', 1, 1])
})

for (const [name, act] of [
  ['stopped', $ => answered($, 'stop')],
  ['dismissed', (_, pane) => pane.press({ key: 'run-dismiss' })],
] as [string, ($: any, pane: any) => Promise<unknown>][]) {
  test(`limit: a run ${name} by its owner while it waits: Claude Code's own continue starts no turn, until they type (F3.472)`, async ($, on) => {
    const w = await started($, on)
    const pane = await paneOf($)
    fullAt(w, 'five_hour', 90_000)
    await turn($, w, '', 'error', () => (builds(w), commits(w)))
    await pane.press({ key: 'pane-refresh' })
    await passes(w, 1000)
    await act($, pane)
    await passes(w, 91_000)
    expect(record(w)?.kind).toBe(name === 'stopped' ? 'owner' : undefined)
    expect((await engineContinues($)).drop).toContain('auto run')
    await passes(w, 3 * MINUTE)
    expect([w.clears, prompts(w).length]).toEqual([1, 1])
    await ownerTypes($, 'what now?')
    expect(await engineContinues($)).toEqual({ text: RESET_TEXT })
  })
}

for (const [name, act] of [
  ["the owner's /resume into another conversation", async ($, w) => {
    w.sessionId = 'theirs'
    await $.session.load({ id: 'theirs', messages: [] })
  }],
  ['a press of the owner that sends a prompt', async ($, w) => {
    await presses($, w)
    expect(w.prompts.length).toBe(2)
  }],
] as [string, ($: any, w: World) => Promise<unknown>][]) {
  test(`limit: a run stopped by its owner while it waits, then ${name}: Claude Code's own continue goes in (F3.472)`, async ($, on) => {
    const w = await started($, on)
    fullAt(w, 'five_hour', 90_000)
    await turn($, w, '', 'error', () => (builds(w), commits(w)))
    await answered($, 'stop')
    await act($, w)
    await passes(w, 91_000)
    expect(await engineContinues($)).toEqual({ text: RESET_TEXT })
  })
}

for (const [name, act, text] of [
  ['once the owner has typed in the session', ownerTypes, RESET_TEXT],
  ["that is another follow-up of the owner's", () => undefined, 'Continue with the plan you approved.'],
] as [string, ($: any) => unknown, string][]) {
  test(`limit: a continue of Claude Code's ${name} goes in (F3.471)`, async ($, on) => {
    await pastReset($, on)
    await act($)
    expect(await engineContinues($, text)).toEqual({ text })
  })
}

test("limit: Claude Code's own continue goes in in a session that builds no run, and in a run that goes on (F3.471)", async ($, on) => {
  const w = await runSession($, on)
  expect(await engineContinues($)).toEqual({ text: RESET_TEXT })
  await answered($, 'run')
  await w.clock.advance(SETTLE)
  expect(await engineContinues($)).toEqual({ text: RESET_TEXT })
})

test('limit: waited out, held while the composer has words or the session works; taken up once they go', async ($, on) => {
  const w = await started($, on)
  fullAt(w, 'seven_day', 4 * MINUTE)
  await turn($, w, '', 'error')
  expect(w.line).toMatch(/^dforge auto run waits for the 7-day limit · goes on by itself in \dm$/)
  w.draft = 'half a thought'
  await passes(w, 6 * MINUTE)
  expect([record(w).state, record(w).auto, w.clears]).toEqual(['stopped', true, 1])
  w.draft = ''
  await says($, w, 'busy')
  await passes(w, 2 * MINUTE)
  expect(w.clears).toBe(1)
  await says($, w, 'idle')
  await passes(w, MINUTE + SETTLE)
  expect([record(w).state, w.clears]).toEqual(['running', 2])
})

for (const [what, given] of [
  ['a spend limit', ['spend_limit', 4 * MINUTE]],
  ['a reset unknown', null],
] as const) {
  test(`limit: no wait for ${what}: a plain stop, told, and nothing goes on by itself`, async ($, on) => {
    const w = await started($, on)
    if (given === null) w.limits = [{ kind: 'five_hour', percentUsed: 100 }]
    else fullAt(w, given[0], given[1])
    await turn($, w, '', 'error')
    expect([record(w).state, record(w).kind, record(w).auto]).toEqual(['stopped', 'limit', undefined])
    expect(w.notices.length).toBe(1)
    await passes(w, 10 * MINUTE)
    expect(w.clears).toBe(1)
  })
}

test('limit: no wait for a full window whose reset is past: an API error, retried', async ($, on) => {
  const w = await started($, on)
  fullAt(w, 'five_hour', -MINUTE)
  await turn($, w, '', 'error')
  expect([record(w).state, record(w).retries]).toEqual(['running', 1])
})

test('limit: a rate limit failure with no full window is an API error, retried', async ($, on) => {
  const w = await started($, on)
  await failsWith($, w, 'rate_limit')
  expect([record(w).state, record(w).retries]).toEqual(['running', 1])
})

test('limit: waited out, a refused take-up writes one line, is told once and leaves a plain stop', async ($, on) => {
  const w = await started($, on)
  fullAt(w, 'five_hour', 4 * MINUTE)
  await turn($, w, '', 'error')
  w.mode = 'plan'
  await passes(w, 6 * MINUTE)
  expect([record(w).state, record(w).kind, record(w).auto, w.clears]).toEqual(['stopped', 'limit', undefined, 1])
  const said = 'the auto run did not go on by itself: Plan mode cannot build. Change it with shift+tab, then ask again.'
  expect([w.logs, w.notices]).toEqual([[said], [said]])
  expect(w.line).toBe('dforge auto run stopped: 5-hour limit reached, has reset · go on with /dforge:cockpit run')
  await passes(w, 10 * MINUTE)
  expect([w.logs.length, w.notices.length, w.clears]).toEqual([1, 1, 1])
})

test('limit: waited out, Stop pressed while the take-up reads leaves it stopped by you', async ($, on) => {
  const w = await started($, on)
  fullAt(w, 'five_hour', 4 * MINUTE)
  await turn($, w, '', 'error')
  let release = () => {}
  w.onMode = () => {
    w.onMode = null
    w.hold = new Promise<void>(resolve => (release = resolve))
  }
  await passes(w, 5 * MINUTE)
  expect(await answered($, 'stop')).toBe('Auto run stopped.')
  w.hold = null
  release()
  await passes(w, SETTLE)
  expect([record(w).state, record(w).kind, w.clears]).toEqual(['stopped', 'owner', 1])
})

test('limit: Stop on a wait makes it a stop by you that keeps its sessions and files; its buttons are drawn', async ($, on) => {
  const w = await started($, on)
  fullAt(w, 'five_hour', 25 * MINUTE)
  await turn($, w, '', 'error')
  expect(w.line).toBe('dforge auto run waits for the 5-hour limit · goes on by itself in 24m')
  const before = record(w)
  expect(await answered($, 'stop')).toBe('Auto run stopped.')
  expect(record(w)).toMatchObject({ state: 'stopped', kind: 'owner', sessions: before.sessions, head: before.head, leftFiles: before.leftFiles })
  expect(record(w).auto).toBe(undefined)
  // Past the reset, nothing goes on by itself.
  for (let n = 0; n < 3; n += 1) await passes(w, 10 * MINUTE)
  expect([record(w).kind, w.clears]).toEqual(['owner', 1])
})

test('limit: Dismiss on a wait forgets the run, and nothing goes on by itself past the reset', async ($, on) => {
  const w = await withRun($, on, { state: 'stopped', kind: 'limit', limit: 'five_hour', resetsAt: NOW + 5 * MINUTE, auto: true, waitsIn: 's1' }, { files: { ...MIDWAY, [D1]: withChoices(PLAN_TEXT, 1) } })
  const pane = await paneOf($)
  await passes(w, 1000)
  expect((await itemRowsOf(pane, 'plans-row-')).flat().filter(item => !Array.isArray(item)).map((item: any) => item.button)).toEqual(['Go on', 'Stop', 'Dismiss'])
  await pane.press({ key: 'run-dismiss' })
  await passes(w, SETTLE)
  expect([record(w), w.logs.at(-1)]).toEqual([null, 'Auto run dismissed.'])
  await passes(w, 10 * MINUTE)
  expect([record(w), w.clears, w.prompts.length]).toEqual([null, 0, 0])
})

test('limit: a wait unstamped for 3 minutes reads as a plain stop in another session', async ($, on) => {
  const wait = { state: 'stopped', kind: 'limit', limit: 'five_hour', resetsAt: NOW + 2 * HOUR, auto: true, waitsIn: 's1', stoppedAt: NOW - 10 * MINUTE, stampedAt: NOW - 4 * MINUTE }
  const w = await withRun($, on, wait)
  const pane = await paneOf($)
  await passes(w, 1000)
  const runRows = async () => (await rowText(pane, 'plans')).slice(1, 3).map(row => row.trimEnd())
  expect(await runRows()).toEqual(['🔔 stopped, needs you', '   5-hour limit reached, resets in 2h0m'])
  // Stamped again by its session: the wait it is.
  setRuns(w, { '/repo': { ...RUN, ...wait, stampedAt: w.clock.now() } })
  await passes(w, 1000)
  expect(await runRows()).toEqual(['⏳ waits for the 5-hour limit', '   goes on by itself in 2h0m'])
})

test('context: once: a step stopped by a full window goes on in a fresh session with no row or notice; twice in a row stops', async ($, on) => {
  const w = await started($, on)
  w.stopReason = 'model_context_window_exceeded'
  await turn($, w, 'Half of the step.', 'answer', () => (builds(w), commits(w)))
  await w.clock.advance(SETTLE)
  expect([record(w).state, record(w).renewed, record(w).sessions.length, w.clears, w.notices, w.logs, w.said()]).toEqual(['running', true, 2, 2, [], [], []])
  expect(prompts(w).at(-1)).toContain('The last session of this run ended early.')
  await turn($, w, '', 'error')
  expect([record(w).state, record(w).kind, record(w).auto, w.clears]).toEqual(['stopped', 'context', undefined, 2])
  expect(w.notices).toEqual(['dforge auto run stopped: its context is full · go on with /dforge:cockpit run'])
})

test('context: once, a relay clears it; a failed request at 95 % renews when it was refused as invalid', async ($, on) => {
  const w = await started($, on)
  w.stopReason = 'model_context_window_exceeded'
  await turn($, w, '', 'error')
  await w.clock.advance(SETTLE)
  expect([record(w).state, record(w).renewed, w.clears]).toEqual(['running', true, 2])
  w.stopReason = null
  await turn($, w, READY, 'answer', () => builds(w))
  expect([record(w).state, record(w).renewed, w.clears]).toEqual(['running', undefined, 3])
  w.tokens = 970_000
  await failsWith($, w, 'invalid_request')
  await w.clock.advance(SETTLE)
  expect([record(w).state, record(w).renewed, w.clears]).toEqual(['running', true, 4])
})

for (const [what, error, agentId] of [
  ['an overloaded API', 'overloaded'],
  ['no failure heard, after 5 s', null],
  ["a sub-agent's invalid request", 'invalid_request', 'a1'],
] as const) {
  test(`context: once, not for ${what} at 97 %: an API error, retried`, async ($, on) => {
    const w = await started($, on)
    w.tokens = 970_000
    await failsWith($, w, error, agentId)
    await w.clock.advance(5000)
    expect([record(w).state, record(w).retries, w.clears]).toEqual(['running', 1, 1])
  })
}

const TOO_LONG = '400 {"type":"error","error":{"type":"invalid_request_error","message":"prompt is too long: 1000321 tokens > 1000000 maximum"}}'
for (const [what, tokens, agentId] of [
  ['a step whose results jumped past the window', 700_000, undefined],
  ['a compaction that failed, of which the host tells as of an agent', 985_000, 'a1'],
] as const) {
  test(`context: once, by the host's own words: ${what}`, async ($, on) => {
    const w = await started($, on)
    w.tokens = tokens
    await failsWith($, w, 'invalid_request', agentId, TOO_LONG)
    await w.clock.advance(5000)
    expect([record(w).state, record(w).retries ?? 0, record(w).renewed, w.clears]).toEqual(['running', 0, true, 2])
    await failsWith($, w, 'invalid_request', agentId, TOO_LONG)
    await w.clock.advance(5000)
    expect([record(w).state, record(w).kind, record(w).auto, w.clears]).toEqual(['stopped', 'context', undefined, 2])
  })
}

test('context: once, held while the composer has words', async ($, on) => {
  const w = await started($, on)
  w.draft = 'wait'
  w.stopReason = 'model_context_window_exceeded'
  await turn($, w, '', 'error')
  expect([record(w).state, record(w).kind, record(w).auto, w.clears]).toEqual(['stopped', 'context', true, 1])
  w.draft = ''
  await w.clock.advance(MINUTE + SETTLE)
  expect([record(w).state, w.clears]).toEqual(['running', 2])
})

test('run: waiting on the owner shows at once and notifies after a minute, by a toast where no channel sends it', async ($, on) => {
  const w = await started($, on)
  w.hasChannel = false
  await says($, w, 'busy')
  await says($, w, 'waiting', 'permission prompt')
  expect([record(w).state, w.line]).toEqual(['waiting', 'dforge auto run waits for you: a permission prompt is open'])
  await w.clock.advance(59_000)
  expect(w.toasts).toEqual([])
  await w.clock.advance(1000)
  expect(w.logs).toEqual(['auto run waits for you: a permission prompt is open'])
  await says($, w, 'busy')
  expect([record(w).state, record(w).waitingFor, w.line]).toEqual(['running', undefined, 'dforge auto run · session 1 of 3'])
  await says($, w, 'waiting', 'input needed')
  await w.clock.advance(30_000)
  await says($, w, 'busy')
  await w.clock.advance(120_000)
  expect(w.logs.length).toBe(1)
})

test('run: a clear that is refused is tried once more, then stops the run with its hand-off kept', async ($, on) => {
  const w = await started($, on)
  w.failClears = 1
  await turn($, w, READY, 'answer', () => builds(w))
  await w.clock.advance(5000)
  expect([w.clears, record(w).state]).toEqual([2, 'running'])
  w.failClears = 2
  await turn($, w, READY, 'answer', () => builds(w, BUILT(PLAN_TEXT)))
  await w.clock.advance(60_000)
  expect([w.clears, w.failClears, record(w).state, record(w).kind, record(w).phasesDone]).toEqual([2, 0, 'stopped', 'cockpit', 4])
  expect(record(w).head).toBe((w.detect as any).revision)
})

test('run: a start whose clear is refused leaves nothing behind and says so', async ($, on) => {
  const w = await runSession($, on, { failClears: 2 })
  await picks($, w, 'Auto run')
  await turn($, w, 'The cockpit starts it.')
  await w.clock.advance(5000)
  expect([record(w), w.prompts, w.line]).toEqual([null, [], undefined])
  expect(w.logs.at(-1)).toBe('Auto run not started: the conversation could not be cleared. Type /clear, then press again.')
})

test('run: the first prompt that does not go in stops the run', async ($, on) => {
  const w = await runSession($, on, { dropPrompts: true })
  await picks($, w, 'Auto run')
  await turn($, w, 'The cockpit starts it.')
  expect([record(w).state, record(w).kind]).toEqual(['stopped', 'cockpit'])
})

for (const [reason, kind] of [['clear', 'cleared'], ['resume', 'cleared'], ['prompt_input_exit', 'closed'], ['other', 'closed']] as const) {
  test(`run: the session's end by "${reason}" stops it`, async ($, on) => {
    const w = await started($, on)
    await $.session.end({ reason, sessionId: w.sessionId, resume: { id: w.sessionId } } as any)
    await w.clock.advance(0)
    expect([record(w).state, record(w).kind, w.line]).toEqual(['stopped', kind, undefined])
    await turn($, w, READY)
    expect(w.prompts.length).toBe(1)
  })
}

test('run: a swap of the conversation that another mod vetoes leaves it running', async ($, on) => {
  const w = await started($, on)
  await $.session.load({ id: w.sessionId, messages: [] })
  await w.clock.advance(0)
  expect([record(w).state, w.line]).toEqual(['running', 'dforge auto run · session 1 of 3'])
})

test('run: its session stamps the record each minute, and goes on doing so when the plugin is loaded anew', async ($, on) => {
  const w = await started($, on)
  await says($, w, 'busy')
  await mainStep($)
  let at = record(w).stampedAt
  for (const act of [async () => undefined, () => sessionStart($, START)]) {
    await act()
    await w.clock.advance(60_000)
    expect([record(w).state, record(w).stampedAt > at]).toEqual(['running', true])
    at = record(w).stampedAt
  }
})

test('run: a machine that slept past the stamp does not lose its own run', async ($, on) => {
  const w = await started($, on)
  setRuns(w, { '/repo': { ...record(w), stampedAt: NOW - 3_600_000 } })
  await turn($, w, READY, 'answer', () => builds(w))
  expect([record(w).state, w.clears]).toEqual(['running', 2])
})

test('run: a record another session writes at the same moment is read again, not overwritten', async ($, on) => {
  const w = await runSession($, on)
  w.missedWrites = 2
  await picks($, w, 'Auto run')
  await turn($, w, 'The cockpit starts it.')
  expect(record(w)).toMatchObject({ owner: 'n1', state: 'running' })
})

test('run: its plan is in flight from its first session, so the budget reminder is told', async ($, on) => {
  const w = await started($, on)
  w.tokens = 560_000
  await mainStep($)
  expect(w.said()).toEqual([`${remindOwn('560k', '500k')} ${GOES_ON}`])
})

test('a closed plan gets no run and no new session', async ($, on) => {
  const w = await runSession($, on, { files: { [D1]: CLOSED(PLAN_TEXT, '2026-12-14 — given up') } })
  expect(await answered($, 'run')).toBe('No open plan in docs/dforge. Say what you want to build.')
  for (const label of ['Auto run', 'New session']) {
    expect(isSentBack(await picks($, w, label), 'It is closed. Say what you want to build next.')).toBe(true)
    await turn($, w, 'Asked again.')
    expect([w.toasts, w.clears]).toEqual([[], 0])
  }
})

test('a closed plan stays on show while its run goes on in another session, and goes with it', async ($, on) => {
  const files = { [D1]: CLOSED(PLAN_TEXT, '2026-12-14 — given up'), [SECOND]: { text: OTHER('Other plan'), mtimeMs: NOW - 90_000 } }
  const w = await withRun($, on, { owner: 'theirs' }, { files })
  setPicked(w, { '/repo': D1 })
  const pane = await paneOf($)
  await pane.press({ key: 'pane-refresh' })
  const shows = async () => [await place(pane), await shownTitle(pane)]
  expect([await shows(), record(w).state]).toEqual([['1 of 2', 'Export orders to CSV'], 'running'])
  // It ended there: the run goes, and its plan with it.
  setRuns(w, { '/repo': { ...record(w), state: 'stopped', kind: 'owner' } })
  await w.clock.advance(2000)
  expect([await shows(), record(w)]).toEqual([['', 'Other plan'], null])
})

test('another session: one at work here holds back no plan that the cockpit starts by itself once a run finishes (A3.452)', async ($, on) => {
  const w = await oldRunSession($, on)
  w.cockpitSays = 'Go on with it first'
  await picks($, w, 'Auto run')
  await settles($, w, 'The cockpit settles the old run first.')
  w.agentsList = [{ id: 'bbbb2222', cwd: '/repo', sessionId: 'bbbb2222-0000', kind: 'interactive', status: 'busy' }] as any
  put(w, SECOND.replace('.md', '.verify.md'), REPORT_TEXT.replace(D1, SECOND))
  await settles($, w, 'Verified.')
  expect([w.clears, record(w)?.plan, record(w)?.state]).toEqual([2, D1, 'running'])
})
