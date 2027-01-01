import { expect, test } from 'claude-code/testing'
import { claimText, mergeClaimName, mergeTurnWords, closeWhereWords } from './claims.mjs'
import type { World, Branch } from './register.fixture'
import {
  HOME, CLEAN, makesWorktree, recordAt, NOW, PLAN_TEXT, FINISHED_REPORT, BUILT, UNMARKED, D1, REPORT, SECOND, detect, status, START, TURN, sessionStart,
  turnEnd, rowText, headline, DAY, passes, spawns, ends, CSV, mainStep, DONE, shell, ownerTypes, record, prompts, SETTLE, says, turn, picks, started, answered,
  asked, named, RUN, paneOf, WORKTREE, ON, HERE, put, buttonsOf, DEV, starts, stopsWith, heldTurn, reports, uncommitted, WT_MAIN, MAIN_COPY, placedAt,
  MERGE_CLAIM, THEIRS, cardText, claimOf, landing, pressKey, LANDS, HAS_LANDED, PR_OPEN, GAP_REPORT, RED_REPORT, CSV_PIECE, landingAt, landingRecord,
  putLanding, CLOSE_HERE, GO_THERE, READ_AGAIN, landsHere, ASKED_FOR, writesPlan, rm, HEADED, GREEN, BRING_UP, OWN_CLOSE, closes, told, NOT_LANDED,
  LANDING_VIEW, branchIs, clock, endsRun, lands, putLanded, TO_MEND, KEPT_SAID, MERGED_SAID, reportsThere, reportsFeat, FEAT, FROM_FEAT, claimsIt, UP, ASKS,
  setRuns, LAND, GATE, taskEnds, wokenTurn, CLOSED_FIRST, denied, OWNERS_COMMITS, ALONG, LATER, AFTER, SWEPT, STATE, STEP_OF, PR_CLOSE, UPDATED, closesHere,
  landsPart, putParts, runSession, saysCanStart,
} from './register.fixture'
import { keptText } from './kept.mjs'

// ---- What every Close is told of its branch ----

const RULES = 'Read `…/planning/worktree.md`, "Close it", first, and look before each step: a Close that broke off may have done a part.'
const PR_STEP = 'Its pull request is the step of that name in §3 of `…/verifying/landing.md`: push, open it, write its line into the plan.'
const ASK_FIRST = (...doubts: string[]) => `${RULES} The cockpit sees what the owner may not know: ${doubts.join('; ')}. Say so and ask them before you land anything.`
const UP_FIRST = 'main has commits that the branch lacks: first bring the branch up to date as §2 of `…/verifying/landing.md` says, its gates and its look at the files that both sides changed too; once the gates pass and the look finds nothing wrong land it in this same turn, else land nothing and say why.'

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
  expect([await cardText(pane, 'plans'), prompts(w), w.clears]).toEqual([expect.stringContaining('× Not landed: there is no remote to push its branch to. Press Merge, or add a remote.'), [], 0])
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

const WAITS_FOR_MAIN = (why: string) => `"${CSV}" waits to land: ${why}. It lands by itself once that has gone. The cockpit looks again each minute, for a day.`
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
  expect(w.logs.at(-1)).toBe(`"${CSV}" waits to land: session 7c1d0e2a is landing here. It lands by itself once that has gone. The cockpit looks again each minute, for 45 minutes.`)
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
  expect(w.notices).toEqual([`dforge auto run finished. ${KEPT_SAID('your answer on how it lands is not kept here', false, D1, 'Read it in the plan, then press Merge or Pull request.')}`])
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

// ---- The parts of its design that can start now ----

for (const [name, given, wait] of [
  ['Merge', {}, 0],
  ['a typed Close', { typed: CLOSE_HERE('merge') }, 0],
  ['"It is merged"', { by: 'pull request', key: 'land-merged', files: { [D1]: PR_OPEN(LANDS('pull request')) } }, 0],
  ["Merge, the pane's own look being first to see the Landed line", {}, 2 * READ_AGAIN],
] as [string, Parameters<typeof closesHere>[2], number][]) {
  test(`close: after ${name} the part of the design that can start now is said in a line of its own, once, a second Close or not (C3.498)`, async ($, on) => {
    const { w } = await closesHere($, on, { ...given, act: putParts })
    landsPart(w)
    await w.clock.advance(wait)
    expect(saysCanStart(w)).toBe(0)
    await turnEnd($, { ...TURN, answer: 'Merged.' })
    await says($, w, 'idle')
    await w.clock.advance(SETTLE)
    expect([saysCanStart(w), landingRecord(w).freed]).toEqual([1, true])
    await ownerTypes($, CLOSE_HERE('merge'))
    await turn($, w, 'It has landed already.')
    await w.clock.advance(2 * READ_AGAIN)
    expect(saysCanStart(w)).toBe(1)
  })
}

test('close: with the pane closed, and no file of the landing yet, the part that can start is said too; a Close that lands nothing says none (C3.498)', async ($, on) => {
  const w = await runSession($, on, { tokens: 100_000, detect: detect({ mainRoot: '/repo' }), files: { [D1]: LANDS('merge'), [REPORT]: GREEN } })
  branchIs(w)
  putParts(w)
  await ownerTypes($, CLOSE_HERE('merge'))
  await turn($, w, 'Not landed: a gate failed.')
  expect([saysCanStart(w), landingRecord(w)?.freed]).toEqual([0, undefined])
  await ownerTypes($, CLOSE_HERE('merge'))
  await turn($, w, 'Merged.', 'answer', () => landsPart(w))
  expect(saysCanStart(w)).toBe(1)
})
