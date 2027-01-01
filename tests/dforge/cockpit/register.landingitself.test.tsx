import { expect, test } from 'claude-code/testing'
import type { World, Given, Branch } from './register.fixture'
import {
  HOME, TIP, CLEAN, askText, inWorktree, recordAt, NOW, FOLDER, PLAN_TEXT, FINISHED_REPORT, BUILT, UNMARKED, OTHER, D1, REPORT, SECOND, detect, TURN, turnEnd,
  CSV, mainStep, READY, record, prompts, SETTLE, runSession, says, turn, builds, started, answered, asked, RUN, paneOf, WORKTREE, ON, HERE, put, changes, edits,
  uncommitted, WT_MAIN, placedAt, claimOf, pressKey, BUILT_OTHER, LANDS, GAP_REPORT, RED_REPORT, putLanding, CLOSE_HERE, READ_AGAIN, ASKED_FOR, ITEMS,
  ITEM_FILE, HEADED, GREEN, OWN_CLOSE, PR_CLOSE, closes, told, NOT_LANDED, LANDING_VIEW, branchIs, endsRun, lands, putLanded, LINT_ON_CI, ON_CI_GATE, TO_MEND,
  KEPT_SAID, MERGED_SAID, PHONE, reportsThere, UP, setRuns, DEAD, runsBy, OWNERS_COMMITS, ALONG, AFTER, SWEPT,
  CAN_START, NEXT_PIECE, NEXT_PLAN, NEXT_TEXT, PARTS_DESIGN, PR_OPEN, landingAt, landingRecord, landsPart, putParts,
} from './register.fixture'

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
for (const [name, given, why, isMendable = false, next] of [
  ['the landing line was changed in the run', { act: (w: World) => put(w, D1, LANDS('pull request'), NOW + 1001) }, 'its landing line is not as you answered it', false, 'Read it in the plan, then press Merge or Pull request.'],
  ['an answer was changed in the run', { act: (w: World) => put(w, D1, ASKED_FOR(LANDS('merge'), '## Approvals\n\n1. `npm run purge`: the cache; at most 1 GB — approved\n'), NOW + 1001) }, 'line 1 of its Approvals is not as you answered it', false, 'Read it in the plan, then press Merge or Pull request.'],
  ['an ask was made smaller in the run', { act: (w: World) => put(w, D1, LANDS('merge').replace('Keep the column order of the table', 'Keep the columns'), NOW + 1001) }, 'its asks are not as you approved them', false, 'Read them in the plan, then press Merge or Pull request.'],
  ['the report names no commit', { report: FINISHED_REPORT }, 'its report names no commit', true],
  ['the report has words in its place', { report: HEADED(FINISHED_REPORT, 'see the last commit of the branch') }, 'its report names no commit', true],
  ['code was committed after the report', { refs: { tip: 'cccc0000', changed: [`${FOLDER}/x.md`, 'src/export.ts'], unread: ['bbbb000', 'aaaa000'] } }, AFTER, true],
  ['code was committed after the report, and git cannot name it', { refs: { tip: 'cccc0000', changed: ['src/export.ts'], unread: null } }, 'its report does not cover all that its branch has', true],
  ['the branch is gone', { refs: { tip: '' } }, `git finds no commit of its branch ${HERE}`, true],
  ['code was committed after its review', { refs: { unread: ['cccc000', 'dddd000'] } }, 'its review did not read cccc000, dddd000', true],
  ['much code was committed after its review', { refs: { unread: ['a1', 'b2', 'c3', 'd4', 'e5'] } }, 'its review did not read a1, b2, c3, and 2 more', true],
  ['git does not know the commit its review names', { refs: { unread: null } }, 'git cannot say what came after b0b1b2b3, which its review names', true],
  ["the branch was made from another plan's", { act: (w: World) => put(w, D1, LANDS('merge').replace('**From:** main', '**From:** dforge/base'), NOW + 1001) }, 'its branch was made from dforge/base, not from main', false, 'Press Merge or Pull request to land it all the same.'],
  ['the checkout is on another branch', { act: (w: World) => (w.detect = detect({ branch: 'main' })) }, `this checkout is on main, not on ${HERE}`, false, 'Press Merge or Pull request: that goes to the branch first.'],
  ['another plan that is approved is still to be built on its branch', { act: (w: World) => put(w, SECOND, ON(HERE, PLAN_TEXT.replace('# Export orders to CSV', '# Other plan').replace(/ \(done\)/g, '')), NOW + 5) }, '"Other plan" is approved and still to be built on its branch', false, 'Press Merge or Pull request to land it all the same, or build or close that one first.'],
  ['another build is in hand here', { act: (w: World) => put(w, SECOND, ON(HERE, BUILT_OTHER), NOW + 5) }, 'this checkout has a build in hand: "Other plan"', false, 'Finish or close it first, then press Merge or Pull request.'],
  ["its push would take commits of the owner's along that the remote lacks (F3.302)", { by: 'pull request', refs: { along: OWNERS_COMMITS } }, ALONG, false, 'Push that branch yourself, then press Merge or Pull request.'],
  ['git cannot say what its push would take along (F3.302)', { by: 'pull request', refs: { along: null } }, NOT_TOLD, false, 'Run git fetch, then press Merge or Pull request.'],
] as [string, Record<string, unknown>, string, boolean?, string?][]) {
  test(`landing by itself: ${name}: nothing is sent, and the row says why with the buttons`, async ($, on) => {
    const w = await endsRun($, on, given)
    expect([closes(w), told(w), w.clears]).toEqual([[], isMendable ? TO_MEND(why) : NOT_LANDED(why), 1])
    expect(w.notices.at(-1)).toBe(KEPT_SAID(why, isMendable, D1, next))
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
  expect(await answered($, `run ${D1}`)).toBe('Auto run not started: A run is on in another session. Let it end, or stop it with /dforge:cockpit stop.')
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

// ---- The parts of its design that can start now ----

const LANDED_ANSWER = 'Merged.\n\nLanded: def5678'

test('landing by itself: the line that says that it has landed names the part of its design that can start now, with the line that starts it (C3.498)', async ($, on) => {
  const w = await endsRun($, on)
  await lands($, w, LANDED_ANSWER, () => (putParts(w), landsPart(w)))
  expect([w.notices.at(-1), landingRecord(w).freed]).toEqual([`${MERGED_SAID} ${CAN_START}`, true])
})

for (const [name, given, act] of [
  ['waits for another part too', { needs: '1, 3' }],
  ['is not approved', { text: NEXT_TEXT.replace('**Approved:** 2026-12-11', '**Approved:** -') }],
  ['has a branch', { text: NEXT_TEXT.replace('**Approved:** 2026-12-11', '**Approved:** 2026-12-11\n**Branch:** dforge/terminal') }],
  ['has a phase begun', { text: NEXT_TEXT.replace('Phase 1: Only', 'Phase 1: Only (building from abc1234)') }],
  ['has a phase built', { text: `${NEXT_TEXT.replace('Phase 1: Only', 'Phase 1: Only (done)')}### Phase 2: Last\n` }],
  ['is closed', { text: NEXT_TEXT.replace('**Approved:** 2026-12-11', '**Approved:** 2026-12-11\n**Closed:** 2026-12-12 — given up') }],
  ['has landed', { text: NEXT_TEXT.replace('**Approved:** 2026-12-11', '**Approved:** 2026-12-11\n**Landed:** 2026-12-12 abc1234, from def5678') }],
  ['has a report', {}, w => put(w, `${NEXT_PIECE}/verify.md`, GAP_REPORT)],
  ['stands on a branch that lacks the commit', {}, w => {
    const before = w.onProc!
    w.onProc = argv => (argv.includes('--is-ancestor') && argv.at(-1) === `refs/heads/${HERE}` ? { exitCode: 1, stdout: '', stderr: '' } : before(argv))
  }],
  ['is in a design that cannot be read', {}, w => void delete w.files[`/repo/${PARTS_DESIGN}`]],
  ['has no plan where the landed one was made', {}, w => void delete w.files[`/repo/${NEXT_PLAN}`]],
] as [string, Parameters<typeof putParts>[1], ((w: World) => void)?][]) {
  test(`landing by itself: a part that ${name} is not said to start now (C3.500)`, async ($, on) => {
    const w = await endsRun($, on)
    await lands($, w, LANDED_ANSWER, () => (putParts(w, given), landsPart(w), act?.(w)))
    expect([w.notices.at(-1), landingRecord(w).freed]).toEqual([MERGED_SAID, undefined])
  })
}

test('landing by itself: a branch that did not land, or whose request is open, lets no part start (C3.498)', async ($, on) => {
  const w = await endsRun($, on, { by: 'pull request' })
  await lands($, w, 'Pull request: https://github.com/acme/orders/pull/7', () => (putParts(w), landsPart(w, { text: PR_OPEN(LANDS('pull request')) })))
  expect([told(w), [...w.logs, ...w.notices].filter(line => line.includes('can start now'))]).toEqual([{ state: 'pull request' }, []])
})

test('landing by itself: the part that the cockpit starts next by itself is not named (C3.500)', async ($, on) => {
  const w = await started($, on, { files: { [D1]: LANDS('merge', UNMARKED) }, tokens: 100_000 })
  putParts(w)
  setRuns(w, { '/repo': { ...record(w), then: NEXT_PLAN } })
  branchIs(w)
  await turn($, w, 'Verified.', 'answer', () => (put(w, D1, LANDS('merge'), NOW + 1000), put(w, REPORT, GREEN, NOW + 1000)))
  await w.clock.advance(SETTLE)
  await lands($, w, LANDED_ANSWER, () => landsPart(w))
  expect(w.notices.filter(line => line.startsWith(MERGED_SAID))).toEqual([MERGED_SAID])
})

test('landing by itself: a stop that came too late is answered with the part that can start too, and nothing says it again (C3.498)', async ($, on) => {
  const w = await endsRun($, on)
  await says($, w, 'busy')
  await mainStep($)
  putParts(w)
  landsPart(w)
  await turnEnd($, { ...TURN, answer: LANDED_ANSWER })
  await says($, w, 'idle')
  expect(await answered($, 'stop')).toBe(`Too late to stop the landing: ${MERGED_SAID} ${CAN_START}`)
  await w.clock.advance(60_000)
  expect([...w.logs, ...w.notices].filter(line => line.includes('can start now'))).toEqual([])
})

test('landing by itself: a background session, whose lines nobody reads, leaves the word on the next part to the one that started it (C3.498)', async ($, on) => {
  const w = await endsRun($, on, { env: { HOME, CLAUDE_CONFIG_DIR: '', CLAUDE_JOB_DIR: `${HOME}/.claude/jobs/5f3a9c1e` } })
  await lands($, w, LANDED_ANSWER, () => (putParts(w), landsPart(w)))
  expect([w.notices.at(-1), told(w).state, landingRecord(w).freed]).toEqual([MERGED_SAID, 'landed', undefined])
})

/** The plan's file is taken away in the moment between the run's end and its landing. */
const goesOnceFinished = (w: World) => {
  w.onWritten = () => void (record(w)?.state === 'finished' ? delete w.files[`/repo/${D1}`] : goesOnceFinished(w))
}
for (const [name, act, after, why, next] of [
  ['its plan is not there to read', goesOnceFinished, NOT_LANDED('its plan cannot be read'), 'its plan cannot be read', 'Look whether it is there and whole, then press Merge or Pull request.'],
  ['the disk refuses the file of its landing', (w: World) => (w.failWrite = landingAt()), {}, 'the cockpit could not carry it out', undefined],
] as [string, (w: World) => void, unknown, string, string?][]) {
  test(`landing by itself: one that cannot begin, for ${name}: the notice of the run's end says why, and what to do`, async ($, on) => {
    const w = await endsRun($, on, { act })
    expect([closes(w), told(w)]).toEqual([[], after])
    expect(w.notices).toEqual([`dforge auto run finished. ${KEPT_SAID(why, false, D1, next)}`])
  })
}
