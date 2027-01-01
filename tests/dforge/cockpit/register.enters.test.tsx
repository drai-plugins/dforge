import { expect, test } from 'claude-code/testing'
import type { World } from './register.fixture'
import {
  CLAIMS, CLOSED, CSV, D1, FEAT, FINISHED_REPORT, HALF_BUILT, LIVE_THERE, NOTE, NOTE_AT, NOTE_TEXT, NOW, READY, REFUSED, REPORT, ROW, SETTLE, VERIFIED, WORKTREE, WT_COPY,
  answered, attended, claims, detect, handsOff, inFeat, inWorktree, mainStep, moved, next, norm, noteTurn, paneOf, placedAt, placedFeat, presses, prompts, put, resumes, rowText, runSession, setRuns, turnSays, writesNote,
  BAND, CLEAN, FOLDER, HOUR, OTHER, PANE, SECOND, START, UNMARKED, buttonsOf, cardText, headline, itemRowsOf, pressKey, sessionStart, setOptions, setPicked, world,
  BUILT_IN,
} from './register.fixture'
import { claimName, claimText } from './claims.mjs'

// ---- A press of Resume whose work lives in another worktree goes in there ----

const THERE = 'dforge/export-csv'
const RECORD = '/repo/.git/worktrees/export-csv/gitdir'
const BUILD = `Continue ${D1}`
const PASTE = (row = ROW, at = WORKTREE) => `it belongs to another folder. Paste this: cd '${at}'; claude '${row}'`
const keysOf = async (pane: any): Promise<string[]> => (await pane.findAll({ type: 'Button' })).map((one: any) => String(one.key))
const planOf = (w: World) => (w.sets.at(-1)?.value as any)?.plan
const stays = (w: World) => [w.enters, w.exits, w.cds, w.clears, prompts(w), claims(w), w.sessionRoot]
const NOTHING = [[], [], [], 0, [], [], '/repo']

/** The plan is built in its worktree, by Git's records too, and the session stands in the main checkout. */
function besideIt(w: World) {
  inWorktree(w, HALF_BUILT)
  put(w, RECORD, `${WORKTREE}/.git\n`)
  placedAt(w, '/repo')
  Object.assign(w, { exitAnswer: { result: {} }, onEnter: () => (w.sessionRoot = w.enters.at(-1)!) })
}
/** The same, with the plan's note in the main checkout, which names that worktree. */
async function noteHere($: any, on: any) {
  const w = await runSession($, on, {})
  besideIt(w)
  put(w, NOTE, NOTE_AT(WORKTREE, THERE), NOW + 50)
  return w
}

test("enters: a press on a note here that names a worktree goes in there: the note claimed, the conversation cleared, the note's own path sent, the pane on that plan (B3.491)", async ($, on) => {
  const w = await noteHere($, on)
  const seen: unknown[] = []
  w.onEnter = () => {
    seen.push([claims(w), w.clears])
    w.sessionRoot = w.enters.at(-1)!
  }
  const pane = await paneOf($)
  await w.clock.advance(1000)
  await pane.press({ key: (await keysOf(pane)).find(key => key.startsWith('resume'))! })
  await w.clock.advance(SETTLE)
  // Claimed before it moves, and cleared after that.
  expect(seen).toEqual([[['s1'], 0]])
  expect([w.enters, w.clears, prompts(w), w.sessionRoot, planOf(w), w.logs.filter(one => one.startsWith('not'))]).toEqual([[WORKTREE], 1, [ROW], WORKTREE, D1, []])
  expect(claims(w)).toEqual([w.sessionId])
  await w.clock.advance(1000)
  expect((await rowText(pane, 'plans'))[0]).toBe(CSV)
})

test('enters: a note that this conversation wrote in the worktree before it left (B3.491)', async ($, on) => {
  const w = await handsOff($, on, {})
  besideIt(w)
  w.sessionRoot = WORKTREE
  const path = `${WORKTREE}/${NOTE}`
  await writesNote($, w, path as any, { tool: 'Write', file_path: path, content: NOTE_TEXT })
  w.sessionRoot = '/repo'
  await turnSays($, READY)
  w.doing = { status: 'idle' }
  const row = ROW.replace('/repo', WORKTREE)
  expect(await resumes($, w)).toBe(`Clearing, then: ${row}`)
  expect([w.enters, w.clears, prompts(w), claims(w), planOf(w)]).toEqual([[WORKTREE], 1, [row], [w.sessionId], D1])
})

test("enters: a next step whose plan is built in a worktree is offered, and goes in with its path written for there (B3.491)", async ($, on) => {
  const w = await runSession($, on, {})
  besideIt(w)
  expect(await next($, w, VERIFIED(BUILD))).toBe(`Clearing, then: ${BUILD}`)
  expect([w.enters, w.clears, prompts(w), planOf(w)]).toEqual([[WORKTREE], 1, [BUILD], D1])
  w.sessionRoot = '/repo'
  expect(await next($, w, VERIFIED(`Build /repo/${D1} (dforge:using-dforge).`))).toBe(`Clearing, then: Build /repo/${D1} (dforge:using-dforge).`)
  expect([w.enters.length, prompts(w).at(-1)]).toEqual([2, `Build ${WORKTREE}/${D1} (dforge:using-dforge).`])
})

const ELSEWHERE = { root: WORKTREE, mainRoot: '/repo' }
for (const [name, act, why = PASTE()] of [
  ['the worktree is on another branch now', w => void (w.detect = (path: string) => (norm(path).startsWith(WORKTREE) ? detect({ ...ELSEWHERE, branch: 'feat/other' }) : detect({ mainRoot: '/repo', branch: 'main' }))) as any],
  ["the worktree's plan names another branch than the one out there", w => put(w, `${WORKTREE}/${D1}`, w.files[`${WORKTREE}/${D1}`]!.text.replace(THERE, 'feat/plan'))],
  ['the folder is none of this repository by its records', w => delete w.files[RECORD]],
  ['the plan cannot be read there', w => delete w.files[`${WORKTREE}/${D1}`]],
  ['an auto run is on there', w => setRuns(w, { [WORKTREE]: { ...LIVE_THERE, plan: D1, stampedAt: w.clock.now() } })],
  ['the plan has a report there since', w => put(w, `${WORKTREE}/${REPORT}`, FINISHED_REPORT, NOW + 90), `its plan has a report. Say: Continue ${BUILT_IN}/${D1}.`],
  ['the plan is closed there', w => put(w, `${WORKTREE}/${D1}`, CLOSED(w.files[`${WORKTREE}/${D1}`]!.text, '2026-12-15 — done')), 'its plan is closed. Say what you want to build next.'],
] as [string, (w: World) => unknown, string?][])
  test(`enters: refused, nothing moved, ${name} (B3.491)`, async ($, on) => {
    const w = await noteHere($, on)
    act(w)
    expect(await resumes($, w)).toBe(REFUSED(why))
    // Nor after a press that found all well.
    expect(stays(w)).toEqual(NOTHING)
  })

for (const [name, file] of [['a newer note of the plan', NOTE], ['a newer note with questions of the plan', NOTE.replace('.handoff.md', '-questions.handoff.md')]] as const)
  test(`enters: refused, nothing moved, ${name} came there since the older one here was drawn; it stands there next, and goes in (B3.491, B3.495)`, async ($, on) => {
    const w = await noteHere($, on)
    const pane = await paneOf($)
    await w.clock.advance(1000)
    put(w, `${WORKTREE}/${file}`, NOTE_AT(WORKTREE, THERE), NOW + 90)
    await pane.press({ key: 'resume' })
    await w.clock.advance(0)
    // The line to paste is broken over the rows.
    expect((await rowText(pane, 'plans')).map(row => row.trim()).join('')).toContain('Not resumed: it belongs to another folder.')
    expect(stays(w)).toEqual(NOTHING)
    expect(await resumes($, w)).toBe(`Clearing, then: ${ROW.replace(`/repo/${NOTE}`, `${WORKTREE}/${file}`)}`)
  })

test('enters: refused, a step whose worktree is on another branch, and one with a run on there, is not offered (B3.491)', async ($, on) => {
  const w = await runSession($, on, {})
  besideIt(w)
  const placed = w.detect
  w.detect = ((path: string) => (norm(path).startsWith(WORKTREE) ? { ...WT_COPY, branch: 'feat/other' } : detect({ mainRoot: '/repo', branch: 'main' }))) as any
  expect(await next($, w, VERIFIED(BUILD))).toBe('No handoff note here. Say what to go on with.')
  w.detect = placed
  setRuns(w, { [WORKTREE]: { ...LIVE_THERE, plan: D1, stampedAt: w.clock.now() } })
  expect(await next($, w, VERIFIED(BUILD))).toBe('No handoff note here. Say what to go on with.')
  expect(stays(w)).toEqual(NOTHING)
})

test('enters: refused, a note of the main checkout from a worktree (B3.491)', async ($, on) => {
  const w = await noteHere($, on)
  delete w.files[`/repo/${NOTE}`]
  put(w, `${WORKTREE}/${NOTE}`, NOTE_AT('/repo', 'main'), NOW + 50)
  w.sessionRoot = WORKTREE
  expect(await resumes($, w)).toBe(REFUSED(PASTE(ROW.replace('/repo', WORKTREE), '/repo')))
  expect(stays(w)).toEqual([[], [], [], 0, [], [], WORKTREE])
})

test('enters: refused, a note that another session took moves nothing; a second press goes in (B3.491)', async ($, on) => {
  const w = await noteHere($, on)
  const file = `${CLAIMS}/${claimName(`/repo/${NOTE}`, NOTE_AT(WORKTREE, THERE))}`
  put(w, file, claimText('4f2a9c', NOW), NOW)
  await resumes($, w)
  expect(w.logs.join()).toContain('session 4f2a… took this note')
  expect(stays(w)).toEqual([[], [], [], 0, [], ['4f2a9c'], '/repo'])
  await resumes($, w)
  expect([w.enters, w.clears, prompts(w)]).toEqual([[WORKTREE], 1, [ROW]])
})

const AT_WORK = { cwd: WORKTREE, sessionId: 'bbbb2222-0000', kind: 'interactive', status: 'busy' }
const BESIDE = REFUSED('session bbbb2222 is at work in the worktree this goes into, and both would change its files. Press Resume again to go in beside it.')
test('enters: a session at work in the worktree is named and nothing moves; a second press goes in beside it, for a note and for a next step (B3.492)', async ($, on) => {
  const w = await noteHere($, on)
  w.agentsList = [AT_WORK]
  expect(await resumes($, w)).toBe(BESIDE)
  expect(stays(w)).toEqual(NOTHING)
  expect(await resumes($, w)).toBe(`Clearing, then: ${ROW}`)
  expect([w.enters, w.clears, prompts(w)]).toEqual([[WORKTREE], 1, [ROW]])
  delete w.files[`/repo/${NOTE}`]
  w.sessionRoot = '/repo'
  // It is named anew after ten minutes. The step is still offered: the press alone is held back.
  await w.clock.advance(11 * 60_000)
  expect(await next($, w, VERIFIED(BUILD))).toBe(BESIDE)
  expect([w.enters.length, w.clears]).toEqual([1, 1])
  expect(await resumes($, w)).toBe(`Clearing, then: ${BUILD}`)
  expect([w.enters.length, w.clears, prompts(w).at(-1)]).toEqual([2, 2, BUILD])
})

for (const [who, one] of [['that rests in the worktree', { ...AT_WORK, status: 'idle' }], ['at work in the folder it leaves', { ...AT_WORK, cwd: '/repo' }]] as const)
  test(`enters: a session ${who} holds no press back (B3.492)`, async ($, on) => {
    const w = await noteHere($, on)
    w.agentsList = [one]
    await resumes($, w)
    expect([w.enters, w.clears, prompts(w)]).toEqual([[WORKTREE], 1, [ROW]])
  })

test('enters: a move that failed leaves no claim and clears nothing (B3.491)', async ($, on) => {
  const w = await noteHere($, on)
  Object.assign(w, { enterAnswer: { isError: true, result: 'refused' }, onEnter: null, cdRefusal: 'You said no.' })
  await resumes($, w)
  expect([w.logs, w.clears, prompts(w), claims(w), w.sessionRoot]).toEqual([[`not resumed: /cd was refused: You said no. Type /cd ${WORKTREE}, then press again.`], 0, [], [], '/repo'])
})

test('enters: a clear that did not happen leaves no claim, and the session goes back to where it stood (B3.491)', async ($, on) => {
  const w = await noteHere($, on)
  w.failClears = 2
  await resumes($, w)
  await w.clock.advance(5000)
  expect([w.enters, w.exits, w.logs, prompts(w), claims(w), w.sessionRoot]).toEqual([[WORKTREE], ['keep'], ['not resumed: the conversation could not be cleared. Type /clear, then press again.'], [], [], '/repo'])
})

test('enters: a turn that begins during the move keeps its folder: nothing is cleared, and the words say where the session stands (B3.491)', async ($, on) => {
  const w = await noteHere($, on)
  await answered($, 'resume')
  let begun: Promise<unknown> | null = null
  w.onEnter = () => {
    w.sessionRoot = WORKTREE
    begun = mainStep($)
  }
  await w.clock.advance(SETTLE)
  await begun
  await w.clock.advance(5000)
  expect([w.exits, w.logs, w.clears, claims(w), w.sessionRoot]).toEqual([[], [`not resumed: this session is still working. Press again once its turn is over. This session stands in ${WORKTREE} now.`], 0, [], WORKTREE])
})

test('enters: from one worktree to another, an entry that failed: the words say where the session stands (B3.491)', async ($, on) => {
  const w = await noteHere($, on)
  const text = w.files[`/repo/${NOTE}`]!.text
  delete w.files[`/repo/${NOTE}`]
  inFeat(w)
  put(w, '/repo/.git/worktrees/feat/gitdir', `${FEAT}/.git\n`)
  put(w, `${FEAT}/${NOTE}`, text, NOW + 50)
  placedFeat(w, FEAT)
  Object.assign(w, { enterAnswer: { isError: true, result: 'refused' }, onEnter: null, cdRefusal: 'You said no.' })
  await resumes($, w)
  expect([w.exits, w.logs, w.clears, prompts(w), claims(w), w.sessionRoot]).toEqual([['keep'], [`not resumed: /cd was refused: You said no. Type /cd ${WORKTREE}, then press again. This session stands in /repo now.`], 0, [], [], '/repo'])
})

test('enters: a Hand off whose note was written in another worktree moves nothing: that note is not checked (B3.491)', async ($, on) => {
  const { w } = await attended($, on)
  await presses($, w)
  const given = w.prompts.length
  await noteTurn($, w, { act: () => {
    besideIt(w)
    w.detect = detect({ root: '/other', branch: 'main' })
    moved(w, '/other')
  } })
  expect([w.enters, w.clears, w.prompts.length]).toEqual([[], 0, given])
  expect(w.logs.join()).toContain('not handed off: it belongs to another folder.')
})

// ---- A note that lies in the worktree of the plan on show has its Resume here (B3.495) ----

const IN_TREE = `${WORKTREE}/${NOTE}`
const TREE_ROW = ROW.replace('/repo', WORKTREE)
const STEP_WORDS = 'Phase 3: write the streaming writer test'
const OTHER_NOTE = SECOND.replace('.md', '.handoff.md')
const RULE = (width: number) => '─'.repeat(width)
/** A terminal in which no pane docks: the card stands. */
const NARROW = { given: { isPlaced: false } }
/** The main checkout's cockpit on the plan that its worktree builds, whose note lies there alone; `act` changes that before the session begins. */
async function noteInTree($: any, on: any, act: (w: World) => unknown = () => undefined, { columns = 56, surface = 'terminal', given = {} } = {}) {
  const w = world(on, { status: CLEAN, files: { [D1]: UNMARKED }, agentsList: [], ...given })
  w.engine = $
  besideIt(w)
  put(w, IN_TREE, NOTE_TEXT, NOW + 50)
  setPicked(w, { '/repo': D1 })
  act(w)
  await sessionStart($, START)
  const pane = await $.ui.mount({ ...PANE(columns), surface })
  await w.clock.advance(5000)
  return { w, pane }
}
/** With nothing half built there: a start in the background is refused for that before it is tried. */
const canStart = (w: World) => void inWorktree(w, UNMARKED)
const rowsOfPlan = async (pane: any) => (await rowText(pane, 'plans')).map(row => row.trimEnd())
const noteRow = async (pane: any) => (await rowText(pane, 'plans')).find(row => row.startsWith('📝'))?.trim().replace(/ {2,}/g, ' ')
const cardRows = async ($: any) => {
  const card = await $.ui.mount({ ...BAND(80), surface: 'terminal' })
  const items = (await itemRowsOf(card, 'card-')).flat()
  return { card, words: items.map((one: any) => (Array.isArray(one) ? one[0] : `[${one.button}]`)).join('') }
}

for (const [columns, rows] of [
  [56, ['Export orders to CSV', '🔔 no session builds it', '🌳 worktree export-csv', RULE(52), '📝 handoff note 2', STEP_WORDS]],
  [40, ['Export orders to CSV', '🔔 no session builds it', '', '🌳 worktree export-csv', RULE(36), '📝 handoff note 2', 'Phase 3: write the streaming writer', 'test']],
] as [number, string[]][])
  test(`enters: the note in the plan's worktree stands under the plan with its Resume, ${columns} columns (B3.495)`, async ($, on) => {
    const { pane } = await noteInTree($, on, undefined, { columns })
    expect([await rowsOfPlan(pane), await buttonsOf(pane)]).toEqual([rows, ['Run in background', 'Resume']])
  })

test('enters: a start that failed says why above the note in the worktree, and the card says it and keeps Open (B3.495)', async ($, on) => {
  const { w, pane } = await noteInTree($, on, canStart, NARROW)
  w.bgAnswer = { exitCode: 1, stdout: '', stderr: 'error: not logged in' }
  await pressKey(pane, w, 'run-background')
  expect([await rowsOfPlan(pane), await buttonsOf(pane)]).toEqual([
    ['Export orders to CSV', '🔔 no session builds it', '   Background session not started: error: not logged', '   in.', '   Press again once that is mended.', '🌳 worktree export-csv', RULE(52), '📝 handoff note 2', STEP_WORDS],
    ['Run in background', 'Resume'],
  ])
  const { words } = await cardRows($)
  expect([words.includes('[Open]'), words.includes('Resume'), words.includes('Background session not started')]).toEqual([true, false, true])
})

test('enters: the card has the Resume of the note in the worktree and its next step, and a press goes in (B3.495)', async ($, on) => {
  const { w } = await noteInTree($, on, undefined, NARROW)
  const { card, words } = await cardRows($)
  expect(words).toContain('🔔 no session builds it')
  expect([words.includes('[Resume]'), words.includes('[Open]'), words.includes(`Next: ${STEP_WORDS}`)]).toEqual([true, false, true])
  await pressKey(card, w, 'resume')
  await w.clock.advance(SETTLE)
  expect([w.enters, w.clears, prompts(w)]).toEqual([[WORKTREE], 1, [TREE_ROW]])
})

test('enters: in the app the note in the worktree has the two buttons for its prompt, which names its whole path there (B3.495)', async ($, on) => {
  const { w, pane } = await noteInTree($, on, undefined, { surface: 'desktop' })
  // The app draws the rule as a line of its own, with no words.
  expect([await rowsOfPlan(pane), await buttonsOf(pane)]).toEqual([[CSV, '🔔 no session builds it', '🌳 worktree export-csv', '', '📝 handoff note 2', STEP_WORDS], ['Copy prompt', 'Put in input']])
  await pane.press({ key: 'copy-prompt' })
  expect(w.copies.at(-1)!.text).toBe(TREE_ROW)
})

/** What a press that went in leaves: one clear, the worktree's note sent and claimed by the new conversation, and nothing changed in the main checkout. */
const wentIn = async (w: World) => [w.enters, w.clears, prompts(w), claims(w).length === 1 && claims(w)[0] === w.sessionId, w.sessionRoot, planOf(w), Object.keys(w.files).filter(one => one.startsWith('/repo/docs')).sort()]
const WENT_IN = (files: string[]) => [[WORKTREE], 1, [TREE_ROW], true, WORKTREE, D1, files.map(one => `/repo/${one}`).sort()]
for (const [what, press] of [
  // The kit raises no ui.key: folded, where no button has `e`, it is driven in a real session, and so is `l`.
  ['its button, which has the key e', async (_: any, w: World, pane: any) => {
    expect((await pane.find({ key: 'resume' }))?.props.hotkey).toBe('e')
    await pressKey(pane, w, 'resume')
  }],
  ['/dforge:cockpit resume', async ($: any, w: World) => expect(await resumes($, w)).toBe(`Clearing, then: ${TREE_ROW}`)],
  ['/dforge:cockpit resume with Plans hidden', async ($: any, w: World) => {
    setOptions(w, { hidden: ['plans'] })
    await w.clock.advance(1000)
    expect(await resumes($, w)).toBe(`Clearing, then: ${TREE_ROW}`)
  }],
] as [string, ($: any, w: World, pane: any) => unknown][])
  test(`enters: the note in the plan's worktree is gone on from by ${what} (B3.495)`, async ($, on) => {
    const { w, pane } = await noteInTree($, on)
    await press($, w, pane)
    await w.clock.advance(SETTLE)
    expect(await wentIn(w)).toEqual(WENT_IN([D1]))
  })

for (const [what, mtimeMs, row] of [
  ['an older one of this checkout gives way', NOW + 40, 'handoff note 2'],
  ['one of the same time stays', NOW + 50, 'handoff note 7'],
  ['a newer one stays', NOW + 60, 'handoff note 7'],
] as [string, number, string][])
  test(`enters: of the notes of one plan here and in its worktree one is drawn: ${what} (B3.495)`, async ($, on) => {
    const { pane } = await noteInTree($, on, w => put(w, NOTE, NOTE_AT(WORKTREE, THERE).replace('handoff 2', 'handoff 7'), mtimeMs))
    expect([await noteRow(pane), await buttonsOf(pane)]).toEqual([`📝 ${row}`, ['Run in background', 'Resume']])
  })

for (const [what, isTyped] of [['just written', false], ['written before the last prompt', true]] as const)
  test(`enters: the command goes by the newer note in the worktree, also after an older one of its own, ${what}, as the button does (B3.495)`, async ($, on) => {
    const { w, pane } = await noteInTree($, on, w => delete w.files[IN_TREE])
    await writesNote($, w)
    await turnSays($, READY)
    if (isTyped) {
      await $.prompt.submit({ text: 'thanks', origin: { kind: 'composer' } } as any)
      await turnSays($, 'Fine.')
    }
    w.doing = { status: 'idle' } as any
    await w.clock.advance(6000)
    // Alone, its own is the one meant.
    expect(await resumes($, w)).not.toContain(WORKTREE)
    put(w, IN_TREE, NOTE_TEXT.replace('handoff 2', 'handoff 9'), w.clock.now())
    await w.clock.advance(6000)
    expect(await noteRow(pane)).toBe('📝 handoff note 9')
    expect(await resumes($, w)).toBe(`Clearing, then: ${TREE_ROW}`)
  })

for (const [what, act] of [
  ['no note lies there', () => undefined],
  ['a press on the one there would be refused', w => put(w, IN_TREE, NOTE_AT('/elsewhere', THERE), NOW + 50)],
] as [string, (w: World) => unknown][])
  test(`enters: the card keeps Open beside a note of this checkout alone, where ${what} (B3.495)`, async ($, on) => {
    await noteInTree($, on, w => {
      delete w.files[IN_TREE]
      put(w, NOTE, NOTE_AT('/repo', 'main'), NOW - 50)
      act(w)
    }, NARROW)
    const { words } = await cardRows($)
    expect([words.includes('🔔 no session builds it'), words.includes('[Open]'), words.includes('Resume')]).toEqual([true, true, false])
  })

test('enters: while a new list of the sessions is long in coming the command goes by the last one, as the rows do (B3.495)', async ($, on) => {
  const { w, pane } = await noteInTree($, on)
  let answer = () => {}
  w.holdProc = argv => (argv[1] === 'agents' ? new Promise<void>(resolve => (answer = resolve)) : undefined)
  await w.clock.advance(31_000)
  expect(await noteRow(pane)).toBe('📝 handoff note 2')
  const said = answered($, 'resume')
  await w.clock.advance(5100)
  w.holdProc = undefined as any
  answer()
  await w.clock.advance(SETTLE)
  expect(await said).toBe(`Clearing, then: ${TREE_ROW}`)
})

/** Another plan of the main checkout, with its note. */
const withOther = (w: World) => {
  put(w, SECOND, OTHER('Import orders'), NOW - HOUR)
  put(w, OTHER_NOTE, NOTE_AT('/repo', 'main'), NOW - HOUR)
}
test('enters: with a note of another plan here the command opens the list, which has both, and a new conversation begins with the plan (B3.495)', async ($, on) => {
  const { w, pane } = await noteInTree($, on, withOther)
  expect([(await rowsOfPlan(pane))[0], (await cardText(pane, 'plans')).includes('+1 other handoff')]).toEqual([CSV, true])
  expect(await answered($, 'resume')).toBe('Cockpit opened.')
  await w.clock.advance(SETTLE)
  expect([await headline(pane, 'plans'), await buttonsOf(pane)]).toEqual(['2 handoffs', ['Resume', 'Resume', 'Close list']])
  await pressKey(pane, w, `resume-${NOTE}`)
  expect([w.enters, prompts(w)]).toEqual([[WORKTREE], [TREE_ROW]])
})

test('enters: with that list open the card offers the list, and not the Resume of one of the two (B3.495)', async ($, on) => {
  const { w, pane } = await noteInTree($, on, withOther, NARROW)
  await pressKey(pane, w, 'handoffs')
  const { words } = await cardRows($)
  expect([words.includes('2 handoffs to choose from'), words.includes('[Handoffs]'), words.includes('[Resume]')]).toEqual([true, true, false])
})

test("enters: the other plan's Resume in that list goes on here (B3.495)", async ($, on) => {
  const { w, pane } = await noteInTree($, on, withOther)
  await answered($, 'resume')
  await pressKey(pane, w, `resume-${OTHER_NOTE}`)
  expect([w.enters, prompts(w)]).toEqual([[], [ROW.replace(NOTE, OTHER_NOTE)]])
})

test('enters: six notes, one of them in the worktree, stand on two pages (B3.495)', async ($, on) => {
  const { w, pane } = await noteInTree($, on, w => {
    // The oldest of them is the worktree's.
    put(w, IN_TREE, NOTE_TEXT, NOW - 9 * HOUR)
    for (let i = 1; i <= 5; i += 1) put(w, `${FOLDER}/2026-12-0${i}-more.handoff.md`, NOTE_TEXT, NOW - i * HOUR)
  })
  await answered($, 'resume')
  await w.clock.advance(SETTLE)
  expect((await buttonsOf(pane)).filter(one => one === 'Resume').length).toBe(5)
  await pressKey(pane, w, 'handoffs-more')
  expect((await cardText(pane, 'plans')).includes(CSV)).toBe(true)
  expect((await buttonsOf(pane)).filter(one => one === 'Resume').length).toBe(1)
  await pressKey(pane, w, `resume-${NOTE}`)
  expect(prompts(w)).toEqual([TREE_ROW])
})

const LISTED = { cwd: WORKTREE, sessionId: 'bbbb2222-0000', id: 'bbbb2222', kind: 'interactive', status: 'idle' }
for (const [what, act] of [
  ['a session stands there', w => void (w.agentsList = [LISTED])],
  ['the list of sessions cannot be read', w => void (w.agentsList = 'no list' as any)],
  ['the report is there', w => put(w, `${WORKTREE}/${REPORT}`, FINISHED_REPORT, NOW + 90)],
  ['the worktree is gone', w => delete w.files[`${WORKTREE}/.git`]],
  ['the worktree has another branch out', w => void (w.detect = (path: string) => (norm(path).startsWith(WORKTREE) ? { ...WT_COPY, branch: 'feat/other' } : detect({ mainRoot: '/repo', branch: 'main' }))) as any],
  ['a run is on there', w => setRuns(w, { [WORKTREE]: { ...LIVE_THERE, plan: D1, stampedAt: w.clock.now() } })],
  ['the plan is closed there', w => put(w, `${WORKTREE}/${D1}`, CLOSED(w.files[`${WORKTREE}/${D1}`]!.text, '2026-12-15 — done'))],
  ['its note names another folder', w => put(w, IN_TREE, NOTE_AT('/elsewhere', THERE), NOW + 50)],
  ['no note is there', w => delete w.files[IN_TREE]],
] as [string, (w: World) => unknown][])
  test(`enters: no Resume here for the note in the plan's worktree where ${what} (B3.495)`, async ($, on) => {
    const { w, pane } = await noteInTree($, on, act)
    expect([await noteRow(pane), (await buttonsOf(pane)).includes('Resume')]).toEqual([undefined, false])
    expect(await resumes($, w)).toBe('No handoff note here. Say what to go on with.')
    expect(stays(w)).toEqual(NOTHING)
  })

test('enters: while a start is under way the note in the worktree has no row (B3.495)', async ($, on) => {
  const { w, pane } = await noteInTree($, on, canStart)
  let answer = () => {}
  w.holdProc = argv => (argv[1] === '--bg' ? new Promise<void>(resolve => (answer = resolve)) : undefined)
  const press = pane.press({ key: 'run-background' })
  await w.clock.advance(0)
  expect([(await rowsOfPlan(pane))[1], await noteRow(pane)]).toEqual([expect.stringMatching(/starting…$/), undefined])
  answer()
  await press
})

test('enters: a note in the worktree that changed since it was drawn is refused, and the new one stands there at once (B3.495)', async ($, on) => {
  const { w, pane } = await noteInTree($, on)
  put(w, IN_TREE, NOTE_TEXT.replace('handoff 2', 'handoff 3').replace(STEP_WORDS, 'Phase 4: the button'), NOW + 70)
  await pane.press({ key: 'resume' })
  await w.clock.advance(0)
  expect(stays(w)).toEqual(NOTHING)
  const rows = await rowsOfPlan(pane)
  expect([await noteRow(pane), rows.includes('Phase 4: the button'), rows.join(' ').replace(/\s+/g, ' ')]).toEqual(['📝 handoff note 3', true, expect.stringContaining('Not resumed: the note has changed: look again.')])
})

test('enters: the rows of the note in the worktree go once a session stands there, and reading it starts no process more (B3.495)', async ($, on) => {
  const { w, pane } = await noteInTree($, on)
  const asked = async (ms: number) => {
    const from = w.procs.length
    await w.clock.advance(ms)
    return w.procs.slice(from).map(one => one.argv.slice(0, 3).join(' ')).sort()
  }
  const withNote = await asked(60_000)
  delete w.files[IN_TREE]
  await w.clock.advance(5000)
  expect(await noteRow(pane)).toBe(undefined)
  expect(withNote.length).toBeLessThanOrEqual((await asked(60_000)).length)
  put(w, IN_TREE, NOTE_TEXT, NOW + 80)
  await w.clock.advance(5000)
  expect(await noteRow(pane)).toBe('📝 handoff note 2')
  w.agentsList = [LISTED]
  await w.clock.advance(35_000)
  expect([await noteRow(pane), (await rowsOfPlan(pane))[1]]).toEqual([undefined, '⏳ session bbbb2222, no run yet'])
})
