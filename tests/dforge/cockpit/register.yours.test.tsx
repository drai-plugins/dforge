// The owner's own worktrees under `.claude/worktrees/`, where Claude Code puts those it makes, beside the ones that dforge makes there.
import { expect, test } from 'claude-code/testing'
import type { World } from './register.fixture'
import {
  BUILT_IN, CLOSED, D1, FEAT, IN_PIECE, IN_WORKTREE, LANDED, PLAN_TEXT, REMOVED, RM_FOLDER, RM_PIECE, SETTLE, START_THERE, TURN, UNMARKED, answered, buttonsOf, cardText, commandOf, defers, detect, gits, pressKey, prompts, put, removable, rowText, runSession, says, turnEnd,
} from './register.fixture'

const HOLD = '/repo/.claude/worktrees'
const MINE = `${HOLD}/mine`
/** A linked worktree by its own `.git` file and Git's record of it. */
const recorded = (folder: string): Record<string, string> => {
  const own = `/repo/.git/worktrees/${folder.split('/').pop()}`
  return { [`${folder}/.git`]: `gitdir: ${own}\n`, [`${own}/commondir`]: '../..\n', [`${own}/gitdir`]: `${folder}/.git\n` }
}
const isUnder = (path: string, folder: string) => `${path.replace(/\\/g, '/')}/`.startsWith(`${folder}/`)
/** The session stands in the linked worktree at `folder`; the engine describes each checkout by its own folder. */
function standsAt(w: World, folder: string) {
  w.sessionRoot = folder
  w.detect = ((path: string) => (isUnder(path, folder) ? detect({ root: folder, mainRoot: '/repo', branch: 'feat/mine' }) : detect({ mainRoot: '/repo', branch: 'main' }))) as any
}
/** Git's list has the worktree `mine` too, as long as its folder is there. */
function listsMine(w: World) {
  const answers = w.onProc!
  w.onProc = argv => {
    const said = answers(argv) as any
    return argv[0] === 'git' && commandOf(argv) === 'worktree list --porcelain' ? { ...said, stdout: `${said.stdout}worktree ${MINE}\nHEAD c3\nbranch refs/heads/feat/mine\n\n` } : said
  }
}
const removeRows = async (pane: any) => (await buttonsOf(pane, 'repo-row-')).filter(one => one.includes('emove'))

const DESIGN = IN_PIECE('2026-12-21-0900-gallery', 'design.md')
const PROGRAMME = IN_PIECE('2026-12-20-0900-programme', 'design.md')
const NOT_PLANNED = '# Gallery characters\n\n**Status:** not planned\n\n## Asked\n\n1. a'
const IN_PARTS = ['# The programme', '', '**Status:** partly planned — 1 of 3 parts', '', '## Asked', '', '1. a', '', '## Roadmap', '', '| Part | Asks | Areas it changes | Depends on | Folder |', '|---|---|---|---|---|', '| 1 The store | 1 | a | - | `docs/dforge/work/2026-12-20-1000-store` |', '| 2 The list | 1 | a | 3 | |', '| 3 The layout | 1 | a | 1 | |'].join('\n')
const designs = async (pane: any) => (await rowText(pane, 'plans')).map(row => row.trim().replace(/ {2,}/g, '  ')).filter(row => row.startsWith('📐'))
const readAgain = async ($: any, w: World) => {
  await turnEnd($, TURN)
  await w.clock.advance(31_000)
}

test("yours: a plan that landed in a worktree of yours under .claude/worktrees/ has its own offered in the main checkout, and Remove takes that one alone (D3.72)", async ($, on) => {
  const { w, pane } = await removable($, on, {}, undefined, { files: { ...recorded(MINE), [`${MINE}/${D1}`]: LANDED(UNMARKED), [`${MINE}/src/own.ts`]: 'mine' } })
  listsMine(w)
  await pressKey(pane, w, 'pane-refresh')
  expect(await removeRows(pane)).toEqual(['Remove'])
  await pressKey(pane, w, `remove-${RM_PIECE}`)
  await pressKey(pane, w, 'remove')
  expect([gits(w).length, gits(w).filter(words => words.includes('mine')), w.dirs.has(RM_FOLDER), w.files[`${MINE}/src/own.ts`]?.text]).toEqual([REMOVED, [], false, 'mine'])
})

test("yours: a worktree of yours is not offered though the main checkout has a landed plan of its name; with that plan in it it is dforge's (D3.72)", async ($, on) => {
  const old = 'docs/dforge/plans/mine.md'
  const { w, pane } = await removable($, on, {}, undefined, { files: { ...recorded(MINE), [`${MINE}/src/own.ts`]: 'mine', [old]: LANDED(UNMARKED) } })
  listsMine(w)
  await pressKey(pane, w, 'pane-refresh')
  expect([await removeRows(pane), await cardText(pane, 'repo')].join()).not.toContain('emove')
  // An older dforge named the folder after its plan, which stands in it.
  put(w, `${MINE}/${old}`, LANDED(UNMARKED), w.clock.now())
  await pressKey(pane, w, 'pane-refresh')
  expect(await removeRows(pane)).toEqual(['Remove'])
})

test('yours: a design in a worktree of yours is listed there, and its Plan is sent there (A3.469)', async ($, on) => {
  const { w, pane } = await defers($, on, { ...recorded(MINE), [`${MINE}/${DESIGN}`]: NOT_PLANNED })
  standsAt(w, MINE)
  await readAgain($, w)
  expect(await designs(pane)).toEqual(['📐 Gallery characters · not planned'])
  await pressKey(pane, w, `plan-${DESIGN}`)
  expect([prompts(w), w.sessionRoot, w.enters]).toEqual([[`Plan ${DESIGN} with dforge:planning.`], MINE, []])
})

for (const [name, plan, isDforges] of [
  ['2026-12-10-0900-export', null, true],
  ['2026-12-10-0900-export-p2', null, true],
  ['2026-12-10-0900-export.dforge-check', null, true],
  ['export-csv', D1, true],
  ['export-csv-p2', D1, true],
  ['export-csv.dforge-check', D1, true],
  ['export-csv', IN_PIECE('2026-12-10-0900-export-csv'), true],
  ['export-csv', null, false],
  ['csv', D1, false],
  ['phys-aster', D1, false],
  ['nice-bhaskara-95d3f8', null, false],
  ['task-2.27a', null, false],
] as [string, string | null, boolean][]) {
  test(`yours: .claude/worktrees/${name} with ${plan ?? 'no plan'} in it is ${isDforges ? "dforge's: it lists no design" : 'yours: it lists its designs'} (D3.72)`, async ($, on) => {
    const folder = `${HOLD}/${name}`
    const { w, pane } = await defers($, on, { ...recorded(folder), [`${folder}/${DESIGN}`]: NOT_PLANNED, ...(plan === null ? {} : { [`${folder}/${plan}`]: CLOSED(PLAN_TEXT, '2026-12-15 — done') }) })
    standsAt(w, folder)
    await readAgain($, w)
    expect(await designs(pane)).toEqual(isDforges ? [] : ['📐 Gallery characters · not planned'])
  })
}

test('yours: /dforge:cockpit run <plan> starts no background session in a worktree of yours (A3.469)', async ($, on) => {
  const w = await runSession($, on, { detect: detect({ mainRoot: '/repo' }) })
  const text = IN_WORKTREE(UNMARKED).replace(BUILT_IN, '.claude/worktrees/mine')
  for (const [path, words] of Object.entries({ ...recorded(MINE), [`${MINE}/${D1}`]: text, [`/repo/${D1}`]: text })) put(w, path, words)
  expect(await answered($, `run ${D1}`)).toBe(`Auto run not started: ${START_THERE.replace(BUILT_IN, '.claude/worktrees/mine')}`)
  await w.clock.advance(SETTLE)
  expect([w.bgCalls, w.clears]).toEqual([[], 0])
})

for (const [name, folder] of [['a worktree of yours under .claude/worktrees/', MINE], ['one beside the repository', FEAT]] as [string, string][]) {
  test(`yours: a part whose plan was given up in the main checkout is free, though ${name} has an open copy of that plan (A3.466)`, async ($, on) => {
    const plan = IN_PIECE('2026-12-22-0900-layout')
    const open = PLAN_TEXT.replace('**Approved:**', `**Design:** ${PROGRAMME} · part 3 of 3\n**Approved:**`)
    const { w, pane } = await defers($, on, { ...recorded(folder), [PROGRAMME]: IN_PARTS, [`${folder}/${plan}`]: open })
    // The copy alone takes the part.
    expect(await designs(pane)).toEqual(['📐 The programme · 1 part to plan'])
    put(w, `/repo/${plan}`, CLOSED(open, '2026-12-23 — given up'), w.clock.now())
    await says($, w, 'idle')
    await pressKey(pane, w, `plan-${PROGRAMME}`)
    expect(prompts(w)).toEqual([`Plan ${PROGRAMME} part 3 with dforge:planning.`])
    await readAgain($, w)
    expect(await designs(pane)).toEqual(['📐 The programme · 2 parts to plan'])
  })
}
