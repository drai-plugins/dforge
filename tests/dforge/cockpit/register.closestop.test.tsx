import { expect, test } from 'claude-code/testing'
import { mockOf } from './mockups.fixture.mjs'
import type { World } from './register.fixture'
import {
  WHERE, BG_PLACES, makesWorktree, askText, inWorktree, NOW, FOLDER, PLAN_TEXT, NOTE_TEXT, FINISHED_REPORT, BUILT, UNMARKED, OTHER, D1, REPORT, SECOND, detect,
  START, TURN, sessionStart, turnEnd, run, PANE, WIDTHS, headline, label, place, expectCard, passes, CSV, mainStep, DONE, shell, ownerTypes, record, prompts,
  SETTLE, runSession, says, turn, picks, started, answered, asked, RUN, paneOf, WORKTREE, WORK, PIECE, PIECE_PLAN, PIECE_NOTE, STUDIO, ON, put, buttonsOf, next,
  stopsWith, reports, edits, MAIN_COPY, placedAt, MERGE_CLAIM, cardText, claimOf, landing, pressKey, BUILT_OTHER, LANDS, HAS_LANDED, GAP_REPORT, CSV_PIECE,
  landingAt, landingRecord, putLanding, CLOSE_HERE, READ_AGAIN, landsHere, ITEMS, ITEM_FILE, LEFT_OUT, GREEN, OWN_CLOSE, closes, told, NOT_LANDED, OLD_RUN,
  LANDING_VIEW, branchIs, endsRun, lands, putLanded, TO_MEND, KEPT_SAID, MERGED_SAID, PHONE, inFeat, placedFeat, FEAT, claimsIt, UP, THERE, DEFERRED, DONE_PLAN,
  IN_PIECE, IMPORT, SMALL, ROADMAP, IMPORTS, IN_TREE, gitKeeps, KEPT_IMPORT, listRows, defers, pickItem, PLAN_THEM, STAND_IN, NOT_ALONE, IN_TREE_PROMPT,
  setOptions, setRuns, setPicked, BUILT_IN, compacts, SHELL, taskEnds, runsBy, linked, NOT_SENT, denied, TWO_PLANS, followed, STOPPED, asksNow, startsWriting,
  writes, closesHere,
} from './register.fixture'

// ---- What the owner's word ends: the landing, the plan kept to follow it, a pick that has not begun ----

const NO_LONGER = ` ${SECOND} no longer follows it.`
const WAITS_TOO = ` "Other plan" does not start by itself now: /dforge:cockpit run ${SECOND} starts it.`
const NONE_ON = 'No auto run and no landing is on here. There is nothing to stop.'
/** That nothing more of the landing comes, and the other plan has no run. */
async function isOver(w: World, sent: number, why: string) {
  await passes(w, 3 * 60_000)
  expect([closes(w).length, told(w), claimOf(w), w.clears, prompts(w).filter(one => one.startsWith(`Build ${SECOND}`))]).toEqual([sent, NOT_LANDED(why), null, 1, []])
}

for (const isPaneOpen of [false, true]) {
  test(`stop: while the landing waits it ends there, with the pane ${isPaneOpen ? 'open' : 'closed'}; nothing is sent later, and the buttons are there (F3.70, G3.45)`, async ($, on) => {
    const w = await endsRun($, on, { act: w => claimsIt(w) })
    if (isPaneOpen) await answered($, '')
    await w.clock.advance(READ_AGAIN)
    expect(await answered($, 'stop')).toBe(STOPPED)
    delete w.files[MERGE_CLAIM]
    // The answer says it: no notice comes behind it.
    expect(w.notices).toEqual(['dforge auto run finished'])
    await isOver(w, 0, 'you stopped it')
    if (!isPaneOpen) await answered($, '')
    const pane = await paneOf($)
    await w.clock.advance(READ_AGAIN)
    expect(await buttonsOf(pane)).toEqual(expect.arrayContaining(['Merge', 'Pull request']))
    expect(await answered($, 'stop')).toBe(NONE_ON)
  })
}

for (const [name, follows, act, said] of [
  ['it is answered with that landing', false, w => setRuns(w, {}), STOPPED],
  ['the answer names the plan kept to follow too', true, () => {}, `${STOPPED}${NO_LONGER}`],
  ['what that turn had landed by then is told as landed', false, putLanded, `Too late to stop the landing: ${MERGED_SAID}`],
] as [string, boolean, (w: World) => void, string][]) {
  test(`stop: held back by the turn that lands and then sent at once, which cuts that turn off: ${name} (F3.70)`, async ($, on) => {
    const w = await (follows ? followed($, on) : endsRun($, on))
    await says($, w, 'busy')
    await mainStep($)
    act(w)
    await turnEnd($, { ...TURN, answer: '', reason: 'aborted', isAborted: true })
    expect(await answered($, 'stop')).toBe(said)
    // The word was heard once.
    expect(await answered($, 'stop')).toBe(NONE_ON)
  })
}

for (const [name, act, said] of [
  ['what another session lands here is stopped', async (_: any, w: World) => putLanding(w, { piece: 'theirs', title: 'Theirs', landing: { ...LANDING_VIEW, at: w.clock.now() } }), 'The landing of "Theirs" in another session is stopped: it takes no further step.'],
  ['once it was landed by hand all the same it is no word on that landing', async (_: any, w: World) => putLanded(w), NONE_ON],
  ['once its owner has gone on it is no word on that landing', async ($: any, w: World) => (await ownerTypes($, 'Which files did it touch?'), await turn($, w, 'Only src/export.ts.')), NONE_ON],
] as [string, ($: any, w: World) => Promise<void>, string][]) {
  test(`stop: after an Escape in the turn that lands, ${name} (F3.70)`, async ($, on) => {
    const w = await endsRun($, on)
    setRuns(w, {})
    await lands($, w, '', () => {}, 'aborted')
    await act($, w)
    expect(await answered($, 'stop')).toBe(said)
  })
}

test("stop: typed in the owner's worktree, it stops what another session lands there (F3.70)", async ($, on) => {
  const w = await runSession($, on)
  inFeat(w)
  placedFeat(w, FEAT)
  putLanding(w, { worktree: BUILT_IN, title: 'Theirs', landing: { ...LANDING_VIEW, into: 'feat/x', at: w.clock.now() } })
  expect(await answered($, 'stop')).toBe('The landing of "Theirs" in another session is stopped: it takes no further step.')
})

test('stop: typed over the turn that brings the branch up to date, it ends the landing as that turn is over, and gives its claim back (F3.70)', async ($, on) => {
  const w = await endsRun($, on, { refs: { lacks: ['refs/heads/main'] } })
  await says($, w, 'busy')
  await mainStep($)
  w.branch.lacks = []
  await turnEnd($, { ...TURN, answer: UP })
  await says($, w, 'idle')
  expect(await answered($, 'stop')).toBe(STOPPED)
  await isOver(w, 1, 'you stopped it')
})

test('stop: what has landed by then is told as landed (F3.70)', async ($, on) => {
  const w = await followed($, on)
  await says($, w, 'busy')
  await mainStep($)
  putLanded(w)
  await turnEnd($, { ...TURN, answer: 'Merged.\n\nLanded: def5678' })
  await says($, w, 'idle')
  expect(await answered($, 'stop')).toBe(`Too late to stop the landing: ${MERGED_SAID}${NO_LONGER}`)
  await passes(w, 60_000)
  expect([told(w).state, w.clears, prompts(w).length]).toEqual(['landed', 1, 2])
})

test('stop: the plan kept to follow goes with the landing, and the answer names it (F3.70, G3.45)', async ($, on) => {
  const w = await followed($, on, w => (w.draft = 'and then'))
  expect(told(w).state).toBe('waiting')
  expect(await answered($, 'stop')).toBe(`${STOPPED}${NO_LONGER}`)
  w.draft = ''
  await isOver(w, 0, 'you stopped it')
})

// Each state of a landing, by whom it is in hand, and what the owner hears of their press.
const IN_THEIRS = `The landing of "${CSV}" in another session is stopped: it takes no further step.`
const theirsIs = (landing: Record<string, unknown>) => async ($: any, on: any) => {
  const { w, pane } = await landsHere($, on, { [D1]: LANDS('merge'), [REPORT]: GREEN })
  putLanding(w, { landing: { ...landing, at: w.clock.now() } })
  return Object.assign(w, { pane })
}
const asksOnce = async ($: any, on: any) => {
  const w = await endsRun($, on)
  await lands($, w, 'All done here.')
  await w.clock.advance(60_000)
  return w
}
for (const [name, begins, state, said] of [
  ['at work', followed, 'landing', `${STOPPED}${NO_LONGER}`],
  ['waiting', ($: any, on: any) => followed($, on, w => (w.draft = 'and then')), 'waiting', `${STOPPED}${NO_LONGER}`],
  ['asked how it ended', asksOnce, 'asked', STOPPED],
  ['at work, the record of its run gone', async ($: any, on: any) => Object.assign(await followed($, on), { isAlone: true }), 'landing', `${STOPPED}${NO_LONGER}`],
  ["another session's, at work", theirsIs(LANDING_VIEW), 'landing', IN_THEIRS],
  ["another session's, waiting", theirsIs({ state: 'waiting', why: 'the owner is typing' }), 'waiting', IN_THEIRS],
  ["another session's, asked how it ended", theirsIs({ state: 'asked', by: 'merge', into: 'main' }), 'asked', IN_THEIRS],
] as [string, ($: any, on: any) => Promise<World & { isAlone?: boolean; pane?: any }>, string, string][]) {
  test(`stop: the Stop beside a landing ends it, ${name}, and its card says so at once (F3.70)`, async ($, on) => {
    const w = await begins($, on)
    if (w.isAlone) setRuns(w, {})
    setPicked(w, { '/repo': D1 })
    if (w.pane === undefined) await answered($, '')
    const pane = w.pane ?? (await paneOf($))
    await w.clock.advance(READ_AGAIN)
    expect([told(w).state, await buttonsOf(pane)]).toEqual([state, ['Stop']])
    await pane.press({ key: 'run-stop' })
    await w.clock.advance(0)
    expect([w.logs.at(-1), told(w)]).toEqual([said, NOT_LANDED('you stopped it')])
    expect([await headline(pane, 'plans'), await buttonsOf(pane)]).toEqual(['not landed', ['Merge', 'Pull request']])
    const sent = prompts(w).length
    w.draft = ''
    await passes(w, 3 * 60_000)
    expect([prompts(w).length, told(w), record(w)]).toEqual([sent, NOT_LANDED('you stopped it'), null])
  })
}

test("stop: the Stop beside another session's landing leaves this one's own alone", async ($, on) => {
  const w = await endsRun($, on, { act: w => (w.draft = 'and then') })
  const piece = '2026-12-01-other'
  put(w, SECOND, LANDS('merge').replace('# Export orders to CSV', '# Other plan'))
  put(w, `${FOLDER}/${piece}.verify.md`, GREEN.replace(D1, SECOND))
  putLanding(w, { piece, path: SECOND, title: 'Other plan', landing: { ...LANDING_VIEW, at: w.clock.now() } })
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(READ_AGAIN)
  await pressKey(pane, w, 'plan-next')
  await w.clock.advance(READ_AGAIN)
  await pressKey(pane, w, 'run-stop')
  expect([w.logs.at(-1), landingRecord(w, piece).landing.state, told(w).state]).toEqual(['The landing of "Other plan" in another session is stopped: it takes no further step.', 'not landed', 'waiting'])
})

for (const [name, landing, run, said, left] of [
  ['the landing has ended', NOT_LANDED('main has a conflict'), { state: 'finished', plan: D1 }, NONE_ON, NOT_LANDED('main has a conflict')],
  ["another plan's run is on here", LANDING_VIEW, { state: 'running', plan: SECOND }, IN_THEIRS, NOT_LANDED('you stopped it')],
] as [string, Record<string, unknown>, Record<string, unknown>, string, Record<string, unknown>][]) {
  test(`stop: since the Stop beside a landing was drawn ${name}: the press does only what it says, and the run stays`, async ($, on) => {
    const w = await theirsIs(LANDING_VIEW)($, on)
    await w.clock.advance(READ_AGAIN)
    const theirs = { ...OLD_RUN, ...run, stampedAt: w.clock.now() }
    putLanding(w, { landing: { ...landing, at: w.clock.now() } })
    setRuns(w, { '/repo': theirs })
    await w.pane.press({ key: 'run-stop' })
    await w.clock.advance(0)
    expect([w.logs.at(-1), told(w), record(w)?.state]).toEqual([said, left, run.state])
  })
}

test("landing by itself: from the moment its plan has landed to the end of its turn, and after it, a row says what became of it", async ($, on) => {
  const w = await endsRun($, on)
  await answered($, '')
  const pane = await paneOf($)
  // The next look at the other plans' landings is three seconds off.
  await w.clock.advance(READ_AGAIN + 2000)
  await says($, w, 'busy')
  await mainStep($)
  putLanded(w)
  for (const ms of [1000, 500]) await w.clock.advance(ms)
  expect(await cardText(pane, 'plans')).toContain('✅ Export orders to CSV · merged into main')
  await turnEnd($, { ...TURN, answer: 'Merged.\n\nLanded: def5678' })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  expect(await cardText(pane, 'plans')).toContain('✅ Export orders to CSV · merged into main')
})

test("stop: pressed while the landing's turn runs, it lets that turn clean up and land nothing more (F3.70)", async ($, on) => {
  const w = await started($, on, { files: TWO_PLANS, tokens: 100_000, shellAnswer: DONE })
  setRuns(w, { '/repo': { ...record(w), then: SECOND } })
  branchIs(w)
  await turn($, w, 'Verified.', 'answer', () => {
    put(w, D1, LANDS('merge'), NOW + 1000)
    put(w, REPORT, GREEN, NOW + 1000)
  })
  await w.clock.advance(SETTLE)
  setPicked(w, { '/repo': D1 })
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(READ_AGAIN)
  await says($, w, 'busy')
  await mainStep($)
  const runs = (command: string, over: Record<string, unknown> = {}) => shell($, { command, timeout: undefined, ...over })
  expect((await runs('git merge-base --is-ancestor main dforge/x')).deny).toBe(undefined)
  await pressKey(pane, w, 'run-stop')
  expect(w.logs.at(-1)).toBe(`${STOPPED} This session still finishes its turn.${NO_LONGER}`)
  for (const command of ['git merge --ff-only dforge/x', 'git merge-base --is-ancestor origin/main dforge/x && git merge --ff-only dforge/x', 'cd /repo; git push -u origin dforge/x', 'gh pr create --base main']) {
    expect((await runs(command)).deny).toContain('the owner stopped this landing')
  }
  // An agent of that turn's is no way around it, and what puts things back goes through.
  expect((await runs('git merge dforge/x', { agentId: 'a1', tool: 'PowerShell' })).deny).toContain('the owner stopped this landing')
  for (const command of ['git merge --abort', 'git switch dforge/x', 'git status']) expect((await runs(command)).deny).toBe(undefined)
  await turnEnd($, { ...TURN, answer: 'I landed nothing.' })
  await says($, w, 'idle')
  // Nor does a turn that a command of that one wakes.
  await says($, w, 'busy')
  await mainStep($)
  expect((await runs('git push')).deny).toContain('the owner stopped this landing')
  await turnEnd($, { ...TURN, answer: 'The gates have ended.' })
  await says($, w, 'idle')
  await isOver(w, 1, 'you stopped it')
  // The next one is the owner's own.
  await ownerTypes($, 'merge it by hand')
  await says($, w, 'busy')
  await mainStep($)
  expect((await runs('git merge dforge/x')).deny).toBe(undefined)
})

test("stop: typed as /cockpit stop while the landing's turn runs, it is heard in that turn: nothing more is merged or pushed, and nothing is sent later (F3.70)", async ($, on) => {
  const w = await endsRun($, on, { shellAnswer: DONE })
  const denied = async (command: string) => (await shell($, { command, timeout: undefined })).deny
  await says($, w, 'busy')
  await mainStep($)
  expect(await denied('git merge --ff-only dforge/x')).toBe(undefined)
  expect(await answered($, 'stop', true)).toBe(`${STOPPED} This session still finishes its turn.`)
  expect([told(w), claimOf(w)]).toEqual([NOT_LANDED('you stopped it'), null])
  for (const command of ['git merge --ff-only dforge/x', 'git push -u origin dforge/x']) expect(await denied(command)).toContain('the owner stopped this landing')
  await turnEnd($, { ...TURN, answer: 'I landed nothing.' })
  await says($, w, 'idle')
  await isOver(w, 1, 'you stopped it')
})

for (const [name, given] of [
  ['Merge pressed', {}],
  ['Pull request pressed', { by: 'pull request', key: 'land-pr' }],
  ['a Close typed', { typed: CLOSE_HERE('merge') }],
] as [string, Parameters<typeof closesHere>[2]][]) {
  test(`stop: typed as /cockpit stop in the turn of a landing that its owner began, ${name}: nothing more is merged or pushed, and the claim is given back (F3.323)`, async ($, on) => {
    const { w } = await closesHere($, on, given)
    expect([await denied($, 'git merge --ff-only dforge/x'), claimOf(w)?.session]).toEqual([undefined, w.sessionId])
    expect(await answered($, 'stop', true)).toBe(`${STOPPED} This session still finishes its turn.`)
    expect(claimOf(w)).toBe(null)
    for (const command of ['git merge --ff-only dforge/x', 'git push -u origin dforge/x', 'gh pr create --fill']) expect(await denied($, command)).toContain('the owner stopped this landing')
    await turnEnd($, { ...TURN, answer: 'I landed nothing.' })
    await says($, w, 'idle')
    // Between turns nothing lands: there is nothing left to stop.
    expect(await answered($, 'stop')).toBe(NONE_ON)
    await ownerTypes($, CLOSE_HERE('merge'))
    await says($, w, 'busy')
    await mainStep($)
    expect([await denied($, 'git merge --ff-only dforge/x'), claimOf(w)?.session]).toEqual([undefined, w.sessionId])
  })
}

test('stop: words typed into the turn that still runs are no leave to land, nor is the turn that begins with them; the next ones are (F3.70)', async ($, on) => {
  const w = await endsRun($, on, { shellAnswer: DONE })
  const merges = async () => (await shell($, { command: 'git merge --ff-only dforge/x', timeout: undefined })).deny
  await says($, w, 'busy')
  await mainStep($)
  await answered($, 'stop')
  await ownerTypes($, 'What happened?')
  expect(await merges()).toContain('the owner stopped this landing')
  await turnEnd($, { ...TURN, answer: 'I landed nothing.' })
  await mainStep($)
  expect(await merges()).toContain('the owner stopped this landing')
  await turnEnd($, { ...TURN, answer: 'You stopped it.' })
  await says($, w, 'idle')
  await ownerTypes($, 'Merge it after all.')
  await says($, w, 'busy')
  await mainStep($)
  expect(await merges()).toBe(undefined)
})

test("stop: a Close that the owner types into the turn that still runs is their order to land (F3.70)", async ($, on) => {
  const w = await endsRun($, on, { shellAnswer: DONE })
  const merges = async () => (await shell($, { command: 'git merge --ff-only dforge/x', timeout: undefined })).deny
  await says($, w, 'busy')
  await mainStep($)
  await answered($, 'stop')
  expect(await merges()).toContain('the owner stopped this landing')
  await ownerTypes($, CLOSE_HERE('merge'))
  await turnEnd($, { ...TURN, answer: 'I landed nothing.' })
  await mainStep($)
  expect(await merges()).toBe(undefined)
})

test('stop: in the main checkout it reaches the landing that another session carries out there, and no other (F3.70, G3.45)', async ($, on) => {
  const w = await runSession($, on, { files: {}, detect: MAIN_COPY })
  const at = w.clock.now()
  putLanding(w, { landing: { state: 'waiting', why: 'the last look still runs', at } })
  putLanding(w, { piece: 'theirs', title: 'Theirs', root: '/elsewhere', landing: { ...LANDING_VIEW, at } })
  putLanding(w, { piece: 'dead', title: 'Dead', landing: { ...LANDING_VIEW, at: at - 11 * 60_000 } })
  putLanding(w, { piece: 'over', title: 'Over', landing: { state: 'landed', by: 'merge', into: 'main', at } })
  expect(await answered($, 'stop')).toBe(`The landing of "${CSV}" in another session is stopped: it takes no further step.`)
  expect(told(w)).toEqual(NOT_LANDED('you stopped it'))
  expect(['theirs', 'dead', 'over'].map(piece => landingRecord(w, piece).landing.state)).toEqual(['landing', 'landing', 'landed'])
  expect(await answered($, 'stop')).toBe(NONE_ON)
  // The plan kept to follow its run goes with it, and the answer says so.
  setRuns(w, { '/repo': { ...RUN, state: 'finished', owner: 'other', then: SECOND } })
  putLanding(w, { landing: { ...LANDING_VIEW, at } })
  expect(await answered($, 'stop')).toBe(`The landing of "${CSV}" in another session is stopped: it takes no further step.${NO_LONGER}`)
})

/** Carries `act` out in the moment that a file is written while `isDue`: as the run's record comes to say finished, unless told otherwise. Resolves once that is done. */
function asItFinishes(w: World, act: () => Promise<unknown>, at: 'onWritten' | 'onWrite' = 'onWritten', isDue = (): boolean => record(w)?.state === 'finished'): () => Promise<unknown> {
  let done: Promise<unknown> = Promise.reject(new Error('that moment never came'))
  done.catch(() => undefined)
  const waits = () => void (w[at] = () => (isDue() ? void (done = act()) : waits()))
  waits()
  return () => done
}
const reportsNow = (w: World) => {
  put(w, D1, LANDS('merge'), NOW + 1000)
  put(w, REPORT, GREEN, NOW + 1000)
}

for (const [name, act] of [
  ['stop', ($: any) => answered($, 'stop')],
  ['a clear', ($: any) => $.command.run({ command: 'clear' } as any)],
  ['words of theirs', ($: any) => ownerTypes($, 'One thing first.')],
] as [string, ($: any) => Promise<unknown>][]) {
  test(`${name}, typed as the run has just finished and before its landing begins: nothing is sent, and the plan kept to follow does not start (F3.70, G3.45, G3.94)`, async ($, on) => {
    const w = await started($, on, { files: TWO_PLANS, tokens: 100_000 })
    branchIs(w)
    setRuns(w, { '/repo': { ...record(w), then: SECOND } })
    let done = async (): Promise<unknown> => null
    await turn($, w, 'Verified.', 'answer', () => (reportsNow(w), (done = asItFinishes(w, () => act($)))))
    await done()
    await w.clock.advance(3 * SETTLE)
    expect([closes(w), record(w)?.plan === SECOND, w.notices.at(-1)]).toEqual([[], false, expect.stringContaining(WAITS_TOO.trim())])
  })
}

for (const [name, at, isDue, said] of [
  ['before its landing begins', 'onWritten', undefined, 'Not stopped: it has finished. There is nothing left to stop.'],
  // The pane has brought the plan's file up to date: what goes in next is the landing's first word.
  ['as its landing begins', 'onWrite', (w: World) => record(w)?.state === 'finished' && w.calls.at(-1) === `write ${landingAt()}`, `The landing of "${CSV}" is stopped, its branch is kept.`],
] as [string, 'onWritten' | 'onWrite', ((w: World) => boolean) | undefined, string][]) {
  test(`stop: pressed as the run has just finished, ${name}, the pane still showing the button: nothing is sent (F3.70)`, async ($, on) => {
    const w = await started($, on, { files: { [D1]: LANDS('merge', UNMARKED) }, tokens: 100_000 })
    branchIs(w)
    await answered($, '')
    const pane = await paneOf($)
    await pane.press({ key: 'pane-refresh' })
    await w.clock.advance(1000)
    let done = async (): Promise<unknown> => null
    await turn($, w, 'Verified.', 'answer', () => (reportsNow(w), (done = asItFinishes(w, () => pane.press({ key: 'run-stop' }), at, isDue && (() => isDue(w))))))
    await done()
    await w.clock.advance(3 * SETTLE)
    expect([closes(w), w.logs[0]]).toEqual([[], said])
  })
}

test("stop: the disk is busy as it goes in, and the run's end gets there first: the landing that began meanwhile ends (F3.70)", async ($, on) => {
  const w = await started($, on, { files: { [D1]: LANDS('merge', UNMARKED) }, tokens: 100_000 })
  branchIs(w)
  await says($, w, 'busy')
  await mainStep($)
  reportsNow(w)
  await turnEnd($, { ...TURN, answer: 'Verified.' })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE - 50)
  w.failProject = () => true
  const said = answered($, 'stop')
  await w.clock.advance(10)
  w.failProject = null
  await w.clock.advance(3 * SETTLE)
  expect([await said, closes(w), told(w)]).toEqual([`The landing of "${CSV}" is stopped, its branch is kept.`, [], NOT_LANDED('you stopped it')])
})

test('stop: typed as the landing ends: it has landed, and the plan kept to follow does not start (G3.45)', async ($, on) => {
  const w = await followed($, on)
  let done = async (): Promise<unknown> => null
  await turn($, w, 'Landed: abc1234.', 'answer', () => (putLanded(w), (done = asItFinishes(w, () => answered($, 'stop'), 'onWrite'))))
  await w.clock.advance(3 * SETTLE)
  await done()
  await passes(w, 60_000)
  expect([told(w).state, record(w)?.plan === SECOND]).toEqual(['landed', false])
})

test("stop: in a plan's worktree it reaches that plan's landing in another session, and no other's (F3.70)", async ($, on) => {
  const w = await runSession($, on)
  inWorktree(w)
  placedAt(w, WORKTREE)
  const at = w.clock.now()
  putLanding(w, { worktree: WORKTREE.replace('/repo/', ''), landing: { ...LANDING_VIEW, at } })
  putLanding(w, { piece: 'theirs', title: 'Theirs', landing: { ...LANDING_VIEW, at } })
  putLanding(w, { piece: 'far', title: 'Far', worktree: '.claude/worktrees/far', landing: { ...LANDING_VIEW, at } })
  expect(await answered($, 'stop')).toBe(`The landing of "${CSV}" in another session is stopped: it takes no further step.`)
  expect([told(w), ...['theirs', 'far'].map(piece => landingRecord(w, piece).landing.state)]).toEqual([NOT_LANDED('you stopped it'), 'landing', 'landing'])
})

/** The owner's stop in another session, as it stands in the plan's file. */
const stoppedThere = (w: World) => put(w, landingAt(), JSON.stringify({ ...landingRecord(w), landing: { ...NOT_LANDED('you stopped it'), at: w.clock.now() } }), w.clock.now())
test('stop: said in another session while this one waits to land, it is read within a minute, and nothing is sent (F3.70)', async ($, on) => {
  const w = await followed($, on, w => (w.draft = 'and then'))
  stoppedThere(w)
  w.draft = ''
  await isOver(w, 0, 'you stopped it')
  expect(w.notices.at(-1)).toBe(`${KEPT_SAID('you stopped it', false)}${WAITS_TOO}`)
})

test("stop: said in another session while the landing's turn runs, it is read before the next step that lands (F3.70)", async ($, on) => {
  const w = await started($, on, { files: { [D1]: LANDS('merge', UNMARKED) }, tokens: 100_000, shellAnswer: DONE })
  branchIs(w)
  await turn($, w, 'Verified.', 'answer', () => {
    put(w, D1, LANDS('merge'), NOW + 1000)
    put(w, REPORT, GREEN, NOW + 1000)
  })
  await w.clock.advance(SETTLE)
  await says($, w, 'busy')
  await mainStep($)
  const runs = (command: string) => shell($, { command, timeout: undefined })
  expect((await runs('git merge --ff-only dforge/x')).deny).toBe(undefined)
  stoppedThere(w)
  expect((await runs('git status')).deny).toBe(undefined)
  expect((await runs('git merge --ff-only dforge/x')).deny).toContain('the owner stopped this landing')
  expect([told(w), claimOf(w)]).toEqual([NOT_LANDED('you stopped it'), null])
  await turnEnd($, { ...TURN, answer: 'I landed nothing.' })
  await says($, w, 'idle')
  await isOver(w, 1, 'you stopped it')
})

test('stop: what an earlier landing of the plan was stopped with does not stop a later one', async ($, on) => {
  const w = await endsRun($, on, { act: w => stoppedThere(w) })
  expect([closes(w), told(w)]).toEqual([[OWN_CLOSE()], LANDING_VIEW])
  await w.clock.advance(60_000)
  expect(told(w)).toEqual(LANDING_VIEW)
})

for (const [name, queued] of [['alone', false], ['with a prompt of theirs in the queue, which begins its turn at once', true]] as [string, boolean][]) {
  test(`escape: ${name}: the landing ends as its turn is cut off, and the plan kept to follow does not start (G3.45)`, async ($, on) => {
    const w = await followed($, on)
    await says($, w, 'busy')
    await mainStep($)
    if (queued) await ownerTypes($, 'stop, do not merge this yet')
    await turnEnd($, { ...TURN, answer: '', reason: 'aborted', isAborted: true })
    if (queued) {
      await mainStep($)
      await turnEnd($, { ...TURN, answer: 'I merged nothing. The branch stays as it is.' })
    }
    await says($, w, 'idle')
    await isOver(w, 1, 'its turn was interrupted')
    expect(w.notices.at(-1)).toBe(`${KEPT_SAID('its turn was interrupted', false)}${WAITS_TOO}`)
  })
}

for (const [name, answer, why] of [
  ['with no', '', 'its turn was interrupted'],
  ['with no and what to do instead', 'Then I leave the branch as it is.', 'its session did not say how it ended'],
] as [string, string, string][]) {
  test(`escape: a permission prompt of the landing's that the owner answers ${name}: it is not asked to finish what they refused (G3.45)`, async ($, on) => {
    const w = await endsRun($, on)
    await says($, w, 'busy')
    await mainStep($)
    await says($, w, 'waiting', 'permission prompt')
    await says($, w, 'busy')
    await turnEnd($, { ...TURN, answer })
    await says($, w, 'idle')
    await isOver(w, 1, why)
    expect(prompts(w).length).toBe(2)
  })
}

test('escape: what a cut off turn of the landing left running wakes the session, and lands nothing all the same (G3.45)', async ($, on) => {
  const w = await endsRun($, on, { shellAnswer: DONE })
  await lands($, w, '', () => {}, 'aborted')
  await says($, w, 'busy')
  await mainStep($)
  expect((await shell($, { command: 'git merge --ff-only dforge/x', timeout: undefined })).deny).toContain('the owner stopped this landing')
  await turnEnd($, { ...TURN, answer: 'I landed nothing.' })
  await says($, w, 'idle')
  // Their press is the word that lands it.
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(READ_AGAIN)
  await pressKey(pane, w, 'land-merge')
  await says($, w, 'busy')
  await mainStep($)
  expect((await shell($, { command: 'git merge dforge/x', timeout: undefined })).deny).toBe(undefined)
})

for (const [name, act, why] of [
  ['stop', ($: any) => answered($, 'stop'), 'you stopped it'],
  ['a question', ($: any) => ownerTypes($, 'which files did ask 3 touch?'), 'you went on in its session'],
] as [string, ($: any) => Promise<unknown>, string][]) {
  test(`${name}: typed while the conversation is cleared for the landing, nothing is sent into it (F3.70, G3.94)`, async ($, on) => {
    const w = await endsRun($, on, {
      act: w => {
        w.tokens = 400_000
        w.onClear = () => act($)
      },
    })
    await w.clock.advance(3 * SETTLE)
    expect([closes(w), told(w)]).toEqual([[], NOT_LANDED(why)])
  })
}

test('clear: the plan kept to follow does not start in the new conversation, and the owner is told (G3.45)', async ($, on) => {
  const w = await followed($, on, w => (w.draft = 'and then'))
  await $.command.run({ command: 'clear' } as any)
  w.draft = ''
  await passes(w, 3 * 60_000)
  expect([closes(w), told(w), prompts(w).length, w.notices.at(-1)]).toEqual([[], NOT_LANDED('its conversation was left'), 1, `${KEPT_SAID('its conversation was left', false)}${WAITS_TOO}`])
})

for (const [name, act] of [
  ['Escape', async ($: any, w: World) => {
    await mainStep($)
    await turnEnd($, { ...TURN, answer: '', reason: 'aborted', isAborted: true })
    await says($, w, 'idle')
  }],
  ['a clear', async ($: any, w: World) => {
    await mainStep($)
    await turnEnd($, { ...TURN, answer: '', reason: 'error' })
    await says($, w, 'idle')
    await $.command.run({ command: 'clear' } as any)
  }],
  ['stop', async ($: any, w: World) => {
    await mainStep($)
    await turnEnd($, { ...TURN, answer: '', reason: 'error' })
    await says($, w, 'idle')
    await answered($, 'stop')
  }],
] as [string, ($: any, w: World) => Promise<void>][]) {
  for (const pick of ['Background', 'New worktree']) {
    test(`${name}: a ${pick} pick that has not begun goes with it: the next turn's end starts nothing (G3.45)`, async ($, on) => {
      const w = await runSession($, on)
      await picks($, w, pick, {}, 'Where', WHERE, BG_PLACES.map(one => one.replace(' (Recommended)', '')))
      makesWorktree(w)
      await act($, w)
      await says($, w, 'busy')
      await mainStep($)
      expect([await stopsWith($, [], 'Nothing is built.'), w.bgCalls, w.enters]).toEqual([undefined, [], []])
      if (name === 'Escape') expect(w.logs).toEqual([`${pick === 'Background' ? 'Background session' : 'New worktree'} not started: you interrupted the turn that makes its worktree. Say: Ask how ${D1} is built (dforge:planning §5).`])
    })
  }
}

const TAKEN = 'you went on in its session'
test('taken up: a conversation the owner goes on in while the landing waits is theirs: it is not cleared, nothing is sent into it, and the plan kept to follow waits with the landing (G3.94)', async ($, on) => {
  const w = await followed($, on, w => Object.assign(w, { draft: 'which files?', tokens: 400_000 }))
  expect(told(w).state).toBe('waiting')
  w.draft = ''
  await ownerTypes($, 'which files did ask 3 touch?')
  // At once, and not at the next look a minute later: the buttons are there as they read the answer.
  expect(told(w)).toEqual(NOT_LANDED(TAKEN))
  await turn($, w, 'src/export.ts. Shall I show you the mapping?')
  await isOver(w, 0, TAKEN)
  expect(w.notices.at(-1)).toBe(`${KEPT_SAID(TAKEN, false)}${WAITS_TOO}`)
})

test("taken up: a typed Close of the owner's own ends the landing that waits, and keeps its own claim (G3.94)", async ($, on) => {
  const w = await endsRun($, on, { draft: 'Close' })
  w.draft = ''
  await ownerTypes($, CLOSE_HERE('merge'))
  await says($, w, 'busy')
  await mainStep($)
  await w.clock.advance(2 * 60_000)
  expect([told(w), claimOf(w)?.session]).toEqual([NOT_LANDED(TAKEN), w.sessionId])
})

for (const [name, answer] of [['is not asked how it ended', 'b0b1b2b3. I wait for your word.'], ['gets no second prompt once the branch is up to date', UP]] as [string, string][]) {
  test(`taken up: a landing over whose turn the owner typed ${name} (G3.94)`, async ($, on) => {
    const w = await endsRun($, on)
    await says($, w, 'busy')
    await mainStep($)
    await ownerTypes($, 'wait: which commit do you merge?')
    await turnEnd($, { ...TURN, answer })
    await says($, w, 'idle')
    await isOver(w, 1, TAKEN)
  })
}

test('taken up: a landing that went through all the same has landed, and the plan kept to follow waits for its press (G3.94)', async ($, on) => {
  const w = await followed($, on)
  await says($, w, 'busy')
  await mainStep($)
  await ownerTypes($, 'how far is it?')
  putLanded(w)
  await turnEnd($, { ...TURN, answer: 'Merged.\n\nLanded: def5678' })
  await says($, w, 'idle')
  await passes(w, 60_000)
  expect([told(w).state, w.clears, w.notices.at(-1)]).toEqual(['landed', 1, `${MERGED_SAID}${WAITS_TOO}`])
})

test("taken up: the cockpit's own command is no word in the conversation (G3.94)", async ($, on) => {
  const w = await endsRun($, on, { draft: '/dforge:cockpit' })
  w.draft = ''
  await ownerTypes($, '/dforge:cockpit deferred')
  expect(told(w).state).toBe('waiting')
  await w.clock.advance(60_000)
  expect(closes(w)).toEqual([OWN_CLOSE()])
})

test("taken up: words typed while the landing's turn runs do not hide what it said, though their own turn begins right behind it (G3.94)", async ($, on) => {
  const w = await endsRun($, on)
  await says($, w, 'busy')
  await mainStep($)
  await ownerTypes($, 'which lines?')
  await turnEnd($, { ...TURN, answer: 'Not landed: main has a conflict in src/export.ts' })
  await mainStep($)
  await turnEnd($, { ...TURN, answer: 'Lines 4 to 9.' })
  await says($, w, 'idle')
  await passes(w, 60_000)
  expect([closes(w).length, told(w)]).toEqual([1, TO_MEND('main has a conflict in src/export.ts')])
})

test('taken up: words typed in the second after the landing\'s turn do not hide what it said (G3.94)', async ($, on) => {
  const w = await endsRun($, on)
  await says($, w, 'busy')
  await mainStep($)
  await turnEnd($, { ...TURN, answer: 'Not landed: main has a conflict in src/export.ts' })
  await says($, w, 'idle')
  await ownerTypes($, 'which lines?')
  expect(told(w)).toEqual(TO_MEND('main has a conflict in src/export.ts'))
})

for (const [name, text, isTaken] of [
  ['a question', 'which files did ask 3 touch?', true],
  ['"go on", the word that a run waits for', 'go on', false],
] as [string, string, boolean][]) {
  test(`taken up: ${name}, typed before the run has come to its end, its report already there: ${isTaken ? 'nothing lands by itself, and no other plan starts' : 'it lands'} (G3.94)`, async ($, on) => {
    const w = await started($, on, { files: TWO_PLANS, tokens: 100_000 })
    setRuns(w, { '/repo': { ...record(w), then: SECOND } })
    branchIs(w)
    await says($, w, 'busy')
    await mainStep($)
    put(w, D1, LANDS('merge'), NOW + 1000)
    put(w, REPORT, GREEN, NOW + 1000)
    await turnEnd($, { ...TURN, answer: 'Verified.' })
    await says($, w, 'idle')
    await ownerTypes($, text)
    await turn($, w, 'src/export.ts.')
    await w.clock.advance(SETTLE)
    if (!isTaken) return expect([closes(w), told(w)]).toEqual([[OWN_CLOSE()], LANDING_VIEW])
    await isOver(w, 0, TAKEN)
    expect(w.notices).toEqual([`dforge auto run finished. ${KEPT_SAID(TAKEN, false)}${WAITS_TOO}`])
  })
}

test('taken up: words typed as the plan that follows a run is about to start hold it: their conversation is not cleared (G3.94)', async ($, on) => {
  const w = await started($, on, { files: { ...TWO_PLANS, [D1]: LANDS('keep', UNMARKED) }, tokens: 100_000 })
  setRuns(w, { '/repo': { ...record(w), then: SECOND } })
  await turn($, w, 'Verified.', 'answer', () => {
    put(w, D1, LANDS('keep'), NOW + 1000)
    put(w, REPORT, GREEN, NOW + 1000)
  })
  await ownerTypes($, 'show me the report')
  await turn($, w, 'Here it is.')
  await passes(w, 60_000)
  expect([w.clears, w.logs.at(-1)]).toEqual([1, WAITS_TOO.trim()])
})

for (const [name, reason] of [['interrupted its last turn', 'aborted'], ['had interrupted it, and their own prompt brought the report', 'typed']] as [string, string][]) {
  test(`stop: a run whose owner ${name} starts no plan kept to follow it (G3.45)`, async ($, on) => {
    const w = await started($, on, { files: TWO_PLANS, tokens: 100_000 })
    setRuns(w, { '/repo': { ...record(w), then: SECOND } })
    branchIs(w)
    const reports = () => {
      put(w, D1, LANDS('merge'), NOW + 1000)
      put(w, REPORT, GREEN, NOW + 1000)
    }
    await turn($, w, '', 'aborted', reason === 'aborted' ? reports : undefined)
    if (reason === 'typed') {
      await ownerTypes($, 'finish it by hand')
      await turn($, w, 'Verified.', 'answer', reports)
    }
    await passes(w, 60_000)
    expect([w.clears, closes(w), prompts(w).length]).toEqual([1, [], 1])
    expect([...w.logs, ...w.notices].some(one => one.includes(WAITS_TOO.trim()))).toBe(true)
  })
}

// ---- What the owner asks for while a landing has the conversation ----

const LANDS_HERE = `this session lands "${CSV}": let it end, or end it with /cockpit stop.`
/** The landing's prompt is in, and its turn has ended with `reason`: the gates that it left run on, or nothing does. */
async function landsOn($: any, on: any, { files = {}, tasks = [SHELL] as unknown[], reason = 'answer' } = {}) {
  const w = await endsRun($, on, { files: { ...TWO_PLANS, ...files }, shellAnswer: DONE })
  await says($, w, 'busy')
  await mainStep($)
  if (reason === 'answer') await stopsWith($, tasks, 'The gates run.')
  await turnEnd($, { ...TURN, answer: reason === 'answer' ? 'The gates run.' : '', reason })
  await says($, w, 'idle')
  return w
}

test('landing in hand: an auto run and a hand-off asked for while its gates run are refused by its name, it ends as it would have, and the run starts then (F3.300)', async ($, on) => {
  const w = await landsOn($, on)
  await w.clock.advance(60_000)
  expect(await answered($, `run ${SECOND}`)).toBe(`Auto run not started: ${LANDS_HERE}`)
  expect(await answered($, 'run')).toBe(`Auto run not started: ${LANDS_HERE}`)
  expect(await answered($, 'handoff')).toBe(`Not handed off: ${LANDS_HERE}`)
  await w.clock.advance(60_000)
  expect([prompts(w).length, w.clears, told(w)]).toEqual([2, 1, LANDING_VIEW])
  // What the host begins behind the landing's turn is still the landing's.
  await says($, w, 'busy')
  await $.prompt.submit({ text: 'the gates ended', origin: { kind: 'task-notification' } } as any)
  await compacts($, 'auto')
  await mainStep($)
  expect(await answered($, `run ${SECOND}`)).toBe(`Auto run not started: ${LANDS_HERE}`)
  expect([await denied($, 'git push -u origin dforge/x'), await asksNow($), claimOf(w)?.session]).toEqual([undefined, expect.stringContaining('the cockpit sent this landing'), w.sessionId])
  putLanded(w)
  await turnEnd($, { ...TURN, answer: 'Landed: def5678' })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  expect(told(w).state).toBe('landed')
  await runsBy($, w, SECOND)
  await w.clock.advance(SETTLE)
  expect([record(w).plan, record(w).state, prompts(w).at(-1)]).toEqual([SECOND, 'running', expect.stringContaining(`Build ${SECOND}`)])
})

// The landing's turn left commands running: what they come to is seen by their output alone, or by the turn that the host begins as one ends.
for (const [name, tasks, act, isAsked] of [
  ['stopped from the tasks dialog, it is asked within ten seconds how it ended', [SHELL], ($: any, w: World) => writes(w, 'b1', 'tick\n\n[killed]\n'), true],
  ['ended by itself, it waits for the turn that comes of that', [SHELL], ($: any) => taskEnds($, 'b1', 'completed'), false],
  ['stopped, another one of it runs on, and it waits for that', [SHELL, { ...SHELL, id: 'b2' }], ($: any, w: World) => writes(w, 'b1', 'tick\n\n[killed]\n'), false],
] as [string, { id: string }[], ($: any, w: World) => unknown, boolean][]) {
  test(`landing in hand: the shell it waits for was ${name} (G3.487)`, async ($, on) => {
    const w = await endsRun($, on)
    await says($, w, 'busy')
    await mainStep($)
    for (const one of tasks) await startsWriting($, w, one)
    await stopsWith($, tasks, 'The gates run.')
    await turnEnd($, { ...TURN, answer: 'The gates run.' })
    await says($, w, 'idle')
    await w.clock.advance(60_000)
    expect(prompts(w).length).toBe(2)
    await act($, w)
    await w.clock.advance(10_000)
    expect([prompts(w).length, told(w).state]).toEqual(isAsked ? [3, 'asked'] : [2, 'landing'])
    if (isAsked) expect(prompts(w).at(-1)).toContain('ended without one of the four last lines')
  })
}

for (const [label, lead] of [['Auto run', 'Auto run not started'], ['New session', 'New session not started']] as [string, string][]) {
  test(`landing in hand: ${label}, picked before and due now, is not carried out over it (F3.300)`, async ($, on) => {
    const w = await landsOn($, on)
    await picks($, w, label, {}, 'Build', `How should ${SECOND} be built?`)
    await says($, w, 'idle')
    await w.clock.advance(SETTLE)
    expect([w.logs.at(-1), prompts(w).length, w.clears, told(w)]).toEqual([`${lead}: ${LANDS_HERE}`, 2, 1, LANDING_VIEW])
  })
}

test('landing in hand: in the minute after its turn failed, Resume and Plan them are refused by its name too (F3.300)', async ($, on) => {
  const w = await landsOn($, on, { files: { [SECOND.replace('.md', '.handoff.md')]: NOTE_TEXT, ...ROADMAP }, reason: 'error' })
  expect(await answered($, 'resume')).toBe(`Not resumed: ${LANDS_HERE}`)
  await answered($, 'deferred')
  const pane = await paneOf($)
  await pickItem(pane, w, PIECE, 1)
  await pressKey(pane, w, 'deferred-plan')
  expect(await cardText(pane, 'plans')).toContain('× Not planned: this session lands')
  expect([prompts(w).length, w.clears, told(w)]).toEqual([2, 1, LANDING_VIEW])
})

test('landing in hand: Start, pressed in a question that was drawn while the landing still waited, says there why nothing starts (F3.300)', async ($, on) => {
  const w = await endsRun($, on, { files: TWO_PLANS, act: w => claimsIt(w) })
  // The pane stands on the plan whose run is over: the next one is a step away.
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(1000)
  await pressKey(pane, w, 'plan-next')
  expect(await answered($, 'run')).toBe('Cockpit opened.')
  delete w.files[MERGE_CLAIM]
  await w.clock.advance(60_000)
  expect(closes(w)).toEqual([OWN_CLOSE()])
  await pressKey(pane, w, 'run-start')
  await w.clock.advance(SETTLE)
  expect((await askText(pane)).join(' ')).toContain('this session lands')
  expect([prompts(w).length, w.clears, told(w)]).toEqual([2, 1, LANDING_VIEW])
})

test('landing in hand: a start asked for while the landing only waits goes, and the landing ends with its words (F3.300)', async ($, on) => {
  const w = await endsRun($, on, { files: TWO_PLANS, act: w => claimsIt(w) })
  await runsBy($, w, SECOND)
  await w.clock.advance(SETTLE)
  delete w.files[MERGE_CLAIM]
  await turn($, w, 'Phase 1 goes on.')
  await w.clock.advance(60_000)
  expect([closes(w), record(w).plan, told(w).state, told(w).why]).toEqual([[], SECOND, 'not landed', 'the auto run of "Other plan" is on'])
  expect(w.notices).toContain(KEPT_SAID('the auto run of "Other plan" is on', false, D1, 'Stop it first, then press Merge or Pull request.'))
})

test("landing in hand: a turn that another prompt began is not the landing's, though what came of it is not judged yet: the run pushes nothing, and hears no word of the landing (F3.300)", async ($, on) => {
  // The host hands the landing over with another prompt behind its own: nothing that the owner can press leads there.
  let isPassed = false
  on('state.get', { plugin: 'dforge', key: 'carried' }, async (_: unknown, e: any, next: any) => {
    const kept = await next(e)
    if (!isPassed) return kept
    const { shape, value } = kept.value.value
    return { value: { ...kept.value, value: { shape, value: { ...value, landing: { ...value.landing, hasPrompt: false } } } } }
  })
  const w = await landsOn($, on)
  setRuns(w, { '/repo': { ...RUN, plan: SECOND, owner: w.sessionId, stampedAt: w.clock.now() } })
  isPassed = true
  await sessionStart($, START)
  await w.clock.advance(0)
  isPassed = false
  await says($, w, 'busy')
  await mainStep($)
  for (const command of ['git push origin main', 'gh pr merge 12 --squash', 'npm publish']) expect(await denied($, command)).toContain(NOT_SENT)
  expect(await asksNow($)).toContain('this is an auto run')
  await turnEnd($, { ...TURN, answer: 'Phase 1 goes on.' })
  await says($, w, 'idle')
  await passes(w, 52 * 60_000)
  expect(told(w)).toEqual(NOT_LANDED('its session was given other work'))
  expect(prompts(w).filter(one => one.includes('ended without one of the'))).toEqual([])
})

test('deferred: the button opens the list: the main checkout, a worktree, the old file and a kept branch that is out nowhere, old copies passed over', async ($, on) => {
  const old = '# Deferred\n\n## 1. ~~the first~~\n\nWhy it is left: x\n\n## 2. the second\n\nWhy it is left: y\n'
  const { w, pane } = await defers($, on, { ...ROADMAP, ...IN_TREE, 'docs/dforge/deferred.md': old }, { ...KEPT_IMPORT, 'dforge/export-csv': { folder: WORKTREE } })
  // Its own items have a row of their own, which opens the list: a card has one button for it.
  expect(await listRows(pane)).toContain('✅ finished, branch kept')
  expect((await buttonsOf(pane)).filter(one => one === 'Deferred')).toEqual(['Deferred'])
  await pressKey(pane, w, 'deferred')
  expect(await headline(pane, 'plans')).toBe('6 deferred')
  expect(await listRows(pane)).toEqual([
    `${CSV} · on its kept branch`,
    '[ ] 1 the column order · not done',
    'Search roadmap',
    '[ ] 1 look at the file on a phone · your check',
    '[ ] 2 delete the old exports · approval',
    'Import · on its kept branch',
    '[ ] 1 the store key · only yours',
    'Small fixes · on its kept branch',
    '[ ] 4 the last label · not done',
    'Pick one to read it',
  ])
  expect((await buttonsOf(pane)).slice(-3)).toEqual(['Plan them', 'Close list', 'More'])
  // The picks stay from page to page.
  await pickItem(pane, w, PIECE, 1)
  await pressKey(pane, w, 'handoffs-more')
  expect([await headline(pane, 'plans'), ...(await listRows(pane)).slice(0, 2)]).toEqual(['6 of 6 deferred', 'docs/dforge/deferred.md', '[ ] 2 the second'])
  expect((await listRows(pane)).join(' ')).toContain('1 picked')
  await pressKey(pane, w, 'handoffs-more')
  expect((await listRows(pane))[3]).toBe('[x] 1 look at the file on a phone · your check')
  await pressKey(pane, w, 'deferred-close')
  expect([(await listRows(pane))[0], await buttonsOf(pane)]).toEqual([CSV, ['Deferred', 'Merge', 'Pull request']])
})

for (const columns of WIDTHS) {
  test(`deferred: the list is drawn as its mockup at ${columns} columns, the picked, the refused and the empty one`, async ($, on) => {
    const piece = '2026-12-01-0900-export'
    const files = { [IN_PIECE(piece)]: DONE_PLAN('Export CSV', '**Landed:** 2026-12-20 def5678'), [IN_PIECE(piece, 'verify.md')]: FINISHED_REPORT, [IN_PIECE(piece, 'deferred.md')]: ROADMAP[IN_PIECE(PIECE, 'deferred.md')]! }
    const branches = { [`dforge/${IMPORT}`]: { files: Object.fromEntries(Object.entries(IMPORTS).filter(([path]) => path.includes(IMPORT))) } }
    const { w, pane: first } = await defers($, on, files, branches)
    await first.unmount()
    const pane = await $.ui.mount({ ...PANE(columns), surface: 'terminal' })
    const isDrawn = (state: string) => expectCard(pane, 'terminal', mockOf(state, columns).find((one: any) => one.kind === 'card'), state)
    await pressKey(pane, w, 'deferred')
    await pressKey(pane, w, 'deferred-plan')
    await isDrawn('DF11')
    await pickItem(pane, w, piece, 1)
    await isDrawn('DF10')
    await pickItem(pane, w, IMPORT, 1)
    await isDrawn('DF11b')
    for (const path of Object.keys(files)) delete w.files[`/repo/${path}`]
    put(w, '/repo/.git/packed-refs', '# pack-refs\n', w.clock.now())
    delete w.files[`/repo/.git/refs/heads/dforge/${IMPORT}`]
    await turnEnd($, TURN)
    await w.clock.advance(READ_AGAIN)
    await isDrawn('DF11c')
    expect(prompts(w)).toEqual([])
  })
}

test("deferred: the plan on show counts its own items, and a landed one's row opens the list", async ($, on) => {
  const { w, pane } = await landsHere($, on, { [D1]: LANDS('merge'), [REPORT]: GAP_REPORT, [ITEM_FILE]: DEFERRED([1, 'the column order', 'not done'], [2, 'the store key', 'only yours']) }, { detect: MAIN_COPY })
  await w.clock.advance(READ_AGAIN)
  expect((await listRows(pane)).filter(row => /deferred|kept/.test(row))).toEqual(['✅ finished, branch kept'])
  expect(await buttonsOf(pane)).toEqual(['Deferred', 'Merge', 'Pull request'])
  putLanding(w)
  put(w, D1, HAS_LANDED(LANDS('merge')), NOW + 6)
  await w.clock.advance(2 * READ_AGAIN)
  expect((await listRows(pane)).slice(1)).toEqual(['✅ Export orders to CSV · merged into main', '📌 2 deferred items in 1 plan'])
  expect(await buttonsOf(pane)).toEqual(['Dismiss', 'Show'])
  // The same button by another word, with the same key.
  expect((await pane.find({ key: 'deferred' })).props.hotkey).toBe('f')
  await pressKey(pane, w, 'deferred')
  expect(await headline(pane, 'plans')).toBe('2 deferred')
})

test('deferred: git is asked of the branches only when they may have changed, and a branch is read again only once it has a new commit', async ($, on) => {
  const { w, pane, git } = await defers($, on, ROADMAP, KEPT_IMPORT)
  const shows = () => git.asked.filter(one => one.startsWith('show ')).length
  // Once for the list, and once more for Repo's row of what origin holds of them.
  expect(git.asked.filter(one => one.startsWith('for-each-ref'))).toEqual([
    'for-each-ref --no-merged=refs/heads/main --format=%(refname:short)%09%(objectname)%09%(worktreepath) refs/heads/dforge/',
    'for-each-ref --merged=refs/remotes/origin/main --format=%(refname:short) refs/heads/dforge/',
  ])
  const [asked, read] = [git.asked.length, shows()]
  // The two plans of the branch whole, and of the old copy no more than its plan.
  expect(read).toBe(7)
  await w.clock.advance(70_000)
  expect(git.asked.length).toBe(asked)
  // A commit elsewhere: the branches are listed again, none of them read.
  put(w, '/repo/.git/logs/HEAD', 'x', w.clock.now())
  await w.clock.advance(30_000)
  expect([git.asked.length, shows()]).toEqual([asked + 1, read])
  git.branches[`dforge/${IMPORT}`] = { tip: 'fff0', files: { ...IMPORTS, [IN_PIECE(IMPORT, 'deferred.md')]: DEFERRED([1, 'the store key', 'only yours'], [2, 'the store itself', 'not done']) } }
  put(w, `/repo/.git/refs/heads/dforge/${IMPORT}`, 'y\n', w.clock.now())
  await w.clock.advance(30_000)
  expect(shows()).toBe(2 * read)
  expect((await listRows(pane)).at(-1)).toBe('📌 5 deferred items in 3 plans')
  // Git that fails says nothing new: what was read stands.
  w.onProc = () => ({ exitCode: 128, stdout: '', stderr: 'fatal: busy' })
  put(w, '/repo/.git/logs/HEAD', 'xx', w.clock.now())
  const listings = () => w.procs.filter(one => one.argv[1] === 'for-each-ref').map(one => one.argv[2])
  const before = listings().length
  await w.clock.advance(70_000)
  expect(await cardText(pane, 'plans')).toContain('5 deferred items in 3 plans')
  // Nor is it asked again and again: each branch the others may be held against, once.
  expect(listings().slice(before)).toEqual(['--no-merged=refs/heads/main', '--no-merged=refs/remotes/origin/main', '--no-merged=HEAD'])
})

test('deferred: an item that the session settles is off the count while its turn still goes on, at a plan that is over too (G3.440)', async ($, on) => {
  const { w, pane } = await defers($, on, ROADMAP)
  const counts = async () => (await listRows(pane)).at(-1)
  await w.clock.advance(READ_AGAIN)
  expect(await counts()).toBe('📌 2 deferred items in 1 plan')
  await says($, w, 'busy')
  await mainStep($)
  const file = IN_PIECE(PIECE, 'deferred.md')
  const text = w.files[`/repo/${file}`]!.text.replace(/^(## 1\.[^\n]*\n)/m, '$1\n- State: dropped — settled: "It is fine."\n')
  await edits($, w, file, text, { tool: 'Write', file_path: `/repo/${file}`, content: text })
  await w.clock.advance(READ_AGAIN)
  expect(await counts()).toBe('📌 1 deferred item in 1 plan')
})

test('deferred: a repository with no branch of dforge\'s runs no process for the list', async ($, on) => {
  const { w, pane, git } = await defers($, on, ROADMAP)
  await pressKey(pane, w, 'deferred')
  await w.clock.advance(READ_AGAIN)
  expect([git.asked, await headline(pane, 'plans')]).toEqual([[], '2 deferred'])
})

test('deferred: picks of several plans that have landed go into one prompt, sent into the conversation, and are off the list once an approved plan takes them', async ($, on) => {
  const other = { [IN_PIECE('2026-12-18-0800-prices')]: DONE_PLAN('Prices', '**Landed:** 2026-12-20 aaa1111'), [IN_PIECE('2026-12-18-0800-prices', 'verify.md')]: FINISHED_REPORT, [IN_PIECE('2026-12-18-0800-prices', 'deferred.md')]: DEFERRED([3, 'the last price', 'not done']) }
  const { w, pane } = await defers($, on, { ...ROADMAP, ...other })
  await pressKey(pane, w, 'deferred')
  await pickItem(pane, w, PIECE, 1)
  await pickItem(pane, w, PIECE, 2)
  await pickItem(pane, w, '2026-12-18-0800-prices', 3)
  await pickItem(pane, w, PIECE, 1)
  await pressKey(pane, w, 'deferred-plan')
  expect([prompts(w), w.clears, w.prompts.at(-1)!.asUser]).toEqual([[PLAN_THEM(`${PIECE} 2 · 2026-12-18-0800-prices 3`, STAND_IN(PIECE, '2026-12-18-0800-prices'))], 0, true])
  // The list gives the plan its place again.
  expect(await headline(pane, 'plans')).toBe('none')
  const taker = (top: string) => DONE_PLAN('The small one', `**Takes:** ${PIECE} 2 · 2026-12-18-0800-prices 3${top}`).replace(/ \(done\)/g, '')
  put(w, IN_PIECE('2026-12-22-0900-small'), taker('').replace(/\*\*Approved:\*\* \S+/, '**Approved:** not yet'))
  await w.clock.advance(READ_AGAIN)
  expect(await cardText(pane, 'plans')).toContain('3 deferred items in 2 plans')
  put(w, IN_PIECE('2026-12-22-0900-small'), taker(''), w.clock.now())
  await w.clock.advance(READ_AGAIN)
  expect(await cardText(pane, 'plans')).toContain('1 deferred item in 1 plan')
  // Given up, they are open again.
  put(w, IN_PIECE('2026-12-22-0900-small'), taker('\n**Closed:** 2026-12-22 — given up'), w.clock.now())
  await w.clock.advance(READ_AGAIN)
  expect(await cardText(pane, 'plans')).toContain('3 deferred items in 2 plans')
})

test('deferred: Plan them pressed twice at once sends one prompt (G3.46)', async ($, on) => {
  const { w, pane } = await defers($, on, ROADMAP)
  await pressKey(pane, w, 'deferred')
  await pickItem(pane, w, PIECE, 1)
  await Promise.all([pane.press({ key: 'deferred-plan' }), pane.press({ key: 'deferred-plan' })])
  await w.clock.advance(SETTLE)
  expect(prompts(w)).toEqual([PLAN_THEM(`${PIECE} 1`, STAND_IN(PIECE))])
})

test('deferred: Plan them pressed again while the first is at work says so, and the list goes once the prompt is in', async ($, on) => {
  const { w, pane } = await defers($, on, ROADMAP)
  await pressKey(pane, w, 'deferred')
  await pickItem(pane, w, PIECE, 1)
  const held: (() => void)[] = []
  w.holdList = path => (path === `/repo/${WORK}` ? new Promise(resolve => void held.push(resolve)) : undefined)
  const first = pane.press({ key: 'deferred-plan' })
  await w.clock.advance(0)
  await pressKey(pane, w, 'deferred-plan')
  expect(await cardText(pane, 'plans')).toContain('× Not planned: a prompt is being sent. Press again in a moment.')
  w.holdList = null
  for (const answer of held) answer()
  await first
  await w.clock.advance(SETTLE)
  expect([prompts(w), (await buttonsOf(pane)).includes('Plan them')]).toEqual([[PLAN_THEM(`${PIECE} 1`, STAND_IN(PIECE))], false])
})

test('deferred: past three quarters of the budget the conversation is cleared first', async ($, on) => {
  const { w, pane } = await defers($, on, ROADMAP, {}, { tokens: 400_000 })
  await pressKey(pane, w, 'deferred')
  await pickItem(pane, w, PIECE, 1)
  await pressKey(pane, w, 'deferred-plan')
  expect([w.clears, prompts(w)]).toEqual([1, [PLAN_THEM(`${PIECE} 1`, STAND_IN(PIECE))]])
})

test("deferred: a kept branch's items are planned by themselves, on that branch: this checkout is sent there, but never from a build in hand", async ($, on) => {
  const { w, pane } = await defers($, on, ROADMAP, KEPT_IMPORT)
  await pressKey(pane, w, 'deferred')
  await pickItem(pane, w, PIECE, 1)
  await pickItem(pane, w, IMPORT, 1)
  expect((await listRows(pane)).filter(row => /^\[x\]|^×/.test(row))).toEqual(['[x] 1 the store key · only yours', expect.stringMatching(/^× Items of a kept branch/)])
  expect(await cardText(pane, 'plans')).toContain(NOT_ALONE)
  // The small plan on that branch shares it.
  await pickItem(pane, w, SMALL, 4)
  expect((await listRows(pane)).filter(row => /^\[x\]|^×/.test(row))).toEqual(['[x] 1 the store key · only yours', '[x] 4 the last label · not done'])
  put(w, SECOND, ON('main', BUILT_OTHER), NOW + 5)
  await pressKey(pane, w, 'deferred-plan')
  expect(await cardText(pane, 'plans')).toContain('× Not planned: this checkout has a build in hand: "Other plan". Finish or close it first, then press again.')
  delete w.files[`/repo/${SECOND}`]
  const names = `${IMPORT} 1 · ${SMALL} 4`
  await pressKey(pane, w, 'deferred-plan')
  const there = `Their branch dforge/${IMPORT} was kept: the plan is written and built on it. This checkout stands on another, so go there first with \`git switch dforge/${IMPORT}\`, forcing nothing; where Git refuses, change nothing and say why.`
  expect(prompts(w)).toEqual([PLAN_THEM(names, there, STAND_IN(IMPORT, SMALL))])
  // Out here already, the plan is made where the session stands.
  w.detect = detect({ mainRoot: '/repo', branch: `dforge/${IMPORT}` })
  w.onProc = null
  gitKeeps(w, { [`dforge/${IMPORT}`]: { folder: '/repo' } })
  for (const [path, text] of Object.entries(IMPORTS)) if (!path.includes(PIECE)) put(w, path, text)
  put(w, '/repo/.git/logs/HEAD', 'x', w.clock.now())
  await turnEnd($, TURN)
  await w.clock.advance(READ_AGAIN)
  await pressKey(pane, w, 'deferred')
  await pickItem(pane, w, IMPORT, 1)
  await pressKey(pane, w, 'deferred-plan')
  expect(prompts(w).at(-1)).toBe(PLAN_THEM(`${IMPORT} 1`, `Their branch dforge/${IMPORT} was kept, and this checkout stands on it: the plan is written and built here.`, STAND_IN(IMPORT)))
})
for (const [name, answer, cds] of [
  ['by EnterWorktree', { result: {} }, []],
  ['by /cd where that is refused', { isError: true, result: 'not a worktree of this session' }, [WORKTREE]],
] as [string, unknown, string[]][]) {
  test(`deferred: for the items of a branch kept in its worktree the session goes there first, ${name}`, async ($, on) => {
    const { w, pane } = await defers($, on, IN_TREE, { 'dforge/export-csv': { folder: WORKTREE } })
    placedAt(w, '/repo')
    Object.assign(w, { enterAnswer: answer, onEnter: () => (w.sessionRoot = WORKTREE) })
    await pressKey(pane, w, 'deferred')
    await pickItem(pane, w, CSV_PIECE, 1)
    await pressKey(pane, w, 'deferred-plan')
    expect([w.enters, w.cds, prompts(w)]).toEqual([[WORKTREE], cds, [IN_TREE_PROMPT]])
  })
}

test('deferred: a session in a worktree sees the same list, plans its own items there, and goes to the main checkout for those that have landed', async ($, on) => {
  const w = await runSession($, on, { tokens: 100_000, files: { ...IN_TREE, ...ROADMAP } })
  gitKeeps(w, { 'dforge/export-csv': { folder: WORKTREE } })
  placedAt(w, WORKTREE)
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(SETTLE)
  await pressKey(pane, w, 'deferred')
  expect([await headline(pane, 'plans'), ...(await listRows(pane)).slice(0, 4)]).toEqual(['3 deferred', `${CSV} · on its kept branch`, '[ ] 1 the column order · not done', 'Search roadmap', '[ ] 1 look at the file on a phone · your check'])
  await pickItem(pane, w, CSV_PIECE, 1)
  await pressKey(pane, w, 'deferred-plan')
  expect([w.exits, w.enters, w.cds, prompts(w)]).toEqual([[], [], [], [IN_TREE_PROMPT]])
  await pressKey(pane, w, 'deferred')
  await pickItem(pane, w, PIECE, 2)
  await pressKey(pane, w, 'deferred-plan')
  expect([w.exits, w.sessionRoot, prompts(w).at(-1)]).toEqual([['keep'], '/repo', PLAN_THEM(`${PIECE} 2`, STAND_IN(PIECE))])
})

/** A plan that was made in the owner's worktree and has landed there, with an item of its own. */
const IN_FEAT = { [`${FEAT}/${IN_PIECE(PIECE)}`]: DONE_PLAN('Prices', '**From:** feat/x at abc1234\n**Landed:** 2026-12-20 aaa1111'), [`${FEAT}/${IN_PIECE(PIECE, 'verify.md')}`]: FINISHED_REPORT, [`${FEAT}/${IN_PIECE(PIECE, 'deferred.md')}`]: DEFERRED([3, 'the last price', 'not done']) }
for (const at of ['/repo', FEAT]) {
  test(`deferred: a plan that stays in a worktree of the owner's keeps its items on the list, seen at ${at}, and they are planned there, by themselves (E3.182)`, async ($, on) => {
    const other = '2026-12-18-0800-tax'
    const w = await runSession($, on, { tokens: 100_000, files: { ...IN_FEAT, [IN_PIECE(other)]: DONE_PLAN('Tax', '**Landed:** 2026-12-20 aaa1111'), [IN_PIECE(other, 'verify.md')]: FINISHED_REPORT, [IN_PIECE(other, 'deferred.md')]: DEFERRED([1, 'the rate', 'not done']) } })
    linked(w, FEAT)
    put(w, '/repo/.git/worktrees/feat/gitdir', `${FEAT}/.git\n`)
    placedFeat(w, at)
    Object.assign(w, { enterAnswer: { result: {} }, onEnter: () => (w.sessionRoot = w.enters.at(-1)!) })
    await answered($, '')
    const pane = await paneOf($)
    await w.clock.advance(SETTLE)
    await pressKey(pane, w, 'deferred')
    expect(await headline(pane, 'plans')).toBe('2 deferred')
    await pickItem(pane, w, other, 1)
    await pickItem(pane, w, PIECE, 3)
    expect((await listRows(pane)).filter(row => /^\[x\]|^×/.test(row))).toEqual(['[x] 3 the last price · not done', expect.stringMatching(/^× Another checkout's items/)])
    expect(await cardText(pane, 'plans')).toContain("× Another checkout's items are planned apart, so your other picks were taken out. Press Plan them, then pick those.")
    await pressKey(pane, w, 'deferred-plan')
    expect([w.sessionRoot, prompts(w)]).toEqual([FEAT, [PLAN_THEM(`${PIECE} 3`, STAND_IN(PIECE))]])
  })
}

test("deferred: Plan them goes to the main checkout also where leaving a worktree ends in the owner's, in which the session was started (E3.464)", async ($, on) => {
  const w = await runSession($, on, { tokens: 100_000, files: ROADMAP })
  for (const tree of [FEAT, WORKTREE]) linked(w, tree)
  placedFeat(w, WORKTREE)
  Object.assign(w, { exitAnswer: { result: {} }, exitTo: FEAT })
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(SETTLE)
  await pressKey(pane, w, 'deferred')
  await pickItem(pane, w, PIECE, 1)
  await pressKey(pane, w, 'deferred-plan')
  expect([w.sessionRoot, w.cds, prompts(w)]).toEqual(['/repo', ['/repo'], [PLAN_THEM(`${PIECE} 1`, STAND_IN(PIECE))]])
})

test('deferred: nothing is sent while a turn or a run is on, with text not sent yet, or for a plan that is not finished; the picks stay', async ($, on) => {
  const { w, pane } = await defers($, on, { ...ROADMAP, [D1]: LEFT_OUT(LANDS('merge', UNMARKED)), [ITEM_FILE]: ITEMS })
  await pressKey(pane, w, 'deferred')
  await pickItem(pane, w, PIECE, 1)
  const refused = async (why: string) => {
    await pressKey(pane, w, 'deferred-plan')
    expect(await cardText(pane, 'plans')).toContain(`× Not planned: ${why}`)
    expect(await cardText(pane, 'plans')).toContain('[x] 1 look at the file on a phone')
  }
  await says($, w, 'busy')
  await mainStep($)
  await refused('this session is still working. Press again once its turn is over.')
  await turnEnd($, TURN)
  await says($, w, 'idle')
  w.draft = 'half a thought'
  await refused('the input holds text you have not sent. Send or clear it, then press again.')
  w.draft = ''
  setRuns(w, { '/repo': { ...RUN, plan: SECOND, owner: 'other', stampedAt: w.clock.now() } })
  await refused('the auto run of')
  setRuns(w, {})
  await pickItem(pane, w, CSV_PIECE, 1)
  await pressKey(pane, w, 'deferred-plan')
  expect(await cardText(pane, 'plans')).toContain(`× Not planned: "${CSV}" is not finished. Tell its session what you decide, and it goes on.`)
  expect([prompts(w), w.clears]).toEqual([[], 0])
})

test("deferred: what was put off for later is planned as soon as its plan is drafted, beside a landed plan's items; any other item of it waits for its session (C3.81)", async ($, on) => {
  const { w, pane } = await defers($, on, { ...ROADMAP, [D1]: PLAN_TEXT.replace('**Approved:** 2026-12-10', '**Approved:** -'), [ITEM_FILE]: DEFERRED([1, 'a sound for the rain', 'later'], [2, 'the column order', 'approval']) })
  await pressKey(pane, w, 'deferred')
  expect([await headline(pane, 'plans'), ...(await listRows(pane)).slice(0, 3)]).toEqual(['4 deferred', CSV, '[ ] 1 a sound for the rain · later', '[ ] 2 the column order · approval'])
  for (const n of [1, 2]) await pickItem(pane, w, CSV_PIECE, n)
  await pressKey(pane, w, 'deferred-plan')
  expect(await cardText(pane, 'plans')).toContain(`× Not planned: "${CSV}" is not finished. Tell its session what you decide, and it goes on.`)
  await pickItem(pane, w, CSV_PIECE, 2)
  await pickItem(pane, w, PIECE, 1)
  await pressKey(pane, w, 'deferred-plan')
  expect(prompts(w)).toEqual([PLAN_THEM(`${CSV_PIECE} 1 · ${PIECE} 1`, `They stand in ${ITEM_FILE} and ${IN_PIECE(PIECE, 'deferred.md')}.`)])
})

test('deferred: an item for later of a plan that is built in its worktree is planned in the main checkout, which has no such file, so its whole path is given (C3.81)', async ($, on) => {
  const { [`${WORKTREE}/${REPORT}`]: _, ...files } = IN_TREE
  const { w, pane } = await defers($, on, { ...files, [`${WORKTREE}/${D1}`]: THERE(PLAN_TEXT), [`${WORKTREE}/${ITEM_FILE}`]: DEFERRED([3, 'a sound for the rain', 'later']) }, { 'dforge/export-csv': { folder: WORKTREE } })
  placedAt(w, '/repo')
  await pressKey(pane, w, 'deferred')
  expect([await headline(pane, 'plans'), ...(await listRows(pane)).slice(0, 2)]).toEqual(['1 deferred', CSV, '[ ] 3 a sound for the rain · later'])
  await pickItem(pane, w, CSV_PIECE, 3)
  await pressKey(pane, w, 'deferred-plan')
  expect([w.enters, w.cds, prompts(w)]).toEqual([[], [], [PLAN_THEM(`${CSV_PIECE} 3`, `They stand in ${WORKTREE}/${ITEM_FILE}.`)]])
})

test('deferred: the command opens the list, empty or not, and unfolds its card; the arrows and the handoffs take its place', async ($, on) => {
  const w = await runSession($, on, { files: { [PIECE_PLAN]: STUDIO(PLAN_TEXT), [PIECE_NOTE]: NOTE_TEXT, [SECOND]: OTHER('Other'), [SECOND.replace('.md', '.handoff.md')]: NOTE_TEXT } })
  setOptions(w, { collapsed: ['plans'] })
  expect(await answered($, 'deferred')).toBe('Cockpit opened.')
  const pane = await paneOf($)
  await w.clock.advance(SETTLE)
  expect([await headline(pane, 'plans'), await listRows(pane), await buttonsOf(pane), await place(pane)]).toEqual(['deferred', ['Nothing deferred.'], ['Close list'], '2 plans'])
  await pressKey(pane, w, 'plan-next')
  expect(await headline(pane, 'plans')).not.toBe('deferred')
  await answered($, 'deferred')
  await w.clock.advance(SETTLE)
  expect(await headline(pane, 'plans')).toBe('deferred')
  await pressKey(pane, w, 'deferred-close')
  expect(await headline(pane, 'plans')).not.toBe('deferred')
  setOptions(w, { hidden: ['plans'] })
  await pressKey(pane, w, 'pane-settings')
  expect((await $.command.run(run('nonsense')) as any).text).toBe('Usage: /dforge:cockpit [full | settings | run [<plan>] | stop | resume | handoff | budget <tokens> | deferred]')
})

test('deferred: with the Plans card hidden the command says where to show it', async ($, on) => {
  const w = await runSession($, on, { files: ROADMAP })
  setOptions(w, { hidden: ['plans'] })
  await sessionStart($, START)
  expect(await answered($, 'deferred')).toBe('The Deferred list stands in the Plans card: show that card in the settings.')
})

test("check: deferred.md is read as it is written, and a report is held against the items beside it (C3.50, E3.48)", async ($, on) => {
  const w = await runSession($, on, { files: { [PIECE_PLAN]: BUILT(STUDIO(PLAN_TEXT)), [D1]: LANDS('merge', UNMARKED) } })
  const writes = async (file: string, text: string) => {
    const path = `${WORK}/${PIECE}/${file}`
    w.onRun = () => put(w, path, text)
    const called: any = await $.tool.call({ tool: 'Write', tool_use_id: `i${file}${text.length}`, file_path: `/repo/${path}`, content: text })
    return (called.context ?? []).join('\n')
  }
  const WAITS = PHONE.replace('Affects: nothing', 'Affects: asked 5')
  const UNJUDGED = WAITS.replace(/Judged: .*\n/, '')
  const open = FINISHED_REPORT.replace('| 5 | Excel opens the file | done and checked | e |', '| 5 | Excel opens the file | not verified | item 1 |')
  expect(await writes('deferred.md', WAITS.replace('## 1. look', '### 1. look'))).toContain('- line 3: an item that is not read: write "## 1. <what>"')
  expect(await writes('verify.md', open)).toContain('row 5 names item 1, and deferred.md has no item of that number')
  // With the owner here they are asked about the row: no judge is.
  expect([await writes('deferred.md', UNJUDGED), await writes('verify.md', open)]).toEqual(['', ''])
  await picks($, w, 'Auto run')
  await turn($, w, 'The cockpit starts it.')
  await says($, w, 'busy')
  await mainStep($)
  expect(await writes('deferred.md', UNJUDGED)).toContain('item 1 is "your check", and no judge has confirmed it')
  // The report that lands by it is told too: the item may be of an earlier session's.
  expect(await writes('verify.md', open)).toContain('item 1 is "your check", and no judge has confirmed it')
  expect([await writes('deferred.md', WAITS), await writes('verify.md', open)]).toEqual(['', ''])
})

test('deferred: a Takes line that names no item there is told as it is written', async ($, on) => {
  const { w } = await defers($, on, ROADMAP, KEPT_IMPORT)
  const path = IN_PIECE('2026-12-22-0900-small')
  const writes = async (takes: string) => ((await edits($, w, path, DONE_PLAN('Small', `**Takes:** ${takes}\n**Lands by:** keep`), { tool: 'Write', file_path: `/repo/${path}` })).context ?? []).join('\n')
  expect(await writes(`${PIECE} 1, 7 · ${IMPORT} 1 · nobody 1`)).toContain(`"**Takes:**" names no item with "${PIECE} 7"`)
  expect(await writes(`${PIECE} 1, 8`)).not.toContain('nobody')
  expect(await writes(`${PIECE} 1 · ${SMALL} 4`)).not.toContain('Takes')
})
