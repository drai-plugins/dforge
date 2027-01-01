import { expect, test } from 'claude-code/testing'
import { mergeClaimName, closeWhereWords } from './claims.mjs'
import { checkoutName, keptText } from './kept.mjs'
import { BACKGROUND_WHY, PLACED_LINE } from './run.mjs'
import type { World, Given } from './register.fixture'
import {
  STATE, keptIn, lineAlone, norm, NOW, FOLDER, PLAN_TEXT, NOTE_TEXT, REPORT_TEXT, FINISHED_REPORT, CLOSED, UNMARKED, OTHER, D1, NOTE, REPORT, SECOND, HOME,
  detect, status, CLEAN, world, START, sessionStart, run, PANE, SURFACES, WIDTHS, itemRowsOf, rowText, headline, label, opened, expectState, start, DAY,
  shownTitle, remind, remindPlain, CSV, mainStep, crossesAgain, MINUTE, shell, ownerTypes, FIRST_PROMPT, NEXT_PROMPT, READY, LABELS, QUESTION, record, prompts,
  SETTLE, runSession, says, turn, builtNo, builds, wholeNote, picks, optionOf, isSentBack, started, answered, asked, changed, owners, DEAD, itsWork, askText,
  named, RUN, paneOf, WORKTREE, IN_WORKTREE, NOT_HERE, recordAt, makesWorktree, stands, losesWorktree, WHERE, PLACES, WHERE_ASKED, ELSEWHERE_SAID,
  picksWhere, startedThere, BG_PIECE, BG_REST, BG_HEAD, BG_CONTEXT, BG_FAILED, undriven, BG_PLACES, WORK, PIECE, PIECE_PLAN, PIECE_NOTE, STUDIO, ON, HERE,
  IN_THE_WAY, put, buttonsOf, OLD_RUN, oldRunSession, settles, runsOf, SPELLED, LIVE_THERE, claims, stopsWith, uncommitted, presses, asks, CLAIMS, PR_OPEN,
  HAS_LANDED, BUILT, CSV_PIECE, FEAT, FROM_FEAT, landingFeat, WT_ARGV, WT_STARTED, bgCall, WT_MAIN, inWorktree, BG_SESSION, wtRows, MAIN_COPY, LAND, cardText,
  claimOf, landing, pressKey, BUILT_OTHER, set_builtNo, signed, DONE_PLAN, FROM_MAIN, STEP_OF, branchIs, GREEN, LATER, AFTER, setRuns, linked, DONE, pickedOf,
  eachSecond, handRow, handButtons, setOptions, READ_AGAIN, NOT_TOLD, HALF_BUILT, runsBy, landingRecord, putLanding, shownOf, WT_COPY, BUILT_IN,
} from './register.fixture'

for (const [what, over] of [
  ['killed in a turn, its record still running', { state: 'running' }],
  ['waiting on its owner when it was killed', { state: 'waiting', waitingFor: 'permission prompt' }],
  ['dead in the turn after its stop', { state: 'stopped', kind: 'owner', isTurnOn: true }],
  ['stopped with no list', { state: 'stopped', kind: 'cockpit' }],
] as [string, Record<string, unknown>][]) {
  test(`a session ${what}: Go on asks whose the files are, and carries each answer out`, async ($, on) => {
    const w = await runSession($, on, { status: changed('src/a.ts', 'src/half.ts', 'src/notes.ts') })
    for (const [key, theirs] of [
      ['run-theirs', []],
      ['run-mine', ['src/half.ts', 'src/notes.ts']],
    ] as const) {
      setRuns(w, { '/repo': { ...DEAD, ...over } })
      w.status = changed('src/a.ts', 'src/half.ts', 'src/notes.ts')
      const pane = await asked($, w)
      expect(await named(pane)).toEqual(['src/half.ts', 'src/notes.ts'])
      for (const none of ['run-fresh', 'run-here']) expect(await pane.find({ key: none })).toBe(undefined)
      // What changes between the question and the press is the owner's.
      w.status = changed('src/a.ts', 'src/half.ts', 'src/notes.ts', 'src/late.ts')
      await pane.press({ key })
      await w.clock.advance(SETTLE)
      expect(prompts(w).at(-1)).toBe(`${FIRST_PROMPT}\n${owners('src/a.ts', ...theirs, 'src/late.ts')}\n${itsWork}`)
      expect(record(w)).toMatchObject({ state: 'running', ownerFiles: ['src/a.ts', ...theirs, 'src/late.ts'] })
      expect('leftFiles' in record(w)).toBe(false)
      await pane.unmount()
    }
  })
}

test('at 56 and at 40 columns, and Cancel or Escape changes nothing', async ($, on) => {
  const w = await runSession($, on, { status: changed('src/half.ts', 'src/notes.ts') })
  setRuns(w, { '/repo': { ...DEAD, state: 'stopped', kind: 'closed', ownerFiles: [] } })
  for (const columns of WIDTHS) {
    await answered($, 'run')
    const pane = await $.ui.mount({ ...PANE(columns), surface: 'terminal' })
    const rows = await askText(pane)
    expect(rows.slice(5)).toEqual(
      columns === 56
        ? ['auto mode', '', '▲ The last session ended without saying which of these', 'files are its work:', '  src/half.ts', '  src/notes.ts', "The run's work: the next session takes them up and", 'commits them. Mine: it leaves them alone, and stops if', 'it needs one. Some of each? Commit or stash yours first,', 'then ask again.', 'This conversation is cleared first; /resume brings it', 'back.', '', "[The run's work]  [Mine]  [Cancel]"]
        : expect.any(Array),
    )
    expect(rows.at(-1)).toBe("[The run's work]  [Mine]  [Cancel]")
    // The title's row has the frame of `[Back]` here, which the pane does not draw; R2 of the pictures holds its width.
    for (const row of rows.slice(1)) expect(row.length <= columns).toBe(true)
    await pane.press({ key: 'run-cancel' })
    await pane.unmount()
  }
  expect([w.clears, record(w).state, 'leftFiles' in record(w)]).toEqual([0, 'stopped', false])
})

test("a session whose end was cut off before its files were listed is asked about", async ($, on) => {
  const w = await started($, on)
  w.hold = new Promise(() => {})
  const ending = $.session.end({ reason: 'other', sessionId: w.sessionId, resume: { id: w.sessionId } } as any)
  await w.clock.advance(6000)
  await ending
  expect([record(w).state, record(w).kind, record(w).leftFiles]).toEqual(['stopped', 'closed', undefined])
  w.hold = null
  w.status = changed('src/half.ts')
  expect(await named(await asked($, w))).toEqual(['src/half.ts'])
})

test("The run's work after a hand-off is said to be the run's, which its note does not know", async ($, on) => {
  const w = await runSession($, on, { status: changed('src/half.ts') })
  setRuns(w, { '/repo': { ...DEAD, ownerFiles: [], state: 'stopped', kind: 'cap', cap: 1 } })
  const pane = await asked($, w)
  await pane.press({ key: 'run-theirs' })
  await w.clock.advance(SETTLE)
  expect(prompts(w).at(-1)).toBe(`${FIRST_PROMPT}\n${itsWork}`)
  expect([record(w).state, record(w).cap]).toEqual(['running', 4])
})

for (const [key, theirs, left] of [
  ['run-mine', ['src/half.ts', 'src/notes.ts'], []],
  ['run-theirs', [], ['src/half.ts', 'src/notes.ts']],
] as const) {
  test(`a list that reaches the record before the press does not outvote the owner's answer, ${key}`, async ($, on) => {
    const w = await runSession($, on, { status: changed('src/half.ts', 'src/notes.ts') })
    const stopped = { ...DEAD, state: 'stopped', kind: 'owner', ownerFiles: [] }
    for (const failClears of [2, 0]) {
      setRuns(w, { '/repo': stopped })
      w.status = changed('src/half.ts', 'src/notes.ts')
      const pane = await asked($, w)
      expect(await named(pane)).toEqual(['src/half.ts', 'src/notes.ts'])
      // Its terminal lists everything as it finds the run stopped by another one.
      setRuns(w, { '/repo': { ...stopped, leftFiles: ['src/half.ts', 'src/notes.ts'] } })
      w.status = changed('src/half.ts', 'src/notes.ts', 'src/late.ts')
      w.failClears = failClears
      await pane.press({ key })
      await w.clock.advance(5000)
      // A clear that is refused keeps the answer: the list alone would not ask again.
      if (failClears > 0) expect(record(w)).toEqual({ ...stopped, leftFiles: [...left] })
      else expect(record(w)).toMatchObject({ state: 'running', ownerFiles: [...theirs, 'src/late.ts'] })
      await pane.unmount()
    }
  })
}

test('an answer about a session that another one has followed is asked for again', async ($, on) => {
  const w = await runSession($, on, { status: changed('src/half.ts') })
  const stopped = { ...DEAD, state: 'stopped', kind: 'owner', ownerFiles: [] }
  setRuns(w, { '/repo': stopped })
  const pane = await asked($, w)
  const later = { ...stopped, owner: 'later', sessions: [{ id: 'gone' }, { id: 'later' }], leftFiles: ['src/half.ts'] }
  setRuns(w, { '/repo': later })
  await pane.press({ key: 'run-mine' })
  await w.clock.advance(SETTLE)
  expect([w.logs.at(-1), w.clears, record(w)]).toEqual(['Auto run not started: the run is no longer the one you were asked about. Ask again.', 0, later])
})

test('refused clear: the run stays stopped and asks again', async ($, on) => {
  const w = await runSession($, on, { status: changed('src/half.ts') })
  setRuns(w, { '/repo': { ...DEAD, state: 'stopped', kind: 'closed' } })
  w.failClears = 2
  const pane = await asked($, w)
  await pane.press({ key: 'run-mine' })
  await w.clock.advance(5000)
  expect(record(w)).toEqual({ ...DEAD, state: 'stopped', kind: 'closed' })
  await answered($, 'run')
  expect(await named(pane)).toEqual(['src/half.ts'])
})

for (const [what, untracked] of [
  ['listed by the engine', ['web/app.ts', 'web/new/mine.ts', 'other/x.ts']],
  ['read from the folder', null],
] as const) {
  test(`an untracked folder is named by its files, ${what}`, async ($, on) => {
    const files = { [D1]: UNMARKED, 'web/app.ts': 'x', 'web/new/mine.ts': 'x' }
    const w = await runSession($, on, { files, untracked: untracked === null ? null : [...untracked], status: { changes: [{ path: 'web/', state: 'untracked' }], unpublished: 0 } })
    setRuns(w, { '/repo': { ...DEAD, state: 'stopped', kind: 'closed', ownerFiles: ['web/app.ts'] } })
    const pane = await asked($, w)
    expect(await named(pane)).toEqual(['web/new/mine.ts'])
    await pane.press({ key: 'run-mine' })
    await w.clock.advance(SETTLE)
    expect(record(w).ownerFiles).toEqual(['web/app.ts', 'web/new/mine.ts'])
  })
}

test('a folder of more than 200 files is named with their number, and so is a repository of its own', async ($, on) => {
  const big = Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`web/f${i}.ts`, 'x']))
  const files = { [D1]: UNMARKED, ...big, 'nested/.git/HEAD': 'x', 'nested/a.ts': 'x' }
  const status = { changes: [{ path: 'web/', state: 'untracked' }, { path: 'nested/', state: 'untracked' }], unpublished: 0 }
  const w = await runSession($, on, { files, status })
  setRuns(w, { '/repo': { ...DEAD, state: 'stopped', kind: 'closed', ownerFiles: [] } })
  const pane = await asked($, w)
  expect(await named(pane)).toEqual(['web/ (201 files)', 'nested/'])
  await pane.press({ key: 'run-mine' })
  await w.clock.advance(SETTLE)
  expect(record(w).ownerFiles).toEqual(['web/', 'nested/'])
})

test('the worktree\'s own cockpit shows the plan, its phases and its run; closed, it shows no more', async ($, on) => {
  const w = world(on)
  makesWorktree(w, UNMARKED, PLAN_TEXT)
  stands(w, WORKTREE)
  await sessionStart($, START)
  const pane = await paneOf($)
  expect(await headline(pane, 'plans')).toBe('2 of 4')
  expect((await itemRowsOf(pane, 'plans-row-')).flat()).toContainEqual({ button: 'Auto run', runs: null })
  losesWorktree(w)
  stands(w, '/repo')
  w.files[`/repo/${D1}`] = { text: CLOSED(IN_WORKTREE(PLAN_TEXT), '2026-12-14 — given up'), mtimeMs: NOW + 99 }
  await w.clock.advance(1000)
  expect(await rowText(pane, 'plans')).toEqual(['Say what you want to build.'])
})

test('a plan built elsewhere draws no run of this checkout, is due no hand-off, and the model is not reminded of it', async ($, on) => {
  const w = world(on, { tokens: 560_000 })
  makesWorktree(w, PLAN_TEXT)
  setRuns(w, { '/repo': { ...RUN, owner: 'else' }, [WORKTREE]: { ...RUN, owner: 'else' } })
  await sessionStart($, START)
  await w.clock.advance(1000)
  const pane = await paneOf($)
  expect((await itemRowsOf(pane, 'plans-row-')).flat().filter(one => !Array.isArray(one))).toEqual([])
  expect((await rowText(pane, 'plans')).some(row => row.includes('auto run'))).toBe(false)
  expect(await handRow(pane)).toEqual(['▲ handoff due'])
  await mainStep($)
  expect(w.said()).toEqual([remindPlain('560k', '500k')])
  stands(w, WORKTREE)
  await crossesAgain($, w)
  expect(w.said()).toEqual([remindPlain('560k', '500k'), remind('560k', '500k', `"${CSV}"`)])
})

test('worktree: Where first: Auto run picked in a session opened in the worktree starts there, and leaves the main checkout alone', async ($, on) => {
  const w = await startedThere($, on)
  expect(w.toasts).toEqual([])
  expect([w.clears, prompts(w)]).toEqual([1, [FIRST_PROMPT]])
  expect(recordAt(w, WORKTREE)).toMatchObject({ plan: D1, owner: 'n1', state: 'running', planned: 3 })
  expect(record(w)).toBe(null)
  // Its hand-off stays there. The start of a background session that built it before is over: this run is seen here.
  await turn($, w, READY, 'answer', () => {
    put(w, `${STATE}/background.json`, keptText({ [checkoutName('/repo', WORKTREE)]: { plan: D1, title: CSV, worktree: WORKTREE, id: '5f3a9c1e', profile: null, by: 's0', at: NOW - 600_000, told: 'stopped:1:session:0' } }), NOW)
    w.files[`${WORKTREE}/${D1}`] = { text: IN_WORKTREE(PLAN_TEXT), mtimeMs: NOW + 50 }
    w.files[`${WORKTREE}/${NOTE}`] = { text: wholeNote(w, D1, WORKTREE), mtimeMs: NOW + 30 * DAY }
  })
  expect([prompts(w).at(-1), recordAt(w, WORKTREE).owner]).toEqual([NEXT_PROMPT, 'n2'])
  expect(keptIn(w, `${STATE}/background.json`)).toEqual({})
})

test('worktree: Where first: Build and Where together go back as Where alone; a pick of New worktree that passes sets no wish and starts nothing', async ($, on) => {
  const w = await runSession($, on)
  for (const label of ['Auto run', 'New session']) {
    const [first, second, third] = await picksWhere($, w, label, 'New worktree')
    for (const sent of [first, second]) expect([isSentBack(sent, 'Ask "Build" only after "This checkout".'), sent.deny.includes(`- Header "Where", the question "${WHERE}"`), sent.deny.includes('Header "Build"')]).toEqual([true, true, false])
    expect([third.deny, third.context]).toEqual([undefined, [ELSEWHERE_SAID]])
    await turn($, w, `cd '${WORKTREE}'; claude 'Ask how ${D1} is built (dforge:planning §5).'`)
    expect([w.logs, w.toasts, w.clears, w.prompts, runsOf(w)]).toEqual([[], [], 0, [], {}])
  }
  // Made, and this session moved there all the same: still nothing starts from the pick.
  await picksWhere($, w, 'Auto run', 'New worktree')
  makesWorktree(w)
  stands(w, WORKTREE)
  await turn($, w, 'The worktree is made.')
  expect([w.clears, w.prompts, runsOf(w)]).toEqual([0, [], {}])
})

test('worktree: Where first: Where alone passes and starts nothing; Build alone after This checkout starts here, New session in the worktree builds there', async ($, on) => {
  const w = await runSession($, on)
  for (const where of ['This checkout', 'New worktree']) {
    const called = await picks($, w, where, {}, 'Where', WHERE, PLACES)
    // New worktree: no worktree is made, so its Stop moves nothing.
    expect([called.deny, called.context]).toEqual([undefined, where === 'New worktree' ? [ELSEWHERE_SAID] : undefined])
  }
  await turn($, w, 'Asked.')
  expect(w.enters).toEqual([])
  expect([w.clears, runsOf(w)]).toEqual([0, {}])
  // An answer of the owner's own for where, in the third dialog, starts nothing and says so.
  await picksWhere($, w, 'Auto run', 'in ../orders-2, please')
  await turn($, w, 'Done.')
  expect([w.clears, w.logs.at(-1)]).toEqual([0, 'Auto run not started: the question was not in the words the cockpit reads. Start it with /dforge:cockpit run.'])
  await picks($, w, 'Auto run')
  await turn($, w, 'Done.')
  expect([w.clears, record(w).state]).toEqual([1, 'running'])
})

test('place: a plan of today is asked where it is built and how it lands before Build, once in a session, also when its lines are filled in already (D3.454)', async ($, on) => {
  const today = UNMARKED.replace('**Approved:** 2026-12-10', '**Approved:** 2026-12-10\n**Branch:** feat/export-csv\n**Lands by:** pull request')
  const w = await runSession($, on, { files: { [D1]: today } })
  const build = [{ question: QUESTION, header: 'Build', multiSelect: false, options: LABELS.map(optionOf) }]
  const asks = async (questions: any[], answers: Record<string, string>) => {
    w.dialog = { questions, answers }
    return (await $.tool.call({ tool: 'AskUserQuestion', questions } as any)) as any
  }
  await says($, w, 'busy')
  const back = await asks(build, { [QUESTION]: 'Auto run' })
  expect([isSentBack(back, `- Header "Where", the question "${WHERE}"`), isSentBack(back, '- Header "Landing"')]).toEqual([true, true])
  const landing = 'How should its branch land after the report?'
  const both = [{ question: WHERE, header: 'Where', multiSelect: false, options: ['This checkout', 'New branch', 'New worktree', 'Background'].map(optionOf) }, { question: landing, header: 'Landing', multiSelect: false, options: ['keep', 'merge', 'pull request'].filter(one => back.deny.includes(`"${one}"`)).map(optionOf) }]
  // A session that read the pages without the skill never heard what the cockpit carries out.
  expect((await asks(both, { [WHERE]: 'This checkout', [landing]: 'keep' })).context).toEqual([expect.stringContaining('"merge" says: Merged on this machine; nothing is pushed. `This checkout`: into `main`;'), PLACED_LINE])
  expect((await asks(build, { [QUESTION]: 'Auto run' })).deny).toBe(undefined)
  await turn($, w, 'Done.')
  expect([w.clears, record(w).state]).toEqual([1, 'running'])
})

test('place: a dialog that left out a way to land reaches the owner whole, with no refusal, and its answer counts (D3.458)', async ($, on) => {
  const w = await runSession($, on, { files: { [D1]: UNMARKED.replace('**Approved:** 2026-12-10', '**Approved:** 2026-12-10\n**Lands by:** -') } })
  const landing = 'How should its branch land after the report?'
  const questions = [{ question: WHERE, header: 'Where', multiSelect: false, options: ['This checkout', 'New branch', 'New worktree'].map(optionOf) }, { question: landing, header: 'Landing', multiSelect: false, options: ['merge (Recommended)', 'keep'].map(optionOf) }]
  w.dialog = { questions, answers: { [WHERE]: 'This checkout', [landing]: 'pull request' } }
  await says($, w, 'busy')
  const called = (await $.tool.call({ tool: 'AskUserQuestion', questions } as any)) as any
  expect([called.deny, called.context?.[0]?.includes('"pull request"'), called.context?.at(-1)]).toEqual([undefined, true, PLACED_LINE])
  expect(shownOf(w).labels).toEqual([['This checkout', 'New branch', 'New worktree', 'Background'], ['merge (Recommended)', 'keep', 'pull request']])
})

for (const [name, copy, onRemote, merge, request] of [
  ['on the default branch', { branch: 'main' }, [], /^Merged into `main` on this machine; nothing is pushed\. With `This checkout` nothing is left to land\.$/, /^Pushed, with a pull request into `main` that/],
  ["on a branch of the owner's that the remote lacks", {}, [], /`This checkout`: into `main`; `New branch`, `New worktree`, `Background`: into `feat\/export-csv`\.$/, /^Pushed, with a pull request into `main` that/],
  ["on a branch of the owner's that the remote has", {}, ['refs/remotes/origin/feat/export-csv'], /into `feat\/export-csv`\.$/, /`This checkout`: into `main`; .*: into `feat\/export-csv`\.$/],
  ["on another plan's branch", { branch: 'dforge/other' }, [], /^Merged into `main` on this machine/, /into `main` that/],
  ['with no remote, on a branch of the owner\'s', { defaultBranch: null, remote: null }, ['main'], /`This checkout`: into `main`; .*: into `feat\/export-csv`\.$/, null],
] as [string, Record<string, unknown>, string[], RegExp, RegExp | null][]) {
  test(`place: ${name}: merge and pull request name the branch they go to, though the model wrote another (E3.462)`, async ($, on) => {
    const w = await runSession($, on, { files: { [D1]: UNMARKED.replace('**Approved:** 2026-12-10', '**Approved:** 2026-12-10\n**Lands by:** -') }, detect: detect(copy) })
    w.onProc = argv => (argv[1] === 'for-each-ref' ? { exitCode: 0, stdout: onRemote.map(one => `${one}\n`).join(''), stderr: '' } : undefined)
    const landing = 'How should its branch land after the report?'
    const ways = ['keep', 'merge', ...(request === null ? [] : ['pull request'])]
    const questions = [{ question: WHERE, header: 'Where', multiSelect: false, options: ['This checkout', 'New branch', 'New worktree', 'Background'].map(optionOf) }, { question: landing, header: 'Landing', multiSelect: false, options: ways.map(label => ({ label, description: 'Merged into `trunk`.' })) }]
    w.dialog = { questions, answers: { [WHERE]: 'New branch', [landing]: 'merge' } }
    await says($, w, 'busy')
    expect(((await $.tool.call({ tool: 'AskUserQuestion', questions } as any)) as any).deny).toBe(undefined)
    expect(shownOf(w, 'merge').says).toMatch(merge)
    if (request !== null) expect(shownOf(w, 'pull request').says).toMatch(request)
  })
}

for (const [name, over] of [
  ["on record for another plan", (w: World) => void signed(w, { 'feat/export-csv': '2026-12-11-other' })],
  ["named by another plan's line as made for it", (w: World) => put(w, `/repo/${WORK}/2026-12-11-other/plan.md`, DONE_PLAN('Other', `${FROM_MAIN('feat/export-csv, made for this plan')}\n**Closed:** -`))],
] as [string, (w: World) => void][]) {
  test(`place: a branch ${name} is no base for the next plan: it goes to main, from wherever it is built (E3.462)`, async ($, on) => {
    const w = await runSession($, on, { files: { [D1]: UNMARKED.replace('**Approved:** 2026-12-10', '**Approved:** 2026-12-10\n**Lands by:** -') }, detect: detect({}) })
    over(w)
    await w.clock.advance(SETTLE)
    const landing = 'How should its branch land after the report?'
    const questions = [{ question: WHERE, header: 'Where', multiSelect: false, options: ['This checkout', 'New branch', 'New worktree', 'Background'].map(optionOf) }, { question: landing, header: 'Landing', multiSelect: false, options: ['keep', 'merge', 'pull request'].map(optionOf) }]
    w.dialog = { questions, answers: { [WHERE]: 'New branch', [landing]: 'merge' } }
    await says($, w, 'busy')
    expect(((await $.tool.call({ tool: 'AskUserQuestion', questions } as any)) as any).deny).toBe(undefined)
    expect(shownOf(w, 'merge').says).toMatch(/^Merged into `main` on this machine; nothing is pushed\.(?!.*feat\/export-csv)/)
  })
}

test('worktree: Where first: New session picked in a session opened in the worktree builds there', async ($, on) => {
  const w = await runSession($, on)
  makesWorktree(w)
  stands(w, WORKTREE)
  await picks($, w, 'New session')
  await turn($, w, 'The cockpit starts it.')
  expect([w.clears, prompts(w)]).toEqual([1, [`Build ${D1} (dforge:using-dforge).`]])
})

test('background: Where and run <plan> — a Background pick sets no wish and has the model make the worktree; with none made the Stop starts nothing', async ($, on) => {
  const w = await runSession($, on)
  for (const mode of ['bypassPermissions', 'acceptEdits', 'auto', 'default', 'plan', 'dontAsk']) {
    w.mode = mode
    const called = await picks($, w, 'Background (Recommended)', {}, 'Where', WHERE, BG_PLACES)
    expect([mode, called.deny, called.context ?? []]).toEqual([mode, undefined, [BG_CONTEXT]])
    expect(await stopsWith($, [], 'Not made.')).toBe(undefined)
    await turn($, w, 'Not made.')
    expect([w.clears, w.prompts, w.logs, w.toasts, runsOf(w), w.bgCalls]).toEqual([0, [], [], [], {}, []])
  }
  // Asked with Build at the third dialog, which passes as it is: Background still starts nothing.
  w.mode = 'bypassPermissions'
  const questions = [{ question: QUESTION, header: 'Build', multiSelect: false, options: LABELS.map(optionOf) }, { ...WHERE_ASKED, options: BG_PLACES.map(optionOf) }]
  w.dialog = { questions, answers: { [QUESTION]: 'Auto run', [WHERE]: 'Background (Recommended)' } }
  await says($, w, 'busy')
  const calls: any[] = []
  for (let n = 0; n < 3; n += 1) calls.push(await $.tool.call({ tool: 'AskUserQuestion', questions }))
  expect([typeof calls[0].deny, calls[2].deny, (calls[2].context ?? []).map(undriven)[0]?.startsWith(BG_HEAD)]).toEqual(['string', undefined, true])
  await turn($, w, 'The line.')
  expect([w.clears, runsOf(w)]).toEqual([0, {}])
  // A Where without Background, or with other words for it, reaches the owner with the cockpit's (D3.458).
  for (const options of [['This checkout', 'New worktree'].map(optionOf), BG_PLACES.map(label => ({ label, description: 'x' }))]) {
    w.dialog = { questions: [{ ...WHERE_ASKED, options }], answers: { [WHERE]: 'This checkout' } }
    await says($, w, 'busy')
    const sent = (await $.tool.call({ tool: 'AskUserQuestion', questions: [{ ...WHERE_ASKED, options }] })) as any
    expect([sent.deny, shownOf(w, 'Background').says]).toEqual([undefined, BACKGROUND_WHY])
    await turn($, w, 'Asked again.')
  }
})

test('background: Where and run <plan> — a design\'s part has Background first: another order is put right, Background first passes', async ($, on) => {
  const w = await runSession($, on)
  w.files[`/repo/${D1}`] = { text: PLAN_TEXT.replace('**Approved:** 2026-12-10', '**Design:** docs/dforge/work/2026-12-09-orders/design.md · part 1 of 2\n**Approved:** 2026-12-10'), mtimeMs: NOW + 1 }
  const plain = ['This checkout (Recommended)', 'New worktree', 'Background']
  w.dialog = { questions: [{ ...WHERE_ASKED, options: plain.map(optionOf) }], answers: { [WHERE]: 'This checkout (Recommended)' } }
  await says($, w, 'busy')
  const sent = (await $.tool.call({ tool: 'AskUserQuestion', questions: [{ ...WHERE_ASKED, options: plain.map(optionOf) }] })) as any
  expect([sent.deny, shownOf(w).labels]).toEqual([undefined, [['Background (Recommended)', 'This checkout', 'New worktree']]])
  await turn($, w, 'Asked again.')
  const called = await picks($, w, 'Background (Recommended)', {}, 'Where', WHERE, BG_PLACES)
  expect([called.deny, called.context ?? []]).toEqual([undefined, [BG_CONTEXT]])
})

test('background: Where and run <plan> — with CLAUDE_CONFIG_DIR set a start that failed names the profile and gives a line for each shell', async ($, on) => {
  const w = await runSession($, on, { env: { HOME, CLAUDE_CONFIG_DIR: 'C:\\Users\\me\\.claude-work' } })
  w.mode = 'bypassPermissions'
  await picks($, w, 'Background (Recommended)', {}, 'Where', WHERE, BG_PLACES)
  makesWorktree(w)
  w.bgAnswer = { exitCode: 1, stdout: '', stderr: 'Starting background service…\nnot logged in' }
  const [said, bash, ps] = undriven(await stopsWith($, [], 'Made.')).split('\n')
  expect(said).toBe(`${BG_FAILED('not logged in')} these two lines, last, each alone in backticks, bash first, then PowerShell, and say the rest as background.md says, the profile too: this session's is C:/Users/me/.claude-work, which the lines start; a plain claude may start another profile, and the run with it; claude agents, claude attach and claude stop too need that profile, set as the lines set it.`)
  expect([bash, ps]).toEqual([
    `cd '/repo/.claude/worktrees/${BG_PIECE}' && CLAUDE_CONFIG_DIR='C:/Users/me/.claude-work' command claude ${BG_REST('bypassPermissions')}`,
    `cd '/repo/.claude/worktrees/${BG_PIECE}'; $env:CLAUDE_CONFIG_DIR='C:/Users/me/.claude-work'; claude.exe ${BG_REST('bypassPermissions')}`,
  ])
})

for (const isBusy of [false, true]) {
  test(`background: Where and run <plan> — /dforge:cockpit run <plan> as a first prompt starts that plan's run with no model turn, the session ${isBusy ? 'idle only after it' : 'idle'}`, async ($, on) => {
    const w = await runSession($, on, { env: { HOME, CLAUDE_CONFIG_DIR: '', CLAUDE_JOB_DIR: 'C:\\jobs\\1' } })
    if (isBusy) await says($, w, 'busy')
    expect(await answered($, `run ${D1}`)).toBe(`Auto run starting: ${D1}.`)
    await w.clock.advance(SETTLE)
    if (isBusy) {
      expect([w.clears, record(w)]).toEqual([0, null])
      await says($, w, 'idle')
      await w.clock.advance(SETTLE)
    }
    expect([isBusy, w.clears, prompts(w), w.logs]).toEqual([isBusy, 1, [FIRST_PROMPT], []])
    expect(record(w)).toMatchObject({ plan: D1, state: 'running' })
  })
}

test('background: Where and run <plan> — the command refuses as the pick does, and plain run is as it was', async ($, on) => {
  const w = await runSession($, on, { files: { [D1]: UNMARKED.replace('**Approved:** 2026-12-10\n', '') }, detect: detect({ mainRoot: '/repo' }) })
  expect(await answered($, `run ${D1}`)).toBe(`Auto run not started: Not approved. Read ${D1}, then say that it is approved.`)
  put(w, D1, CLOSED(UNMARKED, '2026-12-14 — given up'))
  expect(await answered($, `run ${D1}`)).toBe('Auto run not started: It is closed. Say what you want to build next.')
  put(w, D1, UNMARKED)
  makesWorktree(w)
  // A plan a worktree of this main checkout builds starts its background session there.
  expect(undriven(await answered($, `run ${D1}`))).toBe(`Background session 5f3a9c1e started in ${WORKTREE}, in auto mode: its run is on and shows in the cockpit; claude attach 5f3a9c1e shows it, claude stop 5f3a9c1e stops it.`)
  w.agentsList = [{ cwd: WORKTREE, kind: 'background', sessionId: '5f3a9c1e-0000', status: 'busy' }]
  expect(undriven(await answered($, `run ${D1}`))).toBe(`Auto run not started: session 5f3a9c1e already stands in ${WORKTREE}. Look in with claude attach 5f3a9c1e.`)
  expect(w.bgCalls.length).toBe(1)
  w.agentsList = []
  expect(await answered($, `run ${FOLDER}/2026-12-11-nothing.md`)).toBe(`Auto run not started: ${FOLDER}/2026-12-11-nothing.md cannot be read. Look whether it is there and whole, then press again.`)
  expect(await answered($, 'run notes.md')).toBe('Auto run not started: no plan here is named "notes.md". /dforge:cockpit run <plan> takes its path or its folder\'s name.')
  expect(await answered($, 'run docs/notes.md')).toBe('Usage: /dforge:cockpit [full | settings | run [<plan>] | stop | resume | handoff | budget <tokens> | deferred]')
  await w.clock.advance(SETTLE)
  expect([w.clears, runsOf(w)['/repo']]).toEqual([0, undefined])
})

test('background: Where and run <plan> — two sessions in two checkouts write their run records at the same moment, and both stand', async ($, on) => {
  const other = '/repo/.claude/worktrees/2026-12-19-1400-other'
  const theirs = { ...RUN, plan: `${WORK}/2026-12-19-1400-other/plan.md`, owner: 'other', sessions: [{ id: 'other' }] }
  const w = await runSession($, on)
  w.dirs.add(other)
  setRuns(w, { [other]: theirs })
  // The other session writes its record between this one's reading and its write: each checkout has a file of its own.
  let isWritten = false
  w.failProject = runs => {
    if (!isWritten && runs['/repo'] !== undefined) {
      isWritten = true
      setRuns(w, { ...runsOf(w), [other]: { ...theirs, phasesDone: 3 } })
    }
    return false
  }
  await runsBy($, w)
  await w.clock.advance(SETTLE)
  expect(isWritten).toBe(true)
  expect([recordAt(w, other)?.phasesDone, recordAt(w, other)?.owner, record(w)?.plan, record(w)?.state]).toEqual([3, 'other', D1, 'running'])
})

test("a run finished here does not hold back one in a worktree, and each checkout keeps its own", async ($, on) => {
  const w = await started($, on, { files: { [D1]: UNMARKED, [SECOND]: { text: OTHER('Other plan'), mtimeMs: NOW - 90_000 } } })
  await turn($, w, 'Verified.', 'answer', () => (w.files[`/repo/${REPORT}`] = { text: REPORT_TEXT, mtimeMs: NOW }))
  expect(record(w).state).toBe('finished')
  delete w.files[`/repo/${REPORT}`]
  makesWorktree(w)
  stands(w, WORKTREE)
  // There the plan has no run yet, whatever this session still holds.
  await $.command.run(run())
  await w.clock.advance(1000)
  const pane = await paneOf($)
  expect((await itemRowsOf(pane, 'plans-row-')).flat().flatMap(one => (Array.isArray(one) ? [] : [one.button]))).toEqual(['Auto run'])
  await picks($, w, 'Auto run')
  await turn($, w, 'The cockpit starts it.')
  expect([record(w).state, record(w).owner]).toEqual(['finished', 'n1'])
  expect(recordAt(w, WORKTREE)).toMatchObject({ state: 'running', owner: 'n2' })
  expect(await lineAlone($, w)).toBe('dforge auto run · session 1 of 3')
})

test("a session that left the run's checkout stops the run; only a fresh session, from that checkout, goes on", async ($, on) => {
  const w = await startedThere($, on)
  await turn($, w, READY, 'answer', () => {
    w.files[`${WORKTREE}/${D1}`] = { text: IN_WORKTREE(PLAN_TEXT), mtimeMs: NOW + 50 }
    w.files[`${WORKTREE}/${NOTE}`] = { text: NOTE_TEXT, mtimeMs: NOW + 30 * DAY }
    stands(w, '/repo')
  })
  expect([w.clears, recordAt(w, WORKTREE).state, recordAt(w, WORKTREE).kind]).toEqual([1, 'stopped', 'moved'])
  expect(w.line).toBe("dforge auto run stopped: its session left the run's checkout · go on with /dforge:cockpit run")
  // Here the words are about this checkout's plan, and nothing is started.
  expect(await answered($, 'run')).toBe(NOT_HERE)
  expect(record(w)).toBe(null)
  stands(w, WORKTREE)
  const pane = await asked($, w)
  expect(await pane.find({ key: 'run-here' })).toBe(undefined)
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  expect([w.clears, recordAt(w, WORKTREE).state, recordAt(w, WORKTREE).owner]).toEqual([2, 'running', 'n2'])
  expect(prompts(w).at(-1)).toContain(NEXT_PROMPT)
})

test("Go on, pressed and then the session gone from the run's checkout, starts nothing and says why", async ($, on) => {
  const w = await startedThere($, on)
  await turn($, w, 'Auto run stopped: Needs the key.')
  const pane = await asked($, w)
  stands(w, '/repo')
  await pane.press({ key: 'run-here' })
  await w.clock.advance(SETTLE)
  expect(w.logs.at(-1)).toBe("Auto run not started: its session left the run's checkout. Go on with it from a session in /repo/.claude/worktrees/export-csv.")
  expect([w.clears, w.prompts.length, recordAt(w, WORKTREE).state, recordAt(w, WORKTREE).kind]).toEqual([1, 1, 'stopped', 'moved'])
})

test('while this session builds in a worktree no other run starts from it', async ($, on) => {
  const w = await startedThere($, on)
  stands(w, '/repo')
  w.files[`/repo/${SECOND}`] = { text: OTHER('Other plan'), mtimeMs: NOW }
  await picks($, w, 'Auto run', {}, 'Build', `How should ${SECOND} be built?`)
  await turn($, w, 'The cockpit starts it.')
  expect([w.logs.at(-1), w.clears, record(w)]).toEqual(['Auto run not started: The auto run is on: session 1 of 3. Let it end, or stop it with /dforge:cockpit stop.', 1, null])
})

test('from another checkout the stop command still reaches the run this session builds, and forgets it', async ($, on) => {
  const w = await startedThere($, on)
  stands(w, '/repo')
  // A stopped run of this checkout is not offered while this session builds another.
  setRuns(w, { ...runsOf(w), '/repo': { ...RUN, owner: 'gone', state: 'stopped', kind: 'closed' } })
  expect(await answered($, 'run')).toBe('Auto run not started: The auto run is on: session 1 of 3. Let it end, or stop it with /dforge:cockpit stop.')
  setRuns(w, { [WORKTREE]: recordAt(w, WORKTREE) })
  expect(await answered($, 'stop')).toBe('Auto run stopped.')
  expect([recordAt(w, WORKTREE).state, recordAt(w, WORKTREE).kind]).toEqual(['stopped', 'owner'])
  expect(await answered($, 'stop')).toBe('Auto run dismissed.')
  expect([recordAt(w, WORKTREE), w.line]).toEqual([null, undefined])
})

test('a checkout the engine cannot describe is no lost worktree', async ($, on) => {
  const w = world(on)
  makesWorktree(w, PLAN_TEXT)
  stands(w, WORKTREE)
  w.failVcs = true
  await sessionStart($, START)
  expect(await headline(await paneOf($), 'plans')).toBe('2 of 4')
})

for (const surface of SURFACES) {
  test(`U1, U2 on ${surface}: a plan of another branch, the branch switched under an open pane, then with a worktree of its own`, async ($, on) => {
    const branched = STUDIO(ON('feat/order-search', PLAN_TEXT))
    const w = world(on, { files: { [PIECE_PLAN]: branched }, detect: detect({ branch: 'feat/order-search' }) })
    await start($, surface)
    const mount = () => $.ui.mount({ ...PANE(), surface })
    let pane = await mount()
    expect(await headline(pane, 'plans')).toBe('2 of 4')
    w.detect = detect({ branch: 'main' })
    await w.clock.advance(1000)
    expect(await headline(pane, 'plans')).toBe('other branch')
    await pane.unmount()
    await expectState($, surface, 'U1')
    pane = await mount()
    // A detached head is no branch of any plan's.
    w.detect = detect({ branch: null })
    await w.clock.advance(1000)
    expect(await headline(pane, 'plans')).toBe('other branch')
    w.detect = detect({ branch: 'feat/order-search' })
    await w.clock.advance(1000)
    expect(await headline(pane, 'plans')).toBe('2 of 4')
    w.detect = detect({ branch: 'main' })
    linked(w, `/repo/.claude/worktrees/${PIECE}`)
    put(w, PIECE_PLAN, STUDIO(ON(`dforge/${PIECE}\n**Worktree:** .claude/worktrees/${PIECE}`, PLAN_TEXT)), NOW + 1)
    await w.clock.advance(1000)
    await pane.unmount()
    await expectState($, surface, 'U2')
  })
}

for (const [where, given] of [['outside Git', { detect: null }], ['a read that fails', { failVcs: true }]] as [string, Given][]) {
  test(`where the engine names no branch the folder alone counts: ${where}`, async ($, on) => {
    world(on, { files: { [PIECE_PLAN]: STUDIO(ON('feat/other', PLAN_TEXT)) }, ...given })
    expect(await headline(await opened($), 'plans')).toBe('2 of 4')
  })
}

test('a plan copied here from another branch gets no run, no due line and no reminder, from anywhere', async ($, on) => {
  const w = world(on, { files: { [PIECE_PLAN]: STUDIO(ON('feat/order-search', UNMARKED)), [PIECE_NOTE]: NOTE_TEXT }, status: CLEAN, tokens: 560_000 })
  w.engine = $
  const pane = await opened($)
  const why = 'Built on feat/order-search. Switch to that branch, then start it.'
  // Its note has a Resume, which says where the work is.
  expect([await buttonsOf(pane), await handRow(pane), await handButtons(pane)]).toEqual([['Resume'], [], ['Hand off']])
  expect(await answered($, 'run')).toBe('Auto run not started: Built on feat/order-search. Switch to that branch, then start it.')
  for (const label of ['Auto run', 'New session']) {
    expect(isSentBack(await picks($, w, label, {}, 'Build', `How should ${PIECE_PLAN} be built?`), `No session can build it here: ${why}`)).toBe(true)
    await turn($, w, 'Asked again.')
    expect([w.toasts, w.clears]).toEqual([[], 0])
  }
  expect(w.said()).toEqual([remindPlain('560k', '500k')])
  w.detect = detect({ branch: 'feat/order-search' })
  await w.clock.advance(60_000)
  await crossesAgain($, w)
  expect(w.said()).toEqual([remindPlain('560k', '500k'), remind('560k', '500k', '"Search roadmap"')])
})

test('worktrees: in the worktree of a plan with another branch out a start names the branch, not the folder that it stands in; from the main checkout it names the folder (D3.67)', async ($, on) => {
  const w = await runSession($, on, {})
  inWorktree(w)
  linked(w, WORKTREE)
  w.sessionRoot = WORKTREE
  w.detect = (path: string) => (norm(path).startsWith(WORKTREE) ? { ...WT_COPY, branch: 'fix/tax' } : MAIN_COPY)
  expect(await answered($, `run ${D1}`)).toBe('Auto run not started: Built on dforge/export-csv. Switch to that branch, then start it.')
  expect(isSentBack(await picks($, w, 'New session', {}), 'No session can build it here: Built on dforge/export-csv. Switch to that branch, then start it.')).toBe(true)
  // Plans hands out the plan's path as the session has it there, and not with that folder ahead of it once more.
  put(w, `${WORKTREE}/${REPORT}`, REPORT_TEXT, NOW + 9000)
  await answered($, '')
  const pane = await paneOf($)
  await eachSecond(w, READ_AGAIN)
  const drawn = (await cardText(pane, 'plans')).replace(/\s/g, '')
  expect([drawn, drawn.includes(`${BUILT_IN}/docs`)]).toEqual([expect.stringContaining(`Continue${D1}:`), false])
  await pane.unmount()
  delete w.files[`${WORKTREE}/${REPORT}`]
  w.sessionRoot = '/repo'
  expect(isSentBack(await picks($, w, 'New session', {}), `No session can build it here: Built in ${BUILT_IN}. `)).toBe(true)
})

test('a stopped run whose checkout is on another branch now is not gone on with', async ($, on) => {
  const w = await runSession($, on, { files: { [PIECE_PLAN]: STUDIO(ON(HERE, PLAN_TEXT)), [PIECE_NOTE]: NOTE_TEXT } })
  setRuns(w, { '/repo': { ...RUN, plan: PIECE_PLAN, owner: 'gone', state: 'stopped', kind: 'closed', leftFiles: [] } })
  const pane = await asked($, w)
  w.detect = detect({ branch: 'main' })
  const why = `Auto run not started: Built on ${HERE}. Switch to that branch, then start it.`
  expect(await answered($, 'run')).toBe(why)
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  expect([w.logs.at(-1), w.clears, record(w).state]).toEqual([why, 0, 'stopped'])
})

for (const [layout, first] of [['work', PIECE_PLAN], ['plans', D1]] as const) {
  test(`a second start in a checkout is refused from the pane, the command and the question: the first in ${layout}/`, async ($, on) => {
    const second = `${WORK}/2026-12-18-0900-second/plan.md`
    const w = await runSession($, on, { files: { [first]: { text: ON(HERE, PLAN_TEXT), mtimeMs: NOW - 9000 }, [second]: { text: OTHER('Second piece').replace(' (done)', ''), mtimeMs: NOW - 1000 } } })
    const why = `Auto run not started: ${IN_THE_WAY(CSV)}`
    expect(await answered($, `run ${second}`)).toBe(why)
    await $.command.run(run())
    await w.clock.advance(1000)
    const pane = await paneOf($)
    // The branch's own plan stands first.
    await pane.press({ key: 'plan-next' })
    expect((await rowText(pane, 'plans'))[0]).toBe('Second piece')
    await pane.press({ key: 'run-ask' })
    expect(w.logs.at(-1)).toBe(why)
    for (const label of ['Auto run', 'New session']) {
      expect(isSentBack(await picks($, w, label, {}, 'Build', `How should ${second} be built?`), `"${CSV}" is being built in this checkout.`)).toBe(true)
      await turn($, w, 'Asked again.')
      expect([w.logs.at(-1), w.clears]).toEqual([why, 0])
    }
    // The first goes on, for it is in hand.
    await picks($, w, 'New session', {}, 'Build', `How should ${first} be built?`)
    await turn($, w, 'The cockpit starts it.')
    expect([w.clears, prompts(w).at(-1)]).toEqual([1, `Build ${first} (dforge:using-dforge).`])
    // Closed, it is in nobody's way.
    put(w, first, CLOSED(ON(HERE, PLAN_TEXT), '2026-12-18 — given up'), NOW + 5)
    await picks($, w, 'Auto run', {}, 'Build', `How should ${second} be built?`)
    await turn($, w, 'The cockpit starts it.')
    expect([w.clears, record(w).plan]).toEqual([2, second])
  })
}

test('two builds in hand both go on, and a plan with no Branch line is in nobody\'s way', async ($, on) => {
  const [a, b] = [`${WORK}/2026-12-17-0900-a/plan.md`, `${WORK}/2026-12-17-0901-b/plan.md`]
  const w = await runSession($, on, { files: { [a]: ON(HERE, OTHER('Plan A')), [b]: ON(HERE, OTHER('Plan B')), [D1]: PLAN_TEXT } })
  for (const path of [a, b]) {
    await picks($, w, 'New session', {}, 'Build', `How should ${path} be built?`)
    await turn($, w, 'The cockpit starts it.')
    expect(prompts(w).at(-1)).toBe(`Build ${path} (dforge:using-dforge).`)
  }
  for (const path of [a, b]) delete w.files[`/repo/${path}`]
  put(w, PIECE_PLAN, STUDIO(UNMARKED))
  await picks($, w, 'New session', {}, 'Build', `How should ${PIECE_PLAN} be built?`)
  await turn($, w, 'The cockpit starts it.')
  expect([w.clears, prompts(w).at(-1)]).toEqual([3, `Build ${PIECE_PLAN} (dforge:using-dforge).`])
})

test('with another plan in the way Where is asked alone, and the session opened in the new worktree starts the second build', async ($, on) => {
  const second = `${WORK}/2026-12-18-0900-second/plan.md`
  const tree = '/repo/.claude/worktrees/2026-12-18-0900-second'
  const w = await runSession($, on, { files: { [D1]: ON(HERE, PLAN_TEXT), [second]: OTHER('Second piece').replace(' (done)', '') } })
  const where = `"${CSV}" is being built in this checkout. Where should ${second} be built?`
  for (const answer of ['Not now', 'New worktree']) {
    const called = await picks($, w, answer, {}, 'Where', where, ['Background', 'New worktree', 'Not now'])
    expect(called.deny).toBeUndefined()
    await turn($, w, 'Nothing starts here.')
    expect([w.clears, w.toasts, runsOf(w)]).toEqual([0, [], {}])
  }
  // The worktree has the docs that Git tracks, the first plan with its line among them.
  put(w, `${tree}/${D1}`, ON(HERE, PLAN_TEXT))
  put(w, `${tree}/${second}`, ON('dforge/2026-12-18-0900-second', OTHER('Second piece').replace(' (done)', '')))
  linked(w, tree)
  w.sessionRoot = tree
  w.detect = (path: string) => (norm(path).startsWith(tree) ? detect({ root: tree, mainRoot: '/repo', branch: 'dforge/2026-12-18-0900-second' }) : detect({ mainRoot: '/repo' }))
  await picks($, w, 'Auto run', {}, 'Build', `How should ${second} be built?`)
  await turn($, w, 'The cockpit starts it.')
  expect([w.toasts, w.clears, recordAt(w, tree)?.plan]).toEqual([[], 1, second])
})

// What an older dforge keeps in its profile's store stands under the checkout's path as each session of it spelled that.

test('one checkout, two spellings: a live run kept under the other blocks a start, and is stopped and dismissed under its own key', async ($, on) => {
  const w = await runSession($, on, { files: { [D1]: UNMARKED, [SECOND]: OTHER('Other plan') }, sessionRoot: 'D:/repo', detect: SPELLED })
  w.stored.runs = { 'd:/repo': { ...LIVE_THERE, stampedAt: w.clock.now() } }
  expect(await answered($, `run ${D1}`)).toBe('Auto run not started: A run is on in another session. Let it end, or stop it with /dforge:cockpit stop.')
  expect(await answered($, 'stop')).toBe('Auto run stopped.')
  expect(Object.entries(w.stored.runs as Record<string, any>).map(([at, one]) => [at, one.state, one.kind])).toEqual([['d:/repo', 'stopped', 'owner']])
  // Its session says nothing more: three minutes on, it is dead.
  await w.clock.advance(4 * MINUTE)
  expect(await answered($, 'stop')).toBe('Auto run dismissed.')
  expect([w.stored.runs, w.clears]).toEqual([{}, 0])
})

test('one checkout, two spellings: of two records the live one is shown, else the latest, and the other once that is dismissed', async ($, on) => {
  const w = await runSession($, on, { files: { [D1]: UNMARKED, [SECOND]: OTHER('Other plan') }, sessionRoot: 'D:/repo', detect: SPELLED })
  const mine = { ...OLD_RUN, plan: D1, stampedAt: NOW - 120_000 }
  w.stored.runs = { 'D:/repo': mine, 'd:/repo': { ...LIVE_THERE, stampedAt: NOW - 60_000 } }
  expect(await answered($, 'stop')).toBe('Auto run stopped.')
  const stored = w.stored.runs as Record<string, any>
  expect([stored['d:/repo'].state, stored['D:/repo']]).toEqual(['stopped', mine])
  // Its session says nothing more: three minutes on, it is dead.
  await w.clock.advance(4 * MINUTE)
  expect(await answered($, 'stop')).toBe('Auto run dismissed.')
  expect(w.stored.runs).toEqual({ 'D:/repo': mine })
  expect(await answered($, 'stop')).toBe('Auto run dismissed.')
  expect(w.stored.runs).toEqual({})
})

test('one checkout, two spellings: a run kept under the other is set aside, into the project\'s file, and taken back', async ($, on) => {
  const w = await oldRunSession($, on, { sessionRoot: 'D:/repo', detect: SPELLED })
  setRuns(w, {})
  w.stored.runs = { 'd:/repo': OLD_RUN }
  w.cockpitSays = 'Set it aside'
  await picks($, w, 'Auto run')
  await settles($, w, 'The cockpit settles the old run first.')
  expect(Object.entries(runsOf(w)).map(([at, one]) => [at, one.plan, one.state]).sort()).toEqual([['/repo', D1, 'running'], [`/repo#aside:${SECOND}`, SECOND, 'stopped']].sort())
  expect(w.stored.runs).toEqual({})
  put(w, REPORT, REPORT_TEXT)
  await settles($, w, 'Verified.')
  await picks($, w, 'Auto run', {}, 'Build', `How should ${SECOND} be built?`)
  await settles($, w, 'The cockpit starts it.')
  expect(Object.entries(runsOf(w)).map(([at, one]) => [at, one.plan, one.state])).toEqual([['/repo', SECOND, 'running']])
})

test('one checkout, two spellings: a run set aside under the other is dismissed in Plans, and goes when its plan is closed, once a day has passed over it', async ($, on) => {
  const w = world(on, { files: { [D1]: PLAN_TEXT }, sessionRoot: 'D:/repo', detect: SPELLED })
  const key = `d:/repo#aside:${D1}`
  w.stored.runs = { [key]: { ...OLD_RUN, plan: D1 } }
  const pane = await opened($)
  await pane.press({ key: 'run-dismiss' })
  await w.clock.advance(0)
  expect(w.stored.runs).toEqual({})
  w.stored.runs = { [key]: { ...OLD_RUN, plan: D1 } }
  put(w, D1, CLOSED(PLAN_TEXT, '2026-12-15 — done'))
  await w.clock.advance(2000)
  // Its session may only be asleep: by itself the cockpit takes nothing from it before.
  expect(Object.keys(w.stored.runs as object)).toEqual([key])
  w.stored.runs = { [key]: { ...OLD_RUN, plan: D1, stampedAt: NOW - DAY } }
  put(w, D1, CLOSED(PLAN_TEXT, '2026-12-15 — done and landed'))
  await w.clock.advance(2000)
  expect([w.stored.runs, runsOf(w), w.logs.at(-1)]).toEqual([{}, {}, `the auto run of "${CSV}" is over: its plan is closed.`])
})

test('one checkout, two spellings: the chosen plan is one for both, and the root is where the folder really is', async ($, on) => {
  const w = world(on, { files: { [D1]: PLAN_TEXT, [SECOND]: OTHER('Other plan') }, sessionRoot: 'd:/link', detect: SPELLED, real: { '/link': 'D:\\repo' } })
  w.dirs.add('/link').add('/link/.git')
  w.stored.plans = { 'd:/repo': SECOND }
  const pane = await opened($)
  expect(await shownTitle(pane)).toBe('Other plan')
  await pane.press({ key: 'plan-next' })
  expect(await shownTitle(pane)).toBe(CSV)
  // An older dforge kept it under either spelling; the project has it once.
  expect([pickedOf(w), w.stored.plans]).toEqual([{ '/repo': D1 }, {}])
})

test('one checkout, two spellings: a session that moves to the other one has not left its run', async ($, on) => {
  const w = await started($, on, { sessionRoot: 'D:/repo', detect: SPELLED })
  expect(Object.keys(runsOf(w))).toEqual(['/repo'])
  w.sessionRoot = 'd:/repo'
  await turn($, w, READY, 'answer', () => {
    builds(w)
    w.detect = SPELLED
    put(w, NOTE, wholeNote(w, D1, 'D:/repo'), NOW + 30 * DAY)
  })
  expect([w.clears, Object.entries(runsOf(w)).map(([at, one]) => [at, one.state, one.owner])]).toEqual([2, [['/repo', 'running', 'n2']]])
})

test('background: the words are given: a Where asked as the line under the planning skill says passes the first time', async ($, on) => {
  const w = await runSession($, on)
  const { text } = (await $.skill.prompt({ skill: 'dforge:planning', text: 'Plan.', frontmatter: {}, source: 'plugin', pluginName: 'dforge' } as any)) as any
  const description = /`Background`[^"]*"([^"]+)"/.exec(text)?.[1]
  expect(description).toBe(BACKGROUND_WHY)
  const options = ['This checkout', 'New worktree'].map(optionOf).concat({ label: 'Background', description: description! })
  w.dialog = { questions: [{ ...WHERE_ASKED, options }], answers: { [WHERE]: 'This checkout' } }
  await says($, w, 'busy')
  const called: any = await $.tool.call({ tool: 'AskUserQuestion', questions: [{ ...WHERE_ASKED, options }] })
  expect(called.deny).toBeUndefined()
})

test('worktrees: after a Background pick the Stop starts its session once, with its argv, folder, profile and 30 s, and holds with its id', async ($, on) => {
  const w = await runSession($, on, { env: { HOME, CLAUDE_CONFIG_DIR: 'C:\\Users\\me\\.claude-work' }, detect: detect({ mainRoot: '/repo' }) })
  w.mode = 'bypassPermissions'
  expect((await picks($, w, 'Background (Recommended)', {}, 'Where', WHERE, BG_PLACES)).context).toEqual([BG_CONTEXT])
  makesWorktree(w)
  const block = await stopsWith($, [], 'The worktree is made.')
  expect(bgCall(w)).toEqual([[WT_ARGV('bypassPermissions'), WORKTREE, { CLAUDE_CONFIG_DIR: 'C:\\Users\\me\\.claude-work' }, 30_000]])
  expect(undriven(block)).toBe(`dforge: ${WT_STARTED('bypassPermissions')} claude attach and claude stop need this session's profile, C:/Users/me/.claude-work, set as CLAUDE_CONFIG_DIR. Tell the owner so in a few lines, and give no line to paste.`)
  // Held once: the model's next answer ends the turn, and nothing starts again.
  expect(await stopsWith($, [], 'Started: 5f3a9c1e.')).toBe(undefined)
  expect(w.bgCalls.length).toBe(1)
})

test('worktrees: nothing starts with no live plan, with a session already there, or from a background session; a failed start gives the line', async ($, on) => {
  const w = await runSession($, on)
  w.mode = 'auto'
  // Each pick is of the plan before its worktree is made; the model makes it, or not, in the same turn.
  const pickBg = async (made: () => void) => {
    w.files[`/repo/${D1}`] = { text: UNMARKED, mtimeMs: NOW + (set_builtNo(builtNo + 1)) }
    delete w.files[`${WORKTREE}/${D1}`]
    expect((await picks($, w, 'Background (Recommended)', {}, 'Where', WHERE, BG_PLACES)).context).toEqual([BG_CONTEXT])
    made()
  }
  await pickBg(() => undefined)
  expect(await stopsWith($, [], 'Not made.')).toBe(undefined)
  await turn($, w, 'Not made.')
  // The main copy names it, but its live plan is not there.
  await pickBg(() => (w.files[`/repo/${D1}`] = { text: IN_WORKTREE(UNMARKED), mtimeMs: NOW + (set_builtNo(builtNo + 1)) }))
  expect(await stopsWith($, [], 'Half made.')).toBe(undefined)
  await turn($, w, 'Half made.')
  w.agentsList = [{ cwd: `${WORKTREE}/src`, kind: 'interactive', sessionId: '1a2b3c4d-0000', status: 'idle' }]
  await pickBg(() => makesWorktree(w))
  expect(undriven(await stopsWith($, [], 'Made.'))).toBe(`dforge: nothing was started: session 1a2b3c4d already stands in ${WORKTREE}. Tell the owner so: claude attach 1a2b3c4d shows it.`)
  await turn($, w, 'Made.')
  w.agentsList = []
  w.bgAnswer = { exitCode: 1, stdout: '', stderr: 'Starting background service…\nerror: not logged in\nat x' }
  await pickBg(() => makesWorktree(w))
  const [said, line] = undriven(await stopsWith($, [], 'Made.')).split('\n')
  expect([said, line]).toEqual([`${BG_FAILED('error: not logged in')} this line, last and alone in backticks, and say the rest as background.md says.`, `cd '/repo/.claude/worktrees/${BG_PIECE}'; claude ${BG_REST('auto')}`])
  expect(w.bgCalls.length).toBe(1)
})

test('worktrees: a background session starts no other: with CLAUDE_JOB_DIR set the Stop gives the line', async ($, on) => {
  const w = await runSession($, on, { env: { HOME, CLAUDE_CONFIG_DIR: '', CLAUDE_JOB_DIR: 'C:\\jobs\\1' } })
  w.mode = 'auto'
  await picks($, w, 'Background (Recommended)', {}, 'Where', WHERE, BG_PLACES)
  makesWorktree(w)
  const said = undriven(await stopsWith($, [], 'Made.')).split('\n')[0]
  expect(said).toBe(`${BG_FAILED('this session is itself a background session, and claude --bg from it reaches a hidden second service')} this line, last and alone in backticks, and say the rest as background.md says.`)
  expect(w.bgCalls).toEqual([])
})

/** The background session that `Run in background` starts in the plan's own worktree, where the last one died with the machine: `files` are uncommitted. */
async function beginsAgain($: any, on: any, ...files: string[]) {
  const w = await runSession($, on, { env: { HOME, CLAUDE_CONFIG_DIR: '', CLAUDE_JOB_DIR: 'C:\\jobs\\1' }, status: files.length === 0 ? CLEAN : changed(...files) })
  makesWorktree(w, UNMARKED, HALF_BUILT)
  stands(w, WORKTREE)
  setRuns(w, { [WORKTREE]: { ...DEAD, state: 'running', stampedAt: NOW - 8 * 60 * MINUTE } })
  expect(await answered($, `run ${D1}`)).toBe(`Auto run starting: ${D1}.`)
  await w.clock.advance(SETTLE)
  return w
}

test('background: a run whose session died begins again at once where nothing is uncommitted (F3.320)', async ($, on) => {
  const w = await beginsAgain($, on)
  expect([w.clears, recordAt(w, WORKTREE).state, recordAt(w, WORKTREE).ownerFiles, w.logs.filter(line => /waiting|whose/.test(line))]).toEqual([1, 'running', [], []])
  expect(prompts(w)[0]!.split('\n').at(-1)).toBe(itsWork)
})

test('background: a run whose session died begins again beside its uncommitted files, and its first prompt has them as not known whose (F3.320)', async ($, on) => {
  const w = await beginsAgain($, on, 'src/a.ts', 'src/half.ts', 'src/notes.ts')
  expect([w.clears, recordAt(w, WORKTREE).state, w.logs.filter(line => /waiting|whose/.test(line))]).toEqual([1, 'running', []])
  // Neither the owner's nor surely the run's, and no note tells: what belongs to the phase in hand is its work.
  expect(prompts(w)[0]!.split('\n').slice(-3)).toEqual([owners('src/a.ts'), NOT_TOLD('src/half.ts, src/notes.ts'), itsWork])
  expect(recordAt(w, WORKTREE).ownerFiles).toEqual(['src/a.ts'])
})

test('background: a refused clear leaves the dead run as it was, to be begun again (F3.320)', async ($, on) => {
  const w = await runSession($, on, { env: { HOME, CLAUDE_CONFIG_DIR: '', CLAUDE_JOB_DIR: 'C:\\jobs\\1' }, status: changed('src/half.ts') })
  const dead = { ...DEAD, state: 'stopped', kind: 'closed' }
  setRuns(w, { '/repo': dead })
  w.failClears = 2
  await answered($, `run ${D1}`)
  await w.clock.advance(5000)
  expect([record(w), w.prompts]).toEqual([dead, []])
})

for (const [files, asks] of [[[], false], [['src/half.ts'], true]] as [string[], boolean][])
  test(`in the owner's own terminal a typed run asks before it goes on, and whose the files are only where there are some: ${files.length}`, async ($, on) => {
    const w = await runSession($, on, { status: files.length === 0 ? CLEAN : changed(...files) })
    setRuns(w, { '/repo': { ...DEAD, state: 'stopped', kind: 'closed', ownerFiles: [] } })
    expect(await answered($, `run ${D1}`)).toBe('Cockpit opened.')
    await w.clock.advance(SETTLE)
    const pane = await paneOf($)
    const isWhose = (await askText(pane)).join(' ').includes('src/half.ts')
    expect([w.clears, record(w).state, isWhose]).toEqual([0, 'stopped', asks])
    if (asks) return
    await pane.press({ key: 'run-fresh' })
    await w.clock.advance(SETTLE)
    expect([w.clears, record(w).state]).toEqual([1, 'running'])
  })

test('worktrees: after a New worktree pick the Stop moves this session in once and has it ask Build there; a failed move gives the line', async ($, on) => {
  const w = await runSession($, on)
  const calls = await picksWhere($, w, 'Auto run', 'New worktree')
  expect(calls[2].context).toEqual([ELSEWHERE_SAID])
  makesWorktree(w)
  expect(undriven(await stopsWith($, [], 'Made.'))).toBe(`dforge: this session now stands in ${WORKTREE}: ask Build for ${WORKTREE}/${D1}, as dforge:planning §5 says.`)
  expect([w.enters, await stopsWith($, [], 'Asked.')]).toEqual([[WORKTREE], undefined])
  await turn($, w, 'Asked.')
  w.enterAnswer = { isError: true, result: '<tool_use_error>Not in a git repository</tool_use_error>' }
  await picksWhere($, w, 'Auto run', 'New worktree')
  expect(undriven(await stopsWith($, [], 'Made.'))).toBe(`dforge: this session could not move into ${WORKTREE} (<tool_use_error>Not in a git repository</tool_use_error>). End your message with this line, last and alone in backticks:\ncd '${WORKTREE}'; claude 'Ask how ${WORKTREE}/${D1} is built (dforge:planning §5).'`)
  expect(w.bgCalls).toEqual([])
})

/** A session of the main checkout whose shell alone went into the worktree, where the plan stands and nowhere else. */
const madeThere = (w: World, others: string[] = []) => {
  makesWorktree(w)
  delete w.files[`/repo/${D1}`]
  const listed = ['/repo', ...others, WORKTREE].map(at => `worktree ${at}\nHEAD a1\nbranch refs/heads/${at === '/repo' ? 'main' : 'x'}\n`).join('\n')
  w.onProc = argv => (argv.join(' ').includes('worktree list --porcelain') ? { exitCode: 0, stdout: listed, stderr: '' } : undefined)
}

for (const [label, prompt] of [['Auto run', 'as an auto run'], ['New session', D1]] as const)
  test(`worktrees: ${label} picked in a main checkout for a plan that stands in a worktree alone moves this session in and starts there (D3.460)`, async ($, on) => {
    const w = await runSession($, on)
    madeThere(w)
    w.onEnter = () => stands(w, WORKTREE)
    await picks($, w, label)
    expect(await stopsWith($, [], 'Starts.')).toBe(undefined)
    await turn($, w, 'Starts.')
    expect(w.logs.filter(line => line.includes('not started'))).toEqual([])
    expect([w.enters, w.clears]).toEqual([[WORKTREE], 1])
    expect(prompts(w)[0]).toContain(prompt)
  })

test("another worktree: a move of the cockpit's own hears nothing of a line whose note lies there (B3.489)", async ($, on) => {
  const w = await runSession($, on)
  madeThere(w)
  put(w, `${WORKTREE}/${NOTE}`, NOTE_TEXT, NOW + 5)
  w.onEnter = () => stands(w, WORKTREE)
  await ownerTypes($, `Continue from ${WORKTREE}/${NOTE}: phase 3, streaming writer.`)
  await w.clock.advance(0)
  await picks($, w, 'New session')
  await stopsWith($, [], 'Starts.')
  await w.clock.advance(0)
  expect([w.enters, claims(w)]).toEqual([[WORKTREE], []])
})

test('worktrees: a pick whose plan stands in a worktree that the host does not let this session enter starts nothing here, and gives the line (D3.460)', async ($, on) => {
  const w = await runSession($, on)
  madeThere(w)
  w.enterAnswer = { isError: true, result: 'Not in a git repository' }
  await picks($, w, 'Auto run')
  expect(undriven(await stopsWith($, [], 'Starts.'))).toContain(`cd '${WORKTREE}'; claude `)
  await turn($, w, 'The line.')
  expect([w.clears, w.logs.filter(line => line.includes('not started'))]).toEqual([0, []])
})

test('worktrees: of two that hold the plan the one that its Worktree line names is taken (D3.460)', async ($, on) => {
  const w = await runSession($, on)
  madeThere(w, ['/owner'])
  w.files[`/owner/${D1}`] = { ...w.files[`${WORKTREE}/${D1}`]! }
  w.onEnter = () => stands(w, WORKTREE)
  await picks($, w, 'Auto run')
  await stopsWith($, [], 'Starts.')
  expect(w.enters).toEqual([WORKTREE])
})

test('worktrees: a New worktree pick in Where asked alone, as planning §5 asks it, moves this session in at the Stop', async ($, on) => {
  const w = await runSession($, on)
  expect((await picks($, w, 'New worktree', {}, 'Where', WHERE, PLACES)).context).toEqual([ELSEWHERE_SAID])
  makesWorktree(w)
  expect(undriven(await stopsWith($, [], 'Made.'))).toBe(`dforge: this session now stands in ${WORKTREE}: ask Build for ${WORKTREE}/${D1}, as dforge:planning §5 says.`)
  expect([w.enters, await stopsWith($, [], 'Asked.')]).toEqual([[WORKTREE], undefined])
  expect([w.bgCalls, w.clears]).toEqual([[], 0])
})

test('worktrees: one made on the owner\'s own words, with no pick, moves this session in at the Stop too, however its plan came to name it', async ($, on) => {
  const w = await runSession($, on, { shellAnswer: DONE })
  w.dirs.add('/repo/.claude/worktrees')
  // The model's own words for the folder stand in a variable of its shell.
  const makes = 'git worktree add .claude/worktrees/$P -b dforge/$P 88f3d19'
  w.onRun = () => makesWorktree(w)
  const made = await shell($, { timeout: 1000, command: makes })
  expect(made.context.filter((line: string) => line.includes('a cd takes the shell there and not the session'))).toHaveLength(1)
  expect((await shell($, { timeout: 1000, command: `cd ${WORKTREE} && npm ci` })).context ?? []).toEqual([])
  expect(undriven(await stopsWith($, [], 'Made.'))).toBe(`dforge: this session now stands in ${WORKTREE}: ask Build for ${WORKTREE}/${D1}, as dforge:planning §5 says.`)
  expect([w.enters, await stopsWith($, [], 'Asked.')]).toEqual([[WORKTREE], undefined])
})

test('worktrees: where the install left the shell in the new worktree, it goes back first: the host lets no session enter the folder its shell stands in', async ($, on) => {
  const w = await runSession($, on, { shellAnswer: DONE })
  await picks($, w, 'New worktree', {}, 'Where', WHERE, PLACES)
  makesWorktree(w)
  w.shellAt = `${WORKTREE}/web`
  // The mod's own call is the next command that runs.
  w.onRun = () => (w.shellAt = null)
  expect(await stopsWith($, [], 'Made.')).toContain(`this session now stands in ${WORKTREE}`)
  expect([w.enters, w.ran.map(one => one.tool), w.shellAt]).toEqual([[WORKTREE], ['Bash'], null])
})

test('worktrees: one whose plan names it only after a later call is heard of then; one that no plan names, as a phase built apart has, moves nobody', async ($, on) => {
  const w = await runSession($, on, { shellAnswer: DONE })
  w.dirs.add('/repo/.claude/worktrees')
  w.onRun = () => linked(w, WORKTREE)
  expect((await shell($, { timeout: 1000, command: 'git worktree add .claude/worktrees/export-csv' })).context ?? []).toEqual([])
  w.onRun = () => makesWorktree(w)
  expect((await shell($, { timeout: 1000, command: 'python lines.py' })).context).toHaveLength(1)
  expect(await stopsWith($, [], 'Made.')).toContain('this session now stands in')
  w.onRun = () => linked(w, '/repo/.claude/worktrees/export-csv-p2')
  expect((await shell($, { timeout: 1000, command: 'git worktree add .claude/worktrees/export-csv-p2' })).context ?? []).toEqual([])
  expect([await stopsWith($, [], 'Merged.'), w.enters]).toEqual([undefined, [WORKTREE]])
})

test('worktrees: a plan that the owner turns to says at once who builds it, and a Refresh names Plans when only that has changed (G3.430)', async ($, on) => {
  const w = await runSession($, on, { detect: MAIN_COPY, files: { [SECOND]: OTHER('Other plan') } })
  setOptions(w, { hidden: ['subs'] })
  inWorktree(w)
  w.agentsList = [BG_SESSION]
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(SETTLE)
  const isThere = async () => (await rowText(pane, 'plans')).some(row => row.includes('5f3a9c1e'))
  // From whichever is shown first to the other and back, within the five seconds of the last reading.
  if (await isThere()) await pane.press({ key: 'plan-next' })
  await w.clock.advance(5000)
  expect(await isThere()).toBe(false)
  await pane.press({ key: 'plan-next' })
  await w.clock.advance(0)
  expect(await isThere()).toBe(true)
  setRuns(w, { [WORKTREE]: { ...RUN, owner: '5f3a9c1e-0000' } })
  await pane.press({ key: 'pane-refresh' })
  expect(w.toasts.at(-1)).toBe('Reread: Plans changed')
})

test('worktrees: the main checkout shows the run a background session builds, its session with no run, none, and its report', async ($, on) => {
  const w = await runSession($, on, { detect: MAIN_COPY })
  // Sub-Sessions has the state while it draws this plan's row (G3.82).
  setOptions(w, { hidden: ['subs'] })
  inWorktree(w)
  w.agentsList = [BG_SESSION]
  setRuns(w, { [WORKTREE]: { ...RUN, owner: '5f3a9c1e-0000' } })
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(SETTLE)
  expect(await wtRows(pane)).toEqual(['🚀 auto run session 2 of 3 in the background', 'claude attach 5f3a9c1e'])
  setRuns(w, { [WORKTREE]: { ...RUN, owner: '5f3a9c1e-0000', state: 'waiting', waitingFor: 'permission prompt' } })
  await w.clock.advance(5000)
  expect(await wtRows(pane)).toEqual(['🔔 waits for you', 'a permission prompt is open: answer it in', 'claude attach 5f3a9c1e'])
  setRuns(w, {})
  await w.clock.advance(5000)
  expect(await wtRows(pane)).toEqual(['⏳ session 5f3a9c1e, no run yet', 'its run shows here once it began; to look in:', 'claude attach 5f3a9c1e'])
  // The session went away: listed again only after 30 s.
  w.agentsList = []
  await w.clock.advance(5000)
  expect((await wtRows(pane))[0]).toBe('⏳ session 5f3a9c1e, no run yet')
  await w.clock.advance(30_000)
  expect(await wtRows(pane)).toEqual(['🔔 no session builds it'])
  // A record whose session is gone reads as none.
  setRuns(w, { [WORKTREE]: { ...RUN, owner: '5f3a9c1e-0000', state: 'stopped', kind: 'closed' } })
  await w.clock.advance(5000)
  expect((await wtRows(pane))[0]).toBe('🔔 no session builds it')
  w.files[`${WORKTREE}/docs/dforge/plans/2026-12-10-export-csv.verify.md`] = { text: FINISHED_REPORT, mtimeMs: NOW + 1 }
  await w.clock.advance(5000)
  expect([await wtRows(pane), (await rowText(pane, 'plans')).at(-1)]).toEqual([['✅ verified, not landed yet'], '🚦 gates ● ● ●  3 of 3 pass'])
  expect(await headline(pane, 'plans')).toBe('6 of 6 asks')
})

test('worktrees: Run in background starts the session as the pick does; its row stands in place of the button at once, and a start that failed says why beside it (G3.46)', async ($, on) => {
  const w = await runSession($, on, { detect: detect({ mainRoot: '/repo' }) })
  setOptions(w, { hidden: ['subs'] })
  w.mode = 'acceptEdits'
  inWorktree(w)
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(SETTLE)
  expect(await wtRows(pane)).toEqual(['🔔 no session builds it'])
  await pane.press({ key: 'run-background' })
  await w.clock.advance(0)
  expect(bgCall(w)).toEqual([[WT_ARGV('acceptEdits'), WORKTREE, {}, 30_000]])
  // `claude --bg` named it: no list has to.
  expect(await wtRows(pane)).toEqual(['🚀 auto run session 1 of 3 in the background', 'claude attach 5f3a9c1e'])
  w.agentsList = [BG_SESSION]
  await w.clock.advance(30_000)
  expect(await wtRows(pane)).toEqual(['🚀 auto run session 1 of 3 in the background', 'claude attach 5f3a9c1e'])
  w.agentsList = []
  w.bgAnswer = { exitCode: 1, stdout: '', stderr: 'error: not logged in' }
  await w.clock.advance(30_000)
  await pane.press({ key: 'run-background' })
  await w.clock.advance(0)
  expect(await wtRows(pane)).toEqual(['🔔 no session builds it', 'Background session not started: error: not logged', 'in.', 'Press again once that is mended.'])
  // The words stay, and so does the way to try again.
  await w.clock.advance(60_000)
  expect(await buttonsOf(pane)).toEqual(['Run in background'])
  w.bgAnswer = { exitCode: 0, stdout: 'backgrounded · 5f3a9c1e', stderr: '' }
  setRuns(w, {})
  w.bgBegins = null
  const press = pane.press({ key: 'run-background' })
  await w.clock.advance(5000)
  await press
  expect([(await wtRows(pane))[0], w.bgCalls.length]).toEqual(['⏳ session 5f3a9c1e, no run yet', 3])
})

test('worktrees: a second press of Run in background while the first is at work starts nothing more, and the row says from the first moment that it starts (G3.46)', async ($, on) => {
  const w = await runSession($, on, { detect: detect({ mainRoot: '/repo' }) })
  w.mode = 'acceptEdits'
  inWorktree(w)
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(SETTLE)
  let answer = () => {}
  w.holdProc = argv => (argv[1] === '--bg' ? new Promise(resolve => (answer = resolve)) : undefined)
  let answers = 0
  const press = () => pane.press({ key: 'run-background' }).then(() => (answers += 1))
  const presses = [press(), press()]
  await w.clock.advance(0)
  expect([await wtRows(pane), await buttonsOf(pane)]).toEqual([[expect.stringMatching(/^🔔 no session builds it +starting…$/)], []])
  // The card's own readings meanwhile, each of 5 s, bring no button back.
  await w.clock.advance(12_000)
  expect([await wtRows(pane), await buttonsOf(pane), answers]).toEqual([[expect.stringMatching(/^🔔 no session builds it +starting…$/)], [], 2])
  // The line typed beside it is one start too, and hears how that went.
  const typed = answered($, `run ${D1}`)
  await w.clock.advance(0)
  answer()
  // This plan names no way to land.
  const WONT = '"Export orders to CSV" will not land by itself after its report, as things stand: its plan has no "Lands by" line.'
  expect(undriven(await typed)).toBe(`${WT_STARTED('acceptEdits')} ${WONT}`)
  await Promise.all(presses)
  expect([w.bgCalls.length, (await wtRows(pane))[0]]).toEqual([1, '🚀 auto run session 1 of 3 in the background'])
  // To a press it is said once, in a line of its own: the row says only that the session is there (A3.210).
  expect(w.logs.filter(line => line.includes('will not land'))).toEqual([WONT])
})

/** From the call of `claude --bg` on these sessions stand in the list; the host cuts it when its 30 s are over. */
const isCut = (w: World, ...sessions: Record<string, unknown>[]) => {
  w.bgAnswer = { deny: 'Command timed out after 30000 ms' }
  w.holdProc = argv => {
    if (argv[1] !== '--bg') return undefined
    w.agentsList = sessions as any
    return w.clock.sleep(30_000)
  }
}

test('worktrees: a start that is cut at its limit, or answers in other words, is the background session that stands there now', async ($, on) => {
  const w = await runSession($, on, { detect: detect({ mainRoot: '/repo' }) })
  w.mode = 'acceptEdits'
  await picks($, w, 'Background (Recommended)', {}, 'Where', WHERE, BG_PLACES)
  makesWorktree(w)
  isCut(w, BG_SESSION)
  const stop = stopsWith($, [], 'Made.')
  await w.clock.advance(30_000)
  expect(undriven(await stop)).toBe(`dforge: ${WT_STARTED('acceptEdits')} Tell the owner so in a few lines, and give no line to paste.`)
  await turn($, w, 'Started.')
  w.agentsList = []
  w.bgAnswer = { exitCode: 0, stdout: 'Session 5f3a9c1e now runs by itself', stderr: '' }
  w.holdProc = argv => {
    if (argv[1] === '--bg') w.agentsList = [BG_SESSION as any]
    return undefined
  }
  expect(undriven(await answered($, `run ${D1}`))).toBe(WT_STARTED('acceptEdits'))
  expect(w.bgCalls.length).toBe(2)
})

test("worktrees: a start with no answer and no background session there is told as not known, with no line to paste; the owner's own session there is not it", async ($, on) => {
  const w = await runSession($, on)
  w.mode = 'acceptEdits'
  await picks($, w, 'Background (Recommended)', {}, 'Where', WHERE, BG_PLACES)
  inWorktree(w)
  isCut(w, { ...BG_SESSION, kind: 'interactive' })
  const unknown = 'It is not known whether the background session started: claude --bg gave no answer in 30 s, and no session shows there yet. The Plans card shows it if it comes; if not, start it again.'
  const stop = stopsWith($, [], 'Made.')
  await w.clock.advance(30_000)
  expect(undriven(await stop)).toBe(`dforge: ${unknown} Tell the owner so in a few lines, with /dforge:cockpit run ${D1} as the way to start it again, and give no other line.`)
  await turn($, w, 'Not known.')
  w.agentsList = []
  isCut(w)
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(35_000)
  const press = pressKey(pane, w, 'run-background')
  await w.clock.advance(30_000)
  await press
  expect(await cardText(pane, 'plans')).toContain(`🔔 no session builds it ${unknown}`)
  expect(await buttonsOf(pane)).toEqual(['Run in background'])
  w.agentsList = [BG_SESSION]
  await w.clock.advance(35_000)
  expect((await wtRows(pane))[0]).toBe('⏳ session 5f3a9c1e, no run yet')
})

test('worktrees: a start that the host refuses at once is known to have failed: the line to paste', async ($, on) => {
  const w = await runSession($, on)
  w.mode = 'auto'
  await picks($, w, 'Background (Recommended)', {}, 'Where', WHERE, BG_PLACES)
  makesWorktree(w)
  w.bgAnswer = { deny: 'spawn claude EACCES' }
  const [said, line] = undriven(await stopsWith($, [], 'Made.')).split('\n')
  expect([said, line]).toEqual([`${BG_FAILED('claude could not start')} this line, last and alone in backticks, and say the rest as background.md says.`, `cd '/repo/.claude/worktrees/${BG_PIECE}'; claude ${BG_REST('auto')}`])
})

test('worktrees: the list of sessions has 15 s', async ($, on) => {
  const w = await runSession($, on)
  inWorktree(w)
  const limits: unknown[] = []
  w.holdProc = (argv, init) => {
    if (argv[1] === 'agents') limits.push(init?.timeoutMs)
    return undefined
  }
  await answered($, '')
  await w.clock.advance(SETTLE)
  expect(limits).toEqual([15_000])
})

/** How often the list of sessions was asked for. */
const agentsAsked = (w: World) => w.calls.filter(one => one.startsWith('process claude agents')).length

test('worktrees: a list of sessions that cannot be read is no empty one: Plans says so, offers no start, and asks again once in 30 s (G3.21)', async ($, on) => {
  const w = await runSession($, on)
  inWorktree(w)
  w.agentsList = null as any
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(SETTLE)
  expect(await wtRows(pane)).toEqual(['🔔 its session cannot be looked up', 'claude agents could not be read'])
  expect(await buttonsOf(pane)).toEqual([])
  const before = agentsAsked(w)
  await eachSecond(w, 30_000)
  expect(agentsAsked(w) - before).toBe(1)
  w.agentsList = [BG_SESSION]
  await eachSecond(w, 30_000)
  expect((await wtRows(pane))[0]).toBe('⏳ session 5f3a9c1e, no run yet')
})

test('worktrees: with Plans hidden no list of sessions is asked for; shown again, it is asked for at once (A3.90)', async ($, on) => {
  const w = await runSession($, on)
  inWorktree(w)
  w.agentsList = [BG_SESSION]
  setOptions(w, { hidden: ['plans', 'subs'] })
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(SETTLE)
  await eachSecond(w, 60_000)
  expect(agentsAsked(w)).toBe(0)
  setOptions(w, { hidden: ['subs'] })
  await w.clock.advance(SETTLE)
  expect([agentsAsked(w), (await wtRows(pane))[0]]).toEqual([1, '⏳ session 5f3a9c1e, no run yet'])
})

test('worktrees: a list that is slow to come is waited for, and not asked for anew meanwhile', async ($, on) => {
  const w = await runSession($, on)
  inWorktree(w)
  w.agentsList = [BG_SESSION]
  let answer = () => {}
  w.holdProc = argv => (argv[1] === 'agents' ? new Promise(resolve => (answer = resolve)) : undefined)
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(14_000)
  expect(agentsAsked(w)).toBe(1)
  answer()
  await w.clock.advance(5000)
  expect([agentsAsked(w), (await wtRows(pane))[0]]).toEqual([1, '⏳ session 5f3a9c1e, no run yet'])
})

test('worktrees: a Background pick starts nothing while the list of sessions cannot be read, and gives the line (G3.21)', async ($, on) => {
  const w = await runSession($, on)
  w.mode = 'auto'
  await picks($, w, 'Background (Recommended)', {}, 'Where', WHERE, BG_PLACES)
  makesWorktree(w)
  w.agentsList = null as any
  expect(undriven(await stopsWith($, [], 'Made.')).split('\n')[0]).toBe(`${BG_FAILED('claude agents could not be read, and a session may stand there already')} this line, last and alone in backticks, and say the rest as background.md says.`)
  expect(w.bgCalls).toEqual([])
})

test('worktrees: Run in background on a worktree whose making broke off before the plan was copied says how to finish it', async ($, on) => {
  const w = await runSession($, on)
  inWorktree(w)
  delete w.files[`${WORKTREE}/${D1}`]
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(SETTLE)
  await pressKey(pane, w, 'run-background')
  expect(await cardText(pane, 'plans')).toContain(`Background session not started: its worktree is there without the plan: its making broke off. Say here: finish the worktree of ${BG_PIECE}, as "Make it" in dforge:planning's worktree.md says from step 2 on.`)
  expect(w.bgCalls).toEqual([])
})

test('worktrees: Merge in the main checkout sends its Close into the conversation under 75% of the budget', async ($, on) => {
  const { w, pane } = await landing($, on, '/repo', { tokens: 370_000 })
  expect(await buttonsOf(pane)).toEqual(['Merge', 'Pull request'])
  await pressKey(pane, w, 'land-merge')
  expect([w.clears, prompts(w)]).toEqual([0, [LAND('merge')]])
})

test('worktrees: with no reading of the context nothing is cleared', async ($, on) => {
  const { w, pane } = await landing($, on, '/repo', { tokens: undefined })
  await pressKey(pane, w, 'land-pr')
  expect([w.clears, prompts(w)]).toEqual([0, [LAND('pull request, before the push')]])
})

test('worktrees: over 75% of the budget the conversation is cleared first', async ($, on) => {
  const { w, pane } = await landing($, on, '/repo', { tokens: 380_000 })
  await pressKey(pane, w, 'land-pr')
  expect([w.clears, prompts(w)]).toEqual([1, [LAND('pull request, before the push')]])
})

test('worktrees: Merge in the worktree leaves it first, by ExitWorktree or after its no-op by /cd, then sends its Close', async ($, on) => {
  const { w, pane } = await landing($, on, WORKTREE)
  expect(await buttonsOf(pane)).toContain('Merge')
  expect(await buttonsOf(pane, 'repo-row-')).toEqual(['Leave', 'Copy'])
  await pressKey(pane, w, 'land-merge')
  expect([w.exits, w.cds, w.sessionRoot, prompts(w)]).toEqual([['keep'], ['/repo'], '/repo', [LAND('merge')]])
  expect([...w.logs, ...w.toasts].filter(text => /EnterWorktree/.test(text))).toEqual([])
})

test("worktrees: a plan written and built in a worktree of the owner's, which the main checkout has no copy of, is landed by a press too (E3.456)", async ($, on) => {
  const { w, pane } = await landing($, on, WORKTREE)
  putLanding(w)
  delete w.files[`/repo/${D1}`]
  put(w, `${WORKTREE}/${D1}`, WT_MAIN().replace(/\*\*Worktree:.*\n/, '**From:** main at abc1234\n**Lands by:** pull request\n'), NOW + 5000)
  await w.clock.advance(READ_AGAIN)
  expect(await buttonsOf(pane)).toEqual(['Merge', 'Pull request'])
  await pressKey(pane, w, 'land-pr')
  expect([w.sessionRoot, prompts(w)]).toEqual(['/repo', [LAND('pull request, before the push')]])
  // From the main checkout its file alone says where it stands (E3.457).
  expect(landingRecord(w).at).toBe(WORKTREE)
})

// The home of a landing: the checkout that has the plan's base out (E3.464).
const FEAT_CLAIM = `${CLAIMS}/${mergeClaimName(FEAT)}`
for (const [name, at, exitTo, moves, key] of [
  ['the new worktree, by a session started in the owner\'s', WORKTREE, FEAT, [1, []], 'land-merge'],
  ['the new worktree, by a session started in the main checkout', WORKTREE, '/repo', [1, [FEAT]], 'land-merge'],
  ["the owner's worktree", FEAT, FEAT, [0, []], 'land-merge'],
  ['the main checkout', '/repo', '/repo', [0, [FEAT]], `land-merge-${CSV_PIECE}`],
] as [string, string, string, [number, string[]], string][]) {
  test(`worktrees: a plan made in a worktree of the owner's lands there, Merge pressed in ${name} (E3.464)`, async ($, on) => {
    const { w, pane } = await landingFeat($, on, at)
    w.exitTo = exitTo
    await pressKey(pane, w, key)
    expect([w.sessionRoot, w.exits.length, w.enters, w.cds, prompts(w)]).toEqual([FEAT, ...moves, [], [LAND('merge') + STEP_OF('home')]])
    await mainStep($)
    // One landing at a time in that checkout, and none in the way of another's.
    expect([w.files[FEAT_CLAIM] === undefined, claimOf(w)]).toEqual([false, null])
    expect(w.said().some(one => one.includes(closeWhereWords(FEAT, false)))).toBe(true)
    // Its Landed line stands in the owner's worktree, and every checkout's cockpit tells of it.
    put(w, `${FEAT}/${D1}`, HAS_LANDED(FROM_FEAT(BUILT(PLAN_TEXT))), NOW + 9000)
    await turn($, w, 'Landed: def5678')
    await w.clock.advance(READ_AGAIN)
    expect(landingRecord(w).landing).toEqual({ state: 'landed', by: 'merge', into: 'feat/x', at: expect.any(Number) })
    w.sessionRoot = '/repo'
    await w.clock.advance(2 * READ_AGAIN)
    expect(landingRecord(w).landing.state).toBe('landed')
  })
}

for (const [name, at, exitTo] of [['the new worktree', WORKTREE, WORKTREE], ['the main checkout', '/repo', '/repo']] as [string, string, string][]) {
  test(`worktrees: into a worktree of the owner's whose branch has moved, Merge pressed in ${name} brings the branch up to date where it was built, holds no claim behind that turn, and pressed again merges (E3.490)`, async ($, on) => {
    const { w, pane } = await landingFeat($, on, at)
    const git = w.onProc!
    let isBehind = true
    w.onProc = (argv, ...rest) => (argv.includes('--is-ancestor') && argv.at(-2) === 'refs/heads/feat/x' ? { exitCode: isBehind ? 1 : 0, stdout: '', stderr: '' } : (git as any)(argv, ...rest))
    w.exitTo = exitTo
    const key = at === '/repo' ? `land-merge-${CSV_PIECE}` : 'land-merge'
    await pressKey(pane, w, key)
    expect([w.sessionRoot, prompts(w)]).toEqual([WORKTREE, [LAND('merge') + STEP_OF('branch')]])
    await mainStep($)
    expect(w.said().some(one => one.includes(`the worktree that built the plan, ${WORKTREE}`) && one.includes('its step `branch`') && !one.includes('this same turn'))).toBe(true)
    expect(w.files[FEAT_CLAIM] === undefined).toBe(false)
    isBehind = false
    await turn($, w, 'Brought up to date: 1a2b3c4. Press Merge once more.')
    await turn($, w, 'Something else.')
    expect(w.files[FEAT_CLAIM]).toBe(undefined)
    // The buttons are back.
    await w.clock.advance(READ_AGAIN)
    await pressKey(pane, w, 'land-merge')
    expect([w.sessionRoot, prompts(w).at(-1)]).toEqual([FEAT, LAND('merge') + STEP_OF('home')])
  })
}

test("worktrees: a Pull request pressed for a plan that lands in a worktree of the owner's opens where it was built, with that one busy (E3.489)", async ($, on) => {
  const { w, pane } = await landingFeat($, on, '/repo')
  w.status = uncommitted('src/a.ts') as any
  await pressKey(pane, w, `land-pr-${CSV_PIECE}`)
  expect([w.sessionRoot, prompts(w)]).toEqual([WORKTREE, [LAND('pull request, before the push') + STEP_OF('request')]])
  await mainStep($)
  expect(w.said().some(one => one.includes('its step `request`'))).toBe(true)
  expect(w.files[FEAT_CLAIM]).toBe(undefined)
  // Once it is merged its Close is heard where the base is out, though this session opened it.
  w.status = CLEAN
  for (const at of [FEAT, WORKTREE]) put(w, `${at}/${D1}`, PR_OPEN(FROM_FEAT(BUILT(PLAN_TEXT))), NOW + 9000)
  const git = w.onProc!
  w.onProc = argv => (argv.includes('for-each-ref') && argv.includes('refs/remotes/origin/feat/x') ? { exitCode: 0, stdout: 'refs/remotes/origin/feat/x\n', stderr: '' } : (git as any)(argv))
  await turn($, w, 'Pull request: https://github.com/acme/orders/pull/7')
  await w.clock.advance(READ_AGAIN)
  await pressKey(pane, w, 'land-merged')
  expect([w.sessionRoot, prompts(w).at(-1)]).toEqual([FEAT, LAND('pull request, merged') + STEP_OF('home')])
  await mainStep($)
  expect(w.said().some(one => one.includes(closeWhereWords(FEAT, false)))).toBe(true)
})

test("worktrees: a Pull request for such a landing that broke off once the plan's lines were out where it was built is told, pressed again, what speaks against the branch, and is over once the plan has landed at home (E3.104, E3.489)", async ($, on) => {
  const { w, pane } = await landingFeat($, on, '/repo')
  put(w, `${WORKTREE}/${REPORT}`, GREEN, NOW + 9000)
  put(w, `${WORKTREE}/${D1}`, w.files[`${WORKTREE}/${D1}`]!.text.replace(/\*\*(Branch|Worktree):\*\*.*\n/g, ''), NOW + 9000)
  const git = w.onProc!
  branchIs(w, LATER)
  const branch = w.onProc!
  w.onProc = (argv, ...rest) => (branch as any)(argv, ...rest) ?? (git as any)?.(argv, ...rest)
  await w.clock.advance(READ_AGAIN)
  await pressKey(pane, w, `land-pr-${CSV_PIECE}`)
  expect([w.sessionRoot, prompts(w)]).toEqual([WORKTREE, [LAND('pull request, before the push') + STEP_OF('request')]])
  await mainStep($)
  expect(w.said().filter(one => one.includes('its step `request`') && one.includes(`${AFTER}. Say so and ask them before you land anything.`)).length).toBe(1)
  expect(await buttonsOf(pane)).toContain('Stop')
  // Another session has pressed "It is merged".
  put(w, `${FEAT}/${D1}`, HAS_LANDED(FROM_FEAT(BUILT(PLAN_TEXT))), NOW + 10_000)
  await turn($, w, 'Not landed: a key in src/a.ts')
  await says($, w, 'busy')
  await mainStep($)
  expect(await buttonsOf(pane)).not.toContain('Stop')
})

test("worktrees: a Close typed in the owner's worktree that a plan lands in is told that step's page (E3.489)", async ($, on) => {
  const { w } = await landingFeat($, on, FEAT)
  await ownerTypes($, LAND('merge'))
  await says($, w, 'busy')
  await mainStep($)
  expect(w.said().some(one => one.includes(closeWhereWords(FEAT, false)) && one.includes('its step `home`'))).toBe(true)
})

test("worktrees: a landing in the owner's worktree that broke off between the merge and its commit has not landed, and Merge takes it up at home (E3.490)", async ($, on) => {
  const { w, pane } = await landingFeat($, on, WORKTREE)
  // The merge brought the plan with its lines, and the report.
  put(w, `${FEAT}/${D1}`, w.files[`${WORKTREE}/${D1}`]!.text, NOW + 9000)
  put(w, `${FEAT}/${REPORT}`, FINISHED_REPORT, NOW + 9000)
  await w.clock.advance(READ_AGAIN)
  expect(landingRecord(w).landing.state).not.toBe('landed')
  await pressKey(pane, w, 'land-merge')
  expect([w.sessionRoot, prompts(w)]).toEqual([FEAT, [LAND('merge') + STEP_OF('home')]])
})

for (const [name, branch, act, why] of [
  ["the owner's worktree is on another branch", 'fix/tax', () => undefined, 'the main checkout is on main, not feat/x. Switch it to feat/x, then press again.'],
  ["the owner's worktree has a build in hand", 'feat/x', (w: World) => put(w, `${FEAT}/${SECOND}`, ON('feat/x', BUILT_OTHER), NOW + 5), `${FEAT} has a build in hand: "Other plan". Finish or close it first, then press again.`],
  ["the owner's worktree has uncommitted changes", 'feat/x', (w: World) => void (w.status = uncommitted('src/a.ts')), `${FEAT} has 1 uncommitted change: src/a.ts. Commit or stash them, then press again.`],
] as [string, string, (w: World) => unknown, string][]) {
  // With a build in hand its own pane shows that one, and offers no landing.
  for (const at of name.includes('build') ? [WORKTREE] : [WORKTREE, FEAT]) {
    test(`worktrees: a landing in a worktree of the owner's is refused at ${at === FEAT ? 'that one' : 'the plan\'s own'}: ${name} (E3.464)`, async ($, on) => {
      const { w, pane } = await landingFeat($, on, at, branch)
      act(w)
      await pressKey(pane, w, 'land-merge')
      expect([w.sessionRoot, prompts(w)]).toEqual([at, []])
      expect(await cardText(pane, 'plans')).toContain(`× Not landed: ${why}`)
    })
  }
}
