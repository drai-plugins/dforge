import { expect, test } from 'claude-code/testing'
import type { World } from './register.fixture'
import {
  BG_PLACES, CARD_KEYS, D1, HOME, LANDING_VIEW, NOW, REPORT, RUN, STATE, WHERE, WORKTREE, WT_STARTED, CLOSED, answered, background, builds, cardText, detect, headline,
  ON, OTHER, inWorktree, GREEN, PLAN_TEXT, REPORT_TEXT, SECOND, UNMARKED, told, keptIn, leaves, makesWorktree, paneOf, picks, put, putLanding, record, runSession, runsBy, says, setOptions, setRuns, SETTLE, stands, started, stopsWith, turn, undriven,
  CAN_START, FEAT, HAS_LANDED, LAND, LANDS, MERGED_SAID, NEXT_PLAN, RM_FOLDER, inFeat, landingRecord, landsPart, ownerTypes, placedFeat, putParts, saysCanStart,
} from './register.fixture'
import { checkoutName, keptText } from './kept.mjs'

// What the cockpit knows and says of the runs that a background session builds.

const STARTS = `${STATE}/background.json`
const NAME = 'export-csv'
const ROADMAP_BUILT = ON('dforge/2026-12-10-export-csv', OTHER('Search roadmap')).replace('### Phase 2: Last', '### Phase 2: Last (building from abc1234)')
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
  expect([/Export orders to CSV [3-9]s its run has not begun yet · 5f3a9c1e/.test(await cardText(pane, 'subs')), w.bgCalls.length, w.logs.filter(line => /started|is on/.test(line))]).toEqual([true, 3, []])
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
const putsEntry = (w: World, over: Record<string, unknown> = {}) => put(w, STARTS, keptText({ [checkoutName('/repo', WORKTREE)]: { ...ENTRY, ...over } }), w.clock.now())
const runs = (w: World, over: Record<string, unknown> = {}) =>
  setRuns(w, { [WORKTREE]: { ...RUN, plan: D1, owner: '5f3a9c1e-0000', stampedAt: w.clock.now(), sessions: [{ id: '5f3a9c1e-0000', startedAt: NOW - 599_000 }], ...over } })
const subs = async ($: any, on: any, over: Record<string, unknown> = {}, given = {}) => {
  const w = await runSession($, on, { ...MAIN, ...given })
  inWorktree(w)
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
  // The machine sleeps longer than a landing's stamp counts: its session has yet to stamp.
  await w.clock.advance(660_000)
  expect(saidOf(w).length).toBe(3)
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
  // Its conversation is cleared, which gives the session another id: it started the run all the same.
  await $.command.run({ command: 'clear' } as any)
  expect(w.sessionId === entryOf(w).by).toBe(false)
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
  // Its plan keeps the branch, so no landing tells of the end.
  const kept = w.files[`${WORKTREE}/${D1}`]!.text.replace('**Branch:** dforge/export-csv', '**Branch:** dforge/export-csv\n**From:** main at abc1234\n**Lands by:** keep')
  put(w, `${WORKTREE}/${D1}`, kept, NOW + 9000)
  // A clean report ends the run, and its record goes in that moment: only the report is left to tell by.
  put(w, `${WORKTREE}/${REPORT}`, GREEN, NOW + 9000)
  setRuns(w, {})
  delete w.files[Object.keys(w.files).find(path => path.includes('/.dforge/runs/export-csv'))!]
  await w.clock.advance(6000)
  await w.clock.advance(130_000)
  expect(saidOf(w).slice(1)).toEqual([`${THE_RUN} is finished, and its branch is kept. How it went: ${WORKTREE}/${REPORT}`])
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

for (const [name, follows, times] of [['the owner starts another: it is not said again', false, 1], ['the plan kept to follow it starts by itself: it is said again after that clear', true, 2]] as const)
  test(`subs: what was said in a run that no clear followed, and ${name} (G3.475)`, async ($, on) => {
    const other = PLAN_TEXT.replace('# Export orders to CSV', '# Other plan').replace(/ \(done\)/g, '')
    const w = await started($, on, { ...MAIN, files: { [D1]: UNMARKED, ...(follows ? { [SECOND]: other } : {}) }, tokens: 100_000 })
    await says($, w, 'busy')
    makesWorktree(w)
    putsEntry(w, { by: w.sessionId })
    setRuns(w, { '/repo': { ...record(w), ...(follows ? { then: SECOND } : {}) }, [WORKTREE]: { ...RUN, plan: D1, owner: '5f3a9c1e-0000', stampedAt: w.clock.now(), state: 'stopped', kind: 'session', reason: 'phase 3 was cut three times', at: w.clock.now(), sessions: [{ id: '5f3a9c1e-0000', startedAt: NOW - 599_000 }] } })
    await w.clock.advance(10_000)
    const stopped = () => saidOf(w).filter(line => line.startsWith(`${THE_RUN} stopped: phase 3`))
    expect([stopped().length, w.clears]).toEqual([1, 1])
    await turn($, w, 'Verified.', 'answer', () => put(w, REPORT, REPORT_TEXT, NOW + 1000))
    await w.clock.advance(SETTLE)
    if (!follows) {
      expect([w.clears, stopped().length]).toEqual([1, 1])
      put(w, SECOND, other, w.clock.now())
      await runsBy($, w, SECOND)
      await w.clock.advance(SETTLE)
    }
    expect([record(w).plan, w.clears, stopped().length]).toEqual([SECOND, 2, times])
  })

test('subs: a report in the worktree is the end of the background run only where that run had begun there: one of a build by hand is not (told once)', async ($, on) => {
  const w = await subs($, on, { told: 'late' })
  // What is told of an end waits for a second look.
  const looks = async () => { for (let n = 0; n < 4; n += 1) await w.clock.advance(6000) }
  const kept = w.files[`${WORKTREE}/${D1}`]!.text.replace('**Branch:** dforge/export-csv', '**Branch:** dforge/export-csv\n**From:** main at abc1234\n**Lands by:** keep')
  put(w, `${WORKTREE}/${D1}`, kept, NOW + 9000)
  put(w, `${WORKTREE}/${REPORT}`, GREEN, NOW + 9000)
  setRuns(w, {})
  delete w.files[Object.keys(w.files).find(path => path.includes('/.dforge/runs/export-csv'))!]
  await looks()
  expect([saidOf(w), entryOf(w).told]).toEqual([[], 'late'])
  // It began while nobody looked, and says so itself.
  putsEntry(w, { told: 'late', hasRun: true })
  await looks()
  expect(saidOf(w)).toEqual([`${THE_RUN} is finished, and its branch is kept. How it went: ${WORKTREE}/${REPORT}`])
})

test("subs: a background session marks its start's entry as its run begins", async ($, on) => {
  const w = await runSession($, on, { env: { HOME, CLAUDE_CONFIG_DIR: '', CLAUDE_JOB_DIR: `${HOME}/.claude/jobs/5f3a9c1e` } })
  makesWorktree(w)
  stands(w, WORKTREE)
  putsEntry(w, { told: 'none' })
  await answered($, `run ${D1}`)
  await w.clock.advance(SETTLE)
  expect([w.clears, entryOf(w)]).toEqual([1, { name: NAME, ...ENTRY, told: 'none', hasRun: true }])
})

const IN_BACKGROUND = { env: { HOME, CLAUDE_CONFIG_DIR: '', CLAUDE_JOB_DIR: `${HOME}/.claude/jobs/5f3a9c1e` } }
const THERE_NOW = '"Search roadmap" is being built in its worktree already. Let that end, then start this one.'
/** Another plan with a build in hand in the worktree. */
const inTheWay = (w: World) => put(w, `${WORKTREE}/${SECOND}`, ROADMAP_BUILT, w.clock.now())
for (const [name, before, after, why] of [
  ['another plan is being built there', inTheWay, () => undefined, THERE_NOW],
  ['its report is there', (w: World) => put(w, `${WORKTREE}/${REPORT}`, REPORT_TEXT, w.clock.now()), () => undefined, 'It is over: see Plans.'],
  ['another plan came in the way once the line was taken', () => undefined, inTheWay, THERE_NOW],
] as [string, (w: World) => void, (w: World) => void, string][]) {
  test(`subs: a background session whose run does not start, for ${name}, says so in the entry of its start, and in one of its own where that is not written yet (told once)`, async ($, on) => {
    const w = await runSession($, on, IN_BACKGROUND)
    makesWorktree(w)
    stands(w, WORKTREE)
    before(w)
    const words: string[] = []
    const start = async () => {
      const said = await answered($, `run ${D1}`)
      words.push(String(said))
      after(w)
      await w.clock.advance(SETTLE)
    }
    await start()
    // Refused by the line itself, or only as the session got idle.
    expect(words[0]!.startsWith('Auto run starting')).toBe(name.includes('once the line was taken'))
    expect([w.clears, entryOf(w)]).toEqual([0, { name: NAME, plan: D1, title: 'Export orders to CSV', worktree: WORKTREE, id: '5f3a9c1e', profile: null, by: null, at: expect.any(Number), told: 'none', refused: why }])
    putsEntry(w, { told: 'none' })
    await start()
    expect(entryOf(w)).toEqual({ name: NAME, ...ENTRY, told: 'none', refused: why })
    // One of an older session of that worktree is not this one's; one whose run began is let be.
    putsEntry(w, { told: 'late', id: '8d21c0aa' })
    await start()
    expect(entryOf(w)).toMatchObject({ id: '5f3a9c1e', by: null, told: 'none', refused: why })
    putsEntry(w, { told: 'begun' })
    await start()
    expect(entryOf(w)).toEqual({ name: NAME, ...ENTRY })
  })
}

test('subs: a refusal is said in the main session once and at once, with its reason, in the section too; the run that begins afterwards is said, and its row is as any (told once)', async ($, on) => {
  const w = await subs($, on, { told: 'none', at: NOW, refused: THERE_NOW })
  setRuns(w, {})
  delete w.files[Object.keys(w.files).find(path => path.includes('/.dforge/runs/export-csv'))!]
  w.agentsList = [{ id: '5f3a9c1e', kind: 'background', cwd: WORKTREE, sessionId: '5f3a9c1e-0000', name: '2026-12-10-export-csv', startedAt: NOW, status: 'idle' }]
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(6000)
  const line = `${THE_RUN} did not start: ${THERE_NOW} Look in: claude attach 5f3a9c1e · Stop it: claude stop 5f3a9c1e`
  expect([saidOf(w), w.notices]).toEqual([[line], [line]])
  expect(await cardText(pane, 'subs')).toContain('did not start: "Search roadmap" is being built in its worktree already. Let that end, then start this one. claude attach 5f3a9c1e')
  await w.clock.advance(120_000)
  expect(saidOf(w)).toEqual([line])
  runs(w, { sessions: [{ id: '5f3a9c1e-0000', startedAt: w.clock.now() }] })
  await w.clock.advance(35_000)
  expect(saidOf(w)).toEqual([line, `${THE_RUN} has begun in the background, session 5f3a9c1e.`])
  expect(await cardText(pane, 'subs')).not.toContain('did not start')
})

test('subs: a background session whose run does not start for another one at work in its worktree says so in words for the main session (G3.486)', async ($, on) => {
  const w = await runSession($, on, IN_BACKGROUND)
  makesWorktree(w)
  stands(w, WORKTREE)
  w.agentsList = [{ id: '8d21c0aa', kind: 'interactive', cwd: WORKTREE, sessionId: '8d21c0aa-0000', name: 'export', startedAt: NOW, status: 'busy' }]
  await answered($, `run ${D1}`)
  await w.clock.advance(SETTLE)
  expect([w.clears, entryOf(w)]).toEqual([0, expect.objectContaining({ told: 'none', refused: 'Session 8d21c0aa is at work in its worktree already, and both would change its files. Start it again once that has ended.' })])
})

test('subs: a refusal whose plan is closed before it was told is told all the same, once, and its row is then as that of any that is over (G3.488)', async ($, on) => {
  const w = await subs($, on, { told: 'none', at: NOW, refused: THERE_NOW })
  setRuns(w, {})
  delete w.files[Object.keys(w.files).find(path => path.includes('/.dforge/runs/export-csv'))!]
  w.agentsList = [{ id: '5f3a9c1e', kind: 'background', cwd: WORKTREE, sessionId: '5f3a9c1e-0000', name: '2026-12-10-export-csv', startedAt: NOW, status: 'idle' }]
  const file = w.files[`${WORKTREE}/${D1}`]!
  w.files[`${WORKTREE}/${D1}`] = { text: CLOSED(file.text, '2026-12-10 — built by hand'), mtimeMs: file.mtimeMs + 1 }
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(6000)
  const line = `${THE_RUN} did not start: ${THERE_NOW} Look in: claude attach 5f3a9c1e · Stop it: claude stop 5f3a9c1e`
  expect([saidOf(w), entryOf(w).told]).toEqual([[line], 'refused'])
  await w.clock.advance(120_000)
  const text = await cardText(pane, 'subs')
  expect([saidOf(w), text.includes('did not start'), text.includes('done, idle')]).toEqual([[line], false, true])
})

test('subs: a refused start of a plan that is closed since asks for nobody: its row is as that of any that is over', async ($, on) => {
  const w = await subs($, on, { told: 'none', at: NOW, refused: THERE_NOW })
  setRuns(w, {})
  delete w.files[Object.keys(w.files).find(path => path.includes('/.dforge/runs/export-csv'))!]
  w.agentsList = [{ id: '5f3a9c1e', kind: 'background', cwd: WORKTREE, sessionId: '5f3a9c1e-0000', name: '2026-12-10-export-csv', startedAt: NOW, status: 'idle' }]
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(6000)
  expect(await cardText(pane, 'subs')).toContain('did not start')
  const file = w.files[`${WORKTREE}/${D1}`]!
  w.files[`${WORKTREE}/${D1}`] = { text: CLOSED(file.text, '2026-12-10 — built by hand'), mtimeMs: file.mtimeMs + 1 }
  await w.clock.advance(35_000)
  const text = await cardText(pane, 'subs')
  expect([text.includes('did not start'), text.includes('done, idle')]).toEqual([false, true])
})

test("subs: a refusal within the start's five seconds is in its answer, which waits no longer, and no line says it again (told once)", async ($, on) => {
  const w = await runSession($, on, MAIN)
  w.mode = 'acceptEdits'
  w.bgBegins = null
  // Its session is faster than the start's own word.
  w.holdProc = argv => void (argv.includes('--bg') && putsEntry(w, { by: null, at: w.clock.now() + 1, told: 'none', refused: THERE_NOW }))
  await picksBackground($, w)
  makesWorktree(w)
  let said: unknown
  const stop = stopsWith($, [], 'Made.').then(one => (said = one))
  await w.clock.advance(1000)
  expect(undriven(said)).toBe(`dforge: Background session 5f3a9c1e is there, and its auto run did not start: ${THERE_NOW} Look in with claude attach 5f3a9c1e, or stop it with claude stop 5f3a9c1e. Tell the owner so in a few lines, not that the plan is being built, and give no line to paste.`)
  await stop
  await turn($, w, 'It did not start.')
  await w.clock.advance(120_000)
  expect([saidOf(w), entryOf(w).told, entryOf(w).by]).toEqual([[], 'refused', 's1'])
})

test("subs: a start whose session's run was on record before the start's own word keeps that it began", async ($, on) => {
  const w = await runSession($, on, MAIN)
  w.mode = 'acceptEdits'
  w.bgBegins = null
  w.holdProc = argv => void (argv.includes('--bg') && putsEntry(w, { by: null, at: w.clock.now() + 1 }))
  await picksBackground($, w)
  makesWorktree(w)
  const stop = stopsWith($, [], 'Made.')
  await w.clock.advance(6000)
  await stop
  expect(entryOf(w)).toMatchObject({ id: '5f3a9c1e', by: w.sessionId, hasRun: true })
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

const LISTED = { id: '5f3a9c1e', kind: 'background', cwd: WORKTREE, sessionId: '5f3a9c1e-0000', name: '2026-12-10-export-csv', startedAt: NOW - 600_000, status: 'busy' }
const HAND = { id: '9c0b7dfd', kind: 'background', cwd: '/repo', sessionId: '9c0b7dfd-0000', name: 'Fix the flaky upload test', startedAt: NOW - 300_000, status: 'busy' }
const POINTER = 'in a background session: see Sub-Sessions'
/** The main checkout with a run in the background, its pane up; `lists`: how often the sessions were asked for since. */
const drawn = async ($: any, on: any, given: Record<string, unknown> = {}) => {
  const w = await subs($, on, {}, given)
  w.agentsList = [LISTED, HAND]
  let lists = 0
  w.holdProc = argv => void (lists += argv[1] === 'agents' ? 1 : 0)
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(6000)
  return { w, pane, asked: () => lists }
}
const titles = async (pane: any): Promise<string[]> => (await pane.findAll({ type: 'Box' })).map((one: any) => one.key).filter((key: string | undefined) => ['subs', ...CARD_KEYS].includes(key ?? ''))
const wholeCard = async (pane: any, key: string) => `${await headline(pane, key)} | ${await cardText(pane, key)}`
const section = (pane: any) => wholeCard(pane, 'subs')
const plans = (pane: any) => wholeCard(pane, 'plans')

test('subs: the section stands between Context and Shells with a row a session, but for the one it is drawn in; a session that has gone leaves it, and Plans points to it', async ($, on) => {
  const { w, pane } = await drawn($, on)
  await leaves($, w, [background('b1', 'npm test')])
  await w.clock.advance(1000)
  expect((await titles(pane)).slice(0, 4)).toEqual(['account', 'context', 'subs', 'shells'])
  expect(await section(pane)).toMatch(/2 running.*Export orders to CSV 10m auto run · session 1 of \d · 5f3a9c1e ● Fix the flaky upload test 5m no auto run · busy · 9c0b7dfd/)
  expect(await plans(pane)).toContain(POINTER)
  // Four that are there for longer: its row is the fifth and not drawn, so Plans has the state.
  w.agentsList = [LISTED, ...[1, 2, 3, 4].map(n => ({ ...HAND, id: `9c0b7df${n}`, sessionId: `9c0b7df${n}-0000`, startedAt: NOW - 700_000 }))]
  await w.clock.advance(35_000)
  expect([(await section(pane)).includes('Export orders'), (await plans(pane)).includes(POINTER), (await plans(pane)).includes('in the background')]).toEqual([false, false, true])
  w.agentsList = [{ ...LISTED, sessionId: w.sessionId }, HAND]
  runs(w, { state: 'stopped', kind: 'session', reason: 'phase 3 was cut three times', at: w.clock.now() })
  await w.clock.advance(35_000)
  expect(await section(pane)).not.toContain('Export orders')
  expect(await plans(pane)).not.toContain(POINTER)
  w.agentsList = []
  await w.clock.advance(35_000)
  expect(await titles(pane)).not.toContain('subs')
})

test('subs: folded, Plans has the state again; hidden, the section asks for no list and draws nothing (A3.340)', async ($, on) => {
  const { w, pane } = await drawn($, on)
  await pane.press({ key: 'subs-title' })
  await w.clock.advance(1000)
  expect(await plans(pane)).toContain('in the background')
  setOptions(w, { hidden: ['subs', 'plans'], collapsed: [] })
  await w.clock.advance(6000)
  expect((await titles(pane)).filter(key => ['subs', 'plans'].includes(key))).toEqual([])
  let lists = 0
  w.holdProc = argv => void (lists += argv[1] === 'agents' ? 1 : 0)
  await w.clock.advance(70_000)
  expect(lists).toBe(0)
  setOptions(w, { hidden: ['subs'] })
  await w.clock.advance(6000)
  expect(await plans(pane)).toContain('in the background')
  // With no run a background session needs the owner after a minute; one they opened there themselves does not.
  setRuns(w, {})
  delete w.files[Object.keys(w.files).find(path => path.includes('/.dforge/runs/export-csv'))!]
  await w.clock.advance(35_000)
  expect(await plans(pane)).toContain('its run has not begun')
  w.agentsList = [{ ...LISTED, id: undefined, kind: 'interactive' }]
  await w.clock.advance(35_000)
  expect(await plans(pane)).not.toContain('has not begun')
})

test('subs: the list of sessions is asked for each 30 s at most while the section is in sight, no row waits for one that is still out, and none is asked for where nothing runs in the background (A3.340)', async ($, on) => {
  const { w, pane, asked } = await drawn($, on)
  const before = asked()
  await w.clock.advance(60_000)
  expect(asked() - before <= 2).toBe(true)
  // A machine under load: the next list takes its time, and the run stops meanwhile.
  let answer = () => {}
  w.holdProc = argv => (argv[1] === 'agents' ? new Promise<void>(resolve => (answer = resolve)) : undefined)
  await w.clock.advance(31_000)
  runs(w, { state: 'stopped', kind: 'session', reason: 'phase 3 was cut three times', at: w.clock.now() })
  await w.clock.advance(6000)
  expect(await section(pane)).toContain('stopped: phase 3 was cut three times')
  await pane.press({ key: 'subs-title' })
  runs(w, { state: 'running', at: w.clock.now() })
  await w.clock.advance(6000)
  expect(await plans(pane)).toContain('auto run session 1')
  await pane.press({ key: 'subs-title' })
  answer()
  let lists = 0
  w.holdProc = argv => void (lists += argv[1] === 'agents' ? 1 : 0)
  await w.clock.advance(6000)
  for (const path of [...w.dirs].filter(one => one.includes('/.claude'))) w.dirs.delete(path)
  for (const path of Object.keys(w.files).filter(one => one.includes('/.claude/') || one === STARTS)) delete w.files[path]
  await w.clock.advance(40_000)
  const after = lists
  await w.clock.advance(70_000)
  expect(lists - after).toBe(0)
})

test('subs: a list that cannot be read empties nothing: the runs stand by their records, and the last row says so (G3.21)', async ($, on) => {
  const { w, pane } = await drawn($, on)
  w.agentsList = 'broken' as any
  await w.clock.advance(35_000)
  expect(await section(pane)).toMatch(/Export orders to CSV auto run · session 1 of \d · 5f3a9c1e ▲ claude agents could not be read/)
  expect(await plans(pane)).toContain(POINTER)
  // The machine sleeps while the branch waits to land: neither the pane nor the line takes the old stamp for its end.
  runs(w, { state: 'finished' })
  const waiting = { state: 'waiting', why: 'main has uncommitted changes in a.ts', at: w.clock.now() }
  putLanding(w, { landing: waiting })
  await w.clock.advance(6000)
  await w.clock.advance(660_000)
  await w.clock.advance(6000)
  expect([saidOf(w), told(w)]).toEqual([['"Export orders to CSV" waits to land: main has uncommitted changes in a.ts.'], { state: 'waiting', why: waiting.why }])
  // No stamp came in the time of one: its session has ended.
  for (let n = 0; n < 10; n += 1) await w.clock.advance(20_000)
  expect([saidOf(w).length, told(w).state]).toEqual([2, 'not landed'])
})

// ---- The parts of its design that can start now ----

const HAS_MERGED = (w: World) => ({ landing: { state: 'landed', by: 'merge', into: 'main', at: w.clock.now() } })
/** A background run through, its plan the first part of a design, and its branch landed as `over` of its record says. */
async function landsBehind($: any, on: any, over: Record<string, unknown> = {}, by = 's1') {
  const w = await subs($, on, { by })
  putParts(w)
  runs(w, { state: 'finished', ...over })
  landsPart(w)
  putLanding(w, HAS_MERGED(w))
  return w
}

test('subs: the line that says that a background run has landed names the part of its design that can start now, once (C3.498, told once)', async ($, on) => {
  const w = await landsBehind($, on)
  await w.clock.advance(6000)
  expect([saidOf(w), w.notices.at(-1), landingRecord(w).freed]).toEqual([[`${MERGED_SAID} ${CAN_START}`], `${MERGED_SAID} ${CAN_START}`, true])
  await w.clock.advance(150_000)
  expect(saysCanStart(w)).toBe(1)
})

test('subs: the same in another session of the main checkout, after two minutes (C3.498)', async ($, on) => {
  const w = await landsBehind($, on, {}, 's0')
  await w.clock.advance(100_000)
  expect(saidOf(w)).toEqual([])
  await w.clock.advance(40_000)
  expect(saidOf(w)).toEqual([`${MERGED_SAID} ${CAN_START}`])
})

const THIRD_PLAN = 'docs/dforge/work/2026-12-12-0900-net/plan.md'
for (const [name, over] of [
  ['is kept to follow that run', { then: NEXT_PLAN }],
  ['is what its session builds by now', { plan: NEXT_PLAN, state: 'running' }],
  ['is what its session builds by now, with a third plan kept to follow,', { plan: NEXT_PLAN, state: 'running', then: THIRD_PLAN }],
] as [string, Record<string, unknown>][]) {
  test(`subs: a part that ${name} is not said to start now (C3.500)`, async ($, on) => {
    const w = await landsBehind($, on, over)
    await w.clock.advance(6000)
    expect([saidOf(w), landingRecord(w).freed]).toEqual([[MERGED_SAID], undefined])
  })
}

test('subs: where another session was first to claim the landing, that one says it all (C3.498)', async ($, on) => {
  const w = await landsBehind($, on)
  w.onWrite = () => putsEntry(w, { told: 'landing:landed' })
  await w.clock.advance(20_000)
  expect([saidOf(w), saysCanStart(w), landingRecord(w).freed]).toEqual([[], 0, undefined])
})

test("subs: a part of a design in a worktree of the owner's is named by its whole path (C3.498)", async ($, on) => {
  const w = await runSession($, on, MAIN)
  inFeat(w)
  placedFeat(w, '/repo')
  // Git's own record of the owner's worktree, by which it is found.
  put(w, '/repo/.git/worktrees/feat/gitdir', `${FEAT}/.git\n`)
  // Its own worktree has the piece's whole name, and went with the landing.
  putsEntry(w, { worktree: RM_FOLDER })
  putParts(w, { at: FEAT })
  landsPart(w, { at: FEAT, text: HAS_LANDED(LANDS('merge')).replace('**From:** main', '**From:** feat/x') })
  putLanding(w, HAS_MERGED(w))
  await w.clock.advance(6000)
  expect(saidOf(w)).toEqual([`${MERGED_SAID} ${CAN_START.replace(NEXT_PLAN, `${FEAT}/${NEXT_PLAN}`)}`])
})

for (const [name, by, isGone] of [["the session that started the run", 's1', false], ['another session', 's0', false], ['the session that started it, whose entry has gone by then,', 's1', true]] as [string, string, boolean][]) {
  test(`subs: at a Close typed in ${name} the part that can start is said once, beside the word that the run's branch is merged (C3.498, told once)`, async ($, on) => {
    const w = await subs($, on, { by })
    putParts(w)
    runs(w, { state: 'finished' })
    await ownerTypes($, LAND('merge'))
    await turn($, w, 'Merged.', 'answer', () => {
      landsPart(w)
      if (isGone) delete w.files[STARTS]
    })
    expect(saysCanStart(w)).toBe(1)
    // The one that started it has still to hear of the merge.
    if (by === 's0') expect([saidOf(w), entryOf(w).told]).toEqual([[], 'begun'])
    await w.clock.advance(20_000)
    expect([saysCanStart(w), saidOf(w)]).toEqual([1, by === 's0' || isGone ? [] : [MERGED_SAID]])
  })
}
