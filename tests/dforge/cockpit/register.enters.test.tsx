import { expect, test } from 'claude-code/testing'
import type { World } from './register.fixture'
import {
  CLAIMS, CLOSED, CSV, D1, FEAT, FINISHED_REPORT, HALF_BUILT, LIVE_THERE, NOTE, NOTE_AT, NOTE_TEXT, NOW, READY, REFUSED, REPORT, ROW, SETTLE, VERIFIED, WORKTREE, WT_COPY,
  answered, attended, claims, detect, handsOff, inFeat, inWorktree, mainStep, moved, next, norm, noteTurn, paneOf, placedAt, placedFeat, presses, prompts, put, resumes, rowText, runSession, setRuns, turnSays, writesNote,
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
  ['a newer note of the plan lies there', w => put(w, `${WORKTREE}/${NOTE}`, NOTE_AT(WORKTREE, THERE), NOW + 90)],
  ['a newer note with questions of the plan lies there', w => put(w, `${WORKTREE}/${NOTE.replace('.handoff.md', '-questions.handoff.md')}`, NOTE_AT(WORKTREE, THERE), NOW + 90)],
  ['the plan has a report there since', w => put(w, `${WORKTREE}/${REPORT}`, FINISHED_REPORT, NOW + 90), 'its plan has a report.'],
  ['the plan is closed there', w => put(w, `${WORKTREE}/${D1}`, CLOSED(w.files[`${WORKTREE}/${D1}`]!.text, '2026-12-15 — done')), 'its plan is closed.'],
] as [string, (w: World) => unknown, string?][])
  test(`enters: refused, nothing moved, ${name} (B3.491)`, async ($, on) => {
    const w = await noteHere($, on)
    act(w)
    expect(await resumes($, w)).toBe(REFUSED(why))
    // Nor after a press that found all well.
    expect(stays(w)).toEqual(NOTHING)
  })

test('enters: refused, a step whose worktree is on another branch, and one with a run on there, is not offered (B3.491)', async ($, on) => {
  const w = await runSession($, on, {})
  besideIt(w)
  const placed = w.detect
  w.detect = ((path: string) => (norm(path).startsWith(WORKTREE) ? { ...WT_COPY, branch: 'feat/other' } : detect({ mainRoot: '/repo', branch: 'main' }))) as any
  expect(await next($, w, VERIFIED(BUILD))).toBe('No handoff note here.')
  w.detect = placed
  setRuns(w, { [WORKTREE]: { ...LIVE_THERE, plan: D1, stampedAt: w.clock.now() } })
  expect(await next($, w, VERIFIED(BUILD))).toBe('No handoff note here.')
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
  expect([w.logs, w.clears, prompts(w), claims(w), w.sessionRoot]).toEqual([['not resumed: /cd was refused: You said no.'], 0, [], [], '/repo'])
})

test('enters: a clear that did not happen leaves no claim, and the session goes back to where it stood (B3.491)', async ($, on) => {
  const w = await noteHere($, on)
  w.failClears = 2
  await resumes($, w)
  await w.clock.advance(5000)
  expect([w.enters, w.exits, w.logs, prompts(w), claims(w), w.sessionRoot]).toEqual([[WORKTREE], ['keep'], ['not resumed: the conversation could not be cleared.'], [], [], '/repo'])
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
  expect([w.exits, w.logs, w.clears, claims(w), w.sessionRoot]).toEqual([[], [`not resumed: this session is still working. This session stands in ${WORKTREE} now.`], 0, [], WORKTREE])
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
  expect([w.exits, w.logs, w.clears, prompts(w), claims(w), w.sessionRoot]).toEqual([['keep'], ['not resumed: /cd was refused: You said no. This session stands in /repo now.'], 0, [], [], '/repo'])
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
