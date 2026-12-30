import { expect, test } from 'claude-code/testing'
import { claimText, mergeClaimName, mergeTurnWords, closeWhereWords } from './claims.mjs'
import { mockOf } from './mockups.fixture.mjs'
import type { World, Given, Branch } from './register.fixture'
import {
  HOME, CLEAN, WHERE, BG_PLACES, makesWorktree, askText, inWorktree, recordAt, NOW, FOLDER, PLAN_TEXT, NOTE_TEXT, FINISHED_REPORT, BUILT, UNMARKED, OTHER, D1,
  REPORT, SECOND, detect, status, START, TURN, sessionStart, turnEnd, run, PANE, WIDTHS, merged, words, rowText, headline, label, place, expectCard, opened,
  start, DAY, passes, spawns, ends, background, leaves, moved, past, CSV, mainStep, working, opens, DONE, shell, ownerTypes, record, prompts, SETTLE,
  runSession, says, turn, picks, started, answered, asked, changed, named, RUN, paneOf, WORKTREE, stands, WORK, PIECE, PIECE_PLAN, PIECE_NOTE, STUDIO, ON,
  HERE, put, buttonsOf, sends, next, changes, DEV, starts, stopsWith, heldTurn, reports, edits, uncommitted, commits, without, WT_MAIN, MAIN_COPY, placedAt,
  MERGE_CLAIM, THEIRS, cardText, claimOf, landing, pressKey, BUILT_OTHER, LANDS, HAS_LANDED, PR_OPEN, GAP_REPORT, RED_REPORT, CSV_PIECE, landingAt,
  landingRecord, putLanding, CLOSE_HERE, GO_THERE, READ_AGAIN, landsHere, ASKED_FOR, writesPlan, rm, ITEMS, ITEM_FILE, LEFT_OUT, HEADED, GREEN, BRING_UP,
  OWN_CLOSE, closes, told, NOT_LANDED, OLD_RUN, LANDING_VIEW, branchIs, clock, endsRun, lands, putLanded, TO_MEND, KEPT_SAID, MERGED_SAID, PHONE,
  reportsThere, reportsFeat, inFeat, placedFeat, FEAT, FROM_FEAT, claimsIt, UP, ASKS, THERE, DEFERRED, DONE_PLAN, IN_PIECE, IMPORT, SMALL, ROADMAP, IMPORTS,
  IN_TREE, gitKeeps, KEPT_IMPORT, listRows, defers, pickItem, PLAN_THEM, STAND_IN, NOT_ALONE, IN_TREE_PROMPT, setOptions, setRuns, setPicked, LAND, BUILT_IN,
  compacts, SHELL, GATE, taskEnds, wokenTurn, runsBy, linked, CLOSED_FIRST, waited, NOT_SENT, denied, OWNERS_COMMITS, ALONG, LATER, AFTER, SWEPT, TWO_PLANS, followed,
  STOPPED, asksNow, STATE, startsWriting, writes, STEP_OF, PR_CLOSE, UPDATED,
} from './register.fixture'
import { keptText } from './kept.mjs'

// ---- What every Close is told of its branch ----

/** What a session is told at the first step of its Close: pressed in the pane by `key`, or typed. */
async function closesHere($: any, on: any, { by = 'merge', key = 'land-merge', typed = null, files = {}, refs = {}, act = () => {} }: { by?: string; key?: string; typed?: string | null; files?: Record<string, string>; refs?: Partial<Branch>; act?: (w: World) => void } = {}) {
  const { w, pane } = await landsHere($, on, { [D1]: LANDS(by), [REPORT]: GREEN, ...files }, { status: CLEAN, shellAnswer: DONE })
  putLanding(w)
  const git = branchIs(w, refs)
  act(w)
  await w.clock.advance(READ_AGAIN)
  if (typed === null) await pressKey(pane, w, key)
  else await ownerTypes($, typed)
  await says($, w, 'busy')
  await mainStep($)
  const said = w.said().filter(one => one.startsWith(closeWhereWords('/repo')))
  expect(said.length).toBe(1)
  return { w, git, said: said[0]!.slice(closeWhereWords('/repo').length + 1).replace(/`[^`]*\/skills\//g, '`…/') }
}
const RULES = 'Read `…/planning/worktree.md`, "Close it", first, and look before each step: a Close that broke off may have done a part.'
const PR_STEP = 'Its pull request is the step of that name in §3 of `…/verifying/landing.md`: push, open it, write its line into the plan.'
const ASK_FIRST = (...doubts: string[]) => `${RULES} The cockpit sees what the owner may not know: ${doubts.join('; ')}. Say so and ask them before you land anything.`
const UP_FIRST = 'main has commits that the branch lacks: first bring the branch up to date as §2 of `…/verifying/landing.md` says, its gates too; once they pass land it in this same turn, else land nothing and say why.'

/** What the plan's file keeps of a run that was begun beside a changed file of the owner's. */
const BESIDE_THEIRS = { theirs: [{ since: 'aaa', files: ['config/key.ts'] }] }
const SWEPT_NOTE = 'its commits hold config/key.ts, which the owner had changed and not committed'

for (const [name, given, want] of [
  ['nothing is seen against it: the rules alone, by their whole path (E3.154)', {}, RULES],
  ['code was committed after the report (E3.104)', { refs: LATER }, ASK_FIRST(AFTER)],
  ['code was committed after the review that its report names, and the report covers it (E3.04)', { refs: { unread: ['1a2b3c4', '2b3c4d5'] } }, ASK_FIRST('its review did not read 1a2b3c4, 2b3c4d5')],
  ["only the plan's own folder was (E3.104)", { refs: { tip: 'cccc0000', changed: [REPORT] } }, RULES],
  ['a typed Close, the same (E3.104)', { typed: CLOSE_HERE('merge'), refs: LATER }, ASK_FIRST(AFTER)],
  ['the card has told the owner of it already', { refs: LATER, act: (w: World) => putLanding(w, { landing: { ...TO_MEND(AFTER), at: w.clock.now() } }) }, RULES],
  ['the default branch has moved (E3.156, D3.35)', { refs: { lacks: ['refs/heads/main'] } }, `${RULES} ${UP_FIRST}`],
  ["it has moved here alone, for a pull request (D3.35)", { by: 'pull request', key: 'land-pr', refs: { lacks: ['refs/heads/main'] } }, `${RULES} ${PR_STEP}`],
  ["it has moved on the remote, for a pull request (D3.35)", { by: 'pull request', key: 'land-pr', refs: { lacks: ['refs/remotes/origin/main'] } }, `${RULES} ${PR_STEP} ${UP_FIRST}`],
  ["its push would take commits of the owner's along, and no card said so (F3.302)", { by: 'pull request', key: 'land-pr', refs: { along: OWNERS_COMMITS } }, ASK_FIRST(ALONG).replace(RULES, `${RULES} ${PR_STEP}`)],
  ["its branch was made from another plan's, for a pull request: what lies before it is not called the default branch's (F3.302)", { by: 'pull request', key: 'land-pr', files: { [D1]: LANDS('pull request').replace('**From:** main', '**From:** dforge/base') }, refs: { along: OWNERS_COMMITS } }, ASK_FIRST('its branch was made from dforge/base, not from main').replace(RULES, `${RULES} ${PR_STEP}`)],
  ['commits of the default branch are here alone, for a merge (F3.302)', { refs: { along: OWNERS_COMMITS } }, RULES],
  ["its branch was made from another one of the owner's, for a pull request that the remote has no such branch for: what goes along is told, against the default one (E3.463)", { by: 'pull request', key: 'land-pr', files: { [D1]: LANDS('pull request').replace('**From:** main', '**From:** feat/base') }, refs: { along: OWNERS_COMMITS } }, ASK_FIRST(ALONG.replaceAll('of main', 'of feat/base')).replace(RULES, `${RULES} ${PR_STEP}`)],
  ["its branch was made from another plan's (E3.461)", { files: { [D1]: LANDS('merge').replace('**From:** main', '**From:** dforge/base') } }, ASK_FIRST('its branch was made from dforge/base, not from main')],
  ['another approved plan still needs the branch', { typed: CLOSE_HERE('merge'), files: { [SECOND]: ON(HERE, PLAN_TEXT.replace('# Export orders to CSV', '# Other plan').replace(/ \(done\)/g, '')) } }, ASK_FIRST('"Other plan" is approved and still to be built on its branch')],
  ['a file that its report rests on is in no commit (E3.105)', { files: { [REPORT]: GREEN.replace('| done and checked | a |', '| done and checked | `tests/a.test.ts` passes |') }, act: (w: World) => (w.status = uncommitted('tests/a.test.ts', 'notes.md')) }, `${ASK_FIRST('tests/a.test.ts is not committed where it was built')} Not committed where it was built, and so not in the branch: notes.md. Name that in your message and leave it as it is; it holds nothing up.`],
  ["its commits hold a file that was the owner's (B3.92, F3.56)", { refs: { files: ['src/a.ts', 'config/key.ts'] }, act: (w: World) => putLanding(w, BESIDE_THEIRS) }, ASK_FIRST(SWEPT_NOTE)],
  ['the card has told the owner of that file already', { refs: { files: ['src/a.ts', 'config/key.ts'] }, act: (w: World) => putLanding(w, { ...BESIDE_THEIRS, landing: { ...NOT_LANDED(SWEPT), at: w.clock.now() } }) }, RULES],
  ["its commits hold none of the owner's files", { refs: { files: ['src/a.ts'] }, act: (w: World) => putLanding(w, BESIDE_THEIRS) }, RULES],
  ['it is a part of a design', { files: { [D1]: LANDS('merge').replace('**Approved:**', '**Design:** docs/dforge/work/orders/design.md · part 2 of 3\n**Approved:**') } }, `${RULES} It is a part of a design: when it is the last one to land, take "The last part to land" of \`…/planning/parts.md\` too.`],
  ['git does not answer', { act: (w: World) => (w.onProc = () => ({ exitCode: null, stdout: '', stderr: 'timed out' })) }, RULES],
] as [string, Parameters<typeof closesHere>[2], string][]) {
  test(`close: what a session is told when ${name}`, async ($, on) => {
    const { w, said } = await closesHere($, on, given)
    expect(said).toBe(want)
    // The words are there as the first request goes out, and the prompt is as it was.
    expect([w.saidAtRequest.at(-1), prompts(w).length]).toEqual([w.said().length, given?.typed ? 0 : 1])
  })
}

test('close: a look that takes longer than five seconds is given up, and the session is told to look itself (E3.104, E3.156)', async ($, on) => {
  const { w, pane } = await landsHere($, on, { [D1]: LANDS('merge'), [REPORT]: GREEN }, { status: CLEAN })
  putLanding(w)
  branchIs(w, { ...LATER, lacks: ['refs/heads/main'] })
  await w.clock.advance(READ_AGAIN)
  await pressKey(pane, w, 'land-merge')
  await says($, w, 'busy')
  w.hold = new Promise(() => undefined)
  const step = mainStep($)
  await w.clock.advance(5000)
  await step
  const said = w.said().filter(one => one.startsWith(closeWhereWords('/repo'))).map(one => one.replace(/`[^`]*\/skills\//g, '`…/'))
  expect(said).toEqual([`${closeWhereWords('/repo')} ${RULES} The cockpit could not look at the branch in time: look yourself. When code was committed after the commits that the report's Head and Reviewed lines name, say so and ask the owner before you land anything. When its base branch, that of the plan's From line, has commits that the branch lacks, ${UP_FIRST.replace('main has commits that the branch lacks: ', '')}`])
})

test("close: after a run that kept its branch for another reason, a press still tells of the owner's file in it (B3.92, F3.56)", async ($, on) => {
  const w = await endsRun($, on, { report: GAP_REPORT, status: uncommitted('config/key.ts'), refs: { files: ['src/a.ts', 'config/key.ts'] }, act: w => (w.status = CLEAN) })
  expect(told(w)).toEqual({ state: 'kept', why: 'ask 2 is not done' })
  // The cockpit drops the record of a run whose plan has its report.
  setRuns(w, {})
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(READ_AGAIN)
  await pressKey(pane, w, 'land-merge')
  await says($, w, 'busy')
  await mainStep($)
  expect(w.said().filter(one => one.includes(SWEPT_NOTE)).length).toBe(1)
})

test('close: a plan whose files stand on its branch alone, another one being out, is read there (E3.104, E3.156)', async ($, on) => {
  const { w, pane } = await landsHere($, on, { [D1]: LANDS('merge'), [REPORT]: GREEN }, { status: uncommitted('src/theirs.ts') })
  putLanding(w)
  await w.clock.advance(READ_AGAIN)
  putLanding(w, { landing: { state: 'kept', why: 'ask 2 is not done', at: w.clock.now() } })
  // Git took the plan's folder along as the checkout went back to main.
  for (const path of [D1, REPORT]) delete w.files[`/repo/${path}`]
  w.detect = MAIN_COPY
  const git = branchIs(w, { ...LATER, lacks: ['refs/heads/main'] })
  const inner = w.onProc!
  const files: Record<string, string> = { [D1]: LANDS('merge'), [REPORT]: GREEN }
  w.onProc = argv => (argv[1] === 'show' ? ((text => (text === undefined ? { exitCode: 128, stdout: '', stderr: '' } : { exitCode: 0, stdout: text, stderr: '' }))(files[argv[2]!.replace(`refs/heads/${HERE}:`, '')])) : inner(argv))
  await w.clock.advance(READ_AGAIN)
  await pressKey(pane, w, `land-merge-${CSV_PIECE}`)
  expect(prompts(w)).toEqual([`${CLOSE_HERE('merge')}\n${GO_THERE(HERE)}`])
  await says($, w, 'busy')
  await mainStep($)
  const said = w.said().find(one => one.startsWith(closeWhereWords('/repo')))!.replace(/`[^`]*\/skills\//g, '`…/')
  // What lies uncommitted here is not where it was built.
  expect(said).toBe(`${closeWhereWords('/repo')} ${ASK_FIRST(AFTER)} ${UP_FIRST}`)
  expect(git.asked).toEqual(['refs/heads/main', 'refs/remotes/origin/main'])
})

test('close: Pull request without a remote is refused under the buttons, and Merge goes in (A3.210)', async ($, on) => {
  const { w, pane } = await landsHere($, on, { [D1]: LANDS('merge'), [REPORT]: GREEN }, { detect: detect({ mainRoot: '/repo', remote: null, defaultBranch: null }), tokens: 400_000 })
  await pressKey(pane, w, 'land-pr')
  expect([await cardText(pane, 'plans'), prompts(w), w.clears]).toEqual([expect.stringContaining('× Not landed: there is no remote to push its branch to.'), [], 0])
  await pressKey(pane, w, 'land-merge')
  expect(prompts(w)).toEqual([CLOSE_HERE('merge')])
})

test('close: "It is merged" is held against the remote before the plan reads as landed (E3.168)', async ($, on) => {
  const { said, git } = await closesHere($, on, { by: 'pull request', key: 'land-merged', files: { [D1]: PR_OPEN(LANDS('pull request')) }, refs: { lacks: ['refs/heads/main'], tip: 'cccc0000', changed: ['src/a.ts'] } })
  expect(said).toBe(`${RULES} Write its Landed line only when, after the pull, \`git merge-base --is-ancestor ${HERE} main\` or \`gh pr view ${HERE}\` says that it is merged; else write nothing and say so.`)
  expect([git.asked, git.logs]).toEqual([[], []])
})

test("close: a worktree's plan is looked at where it was built (E3.104, D3.35)", async ($, on) => {
  const { w, pane } = await landing($, on)
  const lined = (text: string) => text.replace('**Branch:** dforge/export-csv', '**Branch:** dforge/export-csv\n**From:** main at abc1234\n**Lands by:** merge')
  for (const at of ['/repo', WORKTREE]) put(w, `${at}/${D1}`, lined(WT_MAIN(BUILT(PLAN_TEXT))), NOW + 20)
  put(w, `${WORKTREE}/${REPORT}`, GREEN, NOW + 20)
  branchIs(w, { ...LATER, lacks: ['refs/heads/main'] })
  await w.clock.advance(2 * READ_AGAIN)
  await pressKey(pane, w, 'land-merge')
  await says($, w, 'busy')
  await mainStep($)
  const said = w.said().find(one => one.startsWith(closeWhereWords('/repo')))!.replace(/`[^`]*\/skills\//g, '`…/')
  expect(said).toBe(`${closeWhereWords('/repo')} ${ASK_FIRST(AFTER)} ${UP_FIRST}`)
})

test("close: the landing after a run has asked all this itself, and is told only what lies uncommitted", async ($, on) => {
  const w = await endsRun($, on, { refs: { lacks: ['refs/heads/main'] }, act: w => (w.status = uncommitted('notes.md')) })
  await says($, w, 'busy')
  await mainStep($)
  expect(w.said().filter(one => one.startsWith(closeWhereWords('/repo')))).toEqual([`${closeWhereWords('/repo')} Not committed where it was built, and so not in the branch: notes.md. Name that in your message and leave it as it is; it holds nothing up.`])
})

test("landing by itself: a stop of the owner's holds it, though the last turn still brought the report", async ($, on) => {
  const w = await started($, on, { files: { [D1]: LANDS('merge', UNMARKED) }, tokens: 100_000 })
  branchIs(w)
  await says($, w, 'busy')
  await mainStep($)
  await answered($, 'stop')
  put(w, D1, LANDS('merge'), NOW + 1000)
  put(w, REPORT, GREEN, NOW + 1000)
  await turnEnd($, { ...TURN, answer: 'Verified.' })
  await says($, w, 'idle')
  await w.clock.advance(3 * SETTLE)
  expect([closes(w), told(w)]).toEqual([[], {}])
})

for (const [name, then] of [
  ['the turn that brought the report was interrupted', null],
  ['the owner interrupted an earlier turn, and their own prompt brought the report', 'types'],
  ['after an interruption the owner went on with the run', 'goes on'],
] as [string, string | null][]) {
  test(`landing by itself: ${name}: ${then === 'goes on' ? 'it lands' : 'nothing is sent, and the buttons are there'}`, async ($, on) => {
    const w = await started($, on, { files: { [D1]: LANDS('merge', UNMARKED) }, tokens: 100_000 })
    branchIs(w)
    const reports = () => {
      put(w, D1, LANDS('merge'), NOW + 1000)
      put(w, REPORT, GREEN, NOW + 1000)
    }
    await turn($, w, '', 'aborted', then === null ? reports : undefined)
    if (then !== null) expect([record(w).state, record(w).kind]).toEqual(['stopped', 'interrupted'])
    if (then === 'types') await ownerTypes($, 'finish it by hand')
    if (then === 'goes on') {
      const pane = await asked($, w)
      await pane.press({ key: 'run-here' })
      await w.clock.advance(SETTLE)
    }
    if (then !== null) await turn($, w, 'Verified.', 'answer', reports)
    await w.clock.advance(3 * SETTLE)
    expect(closes(w)).toEqual(then === 'goes on' ? [OWN_CLOSE()] : [])
    if (then === 'goes on') return
    await answered($, '')
    const pane = await paneOf($)
    await w.clock.advance(SETTLE)
    expect(await buttonsOf(pane)).toContain('Merge')
  })
}

test('landing by itself: the session of a worktree goes to the main checkout first, and lands from there', async ($, on) => {
  const w = await reportsThere($, on)
  expect([w.exits, w.cds, w.sessionRoot, closes(w), told(w)]).toEqual([['keep'], ['/repo'], '/repo', [OWN_CLOSE('merge', WORKTREE)], LANDING_VIEW])
  await lands($, w, 'Landed: def5678', () => put(w, D1, HAS_LANDED(w.files[`/repo/${D1}`]!.text), NOW + 2000))
  expect(told(w)).toEqual({ state: 'landed', by: 'merge', into: 'main' })
})

test("landing by itself: its prompt has the whole path of the rules, for a session that was cleared finds another version's on the disk", async ($, on) => {
  const w = await endsRun($, on)
  const rules = /Read `([^`\n]+)` \(dforge:verifying's landing\.md\) first/.exec(w.prompts.at(-1)!.text)?.[1]
  expect(rules).toMatch(/^(?:[A-Za-z]:)?\/(?:[^\\]*\/)?skills\/verifying\/landing\.md$/)
  await lands($, w, 'Merged.')
  expect(w.prompts.at(-1)!.text).toContain(`the four last lines of §4 of \`${rules}\``)
})

/** A landing whose merge did not go, and whose plan got its line on its own branch: what its session hears. */
async function falselyLands($: any, on: any) {
  const w = await endsRun($, on)
  w.branch.lacks = ['aaa1111']
  await lands($, w, 'Landed: def5678', () => putLanded(w))
  expect(w.prompts.at(-1)!.text).toMatch(/^Nothing has landed yet: main does not have commit aaa1111, though the Landed line of \/repo\/\S+ says so\./)
  expect(told(w)).toEqual({ state: 'asked', by: 'merge', into: 'main' })
  return w
}

test('landing by itself: a Landed line that Git speaks against is no landing: its session hears it once, and the branch is kept', async ($, on) => {
  const w = await falselyLands($, on)
  const sent = w.prompts.length
  await lands($, w, 'Landed: def5678')
  expect([w.prompts.length, told(w), claimOf(w)]).toEqual([sent, { ...TO_MEND('main does not have commit aaa1111, though its plan says that it has landed'), falseLine: '2026-12-22 def5678, from aaa1111' }, null])
})

test('landing by itself: once that session has merged, the plan has landed', async ($, on) => {
  const w = await falselyLands($, on)
  w.branch.lacks = []
  await lands($, w, 'Landed: def5678')
  expect([told(w), claimOf(w)]).toEqual([{ state: 'landed', by: 'merge', into: 'main' }, null])
})

test("landing by itself: a worktree whose folder went with the landing is landed all the same, by the main checkout's copy", async ($, on) => {
  const w = await reportsThere($, on)
  await lands($, w, 'Merged, and the worktree is gone.', () => {
    put(w, D1, HAS_LANDED(w.files[`/repo/${D1}`]!.text), NOW + 2000)
    for (const path of Object.keys(w.files).filter(one => one.startsWith(`${WORKTREE}/`))) delete w.files[path]
  })
  expect([told(w), w.notices.at(-1), claimOf(w)]).toEqual([{ state: 'landed', by: 'merge', into: 'main' }, MERGED_SAID, null])
})

test("landing by itself: a worktree whose folder is gone before anything landed keeps the branch", async ($, on) => {
  const w = await reportsThere($, on)
  await lands($, w, 'Merged.', () => {
    for (const path of Object.keys(w.files).filter(one => one.startsWith(`${WORKTREE}/`))) delete w.files[path]
  })
  await lands($, w, 'Merged.')
  expect(told(w)).toEqual(NOT_LANDED('its session did not say how it ended'))
})

for (const [name, act, why] of [
  ['the session cannot leave', (w: World) => (w.cdRefusal = 'the folder is not trusted'), '/cd was refused: the folder is not trusted'],
  ["the owner wrote into the main checkout's copy meanwhile", (w: World) => put(w, D1, w.files[`/repo/${D1}`]!.text.replace('## Phases', '7. Leave out the test orders.\n\n## Phases'), NOW + 600_000), 'your copy of the plan in the main checkout says more: "7. Leave out the test orders."'],
] as [string, (w: World) => void, string][]) {
  test(`landing by itself: from a worktree, ${name}: nothing is sent`, async ($, on) => {
    const w = await reportsThere($, on, act)
    expect([closes(w), told(w), w.sessionRoot]).toEqual([[], NOT_LANDED(why), WORKTREE])
  })
}

/** The plan that lands, committed in the main checkout before its owner's answers, which stand there uncommitted: `landsBy` as that copy has it. */
const committedBefore = (landsBy: string, was: string | null = '**Lands by:** -') => (w: World) => {
  const text = w.files[`/repo/${D1}`]!.text.replace('**Lands by:** merge', `**Lands by:** ${landsBy}`)
  put(w, D1, text, NOW + 1)
  w.status = uncommitted(D1)
  const rows = text.split('\n')
  const filled = [`**Lands by:** ${landsBy}`, ...rows.filter(row => / — approved$/.test(row))].map(row => {
    const at = rows.indexOf(row) + 1
    const before = row.startsWith('**') ? was : row.replace(/ — approved$/, '')
    return before === null ? `@@ -${at - 1},0 +${at} @@\n+${row}\n` : `@@ -${at} +${at} @@\n-${before}\n+${row}\n`
  })
  const { onProc } = w
  w.onProc = argv => (argv.includes('diff') && argv.at(-1) === D1 ? { exitCode: 0, stdout: `diff --git a/x b/x\n--- a/x\n+++ b/x\n${filled.join('')}`, stderr: '' } : onProc?.(argv))
}

test('landing by itself: a plan that was committed before its answers, "Lands by" and a step of its Approvals among them, waits for nothing (E3.470)', async ($, on) => {
  const w = await reportsThere($, on, committedBefore('merge'), { approvals: '## Approvals\n\n1. `rm -rf old`: the old exports — approved\n' })
  expect([closes(w).length, w.sessionRoot]).toEqual([1, '/repo'])
})

test("landing by itself: a plan that was committed before its answers, one of them another in the main checkout's copy than as it is built: it waits (E3.470)", async ($, on) => {
  const w = await reportsThere($, on, committedBefore('keep'))
  expect([closes(w), w.sessionRoot]).toEqual([[], WORKTREE])
  expect(told(w)).toEqual({ state: 'waiting', why: `the main checkout has 1 uncommitted change: ${D1}, at "**Lands by:** keep"` })
})

test('landing by itself: a plan that was committed with no "Lands by" line lands with the answer it is built with (E3.346)', async ($, on) => {
  const w = await reportsThere($, on, committedBefore('merge', null))
  expect([closes(w).length, w.sessionRoot]).toEqual([1, '/repo'])
})

test('landing by itself: of a plan that was committed with no "Lands by" line, one that got another answer in the main checkout waits, and names it (E3.346)', async ($, on) => {
  const w = await reportsThere($, on, committedBefore('keep', null))
  expect([closes(w), told(w)]).toEqual([[], { state: 'waiting', why: `the main checkout has 1 uncommitted change: ${D1}, at "**Lands by:** keep"` }])
})

const WAITS_FOR_MAIN = (why: string) => `"${CSV}" waits to land: ${why}. It lands by itself once that is over, within a day.`
for (const [name, act, why] of [
  ['stands on another branch', (w: World) => placedAt(w, WORKTREE, detect({ mainRoot: '/repo', branch: 'fix/tax' })), 'the main checkout is on fix/tax, not main'],
  ['stands on another branch and no remote names the default one', (w: World) => placedAt(w, WORKTREE, detect({ mainRoot: '/repo', branch: 'fix/tax', remote: null, defaultBranch: null })), 'the main checkout is on fix/tax, not main'],
  ['has uncommitted changes', (w: World) => (w.status = status({ modified: 1 }, 0)), 'the main checkout has 1 uncommitted change: modified-0'],
] as [string, (w: World) => void, string][]) {
  test(`landing by itself: from a worktree whose main checkout ${name}: it waits, its owner is told once, and it lands when that is over (E3.362)`, async ($, on) => {
    let clean = null as unknown
    const w = await reportsThere($, on, one => {
      clean = one.status
      act(one)
    })
    expect([closes(w), told(w), w.sessionRoot]).toEqual([[], { state: 'waiting', why }, WORKTREE])
    // Longer than it waits for what passes by itself.
    await passes(w, 60 * 60_000)
    expect([closes(w), told(w), w.notices.filter(one => one === WAITS_FOR_MAIN(why)).length]).toEqual([[], { state: 'waiting', why }, 1])
    w.status = clean as any
    placedAt(w, WORKTREE)
    await w.clock.advance(60_000)
    expect([closes(w).length, w.sessionRoot]).toEqual([1, '/repo'])
  })
}

// A plan made in a worktree of the owner's lands there (E3.464).
const FEAT_VIEW = { ...LANDING_VIEW, into: 'feat/x' }
const featClaim = (w: World) => w.files[`${HOME}/.darkraise/dforge/claims/${mergeClaimName(FEAT)}`] !== undefined
const landsInFeat = (w: World) => put(w, `${FEAT}/${D1}`, HAS_LANDED(FROM_FEAT(BUILT(PLAN_TEXT))), NOW + 2000)
const TO_FEAT = (step: string, landing = 'merge') => `${OWN_CLOSE(landing, WORKTREE)}${STEP_OF(step)}`
for (const [name, exitTo] of [["the owner's worktree", FEAT], ['the main checkout', '/repo'], ["the plan's own worktree, as a run in the background is", WORKTREE]] as [string, string][]) {
  test(`landing by itself: a run in a worktree made from the owner's lands in the owner's, by a session started in ${name}: the branch brought up to date where it was built, then the merge where it lands (E3.464, E3.489)`, async ($, on) => {
    const w = await reportsFeat($, on, undefined, exitTo)
    expect([w.sessionRoot, closes(w), told(w)]).toEqual([WORKTREE, [TO_FEAT('branch')], FEAT_VIEW])
    expect(w.branch.asked).toEqual(['refs/heads/feat/x', 'refs/remotes/origin/feat/x'])
    await says($, w, 'busy')
    await mainStep($)
    // Nobody else lands there meanwhile.
    expect([featClaim(w), claimOf(w)]).toEqual([true, null])
    expect(w.said().filter(one => one.includes('this session stands in'))).toEqual([expect.stringContaining(`the worktree that built the plan, ${WORKTREE}, where this step of its landing is taken.`)])
    await lands($, w, UPDATED)
    expect([w.sessionRoot, closes(w), told(w)]).toEqual([FEAT, [TO_FEAT('branch'), TO_FEAT('home')], FEAT_VIEW])
    await says($, w, 'busy')
    await mainStep($)
    expect(w.said().filter(one => one.includes('this session stands in')).at(-1)).toContain(closeWhereWords(FEAT, false))
    expect([featClaim(w), claimOf(w)]).toEqual([true, null])
    await lands($, w, 'Landed: def5678', () => landsInFeat(w))
    expect([told(w), featClaim(w), w.sessionRoot, closes(w).length]).toEqual([{ state: 'landed', by: 'merge', into: 'feat/x' }, false, FEAT, 2])
    expect(w.notices.at(-1)).toBe(MERGED_SAID.replace('into main', 'into feat/x'))
  })
}

test("landing by itself: the plugin loaded anew in the middle of a landing in the owner's worktree goes on there (E3.464)", async ($, on) => {
  const w = await reportsFeat($, on)
  await lands($, w, UPDATED)
  await says($, w, 'busy')
  await mainStep($)
  await w.clock.advance(0)
  // The merge has the plan's files aside.
  const aside = w.files[`${FEAT}/${D1}`]
  delete w.files[`${FEAT}/${D1}`]
  await sessionStart($, START)
  await w.clock.advance(SETTLE)
  expect([featClaim(w), claimOf(w), told(w)]).toEqual([true, null, FEAT_VIEW])
  w.files[`${FEAT}/${D1}`] = aside!
  landsInFeat(w)
  await turnEnd($, { ...TURN, answer: 'Landed: def5678' })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  expect([told(w), featClaim(w), closes(w).length]).toEqual([{ state: 'landed', by: 'merge', into: 'feat/x' }, false, 2])
})

test("landing by itself: what lies uncommitted where the plan was built is named in both of its places (E3.489)", async ($, on) => {
  const w = await reportsFeat($, on, one => {
    one.status = ((at: string) => (at.startsWith(WORKTREE) ? uncommitted('notes.md') : CLEAN)) as any
  })
  const named = () => w.said().filter(one => one.includes('Not committed where it was built, and so not in the branch: notes.md.')).length
  await says($, w, 'busy')
  await mainStep($)
  expect([w.sessionRoot, named()]).toEqual([WORKTREE, 1])
  await lands($, w, UPDATED)
  await says($, w, 'busy')
  await mainStep($)
  expect([w.sessionRoot, named()]).toEqual([FEAT, 2])
})

test("landing by itself: loaded anew in the step that brings the branch up to date it goes on to the merge (E3.489)", async ($, on) => {
  const w = await reportsFeat($, on)
  await says($, w, 'busy')
  await mainStep($)
  await w.clock.advance(0)
  await sessionStart($, START)
  await w.clock.advance(SETTLE)
  expect([featClaim(w), w.sessionRoot]).toEqual([true, WORKTREE])
  await turnEnd($, { ...TURN, answer: UPDATED })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  expect([closes(w), w.sessionRoot]).toEqual([[TO_FEAT('branch'), TO_FEAT('home')], FEAT])
})

test("landing by itself: found behind again once it is at home, it goes back to where the plan was built, twice at most (E3.464, E3.489)", async ($, on) => {
  const w = await reportsFeat($, on)
  const stood: string[] = [w.sessionRoot]
  // Each time the branch has been brought up to date another landing goes in there first.
  w.branch.lacks = ['refs/heads/feat/x']
  for (let n = 0; n < 3; n += 1) {
    await lands($, w, UPDATED)
    stood.push(w.sessionRoot)
  }
  expect([closes(w), stood]).toEqual([[TO_FEAT('branch'), TO_FEAT('branch'), TO_FEAT('branch')], [WORKTREE, WORKTREE, WORKTREE, WORKTREE]])
  expect(told(w)).toEqual(NOT_LANDED('feat/x moved again each time the branch was brought up to date'))
})

test("landing by itself: the merge refused at home for a base that has moved ends the landing with Git's reason, and one sent there goes back once Git here sees it (E3.489)", async ($, on) => {
  const w = await reportsFeat($, on)
  await lands($, w, UPDATED)
  expect(w.sessionRoot).toBe(FEAT)
  w.branch.lacks = ['refs/heads/feat/x']
  await lands($, w, 'Brought up to date: 1a2b3c4')
  expect([closes(w), w.sessionRoot]).toEqual([[TO_FEAT('branch'), TO_FEAT('home'), TO_FEAT('branch')], WORKTREE])
  w.branch.lacks = []
  await lands($, w, UPDATED)
  await lands($, w, 'Not landed: feat/x has moved')
  expect([closes(w).length, told(w)]).toEqual([4, TO_MEND('feat/x has moved')])
})

test("landing by itself: a pull request goes out from where the plan was built, beside another landing into the owner's worktree and what lies uncommitted there (E3.489)", async ($, on) => {
  const w = await reportsFeat(
    $,
    on,
    one => {
      one.status = status({ modified: 1 }, 0)
      const other = THEIRS(one, 0)
      put(one, `${HOME}/.darkraise/dforge/claims/${mergeClaimName(FEAT)}`, claimText(other.session, other.at), other.at)
    },
    FEAT,
    'pull request',
  )
  expect([closes(w), w.sessionRoot]).toEqual([[TO_FEAT('request', PR_CLOSE)], WORKTREE])
  await says($, w, 'busy')
  await mainStep($)
  // It may push, and holds nobody up.
  w.shellAnswer = DONE
  expect(await denied($, 'git push -u origin dforge/export-csv')).toBe(undefined)
  expect(w.said().filter(one => one.includes('another session is landing'))).toEqual([])
  await lands($, w, 'Pull request: https://example.com/pull/7', () => put(w, `${WORKTREE}/${D1}`, PR_OPEN(FROM_FEAT(BUILT(PLAN_TEXT))), NOW + 2000))
  expect([told(w).state, w.enters.includes(FEAT), closes(w).length, w.sessionRoot]).toEqual(['pull request', false, 1, WORKTREE])
})

test("landing by itself: with the owner's worktree busy it waits, and lands there once that is over (E3.464)", async ($, on) => {
  const w = await reportsFeat($, on, one => void (one.status = status({ modified: 1 }, 0)))
  expect([closes(w), told(w), w.sessionRoot]).toEqual([[], { state: 'waiting', why: `${FEAT} has 1 uncommitted change: modified-0` }, WORKTREE])
  w.status = CLEAN
  await w.clock.advance(60_000)
  expect([closes(w), w.sessionRoot, told(w)]).toEqual([[TO_FEAT('branch')], WORKTREE, FEAT_VIEW])
})

test("landing by itself: once it had to wait for the owner's worktree, the look at the remote is old, and the branch is brought up to date anew before the merge (E3.489)", async ($, on) => {
  const w = await reportsFeat($, on)
  w.status = status({ modified: 1 }, 0)
  await lands($, w, UPDATED)
  expect([closes(w), told(w)]).toEqual([[TO_FEAT('branch')], { state: 'waiting', why: `${FEAT} has 1 uncommitted change: modified-0` }])
  w.status = CLEAN
  await w.clock.advance(60_000)
  expect([closes(w), w.sessionRoot]).toEqual([[TO_FEAT('branch'), TO_FEAT('branch')], WORKTREE])
  await lands($, w, UPDATED)
  expect([closes(w).at(-1), w.sessionRoot]).toEqual([TO_FEAT('home'), FEAT])
})

test("landing by itself: words of the owner's in the copy of their worktree keep the landing from beginning (E3.464)", async ($, on) => {
  const w = await reportsFeat($, on, one => put(one, `${FEAT}/${D1}`, one.files[`${FEAT}/${D1}`]!.text.replace('## Phases', '7. Leave out the test orders.\n\n## Phases'), NOW + 600_000))
  expect([closes(w), told(w)]).toEqual([[], NOT_LANDED(`your copy of the plan in ${FEAT} says more: "7. Leave out the test orders."`)])
})

test('landing by itself: one that waits for the main checkout gives up after a day (E3.362)', async ($, on) => {
  const why = 'the main checkout has 1 uncommitted change: modified-0'
  // The day goes by at once: stepping through each of its seconds takes longer than a test has.
  let later = 0
  on('clock.now', {}, (() => ({ value: clock.now() + later })) as any)
  const w = await reportsThere($, on, one => void (one.status = status({ modified: 1 }, 0)))
  expect(told(w)).toEqual({ state: 'waiting', why })
  later = DAY
  await w.clock.advance(60_000)
  expect([closes(w), told(w)]).toEqual([[], NOT_LANDED(`${why}, still after a day`)])
})

test('landing by itself: a main checkout that is busy holds up no plan that follows the run: the landing ends there, and that one starts (E3.362)', async ($, on) => {
  const w = await reportsThere($, on, one => {
    one.status = status({ modified: 1 }, 0)
    setRuns(one, { [WORKTREE]: { ...recordAt(one, WORKTREE), then: SECOND } })
  })
  expect(told(w)).toEqual(NOT_LANDED('the main checkout has 1 uncommitted change: modified-0'))
  expect(w.logs).toContain(`the landing has ended; the auto run of ${SECOND}, kept to follow it, starts.`)
})

test('landing by itself: a stop of the owner ends one that waits for the main checkout (E3.362)', async ($, on) => {
  const w = await reportsThere($, on, one => void (one.status = status({ modified: 1 }, 0)))
  await answered($, 'stop')
  w.status = CLEAN
  await w.clock.advance(5 * 60_000)
  expect([closes(w), told(w).state]).toEqual([[], 'not landed'])
})

test("landing by itself: words of the owner's in the main checkout's copy keep each run's landing from beginning, for nobody has pressed again over them; their press then lands", async ($, on) => {
  const more = 'your copy of the plan in the main checkout says more: "7. Leave out the test orders."'
  const w = await reportsThere($, on, one => put(one, D1, one.files[`/repo/${D1}`]!.text.replace('## Phases', '7. Leave out the test orders.\n\n## Phases'), NOW + 600_000))
  expect(told(w)).toEqual(NOT_LANDED(more))
  // They go on building, by a second run, and it reports too.
  const built = w.files[`${WORKTREE}/${D1}`]!.text
  put(w, `${WORKTREE}/${D1}`, built.replace('### Phase 4: Download button (done)', '### Phase 4: Download button'), NOW + 700_000)
  delete w.files[`${WORKTREE}/${REPORT}`]
  await picks($, w, 'Auto run')
  await turn($, w, 'The cockpit starts it.')
  await turn($, w, 'Verified.', 'answer', () => {
    put(w, `${WORKTREE}/${D1}`, built, NOW + 800_000)
    put(w, `${WORKTREE}/${REPORT}`, GREEN, NOW + 800_000)
  })
  await w.clock.advance(SETTLE)
  expect([closes(w), told(w)]).toEqual([[], NOT_LANDED(more)])
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(READ_AGAIN)
  expect(await cardText(pane, 'plans')).toContain(`🔔 not landed ${more}`)
  await pressKey(pane, w, 'land-merge')
  expect(closes(w)).toEqual([LAND('merge')])
})

test("landing by itself: it waits for another session's landing, looks each minute, never takes it over, and lands once that is over", async ($, on) => {
  const w = await endsRun($, on, { act: w => claimsIt(w) })
  expect([closes(w), told(w)]).toEqual([[], { state: 'waiting', why: 'session 7c1d0e2a is landing here' }])
  expect(w.logs.at(-1)).toBe(`"${CSV}" waits to land: session 7c1d0e2a is landing here. The cockpit looks again each minute, for 45 minutes.`)
  for (let n = 0; n < 3; n += 1) {
    claimsIt(w)
    await w.clock.advance(60_000)
  }
  expect([closes(w), claimOf(w).session]).toEqual([[], THEIRS(w, 0).session])
  delete w.files[MERGE_CLAIM]
  await w.clock.advance(60_000)
  expect([closes(w), told(w)]).toEqual([[OWN_CLOSE()], LANDING_VIEW])
})

for (const [what, line, sent] of [
  ["the line of its own first step", "landed on the owner's word", 2],
  ["the owner's word that they give the plan up", 'given up', 1],
] as [string, string, number][]) {
  test(`landing by itself: one that was held back behind another session's, ${what} in the plan by then: ${sent === 2 ? 'it goes on once that is over' : 'nothing more is sent'} (E3.347)`, async ($, on) => {
    const w = await endsRun($, on)
    claimsIt(w)
    await lands($, w, 'I landed nothing.', () => put(w, D1, LANDS('merge').replace(/(\*\*Approved:.*)/, `$1\n**Closed:** 2026-12-22 — ${line}`), NOW + 2000))
    delete w.files[MERGE_CLAIM]
    await w.clock.advance(60_000)
    expect(closes(w).length).toBe(sent)
  })
}

test('landing: one that broke off behind the Closed line that it writes first leaves its plan on show, with why and the buttons (E3.348)', async ($, on) => {
  const w = await endsRun($, on)
  const why = 'src/export.ts has an uncommitted change in the way'
  await lands($, w, `Not landed: ${why}`, () => put(w, D1, CLOSED_FIRST(LANDS('merge')), NOW + 2000))
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(READ_AGAIN)
  expect([told(w), await headline(pane, 'plans')]).toEqual([TO_MEND(why), 'not landed'])
  expect(await buttonsOf(pane)).toEqual(expect.arrayContaining(['Merge', 'Pull request']))
  await pressKey(pane, w, 'land-merge')
  expect(prompts(w).at(-1)).toBe(CLOSE_HERE('merge'))
  await turn($, w, 'Nothing has landed yet.')
  // Its pull request, once it is open, waits for It is merged as any other.
  put(w, D1, CLOSED_FIRST(PR_OPEN(LANDS('pull request'))), NOW + 9000)
  await w.clock.advance(READ_AGAIN)
  expect(await buttonsOf(pane)).toEqual(['It is merged'])
  // Landed it is over, as one that its owner gave up is.
  for (const over of [HAS_LANDED(CLOSED_FIRST(LANDS('merge'))), CLOSED_FIRST(LANDS('merge'), 'given up')]) {
    put(w, D1, over, w.clock.now())
    await w.clock.advance(READ_AGAIN)
    expect((await buttonsOf(pane)).filter((one: string) => ['Merge', 'Pull request', 'It is merged'].includes(one))).toEqual([])
  }
})

test('landing by itself: while another session lands there, no step of its turn merges or pushes, whatever the session makes of the words; the next turn may (E3.345)', async ($, on) => {
  const w = await endsRun($, on, { shellAnswer: DONE })
  const denied = async (command: string) => (await shell($, { command, timeout: undefined })).deny
  claimsIt(w)
  await says($, w, 'busy')
  await mainStep($)
  for (const command of ['git merge --ff-only dforge/x', 'cd /repo && git push -u origin dforge/x']) expect(await denied(command)).toContain('another session is landing a plan in this checkout')
  for (const command of ['git merge --abort', 'git merge-base --is-ancestor main dforge/x']) expect(await denied(command)).toBe(undefined)
  await turnEnd($, { ...TURN, answer: 'I landed nothing.' })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  expect(told(w)).toEqual({ state: 'waiting', why: 'session 7c1d0e2a is landing here' })
  delete w.files[MERGE_CLAIM]
  await w.clock.advance(60_000)
  await says($, w, 'busy')
  await mainStep($)
  expect(await denied('git merge --ff-only dforge/x')).toBe(undefined)
})

test('landing by itself: text not sent yet holds it for 45 minutes, then it gives up and says so', async ($, on) => {
  const w = await endsRun($, on, { draft: 'and then' })
  expect(told(w)).toEqual({ state: 'waiting', why: 'the input holds text you have not sent' })
  await passes(w, 44 * 60_000)
  expect(told(w).state).toBe('waiting')
  await passes(w, 2 * 60_000)
  expect([closes(w), told(w), w.draft]).toEqual([[], NOT_LANDED('the input holds text you have not sent, still after 45 minutes'), 'and then'])
  w.draft = ''
  await passes(w, 2 * 60_000)
  expect(closes(w)).toEqual([])
})

test('landing by itself: another session that began to land in between ends the turn with nothing done, and it waits', async ($, on) => {
  const w = await endsRun($, on)
  claimsIt(w)
  await lands($, w, 'Not landed: another session is landing')
  expect(w.said()).toContain(mergeTurnWords(THEIRS(w, 2 * SETTLE)))
  expect([told(w), claimOf(w).session]).toEqual([{ state: 'waiting', why: 'session 7c1d0e2a is landing here' }, THEIRS(w, 0).session])
  delete w.files[MERGE_CLAIM]
  await w.clock.advance(60_000)
  expect([closes(w).length, told(w)]).toEqual([2, LANDING_VIEW])
})

test('landing by itself: a plan that another session landed while this one waited is only told of, and gets no Close', async ($, on) => {
  const w = await reportsThere($, on, w => claimsIt(w))
  expect(told(w).state).toBe('waiting')
  put(w, D1, HAS_LANDED(w.files[`/repo/${D1}`]!.text), NOW + 2000)
  delete w.files[MERGE_CLAIM]
  await w.clock.advance(60_000)
  expect([closes(w), told(w)]).toEqual([[], { state: 'landed', by: 'merge', into: 'main' }])
})

test("landing by itself: the owner's Escape ends it too when another session was there first", async ($, on) => {
  const w = await endsRun($, on)
  claimsIt(w)
  await lands($, w, '', () => {}, 'aborted')
  expect(told(w)).toEqual(NOT_LANDED('its turn was interrupted'))
})

test('landing by itself: while it waits to send its prompt again it holds no claim, takes none for a turn of the owner\'s, and ends with it (G3.94)', async ($, on) => {
  const w = await endsRun($, on)
  await lands($, w, UP, () => (w.draft = 'and then'))
  expect([told(w), claimOf(w), closes(w).length]).toEqual([{ state: 'waiting', why: 'the input holds text you have not sent' }, null, 1])
  await ownerTypes($, 'what is next?')
  await says($, w, 'busy')
  await mainStep($)
  expect(claimOf(w)).toBe(null)
  await turnEnd($, { ...TURN, answer: 'The landing.' })
  w.draft = ''
  await says($, w, 'idle')
  await w.clock.advance(60_000)
  expect([closes(w).length, told(w)]).toEqual([1, NOT_LANDED('you went on in its session')])
})
test('landing by itself: main has moved: it is brought up to date, everything is looked at anew and the prompt goes once more', async ($, on) => {
  const w = await endsRun($, on, { refs: { lacks: ['refs/heads/main'] } })
  expect([closes(w).length, told(w)]).toEqual([1, { state: 'moved', by: 'merge', into: 'main' }])
  expect(w.branch.asked).toEqual(['refs/heads/main', 'refs/remotes/origin/main'])
  await lands($, w, UP, () => {
    Object.assign(w.branch, { tip: 'cccc0000', lacks: [] })
    put(w, REPORT, HEADED(FINISHED_REPORT, 'cccc0000'), NOW + 1500)
  })
  // The first turn is told that it lands nothing: a session that asked git and merged in one call landed on a main that had moved.
  expect([closes(w), told(w)]).toEqual([[OWN_CLOSE() + BRING_UP, OWN_CLOSE()], LANDING_VIEW])
  // Between its turns the claim stays its own.
  expect(claimOf(w)?.session).toBe(w.sessionId)
  await lands($, w, 'Landed: def5678', () => putLanded(w))
  expect(told(w).state).toBe('landed')
})

test("landing by itself: by pull request only the remote's default branch counts, and one that moved there is seen while the turn runs", async ($, on) => {
  const w = await endsRun($, on, { by: 'pull request', refs: { lacks: ['refs/heads/main'] } })
  expect([w.branch.asked, told(w).state]).toEqual([['refs/remotes/origin/main'], 'landing'])
  await says($, w, 'busy')
  await mainStep($)
  // The session fetched, and merged origin/main into the branch: the report covers its last commit no more.
  Object.assign(w.branch, { tip: 'cccc0000', changed: ['src/export.ts'] })
  await w.clock.advance(60_000)
  expect(told(w)).toEqual({ state: 'moved', by: 'pull request', into: 'main' })
})

test('landing by itself: brought up to date for the third time it gives up; with a report that lacks what it covers at once', async ($, on) => {
  const w = await endsRun($, on)
  for (let n = 1; n <= 2; n += 1) {
    await lands($, w, UP)
    expect([closes(w).length, told(w)]).toEqual([n + 1, LANDING_VIEW])
  }
  await lands($, w, UP)
  expect([closes(w).length, told(w), claimOf(w)]).toEqual([3, NOT_LANDED('main moved again each time the branch was brought up to date'), null])
})

test('landing by itself: a gate that fails after main was merged in keeps the branch, whatever the message says', async ($, on) => {
  const w = await endsRun($, on)
  await lands($, w, UP, () => put(w, REPORT, HEADED(RED_REPORT), NOW + 1500))
  expect([closes(w).length, told(w)]).toEqual([1, { state: 'open', why: 'the gate "Lint" failed' }])
  expect(w.notices.at(-1)).toBe(KEPT_SAID('the gate "Lint" failed'))
})

test('landing by itself: an opened pull request waits for It is merged', async ($, on) => {
  const w = await endsRun($, on, { by: 'pull request' })
  await lands($, w, 'Pull request: https://github.com/acme/orders/pull/7', () => put(w, D1, PR_OPEN(LANDS('pull request')), NOW + 2000))
  expect([told(w), closes(w).length]).toEqual([{ state: 'pull request' }, 1])
  expect(w.notices.at(-1)).toBe(`"${CSV}": its pull request is open and its checks run now; /steward, typed in a session on its branch, watches them. Press "It is merged" in the cockpit once it is.`)
})

test('landing: a pressed Pull request that could not be opened: the card says what was done, and It is merged closes it (E3.138)', async ($, on) => {
  const { w, pane } = await landsHere($, on, { [D1]: LANDS('pull request'), [REPORT]: FINISHED_REPORT })
  putLanding(w, { landsBy: 'pull request' })
  await pressKey(pane, w, 'land-pr')
  put(w, D1, PR_OPEN(LANDS('pull request')).replace('/pull/7', `/pull/new/${HERE}`), NOW + 5)
  await turn($, w, 'Nothing has landed yet.')
  await w.clock.advance(READ_AGAIN)
  expect([await rowText(pane, 'plans'), await buttonsOf(pane)]).toEqual([expect.arrayContaining(['🔀 branch pushed', '   open its pull request']), ['It is merged']])
  expect(told(w)).toEqual({ state: 'pull request', isUnopened: true })
  await pressKey(pane, w, 'land-merged')
  expect(prompts(w).at(-1)).toBe(CLOSE_HERE('pull request, merged'))
})

test('landing by itself: why it did not land is the row\'s, and the plan has its buttons again', async ($, on) => {
  const w = await endsRun($, on)
  await lands($, w, 'The merge has a conflict.\n\nNot landed: main has a conflict in src/export.ts')
  const why = 'main has a conflict in src/export.ts'
  expect([told(w), claimOf(w), closes(w).length, w.notices.at(-1)]).toEqual([TO_MEND(why), null, 1, KEPT_SAID(why)])
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(READ_AGAIN)
  // The prompt that goes on holds the reason, which stands there once.
  expect((await cardText(pane, 'plans')).replace(/\s/g, '')).toContain(`🔔notlandedSay:Continue${D1}:${why}Landit`.replace(/\s/g, ''))
  expect(await headline(pane, 'plans')).toBe('not landed')
  expect(await buttonsOf(pane)).toEqual(expect.arrayContaining(['Merge', 'Pull request']))
})
for (const [name, given, why] of [
  ['an ask is not done', { report: HEADED(GAP_REPORT) }, 'ask 2 is not done'],
  ['nobody else has read the change', { report: GREEN.replace(/\*\*Reviewed:\*\* .*/, '**Reviewed:** nobody, the 312 lines are small and clear') }, 'no review on record'],
  ['a gate failed', { report: HEADED(RED_REPORT) }, 'the gate "Lint" failed'],
] as [string, Record<string, unknown>, string][]) {
  test(`landing by itself: ${name}: the notice that the run has finished says that the branch is kept, and how it goes on`, async ($, on) => {
    const w = await endsRun($, on, given)
    expect(w.notices).toEqual([`dforge auto run finished. ${KEPT_SAID(why)}`])
  })
}

for (const by of ['keep', 'merge']) {
  test(`landing by itself: a branch to be ${by === 'keep' ? 'kept' : 'merged'} is no news as the run ends`, async ($, on) => {
    const w = await endsRun($, on, { by })
    expect(w.notices).toEqual(['dforge auto run finished'])
  })
}

test("landing by itself: the prompt that goes on names a worktree's plan by its whole path (E3.165)", async ($, on) => {
  const w = await reportsThere($, on)
  await lands($, w, 'Not landed: main has a conflict in src/export.ts')
  expect(w.notices.at(-1)).toBe(KEPT_SAID('main has a conflict in src/export.ts', true, `${WORKTREE}/${D1}`))
})

for (const [name, copy, sent, why] of [
  ['with no remote the branch it was made from is the default one', { defaultBranch: null, remote: null }, 1, undefined],
  ['a remote whose default branch is not known here: the plan names its base (E3.461)', { defaultBranch: null }, 1, undefined],
] as [string, Record<string, unknown>, number, string | undefined][]) {
  test(`landing by itself: ${name}`, async ($, on) => {
    const w = await endsRun($, on, { act: w => (w.detect = detect(copy)) })
    expect([closes(w).length, told(w)]).toEqual([sent, why === undefined ? LANDING_VIEW : NOT_LANDED(why)])
  })
}

test("landing by itself: the landing line was changed to keep in the run: the run's end says why the branch stays, as its row does (A3.81)", async ($, on) => {
  const why = 'its landing line is not as you answered it'
  const w = await endsRun($, on, { act: w => put(w, D1, LANDS('keep'), NOW + 1001) })
  expect([closes(w), told(w), w.notices]).toEqual([[], NOT_LANDED(why), [`dforge auto run finished. ${KEPT_SAID(why, false)}`]])
})
for (const [name, report, view] of [
  ['an ask not done', HEADED(GAP_REPORT), { state: 'kept', why: 'ask 2 is not done' }],
  ['a failed gate', HEADED(RED_REPORT), { state: 'open', why: 'the gate "Lint" failed' }],
] as [string, string, { state: string; why: string }][]) {
  test(`landing by itself: ${name}, the landing line changed to keep in the run: the run's end says what keeps the branch (A3.81)`, async ($, on) => {
    const w = await endsRun($, on, { report, act: w => put(w, D1, LANDS('keep'), NOW + 1001) })
    expect([closes(w), told(w), w.notices]).toEqual([[], view, [`dforge auto run finished. ${KEPT_SAID(view.why)}`]])
  })
  test(`landing by itself: ${name}, on a branch that its owner keeps: the run's end says nothing of the branch (A3.81)`, async ($, on) => {
    const w = await endsRun($, on, { by: 'keep', report })
    expect([closes(w), told(w), w.notices]).toEqual([[], view, ['dforge auto run finished']])
  })
}
test("landing by itself: with no answer of the owner's kept nothing is sent, and the notice of the run's end says why", async ($, on) => {
  const w = await endsRun($, on, { act: w => delete w.files[landingAt()] })
  expect([closes(w), landingRecord(w)]).toEqual([[], null])
  expect(w.notices).toEqual([`dforge auto run finished. ${KEPT_SAID('your answer on how it lands is not kept here', false)}`])
})

test('landing by itself: a command that Verify named as staying does not hold it, an agent that still works does', async ($, on) => {
  const w = await started($, on, { files: { [D1]: LANDS('merge', UNMARKED) }, tokens: 100_000 })
  branchIs(w)
  await says($, w, 'busy')
  await mainStep($)
  await starts($, w, DEV)
  await spawns($, w, 'a1', 'the last look')
  put(w, D1, LANDS('merge'), NOW + 1000)
  put(w, REPORT, GREEN, NOW + 1000)
  await heldTurn($, w, [DEV], 'Verified.\n\nStays: b2 — you use it', '')
  await w.clock.advance(SETTLE)
  expect([closes(w), told(w)]).toEqual([[], { state: 'waiting', why: 'the last look still runs' }])
  await ends($, w, 'a1')
  await w.clock.advance(60_000)
  expect([closes(w), told(w), w.killed]).toEqual([[OWN_CLOSE()], LANDING_VIEW, []])
})
/** A run that reports while its gate, named as staying, runs on over code that the report does not cover yet. */
async function reportsOverGate($: any, on: any, report = GREEN, refs: Partial<Branch> = LATER) {
  const w = await started($, on, { files: { [D1]: LANDS('merge', UNMARKED) }, tokens: 100_000 })
  const branch = branchIs(w, refs)
  await says($, w, 'busy')
  await mainStep($)
  await starts($, w, GATE)
  put(w, D1, LANDS('merge'), NOW + 1000)
  put(w, REPORT, report, NOW + 1000)
  await heldTurn($, w, [GATE], 'Verified.\n\nStays: b1 — I bring the report up to date from it', '')
  await w.clock.advance(SETTLE)
  return Object.assign(w, { branch })
}
const OVER_GATE = { state: 'waiting', why: `Run the gate still runs, and ${AFTER}` }
test('landing by itself: a report that does not cover its branch waits for the command that its session named as staying (E3.353)', async ($, on) => {
  const w = await reportsOverGate($, on)
  await w.clock.advance(3 * 60_000)
  expect([closes(w), told(w)]).toEqual([[], OVER_GATE])
  await taskEnds($, 'b1')
  await w.clock.advance(60_000)
  await wokenTurn($, w, 'The gate passed; the report covers the merge.')
  Object.assign(w.branch, { changed: [], unread: [] })
  await w.clock.advance(60_000)
  expect([closes(w), told(w)]).toEqual([[OWN_CLOSE()], LANDING_VIEW])
})
test('landing by itself: a report that still does not cover its branch once that command has ended keeps it (E3.353)', async ($, on) => {
  const w = await reportsOverGate($, on)
  await taskEnds($, 'b1')
  await wokenTurn($, w, 'The gate passed.')
  await w.clock.advance(3 * 60_000)
  expect([closes(w), told(w)]).toEqual([[], TO_MEND(AFTER)])
})
for (const [name, second, sent, view] of [
  ['passes', GREEN, [OWN_CLOSE()], LANDING_VIEW],
  ['fails', HEADED(RED_REPORT), [], { state: 'open', why: 'the gate "Lint" failed' }],
] as [string, string, string[], object][]) {
  test(`landing by itself: a gate that is open in the report and stays running is waited for, and then ${name} (E3.353)`, async ($, on) => {
    const running = GREEN.replace('| Lint | npm run lint | pass |', '| Lint | npm run lint | still running |')
    const w = await reportsOverGate($, on, running, {})
    expect([closes(w), told(w)?.state]).toEqual([[], 'waiting'])
    await taskEnds($, 'b1')
    put(w, REPORT, second, NOW + 2000)
    await wokenTurn($, w, 'The gate has ended.')
    await w.clock.advance(second === GREEN ? 60_000 : 3 * 60_000)
    expect([closes(w), told(w)]).toEqual([sent, view])
  })
}
for (const [name, reason, answer] of [
  ['says none of the four lines', 'answer', 'All done here.'],
  ["says Landed without the plan's line", 'answer', 'Landed: def5678'],
  ['fails', 'error', ''],
] as const) {
  test(`landing by itself: a turn that ${name} is asked once how it ended, then counts as not landed`, async ($, on) => {
    const w = await endsRun($, on)
    await lands($, w, answer, () => {}, reason)
    await w.clock.advance(60_000)
    expect([prompts(w).at(-1)?.startsWith(ASKS), told(w), claimOf(w)?.session]).toEqual([true, { state: 'asked', by: 'merge', into: 'main' }, w.sessionId])
    const sent = prompts(w).length
    await lands($, w, answer, () => {}, reason)
    await w.clock.advance(60_000)
    expect([prompts(w).length, told(w), claimOf(w)]).toEqual([sent, NOT_LANDED('its session did not say how it ended'), null])
  })
}

test('landing by itself: asked how it ended, a session that finishes it has landed it', async ($, on) => {
  const w = await endsRun($, on)
  await lands($, w, 'Merged.')
  await lands($, w, 'Landed: def5678', () => putLanded(w))
  expect(told(w).state).toBe('landed')
})

test('landing by itself: a prompt that went in and began no turn is asked about after two looks, and then given up', async ($, on) => {
  const w = await endsRun($, on)
  await w.clock.advance(60_000)
  expect(prompts(w).length).toBe(2)
  await w.clock.advance(60_000 + SETTLE)
  expect([prompts(w).at(-1)?.startsWith(ASKS), told(w).state]).toEqual([true, 'asked'])
  await w.clock.advance(3 * 60_000)
  expect(told(w)).toEqual(NOT_LANDED('its session did not say how it ended'))
})

test("landing by itself: the owner's Escape ends it", async ($, on) => {
  const w = await endsRun($, on)
  await lands($, w, '', () => {}, 'aborted')
  expect([told(w), prompts(w).length]).toEqual([NOT_LANDED('its turn was interrupted'), 2])
})

test('landing by itself: a prompt that does not go in lands nothing, and does not wait in the input', async ($, on) => {
  const w = await endsRun($, on, { act: w => (w.dropPrompts = true) })
  expect([told(w), w.draft]).toEqual([NOT_LANDED('the prompt did not go in'), ''])
})

test('landing by itself: gates that run in the background are no end: the claim stays and the turn they wake says how it ended', async ($, on) => {
  const w = await endsRun($, on)
  await says($, w, 'busy')
  await mainStep($)
  await stopsWith($, [{ id: 'b1', type: 'shell', status: 'running', description: 'the gates' }], 'The gates run.')
  await turnEnd($, { ...TURN, answer: 'The gates run.' })
  await says($, w, 'idle')
  await w.clock.advance(5 * 60_000)
  expect([prompts(w).length, told(w), claimOf(w)?.session]).toEqual([2, LANDING_VIEW, w.sessionId])
  await lands($, w, 'Landed: def5678', () => putLanded(w))
  expect(told(w).state).toBe('landed')
})

test('landing by itself: past three quarters of the budget the conversation is cleared first', async ($, on) => {
  // What this session said of a run in the background goes with the clear, and is said again after it.
  const stopped = 'The auto run of "Print" stopped: phase 3 was cut three times. Go on: claude attach 5f3a9c1e, then /dforge:cockpit run'
  const w = await started($, on, { files: { [D1]: LANDS('merge', UNMARKED) }, tokens: 100_000, detect: detect({ mainRoot: '/repo' }) })
  branchIs(w)
  await says($, w, 'busy')
  makesWorktree(w)
  const plan = 'docs/dforge/work/2026-12-11-print/plan.md'
  put(w, `${STATE}/background.json`, keptText({ 'print-00000000': { plan, title: 'Print', worktree: WORKTREE, id: '5f3a9c1e', profile: null, by: w.sessionId, at: NOW - 600_000, told: 'begun' } }), NOW)
  setRuns(w, { '/repo': record(w), [WORKTREE]: { ...RUN, plan, owner: 'bg', stampedAt: w.clock.now(), state: 'stopped', kind: 'session', reason: 'phase 3 was cut three times', at: w.clock.now(), sessions: [{ id: 'bg', startedAt: NOW - 599_000 }] } })
  await w.clock.advance(10_000)
  expect(w.logs).toEqual([stopped])
  await turn($, w, 'Verified.', 'answer', () => {
    put(w, D1, LANDS('merge'), NOW + 1000)
    put(w, REPORT, GREEN, NOW + 1000)
    w.tokens = 400_000
  })
  await w.clock.advance(SETTLE)
  expect([w.clears, closes(w), told(w)]).toEqual([2, [OWN_CLOSE()], LANDING_VIEW])
  expect(w.logs.filter(line => line === stopped).length).toBe(2)
  await lands($, w, 'Landed: def5678', () => putLanded(w))
  expect(told(w).state).toBe('landed')
})

for (const [name, answer, act] of [
  ['lands', 'Landed: def5678', (w: World) => putLanded(w)],
  ['does not land', 'Not landed: main has a conflict in a.ts', () => {}],
] as [string, string, (w: World) => void][]) {
  test(`landing by itself: the plan kept to follow the run starts only once its landing has ended, also when it ${name}`, async ($, on) => {
    const w = await started($, on, { files: { [D1]: LANDS('merge', UNMARKED), [SECOND]: PLAN_TEXT.replace('# Export orders to CSV', '# Other plan').replace(/ \(done\)/g, '') }, tokens: 100_000 })
    setRuns(w, { '/repo': { ...record(w), then: SECOND } })
    branchIs(w)
    await turn($, w, 'Verified.', 'answer', () => {
      put(w, D1, LANDS('merge'), NOW + 1000)
      put(w, REPORT, GREEN, NOW + 1000)
    })
    await w.clock.advance(SETTLE)
    await says($, w, 'busy')
    await mainStep($)
    await w.clock.advance(5 * 60_000)
    expect([closes(w).length, w.clears, record(w).then, record(w).state]).toEqual([1, 1, SECOND, 'finished'])
    await lands($, w, answer, () => act(w))
    await w.clock.advance(SETTLE)
    expect([record(w).plan, record(w).state, w.clears]).toEqual([SECOND, 'running', 2])
    expect(w.logs).toContain(`the landing has ended; the auto run of ${SECOND}, kept to follow it, starts.`)
  })
}

test("landing by itself: nothing the landing's session writes is an answer of the owner's, and an approved step that is used up stays refused", async ($, on) => {
  const approved = (text: string) => ASKED_FOR(text, '## Approvals\n\n1. `rm -rf data/exports/2024`: the old exports; at most 2,310 files — approved\n')
  const w = await started($, on, { files: { [D1]: approved(LANDS('merge', UNMARKED)) }, tokens: 100_000, shellAnswer: DONE })
  branchIs(w)
  await says($, w, 'busy')
  await mainStep($)
  expect((await rm($)).deny).toBe(undefined)
  put(w, D1, approved(LANDS('merge')), NOW + 1000)
  put(w, REPORT, GREEN, NOW + 1000)
  await turnEnd($, { ...TURN, answer: 'Verified.' })
  await says($, w, 'idle')
  await w.clock.advance(3 * SETTLE)
  expect(closes(w)).toEqual([OWN_CLOSE()])
  await says($, w, 'busy')
  await mainStep($)
  const before = landingRecord(w)
  await writesPlan($, w, approved(LANDS('pull request')).replace('at most 2,310 files', 'at most 9,999 files'))
  expect([landingRecord(w).landsBy, landingRecord(w).approvals]).toEqual([before.landsBy, before.approvals])
  put(w, D1, approved(LANDS('merge')), NOW + 1100)
  expect((await rm($)).deny).toContain('is used up')
})

test('landing by itself: a session that died in between leaves the buttons once its stamp is ten minutes old', async ($, on) => {
  const { w, pane } = await landsHere($, on, { [D1]: LANDS('merge'), [REPORT]: GREEN })
  putLanding(w, { landing: { ...LANDING_VIEW, at: w.clock.now() } })
  await w.clock.advance(READ_AGAIN)
  expect([await buttonsOf(pane), await cardText(pane, 'plans')]).toEqual([['Stop'], expect.stringContaining('🔀 landing merge into main')])
  putLanding(w, { landing: { ...LANDING_VIEW, at: w.clock.now() - 11 * 60_000 } })
  await w.clock.advance(READ_AGAIN)
  expect([await buttonsOf(pane), await cardText(pane, 'plans')]).toEqual([['Merge', 'Pull request'], expect.stringContaining('🔔 not landed its session ended in the middle of it')])
})

test('landing by itself: a landing that lasts is stamped each minute; a clear or the end of its session says at once that it did not land', async ($, on) => {
  const w = await endsRun($, on)
  await says($, w, 'busy')
  await mainStep($)
  await w.clock.advance(20 * 60_000)
  expect(w.clock.now() - landingRecord(w).landing.at).toBeLessThanOrEqual(60_000)
  expect(w.clock.now() - claimOf(w).at).toBeLessThanOrEqual(60_000)
  await stopsWith($, [{ id: 'b1', type: 'shell', status: 'running', description: 'the gates' }], 'The gates run.')
  await turnEnd($, { ...TURN, answer: 'The gates run.' })
  await says($, w, 'idle')
  await w.clock.advance(SETTLE)
  await $.command.run({ command: 'clear' } as any)
  await w.clock.advance(SETTLE)
  expect([told(w), claimOf(w)]).toEqual([NOT_LANDED('its conversation was left'), null])
})

const AT_PROMPT = { state: 'waiting', why: 'a permission prompt is open', promptAt: expect.any(Number) }
for (const [name, given, view] of [
  ['as it lands', {}, LANDING_VIEW],
  ['as it brings the branch up to date', { refs: { lacks: ['refs/heads/main'] } }, { state: 'moved', by: 'merge', into: 'main' }],
] as [string, Parameters<typeof endsRun>[2], object][]) {
  test(`landing by itself: its session stands at a permission prompt ${name}: every pane says so, and after a minute its owner is told, once`, async ($, on) => {
    const w = await endsRun($, on, given)
    await says($, w, 'busy')
    await mainStep($)
    expect(told(w)).toEqual(view)
    await says($, w, 'waiting', 'permission prompt')
    const { promptAt } = told(w)
    expect([told(w), w.notices]).toEqual([AT_PROMPT, ['dforge auto run finished']])
    await w.clock.advance(60_000)
    expect([told(w), w.notices.slice(1)]).toEqual([AT_PROMPT, [`"${CSV}" waits to land: a permission prompt is open.`]])
    await w.clock.advance(5 * 60_000)
    expect(w.clock.now() - landingRecord(w).landing.at).toBeLessThanOrEqual(60_000)
    // The stamp of each minute makes no other prompt of it.
    expect(told(w).promptAt).toBe(promptAt)
    await says($, w, 'busy')
    await w.clock.advance(60_000)
    expect([told(w), w.notices.length]).toEqual([view, 2])
  })
}

test('landing by itself: a permission prompt that is answered within the minute is told to nobody; nor is one of a turn that is not the landing\'s', async ($, on) => {
  const w = await endsRun($, on, { act: w => claimsIt(w) })
  await says($, w, 'waiting', 'permission prompt')
  await w.clock.advance(61_000)
  expect(told(w)).toEqual({ state: 'waiting', why: 'a dialog is open: answer it first' })
  await says($, w, 'idle')
  delete w.files[MERGE_CLAIM]
  await w.clock.advance(60_000)
  await says($, w, 'busy')
  await mainStep($)
  await says($, w, 'waiting', 'permission prompt')
  await w.clock.advance(30_000)
  await says($, w, 'busy')
  await w.clock.advance(60_000)
  expect([closes(w).length, told(w), w.notices]).toEqual([1, LANDING_VIEW, ['dforge auto run finished']])
  await lands($, w, 'Landed: 1a2b3c4', () => putLanded(w))
  expect([told(w).state, w.notices.at(-1)]).toEqual(['landed', MERGED_SAID])
})

test('landing by itself: a session that ends while it waits says so', async ($, on) => {
  const w = await endsRun($, on, { draft: 'and then' })
  await $.session.end({ reason: 'other', sessionId: w.sessionId, resume: { id: w.sessionId } })
  expect(told(w)).toEqual(NOT_LANDED('its session was closed'))
})

// ---- What the owner's word ends: the landing, the plan kept to follow it, a pick that has not begun ----

const NO_LONGER = ` ${SECOND} no longer follows it.`
const WAITS_TOO = ` "Other plan" does not start by itself now: /dforge:cockpit run ${SECOND} starts it.`
const NONE_ON = 'No auto run and no landing is on here.'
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
  ['before its landing begins', 'onWritten', undefined, 'Not stopped: it has finished.'],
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
      if (name === 'Escape') expect(w.logs).toEqual([`${pick === 'Background' ? 'Background session' : 'New worktree'} not started: you interrupted the turn that makes its worktree.`])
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
  expect([closes(w), record(w).plan, told(w).state, told(w).why]).toEqual([[], SECOND, 'not landed', 'the auto run of "Other plan" is on. Stop it first'])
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
  expect((await listRows(pane)).filter(row => /^\[x\]|^×/.test(row))).toEqual(['[x] 1 the store key · only yours', NOT_ALONE])
  // The small plan on that branch shares it.
  await pickItem(pane, w, SMALL, 4)
  expect((await listRows(pane)).filter(row => /^\[x\]|^×/.test(row))).toEqual(['[x] 1 the store key · only yours', '[x] 4 the last label · not done'])
  put(w, SECOND, ON('main', BUILT_OTHER), NOW + 5)
  await pressKey(pane, w, 'deferred-plan')
  expect(await cardText(pane, 'plans')).toContain('× Not planned: this checkout has a build in hand: "Other plan".')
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
    expect((await listRows(pane)).filter(row => /^\[x\]|^×/.test(row))).toEqual(['[x] 3 the last price · not done', "× Another checkout's items are planned apart."])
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
  await refused('this session is still working.')
  await turnEnd($, TURN)
  await says($, w, 'idle')
  w.draft = 'half a thought'
  await refused('the input holds text you have not sent.')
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
