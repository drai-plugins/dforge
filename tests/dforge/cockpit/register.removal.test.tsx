import { expect, test } from 'claude-code/testing'
import type { World } from './register.fixture'
import { LANDED, MINUTE, PORCELAIN, RM_ASIDE, RM_BRANCH, RM_FOLDER, RM_PIECE, RM_RECORD, buttonsOf, cardText, gitSays, gits, pressKey, put, removable, rowText, UNMARKED } from './register.fixture'

const LOOK = `remove-${RM_PIECE}`
// A path longer than a row is broken there.
const spaceless = (text: string) => text.replace(/\s+/g, '')
const unwrapped = async (pane: any) => spaceless(await cardText(pane, 'repo'))
/** What is left under the worktree's folder, its links too. */
const left = (w: World) => [...Object.keys(w.files), ...Object.keys(w.links), ...w.dirs].filter(path => path === RM_FOLDER || path.startsWith(`${RM_FOLDER}/`)).sort()

/** Links as an install lays them, to a store beside the worktree and to one outside the project, with a file behind each. */
function installed(w: World) {
  put(w, '/store/left-pad/index.js', 'store')
  put(w, `${RM_FOLDER}/packages/ui/src/index.js`, 'ui')
  put(w, `${RM_FOLDER}/node_modules/.pnpm/left-pad@1/index.js`, 'x')
  Object.assign(w.links, { [`${RM_FOLDER}/node_modules/left-pad`]: '/store/left-pad', [`${RM_FOLDER}/node_modules/.pnpm/node_modules/deep/left-pad`]: '/store/left-pad', [`${RM_FOLDER}/node_modules/ui`]: `${RM_FOLDER}/packages/ui` })
  for (const dir of ['', '/deep']) w.dirs.add(`${RM_FOLDER}/node_modules/.pnpm/node_modules${dir}`)
}

test('worktrees: the links and folders that git leaves on Windows go with the worktree, and nothing that a link leads to (F3.341)', async ($, on) => {
  const { w, pane } = await removable($, on)
  installed(w)
  await pressKey(pane, w, LOOK)
  await pressKey(pane, w, 'remove')
  expect([left(w), w.files['/store/left-pad/index.js']?.text, gits(w).at(-1), w.toasts]).toEqual([[], 'store', `branch -D ${RM_BRANCH}`, [`Removed ${RM_PIECE} and its branch.`]])
  expect(w.calls.filter(call => /^remove .*store/.test(call))).toEqual([])
})

test('worktrees: a file that git left keeps the rest of its folder, links too, and its path is told (F3.341)', async ($, on) => {
  const { w, pane } = await removable($, on, { 'worktree remove': { exitCode: 0, stays: ['node_modules/.pnpm/left-pad@1/index.js'] } })
  installed(w)
  await pressKey(pane, w, LOOK)
  await pressKey(pane, w, 'remove')
  const file = `${RM_FOLDER}/node_modules/.pnpm/left-pad@1/index.js`
  expect(await unwrapped(pane)).toContain(spaceless(`▲ ${RM_PIECE} is half removed: ${file} is still there. Delete the rest by hand: ${RM_FOLDER}`))
  expect([w.files[file]?.text, Object.keys(w.links).length, w.toasts, await buttonsOf(pane, 'repo-row-')]).toEqual(['x', 3, [], ['Copy', 'OK']])
})

test("worktrees: what an earlier removal left of a landed plan's folder goes at the next reading while no file is in it (F3.341)", async ($, on) => {
  const { w } = await removable($, on)
  installed(w)
  w.onProc!(['git', 'worktree', 'remove', RM_FOLDER])
  expect(left(w).length > 3).toBe(true)
  put(w, `${RM_FOLDER}/node_modules/mine.txt`, 'mine')
  await w.clock.advance(31_000)
  expect([w.files[`${RM_FOLDER}/node_modules/mine.txt`]?.text, Object.keys(w.links).length]).toEqual(['mine', 3])
  delete w.files[`${RM_FOLDER}/node_modules/mine.txt`]
  await w.clock.advance(31_000)
  expect([left(w), w.files['/store/left-pad/index.js']?.text]).toEqual([[], 'store'])
})

/** Git's record of the worktree, last written `ago` before now: it names `at`. */
const records = (w: World, at: string, ago = 0) => put(w, RM_RECORD, `${at}/.git\n`, w.clock.now() - ago)
const MOVES_BACK = `worktree move ${RM_ASIDE} ${RM_FOLDER}`

test('worktrees: a removal cut off between its two moves gets its folder its name back a minute later, and its row (F3.342)', async ($, on) => {
  const { w, pane } = await removable($, on)
  // The terminal was closed after the first move.
  w.onProc!(['git', 'worktree', 'move', RM_FOLDER, RM_ASIDE])
  records(w, RM_ASIDE)
  await w.clock.advance(35_000)
  // Another session may be about to move it back itself.
  expect([gits(w), (await buttonsOf(pane, 'repo-row-'))]).toEqual([[], ['Copy']])
  await w.clock.advance(60_000)
  expect([gits(w), await buttonsOf(pane, 'repo-row-'), w.files[`${RM_FOLDER}/README.md`]?.text]).toEqual([[MOVES_BACK], ['Copy', 'Remove'], 'x'])
  await pressKey(pane, w, LOOK)
  await pressKey(pane, w, 'remove')
  expect([left(w), w.toasts]).toEqual([[], [`Removed ${RM_PIECE} and its branch.`]])
})

test('worktrees: a folder with the name of a trial move stays where it is while the worktree has a folder of its own name, or git gives it another branch (F3.342)', async ($, on) => {
  const { w } = await removable($, on)
  put(w, `${RM_ASIDE}/README.md`, 'aside')
  records(w, RM_ASIDE, 600_000)
  await w.clock.advance(31_000)
  expect(gits(w)).toEqual([])
  w.onProc!(['git', 'worktree', 'remove', RM_FOLDER])
  records(w, RM_ASIDE, 600_000)
  gitSays(w, { 'worktree list': { exitCode: 0, stdout: PORCELAIN(RM_ASIDE).replace(RM_BRANCH, 'dforge/other') } })
  await w.clock.advance(31_000)
  expect([gits(w), w.files[`${RM_ASIDE}/README.md`]?.text]).toEqual([[], 'aside'])
})

test('worktrees: Retry after a move back that was refused says where the folder is, and removes it once it has its name again (F3.342)', async ($, on) => {
  const { w, pane } = await removable($, on, { [MOVES_BACK]: { exitCode: 128, stderr: 'fatal: failed to move: Permission denied' } })
  records(w, RM_FOLDER)
  await pressKey(pane, w, LOOK)
  await pressKey(pane, w, 'remove')
  expect(await unwrapped(pane)).toContain(spaceless(`× Not removed: the folder is now at ${RM_ASIDE}, and nothing else ran. It gets its name back by itself in a minute or two: Retry then.`))
  await pressKey(pane, w, 'remove-retry')
  expect(await unwrapped(pane)).toContain(spaceless(`× Not removed: a removal of it broke off, and its folder is at ${RM_ASIDE}.`))
  gitSays(w)
  await w.clock.advance(95_000)
  expect(gits(w).at(-1)).toBe(MOVES_BACK)
  // The owner has seen what goes, and it is the same.
  await pressKey(pane, w, 'remove-retry')
  expect([left(w), w.toasts]).toEqual([[], [`Removed ${RM_PIECE} and its branch.`]])
})

const OTHER_PIECE = '2026-12-11-sort-orders'
/** A second landed plan whose worktree is still there. */
async function withAnother($: any, on: any) {
  const given = await removable($, on)
  const { w } = given
  const folder = RM_FOLDER.replace(RM_PIECE, OTHER_PIECE)
  w.dirs.add(folder)
  put(w, `${folder}/README.md`, 'x')
  put(w, `docs/dforge/plans/${OTHER_PIECE}.md`, LANDED(UNMARKED))
  gitSays(w, { 'worktree list': { exitCode: 0, stdout: `${PORCELAIN()}worktree ${folder}\nHEAD c3\nbranch refs/heads/dforge/${OTHER_PIECE}\n\n` } })
  await w.clock.advance(31_000)
  return given
}

test('worktrees: Remove beside the look at another worktree, or its removal, starts nothing and says so; the first goes on', async ($, on) => {
  const { w, pane } = await withAnother($, on)
  const other = `remove-${OTHER_PIECE}`
  await Promise.all([pane.press({ key: LOOK }), pane.press({ key: other })])
  await w.clock.advance(1000)
  const SAID = `what goes with ${RM_PIECE} is being read. Press again once that is done.`
  expect([w.logs, await cardText(pane, 'repo').then(text => text.includes('Goes with it:'))]).toEqual([[SAID], true])
  // The button of the other row was drawn before this one began to go.
  await Promise.all([pane.press({ key: 'remove' }), pane.press({ key: other })])
  await w.clock.advance(MINUTE)
  expect([w.logs.length, w.toasts, gits(w).filter(call => call.includes(OTHER_PIECE))]).toEqual([2, [`Removed ${RM_PIECE} and its branch.`], []])
})

/** What another process of the plugin left in its place: a removal at work that none of this one's presses is behind. */
function cutOff(on: any, kind: 'reading' | 'removing') {
  const host = { isCut: false }
  on('state.get', { plugin: 'dforge', key: 'removals' }, async (_: unknown, e: any, next: any) => {
    const kept = await next(e)
    const { shape, value } = kept.value.value ?? {}
    return host.isCut && Array.isArray(value) ? { value: { ...kept.value, value: { shape, value: value.map((one: any) => ({ ...one, step: { kind } })) } } } : kept
  })
  on('state.set', { plugin: 'dforge', key: 'removals' }, (_: unknown, e: any, next: any) => {
    // Until this process gives the row back, which a reading that changes nothing of it does not.
    if (!JSON.stringify(e.value).includes(`"${kind}"`)) host.isCut = false
    return next(e)
  })
  return host
}
const BROKE = `${RM_PIECE}: its removal broke off. Press Remove to look again: nothing goes by that press.`

test('worktrees: a removal that a fresh load of the plugin cut off is waited for as long as git was given, then its row is back; the next press only looks', async ($, on) => {
  const host = cutOff(on, 'removing')
  const { w, pane } = await removable($, on)
  records(w, RM_FOLDER)
  host.isCut = true
  // In steps: a reading that a leap of the clock fell into counts as a slow one, and the next comes late.
  const waits = async (minutes: number) => {
    for (let k = 0; k < 2 * minutes; k += 1) await w.clock.advance(MINUTE / 2)
  }
  await waits(9)
  expect([w.logs, (await cardText(pane, 'repo')).includes('removing…'), await pane.find({ key: LOOK })]).toEqual([[], true, undefined])
  await waits(2)
  expect([w.logs, (await cardText(pane, 'repo')).includes('removing…')]).toEqual([[BROKE], false])
  await pressKey(pane, w, LOOK)
  expect([gits(w), (await cardText(pane, 'repo')).includes('Goes with it:')]).toEqual([[], true])
  await pressKey(pane, w, 'remove')
  await w.clock.advance(MINUTE)
  expect([w.toasts, w.logs]).toEqual([[`Removed ${RM_PIECE} and its branch.`], [BROKE]])
})

test('worktrees: a look that a fresh load cut off removed nothing: its row is back with the next reading', async ($, on) => {
  const host = cutOff(on, 'reading')
  const { w, pane } = await removable($, on)
  records(w, RM_FOLDER)
  host.isCut = true
  await w.clock.advance(31_000)
  expect([w.logs, gits(w), (await pane.find({ key: LOOK }))?.props.label]).toEqual([[BROKE], [], 'Remove'])
})

test('worktrees: a removal that git went through with after the fresh load has no row any more, and its branch is named', async ($, on) => {
  const host = cutOff(on, 'removing')
  const { w, pane } = await removable($, on)
  records(w, RM_FOLDER)
  host.isCut = true
  await w.clock.advance(MINUTE)
  expect(w.logs).toEqual([])
  w.onProc!(['git', 'worktree', 'remove', RM_FOLDER])
  await w.clock.advance(31_000)
  expect([w.logs, (await rowText(pane, 'repo')).join(' ').includes(RM_PIECE), gits(w)]).toEqual([[`${RM_PIECE}: its removal broke off, and Git has its worktree no more. Look whether its branch is still there: git branch --list ${RM_BRANCH}.`], false, []])
})

/** The worktree's folder deleted by hand: git keeps its record. */
async function deleted(w: World) {
  w.onProc!(['git', 'worktree', 'remove', RM_FOLDER])
  records(w, RM_FOLDER, 600_000)
  await w.clock.advance(31_000)
}

test("worktrees: a landed worktree whose folder was deleted by hand has its row; Remove takes git's record of that one alone, and its branch (F3.343)", async ($, on) => {
  const { w, pane } = await removable($, on)
  await deleted(w)
  expect(await buttonsOf(pane, 'repo-row-')).toEqual(['Copy', 'Remove'])
  await pressKey(pane, w, LOOK)
  expect(await cardText(pane, 'repo')).toContain('Its folder is gone already. Goes with it: its branch, nothing else.')
  expect(gits(w)).toEqual([])
  await pressKey(pane, w, 'remove')
  // By its name: `git worktree prune` would forget the owner's on a drive that is not plugged in.
  expect([gits(w), w.files[RM_RECORD]]).toEqual([[`worktree remove ${RM_FOLDER}`, `branch -D ${RM_BRANCH}`], undefined])
  expect([w.toasts, await buttonsOf(pane, 'repo-row-')]).toEqual([[`Removed ${RM_PIECE} and its branch.`], ['Copy']])
})

test('worktrees: of a folder deleted by hand the branch stays that no default branch holds (F3.343)', async ($, on) => {
  const { w, pane } = await removable($, on, { 'for-each-ref --contains=': { exitCode: 0, stdout: '' } })
  await deleted(w)
  await pressKey(pane, w, LOOK)
  const text = await cardText(pane, 'repo')
  expect([text.includes("Its folder is gone already. Goes with it: nothing but Git's note of it."), text.includes('▲ Its branch stays: its commits are not in main')]).toEqual([true, true])
  await pressKey(pane, w, 'remove')
  expect(gits(w)).toEqual([`worktree remove ${RM_FOLDER}`])
})

test('worktrees: a folder that is not there is offered only when git calls it gone, and no trial move has it (F3.343)', async ($, on) => {
  const { w, pane } = await removable($, on)
  await deleted(w)
  const says = async (stdout: string) => {
    gitSays(w, { 'worktree list': { exitCode: 0, stdout } })
    await w.clock.advance(31_000)
    return buttonsOf(pane, 'repo-row-')
  }
  const gone = PORCELAIN(RM_FOLDER, true)
  expect(await says(gone.replace(/prunable .*/, 'locked'))).toEqual(['Copy'])
  // Cut off within the move itself: the folder has the other name, and git does not know it yet.
  put(w, `${RM_ASIDE}/README.md`, 'aside')
  expect(await says(gone)).toEqual(['Copy'])
  expect([gits(w), w.files[`${RM_ASIDE}/README.md`]?.text]).toEqual([[], 'aside'])
  delete w.files[`${RM_ASIDE}/README.md`]
  w.dirs.delete(RM_ASIDE)
  expect(await says(gone)).toEqual(['Copy', 'Remove'])
  // Somebody else is quicker.
  gitSays(w, { 'worktree list': { exitCode: 0, stdout: PORCELAIN(null) } })
  await pressKey(pane, w, LOOK)
  expect(await cardText(pane, 'repo')).toContain('× Not removed: it is not there any more, and Git does not list it: somebody else has removed it.')
})

const INNER = `${RM_FOLDER}/.claude/worktrees/o1-p1`
/** A repository in an ignored folder, one in a `dist/`, and a worktree of this repository inside the one that goes. */
function nests(w: World, inner = '?? unsaved.txt\0') {
  put(w, `${RM_FOLDER}/nested/.git/HEAD`, 'ref: refs/heads/main')
  put(w, `${RM_FOLDER}/nested/only-here.txt`, 'only here')
  put(w, `${RM_FOLDER}/dist/.git`, 'gitdir: /elsewhere')
  put(w, `${RM_FOLDER}/node_modules/pkg/.git/HEAD`, 'x')
  put(w, `${INNER}/unsaved.txt`, 'unsaved')
  gitSays(w, {
    'worktree list': { exitCode: 0, stdout: `${PORCELAIN()}worktree ${INNER}\nHEAD c3\nbranch refs/heads/o1-p1\n\nworktree ${RM_FOLDER}-2\nHEAD d4\nbranch refs/heads/other\n\n` },
    'status ': { exitCode: 0, stdout: '!! .claude/worktrees/o1-p1/\0!! dist/\0!! nested/\0!! node_modules/\0' },
  })
  const said = w.onProc!
  const isInner = () => w.procs.at(-1)?.cwd === INNER
  w.onProc = argv => (isInner() && argv.includes('status') ? { exitCode: 0, stdout: inner, stderr: '' } : said(argv))
}

test('worktrees: a repository and another worktree inside the one that goes have a row each, and only Force remove takes them (F3.344)', async ($, on) => {
  const { w, pane } = await removable($, on)
  nests(w)
  await pressKey(pane, w, LOOK)
  const text = await cardText(pane, 'repo')
  const rows = ['▲ .claude/worktrees/o1-p1/ is a worktree of its own, with changes', '▲ dist/ is a Git repository of its own', '▲ nested/ is a Git repository of its own']
  expect(rows.map(row => text.indexOf(row) > 0 && text.indexOf(row) < text.indexOf('◌ ignored:'))).toEqual([true, true, true])
  expect([text.includes('node_modules/ is'), text.includes(`${RM_PIECE}-2`)]).toEqual([false, false])
  expect(await buttonsOf(pane, 'repo-row-')).toEqual(['Copy', 'Force remove', 'Keep it'])
  await pressKey(pane, w, 'remove-force')
  // Git asks for no force over what it ignores, and gets none: a file that came since still stops it.
  expect(gits(w).slice(2)).toEqual([`worktree remove ${RM_FOLDER}`, `branch -D ${RM_BRANCH}`])
})

test('worktrees: a repository deeper in an untracked folder has a row as well, for its commits are nowhere else (F3.349)', async ($, on) => {
  const { w, pane } = await removable($, on)
  put(w, `${RM_FOLDER}/vendor/lib/.git/HEAD`, 'ref: refs/heads/main')
  put(w, `${RM_FOLDER}/vendor/read.txt`, 'x')
  gitSays(w, { 'status ': { exitCode: 0, stdout: '?? vendor/\0?? notes.txt\0' }, 'ls-files ': { exitCode: 0, stdout: 'vendor/lib/\0' } })
  await pressKey(pane, w, LOOK)
  const text = await cardText(pane, 'repo')
  expect([text.includes('▲ vendor/lib/ is a Git repository of its own'), text.includes('vendor/ is')]).toEqual([true, false])
  // Git is asked for the repositories alone: the names of all files there may be more than the host hands on, and one behind the cut would go with no word.
  expect(w.procs.find(one => one.argv.includes('ls-files'))?.argv.slice(-2)).toEqual(['--', ':(glob)**/'])
})

test('worktrees: a repository deeper in an ignored folder has a row too, and nothing that an install lays or that stands in it (F3.350)', async ($, on) => {
  const { w, pane } = await removable($, on)
  put(w, `${RM_FOLDER}/artifacts/framework/lib/.git/HEAD`, 'ref: refs/heads/main')
  put(w, `${RM_FOLDER}/artifacts/framework/lib/vendor/sub/.git`, 'gitdir: ../../.git/modules/sub')
  put(w, `${RM_FOLDER}/artifacts/framework/worktree/.git`, 'gitdir: /elsewhere')
  put(w, `${RM_FOLDER}/node_modules/pkg/.git/HEAD`, 'x')
  gitSays(w, { 'status ': { exitCode: 0, stdout: '!! artifacts/\0!! node_modules/\0' } })
  await pressKey(pane, w, LOOK)
  const text = await cardText(pane, 'repo')
  expect(['lib/', 'worktree/', 'lib/vendor/sub/'].map(name => text.includes(`▲ artifacts/framework/${name} is a Git repository of its own`))).toEqual([true, true, false])
  expect([text.includes('pkg'), await buttonsOf(pane, 'repo-row-')]).toEqual([false, ['Copy', 'Force remove', 'Keep it']])
})

test('worktrees: a list of such repositories that the host cut short lets nothing go (F3.349)', async ($, on) => {
  const { w, pane } = await removable($, on)
  put(w, `${RM_FOLDER}/vendor/read.txt`, 'x')
  gitSays(w, { 'status ': { exitCode: 0, stdout: '?? vendor/\0' }, 'ls-files ': { exitCode: 0, stdout: 'vendor/lib/\0', isStdoutTruncated: true } as any })
  await pressKey(pane, w, LOOK)
  expect(await cardText(pane, 'repo')).toContain('what goes with it could not be read')
  expect(await buttonsOf(pane, 'repo-row-')).not.toContain('Remove')
})

test('worktrees: a repository that came between the presses is told, and nothing goes (F3.344)', async ($, on) => {
  const { w, pane } = await removable($, on)
  await pressKey(pane, w, LOOK)
  expect(await buttonsOf(pane, 'repo-row-')).toEqual(['Copy', 'Remove', 'Keep it'])
  nests(w, '')
  await pressKey(pane, w, 'remove')
  const text = await cardText(pane, 'repo')
  expect([text.includes('Changed since you looked: 3 more checkouts in it, .claude/worktrees/o1-p1/, dist/, nested/.'), text.includes('▲ .claude/worktrees/o1-p1/ is a worktree of its own ')]).toEqual([true, true])
  expect([gits(w), await buttonsOf(pane, 'repo-row-')]).toEqual([[], ['Copy', 'Force remove', 'Keep it']])
})

test('worktrees: a look at the worktrees that git does not answer removes nothing (F3.344)', async ($, on) => {
  const { w, pane } = await removable($, on)
  gitSays(w, { 'worktree list': { exitCode: 128, stderr: 'fatal: broken' } })
  await pressKey(pane, w, LOOK)
  expect(await cardText(pane, 'repo')).toContain('× Not removed: what goes with it could not be read: fatal: broken.')
})

test('worktrees: of an ignored folder that is a link the link alone goes: no size of what it leads to, and no repository there is said to go (F3.345)', async ($, on) => {
  const { w, pane } = await removable($, on)
  put(w, '/store/.git/HEAD', 'x')
  put(w, '/store/big.bin', 'x'.repeat(5000))
  w.links[`${RM_FOLDER}/store`] = '/store'
  gitSays(w, { 'status ': { exitCode: 0, stdout: '!! store/\0' } })
  await pressKey(pane, w, LOOK)
  const text = await cardText(pane, 'repo')
  expect([text.includes('◌ ignored: store/ 0 B'), text.includes('of its own'), await buttonsOf(pane, 'repo-row-')]).toEqual([true, false, ['Copy', 'Remove', 'Keep it']])
  await pressKey(pane, w, 'remove')
  expect([left(w), w.files['/store/big.bin']?.text.length]).toEqual([[], 5000])
})
