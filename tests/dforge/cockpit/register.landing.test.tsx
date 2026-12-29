import { expect, test } from 'claude-code/testing'
import { claimText, mergeClaimWords } from './claims.mjs'
import { NUDGE } from './run.mjs'
import type { World, Given, Branch } from './register.fixture'
import {
  itemRowsOf, HOME, TIP, CLEAN, makesWorktree, askText, inWorktree, recordAt, NOW, FOLDER, PLAN_TEXT, FINISHED_REPORT, BUILT, UNMARKED, OTHER, D1, REPORT,
  SECOND, detect, status, START, TURN, sessionStart, turnEnd, run, merged, words, rowText, headline, place, opened, start, DAY, passes, ends, background,
  leaves, noted, CSV, mainStep, opens, DONE, shell, ownerTypes, READY, record, prompts, SETTLE, runSession, says, turn, builds, picks, started, answered,
  asked, CI, changed, named, RUN, paneOf, WORKTREE, stands, WORK, PIECE_PLAN, ON, HERE, put, buttonsOf, sends, next, changes, starts, stopsWith, reports,
  edits, uncommitted, commits, without, WT_MAIN, placedAt, MERGE_CLAIM, THEIRS, cardText, claimOf, landing, pressKey, BUILT_OTHER, LANDS, HAS_LANDED, PR_OPEN,
  GAP_REPORT, RED_REPORT, CSV_PIECE, landingAt, landingRecord, putLanding, CLOSE_HERE, GO_THERE, READ_AGAIN, landsHere, hasKeptRow, APPROVALS, ASKED_FOR,
  TO_BUILD, writesPlan, rm, charge, usesOf, NOT_AGAIN, ITEMS, ITEM_FILE, LEFT_OUT, HEADED, GREEN, OWN_CLOSE, PR_CLOSE, closes, told, NOT_LANDED, LANDING_VIEW,
  branchIs, endsRun, lands, putLanded, LINT_ON_CI, ON_CI_GATE, TO_MEND, KEPT_SAID, MERGED_SAID, PHONE, reportsThere, UP, setRuns, setPicked, DEAD, world,
  LANDINGS, LAND, BUILT_IN, NO_STEP, compacts, runsFileOf, SHELL, runsBy, linked, waited, NOT_SENT, denied, OWNERS_COMMITS, ALONG, AFTER, SWEPT, followed, STOPPED,
  asksNow,
} from './register.fixture'



for (const [name, text, isOpen] of [
  ['to be merged', LANDS('merge'), true],
  ['to be a pull request', LANDS('pull request'), true],
  ['to be kept', LANDS('keep'), false],
  ['with no landing line', LANDS(null), false],
  ["on the owner's own branch", ON(HERE, BUILT(PLAN_TEXT)).replace('**Branch:**', '**Lands by:** merge\n**Branch:**'), false],
] as [string, string, boolean][]) {
  test(`landing: a plan of this checkout with a clean report, ${name}, ${isOpen ? 'stays open with Land it' : 'is closed as before'}`, async ($, on) => {
    const { pane } = await landsHere($, on, { [D1]: text, [REPORT]: FINISHED_REPORT })
    expect([await buttonsOf(pane), (await rowText(pane, 'plans'))[0]]).toEqual(isOpen ? [['Merge', 'Pull request'], CSV] : [[], 'Say what you want to build.'])
  })
}

test('landing: with an ask that is not done the branch is kept and can be landed; with a failed gate it cannot', async ($, on) => {
  const { w, pane } = await landsHere($, on, { [D1]: LANDS('merge'), [REPORT]: GAP_REPORT })
  expect(await rowText(pane, 'plans')).toEqual(expect.arrayContaining(['🔔 branch kept', '   is not done']))
  expect(await buttonsOf(pane)).toEqual(['Merge', 'Pull request'])
  put(w, REPORT, RED_REPORT, NOW + 5)
  await w.clock.advance(READ_AGAIN)
  expect(await cardText(pane, 'plans')).toContain(`🔔 branch kept Say: Continue ${D1}: the gate "Lint" failed`)
  expect(await buttonsOf(pane)).toEqual([])
})

test('landing: each press for a plan of the main checkout sends its Close, and a landed plan has a row of its own for a day', async ($, on) => {
  const { w, pane } = await landsHere($, on, { [D1]: LANDS('merge'), [REPORT]: FINISHED_REPORT })
  putLanding(w)
  await pressKey(pane, w, 'land-merge')
  await turn($, w, 'Nothing has landed yet.')
  await pressKey(pane, w, 'land-pr')
  expect(prompts(w)).toEqual([CLOSE_HERE('merge'), CLOSE_HERE('pull request, before the push')])
  put(w, D1, PR_OPEN(LANDS('pull request')), NOW + 5)
  await turn($, w, 'Nothing has landed yet.')
  await w.clock.advance(READ_AGAIN)
  expect(await rowText(pane, 'plans')).toContain('🔀 pull request open')
  expect(await buttonsOf(pane)).toEqual(['It is merged'])
  await pressKey(pane, w, 'land-merged')
  expect(prompts(w).at(-1)).toBe(CLOSE_HERE('pull request, merged'))
  await turn($, w, 'Nothing has landed yet.')
  expect(w.clears).toBe(0)
  // Closed on the remote without a merge: with its line taken out the plan is where its report left it.
  put(w, D1, LANDS('pull request'), NOW + 6)
  await w.clock.advance(READ_AGAIN)
  expect(await buttonsOf(pane)).toEqual(['Merge', 'Pull request'])
  put(w, D1, PR_OPEN(LANDS('pull request')), NOW + 7)
  await w.clock.advance(READ_AGAIN)
  put(w, D1, HAS_LANDED(LANDS('merge')), NOW + 6)
  await w.clock.advance(2 * READ_AGAIN)
  expect((await rowText(pane, 'plans')).map(row => row.trimEnd()).filter(row => /^[^─]/.test(row))).toEqual(['Say what you want to build.', '✅ Export orders to CSV · merged into main'])
  expect(landingRecord(w).landing).toEqual({ state: 'landed', by: 'merge', into: 'main', at: expect.any(Number) })
})

test('landing: a press is refused by a live run, a build in hand and another landing, each under the buttons', async ($, on) => {
  const { w, pane } = await landsHere($, on, { [D1]: LANDS('merge'), [REPORT]: FINISHED_REPORT })
  setPicked(w, { '/repo': D1 })
  put(w, SECOND, ON(HERE, BUILT_OTHER), NOW + 5)
  await pressKey(pane, w, 'land-merge')
  expect(await cardText(pane, 'plans')).toContain('× Not landed: this checkout has a build in hand: "Other plan": finish or close it first.')
  delete w.files[`/repo/${SECOND}`]
  const theirs = THEIRS(w, 60_000)
  put(w, MERGE_CLAIM, claimText(theirs.session, theirs.at), theirs.at)
  await pressKey(pane, w, 'land-merge')
  expect(await cardText(pane, 'plans')).toContain(`× Not landed: ${mergeClaimWords(theirs)}`)
  delete w.files[MERGE_CLAIM]
  setRuns(w, { '/repo': { ...RUN, plan: SECOND, owner: 'other', stampedAt: w.clock.now() } })
  await pressKey(pane, w, 'land-merge')
  expect(await cardText(pane, 'plans')).toContain('is on. Stop it first.')
  expect([prompts(w), w.clears]).toEqual([[], 0])
})

test('landing: from a press on Merge to the end of its turn the row says that it lands, with Stop alone, and then that it is merged (G3.395)', async ($, on) => {
  const { w, pane } = await landsHere($, on, { [D1]: LANDS('merge'), [REPORT]: FINISHED_REPORT })
  const goes = async () => {
    await pressKey(pane, w, 'land-merge')
    await says($, w, 'busy')
    await mainStep($)
    await w.clock.advance(READ_AGAIN)
  }
  await goes()
  expect([/landing +(· )?merge into main/.test(await cardText(pane, 'plans')), await buttonsOf(pane)]).toEqual([true, ['Stop']])
  // A turn that ends with nothing landed gives the two ways back.
  await turnEnd($, { ...TURN, answer: 'Shall I commit src/a.ts first?' })
  await says($, w, 'idle')
  await w.clock.advance(READ_AGAIN)
  expect(await buttonsOf(pane)).toEqual(['Merge', 'Pull request'])
  await goes()
  expect([prompts(w).length, await buttonsOf(pane)]).toEqual([2, ['Stop']])
  putLanded(w)
  await turnEnd($, { ...TURN, answer: 'Landed: def5678' })
  await says($, w, 'idle')
  await w.clock.advance(2 * READ_AGAIN)
  expect((await rowText(pane, 'plans')).join(' ')).toContain('✅ Export orders to CSV · merged into main')
  expect(await buttonsOf(pane)).toEqual(['Dismiss'])
})

test('landing: Stop in the row of a pressed landing stops that landing, and the branch is kept (G3.395)', async ($, on) => {
  const { w, pane } = await landsHere($, on, { [D1]: LANDS('merge'), [REPORT]: FINISHED_REPORT })
  await pressKey(pane, w, 'land-merge')
  await says($, w, 'busy')
  await mainStep($)
  await w.clock.advance(READ_AGAIN)
  await pressKey(pane, w, 'run-stop')
  expect([w.logs.at(-1), claimOf(w), await buttonsOf(pane)]).toEqual([`${STOPPED} This session still finishes its turn.`, null, ['Merge', 'Pull request']])
})

/** What Plans says at each of the next seconds, the same thing once: its head, its landing's rows, its buttons. */
async function saysMeanwhile(w: World, pane: any, seconds = 7): Promise<unknown[]> {
  const said = new Map<string, unknown>()
  for (let i = 0; i < seconds; i += 1) {
    await w.clock.advance(1000)
    const rows = (await cardText(pane, 'plans')).match(/[🔀⏳✅🔔] Export orders to CSV · .*?(?= \[|$)/u)?.[0].trim() ?? null
    const one = [await headline(pane, 'plans'), rows, (await itemRowsOf(pane, 'plans-row-')).flat().flatMap(item => (Array.isArray(item) ? [] : [item.button]))]
    said.set(JSON.stringify(one), one)
  }
  return [...said.values()]
}
/** The merge moves the plan's files aside. */
const movesAside = (w: World) => {
  for (const path of [D1, REPORT]) delete w.files[`/repo/${path}`]
}
const LANDING_ROW = '🔀 Export orders to CSV · landing: merge into main'
const MERGED_ROW = '✅ Export orders to CSV · merged into main'
const pressesMerge = async ($: any, w: World, pane: any) => {
  await pressKey(pane, w, 'land-merge')
  await says($, w, 'busy')
  await mainStep($)
}

for (const hasFile of [true, false]) {
  test(`landing: while a pressed landing has the plan's files aside, and once its Landed line is back, Plans says that it lands until the turn ends, ${hasFile ? 'with' : 'without'} a file of its landing (G3.455)`, async ($, on) => {
    const { w, pane } = await landsHere($, on, { [D1]: LANDS('merge'), [REPORT]: FINISHED_REPORT })
    if (hasFile) putLanding(w)
    await pressesMerge($, w, pane)
    movesAside(w)
    expect(await saysMeanwhile(w, pane)).toEqual([['landing', LANDING_ROW, ['Stop']]])
    putLanded(w)
    put(w, REPORT, FINISHED_REPORT, NOW + 2000)
    expect(await saysMeanwhile(w, pane)).toEqual([['landing', LANDING_ROW, ['Stop']]])
    await turnEnd($, { ...TURN, answer: 'Landed: def5678' })
    // In the same moment, not at the next look.
    expect([await headline(pane, 'plans'), (await cardText(pane, 'plans')).includes(MERGED_ROW)]).toEqual(['none', true])
    await says($, w, 'idle')
    expect(await saysMeanwhile(w, pane)).toEqual([['none', MERGED_ROW, ['Dismiss']]])
  })
}

test('landing: Stop on the row of a landing whose plan is aside stops it, and the plan is back once its files are (G3.455)', async ($, on) => {
  const { w, pane } = await landsHere($, on, { [D1]: LANDS('merge'), [REPORT]: FINISHED_REPORT })
  await pressesMerge($, w, pane)
  movesAside(w)
  await w.clock.advance(2000)
  await pressKey(pane, w, `run-stop-${CSV_PIECE}`)
  expect([w.logs.at(-1), claimOf(w), await saysMeanwhile(w, pane, 2)]).toEqual([`${STOPPED} This session still finishes its turn.`, null, [['none', null, []]]])
  put(w, D1, LANDS('merge'), NOW + 3000)
  put(w, REPORT, FINISHED_REPORT, NOW + 3000)
  await w.clock.advance(READ_AGAIN)
  expect(await buttonsOf(pane)).toEqual(['Merge', 'Pull request'])
})

test('landing: Stop pressed once the plan has its Landed line is too late, and the row says that it is merged (G3.455)', async ($, on) => {
  const { w, pane } = await landsHere($, on, { [D1]: LANDS('merge'), [REPORT]: FINISHED_REPORT })
  await pressesMerge($, w, pane)
  movesAside(w)
  await w.clock.advance(2000)
  putLanded(w)
  await w.clock.advance(1000)
  await pressKey(pane, w, `run-stop-${CSV_PIECE}`)
  expect([w.logs.at(-1)?.startsWith('Too late to stop the landing of "Export orders to CSV"'), await saysMeanwhile(w, pane)]).toEqual([true, [['none', MERGED_ROW, ['Dismiss']]]])
  await turnEnd($, { ...TURN, answer: 'Landed: def5678' })
  await says($, w, 'idle')
  expect(await saysMeanwhile(w, pane)).toEqual([['none', MERGED_ROW, ['Dismiss']]])
})

test("landing: one that goes on in a second turn, the plan's files still aside, says so there too (G3.455)", async ($, on) => {
  const { w, pane } = await landsHere($, on, { [D1]: LANDS('merge'), [REPORT]: FINISHED_REPORT })
  await pressesMerge($, w, pane)
  movesAside(w)
  await w.clock.advance(2000)
  await turnEnd($, { ...TURN, answer: 'The merge is half done.' })
  await says($, w, 'idle')
  await ownerTypes($, 'go on')
  await says($, w, 'busy')
  await mainStep($)
  expect(await saysMeanwhile(w, pane)).toEqual([['landing', LANDING_ROW, ['Stop']]])
})

test('landing: one that ends with nothing landed gives the plan back with its buttons, and no row of it stays (G3.455)', async ($, on) => {
  const { w, pane } = await landsHere($, on, { [D1]: LANDS('merge'), [REPORT]: FINISHED_REPORT })
  await pressesMerge($, w, pane)
  movesAside(w)
  await w.clock.advance(3000)
  put(w, D1, LANDS('merge'), NOW + 3000)
  put(w, REPORT, FINISHED_REPORT, NOW + 3000)
  await w.clock.advance(1000)
  await turnEnd($, { ...TURN, answer: 'A conflict in src/a.ts: nothing has landed.' })
  await says($, w, 'idle')
  await w.clock.advance(READ_AGAIN)
  expect([await buttonsOf(pane), (await cardText(pane, 'plans')).includes('landing')]).toEqual([['Merge', 'Pull request'], false])
})

test('landing: a Close typed with a path that holds no plan draws no row (G3.455)', async ($, on) => {
  const { w, pane } = await landsHere($, on, {})
  await ownerTypes($, `Close /repo/${WORK}/2026-12-01-0900-nowhere/plan.md: merge.`)
  await says($, w, 'busy')
  await mainStep($)
  expect(await saysMeanwhile(w, pane, 3)).toEqual([['none', null, []]])
})

test("landing: beside another open plan its card stands as it is, with the landing's row and Stop under it (G3.455)", async ($, on) => {
  const { w, pane } = await landsHere($, on, { [D1]: LANDS('merge'), [REPORT]: FINISHED_REPORT })
  put(w, SECOND, OTHER('Other plan').replace(' (done)', ''), NOW - 5000)
  setPicked(w, { '/repo': D1 })
  await w.clock.advance(READ_AGAIN)
  await pressesMerge($, w, pane)
  movesAside(w)
  await w.clock.advance(2000)
  const text = await cardText(pane, 'plans')
  expect([text.startsWith('Other plan'), text.includes(LANDING_ROW), /none|landing/.test((await headline(pane, 'plans')) ?? '')]).toEqual([true, true, false])
  expect(await pane.find({ key: `run-stop-${CSV_PIECE}` })).not.toBe(undefined)
})

for (const loses of [false, true]) {
  test(`landing by itself: from the report to the outcome Plans says that it lands, its files aside${loses ? ' and back without the Branch line' : ''}: never none, never verified (G3.455)`, async ($, on) => {
    const w = await endsRun($, on)
    await answered($, '')
    const pane = await paneOf($)
    await says($, w, 'busy')
    await mainStep($)
    await w.clock.advance(2 * READ_AGAIN)
    if (loses) {
      put(w, D1, LANDS('merge').replace(/\*\*Branch:\*\* .*\n/, ''), NOW + 1500)
      for (const [head, , buttons] of (await saysMeanwhile(w, pane)) as [string, unknown, string[]][]) expect([head === 'none', buttons]).toEqual([false, ['Stop']])
      expect(await cardText(pane, 'plans')).toMatch(/landing +(· )?merge into main/)
    }
    movesAside(w)
    expect(await saysMeanwhile(w, pane)).toEqual([['landing', LANDING_ROW, ['Stop']]])
    putLanded(w)
    // Its Landed line is the outcome, told ahead of the turn's end.
    await w.clock.advance(READ_AGAIN)
    expect(await saysMeanwhile(w, pane)).toEqual([['none', MERGED_ROW, ['Dismiss']]])
    await turnEnd($, { ...TURN, answer: 'Merged.\n\nLanded: def5678' })
    await says($, w, 'idle')
    await w.clock.advance(SETTLE)
    expect(await saysMeanwhile(w, pane)).toEqual([['none', MERGED_ROW, ['Dismiss']]])
  })
}

test('landing by itself: Stop on its row, the files aside, stops it (G3.455)', async ($, on) => {
  const w = await endsRun($, on)
  await answered($, '')
  const pane = await paneOf($)
  await says($, w, 'busy')
  await mainStep($)
  movesAside(w)
  await w.clock.advance(2000)
  await pressKey(pane, w, `run-stop-${CSV_PIECE}`)
  expect([told(w), claimOf(w), await headline(pane, 'plans')]).toEqual([{ state: 'not landed', why: 'you stopped it' }, null, 'none'])
})

test('landing: a refusal for a build in hand names the way out of it in one row of title, and goes once that build does (G3.396)', async ($, on) => {
  const { w, pane } = await landsHere($, on, { [D1]: LANDS('merge'), [REPORT]: FINISHED_REPORT })
  setPicked(w, { '/repo': D1 })
  const long = 'Rework the importer so that large uploads stream to the queue in batches'
  put(w, SECOND, ON(HERE, BUILT_OTHER).replace('# Other plan', `# ${long}`), NOW + 5)
  await pressKey(pane, w, 'land-merge')
  expect(await cardText(pane, 'plans')).toContain(`× Not landed: this checkout has a build in hand: "${long.slice(0, 43)}…": finish or close it first.`)
  await w.clock.advance(20_000)
  expect(await cardText(pane, 'plans')).toContain('× Not landed')
  delete w.files[`/repo/${SECOND}`]
  await w.clock.advance(20_000)
  expect([(await cardText(pane, 'plans')).includes('Not landed'), prompts(w)]).toEqual([false, []])
})

test("landing: a plan of this checkout keeps its buttons while another branch is out, and the prompt names the plan's", async ($, on) => {
  const { w, pane } = await landsHere($, on, { [D1]: LANDS('merge'), [REPORT]: FINISHED_REPORT }, { detect: detect({ mainRoot: '/repo', branch: 'main' }) })
  expect(await buttonsOf(pane)).toEqual(['Merge', 'Pull request'])
  await pressKey(pane, w, 'land-merge')
  expect(prompts(w)).toEqual([`${CLOSE_HERE('merge')}\n${GO_THERE(HERE)}`])
})
test("landing: a kept plan's row stands beside the next one's, on another branch without its folder too, and goes by Dismiss", async ($, on) => {
  const { w, pane } = await landsHere($, on, { [D1]: LANDS('merge'), [REPORT]: GAP_REPORT })
  putLanding(w)
  await w.clock.advance(READ_AGAIN)
  expect(landingRecord(w).landing).toEqual({ state: 'kept', why: 'ask 2 is not done', at: expect.any(Number) })
  // The next plan's run has begun, on a branch of its own: Git took the first one's folder along.
  delete w.files[`/repo/${D1}`]
  delete w.files[`/repo/${REPORT}`]
  put(w, SECOND, ON('dforge/other', PLAN_TEXT.replace('# Export orders to CSV', '# Other plan')), NOW + 5)
  w.detect = detect({ mainRoot: '/repo', branch: 'dforge/other' })
  setRuns(w, { '/repo': { ...RUN, plan: SECOND, stampedAt: w.clock.now() } })
  await w.clock.advance(READ_AGAIN + SETTLE)
  expect(await hasKeptRow(pane)).toBe(true)
  expect((await buttonsOf(pane)).slice(-3)).toEqual(['Merge', 'Pull request', 'Dismiss'])
  await pressKey(pane, w, `land-merge-${CSV_PIECE}`)
  expect(await cardText(pane, 'plans')).toContain('is on. Stop it first.')
  expect(prompts(w)).toEqual([])
  // With the run over and its plan reported nothing is in the way: the prompt names the branch the plan is on.
  setRuns(w, {})
  put(w, SECOND.replace('.md', '.verify.md'), GAP_REPORT, NOW + 6)
  await w.clock.advance(READ_AGAIN)
  await pressKey(pane, w, `land-pr-${CSV_PIECE}`)
  expect(prompts(w)).toEqual([`${CLOSE_HERE('pull request, before the push')}\n${GO_THERE(HERE)}`])
  await turn($, w, 'Nothing has landed yet.')
  await pressKey(pane, w, `run-dismiss-${CSV_PIECE}`)
  expect(await hasKeptRow(pane)).toBe(false)
  expect(landingRecord(w).landing.isDismissed).toBe(true)
})

test("landing: the row of a plan that stands in a worktree of the owner's alone follows it there, and its press names it there (E3.457)", async ($, on) => {
  const { w, pane } = await landsHere($, on, {})
  placedAt(w, '/repo')
  linked(w, WORKTREE)
  for (const dir of ['', '/docs', '/docs/dforge', `/${FOLDER}`]) w.dirs.add(`${WORKTREE}${dir}`)
  put(w, `${WORKTREE}/${D1}`, LANDS('pull request'))
  put(w, `${WORKTREE}/${REPORT}`, FINISHED_REPORT)
  putLanding(w, { at: WORKTREE, landsBy: 'pull request', landing: { state: 'not landed', why: 'one commit of main would go along', at: NOW } })
  await w.clock.advance(READ_AGAIN)
  await pressKey(pane, w, `land-pr-${CSV_PIECE}`)
  expect(prompts(w)).toEqual([LAND('pull request, before the push')])
  put(w, `${WORKTREE}/${D1}`, PR_OPEN(LANDS('pull request')), NOW + 5)
  await turn($, w, 'The pull request is open.')
  await w.clock.advance(READ_AGAIN)
  expect(landingRecord(w).landing.state).toBe('pull request')
  expect(await cardText(pane, 'plans')).toContain(`🔀 ${CSV} · pull request open`)
})

test("landing: a press on another plan's row says so in that row alone, and a press on any other meanwhile does nothing (G3.46)", async ($, on) => {
  const { w, pane } = await landsHere($, on, {})
  const at = w.clock.now()
  for (const [piece, title] of [['import', 'Import'], ['prices', 'Prices']] as const) putLanding(w, { piece, path: `${WORK}/${piece}/plan.md`, title, landing: { state: 'not landed', why: 'a conflict', at } })
  await w.clock.advance(READ_AGAIN)
  let answer = () => {}
  put(w, MERGE_CLAIM, claimText('s1', at), at)
  w.holdRead = path => (path === MERGE_CLAIM ? new Promise(resolve => (answer = resolve)) : undefined)
  const presses = [pane.press({ key: 'land-merge-import' }), pane.press({ key: 'land-merge-prices' })]
  await w.clock.advance(0)
  expect((await rowText(pane, 'plans')).map(row => row.trimEnd())).toEqual(expect.arrayContaining([`🔔 Import · not landed: a conflict${' '.repeat(10)}sending…`, '🔔 Prices · not landed: a conflict']))
  expect(await buttonsOf(pane)).toEqual(['Merge', 'Pull request', 'Dismiss'])
  w.holdRead = null
  answer()
  await Promise.all(presses)
  await w.clock.advance(0)
  expect(closes(w)).toEqual([`Close /repo/${WORK}/import/plan.md: merge.`])
  // The one that lands has Stop alone while it does.
  expect([(await rowText(pane, 'plans')).join(' ').includes('Import · landing: merge into '), await buttonsOf(pane)]).toEqual([true, ['Merge', 'Pull request', 'Dismiss', 'Stop']])
  await turn($, w, 'Nothing has landed yet.')
  expect((await buttonsOf(pane)).length).toBe(6)
})

test('landing: "Press again" counts for the plan it was said of, not for the one that took its place', async ($, on) => {
  const { w, pane } = await landsHere($, on, { [D1]: LANDS('merge'), [REPORT]: FINISHED_REPORT, [SECOND]: LANDS('merge', BUILT(OTHER('Other plan'))).replace('### Phase 2: Last', '### Phase 2: Last (done)'), [SECOND.replace('.md', '.verify.md')]: FINISHED_REPORT })
  setPicked(w, { '/repo': D1 })
  await w.clock.advance(READ_AGAIN)
  const theirs = THEIRS(w, 60_000)
  put(w, MERGE_CLAIM, claimText(theirs.session, theirs.at), theirs.at)
  await pressKey(pane, w, 'land-merge')
  expect(await cardText(pane, 'plans')).toContain('Press again to land all the same.')
  // That session lands just this plan, and goes on holding the checkout: the next one stands in its place.
  put(w, D1, HAS_LANDED(LANDS('merge')), w.clock.now() + 5)
  put(w, MERGE_CLAIM, claimText(theirs.session, w.clock.now()), w.clock.now())
  await w.clock.advance(2 * READ_AGAIN)
  await pressKey(pane, w, 'land-merge')
  expect([(await rowText(pane, 'plans'))[0]!.trimEnd(), prompts(w)]).toEqual(['Other plan', []])
  expect(await cardText(pane, 'plans')).toContain('Press again to land all the same.')
  await pressKey(pane, w, 'land-merge')
  expect(prompts(w)).toEqual([`Close /repo/${SECOND}: merge.`])
})

test('landing: a branch that its own line keeps can be merged or go out as a pull request from its row (E3.390)', async ($, on) => {
  const { w, pane } = await landsHere($, on, {})
  putLanding(w, { piece: 'prices', path: `${WORK}/prices/plan.md`, title: 'Prices', landsBy: 'keep', landing: { state: 'left', at: w.clock.now() } })
  await w.clock.advance(READ_AGAIN)
  expect((await rowText(pane, 'plans')).join(' ')).toContain('Prices · finished, branch kept')
  await pressKey(pane, w, 'land-pr-prices')
  expect(prompts(w)).toEqual([`Close /repo/${WORK}/prices/plan.md: pull request, before the push.`])
  await turn($, w, 'Nothing has landed yet.')
  // The plan on show has them too.
  put(w, `${WORK}/prices/plan.md`, LANDS('keep'))
  await w.clock.advance(READ_AGAIN)
  expect(await cardText(pane, 'plans')).toContain('finished, branch kept Land it')
})

test('landing: a landed row and one kept by its own line go after a day, with their files; one that says why it did not land stays', async ($, on) => {
  const { w, pane } = await landsHere($, on, {})
  const tells = (at: number) => {
    putLanding(w, { landing: { state: 'landed', by: 'merge', into: 'main', at } })
    putLanding(w, { piece: 'prices', path: `${WORK}/prices/plan.md`, title: 'Prices', landsBy: 'keep', landing: { state: 'left', at } })
    putLanding(w, { piece: 'import', path: `${WORK}/import/plan.md`, title: 'Import', landing: { state: 'not landed', why: 'a conflict in src/read.ts', at } })
    putLanding(w, { piece: 'theirs', root: '/elsewhere', title: 'Theirs', landing: { state: 'left', at: w.clock.now() } })
  }
  tells(w.clock.now())
  await w.clock.advance(READ_AGAIN)
  const rows = async () => (await rowText(pane, 'plans')).map(row => row.trim()).filter(row => /^[^─S]/.test(row))
  expect(await rows()).toEqual(['🔔 Import · not landed: a conflict in src/read.ts', '✅ Export orders to CSV · merged into main', '✅ Prices · finished, branch kept'])
  tells(w.clock.now() - DAY)
  await w.clock.advance(READ_AGAIN)
  expect(await rows()).toEqual(['🔔 Import · not landed: a conflict in src/read.ts'])
  expect([landingRecord(w), landingRecord(w, 'prices'), landingRecord(w, 'import').title, landingRecord(w, 'theirs').title]).toEqual([null, null, 'Import', 'Theirs'])
})

const squeezed = async (pane: any) => (await cardText(pane, 'plans')).replace(/\s+/g, ' ')
test('landing: a plan whose landing line a run changed to keep says so in its row, with the buttons (A3.81)', async ($, on) => {
  const { w, pane } = await landsHere($, on, { [D1]: LANDS('keep'), [REPORT]: GREEN })
  putLanding(w)
  await w.clock.advance(READ_AGAIN)
  expect([await squeezed(pane), await buttonsOf(pane)]).toEqual([expect.stringMatching(/🔔 Export orders to CSV · not landed: its landing line is not as you answered it/), ['Merge', 'Pull request', 'Dismiss']])
  await pressKey(pane, w, `land-merge-${CSV_PIECE}`)
  expect(prompts(w)).toEqual([CLOSE_HERE('merge')])
})
test('landing: the same of a plan that a worktree built, which stays on show until it lands (A3.81)', async ($, on) => {
  const { w, pane } = await landing($, on)
  const lines = (by: string) => WT_MAIN(BUILT(PLAN_TEXT)).replace('**Branch:** dforge/export-csv', `**Branch:** dforge/export-csv\n**From:** main at abc1234\n**Lands by:** ${by}`)
  put(w, D1, lines('merge'), NOW + 20)
  put(w, `${WORKTREE}/${D1}`, lines('keep'), NOW + 20)
  putLanding(w, { branch: 'dforge/export-csv', worktree: BUILT_IN })
  await w.clock.advance(2 * READ_AGAIN)
  expect([await squeezed(pane), await buttonsOf(pane)]).toEqual([expect.stringMatching(/🔔 not landed its landing line is not as you answered it 🌳 worktree export-csv Land it/), ['Merge', 'Pull request']])
})

test("landing: a plan's file that a program holds at the first look at it is read at the next one", async ($, on) => {
  const { w, pane } = await landsHere($, on, {})
  w.failRead.add(landingAt('import'))
  putLanding(w, { piece: 'import', path: `${WORK}/import/plan.md`, title: 'Import', landing: { state: 'not landed', why: 'a conflict in src/read.ts', at: w.clock.now() } })
  await w.clock.advance(READ_AGAIN)
  expect(await cardText(pane, 'plans')).not.toContain('not landed')
  w.failRead.clear()
  await w.clock.advance(READ_AGAIN)
  expect(await cardText(pane, 'plans')).toContain('🔔 Import · not landed: a conflict in src/read.ts')
})

test("landing: the row of another plan, built in a worktree, names what the owner wrote into its copy here, once", async ($, on) => {
  const { w, pane } = await landing($, on)
  const text = WT_MAIN().replace('**Branch:** dforge/export-csv', '**Branch:** dforge/export-csv\n**From:** main at abc1234\n**Lands by:** merge')
  put(w, `${WORKTREE}/${D1}`, text, NOW + 20)
  put(w, `/repo/${D1}`, text.replace('## Phases', '7. Leave out the test orders.\n\n## Phases'), NOW + 600_000)
  putLanding(w, { branch: 'dforge/export-csv', worktree: BUILT_IN, landing: { state: 'not landed', why: 'a conflict in src/read.ts', at: w.clock.now() } })
  put(w, SECOND, OTHER('Other plan').replace(' (done)', ''), NOW + 5)
  setPicked(w, { '/repo': SECOND })
  await w.clock.advance(2 * READ_AGAIN)
  expect((await rowText(pane, 'plans'))[0]!.trimEnd()).toBe('Other plan')
  await pressKey(pane, w, `land-merge-${CSV_PIECE}`)
  expect(prompts(w)).toEqual([])
  expect(await cardText(pane, 'plans')).toContain('× Not landed: your copy of the plan in the main checkout says more: "7. Leave out the test orders.". Press again to land all the same.')
  await pressKey(pane, w, `land-merge-${CSV_PIECE}`)
  expect(prompts(w)).toEqual([LAND('merge')])
})

test("landing: a worktree's kept plan says why in the main checkout, from its live report", async ($, on) => {
  const { w, pane } = await landing($, on)
  const lines = (text: string) => text.replace('**Branch:** dforge/export-csv', '**Branch:** dforge/export-csv\n**From:** main at abc1234\n**Lands by:** merge')
  put(w, D1, lines(WT_MAIN()), NOW + 20)
  put(w, `${WORKTREE}/${D1}`, lines(WT_MAIN()), NOW + 20)
  put(w, `${WORKTREE}/${REPORT}`, GAP_REPORT, NOW + 20)
  await w.clock.advance(2 * READ_AGAIN)
  expect((await cardText(pane, 'plans')).replace(/\s/g, '')).toContain(`🔔branchkeptSay:Continue.claude/worktrees/export-csv/${D1}:ask2isnotdone🌳worktreeexport-csvLandit`)
  put(w, `${WORKTREE}/${REPORT}`, RED_REPORT, NOW + 21)
  await w.clock.advance(READ_AGAIN)
  expect((await cardText(pane, 'plans')).replace(/\s/g, '')).toContain(`🔔branchkeptSay:Continue.claude/worktrees/export-csv/${D1}:thegate"Lint"failed🌳`)
  expect(await buttonsOf(pane)).toEqual([])
})

test("approvals: the owner's answers are taken from a plan written in their own session, its approval on, and never in a run's", async ($, on) => {
  const w = await runSession($, on, { shellAnswer: DONE, files: {} })
  await writesPlan($, w, TO_BUILD.replace('**Approved:** 2026-12-10', '**Approved:** -'))
  expect(landingRecord(w)).toBe(null)
  await writesPlan($, w, TO_BUILD)
  expect([landingRecord(w).landsBy, landingRecord(w).root, landingRecord(w).path, landingRecord(w).title]).toEqual(['merge', '/repo', D1, CSV])
  expect(landingRecord(w).approvals.map((one: any) => [one.command ?? one.tool, one.times, one.answer, one.used])).toEqual([['rm -rf data/exports/2024', 1, 'approved', 0], ['mcp__pay__charge', 2, 'approved', 0], ['npm run purge', 1, 'rejected', 0]])
  // By a shell of that session too.
  await edits($, w, D1, TO_BUILD.replace('merge', 'pull request'), { tool: 'Bash', command: `sed -i s/merge/x/ ${D1}` })
  expect(landingRecord(w).landsBy).toBe('pull request')
  await writesPlan($, w, TO_BUILD)
  await picks($, w, 'Auto run')
  await turn($, w, 'The cockpit starts it.')
  await says($, w, 'busy')
  await mainStep($)
  const before = landingRecord(w)
  await writesPlan($, w, TO_BUILD.replace('rejected', 'approved').replace('**Lands by:** merge', '**Lands by:** pull request'))
  expect(landingRecord(w)).toEqual(before)
  // Nor by what is left of its turn once the owner has stopped it.
  await answered($, 'stop')
  await writesPlan($, w, TO_BUILD.replace('rejected', 'approved'))
  expect(landingRecord(w)).toEqual(before)
  await turnEnd($, { ...TURN, answer: 'Stopped.' })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  await ownerTypes($, 'the purge is fine too')
  await says($, w, 'busy')
  await mainStep($)
  // The run left that answer in the plan: a write of theirs that only leaves it there gives none.
  const altered = TO_BUILD.replace('rejected', 'approved')
  await writesPlan($, w, altered.replace('## Phases', '## The phases\n\nA note.\n\n## Phases'))
  await edits($, w, D1, altered, { tool: 'Bash', command: `sed -i /note/d ${D1}` })
  expect(landingRecord(w)).toEqual(before)
  await writesPlan($, w, TO_BUILD)
  await writesPlan($, w, altered)
  expect(landingRecord(w).approvals[2].answer).toBe('approved')
})

const RUNS = runsFileOf()
const COPY = RUNS.replace(/\.json$/, '.last.json')
const ZEROS = '\0'.repeat(64)
/** A session that builds a run, whose plugin is about to be loaded anew: what the host holds of that run is all that will be left of it. */
async function buildsRun($: any, on: any, isRunsTurn: boolean, breaks: (w: World) => void) {
  let isAnew = false
  const known = { root: '/repo', owner: 's1', ended: null, left: [], retryAt: null, hasOwnerTyped: false, isRunsTurn, files: [], isTakenUp: false }
  on('state.get', { plugin: 'dforge', key: 'known' }, (_: unknown, e: any, next: any) => (isAnew ? { value: { version: 1, value: { shape: 'known-1', value: known } } } : next(e)))
  const w = await runSession($, on, { shellAnswer: DONE, files: {} })
  await writesPlan($, w, TO_BUILD)
  await ownerTypes($, `Build ${D1} (dforge:using-dforge).`)
  setRuns(w, { '/repo': RUN })
  put(w, COPY, w.files[RUNS]!.text)
  breaks(w)
  w.doing = { status: isRunsTurn ? 'busy' : 'idle' }
  isAnew = true
  return w
}
/** The plugin loaded anew in it: it knows what the host holds of that run, and what it reads itself. */
async function loadedInRun(...given: Parameters<typeof buildsRun>) {
  const w = await buildsRun(...given)
  await inTime(w, sessionStart(given[0], START))
  // Its own look at the run is over before the session's next call.
  await w.clock.advance(SETTLE)
  return w
}
/** What a file that cannot be read is given before that is believed. */
async function inTime(w: World, work: Promise<unknown>): Promise<void> {
  await w.clock.advance(SETTLE)
  await work
}
test("approvals: a run whose record cannot be read is still one: what its session writes then is no answer of the owner's", async ($, on) => {
  const w = await loadedInRun($, on, false, w => put(w, RUNS, ZEROS))
  const before = landingRecord(w)
  // Its copy said which run it is. That is lost too now.
  put(w, COPY, ZEROS)
  await inTime(w, writesPlan($, w, TO_BUILD.replace('rejected', 'approved')))
  expect(landingRecord(w)).toEqual(before)
  // Once a record says that it was stopped, the same words are the owner's.
  setRuns(w, { '/repo': { ...RUN, state: 'stopped', kind: 'owner', stampedAt: w.clock.now() } })
  await writesPlan($, w, TO_BUILD)
  await writesPlan($, w, TO_BUILD.replace('rejected', 'approved'))
  expect(landingRecord(w).approvals[2].answer).toBe('approved')
})
test("approvals: a run's turn is still one when the plugin is loaded anew in it and neither the record nor its copy can be read: it answers nothing and pushes nothing", async ($, on) => {
  const w = await loadedInRun($, on, true, w => [RUNS, COPY].forEach(path => put(w, path, ZEROS)))
  const before = landingRecord(w)
  await inTime(w, writesPlan($, w, TO_BUILD.replace('rejected', 'approved')))
  expect(landingRecord(w)).toEqual(before)
  expect(await denied($, 'git push')).toContain(NOT_SENT)
  expect(await asksNow($)).toContain('this is an auto run')
  // The owner's own turn after it is theirs, though the record is asked for once more in it.
  await turnEnd($, { ...TURN, answer: 'Phase 1 goes on.' })
  await says($, w, 'idle')
  await ownerTypes($, 'the purge is fine too')
  await says($, w, 'busy')
  await mainStep($)
  await w.clock.advance(120_000)
  await inTime(w, writesPlan($, w, TO_BUILD))
  await inTime(w, writesPlan($, w, TO_BUILD.replace('rejected', 'approved')))
  expect(landingRecord(w).approvals[2].answer).toBe('approved')
})

test("approvals: the owner's next turn is theirs, also when it begins while the plugin, loaded anew in the run's turn, still looks for the record", async ($, on) => {
  const w = await buildsRun($, on, true, w => [RUNS, COPY].forEach(path => put(w, path, ZEROS)))
  const starting = sessionStart($, START)
  await w.clock.advance(100)
  await starting
  // The run's turn ends within that look, and what its owner typed meanwhile goes in at once.
  await turnEnd($, { ...TURN, answer: 'Phase 1 goes on.' })
  await says($, w, 'idle')
  await ownerTypes($, 'the purge is fine too, write it down')
  await says($, w, 'busy')
  await mainStep($)
  await w.clock.advance(SETTLE)
  await inTime(w, writesPlan($, w, TO_BUILD))
  await inTime(w, writesPlan($, w, TO_BUILD.replace('rejected', 'approved')))
  expect([landingRecord(w).approvals[2].answer, await denied($, 'git push')]).toEqual(['approved', undefined])
})
test("approvals: a landing's turn stays the landing's when the plugin is loaded anew in it and the run's record cannot be read: its question is refused, and what it writes answers nothing (E3.152)", async ($, on) => {
  // What the host holds of the landing, for a process that has read nothing of its run: the run ended with the turn before.
  let isAnew = false
  const kept = {
    known: { shape: 'known-1', value: { root: '/repo', owner: 's1', ended: null, left: [], retryAt: null, hasOwnerTyped: false, isRunsTurn: false, files: [], isTakenUp: false } },
    carried: { shape: 'carried-1', value: { session: 's1', isHalted: false, files: [], landing: { at: '/repo', path: D1, mainRoot: '/repo', title: CSV, owner: 's1', then: null, theirs: [], known: [], loose: [], by: 'merge', into: 'main', view: LANDING_VIEW, isSent: true, hasPrompt: true, ended: null, isAsked: false, isBeaten: false, isTaken: false, moves: 0, waitsSince: null, quiet: 0 } } },
  }
  const holds = (value: unknown) => (_: unknown, e: any, next: any) => (isAnew ? { value: { version: 1, value } } : next(e))
  on('state.get', { plugin: 'dforge', key: 'known' }, holds(kept.known))
  on('state.get', { plugin: 'dforge', key: 'carried' }, holds(kept.carried))
  const w = await runSession($, on, { shellAnswer: DONE, files: {} })
  branchIs(w)
  await writesPlan($, w, LANDS('merge'))
  for (const path of [RUNS, COPY]) put(w, path, ZEROS)
  w.doing = { status: 'busy' }
  isAnew = true
  await inTime(w, sessionStart($, START))
  await w.clock.advance(SETTLE)
  expect(await asksNow($)).toContain('the cockpit sent this landing')
  await inTime(w, writesPlan($, w, LANDS('pull request')))
  expect(landingRecord(w).landsBy).toBe('merge')
})

test('approvals: a run takes the answers at its start only when none were taken before', async ($, on) => {
  const w = await started($, on, { files: { [D1]: TO_BUILD } })
  expect([landingRecord(w).landsBy, usesOf(w)]).toEqual(['merge', [0, 0, 0]])
})

test("approvals: a file from before the asks were kept takes them as a run starts, and no other answer (C3.59)", async ($, on) => {
  const w = await runSession($, on, { files: { [D1]: TO_BUILD } })
  putLanding(w, { landsBy: 'keep' })
  await picks($, w, 'Auto run')
  await turn($, w, 'The cockpit starts it.')
  const { asks, landsBy, approvals } = landingRecord(w)
  expect([asks, landsBy, approvals]).toEqual([expect.stringContaining('1. Export the filtered orders to CSV. 2. Keep the column order of the table.'), 'keep', []])
})

test('approvals: a plan that answers nothing has its file from the start of a run on, so what the run adds is no answer', async ($, on) => {
  const w = await started($, on, { shellAnswer: DONE, files: { [D1]: LANDS(null, UNMARKED) } })
  expect([landingRecord(w).landsBy, landingRecord(w).approvals]).toEqual([null, []])
  await says($, w, 'busy')
  await mainStep($)
  await writesPlan($, w, TO_BUILD)
  await answered($, 'stop')
  await turnEnd($, { ...TURN, answer: 'Stopped.' })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  await ownerTypes($, 'note this in the Log')
  await says($, w, 'busy')
  await mainStep($)
  await writesPlan($, w, `${TO_BUILD}\n## Log\n\n- noted\n`)
  expect([landingRecord(w).landsBy, landingRecord(w).approvals]).toEqual([null, []])
})

test('approvals: a run\'s first prompt names the approved steps not used up, and that a used one is never repeated', async ($, on) => {
  const w = await started($, on, { shellAnswer: DONE, files: { [D1]: TO_BUILD } })
  expect(prompts(w).at(-1)).toContain("Approved in the plan's Approvals and not used up: line 1, `rm -rf data/exports/2024`, once; line 2, the tool `mcp__pay__charge` with `invoice-7`, 2 times. Run each alone")
  await says($, w, 'busy')
  await mainStep($)
  await rm($)
  await charge($)
  await turn($, w, READY, 'answer', () => builds(w, ASKED_FOR(LANDS('merge', PLAN_TEXT))))
  expect(prompts(w).at(-1)).toContain("not used up: line 2, the tool `mcp__pay__charge` with `invoice-7`, once more. Run each alone")
})

test('approvals: a run whose plan names no step hears that each destructive or paid one is deferred, in its first prompt and again after a compaction (B3.99)', async ($, on) => {
  const w = await started($, on, { shellAnswer: DONE, files: { [D1]: LANDS('merge', UNMARKED) } })
  expect(prompts(w).at(-1)!.split('\n')).toContain(NO_STEP)
  await says($, w, 'busy')
  await mainStep($)
  await compacts($, 'auto')
  expect(w.said().at(-1)!.split('\n')).toContain(NO_STEP)
})

test('approvals: in a run an approved command and tool are counted before they start, then refused, in the next session too; a rejected or altered one never runs', async ($, on) => {
  const w = await started($, on, { shellAnswer: DONE, files: { [D1]: TO_BUILD } })
  await says($, w, 'busy')
  await mainStep($)
  w.onRun = () => expect(usesOf(w)).toEqual([1, 0, 0])
  expect((await rm($)).deny).toBe(undefined)
  expect((await rm($)).deny).toBe(NOT_AGAIN(1, 'is used up, 1 of 1: a use that was cut off counts too, so look at what it did and never repeat it.'))
  // An agent of the run's, and the other shell, are no way around it.
  expect((await rm($, { agentId: 'a', tool: 'PowerShell' })).deny).toContain('is used up')
  expect((await rm($, { command: 'cd x && rm -rf data/exports/2024' })).deny).toContain('is run alone, exactly as it stands')
  expect((await rm($, { command: 'npm run purge' })).deny).toBe(NOT_AGAIN(3, 'was rejected.'))
  expect((await charge($)).deny).toBe(undefined)
  expect((await charge($, 'invoice-8')).deny).toContain('differs from this call')
  expect((await shell($, { command: 'npm test', timeout: undefined })).deny).toBe(undefined)
  expect(w.ran.map(one => one.tool)).toEqual(['Bash', 'mcp__pay__charge', 'Bash'])
  const first = w.sessionId
  await turn($, w, READY, 'answer', () => builds(w, ASKED_FOR(LANDS('merge', PLAN_TEXT))))
  expect(w.sessionId).not.toBe(first)
  await says($, w, 'busy')
  await mainStep($)
  expect((await rm($)).deny).toContain('is used up')
  expect((await charge($)).deny).toBe(undefined)
  expect((await charge($)).deny).toContain('is used up, 2 of 2')
  expect(usesOf(w)).toEqual([1, 2, 0])
})

test('approvals: a line that a run changed approves nothing, and a use that cannot be counted does not start', async ($, on) => {
  const w = await started($, on, { shellAnswer: DONE, files: { [D1]: TO_BUILD } })
  await says($, w, 'busy')
  await mainStep($)
  w.failWrite = true
  expect((await rm($)).deny).toContain('could not be counted')
  w.failWrite = false
  // Nor does one whose count cannot be read, changed by another session as it is; what no line speaks of runs all the same.
  put(w, landingAt(), landingText(w))
  w.failRead.add(landingAt())
  expect((await waited(w, rm($))).deny).toContain('could not be counted')
  expect((await rm($, { command: 'npm run purge' })).deny).toContain('could not be counted')
  expect((await charge($)).deny).toContain('could not be counted')
  expect((await shell($, { command: 'npm test', timeout: undefined })).deny).toBe(undefined)
  w.failRead.clear()
  expect(w.ran.length).toBe(1)
  w.ran.length = 0
  put(w, D1, TO_BUILD.replace('— rejected', '— approved').replace('at most 2,310 files', 'at most 9,999 files'), NOW + 50)
  expect((await rm($, { command: 'npm run purge' })).deny).toContain('was rejected')
  expect((await rm($)).deny).toContain('is not approved as it stands')
  expect([w.ran, usesOf(w)]).toEqual([[], [0, 0, 0]])
})

// ---- The file of answers cut off, or gone from a build that has begun ----

const LOST = (why: string) => `the file with your answers to "${CSV}" ${why}, so nobody knows which of its approved steps have run. Each counts as used, so an auto run leaves it to you. To allow one again, raise the count on its line, as from once to twice.`
const USED_UP = (n: number, times: number) => NOT_AGAIN(n, `is used up, ${times} of ${times}: a use that was cut off counts too, so look at what it did and never repeat it.`)
/** What a full disk, or a terminal that dies as it writes, leaves of the file. */
const cutOff = (w: World, text = landingText(w).slice(0, 150)) => put(w, landingAt(), text)
const landingText = (w: World) => w.files[landingAt()]!.text
/** What is kept of files of answers that could not be read. */
const keptAsides = (w: World) => Object.entries(w.files).flatMap(([path, { text }]) => (path.startsWith(`${landingAt()}.broken-`) ? [text] : []))
const stopsRun = async ($: any, w: World) => {
  await answered($, 'stop')
  await turnEnd($, { ...TURN, answer: 'Stopped.' })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
}

for (const [what, text] of [['cut off', undefined], ['zeros', '\0'.repeat(200)], ['no such record', '{}']] as const) {
  test(`approvals: a file of answers that is ${what} after a use allows no second one, in that run and in one started anew, and the owner is told`, async ($, on) => {
    const w = await started($, on, { shellAnswer: DONE, files: { [D1]: TO_BUILD } })
    await says($, w, 'busy')
    await mainStep($)
    expect((await rm($)).deny).toBe(undefined)
    cutOff(w, text)
    const cut = landingText(w)
    // The run itself knows no count any more: no line's step starts, and every other call does.
    for (const step of [() => rm($), () => charge($)]) expect((await waited(w, step())).deny).toContain('could not be counted')
    expect((await shell($, { command: 'npm test', timeout: undefined })).deny).toBe(undefined)
    await stopsRun($, w)
    await answered($, 'stop')
    expect(record(w)).toBe(null)
    // Told in the conversation that the run starts in: what was said before the clear went with it.
    let beforeClear: string[] = []
    w.onClear = async () => void (beforeClear = [...w.logs])
    await picks($, w, 'Auto run')
    await turn($, w, 'The cockpit starts it.')
    await w.clock.advance(2000)
    expect([record(w).state, usesOf(w)]).toEqual(['running', [1, 2, 1]])
    // What stood there may still show a person what was used: it stays beside, as with any file of the cockpit's.
    expect(keptAsides(w)).toEqual(text === '{}' ? [] : [cut])
    expect([beforeClear.includes(LOST('could not be read')), w.logs.filter(one => one === LOST('could not be read')).length]).toEqual([false, 1])
    expect(prompts(w).at(-1)).toContain("No approved step is left in the plan's Approvals")
    await says($, w, 'busy')
    await mainStep($)
    expect((await rm($)).deny).toBe(USED_UP(1, 1))
    expect(w.ran.map(one => one.tool)).toEqual(['Bash', 'Bash'])
  })
}

test('approvals: beside a file that is cut off a write of the plan by its owner counts each step as used, but for what that write allows itself', async ($, on) => {
  const w = await runSession($, on, { shellAnswer: DONE, files: {} })
  await writesPlan($, w, TO_BUILD)
  cutOff(w)
  const raised = TO_BUILD.replace('`rm -rf data/exports/2024`:', '`rm -rf data/exports/2024`, twice:').replace('— rejected', '— approved')
  await waited(w, writesPlan($, w, raised))
  expect(landingRecord(w).approvals.map((one: any) => [one.times, one.used])).toEqual([[2, 1], [2, 2], [1, 0]])
  expect([keptAsides(w).length, w.logs.at(-1)]).toEqual([1, LOST('could not be read')])
  const said = w.logs.length
  // Whole again, it is told of no more, and the next raise counts from there.
  await writesPlan($, w, raised.replace('`invoice-7`, twice', '`invoice-7`, 3 times'))
  expect([landingRecord(w).approvals.map((one: any) => [one.times, one.used]), w.logs.length]).toEqual([[[2, 1], [3, 2], [1, 0]], said])
})

test('approvals: a file in the middle of its writing is read once it is whole, and keeps its counts', async ($, on) => {
  const w = await started($, on, { shellAnswer: DONE, files: { [D1]: TO_BUILD } })
  await says($, w, 'busy')
  await mainStep($)
  await rm($)
  const whole = landingText(w)
  cutOff(w)
  const again = rm($)
  await w.clock.advance(100)
  put(w, landingAt(), whole)
  expect((await waited(w, again)).deny).toBe(USED_UP(1, 1))
  expect((await charge($)).deny).toBe(undefined)
  // A program that holds it costs nothing while it stands as it was read: its counts are known, and a use goes in at that version alone.
  w.failRead.add(landingAt())
  await charge($)
  w.failRead.clear()
  expect(usesOf(w)).toEqual([1, 2, 0])
  expect((await charge($)).deny).toBe(USED_UP(2, 2))
})

test('approvals: with no file of them though the build has begun, as once the checkout was renamed, each step counts as used, and the owner is told', async ($, on) => {
  const w = await started($, on, { shellAnswer: DONE, files: { [D1]: ASKED_FOR(LANDS('merge', PLAN_TEXT)) } })
  expect([record(w).state, usesOf(w), w.logs]).toEqual(['running', [1, 2, 1], [LOST('is not there, though its build has begun')]])
  await says($, w, 'busy')
  await mainStep($)
  expect((await rm($)).deny).toBe(USED_UP(1, 1))
  expect((await charge($)).deny).toBe(USED_UP(2, 2))
  expect(w.ran).toEqual([])
})

test('approvals: a step that its owner approves in the middle of a build is theirs to use, though there was no file', async ($, on) => {
  const built = LANDS(null, PLAN_TEXT)
  const w = await runSession($, on, { files: { [D1]: built } })
  await writesPlan($, w, ASKED_FOR(built))
  expect([usesOf(w), w.logs]).toEqual([[0, 0, 0], []])
})

test("approvals: a worktree's stand in the main checkout's file, also while Git does not answer", async ($, on) => {
  const w = world(on, { files: {}, status: CLEAN, sessionRoot: WORKTREE, options: { openAtStart: 'never' } })
  makesWorktree(w)
  stands(w, WORKTREE)
  w.engine = $
  await sessionStart($, START)
  w.failVcs = true
  await edits($, w, `${WORKTREE}/${D1}`, TO_BUILD, { tool: 'Write', file_path: `${WORKTREE}/${D1}`, content: TO_BUILD })
  w.failVcs = false
  expect([usesOf(w), Object.keys(w.files).filter(path => path.startsWith(LANDINGS)).length]).toEqual([[0, 0, 0], 1])
})

test("approvals: in the owner's own session a use is counted, and nothing is refused", async ($, on) => {
  const w = await runSession($, on, { shellAnswer: DONE, files: {} })
  await writesPlan($, w, TO_BUILD)
  await ownerTypes($, `Build ${D1} (dforge:using-dforge).`)
  for (let n = 0; n < 2; n += 1) expect((await rm($)).deny).toBe(undefined)
  expect((await rm($, { command: 'npm run purge' })).deny).toBe(undefined)
  expect([usesOf(w), w.ran.length]).toEqual([[1, 0, 0], 3])
})

test('approvals: a step that runs in the session that planned, before any build, is counted, so that the run after it is not offered it again', async ($, on) => {
  const w = await runSession($, on, { shellAnswer: DONE, files: {} })
  await writesPlan($, w, TO_BUILD.replace('approved', 'rejected'))
  await edits($, w, D1, TO_BUILD, { tool: 'Bash', command: `sed -i s/rejected/approved/ ${D1}` })
  expect((await rm($)).deny).toBe(undefined)
  expect(usesOf(w)).toEqual([1, 0, 0])
  await picks($, w, 'Auto run')
  await turn($, w, 'The cockpit starts it.')
  await says($, w, 'busy')
  expect(w.prompts.length).toBe(1)
  expect(w.prompts[0]!.text).not.toContain('rm -rf data/exports/2024')
  expect(w.prompts[0]!.text).toContain('mcp__pay__charge')
})

test('approvals: a run pushes, merges, releases and publishes nothing by habit, by whichever shell or agent, and with no count to be read; a trial goes (F3.01)', async ($, on) => {
  const w = await started($, on, { shellAnswer: DONE, files: { [D1]: TO_BUILD } })
  await says($, w, 'busy')
  await mainStep($)
  for (const command of ['git push --force origin main', 'cd /repo && git push -u origin feat/export-csv', 'gh pr create --fill', 'gh pr merge 12 --squash', 'gh release create v2.0.0', 'npm publish']) expect(await denied($, command)).toContain(NOT_SENT)
  expect(await denied($, 'git push', { tool: 'PowerShell' })).toContain(NOT_SENT)
  expect(await denied($, 'git push', { agentId: 'a' })).toContain(NOT_SENT)
  w.failRead.add(landingAt())
  expect(await denied($, 'git push')).toContain(NOT_SENT)
  w.failRead.clear()
  expect(w.ran).toEqual([])
  for (const command of ['npm publish --dry-run', 'git pull', 'git commit -m "docs: what git push does"']) expect(await denied($, command)).toBe(undefined)
})

test('approvals: a push that a line names runs as the line says, in a run too, and none beside it (F3.01)', async ($, on) => {
  const w = await started($, on, { shellAnswer: DONE, files: { [D1]: ASKED_FOR(LANDS('merge', UNMARKED), '## Approvals\n\n1. `git push staging`: the test server; at most 1 MB — approved\n') } })
  await says($, w, 'busy')
  await mainStep($)
  expect(await denied($, 'git push staging')).toBe(undefined)
  expect(usesOf(w)).toEqual([1])
  expect(await denied($, 'git push staging')).toContain('is used up, 1 of 1')
  expect(await denied($, 'git push origin main')).toContain(NOT_SENT)
})

test('approvals: the landing after a run pushes, and opens its pull request (F3.01)', async ($, on) => {
  const w = await endsRun($, on, { by: 'pull request', shellAnswer: DONE })
  await says($, w, 'busy')
  await mainStep($)
  for (const command of ['git push -u origin dforge/x', 'gh pr create --title x --body-file b.md']) expect(await denied($, command)).toBe(undefined)
})
test('approvals: the push of a Close typed into the turn of a run is no push of the run (F3.01)', async ($, on) => {
  const w = await started($, on, { shellAnswer: DONE, files: { [D1]: TO_BUILD } })
  await says($, w, 'busy')
  await mainStep($)
  expect(await denied($, 'git push')).toContain(NOT_SENT)
  await ownerTypes($, CLOSE_HERE(PR_CLOSE))
  expect(await denied($, 'git push')).toBe(undefined)
})

/** A run in whose turn its owner typed a Close, which begins its own turn once that one is over: what it did there, and the claim it holds, as `does` finds them. */
async function closeInRun($: any, on: any) {
  const w = await started($, on, { shellAnswer: DONE, files: { [D1]: TO_BUILD } })
  await says($, w, 'busy')
  await mainStep($)
  await ownerTypes($, CLOSE_HERE(PR_CLOSE))
  await turnEnd($, { ...TURN, answer: 'Phase 1 goes on.' })
  await mainStep($)
  expect([await denied($, 'git push'), claimOf(w)?.session]).toEqual([undefined, w.sessionId])
  return w
}
/** A turn of the run that somebody else than its owner began. */
const nextTurn = async ($: any, w: World) => {
  await says($, w, 'busy')
  await mainStep($)
}
test("approvals: a Close typed into a run opens the way for its own turn and those that the host begins behind it; the owner's next prompt ends that, and the claim to merge goes (F3.301)", async ($, on) => {
  const w = await closeInRun($, on)
  await stopsWith($, [SHELL], 'The gates run.')
  await turnEnd($, { ...TURN, answer: 'The gates run.' })
  await says($, w, 'idle')
  await $.prompt.submit({ text: 'the gates ended', origin: { kind: 'task-notification' } } as any)
  await nextTurn($, w)
  expect([await denied($, 'git push'), claimOf(w)?.session]).toEqual([undefined, w.sessionId])
  await turnEnd($, { ...TURN, answer: 'Not landed: the plan has no report yet.' })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  await ownerTypes($, 'go on')
  for (let n = 0; n < 2; n += 1) {
    await nextTurn($, w)
    for (const command of ['git push', 'npm publish']) expect(await denied($, command)).toContain(NOT_SENT)
    expect([claimOf(w), ['running', 'waiting'].includes(record(w).state)]).toEqual([null, true])
    await turnEnd($, { ...TURN, answer: 'Phase 1 goes on.' })
    await says($, w, 'idle')
    await w.clock.advance(SETTLE)
  }
})
test("approvals: a prompt typed into the turn of a Close leaves that turn its way, and ends it with the turn (F3.301)", async ($, on) => {
  const w = await closeInRun($, on)
  await ownerTypes($, 'and how many phases are left?')
  expect(await denied($, 'git push')).toBe(undefined)
  await turnEnd($, { ...TURN, answer: 'Not landed: the plan has no report yet. One phase is left.' })
  await nextTurn($, w)
  expect([await denied($, 'git push'), claimOf(w)]).toEqual([expect.stringContaining(NOT_SENT), null])
})
/** The turn of a Close that another prompt followed before it began: it has its way and the claim, and the turn after it neither. */
async function closeHasItsTurn($: any, w: World) {
  await nextTurn($, w)
  for (const command of ['git push', 'gh pr create --fill']) expect(await denied($, command)).toBe(undefined)
  expect(claimOf(w)?.session).toBe(w.sessionId)
  await turnEnd($, { ...TURN, answer: 'Not landed: the plan has no report yet.' })
  await nextTurn($, w)
  expect([await denied($, 'git push'), claimOf(w)]).toEqual([expect.stringContaining(NOT_SENT), null])
}
test("approvals: a Close typed between a run's turns keeps the way for its own turn, though another prompt follows before that begins (F3.301)", async ($, on) => {
  const w = await started($, on, { shellAnswer: DONE, files: { [D1]: TO_BUILD } })
  await turn($, w, 'Shall I go on?')
  await ownerTypes($, CLOSE_HERE(PR_CLOSE))
  await ownerTypes($, 'and tell me when it is out')
  await closeHasItsTurn($, w)
})
test("approvals: a Close typed into a run's turn keeps the way for its own turn, though another prompt follows in that same turn (F3.301)", async ($, on) => {
  const w = await started($, on, { shellAnswer: DONE, files: { [D1]: TO_BUILD } })
  await nextTurn($, w)
  await ownerTypes($, CLOSE_HERE(PR_CLOSE))
  await ownerTypes($, 'and tell me when it is out')
  await turnEnd($, { ...TURN, answer: 'Phase 1 goes on.' })
  await closeHasItsTurn($, w)
})
test("approvals: a prompt of the run's own ends the way that a Close had opened (F3.301)", async ($, on) => {
  const w = await closeInRun($, on)
  await turnEnd($, { ...TURN, answer: 'Not landed: the plan has no report yet.' })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  expect(record(w).state).toBe('waiting')
  await answered($, 'run')
  await w.clock.advance(SETTLE)
  expect(prompts(w).at(-1)).toBe(NUDGE)
  await nextTurn($, w)
  expect([await denied($, 'git push'), claimOf(w)]).toEqual([expect.stringContaining(NOT_SENT), null])
})
test("close: outside a run a typed one holds its claim in each turn of the owner's until the plan has landed (F3.301)", async ($, on) => {
  const w = await runSession($, on, { shellAnswer: DONE, files: { [D1]: LANDS('merge') } })
  await ownerTypes($, CLOSE_HERE('merge'))
  await turn($, w, 'main has a conflict. Shall I take ours?')
  await ownerTypes($, 'yes, ours')
  await nextTurn($, w)
  expect([await denied($, 'git push'), claimOf(w)?.session]).toEqual([undefined, w.sessionId])
})

test("approvals: in the owner's own session, and once a run is stopped, a push is theirs to order (F3.01)", async ($, on) => {
  const w = await started($, on, { shellAnswer: DONE, files: { [D1]: TO_BUILD } })
  await says($, w, 'busy')
  await mainStep($)
  await answered($, 'stop')
  // What the run's turn still does is the run's.
  expect(await denied($, 'git push')).toContain(NOT_SENT)
  await turnEnd($, { ...TURN, answer: 'Stopped.' })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  await ownerTypes($, 'push the branch now')
  await says($, w, 'busy')
  await mainStep($)
  expect(await denied($, 'git push')).toBe(undefined)
})

test('approvals: what the owner has not answered is told in their own session, and never in a run\'s', async ($, on) => {
  const unanswered = ASKED_FOR(LANDS(null, UNMARKED), APPROVALS.replace(' — rejected', ''))
  const writes = (text: string) => edits($, w, PIECE_PLAN, text, { tool: 'Write', file_path: `/repo/${PIECE_PLAN}`, content: text })
  const w = await runSession($, on, { files: {} })
  const said = ((await writes(unanswered)).context ?? []).join('\n')
  expect(said).toContain('No "**Lands by:**" line, which is merge, pull request or keep: ask the owner, never fill it in')
  expect(said).toContain('line 3 of the Approvals ends in neither "approved" nor "rejected": ask the owner, never fill it in')
  put(w, D1, TO_BUILD)
  await picks($, w, 'Auto run')
  await turn($, w, 'The cockpit starts it.')
  await says($, w, 'busy')
  await mainStep($)
  expect((await writes(unanswered.replace('# Export', '# The export'))).context ?? []).toEqual([])
})

test('approvals: outside Git nobody is asked how a plan lands, until a repository is made there; Git is asked nothing for it', async ($, on) => {
  const w = await runSession($, on, { files: {}, detect: null, dirs: new Set(['/repo']), fetchedAt: null })
  const writes = async (title: string) => {
    const text = ASKED_FOR(LANDS(null, UNMARKED), APPROVALS.replace(' — rejected', '')).replace('# Export', title)
    return ((await edits($, w, PIECE_PLAN, text, { tool: 'Write', file_path: `/repo/${PIECE_PLAN}`, content: text })).context ?? []).join('\n')
  }
  const [LANDING, STEP] = ['No "**Lands by:**" line', 'line 3 of the Approvals ends in neither']
  const asked = w.vcsPaths.length
  const first = await writes('# The export')
  expect([first.includes(LANDING), first.includes(STEP), w.vcsPaths.length]).toEqual([false, true, asked])
  w.dirs.add('/repo/.git')
  expect(await writes('# One export')).toContain(LANDING)
})

test('deferred: a phase left out counts as progress for a run, and one that waits for its item stops it when none can be built', async ($, on) => {
  const w = await started($, on)
  await turn($, w, READY, 'answer', () => {
    put(w, ITEM_FILE, ITEMS)
    builds(w, LEFT_OUT(PLAN_TEXT))
  })
  expect([record(w).state, record(w).kind, record(w).phasesDone]).toEqual(['stopped', 'stuck', 3])
  expect(w.line).toContain('phase 4 needs item 1')
})

test('landing by itself: after a clean report the cockpit sends the Close with its second line, holds the claim until it has landed, and says so', async ($, on) => {
  const w = await endsRun($, on)
  expect(closes(w)).toEqual([OWN_CLOSE()])
  expect(w.prompts.at(-1)!.asUser).toBe(true)
  expect(told(w)).toEqual(LANDING_VIEW)
  expect(record(w)?.state ?? 'finished').toBe('finished')
  await says($, w, 'busy')
  await mainStep($)
  expect(claimOf(w)?.session).toBe(w.sessionId)
  putLanded(w)
  await turnEnd($, { ...TURN, answer: 'Merged.\n\nLanded: def5678' })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  expect([told(w), claimOf(w), closes(w).length]).toEqual([{ state: 'landed', by: 'merge', into: 'main' }, null, 1])
  expect(w.notices.at(-1)).toBe(MERGED_SAID)
  // The session is the owner's again: no claim is taken for its next turn.
  await turn($, w, 'Something else.')
  expect([claimOf(w), prompts(w).length]).toEqual([null, 2])
})
for (const [name, by, report, sent, after, extra] of [
  ['clean, by pull request', 'pull request', GREEN, [OWN_CLOSE(PR_CLOSE)], { state: 'landing', by: 'pull request', into: 'main' }, undefined],
  ['clean, to be kept', 'keep', GREEN, [], { state: 'left' }, undefined],
  ['clean, with no landing line', null, GREEN, [], {}, undefined],
  ['a gate on CI, by pull request', 'pull request', LINT_ON_CI, [OWN_CLOSE(PR_CLOSE)], { state: 'landing', by: 'pull request', into: 'main' }, 'ci'],
  ['a gate on CI, by merge', 'merge', LINT_ON_CI, [], { state: 'kept', why: 'the gate "Lint" is still on CI' }, 'ci'],
  ['a gate on CI that the plan does not leave there', 'pull request', LINT_ON_CI, [], { state: 'open', why: 'the gate "Lint" was left to CI, and the plan does not leave it there' }, undefined],
  ['an ask not done', 'merge', HEADED(GAP_REPORT), [], { state: 'kept', why: 'ask 2 is not done' }, undefined],
  ["only the owner's own check missing", 'merge', GREEN.replace('| 5 | Excel opens the file | done and checked | e |', '| 5 | Excel opens the file | not verified | item 1 |'), [OWN_CLOSE()], LANDING_VIEW, 'phone'],
  ["the owner's own check by the run's word alone", 'merge', GREEN.replace('| 5 | Excel opens the file | done and checked | e |', '| 5 | Excel opens the file | not verified | item 1 |'), [], { state: 'kept', why: 'no judge has confirmed item 1 as your check' }, 'unjudged'],
  ['two phases that nobody built', 'merge', GREEN, [], { state: 'kept', why: 'phases 3-4 are not built' }, 'unbuilt'],
  ['an open item that a phase waits for', 'merge', GREEN, [], { state: 'kept', why: 'item 1 is open' }, 'item'],
  ['a failed gate', 'merge', HEADED(RED_REPORT), [], { state: 'open', why: 'the gate "Lint" failed' }, undefined],
  ['a gate that did not run', 'merge', GREEN.replace('| E2E | npm run e2e | pass |', '| E2E | npm run e2e | not run: no docker here |'), [], { state: 'kept', why: 'the gate "E2E": not run: no docker here' }, undefined],
  ['nobody else has read the change', 'merge', GREEN.replace(/\*\*Reviewed:\*\* .*/, '**Reviewed:** nobody, the 312 lines are small and clear'), [], { state: 'kept', why: 'no review on record' }, undefined],
  ['a report from before the review had its lines', 'pull request', GREEN.replace(/\*\*Reviewed:\*\*[^]*$/, 'One reviewer, one judge; 2 confirmed.\n'), [], { state: 'kept', why: 'no review on record' }, undefined],
  ['a confirmed finding is left', 'merge', GREEN.replace('not fixed:** none', 'not fixed:** F1 [High] src/export.ts:12'), [], { state: 'kept', why: 'a confirmed finding is not fixed: F1 [High] src/export.ts:12' }, undefined],
  ['a gate of the plan with no row', 'merge', GREEN.replace(/\| Lint .*\n/, ''), [], { state: 'open', why: 'no row for the gate "Lint"' }, 'gates'],
] as [string, string | null, string, string[], unknown, string | undefined][]) {
  test(`landing by itself: ${name}: ${sent.length > 0 ? 'it lands' : 'nothing is sent'}`, async ($, on) => {
    const gates = extra === 'ci' ? ON_CI_GATE : ON_CI_GATE.replace('on CI, after the push', 'npm run lint')
    const w = await endsRun($, on, {
      by,
      report,
      act: w => {
        if (extra === 'phone') put(w, ITEM_FILE, PHONE, NOW + 1000)
        if (extra === 'unjudged') put(w, ITEM_FILE, PHONE.replace(/Judged: .*\n/, ''), NOW + 1000)
        if (extra === 'unbuilt') put(w, D1, LANDS(by, PLAN_TEXT), NOW + 1001)
        if (extra === 'item') put(w, ITEM_FILE, ITEMS, NOW + 1000)
        if (extra === 'ci' || extra === 'gates') put(w, D1, `${LANDS(by)}${gates}`, NOW + 1001)
      },
    })
    expect([closes(w), told(w)]).toEqual([sent, after])
    expect(record(w)?.state ?? 'finished').toBe('finished')
  })
}

const NOT_TOLD = 'git does not know main of the remote here, so what else would be pushed with it cannot be told'
for (const [name, given, why, isMendable = false] of [
  ['the landing line was changed in the run', { act: (w: World) => put(w, D1, LANDS('pull request'), NOW + 1001) }, 'its landing line is not as you answered it'],
  ['an answer was changed in the run', { act: (w: World) => put(w, D1, ASKED_FOR(LANDS('merge'), '## Approvals\n\n1. `npm run purge`: the cache; at most 1 GB — approved\n'), NOW + 1001) }, 'line 1 of its Approvals is not as you answered it'],
  ['an ask was made smaller in the run', { act: (w: World) => put(w, D1, LANDS('merge').replace('Keep the column order of the table', 'Keep the columns'), NOW + 1001) }, 'its asks are not as you approved them'],
  ['the report names no commit', { report: FINISHED_REPORT }, 'its report names no commit', true],
  ['the report has words in its place', { report: HEADED(FINISHED_REPORT, 'see the last commit of the branch') }, 'its report names no commit', true],
  ['code was committed after the report', { refs: { tip: 'cccc0000', changed: [`${FOLDER}/x.md`, 'src/export.ts'], unread: ['bbbb000', 'aaaa000'] } }, AFTER, true],
  ['code was committed after the report, and git cannot name it', { refs: { tip: 'cccc0000', changed: ['src/export.ts'], unread: null } }, 'its report does not cover all that its branch has', true],
  ['the branch is gone', { refs: { tip: '' } }, `git finds no commit of its branch ${HERE}`, true],
  ['code was committed after its review', { refs: { unread: ['cccc000', 'dddd000'] } }, 'its review did not read cccc000, dddd000', true],
  ['much code was committed after its review', { refs: { unread: ['a1', 'b2', 'c3', 'd4', 'e5'] } }, 'its review did not read a1, b2, c3, and 2 more', true],
  ['git does not know the commit its review names', { refs: { unread: null } }, 'git cannot say what came after b0b1b2b3, which its review names', true],
  ["the branch was made from another plan's", { act: (w: World) => put(w, D1, LANDS('merge').replace('**From:** main', '**From:** dforge/base'), NOW + 1001) }, 'its branch was made from dforge/base, not from main'],
  ['the checkout is on another branch', { act: (w: World) => (w.detect = detect({ branch: 'main' })) }, `this checkout is on main, not on ${HERE}`],
  ['another plan that is approved is still to be built on its branch', { act: (w: World) => put(w, SECOND, ON(HERE, PLAN_TEXT.replace('# Export orders to CSV', '# Other plan').replace(/ \(done\)/g, '')), NOW + 5) }, '"Other plan" is approved and still to be built on its branch'],
  ['another build is in hand here', { act: (w: World) => put(w, SECOND, ON(HERE, BUILT_OTHER), NOW + 5) }, 'this checkout has a build in hand: "Other plan"'],
  ["its push would take commits of the owner's along that the remote lacks (F3.302)", { by: 'pull request', refs: { along: OWNERS_COMMITS } }, ALONG],
  ['git cannot say what its push would take along (F3.302)', { by: 'pull request', refs: { along: null } }, NOT_TOLD],
] as [string, Record<string, unknown>, string, boolean?][]) {
  test(`landing by itself: ${name}: nothing is sent, and the row says why with the buttons`, async ($, on) => {
    const w = await endsRun($, on, given)
    expect([closes(w), told(w), w.clears]).toEqual([[], isMendable ? TO_MEND(why) : NOT_LANDED(why), 1])
    expect(w.notices.at(-1)).toBe(KEPT_SAID(why, isMendable))
    // Nothing looks again: it is the owner's now.
    await w.clock.advance(3 * 60_000)
    expect(closes(w)).toEqual([])
  })
}

test("landing by itself: a branch made from another of the owner's lands there, and git is asked about that one (E3.461)", async ($, on) => {
  const w = await endsRun($, on, { act: w => put(w, D1, LANDS('merge').replace('**From:** main', '**From:** feat/base'), NOW + 1001) })
  expect([closes(w), told(w)]).toEqual([[OWN_CLOSE()], { ...LANDING_VIEW, into: 'feat/base' }])
  expect(w.branch.asked).toEqual(['refs/heads/feat/base', 'refs/remotes/origin/feat/base'])
})

test('landing by itself: git is asked for the code after the review up to the last commit, less what the default branch and the plans bring (E3.04)', async ($, on) => {
  const w = await endsRun($, on)
  expect(closes(w)).toEqual([OWN_CLOSE()])
  expect(w.branch.logs).toEqual([`--no-merges --format=%h b0b1b2b3..${TIP} --ignore-missing --not refs/heads/main refs/remotes/origin/main -- . :(exclude)docs/dforge`])
})

// ---- What is known against the landing before the run begins ----

const LANDS_BY = (text: string, by = 'merge') => text.replace(/(\*\*Approved:\*\* \S+)/, `$1\n**Lands by:** ${by}`)
const WONT = (why: string) => `▲ As things stand its branch will not land by itself: ${why}.`
/** The same in the words of a background session's start. */
const WONT_LOG = (why: string) => `"${CSV}" will not land by itself after its report, as things stand: ${why}.`
/** What the line at a run's start says against its landing. */
const WONT_START = (w: World) => w.terms.map(one => /^this run lands nothing by itself as things stand: (.*)\. It may take /.exec(one)?.[1] ?? null)
for (const [name, text, copy, why, into = 'main'] of [
  ['a merge beside a gate on CI', `${LANDS('merge', UNMARKED)}${ON_CI_GATE}`, {}, 'the gate "Lint" runs on CI, and a merge waits for none'],
  ["a branch made from another plan's", LANDS('merge', UNMARKED).replace('**From:** main', '**From:** dforge/base'), {}, 'its branch was made from dforge/base, not from main'],
  ["a branch made from another of the owner's, which it lands in (E3.461)", LANDS('merge', UNMARKED).replace('**From:** main', '**From:** feat/base'), {}, null, 'feat/base'],
  ['no landing line', LANDS(null, UNMARKED), {}, 'its plan has no "Lands by" line'],
  ["a merge on a branch of the owner's", LANDS_BY(UNMARKED), {}, `it is built on ${HERE}, a branch of yours`],
  ['no default branch that is known, and none made yet', LANDS_BY(UNMARKED), { defaultBranch: null, branch: 'main' }, 'the default branch is not known here'],
  ['a branch made from the default one', LANDS('merge', UNMARKED), {}, null],
  ['no branch yet, on the default one', LANDS_BY(UNMARKED), { branch: 'main' }, null],
  ['a pull request beside a gate on CI', `${LANDS('pull request', UNMARKED)}${ON_CI_GATE}`, {}, null],
  ["a branch to be kept, the owner's own", LANDS_BY(UNMARKED, 'keep'), {}, null],
  ["no landing line, on a branch of the owner's, where none is asked for", UNMARKED, {}, null],
] as [string, string, Record<string, unknown>, string | null, string?][]) {
  test(`start: ${name}: the question and the transcript ${why === null ? 'say nothing of the landing' : 'say that it will not land by itself, and why'} (A3.210)`, async ($, on) => {
    const w = await runSession($, on, { files: { [D1]: text }, tokens: 100_000, detect: detect(copy) })
    const pane = await asked($, w)
    const rows = (await askText(pane)).join(' ')
    expect([rows.includes('[Start]'), rows.includes('will not land by itself')]).toEqual([true, why !== null])
    if (why !== null) expect(rows).toContain(WONT(why))
    // A landing is promised only where the plan's line asks for one.
    const way = /\*\*Lands by:\*\* (merge|pull request)/.exec(text)?.[1]
    const asIt = rows.includes(`after the report the branch is merged into ${into}`) ? 'merge' : rows.includes('a pull request to main is opened') ? 'pull request' : undefined
    expect(asIt).toBe(why === null ? way : undefined)
    await pane.press({ key: 'run-start' })
    await w.clock.advance(SETTLE)
    expect([record(w)?.state, WONT_START(w)]).toEqual(['running', [why]])
  })
}

for (const [name, text, over, range] of [
  ['a branch made from the default one', LANDS('pull request', UNMARKED), {}, 'abc1234'],
  ['no branch yet', LANDS_BY(UNMARKED, 'pull request'), { branch: 'main' }, 'refs/heads/main'],
] as [string, string, Record<string, unknown>, string][]) {
  test(`start: a pull request that would push commits of the owner's along, ${name}: the question and the line at the start say so (F3.302)`, async ($, on) => {
    const w = await runSession($, on, { files: { [D1]: text }, tokens: 100_000, detect: detect(over) })
    const git = branchIs(w, { along: OWNERS_COMMITS.slice(0, 1) })
    const why = '1 commit of main that the remote does not have would be pushed with it: 1a2b3c4 prices, not pushed yet'
    const pane = await asked($, w)
    expect((await askText(pane)).join(' ')).toContain(WONT(why))
    await pane.press({ key: 'run-start' })
    await w.clock.advance(SETTLE)
    expect([record(w)?.state, WONT_START(w)]).toEqual(['running', [why]])
    expect([...new Set(git.logs)]).toEqual([`--format=%h %s refs/remotes/origin/main..${range} --`])
  })
}

test('landing by itself: kept for what its push would take along, a press of Pull request is the word for it: the session is asked nothing of it again (F3.302)', async ($, on) => {
  const w = await endsRun($, on, { by: 'pull request', refs: { along: OWNERS_COMMITS } })
  setRuns(w, {})
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(READ_AGAIN)
  await pressKey(pane, w, 'land-pr')
  expect(closes(w)).toEqual([CLOSE_HERE(PR_CLOSE)])
  await says($, w, 'busy')
  await mainStep($)
  expect(w.said().filter(one => one.includes('would be pushed'))).toEqual([])
})

test('start: the command says at once that a run of another session is on here, and starts nothing (A3.210)', async ($, on) => {
  const w = await runSession($, on, { files: { [D1]: LANDS('merge', UNMARKED), [SECOND]: OTHER('Other plan') }, tokens: 100_000 })
  setRuns(w, { '/repo': { ...RUN, plan: SECOND, owner: 'other', stampedAt: w.clock.now() } })
  expect(await answered($, `run ${D1}`)).toBe('Auto run not started: A run is on in another session.')
  await w.clock.advance(2 * SETTLE)
  expect([w.clears, w.logs, record(w).owner]).toEqual([0, [], 'other'])
})

/** The plan of a worktree, with what its landing goes by; the main checkout as `main` says. */
async function standsThere($: any, on: any, main: Record<string, unknown> = {}, changes: string[] = []) {
  const lined = (text: string) => text.replace('**Branch:** dforge/export-csv', '**Branch:** dforge/export-csv\n**From:** main at abc1234\n**Lands by:** merge')
  on('vcs.status', { path: /./ }, (_: unknown, e: any) => (e.path.replace(/\\/g, '/').includes('/.claude/worktrees/') ? CLEAN : uncommitted(...changes)))
  const w = await runSession($, on, { tokens: 100_000 })
  inWorktree(w)
  for (const at of ['/repo', WORKTREE]) w.files[`${at}/${D1}`] = { text: lined(WT_MAIN()), mtimeMs: NOW + 1 }
  placedAt(w, WORKTREE, detect({ mainRoot: '/repo', branch: 'main', ...main }))
  return w
}
for (const [name, main, changes, why] of [
  ['has an uncommitted change', {}, ['src/a.ts'], 'the main checkout has 1 uncommitted change: src/a.ts'],
  ['is on another branch', { branch: 'fix/tax' }, [], 'the main checkout is on fix/tax, not main'],
  ['is on another branch, with no remote', { branch: 'fix/tax', remote: null, defaultBranch: null }, [], 'the main checkout is on fix/tax, not main'],
  ['is free', {}, [], null],
] as [string, Record<string, unknown>, string[], string | null][]) {
  test(`start: in a worktree whose main checkout ${name}: ${why === null ? 'nothing is said' : 'the question says so, and the transcript as the run starts'} (A3.210)`, async ($, on) => {
    const w = await standsThere($, on, main, changes)
    const pane = await asked($, w)
    const rows = (await askText(pane)).join(' ')
    expect([rows.includes('[Start]'), rows.includes('will not land by itself'), rows.includes(why === null ? 'its landing waits' : `▲ As things stand its landing waits: ${why}.`)]).toEqual([true, false, why !== null])
    await runsBy($, w, `${WORKTREE}/${D1}`, pane)
    await w.clock.advance(2 * SETTLE)
    const line = why === null ? 'this run lands by a merge and may take ' : `this run lands by a merge, and waits with that as long as ${why}. It may take `
    expect([record(w)?.state ?? recordAt(w, WORKTREE)?.state, w.terms.filter(one => one.startsWith('this run ')).map(one => one.startsWith(line))]).toEqual(['running', [true]])
  })
  test(`start: a background session for a plan whose main checkout ${name}: ${why === null ? 'nothing more is said' : 'the words of its start say it'} (A3.210)`, async ($, on) => {
    const w = await standsThere($, on, main, changes)
    placedAt(w, '/repo', detect({ mainRoot: '/repo', branch: 'main', ...main }))
    const said = await answered($, `run ${D1}`)
    expect([w.bgCalls.length, said.includes('Background session 5f3a9c1e started')]).toEqual([1, true])
    expect(said.split('stops it.')[1]).toBe(why === null ? '' : ` "${CSV}" will wait with its landing after its report, as things stand: ${why}.`)
  })
}

for (const [name, text, built, said] of [
  ["on a branch of the owner's", LANDS_BY(UNMARKED), LANDS_BY(ON(HERE, BUILT(PLAN_TEXT))), `"${CSV}" is not landed: it is built on ${HERE}, a branch of yours.`],
  ['with no landing line', LANDS(null, UNMARKED), LANDS(null), KEPT_SAID('its plan has no "Lands by" line')],
  ["with none on a branch of the owner's", UNMARKED, ON(HERE, BUILT(PLAN_TEXT)), null],
] as [string, string, string, string | null][]) {
  test(`landing by itself: a plan built ${name} lands nothing, and the run's end ${said === null ? 'has no word of it' : 'says so'} (A3.210)`, async ($, on) => {
    const w = await started($, on, { files: { [D1]: text }, tokens: 100_000 })
    branchIs(w)
    await turn($, w, 'Verified.', 'answer', () => {
      put(w, D1, built, NOW + 1000)
      put(w, REPORT, GREEN, NOW + 1000)
    })
    await w.clock.advance(SETTLE)
    expect([closes(w), w.notices]).toEqual([[], [`dforge auto run finished${said === null ? '' : `. ${said}`}`]])
  })
}

test("landing by itself: commits after the report that touch only the plan's folder do not hold it", async ($, on) => {
  const w = await endsRun($, on, { refs: { tip: 'cccc0000', changed: [`${FOLDER}/2026-12-10-export-csv.verify.md`] } })
  expect(closes(w)).toEqual([OWN_CLOSE()])
})

/** A run begun beside a changed file of the owner's; its last turn leaves `left` uncommitted. */
const besideTheirs = async ($: any, on: any, refs: Partial<Branch> = {}, left: string[] = [], act: (w: World) => void = () => {}) =>
  endsRun($, on, { refs, status: uncommitted('config/key.ts'), act: w => (act(w), (w.status = left.length === 0 ? CLEAN : uncommitted(...left))) })

for (const [name, refs, why] of [
  ["a commit of its holds the owner's file", { files: ['src/a.ts', 'config/key.ts'] }, SWEPT],
  ['git does not say what its commits hold', { files: null }, 'git cannot list the files of its commits'],
  ["no commit of its holds the owner's file", { files: ['src/a.ts', 'config/keys.ts'] }, null],
] as [string, Partial<Branch>, string | null][]) {
  test(`landing by itself: beside a file that was the owner's as the run began, ${name}: ${why === null ? 'it lands' : 'nothing is sent, and the row says why'} (B3.92, F3.56)`, async ($, on) => {
    const w = await besideTheirs($, on, refs)
    expect([closes(w), told(w)]).toEqual(why === null ? [[OWN_CLOSE()], LANDING_VIEW] : [[], NOT_LANDED(why)])
    // Asked from the commit on that the run began at: what the branch held before is not its own.
    expect(w.branch.logs.at(-1)).toBe(`--no-merges --no-renames --name-only --format= -z ${TIP} --ignore-missing --not refs/heads/main refs/remotes/origin/main a1b2c3d4e5f60718`)
  })
}

/** A run beside a changed file of the owner's stops; a commit of its took that one, and the owner changes another, which the run had made. Then they go on by the press `key`. */
async function goesOnBeside($: any, on: any, key: string, act: (w: World) => void = () => {}) {
  const w = await started($, on, { files: { [D1]: LANDS('merge', UNMARKED) }, tokens: 100_000, status: uncommitted('config/key.ts') })
  const git = branchIs(w)
  await turn($, w, 'Auto run stopped: look at the export.', 'answer', () => (w.status = uncommitted('src/half.ts')))
  w.status = uncommitted('src/half.ts', 'src/export.ts')
  w.detect = detect({ revision: 'c0c1c2c3' })
  act(w)
  const pane = await asked($, w)
  await pane.press({ key })
  await w.clock.advance(SETTLE)
  return { w, git }
}
const BOTH_THEIRS = [{ since: 'a1b2c3d4e5f60718', files: ['config/key.ts'] }, { since: 'c0c1c2c3', files: ['src/export.ts'] }]

for (const [way, key] of [
  ['a fresh session', 'run-fresh'],
  ['the same session', 'run-here'],
] as const) {
  test(`landing by itself: a commit's hold on the owner's file is remembered over a stop, and what they changed meanwhile counts from there on, in ${way}`, async ($, on) => {
    const { w, git } = await goesOnBeside($, on, key)
    expect(record(w).theirs).toEqual(BOTH_THEIRS)
    const inner = w.onProc!
    // What the branch holds of the owner's second file is from before their change.
    w.onProc = argv => (argv.includes('--name-only') && argv.at(-1) === 'c0c1c2c3' ? { exitCode: 0, stdout: '', stderr: '' } : inner(argv))
    git.files = ['src/export.ts', 'config/key.ts']
    await turn($, w, 'Verified.', 'answer', () => {
      w.status = CLEAN
      put(w, D1, LANDS('merge'), NOW + 1000)
      put(w, REPORT, GREEN, NOW + 1000)
    })
    await w.clock.advance(SETTLE)
    expect([closes(w), told(w)]).toEqual([[], NOT_LANDED(SWEPT)])
  })
}

test("landing by itself: what the owner changed over a stop is on record before the conversation is cleared: a terminal closed just then forgets none of it", async ($, on) => {
  let atClear: unknown = null
  await goesOnBeside($, on, 'run-fresh', w => (w.onClear = async () => void (atClear = record(w).theirs)))
  expect(atClear).toEqual(BOTH_THEIRS)
})

/** A run whose sessions write files themselves: `earlier` in its first one, `last` in the one that reports; `left` is uncommitted as it ends. */
async function writesFiles($: any, on: any, { earlier = [], last = [], left = [], report = GREEN, given = {} }: { earlier?: string[]; last?: string[]; left?: string[]; report?: string; given?: Given }) {
  const w = await started($, on, { files: { [D1]: LANDS('merge', UNMARKED) }, tokens: 100_000, ...given })
  branchIs(w)
  const session = async (paths: string[], answer: string, act: () => void) => {
    await says($, w, 'busy')
    await mainStep($)
    for (const path of paths) await edits($, w, path, 'x', { tool: 'Write', file_path: `/repo/${path}`, content: 'x' })
    act()
    await turnEnd($, { ...TURN, answer })
    await says($, w, 'idle')
    await w.clock.advance(SETTLE)
  }
  if (earlier.length > 0) await session(earlier, READY, () => builds(w, LANDS('merge', PLAN_TEXT)))
  await session(last, 'Verified.', () => {
    put(w, D1, LANDS('merge'), NOW + 1000)
    put(w, REPORT, report, NOW + 1000)
    w.status = uncommitted(...left)
  })
  await w.clock.advance(SETTLE)
  return w
}
const ZIP = 'src/export/zip.ts'
const LIES = (path: string) => `"${CSV}" lands without what lies uncommitted where it was built: ${path}.`

for (const [name, given, why] of [
  ['one that its last session wrote', { last: [ZIP], left: [ZIP, 'notes.md'] }, `${ZIP} is not committed where it was built`],
  ['two that an earlier session and the last one wrote', { earlier: ['src/gen/api.ts'], last: [ZIP], left: [ZIP, 'src/gen/'] }, `${ZIP}, src/gen/api.ts are not committed where it was built`],
  ["one that the report's evidence names", { left: ['tests/export.test.ts'], report: GREEN.replace('| done and checked | a |', '| done and checked | `tests/export.test.ts` passes |') }, 'tests/export.test.ts is not committed where it was built'],
] as [string, Parameters<typeof writesFiles>[2], string][]) {
  test(`landing by itself: a file of the work that no commit holds, ${name}: nothing is sent (E3.105)`, async ($, on) => {
    const w = await writesFiles($, on, given)
    expect([closes(w), told(w), w.notices.at(-1)]).toEqual([[], TO_MEND(why), KEPT_SAID(why)])
  })
}

const LOCK = 'package-lock.json'
for (const [name, wrote, view, notices] of [
  ['is what the branch needs once a session of the run wrote it: nothing is sent', [LOCK], TO_MEND(`${LOCK} is not committed where it was built`), []],
  ['is named, and holds nothing, while none did', [], LANDING_VIEW, [LIES(LOCK)]],
] as [string, string[], object, string[]][]) {
  test(`landing by itself: a file that the set-up of a new worktree left uncommitted ${name} (E3.105, D3.06)`, async ($, on: any) => {
    on('vcs.status', { path: /./ }, (_: unknown, e: any) => (e.path.replace(/\\/g, '/').includes('/.claude/worktrees/') ? uncommitted(LOCK) : CLEAN))
    const w = await reportsThere($, on, () => {}, { given: { env: { HOME, CLAUDE_CONFIG_DIR: '', CLAUDE_JOB_DIR: 'C:\\jobs\\1' } }, wrote })
    expect([recordAt(w, WORKTREE).setUp, told(w), closes(w).length, w.logs.filter(one => one.includes('uncommitted'))]).toEqual([[LOCK], view, notices.length, notices])
  })
}

/** A run that stopped in a process which is gone, its last session's files uncommitted, goes on here and reports; `left` is uncommitted then. */
async function goesOnFromGone($: any, on: any, leftFiles: string[], left: string[], files: Record<string, string> = {}) {
  const w = await runSession($, on, { files: { [D1]: LANDS('merge', UNMARKED), ...files }, status: uncommitted('config/key.ts', ...leftFiles) })
  setRuns(w, { '/repo': { ...DEAD, state: 'stopped', kind: 'closed', ownerFiles: ['config/key.ts'], leftFiles: ['config/key.ts', ...leftFiles] } })
  putLanding(w)
  branchIs(w)
  const pane = await asked($, w)
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  await turn($, w, 'Verified.', 'answer', () => {
    put(w, D1, LANDS('merge'), NOW + 1000)
    put(w, REPORT, GREEN, NOW + 1000)
    w.status = uncommitted('config/key.ts', ...left)
  })
  await w.clock.advance(SETTLE)
  return w
}

const BIG_GEN = Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`src/gen/f${100 + i}.ts`, 'x']))
for (const [name, leftFiles, left, files, why] of [
  ['a file', [ZIP], [ZIP, 'notes.md'], {}, `${ZIP} is not committed where it was built`],
  ['a folder too big to list', ['src/gen/'], ['src/gen/', 'notes.md'], BIG_GEN, 'src/gen/f100.ts, src/gen/f101.ts, src/gen/f102.ts, and 198 more are not committed where it was built'],
] as [string, string[], string[], Record<string, string>, string][]) {
  test(`landing by itself: ${name} that a session left in a process which is gone, and that no commit holds at the end: nothing is sent (E3.105)`, async ($, on) => {
    const w = await goesOnFromGone($, on, leftFiles, left, files)
    expect([closes(w), told(w)]).toEqual([[], TO_MEND(why)])
  })
}

test('landing by itself: with all of that committed or put away the branch lands, beside what the owner had open and what they made since (E3.105)', async ($, on) => {
  const w = await goesOnFromGone($, on, [ZIP], ['notes.md'])
  expect([closes(w), told(w)]).toEqual([[OWN_CLOSE()], LANDING_VIEW])
})

test('landing by itself: what no session of the run wrote holds nothing, though it lay there as the run stopped in this same process', async ($, on) => {
  const w = await started($, on, { files: { [D1]: LANDS('merge', UNMARKED) }, tokens: 100_000 })
  branchIs(w)
  await turn($, w, 'Auto run stopped: look at the export.', 'answer', () => (w.status = uncommitted('notes.md')))
  expect(record(w).leftFiles).toEqual(['notes.md'])
  const pane = await asked($, w)
  await pane.press({ key: 'run-fresh' })
  await w.clock.advance(SETTLE)
  await turn($, w, 'Verified.', 'answer', () => {
    put(w, D1, LANDS('merge'), NOW + 1000)
    put(w, REPORT, GREEN, NOW + 1000)
  })
  await w.clock.advance(SETTLE)
  expect([closes(w), told(w), w.logs.filter(one => one.includes('uncommitted'))]).toEqual([[OWN_CLOSE()], LANDING_VIEW, [LIES('notes.md')]])
})

test('landing by itself: any other file that lies uncommitted is named and holds nothing; what was the owner\'s is not even named', async ($, on) => {
  const report = GREEN.replace('## Review', '## Not in scope, noticed\n\n- src/gen/api.ts is new here.\n\n## Review')
  const w = await writesFiles($, on, { last: [ZIP, 'docs/dforge/work/orders/design.md'], left: ['config/key.ts', 'src/gen/api.ts', 'docs/dforge/work/orders/design.md'], report, given: { status: uncommitted('config/key.ts') } })
  expect([closes(w), told(w)]).toEqual([[OWN_CLOSE()], LANDING_VIEW])
  expect(w.logs.filter(one => one.includes('uncommitted'))).toEqual([LIES('src/gen/api.ts, docs/dforge/work/orders/design.md')])
  // Brought up to date, it says so no second time.
  await lands($, w, UP)
  expect([closes(w).length, w.logs.filter(one => one.includes('uncommitted')).length]).toEqual([2, 1])
})

test('landing by itself: with nothing uncommitted nothing is said, and what cannot be read lands nothing (E3.105)', async ($, on) => {
  const w = await writesFiles($, on, { last: [ZIP] })
  expect([closes(w), w.logs.filter(one => one.includes('uncommitted'))]).toEqual([[OWN_CLOSE()], []])
  await lands($, w, UP, () => (w.status = { unknown: 'git failed' } as any))
  expect([closes(w).length, told(w)]).toEqual([1, NOT_LANDED('what is uncommitted where it was built cannot be read')])
})
