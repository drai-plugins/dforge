import { expect, test } from 'claude-code/testing'
import { claimText, mergeClaimWords, mergeLostWords, mergeTakenWords, mergeTurnWords, moreTurnWords, closeWhereWords } from './claims.mjs'
import type { World } from './register.fixture'
import {
  norm, NOW, FOLDER, PLAN_TEXT, FINISHED_REPORT, UNMARKED, OTHER, D1, REPORT, SECOND, detect, status, actsOf, TURN, turnEnd, words, rowText, headline, opened,
  start, background, mainStep, MINUTE, ownerTypes, prompts, SETTLE, runSession, says, turn, answered, asked, owners, RUN, paneOf, BUILT_IN, WORKTREE, recordAt,
  makesWorktree, stands, picksWhere, WORK, PIECE, PIECE_PLAN, ON, put, buttonsOf, OLD_RUN, LIVE_THERE, stopsWith, uncommitted, presses, PR_OPEN, BUILT,
  CSV_PIECE, FEAT, FROM_FEAT, TREES, placedFeat, inFeat, landingFeat, WT_MAIN, inWorktree, wtRows, MAIN_COPY, WT_COPY, placedAt, LAND, MERGE_CLAIM, THEIRS,
  cardText, claimOf, closes, landing, pressKey, BUILT_OTHER, CHILD, RM_PIECE, RM_FOLDER, RM_BRANCH, RM_ASIDE, gits, gitSays, looseIn, removable, REMOVED,
  LANDED, PORCELAIN, signed, outThere, STEP_OF, setRuns, linked, pickedOf, runsFileOf, setPicked, setSizes, sizesOf, eachSecond, READ_AGAIN, landingRecord,
  putLanding,
} from './register.fixture'

for (const [name, branch, sign] of [['known by its old name', 'dforge/export-csv', ''], ["known by its plan's words alone", 'feat/csv', ', made for this plan']]) {
  test(`worktrees: a plan built on a new branch, ${name}, in the owner's own worktree lands in that checkout, whose base is out nowhere else (E3.464)`, async ($, on) => {
    const { w, pane } = await landingFeat($, on, FEAT, branch)
    put(w, `${FEAT}/${D1}`, FROM_FEAT(BUILT(PLAN_TEXT)).replace('**Branch:** dforge/export-csv', `**Branch:** ${branch}${sign}`).replace(/\*\*Worktree:.*\n/, ''), NOW + 9000)
    put(w, `${FEAT}/${REPORT}`, FINISHED_REPORT, NOW + 9000)
    w.onProc = argv => (argv.slice(-3).join(' ') === 'worktree list --porcelain' ? { exitCode: 0, stdout: TREES(branch).replace(/worktree \/repo\/.claude[^]*$/, ''), stderr: '' } : undefined)
    await w.clock.advance(READ_AGAIN)
    await pressKey(pane, w, 'land-merge')
    expect([w.sessionRoot, w.exits, prompts(w)]).toEqual([FEAT, [], [`Close ${FEAT}/${D1}: merge.`]])
  })
}

test("worktrees: a plan built on a new branch in the owner's own worktree lands in that checkout, pressed on its row in the main one too (E3.464)", async ($, on) => {
  const { w, pane } = await landingFeat($, on, '/repo', 'dforge/export-csv')
  put(w, `${FEAT}/${D1}`, FROM_FEAT(BUILT(PLAN_TEXT)).replace(/\*\*Worktree:.*\n/, ''), NOW + 9000)
  put(w, `${FEAT}/${REPORT}`, FINISHED_REPORT, NOW + 9000)
  for (const path of [D1, REPORT]) for (const at of ['/repo', WORKTREE]) delete w.files[`${at}/${path}`]
  w.onProc = argv => (argv.slice(-3).join(' ') === 'worktree list --porcelain' ? { exitCode: 0, stdout: TREES('dforge/export-csv').replace(/worktree \/repo\/.claude[^]*$/, ''), stderr: '' } : undefined)
  putLanding(w, { at: FEAT, branch: 'dforge/export-csv', landing: { state: 'not landed', why: 'one commit of feat/x would go along', at: w.clock.now() } })
  await w.clock.advance(READ_AGAIN)
  // Another build there is named by its place.
  put(w, `${FEAT}/${SECOND}`, ON('dforge/export-csv', BUILT_OTHER), NOW + 5)
  await pressKey(pane, w, `land-merge-${CSV_PIECE}`)
  expect([w.sessionRoot, prompts(w), await cardText(pane, 'plans')]).toEqual(['/repo', [], expect.stringContaining(`× Not landed: ${FEAT} has a build in hand: "Other plan". Finish or close it first, then press again.`)])
  delete w.files[`${FEAT}/${SECOND}`]
  await pressKey(pane, w, `land-merge-${CSV_PIECE}`)
  expect([w.sessionRoot, prompts(w)]).toEqual([FEAT, [`Close ${FEAT}/${D1}: merge.`]])
})

test("worktrees: It is merged of a request to the default branch, for a plan built on a new branch in the owner's own worktree, is closed and heard in the main checkout (E3.463)", async ($, on) => {
  const { w, pane } = await landingFeat($, on, FEAT, 'dforge/export-csv')
  w.exitTo = FEAT
  put(w, `${FEAT}/${D1}`, PR_OPEN(FROM_FEAT(BUILT(PLAN_TEXT))).replace('pull/7', 'pull/7 into main').replace(/\*\*Worktree:.*\n/, ''), NOW + 9000)
  put(w, `${FEAT}/${REPORT}`, FINISHED_REPORT, NOW + 9000)
  w.onProc = argv => (argv.slice(-3).join(' ') === 'worktree list --porcelain' ? { exitCode: 0, stdout: TREES('dforge/export-csv').replace(/worktree \/repo\/.claude[^]*$/, ''), stderr: '' } : undefined)
  await w.clock.advance(READ_AGAIN)
  await pressKey(pane, w, 'land-merged')
  expect([w.sessionRoot, prompts(w)]).toEqual(['/repo', [`Close ${FEAT}/${D1}: pull request, merged.`]])
  await mainStep($)
  expect(w.said().some(one => one.startsWith(closeWhereWords('/repo')) && one.includes('--is-ancestor dforge/export-csv main'))).toBe(true)
})

// With the old name nothing else is to be read; a parent with a standard one that has landed took its record along.
for (const [name, from, line] of [
  ['which has the old name', 'dforge/p1', ''],
  ['which is deleted, its record with it', 'feat/parent', '**Stacked on:** p1, feat/parent; lands after it'],
] as [string, string, string][]) {
  test(`worktrees: a part stacked on another's branch, ${name}, lands where that one does, and its owner is still asked (E3.468)`, async ($, on) => {
    const { w, pane } = await landingFeat($, on, WORKTREE)
    put(w, '/repo/.git/worktrees/feat/gitdir', `${FEAT}/.git\n`)
    put(w, `${FEAT}/${WORK}/p1/plan.md`, FROM_FEAT(BUILT(PLAN_TEXT)), NOW + 1)
    for (const at of [FEAT, WORKTREE]) put(w, `${at}/${D1}`, FROM_FEAT(BUILT(PLAN_TEXT)).replace('**From:** feat/x at abc1234', `**From:** ${from} at abc1234${line === '' ? '' : `\n${line}`}`), NOW + 9000)
    await w.clock.advance(READ_AGAIN)
    await pressKey(pane, w, 'land-merge')
    expect([w.sessionRoot, prompts(w)]).toEqual([FEAT, [LAND('merge') + STEP_OF('home')]])
    await mainStep($)
    expect(w.said().some(one => one.includes(`its branch was made from ${from}, not from feat/x`))).toBe(true)
    expect(await cardText(pane, 'plans')).toContain('into feat/x')
  })
}

for (const [name, line, onRemote, root] of [
  ['went to the default branch, by its own line', ' into main', true, '/repo'],
  ['went to the default branch, which its line does not say', '', false, '/repo'],
  ['went to its base', '', true, FEAT],
] as [string, string, boolean, string][]) {
  test(`worktrees: It is merged of a request that ${name}, goes to the checkout that has that branch out (E3.463)`, async ($, on) => {
    const { w, pane } = await landingFeat($, on, WORKTREE)
    const git = w.onProc!
    w.onProc = argv => (argv.includes('for-each-ref') && argv.includes('refs/remotes/origin/feat/x') ? { exitCode: 0, stdout: onRemote ? 'refs/remotes/origin/feat/x\n' : '', stderr: '' } : git(argv))
    for (const at of [FEAT, WORKTREE]) put(w, `${at}/${D1}`, PR_OPEN(FROM_FEAT(BUILT(PLAN_TEXT))).replace('pull/7', `pull/7${line}`), NOW + 9000)
    await w.clock.advance(READ_AGAIN)
    await pressKey(pane, w, 'land-merged')
    expect([w.sessionRoot, prompts(w)]).toEqual([root, [LAND('pull request, merged') + (root === FEAT ? STEP_OF('home') : '')]])
    // And its Close is heard there.
    await mainStep($)
    expect(w.said().some(one => one.includes(closeWhereWords(root, root === '/repo')))).toBe(true)
  })
}

test('worktrees: It is merged is heard in the main checkout by the session that opened the request from where the plan was built, for one that went to the default branch (E3.463, E3.489)', async ($, on) => {
  const { w, pane } = await landingFeat($, on, WORKTREE)
  const git = w.onProc!
  w.onProc = argv => (argv.includes('for-each-ref') && argv.includes('refs/remotes/origin/feat/x') ? { exitCode: 0, stdout: '', stderr: '' } : git(argv))
  await w.clock.advance(READ_AGAIN)
  await pressKey(pane, w, 'land-pr')
  expect(prompts(w)).toEqual([LAND('pull request, before the push') + STEP_OF('request')])
  await mainStep($)
  put(w, `${WORKTREE}/${D1}`, PR_OPEN(FROM_FEAT(BUILT(PLAN_TEXT))).replace('pull/7', 'pull/7 into main'), NOW + 9000)
  await turn($, w, 'Pull request: https://github.com/acme/orders/pull/7')
  await w.clock.advance(READ_AGAIN)
  await pressKey(pane, w, 'land-merged')
  expect([w.sessionRoot, prompts(w).at(-1)]).toEqual(['/repo', LAND('pull request, merged')])
  await mainStep($)
  expect(w.said().some(one => one.includes(closeWhereWords('/repo', true)))).toBe(true)
})

for (const [name, branch, root] of [["it lands in the owner's worktree", 'feat/x', FEAT], ['with its base out nowhere it is refused', 'fix/tax', '/repo']] as [string, string, string][]) test(`worktrees: an older copy in the main checkout does not hide where a plan is built: ${name} (E3.464)`, async ($, on) => {
  const { w, pane } = await landingFeat($, on, '/repo', branch)
  put(w, D1, UNMARKED, NOW + 1)
  // A worktree of another piece, made from there since, has the older copy too, and git names it first.
  const OTHERS = '/repo/.claude/worktrees/prices'
  put(w, `${OTHERS}/${D1}`, UNMARKED, NOW + 1)
  const trees = w.onProc
  w.onProc = (argv, ...rest) => {
    const ran: any = trees?.(argv, ...rest)
    return argv.slice(-3).join(' ') === 'worktree list --porcelain' && ran ? { ...ran, stdout: ran.stdout.replace('worktree /feat', `worktree ${OTHERS}\nHEAD ${'c'.repeat(40)}\nbranch refs/heads/dforge/prices\n\nworktree /feat`) } : ran
  }
  put(w, SECOND, ON('main', BUILT_OTHER), NOW + 9000)
  // Past the half minute that Git's list of the worktrees is kept.
  await w.clock.advance(8 * READ_AGAIN)
  delete w.files[`/repo/${SECOND}`]
  expect(landingRecord(w).worktree).toBe(BUILT_IN)
  await pressKey(pane, w, `land-merge-${CSV_PIECE}`)
  expect([w.sessionRoot, prompts(w)]).toEqual([root, root === FEAT ? [LAND('merge') + STEP_OF('home')] : []])
})

test("worktrees: New worktree picked in a worktree of the owner's moves the session into the new one (E3.464)", async ($, on) => {
  const w = await runSession($, on)
  w.onEnter = () => (w.sessionRoot = w.enters.at(-1)!)
  inFeat(w)
  for (const root of [FEAT, WORKTREE]) w.files[`${root}/${D1}`] = { text: FROM_FEAT(UNMARKED), mtimeMs: NOW + 50 }
  // An older copy that the main checkout has says nothing of where it is built.
  put(w, D1, UNMARKED, NOW + 40)
  placedFeat(w, FEAT)
  await picksWhere($, w, 'Auto run', 'New worktree')
  expect(await stopsWith($, [], 'Made.')).toContain(`this session now stands in ${WORKTREE}`)
  expect([w.enters, w.sessionRoot]).toEqual([[WORKTREE], WORKTREE])
})

test('worktrees: Merge in a worktree this session entered leaves it by ExitWorktree alone', async ($, on) => {
  const { w, pane } = await landing($, on, WORKTREE)
  w.exitAnswer = { result: { restoredCwd: '/repo' } }
  await pressKey(pane, w, 'land-merge')
  expect([w.exits, w.cds, prompts(w)]).toEqual([['keep'], [], [LAND('merge')]])
})

test('worktrees: a failed Leave refuses the Merge and clears nothing', async ($, on) => {
  const { w, pane } = await landing($, on, WORKTREE, { tokens: 400_000 })
  w.cdRefusal = 'the folder is not trusted'
  await pressKey(pane, w, 'land-merge')
  expect([w.clears, prompts(w), w.sessionRoot]).toEqual([0, [], WORKTREE])
  expect(await cardText(pane, 'plans')).toContain('× Not landed: /cd was refused: the folder is not trusted.')
})

test('worktrees: Leave goes by ExitWorktree, after its no-op by /cd, and the cockpit draws the main checkout', async ($, on) => {
  const { w, pane } = await landing($, on, WORKTREE)
  expect(await cardText(pane, 'repo')).toContain('🌳 worktree export-csv 📁 ')
  await pressKey(pane, w, 'leave')
  expect([w.exits, w.cds, w.sessionRoot]).toEqual([['keep'], ['/repo'], '/repo'])
  expect([...w.logs, ...w.toasts].filter(text => /EnterWorktree/.test(text))).toEqual([])
  await w.clock.advance(5000)
  expect(await buttonsOf(pane, 'repo-row-')).toEqual(['Copy'])
})

test('worktrees: Leave in a worktree this session entered goes by ExitWorktree alone', async ($, on) => {
  const { w, pane } = await landing($, on, WORKTREE)
  w.exitAnswer = { result: { restoredCwd: '/repo' } }
  await pressKey(pane, w, 'leave')
  expect([w.exits, w.cds, w.sessionRoot]).toEqual([['keep'], [], '/repo'])
})

/** Where the mod put the ring, in order. The kit of Claude Code 2.1.345 raises no ui.focus of a plugin's own: nothing is heard there, not even one as old as the button. */
const ringsOf = (w: World) => w.calls.filter(one => one.startsWith('focus ')).map(one => one.slice('focus '.length))
/** The buttons that were not drawn in the moment the mod put the ring on them: the host loses it again. */
const undrawn = (w: World, pane: any) => {
  const missing: string[] = []
  w.atRing = async key => void ((await pane.find({ key })) === undefined && missing.push(key))
  return missing
}

test("worktrees: once the session has left, Repo stands with the main checkout's name while Git reads it, and the ring on its title, for Leave is gone; a refused one moves nothing", async ($, on) => {
  const { w, pane } = await landing($, on, WORKTREE)
  w.draft = 'half a thought'
  await pressKey(pane, w, 'leave')
  w.draft = ''
  // Git has yet to say what is changed in the main checkout.
  let release = () => {}
  const held = new Promise<void>(done => (release = done))
  Object.defineProperty(w, 'hold', { get: () => (w.sessionRoot === '/repo' && w.calls.at(-1) === 'vcs.status' ? held : null) })
  const missing = undrawn(w, pane)
  await pressKey(pane, w, 'leave')
  expect([w.sessionRoot, await headline(pane, 'repo')]).toEqual(['/repo', 'reading'])
  release()
  await w.clock.advance(0)
  expect(await cardText(pane, 'repo')).toContain('🌿 main ')
  const rings = ringsOf(w)
  // One that is as old as the buttons says whether this kit hears a ring at all.
  await pressKey(pane, w, 'pane-settings')
  await pressKey(pane, w, 'options-reset')
  if (ringsOf(w).length === 0) return
  expect([rings, missing]).toEqual([['repo-title'], []])
})

test('worktrees: Leave is refused as Resume is, and a refused /cd shows its words', async ($, on) => {
  const { w, pane } = await landing($, on, WORKTREE)
  w.draft = 'half a thought'
  await pressKey(pane, w, 'leave')
  expect([w.exits, w.cds]).toEqual([[], []])
  expect(await cardText(pane, 'repo')).toContain('× Not left: the input holds text you have not sent. Send or clear it, then press again.')
  w.draft = ''
  w.cdRefusal = 'the folder is not trusted'
  await pressKey(pane, w, 'leave')
  expect([w.cds, w.sessionRoot]).toEqual([['/repo'], WORKTREE])
  expect(await cardText(pane, 'repo')).toContain('× Not left: /cd was refused: the folder is not trusted.')
  expect(await cardText(pane, 'repo')).not.toContain('the input holds')
})
test('worktrees: Leave beside a landing that is being sent says so, and stays', async ($, on) => {
  const { w, pane } = await landing($, on, WORKTREE)
  let answer = () => {}
  w.files[MERGE_CLAIM] = { text: claimText('s1', w.clock.now()), mtimeMs: w.clock.now() }
  w.holdRead = path => (path === MERGE_CLAIM ? new Promise(resolve => (answer = resolve)) : undefined)
  const merge = pane.press({ key: 'land-merge' })
  await w.clock.advance(0)
  await pressKey(pane, w, 'leave')
  expect([w.exits, w.sessionRoot]).toEqual([[], WORKTREE])
  expect(await cardText(pane, 'repo')).toContain('× Not left: a prompt is being sent. Press again in a moment.')
  w.holdRead = null
  answer()
  await merge
  await w.clock.advance(0)
  expect(closes(w)).toEqual([LAND('merge')])
})
for (const [name, words, act] of [
  ['off the default branch', 'the main checkout is on feat/export-csv, not main. Switch it to main, then press again.', (w: World) => placedAt(w, WORKTREE, detect({ mainRoot: '/repo' }))],
  ['off main with no remote, and no From line to say more', 'the main checkout is on feature/x, not main or master. Switch it to main or master, then press again.', (w: World) => placedAt(w, WORKTREE, detect({ mainRoot: '/repo', branch: 'feature/x', remote: null, defaultBranch: null }))],
  ["off the branch of the plan's From line, where the remote names no default branch", 'the main checkout is on main, not trunk. Switch it to trunk, then press again.', (w: World) => {
    w.files[`${WORKTREE}/${D1}`] = { text: WT_MAIN().replace('**Worktree:**', '**From:** trunk at abc1234\n**Worktree:**'), mtimeMs: NOW + 60 }
    placedAt(w, WORKTREE, detect({ mainRoot: '/repo', branch: 'main', defaultBranch: null }))
    return w.clock.advance(READ_AGAIN)
  }],
  ['tracked changes', 'the main checkout has 4 uncommitted changes: modified-0, modified-1, added-0, and 1 more. Commit or stash them, then press again.', (w: World) => void (w.status = status({ modified: 2, added: 1, deleted: 1, untracked: 3 }, 0))],
  ['a build in hand', 'the main checkout has a build in hand: "Other plan". Finish or close it first, then press again.', (w: World) => void (w.files[`/repo/${SECOND}`] = { text: BUILT_OTHER, mtimeMs: NOW + 5 })],
  ['an auto run there, of a session of an older dforge', 'the main checkout has a build in hand: "Other plan". Finish or close it first, then press again.', (w: World) => {
    w.files[`/repo/${SECOND}`] = { text: OTHER('Other plan'), mtimeMs: NOW + 5 }
    w.stored.runs = { '/repo': { ...LIVE_THERE, stampedAt: w.clock.now() } }
  }],
] as [string, string, (w: World) => unknown][]) {
  test(`worktrees: Close's refusals in the main checkout refuse Merge before anything moves: ${name}`, async ($, on) => {
    const { w, pane } = await landing($, on, WORKTREE, { tokens: 400_000 })
    await act(w)
    await pressKey(pane, w, 'land-merge')
    expect([w.exits, w.clears, prompts(w)]).toEqual([[], 0, []])
    expect(await cardText(pane, 'plans')).toContain(`× Not landed: ${words}`)
  })
}
test("worktrees: a committed plan that says, uncommitted, only where it is built keeps no plan from landing; a word of the owner's in it does (E3.346)", async ($, on) => {
  const { w, pane } = await landing($, on, WORKTREE, { tokens: 400_000 })
  const other = 'docs/dforge/work/2026-12-11-0900-invoices/plan.md'
  const lines = ['**Branch:** dforge/x', '**From:** main at abc1234', '**Worktree:** .claude/worktrees/x', '**Landing:** as worktree.md says'].map(line => `+${line}\n`).join('')
  let more = '+7. Leave out the test orders.\n'
  w.status = uncommitted(D1, other)
  w.onProc = argv => (argv.includes('diff') ? { exitCode: 0, stdout: `diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -4,0 +5,4 @@\n${lines}${argv.at(-1) === other ? more : ''}`, stderr: '' } : undefined)
  await pressKey(pane, w, 'land-merge')
  expect([await cardText(pane, 'plans'), prompts(w)]).toEqual([expect.stringContaining(`× Not landed: the main checkout has 1 uncommitted change: "7. Leave out the test orders." in ${other}. Commit or stash them, then press again.`), []])
  // The link of its pull request is dforge's line too, and stands there until that is merged.
  more = '+**Pull request:** https://github.com/o/r/pull/7\n'
  await pressKey(pane, w, 'land-merge')
  expect(prompts(w)).toEqual([LAND('merge')])
})

test('worktrees: an uncommitted design keeps no plan from landing, whatever planning a part wrote there; one that the branch changes too does (E3.357)', async ($, on) => {
  const { w, pane } = await landing($, on, WORKTREE, { tokens: 400_000 })
  const design = 'docs/dforge/work/2026-12-09-app/design.md'
  let onBranch = `${design}\n`
  w.status = uncommitted(design)
  w.onProc = argv => (argv.includes('--name-only') ? { exitCode: 0, stdout: argv.at(-1) === design ? onBranch : '', stderr: '' } : undefined)
  await pressKey(pane, w, 'land-merge')
  expect([await cardText(pane, 'plans'), prompts(w)]).toEqual([expect.stringContaining(`× Not landed: the main checkout has 1 uncommitted change: ${design}. Commit or stash them, then press again.`), []])
  onBranch = ''
  await pressKey(pane, w, 'land-merge')
  expect(prompts(w)).toEqual([LAND('merge')])
})

test('worktrees: no background session starts for a plan that has its report, as one landed by half: the words say so; one whose report is cut off gets its session (B3.341)', async ($, on) => {
  const { w, pane } = await landing($, on)
  // Seen from the main checkout it is as done as from inside: nobody is sent there to start it again.
  for (const typed of ['run', `run ${D1}`]) expect([typed, await answered($, typed), w.bgCalls]).toEqual([typed, 'Auto run not started: It is built and verified. Press Merge or Pull request.', []])
  put(w, `${WORKTREE}/${D1}`, WT_MAIN().replace(/\*\*(?:Worktree|Branch):.*\n/g, '').replace(/(\*\*Approved:.*)/, "$1\n**Closed:** 2026-12-22 — landed on the owner's word"), NOW + 5000)
  await w.clock.advance(READ_AGAIN)
  expect(await buttonsOf(pane)).toEqual(['Merge', 'Pull request'])
  expect([await answered($, `run ${D1}`), w.bgCalls]).toEqual(['Auto run not started: It is built and verified. Press Merge or Pull request.', []])
  put(w, `${WORKTREE}/${REPORT}`, '# cut off', NOW + 9000)
  await w.clock.advance(READ_AGAIN)
  // Plans says what to do about such a report, and offers no session that would meet it; the command starts one all the same.
  expect([(await buttonsOf(pane)).includes('Run in background'), await cardText(pane, 'plans')]).toEqual([false, expect.stringContaining('its report cannot be read')])
  await answered($, `run ${D1}`)
  expect(w.bgCalls.length).toBe(1)
})

test('worktrees: a plan committed before its worktree was made stands in another one without a word of where: it is shown as built there, and no run of it starts (B3.340)', async ($, on) => {
  const w = await runSession($, on, { tokens: 100_000, files: { [PIECE_PLAN]: UNMARKED } })
  const there = `.claude/worktrees/${PIECE}`
  makesWorktree(w)
  linked(w, `/repo/${there}`)
  delete w.files[`${WORKTREE}/${D1}`]
  put(w, `${WORKTREE}/${PIECE_PLAN}`, UNMARKED)
  placedAt(w, WORKTREE)
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(READ_AGAIN)
  expect([await answered($, `run ${PIECE_PLAN}`), (await buttonsOf(pane)).includes('Auto run')]).toEqual([expect.stringContaining('Start it there.'), false])
  expect([prompts(w), w.clears]).toEqual([[], 0])
})

test('worktrees: with no default branch known a main checkout on main or master takes the plan, also a part whose From line names its parent', async ($, on) => {
  const { w, pane } = await landing($, on)
  w.files[`/repo/${D1}`] = { text: WT_MAIN().replace('**Worktree:**', '**From:** dforge/parent at abc1234\n**Worktree:**'), mtimeMs: NOW + 60 }
  placedAt(w, '/repo', detect({ mainRoot: '/repo', branch: 'master', remote: null, defaultBranch: null }))
  await w.clock.advance(READ_AGAIN)
  await pressKey(pane, w, 'land-merge')
  expect(prompts(w)).toEqual([LAND('merge')])
})

test('worktrees: a second press on Merge or Pull request while the first is at work sends nothing more, the row says `sending…` from the first moment, and none is sent before the turn of the first begins (G3.46)', async ($, on) => {
  const { w, pane } = await landing($, on)
  let answer = () => {}
  w.files[MERGE_CLAIM] = { text: claimText('s1', w.clock.now()), mtimeMs: w.clock.now() }
  w.holdRead = path => (path === MERGE_CLAIM ? new Promise(resolve => (answer = resolve)) : undefined)
  const presses = [pane.press({ key: 'land-merge' }), pane.press({ key: 'land-merge' }), pane.press({ key: 'land-pr' })]
  await w.clock.advance(0)
  expect([(await rowText(pane, 'plans')).filter(row => row.startsWith('Land it')), await buttonsOf(pane)]).toEqual([[expect.stringMatching(/^Land it +sending…$/)], []])
  // The card's own readings meanwhile bring no button back.
  await w.clock.advance(12_000)
  expect([(await rowText(pane, 'plans')).filter(row => row.startsWith('Land it')), await buttonsOf(pane)]).toEqual([[expect.stringMatching(/^Land it +sending…$/)], []])
  w.holdRead = null
  answer()
  await Promise.all(presses)
  await w.clock.advance(0)
  expect([closes(w), await buttonsOf(pane)]).toEqual([[LAND('merge')], ['Stop']])
  // Its prompt is in, its turn has made no request yet: there is still nothing to press twice.
  await says($, w, 'busy')
  await w.clock.advance(5000)
  expect([closes(w).length, await buttonsOf(pane)]).toEqual([1, ['Stop']])
})

test("worktrees: two presses at once over another session's claim are one: refused, and nothing is taken over (G3.46)", async ($, on) => {
  const { w, pane } = await landing($, on)
  const theirs = THEIRS(w, 60_000)
  w.files[MERGE_CLAIM] = { text: claimText(theirs.session, theirs.at), mtimeMs: theirs.at }
  await Promise.all([pane.press({ key: 'land-merge' }), pane.press({ key: 'land-merge' })])
  await w.clock.advance(SETTLE)
  expect([closes(w), claimOf(w)]).toEqual([[], theirs])
  expect(await cardText(pane, 'plans')).toContain(`× Not landed: ${mergeClaimWords(theirs)} Press again to land all the same.`)
})

test('worktrees: another session\'s merge claim refuses the press with its id; a second press takes it, held only during the turns', async ($, on) => {
  const { w, pane } = await landing($, on)
  const theirs = THEIRS(w, 60_000)
  w.files[MERGE_CLAIM] = { text: claimText(theirs.session, theirs.at), mtimeMs: theirs.at }
  await pressKey(pane, w, 'land-merge')
  expect(prompts(w)).toEqual([])
  expect(await cardText(pane, 'plans')).toContain(`× Not landed: ${mergeClaimWords(theirs)} Press again to land all the same.`)
  await pressKey(pane, w, 'land-merge')
  expect(prompts(w)).toEqual([LAND('merge')])
  await says($, w, 'busy')
  await mainStep($)
  expect(claimOf(w)).toEqual({ session: 's1', at: w.clock.now() })
  // Stamped at each step.
  await w.clock.advance(60_000)
  await mainStep($)
  expect(claimOf(w)).toEqual({ session: 's1', at: w.clock.now() })
  await turnEnd($, { ...TURN, answer: 'Merged; the note asks a question.' })
  await says($, w, 'idle')
  expect(claimOf(w)).toBe(null)
  // The Close goes on in the next turn, until the main copy has its Landed line.
  await says($, w, 'busy')
  await mainStep($)
  expect(claimOf(w)?.session).toBe('s1')
  w.files[`/repo/${D1}`] = { text: WT_MAIN().replace('**Approved:** 2026-12-10', '**Approved:** 2026-12-10\n**Landed:** 2026-12-21 abc1234, from def5678'), mtimeMs: NOW + 50 }
  await turnEnd($, { ...TURN, answer: 'Landed.' })
  await says($, w, 'idle')
  await turn($, w, 'Something else.')
  // Asked for beside theirs, taken over, stamped by the minute and by the step, and taken again.
  expect(w.calls.filter(call => call === `write ${MERGE_CLAIM}`).length).toBe(5)
})

test('worktrees: a refusal told of is forgotten once that claim has gone: the same session\'s next claim refuses again', async ($, on) => {
  const { w, pane } = await landing($, on)
  const theirs = THEIRS(w, 60_000)
  w.files[MERGE_CLAIM] = { text: claimText(theirs.session, theirs.at), mtimeMs: theirs.at }
  await pressKey(pane, w, 'land-merge')
  expect(prompts(w)).toEqual([])
  // Their turn ended: the claim is given back, and this press lands with the claim free.
  delete w.files[MERGE_CLAIM]
  await pressKey(pane, w, 'land-merge')
  expect(prompts(w)).toEqual([LAND('merge')])
  await says($, w, 'busy')
  await mainStep($)
  expect(claimOf(w)?.session).toBe('s1')
  await turnEnd($, { ...TURN, answer: 'Merged; the note asks a question.' })
  await says($, w, 'idle')
  // The same other session claims again between this Close's turns: the next turn takes nothing and is told.
  const again = THEIRS(w, 0)
  w.files[MERGE_CLAIM] = { text: claimText(again.session, again.at), mtimeMs: again.at }
  await ownerTypes($, 'go on')
  await says($, w, 'busy')
  await mainStep($)
  expect(claimOf(w)).toEqual(again)
  expect(w.said()).toContain(mergeTurnWords(again))
})

test('worktrees: a press past the claim\'s ten minutes after a refusal is refused again by that session\'s new claim', async ($, on) => {
  const { w, pane } = await landing($, on)
  const theirs = THEIRS(w, 60_000)
  w.files[MERGE_CLAIM] = { text: claimText(theirs.session, theirs.at), mtimeMs: theirs.at }
  await pressKey(pane, w, 'land-merge')
  delete w.files[MERGE_CLAIM]
  // The pane stands aside meanwhile: eleven minutes of the worktree's readings would cost the test its time.
  w.isPlaced = false
  await w.clock.advance(11 * 60_000)
  w.isPlaced = true
  await w.clock.advance(SETTLE)
  const later = THEIRS(w, 0)
  w.files[MERGE_CLAIM] = { text: claimText(later.session, later.at), mtimeMs: later.at }
  await pressKey(pane, w, 'land-merge')
  expect(prompts(w)).toEqual([])
  expect(await cardText(pane, 'plans')).toContain(`× Not landed: ${mergeClaimWords(later)} Press again to land all the same.`)
})
test('worktrees: Merge pressed in another worktree that carries the plan names the plan\'s own worktree', async ($, on) => {
  const w = await runSession($, on, { tokens: 100_000 })
  inWorktree(w)
  w.files[`${WORKTREE}/${REPORT}`] = { text: FINISHED_REPORT, mtimeMs: NOW + 1 }
  for (const dir of ['', '/docs', '/docs/dforge', `/${FOLDER}`]) w.dirs.add(`${CHILD}${dir}`)
  linked(w, CHILD)
  w.files[`${CHILD}/${D1}`] = { text: WT_MAIN(), mtimeMs: NOW + 2 }
  w.sessionRoot = CHILD
  w.detect = (path: string) => (norm(path).startsWith(WORKTREE) ? WT_COPY : norm(path).startsWith(CHILD) ? detect({ root: CHILD, mainRoot: '/repo', branch: 'dforge/child' }) : MAIN_COPY)
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(SETTLE)
  expect(await buttonsOf(pane)).toContain('Merge')
  await pressKey(pane, w, 'land-merge')
  expect([w.sessionRoot, prompts(w)]).toEqual(['/repo', [LAND('merge')]])
})

test('worktrees: a typed Close gets the words while another session lands; a claim stamped 11 minutes ago is taken', async ($, on) => {
  const w = await runSession($, on)
  inWorktree(w)
  placedAt(w, '/repo')
  const theirs = THEIRS(w, 60_000)
  w.files[MERGE_CLAIM] = { text: claimText(theirs.session, theirs.at), mtimeMs: theirs.at }
  await ownerTypes($, LAND('merge'))
  await turn($, w, 'Not now.')
  expect(w.said()).toContain(mergeTurnWords(theirs))
  expect(claimOf(w)?.session).toBe(theirs.session)
  const old = THEIRS(w, 11 * 60_000)
  w.files[MERGE_CLAIM] = { text: claimText(old.session, old.at), mtimeMs: old.at }
  await ownerTypes($, 'go on')
  await says($, w, 'busy')
  await mainStep($)
  expect(claimOf(w)?.session).toBe('s1')
})

test('worktrees: a Close holds its claim as long as its turn lasts, at a permission prompt too, and no longer', async ($, on) => {
  const { w, pane } = await landing($, on)
  await pressKey(pane, w, 'land-merge')
  await says($, w, 'busy')
  await mainStep($)
  await says($, w, 'waiting', 'permission prompt')
  w.isPlaced = false
  for (let n = 0; n < 11; n += 1) await w.clock.advance(MINUTE)
  expect(claimOf(w)).toEqual({ session: 's1', at: w.clock.now() })
  expect(w.said()).not.toContain('took over the landing')
  await turnEnd($, { ...TURN, answer: 'Merged; the note asks a question.' })
  expect(claimOf(w)).toBe(null)
  const written = () => w.calls.filter(call => call === `write ${MERGE_CLAIM}`).length
  const before = written()
  await w.clock.advance(3 * MINUTE)
  expect(written()).toBe(before)
})

test('worktrees: a Close hears it once when another session took its claim, and leaves that one alone; a stamp of its own that the disk cut is no other session', async ($, on) => {
  const { w, pane } = await landing($, on)
  await pressKey(pane, w, 'land-merge')
  await says($, w, 'busy')
  await mainStep($)
  w.isPlaced = false
  w.cutWrites = 1
  await w.clock.advance(MINUTE)
  await w.clock.advance(2 * MINUTE)
  expect(claimOf(w)?.session).toBe('s1')
  expect(w.said().filter((one: string) => one.includes('took over the landing'))).toEqual([])
  const theirs = THEIRS(w, 0)
  put(w, MERGE_CLAIM, claimText(theirs.session, theirs.at))
  await w.clock.advance(MINUTE)
  await mainStep($)
  await w.clock.advance(MINUTE)
  expect(w.said().filter((one: string) => one === mergeLostWords(theirs)).length).toBe(1)
  await turnEnd($, { ...TURN, answer: 'Another session lands here.' })
  expect(claimOf(w)).toEqual(theirs)
})

test('worktrees: who takes over a claim that lapsed is told to look for a landing half done; after a second press over a live one it is not', async ($, on) => {
  const { w, pane } = await landing($, on)
  const old = THEIRS(w, 11 * MINUTE)
  put(w, MERGE_CLAIM, claimText(old.session, old.at))
  await pressKey(pane, w, 'land-merge')
  await says($, w, 'busy')
  await mainStep($)
  await mainStep($)
  expect(w.said().filter((one: string) => one === mergeTakenWords(old, w.clock.now())).length).toBe(1)
  await turnEnd($, { ...TURN, answer: 'Asked a question.' })
  await says($, w, 'idle')
  // A press that was refused for a session at work, and pressed again: of that one the owner was told.
  const now = THEIRS(w, MINUTE)
  put(w, MERGE_CLAIM, claimText(now.session, now.at))
  await pressKey(pane, w, 'land-merge')
  await pressKey(pane, w, 'land-merge')
  await says($, w, 'busy')
  await mainStep($)
  expect(claimOf(w)?.session).toBe('s1')
  expect(w.said().filter((one: string) => one.includes('never said that it ended')).length).toBe(1)
})

/** The owner adds an ask to the plan's copy in the main checkout, `after` its worktree was made. */
const ownerWrites = (w: World, words = '7. Leave out the test orders.', after = 10 * MINUTE) => put(w, `/repo/${D1}`, w.files[`/repo/${D1}`]!.text.replace('## Phases', `${words}\n\n## Phases`), NOW + after)

test("worktrees: words that the owner wrote into the main checkout's copy while the worktree built refuse a landing once, by name; pressed again it lands", async ($, on) => {
  const { w, pane } = await landing($, on)
  ownerWrites(w)
  await pressKey(pane, w, 'land-merge')
  expect(prompts(w)).toEqual([])
  expect(await cardText(pane, 'plans')).toContain('× Not landed: your copy of the plan in the main checkout says more: "7. Leave out the test orders.". Press again to land all the same.')
  // More words are news again, and other buttons ask the same.
  ownerWrites(w, 'P.S. bold header please', 11 * MINUTE)
  await pressKey(pane, w, 'land-pr')
  expect(prompts(w)).toEqual([])
  expect(await cardText(pane, 'plans')).toContain('says more: "7. Leave out the test orders.", "P.S. bold header please". Press again')
  await pressKey(pane, w, 'land-merge')
  expect(prompts(w)).toEqual([LAND('merge')])
})

test("worktrees: what the build and a landing do to a plan's two copies refuses nothing, nor does a copy that nobody wrote into since the worktree was made", async ($, on) => {
  const { w, pane } = await landing($, on)
  const copy = w.files[`/repo/${D1}`]!.text.replace('## Phases', '- Check: `npm test`\n\n## Phases')
  // The build marked a phase, reworded a step and dropped a line; the copy here is as the worktree's making left it.
  put(w, `/repo/${D1}`, copy.replace('## Phases', '- Order by date\n\n## Phases'), NOW + 2 * MINUTE)
  put(w, `${WORKTREE}/${D1}`, copy.replace(/(### Phase 3: [^\n]+)/, '$1 (done)').replace('- Check: `npm test`', '- Check: `npm test -- --run`'), NOW + 9 * MINUTE)
  await pressKey(pane, w, 'land-merge')
  expect(prompts(w)).toEqual([LAND('merge')])
  // The landing wrote the pull request's line here, an hour later, and took its own lines out of the live plan.
  put(w, `/repo/${D1}`, copy.replace('**Branch:**', '**Pull request:** https://github.com/acme/orders/pull/7\n**Branch:**'), NOW + 60 * MINUTE)
  put(w, `${WORKTREE}/${D1}`, w.files[`${WORKTREE}/${D1}`]!.text.replace(/\*\*(?:Branch|Worktree):\*\* [^\n]*\n/g, ''), NOW + 60 * MINUTE)
  await turn($, w, 'Its pull request is open.')
  await w.clock.advance(5000)
  await pressKey(pane, w, 'land-merged')
  expect(prompts(w)).toEqual([LAND('merge'), LAND('pull request, merged')])
})

test("worktrees: a Close that was typed is told once what the main checkout's copy says more, and to ask; one that was pressed again is not", async ($, on) => {
  const w = await runSession($, on)
  inWorktree(w)
  placedAt(w, '/repo')
  ownerWrites(w)
  await ownerTypes($, LAND('merge'))
  await turn($, w, 'Your copy says one thing more: what becomes of it?')
  await ownerTypes($, 'drop it')
  await turn($, w, 'Merged.')
  const said = () => w.said().filter((one: string) => one.includes('says more than the one that lands'))
  expect(said()).toEqual([moreTurnWords(['7. Leave out the test orders.'], `/repo/${D1}`)])
})

for (const [name, close] of [
  ["by its whole path", `Close /repo/${D1}: merge.`],
  ["by its path from there", `Close ${D1}: merge.`],
]) {
  test(`worktrees: a typed Close that names the main checkout's own copy, ${name}, holds the claim and is told what that copy says more than the worktree's`, async ($, on) => {
    const w = await runSession($, on)
    inWorktree(w)
    placedAt(w, '/repo')
    ownerWrites(w)
    await ownerTypes($, close!)
    await says($, w, 'busy')
    await mainStep($)
    expect(claimOf(w)?.session).toBe('s1')
    expect(w.said().filter((one: string) => one.includes('says more than the one that lands'))).toEqual([moreTurnWords(['7. Leave out the test orders.'], `/repo/${D1}`)])
  })
}

test('worktrees: pressed again over those words, the closing session is not sent back to the owner with them', async ($, on) => {
  const { w, pane } = await landing($, on)
  ownerWrites(w)
  await pressKey(pane, w, 'land-merge')
  await pressKey(pane, w, 'land-merge')
  await turn($, w, 'Merged.')
  expect(prompts(w)).toEqual([LAND('merge')])
  expect(w.said().filter((one: string) => one.includes('says more'))).toEqual([])
})

test('worktrees: a Close is told once that it stands in the main checkout, whatever folder its shell was left in', async ($, on) => {
  const w = await runSession($, on)
  inWorktree(w)
  placedAt(w, '/repo')
  await ownerTypes($, LAND('merge'))
  await turn($, w, 'Merged.')
  expect(w.said().filter((one: string) => one.startsWith(closeWhereWords('/repo'))).length).toBe(1)
  await ownerTypes($, 'go on')
  await turn($, w, 'Still here.')
  expect(w.said().filter((one: string) => one.startsWith(closeWhereWords('/repo'))).length).toBe(1)
})

test('worktrees: a clear ends the closing: no claim is taken after it', async ($, on) => {
  const { w, pane } = await landing($, on)
  await pressKey(pane, w, 'land-merge')
  await turn($, w, 'Asked a question.')
  await $.command.run({ command: 'clear' } as any)
  await w.clock.advance(SETTLE)
  await turn($, w, 'Fresh.')
  expect(w.calls.filter(call => call === `write ${MERGE_CLAIM}`).length).toBe(1)
})

test('worktrees: the session\'s end ends the closing', async ($, on) => {
  const { w, pane } = await landing($, on)
  await pressKey(pane, w, 'land-merge')
  await $.session.end({ reason: 'other', sessionId: w.sessionId, resume: { id: w.sessionId } })
  await turn($, w, 'Again.')
  expect(w.calls.filter(call => call === `write ${MERGE_CLAIM}`).length).toBe(0)
})

test('worktrees: a pull request opened and pushed shows It is merged; a failed push, and a merge Close stopped after step 1, show Merge again', async ($, on) => {
  const { w, pane } = await landing($, on)
  const stepOne = WT_MAIN().replace(`**Branch:** dforge/export-csv\n**Worktree:** ${BUILT_IN}\n`, '')
  w.files[`${WORKTREE}/${D1}`] = { text: stepOne, mtimeMs: NOW + 60 }
  w.git = 'origin/dforge/export-csv\t\n'
  await w.clock.advance(5000)
  expect(await buttonsOf(pane)).toEqual(['It is merged'])
  expect(await headline(pane, 'plans')).toBe('pull request')
  // Pushed, and no line of a request in the plan: nobody has opened one.
  expect(await wtRows(pane)).toEqual(['🔀 branch pushed', 'open its pull request'])
  await pressKey(pane, w, 'land-merged')
  expect(prompts(w)).toEqual([LAND('pull request, merged')])
  await turn($, w, 'It is not merged there yet.')
  w.git = 'origin/dforge/export-csv\tgone\n'
  await w.clock.advance(5000)
  expect(await buttonsOf(pane)).toEqual(['It is merged'])
  // Gone from the remote, as a merge leaves it there: nothing is left to open.
  expect(await wtRows(pane)).toEqual(['🔀 pull request open'])
  for (const git of ['\t\n', 'origin/dforge/export-csv\tahead 1\n']) {
    w.git = git
    await w.clock.advance(5000)
    expect(await buttonsOf(pane)).toEqual(['Merge', 'Pull request'])
  }
})

test("worktrees: a pull request closed without a merge: both buttons are back once the worktree's copy has its Worktree line again, and not by the request's line alone", async ($, on) => {
  const { w, pane } = await landing($, on)
  const PR = '**Pull request:** https://github.com/acme/orders/pull/7\n'
  const [main, theirs] = [w.files[`/repo/${D1}`]!.text, WT_MAIN().replace(`**Branch:** dforge/export-csv\n**Worktree:** ${BUILT_IN}\n`, '')]
  const opened = (text: string) => text.replace(/(\*\*Approved:\*\* [^\n]*\n)/, `$1${PR}`)
  const lies = async (here: string, there: string, at: number) => {
    put(w, D1, here, NOW + at)
    w.files[`${WORKTREE}/${D1}`] = { text: there, mtimeMs: NOW + at }
    await w.clock.advance(5000)
    return buttonsOf(pane)
  }
  w.git = 'origin/dforge/export-csv\t\n'
  expect(await lies(opened(main), opened(theirs), 60)).toEqual(['It is merged'])
  expect(await wtRows(pane)).toEqual(['🔀 pull request open'])
  expect(await lies(main, theirs, 61)).toEqual(['It is merged'])
  expect(await lies(main, WT_MAIN(), 62)).toEqual(['Merge', 'Pull request'])
})

test('worktrees: Repo lists a landed worktree; the first press reads and shows what goes, and removes nothing; Keep it brings the row back', async ($, on) => {
  const { w, pane } = await removable($, on)
  expect(await rowText(pane, 'repo')).toContain('🌳 landed, to remove:')
  expect(await buttonsOf(pane, 'repo-row-')).toEqual(['Copy', 'Remove'])
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  const text = await cardText(pane, 'repo')
  for (const part of ['Goes with it:', 'a build makes again: node_modules/, 2 KB', `🌿 its branch ${RM_BRANCH}`]) expect(text).toContain(part)
  expect(text).not.toContain('not seen here')
  expect(await buttonsOf(pane, 'repo-row-')).toEqual(['Copy', 'Remove', 'Keep it'])
  expect(gits(w)).toEqual([])
  await pressKey(pane, w, 'remove-keep')
  expect(await buttonsOf(pane, 'repo-row-')).toEqual(['Copy', 'Remove'])
})

for (const [name, records, why, isGone] of [
  ['on record for this very plan goes with it', { 'feat/csv': RM_PIECE }, null, true],
  ['with no record stays', {}, "Git's config does not have it on record as made for this plan", false],
  ["on record for another plan stays", { 'feat/csv': '2026-12-11-other' }, "Git's config has it on record for another plan, 2026-12-11-other", false],
  ['whose record a copy has too stays, as does the copy', { 'feat/csv': RM_PIECE, 'mine/copy': RM_PIECE }, 'feat/csv and mine/copy are both on record for this plan, and Git cannot say which is the copy', false],
] as [string, Record<string, string>, string | null, boolean][]) {
  test(`worktrees: the folder of a landed plan is offered on whichever branch, and one ${name} (F3.62)`, async ($, on) => {
    const { w, pane } = await removable($, on)
    outThere.set(w, 'feat/csv')
    const config = signed(w, records)
    await pressKey(pane, w, 'pane-refresh')
    await pressKey(pane, w, `remove-${RM_PIECE}`)
    const list = await cardText(pane, 'repo')
    expect([list.includes('its branch feat/csv'), why === null || list.includes(`▲ Its branch stays: ${why}`)]).toEqual([isGone, true])
    await pressKey(pane, w, 'remove')
    expect(gits(w)).toEqual([`worktree move ${RM_FOLDER} ${RM_ASIDE}`, `worktree move ${RM_ASIDE} ${RM_FOLDER}`, `worktree remove ${RM_FOLDER}`, ...(isGone ? ['branch -D feat/csv'] : [])])
    if (why !== null) expect(await cardText(pane, 'repo')).toContain(`Its branch is kept: ${why}. Once it is not needed: git branch -d feat/csv`)
    expect(w.files['/repo/.git/config']!.text).toBe(config)
  })
}

test('worktrees: a file added between the presses shows what changed and removes nothing', async ($, on) => {
  const { w, pane } = await removable($, on)
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  w.status = status({ untracked: 1 }, 0)
  await pressKey(pane, w, 'remove')
  expect(await cardText(pane, 'repo')).toContain('Changed since you looked: 1 more untracked file, untracked-0.')
  expect([gits(w), await buttonsOf(pane, 'repo-row-')]).toEqual([[], ['Copy', 'Force remove', 'Keep it']])
})

test('worktrees: after the list of Remove, after one that changed or could not be done, and after Reset options the ring stands on the button that destroys nothing (G3.54)', async ($, on) => {
  const { w, pane } = await removable($, on)
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  // A file has come since: the list is shown anew.
  w.status = status({ untracked: 1 }, 0)
  await pressKey(pane, w, 'remove')
  // A terminal has it: Retry and Keep it.
  gitSays(w, { 'worktree move': { exitCode: 1, stderr: `fatal: failed to move '${RM_FOLDER}': Permission denied` } })
  await pressKey(pane, w, 'remove-force')
  await w.clock.advance(MINUTE)
  expect(await buttonsOf(pane, 'repo-row-')).toEqual(['Copy', 'Retry', 'Keep it'])
  await pressKey(pane, w, 'pane-settings')
  await pressKey(pane, w, 'options-reset')
  await pressKey(pane, w, 'reset-keep')
  if (ringsOf(w).length === 0) return
  expect(ringsOf(w)).toEqual(['remove-keep', 'remove-keep', 'remove-keep', 'settings-back', 'reset-keep', 'options-reset'])
})

test("worktrees: the ring stays in Repo after each answer to Remove: after Keep it on that row's Remove, beside a branch that stayed on its OK, after OK on the card's title", async ($, on) => {
  const { w, pane } = await removable($, on, { 'for-each-ref --contains=': { exitCode: 0, stdout: '' } })
  const missing = undrawn(w, pane)
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  await pressKey(pane, w, 'remove-keep')
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  await pressKey(pane, w, 'remove')
  await pressKey(pane, w, `remove-ok-${RM_PIECE}`)
  if (ringsOf(w).length === 0) return
  expect([ringsOf(w), missing]).toEqual([['remove-keep', `remove-${RM_PIECE}`, 'remove-keep', `remove-ok-${RM_PIECE}`, 'repo-title'], []])
})

test("worktrees: once a worktree is gone with its branch the ring stands on Repo's title", async ($, on) => {
  const { w, pane } = await removable($, on)
  const missing = undrawn(w, pane)
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  await pressKey(pane, w, 'remove')
  expect(gits(w).length).toBe(REMOVED)
  if (ringsOf(w).length === 0) return
  expect([ringsOf(w), missing]).toEqual([['remove-keep', 'repo-title'], []])
})

const LOOK_AT = `remove-${RM_PIECE}`
/** Holds the first of these for twelve seconds. */
const held = <T,>(w: World, isIt: (one: T) => boolean) => {
  let isHeld = false
  return (one: T) => (isHeld || !isIt(one) ? undefined : ((isHeld = true), w.clock.sleep(12_000)))
}

test('worktrees: Remove pressed twice at once looks once, and removes once (G3.46)', async ($, on) => {
  const { w, pane } = await removable($, on)
  const asked = (what: string) => w.procs.filter(one => one.argv.join(' ').includes(what)).length
  await Promise.all([pane.press({ key: `remove-${RM_PIECE}` }), pane.press({ key: `remove-${RM_PIECE}` })])
  await w.clock.advance(SETTLE)
  expect(asked(' status ')).toBe(1)
  await Promise.all([pane.press({ key: 'remove' }), pane.press({ key: 'remove' })])
  await w.clock.advance(MINUTE)
  expect([asked('worktree move'), asked('worktree remove'), asked('branch -D')]).toEqual([2, 1, 1])
})

// The host gives a press ten seconds and then writes into the chat that dforge did not answer.
for (const [what, key, holds, asked, reads, stands] of [
  ['Remove', LOOK_AT, w => void (w.holdList = held(w, path => path === `${RM_FOLDER}/node_modules`)), ' status ', '  ⏳ reading what goes with it…', 'Goes with it:'],
  ['its second look and the removal', 'remove', w => void (w.holdProc = held(w, argv => argv.includes('move'))), 'worktree move', '  ⏳ removing…', '🌿 main'],
  ['Refresh', 'pane-refresh', w => void (w.holdProc = held(w, argv => argv.join(' ').includes('worktree list'))), 'worktree list', '🌳 landed, to remove:', '🌳 landed, to remove:'],
] as [string, string, (w: World) => void, string, string, string][]) {
  test(`a press that works for twelve seconds has answered within one, and a second one meanwhile starts nothing: ${what}`, async ($, on) => {
    const { w, pane } = await removable($, on)
    if (key === 'remove') await pressKey(pane, w, LOOK_AT)
    holds(w)
    const before = w.procs.length
    let answers = 0
    const press = () => pane.press({ key }).then(() => (answers += 1))
    const presses = [press(), press()]
    await w.clock.advance(1000)
    expect(answers).toBe(2)
    expect(await rowText(pane, 'repo')).toContain(reads)
    // Past the twelve seconds, and before the cockpit lists the worktrees again by itself.
    await w.clock.advance(14_000)
    await Promise.all(presses)
    expect(w.procs.slice(before).filter(one => one.argv.join(' ').includes(asked)).length).toBe(key === 'remove' ? 2 : 1)
    await w.clock.advance(MINUTE)
    expect(await cardText(pane, 'repo')).toContain(stands)
    expect(w.toasts.filter(one => one === 'Rereading…').length).toBe(key === 'pane-refresh' ? 1 : 0)
  })
}

test('worktrees: Remove stops the background session there, checks the hold, removes the folder in ten minutes at most and the branch', async ($, on) => {
  const { w, pane } = await removable($, on)
  w.agentsList = [{ cwd: RM_FOLDER, kind: 'background', sessionId: '5f3a9c1e-0000', status: 'idle' }]
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  expect(await cardText(pane, 'repo')).toContain('background session 5f3a9c1e will be stopped')
  await pressKey(pane, w, 'remove')
  expect(w.procs.filter(one => one.argv[0] === 'claude' && one.argv[1] === 'stop').map(one => [one.argv.join(' '), one.timeoutMs])).toEqual([['claude stop 5f3a9c1e', 30_000]])
  expect(await actsOf(w)).toHaveProperty('removeEnds')
  expect(gits(w)).toEqual([`worktree move ${RM_FOLDER} ${RM_ASIDE}`, `worktree move ${RM_ASIDE} ${RM_FOLDER}`, `worktree remove ${RM_FOLDER}`, `branch -D ${RM_BRANCH}`])
  expect(w.procs.find(one => one.argv.includes('remove'))?.timeoutMs).toBe(600_000)
  expect(w.toasts).toContain(`Removed ${RM_PIECE} and its branch.`)
  expect(await rowText(pane, 'repo')).not.toContain('🌳 landed, to remove:')
  expect(gits(w).length).toBe(REMOVED)
})

test("worktrees: Remove stops the plan's own background session too, which its landing took to the main checkout (B3.14)", async ($, on) => {
  const { w, pane } = await removable($, on)
  w.agentsList = [{ id: '0fa8bd30', name: RM_PIECE, cwd: '/repo', kind: 'background', sessionId: '0cdb42ae-0000', status: 'idle' } as any, { id: '11111111', name: 'mine', cwd: '/repo', kind: 'background', sessionId: '2222-0000', status: 'idle' } as any]
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  expect(await cardText(pane, 'repo')).toContain('background session 0fa8bd30 will be stopped')
  await pressKey(pane, w, 'remove')
  expect(w.procs.filter(one => one.argv[1] === 'stop').map(one => one.argv.join(' '))).toEqual(['claude stop 0fa8bd30'])
  expect(gits(w).length).toBe(REMOVED)
})

test('worktrees: what the cockpit kept of a removed one goes with it, its auto runs with their copy and its pick, and all else stays', async ($, on) => {
  const { w, pane } = await removable($, on)
  linked(w, RM_FOLDER)
  w.detect = detect({ mainRoot: '/repo' })
  setRuns(w, { '/repo': OLD_RUN, [RM_FOLDER]: { ...RUN, state: 'finished' } })
  put(w, runsFileOf(RM_FOLDER).replace(/json$/, 'last.json'), '{}')
  setPicked(w, { '/repo': SECOND, [RM_FOLDER]: D1 })
  setSizes(w, { '/repo': [{ plan: D1, phases: { 1: { tokens: 90_000, done: true } } }] })
  const start = { plan: D1, title: 'Export orders to CSV', id: '5f3a9c1e', profile: null, by: 's0', at: NOW - 1000, told: 'begun' }
  const isOf = (path: string) => path.split('/').pop()!.replace('.json', '')
  put(w, '/repo/.dforge/background.json', JSON.stringify({ [isOf(runsFileOf(RM_FOLDER))]: { ...start, worktree: RM_FOLDER }, other: { ...start, worktree: '/repo/docs' } }))
  const others = w.files[runsFileOf()]!.text
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  expect(recordAt(w, RM_FOLDER).state).toBe('finished')
  await pressKey(pane, w, 'remove')
  expect([gits(w).length, w.files[runsFileOf()]!.text, pickedOf(w)]).toEqual([REMOVED, others, { '/repo': SECOND }])
  expect(sizesOf(w)[0].plan).toBe(D1)
  expect(Object.keys(w.files).filter(path => path.startsWith('/repo/.dforge/runs/'))).toEqual([runsFileOf()])
  expect(Object.keys(JSON.parse(w.files['/repo/.dforge/background.json']!.text))).toEqual(['other'])
})

test('worktrees: after claude stop the hold check waits for the stopped session to let go of the folder, ten seconds at most', async ($, on) => {
  const move = `worktree move ${RM_FOLDER} ${RM_ASIDE}`
  const runWith = async (refusals: number) => {
    const { w, pane } = await removable($, on)
    w.agentsList = [{ cwd: RM_FOLDER, kind: 'background', id: '5f3a9c1e', sessionId: 'ab12cd34-0000', status: 'idle' }]
    const said = w.onProc!
    let left = refusals
    w.onProc = argv => (argv[0] === 'git' && argv.slice(1).join(' ') === move && left-- > 0 ? { exitCode: 128, stdout: '', stderr: `fatal: failed to move '${RM_FOLDER}' to '${RM_ASIDE}': Permission denied` } : said(argv))
    await pressKey(pane, w, `remove-${RM_PIECE}`)
    // The press waits on the clock between its tries: the clock goes on while it is pressed.
    const pressed = pane.press({ key: 'remove' })
    for (let n = 0; n < 12; n += 1) await w.clock.advance(1_000)
    await pressed
    await w.clock.advance(SETTLE)
    return { w, pane }
  }
  const freed = await runWith(2)
  expect(freed.w.procs.filter(one => one.argv[0] === 'claude' && one.argv[1] === 'stop').map(one => one.argv[2])).toEqual(['5f3a9c1e'])
  expect(gits(freed.w)).toEqual([move, move, move, `worktree move ${RM_ASIDE} ${RM_FOLDER}`, `worktree remove ${RM_FOLDER}`, `branch -D ${RM_BRANCH}`])
  expect(freed.w.toasts).toContain(`Removed ${RM_PIECE} and its branch.`)
})

test('worktrees: a stopped session that never lets go of the folder is told after ten tries, and nothing is removed', async ($, on) => {
  const move = `worktree move ${RM_FOLDER} ${RM_ASIDE}`
  const { w, pane } = await removable($, on)
  w.agentsList = [{ cwd: RM_FOLDER, kind: 'background', id: '5f3a9c1e', sessionId: 'ab12cd34-0000', status: 'idle' }]
  const said = w.onProc!
  w.onProc = argv => (argv[0] === 'git' && argv.slice(1).join(' ') === move ? { exitCode: 128, stdout: '', stderr: `fatal: failed to move '${RM_FOLDER}' to '${RM_ASIDE}': Permission denied` } : said(argv))
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  const pressed = pane.press({ key: 'remove' })
  for (let n = 0; n < 12; n += 1) await w.clock.advance(1_000)
  await pressed
  await w.clock.advance(SETTLE)
  expect(await cardText(pane, 'repo')).toContain('In use: a terminal or a program stands in the folder, or has a file of it open. Close it, then Retry.')
  expect(gits(w)).toEqual(Array(10).fill(move))
})

test('worktrees: a folder that this session was started in and left is held by its own process, and the row says so at the first press (G3.397)', async ($, on) => {
  let isIn = true
  const there = detect({ root: RM_FOLDER, mainRoot: '/repo', branch: RM_BRANCH })
  const { w, pane } = await removable($, on, { 'worktree move': { exitCode: 1, stderr: `fatal: failed to move '${RM_FOLDER}': Permission denied` } }, { OS: 'Windows_NT' }, { files: { [D1]: LANDED(UNMARKED), [`${RM_FOLDER.slice(6)}/.git`]: 'gitdir: x' }, sessionRoot: RM_FOLDER, detect: (at: string) => (isIn && at.includes('worktrees') ? there : detect({ mainRoot: '/repo' })) })
  // Leave: the session stands in the main checkout again.
  isIn = false
  w.sessionRoot = '/repo'
  await w.clock.advance(READ_AGAIN)
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  const said = await cardText(pane, 'repo')
  expect(said).toContain('In use: this session was started there. End it, and remove the folder from a new one.')
  // In place of the list of what would go, for nothing of it goes from here.
  expect([said.includes('Goes with it:'), gits(w), await buttonsOf(pane, 'repo-row-')]).toEqual([false, [], ['Copy', 'Keep it']])
})

test('worktrees: where a system gives away a folder that a process was started in, the first press lists what goes, and the second removes it (G3.397)', async ($, on) => {
  let isIn = true
  const there = detect({ root: RM_FOLDER, mainRoot: '/repo', branch: RM_BRANCH })
  const { w, pane } = await removable($, on, {}, { OS: '' }, { files: { [D1]: LANDED(UNMARKED), [`${RM_FOLDER.slice(6)}/.git`]: 'gitdir: x' }, sessionRoot: RM_FOLDER, detect: (at: string) => (isIn && at.includes('worktrees') ? there : detect({ mainRoot: '/repo' })) })
  isIn = false
  w.sessionRoot = '/repo'
  await w.clock.advance(READ_AGAIN)
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  expect(await cardText(pane, 'repo')).toContain('Goes with it:')
  await pressKey(pane, w, 'remove')
  expect(gits(w).at(-1)).toBe(`branch -D ${RM_BRANCH}`)
})

test('worktrees: Remove pressed in the background session that landed the plan never stops that session itself (G3.397)', async ($, on) => {
  let isIn = true
  const there = detect({ root: RM_FOLDER, mainRoot: '/repo', branch: RM_BRANCH })
  const { w, pane } = await removable($, on, { 'worktree move': { exitCode: 1, stderr: `fatal: failed to move '${RM_FOLDER}': Permission denied` } }, { OS: 'Windows_NT' }, { files: { [D1]: LANDED(UNMARKED), [`${RM_FOLDER.slice(6)}/.git`]: 'gitdir: x' }, sessionRoot: RM_FOLDER, detect: (at: string) => (isIn && at.includes('worktrees') ? there : detect({ mainRoot: '/repo' })) })
  // Its landing took it to the main checkout, and claude agents lists it there.
  isIn = false
  w.sessionRoot = '/repo'
  w.agentsList = [{ id: '0fa8bd30', name: RM_PIECE, cwd: '/repo', kind: 'background', sessionId: w.sessionId, status: 'busy' } as any]
  await w.clock.advance(READ_AGAIN)
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  expect(await cardText(pane, 'repo')).not.toContain('will be stopped')
  expect(w.procs.filter(one => one.argv[1] === 'stop')).toEqual([])
  expect(await cardText(pane, 'repo')).toContain('In use: this session was started there. End it, and remove the folder from a new one.')
})

/** Waits of 20 to 31 s, in which the mod looks only in the last two seconds: a look costs up to 15 ms of the 5 s that a test has. With over 30 s between two looks it would take the machine as having slept. */
const inRests = async (w: World, ...seconds: number[]) => {
  for (const one of seconds) await w.clock.advance(one * 1000)
}
for (const [name, happens] of [
  ["another session's landing", (w: World) => {
    put(w, D1, LANDED(UNMARKED), w.clock.now())
    putLanding(w, { landing: { state: 'landed', by: 'merge', into: 'main', at: w.clock.now() } })
  }],
  ['a worktree that came', (w: World) => {
    w.dirTimes['/repo/.claude/worktrees'] = w.clock.now()
    put(w, D1, LANDED(UNMARKED), w.clock.now())
  }],
] as [string, (w: World) => void][]) {
  test(`worktrees: an idle session whose last reading of the repository took 10 s has ${name} in Repo within 10 s, with its Remove row, by one whole reading; without a change it reads no sooner (G3.484)`, async ($, on) => {
    const { w, pane } = await removable($, on, {}, undefined, { files: { [D1]: UNMARKED } })
    await inRests(w, 31, 30, 30, 30)
    // One reading of 10 s at least: by itself the next one comes 200 s after it.
    let release = () => {}
    w.hold = new Promise(resolve => (release = resolve))
    await inRests(w, 30)
    await eachSecond(w, 10_000)
    release()
    w.hold = null
    await w.clock.advance(1000)
    const reads = () => w.calls.filter(call => call === 'vcs.status').length
    const were = reads()
    await inRests(w, 20, 30)
    await eachSecond(w, 10_000)
    expect([reads() - were, (await cardText(pane, 'repo')).includes(RM_PIECE)]).toEqual([0, false])
    happens(w)
    await eachSecond(w, 10_000)
    expect([reads() - were, (await cardText(pane, 'repo')).includes(RM_PIECE)]).toEqual([1, true])
    await inRests(w, 20, 30)
    await eachSecond(w, 10_000)
    expect(reads() - were).toBe(1)
  })
}

test('worktrees: with untracked or changed files the second button is Force remove, and git is told --force', async ($, on) => {
  const { w, pane } = await removable($, on)
  w.status = status({ untracked: 1, modified: 1 }, 0)
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  expect(await cardText(pane, 'repo')).toContain('1 untracked: untracked-0')
  await pressKey(pane, w, 'remove-force')
  expect(gits(w)[2]).toBe(`worktree remove --force ${RM_FOLDER}`)
})

test('worktrees: a held folder runs no git removal: a session listed there, a move refused; Retry reads again and removes', async ($, on) => {
  const { w, pane } = await removable($, on, { 'worktree move': { exitCode: 1, stderr: `fatal: failed to move '${RM_FOLDER}': Permission denied` } })
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  w.agentsList = [{ cwd: RM_FOLDER, kind: 'interactive', sessionId: '1a2b3c4d-0000', status: 'idle' }]
  await pressKey(pane, w, 'remove')
  expect(await cardText(pane, 'repo')).toContain('In use: session 1a2b3c4d stands in it. Leave it there, or close it, then Retry.')
  expect(gits(w)).toEqual([])
  w.agentsList = []
  await pressKey(pane, w, 'remove-retry')
  expect(await cardText(pane, 'repo')).toContain('In use: a terminal or a program stands in the folder, or has a file of it open. Close it, then Retry.')
  expect(gits(w)).toEqual([`worktree move ${RM_FOLDER} ${RM_ASIDE}`])
  gitSays(w)
  await pressKey(pane, w, 'remove-retry')
  expect(gits(w).slice(1)).toEqual([`worktree move ${RM_FOLDER} ${RM_ASIDE}`, `worktree move ${RM_ASIDE} ${RM_FOLDER}`, `worktree remove ${RM_FOLDER}`, `branch -D ${RM_BRANCH}`])
})

test('worktrees: a background session that is listed still after its stop keeps the folder and the branch, also where a move would not show it (B3.14)', async ($, on) => {
  const { w, pane } = await removable($, on, {}, { OS: '' })
  const stays = [{ cwd: RM_FOLDER, kind: 'background', sessionId: '5f3a9c1e-0000', status: 'busy' }]
  Object.defineProperty(w, 'agentsList', { get: () => stays, set: () => undefined })
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  await pressKey(pane, w, 'remove')
  expect(gits(w).filter(one => /worktree remove|branch -D/.test(one))).toEqual([])
  expect(await cardText(pane, 'repo')).toContain('5f3a9c1e')
})

test('worktrees: a failed removal shows git\'s first line, one past ten minutes says the folder may be half removed', async ($, on) => {
  const { w, pane } = await removable($, on, { 'worktree remove': { exitCode: 128, stderr: "error: failed to delete '.git': Permission denied\nmore" } })
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  await pressKey(pane, w, 'remove')
  expect(await cardText(pane, 'repo')).toContain("× Not removed: error: failed to delete '.git': Permission denied")
  expect(gits(w).at(-1)).toBe(`worktree remove ${RM_FOLDER}`)
  gitSays(w, { 'worktree remove': { exitCode: null } })
  await pressKey(pane, w, 'remove-retry')
  expect(await cardText(pane, 'repo')).toContain(`it ran past ten minutes: ${RM_FOLDER} may be half removed.`)
})

// A path longer than a row is broken there.
const spaceless = (text: string) => text.replace(/\s+/g, '')
const unwrapped = async (pane: any) => spaceless(await cardText(pane, 'repo'))

test('worktrees: a removal that git broke off and then forgot is told as half removed, to be deleted by hand, its branch and what the cockpit kept of it gone', async ($, on) => {
  const half = { 'worktree remove': { exitCode: 255, stderr: `error: failed to delete '${RM_FOLDER}': Filename too long\n` } }
  const { w, pane } = await removable($, on, half)
  linked(w, RM_FOLDER)
  w.detect = detect({ mainRoot: '/repo' })
  setPicked(w, { '/repo': SECOND, [RM_FOLDER]: D1 })
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  gitSays(w, { ...half, 'worktree list': { exitCode: 0, stdout: PORCELAIN(null) } })
  await pressKey(pane, w, 'remove')
  expect(await unwrapped(pane)).toContain(spaceless(`▲ ${RM_PIECE} is half removed: error: failed to delete '${RM_FOLDER}': Filename too long. Delete the rest by hand: ${RM_FOLDER}`))
  expect([await buttonsOf(pane, 'repo-row-'), gits(w).at(-1), pickedOf(w), w.toasts]).toEqual([['Copy', 'OK'], `branch -D ${RM_BRANCH}`, { '/repo': SECOND }, []])
  // The paths that Windows alone refuses are git's to delete.
  expect(w.procs.find(one => one.argv.includes('remove'))!.argv.slice(3, 5)).toEqual(['-c', 'core.longpaths=true'])
  await pressKey(pane, w, `remove-ok-${RM_PIECE}`)
  expect(await cardText(pane, 'repo')).not.toContain(RM_PIECE)
})

test("worktrees: half removed and with a branch that no default branch holds, both are told, and the branch stays", async ($, on) => {
  const half = { 'worktree remove': { exitCode: 255, stderr: 'error: Invalid argument' }, 'for-each-ref --contains=': { exitCode: 0, stdout: '' } }
  const { w, pane } = await removable($, on, half)
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  gitSays(w, { ...half, 'worktree list': { exitCode: 0, stdout: PORCELAIN(null) } })
  await pressKey(pane, w, 'remove')
  const text = await unwrapped(pane)
  expect([text.includes(spaceless(`Delete the rest by hand: ${RM_FOLDER}`)), text.includes(spaceless('Its branch is kept: its commits are not in main')), gits(w).at(-1)]).toEqual([true, true, `worktree remove ${RM_FOLDER}`])
})

test("worktrees: a folder whose .git file went in a removal cut off shows nothing of the main checkout's as its own, at either press", async ($, on) => {
  const { w, pane } = await removable($, on)
  const owners = { 'status ': { exitCode: 0, stdout: '?? owners-notes.txt\0 M src/owners-work.ts\0' }, 'rev-parse --show-prefix': { exitCode: 0, stdout: `.claude/worktrees/${RM_PIECE}/\n` } }
  const says = async () => {
    const text = await unwrapped(pane)
    return [text.includes(spaceless(`× Not removed: a removal of it broke off, and Git no longer knows the folder. Delete it by hand: ${RM_FOLDER}. Then: git worktree prune, and git branch -d ${RM_BRANCH}.`)), text.includes('owners-')]
  }
  gitSays(w, owners)
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  expect([await says(), await buttonsOf(pane, 'repo-row-')]).toEqual([[true, false], ['Copy', 'Retry', 'Keep it']])
  gitSays(w)
  await pressKey(pane, w, 'remove-retry')
  gitSays(w, owners)
  await pressKey(pane, w, 'remove')
  expect([await says(), gits(w)]).toEqual([[true, false], []])
})

test('worktrees: a branch that no default branch holds stays: the list says so, nothing asks for its deletion, and OK takes the row away (E3.173)', async ($, on) => {
  // Closed unmerged, or landed as a squash: git says the same of both.
  const { w, pane } = await removable($, on, { 'for-each-ref --contains=': { exitCode: 0, stdout: '' } })
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  const why = 'its commits are not in main or origin/main: not merged, or squashed into one new commit'
  expect(await cardText(pane, 'repo')).toContain(`▲ Its branch stays: ${why}`)
  expect(await cardText(pane, 'repo')).not.toContain('🌿 its branch')
  // No file of the owner's goes for it: the button is no forced one.
  expect(await buttonsOf(pane, 'repo-row-')).toEqual(['Copy', 'Remove', 'Keep it'])
  await pressKey(pane, w, 'remove')
  expect(gits(w)).toEqual([`worktree move ${RM_FOLDER} ${RM_ASIDE}`, `worktree move ${RM_ASIDE} ${RM_FOLDER}`, `worktree remove ${RM_FOLDER}`])
  const text = await cardText(pane, 'repo')
  expect(text).toContain(`✓ ${RM_PIECE} removed`)
  expect(text).toContain(`Its branch is kept: ${why}. Once it is not needed: git branch -D ${RM_BRANCH}`)
  expect(w.toasts).toEqual([])
  await pressKey(pane, w, `remove-ok-${RM_PIECE}`)
  expect(await cardText(pane, 'repo')).not.toContain(RM_PIECE)
})

test("worktrees: after one whose branch was kept, the buttons of the next one's list are that one's, and each OK takes its own row away", async ($, on) => {
  const other = '2026-12-11-other'
  const folder = `/repo/.claude/worktrees/${other}`
  const { w, pane } = await removable($, on, {
    'worktree list': { exitCode: 0, stdout: `${PORCELAIN()}worktree ${folder}\nHEAD c3\nbranch refs/heads/dforge/${other}\n\n` },
    'for-each-ref --contains=': { exitCode: 0, stdout: '' },
  })
  put(w, `${WORK}/${other}/plan.md`, LANDED(BUILT_OTHER))
  put(w, `${folder}/README.md`, 'x')
  await pressKey(pane, w, 'pane-refresh')
  const removes = (at: string) => [`worktree move ${at} ${at}.dforge-check`, `worktree move ${at}.dforge-check ${at}`, `worktree remove ${at}`]
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  await pressKey(pane, w, 'remove')
  await pressKey(pane, w, `remove-${other}`)
  expect(await buttonsOf(pane, 'repo-row-')).toEqual(['Copy', 'OK', 'Remove', 'Keep it'])
  await pressKey(pane, w, 'remove-keep')
  expect(await buttonsOf(pane, 'repo-row-')).toEqual(['Copy', 'Remove', 'OK'])
  await pressKey(pane, w, `remove-${other}`)
  await pressKey(pane, w, 'remove')
  expect(gits(w)).toEqual([...removes(RM_FOLDER), ...removes(folder)])
  await pressKey(pane, w, `remove-ok-${other}`)
  const text = await cardText(pane, 'repo')
  expect([text.includes(`✓ ${RM_PIECE} removed`), text.includes(`✓ ${other} removed`)]).toEqual([true, false])
})

test('worktrees: the empty folder a failed removal left goes at the next reading', async ($, on) => {
  const { w } = await removable($, on)
  for (const path of Object.keys(w.files)) if (path.startsWith(`${RM_FOLDER}/`)) delete w.files[path]
  w.emptyDirs.add(RM_FOLDER)
  await w.clock.advance(31_000)
  expect(w.calls).toContain(`remove ${RM_FOLDER}`)
})

test('worktrees: on Linux and macOS the list says a terminal standing in the folder is not seen', async ($, on) => {
  const { w, pane } = await removable($, on, {}, {})
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  expect(await cardText(pane, 'repo')).toContain('A terminal standing in it is not seen here.')
})

// ---- What Remove shows, what it refuses, what it leaves ----

const LOOK = `remove-${RM_PIECE}`
/** Files of the worktree, each with its size in bytes and the folders it stands in. */
const holds = (w: World, files: Record<string, number>, mtimeMs = NOW) => {
  for (const [path, size] of Object.entries(files)) put(w, `${RM_FOLDER}/${path}`, 'x'.repeat(size), mtimeMs)
}
/** Git's answer to what the worktree holds: `w.status`, and these ignored entries. */
const ignores = (w: World, ...names: string[]) => gitSays(w, { 'status ': { exitCode: 0, stdout: looseIn(w, ...names) } })
const goes = async (pane: any) => {
  const text = await cardText(pane, 'repo')
  return text.slice(text.indexOf('Goes with it:'), text.indexOf(' [ '))
}

test('worktrees: a look that git did not answer removes nothing, at either press; Retry looks again (A3.15, F3.58, G3.50)', async ($, on) => {
  const { w, pane } = await removable($, on)
  for (const [answer, why] of [
    [{ exitCode: 128, stderr: 'fatal: index file corrupt\nmore' }, 'fatal: index file corrupt.'],
    [{ exitCode: null, stderr: 'timed out after 30000 ms' }, 'timed out after 30000 ms.'],
    [{ exitCode: 0, stdout: '!! .env\0!! src/a.', isStdoutTruncated: true }, 'git lists more than the cockpit reads.'],
  ] as const) {
    gitSays(w, { 'status ': answer })
    await pressKey(pane, w, LOOK)
    expect(await cardText(pane, 'repo')).toContain(`× Not removed: what goes with it could not be read: ${why}`)
    expect(await buttonsOf(pane, 'repo-row-')).toEqual(['Copy', 'Retry', 'Keep it'])
    // The first look that works shows its list, and no more.
    gitSays(w)
    await pressKey(pane, w, 'remove-retry')
    expect([await goes(pane), gits(w)]).toEqual([`Goes with it: ◌ a build makes again: node_modules/, 2 KB 🌿 its branch ${RM_BRANCH}`, []])
    gitSays(w, { 'status ': answer })
    await pressKey(pane, w, 'remove')
    expect(await cardText(pane, 'repo')).toContain(`× Not removed: what goes with it could not be read: ${why}`)
    await pressKey(pane, w, 'remove-keep')
  }
  expect(gits(w)).toEqual([])
})

test("worktrees: Remove's two questions to git see untracked files whatever the owner's setting, and leave the owner's GIT_CONFIG_COUNT alone", async ($, on) => {
  const { w, pane } = await removable($, on)
  await pressKey(pane, w, LOOK)
  await pressKey(pane, w, 'remove')
  const asked = w.procs.filter(one => /^git .*(?:status --porcelain|worktree remove)/.test(one.argv.join(' ')))
  expect(asked.map(one => one.argv.slice(0, 7))).toEqual([['git', '-c', 'status.showUntrackedFiles=normal', '-c', 'core.longpaths=true', '--no-optional-locks', 'status'], ['git', '-c', 'status.showUntrackedFiles=normal', '-c', 'core.longpaths=true', '--no-optional-locks', 'status'], ['git', '-c', 'status.showUntrackedFiles=normal', '-c', 'core.longpaths=true', 'worktree', 'remove']])
  expect(w.procs.filter(one => 'GIT_CONFIG_COUNT' in one.env)).toEqual([])
})

test('worktrees: each ignored entry stands in the list by its whole path, as the disk has it, with its own size (G3.50, H3.20, F3.59)', async ($, on) => {
  const { w, pane } = await removable($, on)
  holds(w, { 'Dữ liệu/a.txt': 3072, '.env': 90, 'packages/api/.env': 40, 'packages/api/a.ts': 400_000, 'my notes.db': 2048, 'dist/a.js': 1024 })
  ignores(w, '.env', 'Dữ liệu/', 'dist/', 'my notes.db', 'node_modules/', 'packages/api/.env')
  await pressKey(pane, w, LOOK)
  expect(await goes(pane)).toBe(`Goes with it: ◌ ignored: .env 90 B, Dữ liệu/ 3 KB, my notes.db 2 KB, packages/api/.env 40 B ◌ a build makes again: dist/, node_modules/, 3 KB 🌿 its branch ${RM_BRANCH}`)
  // What cannot be looked at is said to be unknown, never nothing.
  w.failStat.add(`${RM_FOLDER}/.env`)
  w.failList.add(`${RM_FOLDER}/Dữ liệu`)
  await pressKey(pane, w, 'remove')
  expect(await goes(pane)).toContain('ignored: .env size not read, Dữ liệu/ size not read, my notes.db 2 KB')
  await pressKey(pane, w, 'remove')
  expect(gits(w).at(-1)).toBe(`branch -D ${RM_BRANCH}`)
})

test('worktrees: of a build among the sources the one .env is named, the rest counted, and no size is asked of what is not named (F3.59)', async ($, on) => {
  const { w, pane } = await removable($, on)
  const objects = Array.from({ length: 2000 }, (_, i) => `src/${i % 40}/f${String(i).padStart(4, '0')}.o`)
  holds(w, { 'packages/api/v1/.env': 40 })
  ignores(w, ...objects, 'packages/api/v1/.env', 'lib/a.o')
  const looked: string[] = []
  w.failStat = new (class extends Set<string> {
    has(path: string) {
      looked.push(path)
      return false
    }
  })()
  await pressKey(pane, w, LOOK)
  const text = await goes(pane)
  expect(text).toContain('ignored: packages/api/v1/.env 40 B, lib/a.o')
  expect(text).toContain(', and 1,998 more in src/ 🌿')
  expect(looked.filter(path => path.startsWith(`${RM_FOLDER}/`)).length).toBeLessThan(21)
})

/** Presses `key` and answers the lists of the worktree's folders in rounds, each once all that stand open were asked for: the folders of each round. */
async function inRounds(w: World, pane: any, key: string): Promise<string[][]> {
  const held: { path: string; go: () => void }[] = []
  w.holdList = path => (path.startsWith(`${RM_FOLDER}/`) ? new Promise(resolve => held.push({ path, go: resolve })) : undefined)
  const press = pane.press({ key })
  const rounds: string[][] = []
  for (await w.clock.advance(100); held.length > 0; await w.clock.advance(100)) {
    rounds.push(held.map(one => one.path.slice(RM_FOLDER.length + 1)))
    for (const one of held.splice(0)) one.go()
  }
  w.holdList = null
  await press
  return rounds
}

test('worktrees: the ignored entries are read side by side, and so are the folders under one, so many at a time; their sizes are the same', async ($, on) => {
  const { w, pane } = await removable($, on)
  // A hundred folders, each with one in it: 1 to 100 bytes there, 5,050 together.
  holds(w, Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`cache/${i}/in/a.o`, i + 1])))
  holds(w, { 'logs/a.log': 2048, 'dist/a.js': 1024 })
  ignores(w, 'cache/', 'logs/', 'dist/', 'node_modules/')
  const rounds = await inRounds(w, pane, LOOK)
  expect(await goes(pane)).toBe(`Goes with it: ◌ ignored: cache/ 4.9 KB, logs/ 2 KB ◌ a build makes again: dist/, node_modules/, 3 KB 🌿 its branch ${RM_BRANCH}`)
  expect(rounds[0]).toEqual(['cache', 'logs'])
  const below = rounds.map(one => one.filter(path => path.startsWith('cache/')).length)
  expect([below.reduce((sum, one) => sum + one, 0), Math.max(...below) <= 32, below.length < 12]).toEqual([200, true, true])
})

test('worktrees: past 20,000 files under one entry nothing more of it is counted or listed, and what was counted is the first of them (F3.59)', async ($, on) => {
  const { w, pane } = await removable($, on)
  holds(w, Object.fromEntries(Array.from({ length: 20_500 }, (_, i) => [i < 15_000 ? `node_modules/a/${i}` : `node_modules/b/${i}`, i < 15_000 ? 1 : 3])))
  holds(w, Object.fromEntries(Array.from({ length: 5 }, (_, i) => [`node_modules/c/${i}/in/a.js`, 1])))
  ignores(w, 'node_modules/')
  await pressKey(pane, w, LOOK)
  // Its one file of 2 KB from before, 15,000 of a byte and 5,000 of three.
  expect(await goes(pane)).toContain('a build makes again: node_modules/, over 31 KB')
  expect(w.calls.filter(one => one.startsWith(`list ${RM_FOLDER}/node_modules/c/`))).toEqual([])
})

test('worktrees: untracked and changed files are all named, ahead of what is ignored', async ($, on) => {
  const { w, pane } = await removable($, on)
  w.status = status({ untracked: 12, modified: 5 }, 0)
  holds(w, { 'untracked-0': 90, 'untracked-1': 3072 })
  await pressKey(pane, w, LOOK)
  const text = await goes(pane)
  expect(text).toContain('? 12 untracked: untracked-0 90 B, untracked-1 3 KB, untracked-2 size not read,')
  expect(text).toContain('untracked-11 size not read ● 5 changed: modified-0,')
  expect(text).toContain('modified-4 ◌ ')
})

/** A landed plan in a folder of its own in a project that ignores docs/dforge: the worktree's files, and what was copied back. */
async function copied($: any, on: any, there: Record<string, string>, here: Record<string, string>) {
  const { w, pane } = await removable($, on)
  delete w.files[`/repo/${D1}`]
  const at = `${WORK}/${RM_PIECE}`
  for (const [path, text] of Object.entries(there)) put(w, `${RM_FOLDER}/${at}/${path}`, text, NOW + 1000)
  for (const [path, text] of Object.entries({ ...here, 'plan.md': LANDED(UNMARKED) })) put(w, `/repo/${at}/${path}`, text, NOW + 60_000)
  gitSays(w, { 'status ': { exitCode: 0, stdout: looseIn(w, 'docs/dforge/') } })
  await w.clock.advance(31_000)
  return { w, pane, at }
}
const LACKS = '▲ the main checkout lacks, or has older: '
const WHOLE = { 'plan.md': 'p', 'verify.md': 'report', 'deferred.md': 'items', 'evidence/export.png': 'png' }

test("worktrees: the plan's files that the main checkout has not stand in a row of their own: copied in part, one folder too deep, and none when all were (A3.46)", async ($, on) => {
  const part = await copied($, on, WHOLE, {})
  await pressKey(part.pane, part.w, LOOK)
  expect(await goes(part.pane)).toContain(`${LACKS}deferred.md, evidence/export.png, verify.md ◌ ignored: docs/dforge/`)
  // It is told, not refused: the second press removes.
  await pressKey(part.pane, part.w, 'remove')
  expect(gits(part.w).length).toBe(REMOVED)
})
test("worktrees: the plan's own folders are read side by side too, and what the main checkout lacks is found in every one (A3.46)", async ($, on) => {
  const lacking = 'evidence/run-39/shot.png'
  const there = { ...WHOLE, ...Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`evidence/run-${i}/shot.png`, 'png'])) }
  const { w, pane } = await copied($, on, there, Object.fromEntries(Object.entries(there).filter(([path]) => path !== lacking)))
  const rounds = await inRounds(w, pane, LOOK)
  expect(await goes(pane)).toContain(`${LACKS}${lacking} ◌ ignored: docs/dforge/`)
  // Down to the piece one by one, the forty in two rounds, then the sizes from the top again.
  expect(rounds.length).toBeLessThan(16)
})

test("worktrees: the plan's files copied one folder too deep are lacking; copied whole, a note's own .gitignore aside, no row speaks of them (A3.46)", async ($, on) => {
  const deep = await copied($, on, WHOLE, Object.fromEntries(Object.entries(WHOLE).map(([path, text]) => [`${RM_PIECE}/${path}`, text])))
  await pressKey(deep.pane, deep.w, LOOK)
  expect(await goes(deep.pane)).toContain(`${LACKS}deferred.md, evidence/export.png, verify.md ◌`)
  for (const [path, text] of Object.entries(WHOLE)) if (path !== 'plan.md') put(deep.w, `/repo/${deep.at}/${path}`, text, NOW + 60_000)
  put(deep.w, `${RM_FOLDER}/${deep.at}/.gitignore`, '*handoff.md\n.gitignore\n', NOW)
  await pressKey(deep.pane, deep.w, 'remove-keep')
  await pressKey(deep.pane, deep.w, LOOK)
  expect(await goes(deep.pane)).not.toContain(LACKS)
})

test('worktrees: a file written in the worktree after its copy is told of; one that is only newer by its time, with the same words, is not; other pieces and the old layout too (A3.46)', async ($, on) => {
  const { w, pane, at } = await copied($, on, WHOLE, WHOLE)
  // The report went on after the copy; the design's copy was made with the worktree and never changed.
  put(w, `${RM_FOLDER}/${at}/verify.md`, 'REPORT', NOW + 90_000)
  put(w, `/repo/${WORK}/2026-12-09-0900-all/design.md`, 'design', NOW)
  put(w, `${RM_FOLDER}/${WORK}/2026-12-09-0900-all/design.md`, 'design', NOW + 90_000)
  await pressKey(pane, w, LOOK)
  expect(await goes(pane)).toContain(`${LACKS}verify.md ◌`)
  await pressKey(pane, w, 'remove-keep')
  // A second plan built on the same branch, a design that follows, a plan of the old layout.
  put(w, `${RM_FOLDER}/${WORK}/2026-12-11-0900-next/plan.md`, 'p', NOW + 90_000)
  put(w, `${RM_FOLDER}/${FOLDER}/2026-12-01-other.verify.md`, 'r', NOW + 90_000)
  await pressKey(pane, w, LOOK)
  expect(await goes(pane)).toContain(`${LACKS}plans/2026-12-01-other.verify.md, verify.md, work/2026-12-11-0900-next/plan.md ◌`)
})

test("worktrees: where git tracks docs/dforge only what it ignores there can be lacking, and what the branch's commits hold is not looked at (A3.46)", async ($, on) => {
  const { w, pane, at } = await copied($, on, { 'plan.md': 'p', 'verify.md': 'only committed here', 'evidence/run.log': 'log' }, {})
  gitSays(w, { 'status ': { exitCode: 0, stdout: looseIn(w, `${at}/evidence/run.log`) } })
  await pressKey(pane, w, LOOK)
  expect(await goes(pane)).toContain(`${LACKS}evidence/run.log ◌`)
})

test('worktrees: when git cannot say whether a default branch holds the commits, the folder goes and the branch stays', async ($, on) => {
  const { w, pane } = await removable($, on, { 'for-each-ref --contains=': { exitCode: 128, stderr: 'fatal: bad object' } })
  await pressKey(pane, w, LOOK)
  expect(await goes(pane)).toContain('▲ Its branch stays: whether main has its commits could not be asked')
  await pressKey(pane, w, 'remove')
  expect(gits(w).filter(one => one.startsWith('branch'))).toEqual([])
  expect(await cardText(pane, 'repo')).toContain(`Its branch is kept: whether main has its commits could not be asked. Once it is not needed: git branch -D ${RM_BRANCH}`)
})

test("worktrees: a branch that origin's default branch alone holds goes, whatever is out here; with no remote the plan's From line names the default branch (E3.173)", async ($, on) => {
  const { w, pane } = await removable($, on, { 'for-each-ref --contains=': { exitCode: 0, stdout: 'refs/remotes/origin/main\n' } })
  await pressKey(pane, w, LOOK)
  await pressKey(pane, w, 'remove')
  expect(gits(w).at(-1)).toBe(`branch -D ${RM_BRANCH}`)
  expect(w.toasts).toContain(`Removed ${RM_PIECE} and its branch.`)
  const asked = () => w.procs.filter(one => one.argv[1] === 'for-each-ref').map(one => one.argv.slice(2))
  // For the list at each press, and again once the folder has gone: a session that was stopped may have committed meanwhile.
  expect(asked()).toEqual(Array(3).fill([`--contains=refs/heads/${RM_BRANCH}`, '--format=%(refname)', 'refs/heads/main', 'refs/remotes/origin/main']))
  // No remote, so nobody but the plan names a default branch.
  w.detect = detect({ mainRoot: '/repo', branch: 'feat/x', defaultBranch: null, remote: null })
  put(w, `/repo/${D1}`, LANDED(UNMARKED).replace('**Landed:**', '**From:** trunk at abc1234\n**Landed:**'))
  w.procs = []
  put(w, `${RM_FOLDER}/README.md`, 'x')
  gitSays(w, { 'for-each-ref --contains=': { exitCode: 0, stdout: '' } })
  await w.clock.advance(31_000)
  await pressKey(pane, w, LOOK)
  expect(asked()).toEqual([[`--contains=refs/heads/${RM_BRANCH}`, '--format=%(refname)', 'refs/heads/trunk']])
  expect(await goes(pane)).toContain('▲ Its branch stays: its commits are not in trunk: not merged, or squashed into one new commit')
})

/** The owner's worktree, by Git's record of it, with its own copy of a plan. */
const ownersCopy = (w: World, text: string) => {
  linked(w, FEAT)
  put(w, '/repo/.git/worktrees/feat/gitdir', `${FEAT}/.git\n`, NOW)
  for (const dir of ['', '/docs', '/docs/dforge', `/${FOLDER}`]) w.dirs.add(`${FEAT}${dir}`)
  put(w, `${FEAT}/${D1}`, text, NOW)
}
const FROM_X = LANDED(UNMARKED).replace('**Landed:**', '**From:** feat/x at abc1234\n**Landed:**')
for (const [name, mains] of [['has no copy of its plan', null], ['has an older copy, not landed', UNMARKED]] as [string, string | null][]) {
  test(`worktrees: one that landed in a worktree of the owner's is offered for removal, compared with that one, and its branch goes once its base has it; the main checkout ${name} (E3.173)`, async ($, on) => {
    const { w, pane } = await removable($, on, { 'for-each-ref --contains=': { exitCode: 0, stdout: 'refs/heads/feat/x\n' } }, undefined, { files: mains === null ? {} : { [D1]: mains } })
    expect(await cardText(pane, 'repo')).not.toContain(RM_PIECE)
    // Its report has not come over: the owner's worktree is asked for it, not the main checkout.
    put(w, `${RM_FOLDER}/${D1}`, FROM_X, NOW)
    put(w, `${RM_FOLDER}/${REPORT}`, FINISHED_REPORT, NOW)
    for (const dir of ['/docs', '/docs/dforge', `/${FOLDER}`]) w.dirs.add(`${RM_FOLDER}${dir}`)
    ownersCopy(w, FROM_X)
    gitSays(w, { 'status ': { exitCode: 0, stdout: '!! docs/dforge/\0!! node_modules/\0' }, 'for-each-ref --contains=': { exitCode: 0, stdout: 'refs/heads/feat/x\n' } })
    await w.clock.advance(31_000)
    await pressKey(pane, w, LOOK)
    const said = await goes(pane)
    expect(said).toContain(`${FEAT} lacks, or has older: ${REPORT.replace('docs/dforge/', '')}`)
    expect(said).not.toContain('the main checkout lacks')
    expect(said).toContain(`🌿 its branch ${RM_BRANCH}`)
    expect(w.procs.filter(one => one.argv[1] === 'for-each-ref' && one.argv[2]!.startsWith('--contains')).map(one => one.argv.slice(4))).toEqual([['refs/heads/feat/x', 'refs/remotes/origin/feat/x', 'refs/heads/main', 'refs/remotes/origin/main']])
    await pressKey(pane, w, 'remove')
    expect(gits(w).at(-1)).toBe(`branch -D ${RM_BRANCH}`)
  })
}

for (const [name, isThis] of [['is stopped, and the folder and its branch go', false], ['that is this one is not', true]] as [string, boolean][]) {
  test(`worktrees: a background session that landed its plan in a worktree of the owner's and stands there still ${name} (F3.482)`, async ($, on) => {
    const { w, pane } = await removable($, on, {}, undefined, { files: {} })
    ownersCopy(w, FROM_X)
    const { detect: others } = w
    w.detect = (path: string) => (norm(path).startsWith(FEAT) ? detect({ root: FEAT, mainRoot: '/repo', branch: 'feat/x' }) : (others as any)(path))
    gitSays(w, { 'for-each-ref --contains=': { exitCode: 0, stdout: 'refs/heads/feat/x\n' } })
    w.agentsList = [
      { id: '5f3a9c1e', name: RM_PIECE, cwd: FEAT, kind: 'background', sessionId: isThis ? w.sessionId : '5f3a9c1e-0000', status: 'idle' } as any,
      // Two others there: one of another plan, and one that somebody opened under that name.
      { id: '77aa0011', name: '2026-12-11-0900-invoices', cwd: FEAT, kind: 'background', sessionId: '77aa0011-0000', status: 'idle' } as any,
      { name: RM_PIECE, cwd: FEAT, kind: 'interactive', sessionId: '1a2b3c4d-0000', status: 'idle' } as any,
    ]
    await w.clock.advance(31_000)
    await pressKey(pane, w, `remove-${RM_PIECE}`)
    expect((await goes(pane)).includes('5f3a9c1e')).toBe(!isThis)
    await pressKey(pane, w, 'remove')
    expect([w.procs.filter(one => one.argv[1] === 'stop').map(one => one.argv[2]), gits(w).at(-1)]).toEqual([isThis ? [] : ['5f3a9c1e'], `branch -D ${RM_BRANCH}`])
  })
}

test("worktrees: a plan that waits in the owner's worktree offers no removal, and a branch that its base lacks stays, by the names of both (E3.173)", async ($, on) => {
  const { w, pane } = await removable($, on, {}, undefined, { files: {} })
  ownersCopy(w, FROM_X.replace(/\n\*\*Landed:\*\* .*/, ''))
  await w.clock.advance(31_000)
  expect(await cardText(pane, 'repo')).not.toContain(RM_PIECE)
  ownersCopy(w, FROM_X)
  gitSays(w, { 'for-each-ref --contains=': { exitCode: 0, stdout: '' } })
  await w.clock.advance(31_000)
  await pressKey(pane, w, LOOK)
  expect(await goes(pane)).toContain('▲ Its branch stays: its commits are not in feat/x, origin/feat/x, main or origin/main: not merged, or squashed into one new commit')
})

test('worktrees: a commit that a stopped session made at the last moment keeps the branch', async ($, on) => {
  const { w, pane } = await removable($, on)
  await pressKey(pane, w, LOOK)
  const said = w.onProc!
  let hasGone = false
  w.onProc = argv => {
    if (argv.includes('remove')) hasGone = true
    return hasGone && argv[1] === 'for-each-ref' ? { exitCode: 0, stdout: '', stderr: '' } : said(argv)
  }
  await pressKey(pane, w, 'remove')
  expect(gits(w).at(-1)).toBe(`worktree remove ${RM_FOLDER}`)
  expect(await cardText(pane, 'repo')).toContain('Its branch is kept: its commits are not in main')
})

test("worktrees: a folder that git never moves is told in git's words at the first try, a submodule's with the way by hand", async ($, on) => {
  const { w, pane } = await removable($, on, { 'worktree move': { exitCode: 128, stderr: 'fatal: working trees containing submodules cannot be moved or removed\n' } })
  w.agentsList = [{ cwd: RM_FOLDER, kind: 'background', sessionId: '5f3a9c1e-0000', status: 'idle' }]
  await pressKey(pane, w, LOOK)
  await pressKey(pane, w, 'remove')
  expect(await cardText(pane, 'repo')).toContain(`× Not removed: fatal: working trees containing submodules cannot be moved or removed. By hand: git worktree remove --force .claude/worktrees/${RM_PIECE}`)
  expect(gits(w)).toEqual([`worktree move ${RM_FOLDER} ${RM_ASIDE}`])
  gitSays(w, { 'worktree move': { exitCode: 128, stderr: "fatal: cannot move a locked working tree, lock reason: on a stick\nuse 'move -f -f' to override or unlock first" } })
  // The session was stopped: what goes has changed, and is shown again first.
  await pressKey(pane, w, 'remove-retry')
  await pressKey(pane, w, 'remove')
  expect(await cardText(pane, 'repo')).toContain('× Not removed: fatal: cannot move a locked working tree, lock reason: on a stick')
  expect(await cardText(pane, 'repo')).not.toContain('By hand')
})

test("worktrees: an open session of the owner's in the folder is told at either press: no list, nobody stopped", async ($, on) => {
  const { w, pane } = await removable($, on)
  const theirs = { cwd: RM_FOLDER, kind: 'interactive', sessionId: '1a2b3c4d-0000', status: 'idle' }
  const background = { cwd: RM_FOLDER, kind: 'background', sessionId: '5f3a9c1e-0000', status: 'busy' }
  w.agentsList = [background, theirs]
  await pressKey(pane, w, LOOK)
  expect(await cardText(pane, 'repo')).toContain('In use: session 1a2b3c4d stands in it. Leave it there, or close it, then Retry.')
  expect(await cardText(pane, 'repo')).not.toContain('Goes with it')
  w.agentsList = [background]
  await pressKey(pane, w, 'remove-retry')
  expect(await goes(pane)).toContain('■ background session 5f3a9c1e will be stopped')
  // It came back between the presses.
  w.agentsList = [background, theirs]
  await pressKey(pane, w, 'remove')
  expect(await cardText(pane, 'repo')).toContain('In use: session 1a2b3c4d stands in it.')
  expect([w.procs.filter(one => one.argv[1] === 'stop'), gits(w)]).toEqual([[], []])
})

for (const [name, os, act] of [
  ['on Windows Remove goes on, for the trial move holds whoever stands there', { OS: 'Windows_NT' }, async (w: World, pane: any) => {
    await pressKey(pane, w, 'remove')
    expect(gits(w).length).toBe(REMOVED)
  }],
  ['elsewhere the second press is refused with the way by hand', {}, async (w: World, pane: any) => {
    await pressKey(pane, w, 'remove')
    expect(await cardText(pane, 'repo')).toContain(`× Not removed: who stands in it could not be listed. Retry, or by hand: git worktree remove .claude/worktrees/${RM_PIECE}`)
    expect([await buttonsOf(pane, 'repo-row-'), gits(w)]).toEqual([['Copy', 'Retry', 'Keep it'], []])
    w.agentsList = []
    await pressKey(pane, w, 'remove-retry')
    expect(await goes(pane)).not.toContain('could not be listed')
    await pressKey(pane, w, 'remove')
    expect(gits(w).length).toBe(REMOVED)
  }],
] as [string, Record<string, string>, (w: World, pane: any) => Promise<void>][]) {
  test(`worktrees: with sessions that cannot be listed the list says so and nobody is stopped; ${name}`, async ($, on) => {
    const { w, pane } = await removable($, on, {}, os)
    w.agentsList = { error: 'no' } as any
    await pressKey(pane, w, LOOK)
    expect(await goes(pane)).toContain('▲ who stands in it could not be listed: no session is stopped')
    await act(w, pane)
    expect(w.procs.filter(one => one.argv[1] === 'stop')).toEqual([])
  })
}
