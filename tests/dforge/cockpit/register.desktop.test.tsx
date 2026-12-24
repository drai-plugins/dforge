// The cockpit in the desktop app: its own look, the pane that opens as the app joins, what is offered there, and the minimized one. Each state's picture is held on the desktop beside the terminal, by the tests `… on desktop` of the other files.
import { expect, test } from 'claude-code/testing'
import { APP } from './palette.mjs'
import type { World } from './register.fixture'
import {
  BY_HAND, CARD_KEYS, D1, DIRTY, HALF_BUILT, IN_PIECE, LAND, MIDWAY, NOTE, NOTE_TEXT, NOW, OTHER, PANE, PIECE, PLAN_TEXT, PLAN_THEM, ROADMAP, RUN, SECOND, STAND_IN, START, STEP, TERMINAL_ONLY, UNMARKED, answered, appRowsOf, appWords, asked, buttonsOf, cardText, childrenOf, clearedTo, defers, described, expectAppsOwn, expectNoClock, headline, inAppsMarks, inWorktree, itemRowsOf, itemsIn, landing, leaves, nodesIn, onDesktop, paneOf, panedWith, pickItem, plainWords, pressKey, prompts, put, rowText, run, sessionStart, setOptions, setRuns, spawns, stepTurn, withRun, world,
} from './register.fixture'

const DESIGN = IN_PIECE('2026-12-21-0900-gallery', 'design.md')
const PLANS = { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT, [SECOND]: { text: OTHER('Other plan'), mtimeMs: NOW - 90_000 } }
/** A session with something in every card: a shell and an agent run, a limit warns, Repo has changes. */
async function busy($: any, on: any) {
  const w = world(on, { files: PLANS, status: DIRTY })
  await sessionStart($, START)
  await stepTurn($, { ...STEP, model: 'claude-opus-5-5[1m]', effort: 'high' })
  await spawns($, w, 'a', "Write the writer's tests", 'general-purpose')
  await leaves($, w, [described('b1', 'Run every suite')])
  await w.clock.advance(90_000)
  return w
}
const keyed = (node: any, end: string) => nodesIn(node).filter(one => String(one.key ?? one.props?.key ?? '').endsWith(end))

test('the desktop says what the terminal says: each card, headline and row in the same words and the same order, but for the buttons and the line of a press', async ($, on) => {
  await busy($, on)
  const saysOn = async (surface: 'terminal' | 'desktop') => {
    const pane = await $.ui.mount({ ...PANE(), surface })
    const wordsOf = (node: any) => (surface === 'desktop' ? appWords(node) : inAppsMarks(plainWords(itemsIn(node))))
    const says: unknown[] = [wordsOf(await pane.find({ key: 'header' }))]
    for (const key of CARD_KEYS) {
      const rows = surface === 'desktop' ? await appRowsOf(pane, `${key}-row-`) : onDesktop(await itemRowsOf(pane, `${key}-row-`)).map(plainWords).map(inAppsMarks)
      says.push([key, (await headline(pane, key))?.trim(), rows.filter(row => row.length > 0)])
    }
    await pane.unmount()
    return says
  }
  const terminal = await saysOn('terminal')
  expect(terminal.length).toBe(CARD_KEYS.length + 1)
  expect(await saysOn('desktop')).toEqual(terminal)
})

test("the desktop's tree: bars and rules are Boxes, the bars in whole percent, right ends the layout's, ages and headlines small, colours the theme's; on the pages too", async ($, on) => {
  await busy($, on)
  const pane = await $.ui.mount({ ...PANE(), surface: 'desktop' })
  expectAppsOwn(await pane.find({ key: 'header' }), 'header')
  for (const key of CARD_KEYS) {
    const card = (await pane.find({ key }))!
    // The account's own colour stands on its frame alone.
    expectAppsOwn(key === 'account' ? { type: 'Box', children: childrenOf(card) } : card, key)
    expect([key, card.props.paddingX, card.props.paddingY, card.props.gap]).toEqual([key, 'md', 'sm', 'xs'])
  }
  const row = async (key: string) => (await pane.find({ key })) as any
  const limit = await row('account-row-1')
  expect(keyed(limit, '-bar-on').map(one => [one.props.width, one.props.backgroundColor])).toEqual([['22%', APP.green]])
  // Their label and their figure take the cells that the terminal gives them, so that the bars of a card begin and end on one line.
  expect([keyed(limit, '-label')[0].props.minWidth, keyed(limit, '-figure')[0].props.minWidth]).toEqual([4, 7])
  const agents = await row('agents-row-0')
  expect([agents.props.justifyContent, keyed(agents, '-right').map(one => appWords(one))]).toEqual(['space-between', [['1m30s']]])
  expect(nodesIn(keyed(agents, '-right')[0]).some(one => one.props?.size === 'footnote')).toBe(true)
  expect(nodesIn(await row('agents-headline')).some(one => one.props?.size === 'footnote')).toBe(true)
  expect(keyed(await row('agents-row-1'), '-kind-0').map(one => one.props.width)).toEqual(['100%'])
  // A rule is a thin Box, as wide as its card.
  const rules = childrenOf(await row('plans')).filter((one: any) => one.props?.height === 0.05)
  expect([rules.length > 0, rules.every((one: any) => one.props.backgroundColor === APP.track), JSON.stringify(await row('plans')).includes('─')]).toEqual([true, true, false])
  // The terminal alone scrolls a part of a pane, and no blank row stands between two of a page.
  expect([(await row('page')).props.gap, await row('page-rest')]).toEqual(['md', undefined])
  await pane.press({ key: 'pane-settings' })
  expectAppsOwn(await row('page'), 'settings')
  expect((await appRowsOf(pane, 'settings-row-')).filter(words => words.length === 0)).toEqual([])
  await answered($, 'run')
  expectAppsOwn(await row('page'), 'question')
  const asks = await appRowsOf(pane, 'run-row-')
  expect([asks[0], asks.filter(words => words.length === 0)]).toEqual([['dforge', '·', 'auto', 'run', '[Back]'], []])
  await pane.unmount()
})

test("the app's marks: text of one size in a column of their own, none that a font draws as an emoji; a card's heading begins where its rows do", async ($, on) => {
  const { pane: terminal } = await panedWith($, on, { files: { [D1]: PLAN_TEXT, [SECOND]: OTHER('Other plan') } })
  await terminal.unmount()
  const pane = await appPane($)
  const at = async (key: string) => (await pane.find({ key })) as any
  const rows: any[] = []
  for (let i = 0; ; i += 1) {
    const row = await at(`plans-row-${i}`)
    if (row === undefined) break
    if (/^[✓►○]$/.test(appWords(row)[0] ?? '')) rows.push(row)
  }
  // Each mark has the two cells that it takes in the terminal, so that the names begin on one line.
  expect(rows.map(row => [appWords(row).slice(0, 2).join(' '), keyed(row, '-name-0').map(one => one.props.width)])).toEqual([['✓ 1', [2]], ['✓ 2', [2]], ['► 3', [2]], ['○ 4', [2]]])
  // The blank behind a mark finds no room in its column, and the app would cut it with an ellipsis.
  expect(rows.flatMap(row => nodesIn(keyed(row, '-name-0')[0])).flatMap(childrenOf).filter(one => typeof one === 'string')).toEqual(['✓', '✓', '►', '○'])
  // A Button that holds a Box is drawn by the app with no edge of its own, which would push the heading in.
  const heading = async (key: string) => {
    const [box, ...more] = childrenOf(await at(`${key}-title`)).filter((one: any) => typeof one === 'object') as any[]
    const [mark] = childrenOf(box) as any[]
    return [more.length, box.type, box.props.flexDirection, mark.props.width, appWords(mark).join(''), nodesIn(mark).some(one => one.props?.size !== undefined)]
  }
  expect(await heading('plans')).toEqual([0, 'Box', 'row', 2, '▼', false])
  expect(await heading('account')).toEqual([0, 'Box', 'row', 2, '▼', false])
  await pane.press({ key: 'plans-title' })
  expect((await heading('plans'))[4]).toBe('►')
  expect(appWords(await at('header')).filter(word => /[▸▾◂►▼◄]/.test(word))).toEqual(['[◄]', '[►]'])
  await pane.press({ key: 'pane-settings' })
  const picked = (await at('open-always')) ?? {}
  expect([appWords(picked), nodesIn(picked).map(one => one.props?.size).filter(Boolean), appWords(await at('open-never'))]).toEqual([['[⦿ Always]'], [], ['[○ Never]']])
  await pane.unmount()
})

const JOINS = { surface: 'desktop', clientId: 'desktop:1' }
const opens = (w: World) => w.calls.filter(one => one.startsWith('open dforge-cockpit')).length
/** A session that has no window yet; then the app joins it twice. */
async function joined($: any, on: any, { options = {}, files = {}, start = {}, isUp = false, before }: { options?: Record<string, unknown>; files?: Record<string, any>; start?: Record<string, unknown>; isUp?: boolean; before?: ($: any) => Promise<unknown> }) {
  const w = world(on, { files })
  setOptions(w, options)
  w.isPlaced = false
  w.waitsFor = 'no-surface'
  await sessionStart($, { ...START, surface: null, ...start })
  w.isPlaced = true
  w.isPaneUp = isUp
  await before?.($)
  const from = opens(w)
  await $.session.attach({ surface: 'mobile', clientId: 'mobile:1' })
  expect(opens(w)).toBe(from)
  for (let n = 0; n < 2; n += 1) {
    await $.session.attach(JOINS)
    await w.clock.advance(0)
    // One that the app has no seat for is not asked for again as its window comes back.
    w.isPaneUp = isUp
  }
  return opens(w) - from
}
for (const [name, given, count] of [
  ['with Always it opens, once', { options: { openAtStart: 'always' } }, 1],
  ['with With a plan it opens where one is open', { options: { openAtStart: 'with-plan' }, files: { [D1]: HALF_BUILT } }, 1],
  ['with With a plan it stays closed where none is', { options: { openAtStart: 'with-plan' } }, 0],
  ['with Never it stays closed', { options: { openAtStart: 'never' } }, 0],
  ['one that stands already is not asked for again', { isUp: true }, 0],
  ['one that its owner closed stays closed', { before: ($: any) => $.command.run(run()).then(() => $.command.run(run())) }, 0],
  ["a terminal's session that the app looks at is left alone", { start: { surface: 'terminal' } }, 0],
] as const) {
  test(`the app joins a session: ${name}`, async ($, on) => {
    expect(await joined($, on, given as any)).toBe(count)
  })
}

/** A session of the app, which begins with its owner's first input: its pane stands before that input is carried out, however long that takes. */
async function firstInput($: any, on: any) {
  const w = world(on)
  await sessionStart($, { ...START, surface: null, isInteractive: false })
  await $.session.attach(JOINS)
  await w.clock.advance(20_000)
  expect(w.isPaneUp).toBe(true)
  return w
}
const commands = async ($: any, w: World) => [((await $.command.run(run())) as any).text, w.isPaneUp]
test('the command as the first input of a session in the app leaves the pane open that came up with the session, and the next one closes it', async ($, on) => {
  const w = await firstInput($, on)
  expect([await commands($, w), await commands($, w), await commands($, w)]).toEqual([['Cockpit opened.', true], ['Cockpit closed.', false], ['Cockpit opened.', true]])
})
for (const [name, does] of [
  ['a prompt', $ => $.prompt.submit({ text: 'Hello', origin: { kind: 'sdk' } })],
  ['another command', $ => $.command.run({ ...run(), command: 'theme' })],
  ['a press in the pane', async $ => {
    const pane = await $.ui.mount({ ...PANE(), surface: 'desktop' })
    await pane.press({ key: 'account-title' })
    await pane.unmount()
  }],
] as [string, ($: any) => Promise<unknown>][]) {
  test(`the command in the app after ${name} closes the pane, for its owner has seen it`, async ($, on) => {
    on('command.run', { command: 'theme' }, () => ({ text: '' }))
    const w = await firstInput($, on)
    await does($)
    expect(await commands($, w)).toEqual(['Cockpit closed.', false])
  })
}

// ---- What is offered there, and Copy prompt and Put in input ----

/** The app's window at a session: the same pane, drawn there, whether a terminal has the session or nobody else. */
const appPane = ($: any) => $.ui.mount({ ...PANE(), surface: 'desktop' })
const allButtons = async (pane: any): Promise<string[]> => (await pane.findAll({ type: 'Button' })).map((one: any) => one.props.label)
const PLACES = [
  ['M1, a run is on', { state: 'running' }, [BY_HAND], [], ['Stop']],
  ['M2, a run needs you', { state: 'stopped', kind: 'owner', owner: 'gone' }, [], ['Dismiss', 'Copy prompt', 'Put in input'], ['Go on', 'Resume']],
  ['M3, a run can start', null, [], ['Copy prompt', 'Put in input'], ['Auto run', 'Resume']],
] as const
for (const [name, record, lines, offered, terminals] of PLACES) {
  test(`offered in the app: ${name}`, async ($, on) => {
    await withRun($, on, record)
    const terminal = await paneOf($)
    for (const one of terminals) expect(await buttonsOf(terminal)).toContain(one)
    await terminal.unmount()
    const pane = await appPane($)
    expect(await buttonsOf(pane)).toEqual([...offered])
    expect((await rowText(pane, 'plans')).map(row => row.trim()).filter(row => row === BY_HAND)).toEqual([...lines])
    expect((await allButtons(pane)).filter(one => TERMINAL_ONLY.includes(one) || one === 'Resume')).toEqual([])
  })
}

test("offered in the app: the auto run's question has nothing to start with, Context no Hand off, a plan with no session no Run in background", async ($, on) => {
  const w = await withRun($, on, null, { files: { [D1]: UNMARKED }, tokens: 560_000 })
  const question = await asked($, w)
  expect(await buttonsOf(question, 'run-row-')).toContain('Start')
  const pane = await appPane($)
  expect(await buttonsOf(pane, 'run-row-')).toEqual(['Back', 'Cancel'])
  await pane.press({ key: 'run-cancel' })
  await question.unmount()
  const terminal = await paneOf($)
  expect(await buttonsOf(terminal, 'context-row-')).toEqual(['Hand off'])
  expect(await buttonsOf(pane, 'context-row-')).toEqual([])
  inWorktree(w)
  w.agentsList = []
  await w.clock.advance(35_000)
  expect(await buttonsOf(terminal)).toContain('Run in background')
  expect([(await cardText(pane, 'plans')).includes('no session builds it'), (await allButtons(pane)).includes('Run in background')]).toEqual([true, false])
  // No row stays that only held the button.
  expect((await appRowsOf(pane, 'plans-row-')).at(-1)).not.toEqual([])
})

/** Presses that send a prompt, each with a conversation past three quarters of the budget, in which the terminal's press clears it first. */
const SENDERS = [
  ['Merge', async ($: any, on: any) => ({ ...(await landing($, on, '/repo', { tokens: 400_000 })), key: 'land-merge', prompt: LAND('merge') })],
  ['Pull request', async ($: any, on: any) => ({ ...(await landing($, on, '/repo', { tokens: 400_000 })), key: 'land-pr', prompt: LAND('pull request, before the push') })],
  ['Plan', async ($: any, on: any) => ({ ...(await defers($, on, { [DESIGN]: '# Gallery characters\n\n**Status:** not planned\n\n## Asked\n\n1. a' }, {}, { tokens: 400_000 })), key: `plan-${DESIGN}`, prompt: `Plan ${DESIGN} with dforge:planning.` })],
  ['Plan them', async ($: any, on: any) => {
    const { w, pane } = await defers($, on, ROADMAP, {}, { tokens: 400_000 })
    await pressKey(pane, w, 'deferred')
    await pickItem(pane, w, PIECE, 1)
    return { w, pane, key: 'deferred-plan', prompt: PLAN_THEM(`${PIECE} 1`, STAND_IN(PIECE)) }
  }],
] as const
for (const [name, given] of SENDERS) {
  for (const surface of ['desktop', 'terminal'] as const) {
    test(`no press in the app clears the conversation: ${name}, pressed ${surface === 'desktop' ? 'there, goes into it as it is' : "in the terminal beside it, still clears it first"}`, async ($, on) => {
      const { w, pane, key, prompt } = await given($, on)
      await pane.unmount()
      const own = await $.ui.mount({ ...PANE(), surface })
      await pressKey(own, w, key)
      expect([w.clears, prompts(w)]).toEqual([surface === 'desktop' ? 0 : 1, [prompt]])
    })
  }
}

const LINE = `Continue from /repo/${NOTE}: Phase 3: write the streaming writer test.`
/** The note's row and what stands under it, as words. */
const noteRowsOf = async (pane: any) => {
  const rows = (await appRowsOf(pane, 'plans-row-')).map(row => row.join(' '))
  return rows.slice(rows.findIndex(row => row.includes('handoff note')), rows.findIndex(row => row.startsWith('Phase 3: write')))
}
const NOTE_ROW = (copy = '[Copy prompt]', put = '[Put in input]') => `📝 handoff note 2 ${copy} ${put}`
const AS_IT_WAS = [NOTE_ROW()]

test('Copy prompt and Put in input: the line that Resume sends, on the clipboard of the app and in its input; the button says so for two seconds, and a second press adds nothing', async ($, on) => {
  const { w, pane: terminal } = await panedWith($, on, { files: MIDWAY })
  expect(await buttonsOf(terminal)).toContain('Resume')
  await terminal.unmount()
  const pane = await appPane($)
  await pane.press({ key: 'copy-prompt' })
  expect([w.copies, await noteRowsOf(pane)]).toEqual([[{ text: LINE, surface: 'desktop' }], [NOTE_ROW('[Copied]')]])
  await Promise.all([pane.press({ key: 'put-in' }), pane.press({ key: 'put-in' })])
  // The first press's two seconds are over; those of the second go on.
  await w.clock.advance(1999)
  expect(await noteRowsOf(pane)).toEqual([NOTE_ROW('[Copy prompt]', '[In your input]')])
  // The app does not tell what stands in its input.
  w.draft = ''
  await pane.press({ key: 'put-in' })
  expect(w.fills).toEqual([LINE])
  await w.clock.advance(1)
  expect(await noteRowsOf(pane)).toEqual(AS_IT_WAS)
  // Later it may be wanted anew.
  await pane.press({ key: 'put-in' })
  expect([w.fills.length, w.clears, prompts(w)]).toEqual([2, 0, []])
})

test('Copy prompt and Put in input: each answer that is not a yes says so, with the line whole to select, until the next press', async ($, on) => {
  const { w } = await panedWith($, on, { files: MIDWAY })
  const pane = await appPane($)
  const ISNT = (reason: string) => ({ value: { isCopied: false, reason } })
  for (const [key, act, words] of [
    ['copy-prompt', () => (w.copyAnswer = ISNT('no-clipboard')), 'Not copied: no clipboard here.'],
    ['copy-prompt', () => (w.copyAnswer = ISNT('unanswered')), 'Perhaps not copied: no answer came.'],
    ['put-in', () => (w.draft = 'my draft'), 'Nothing added: your input holds text.'],
    // The host's own reasons have their words in tests/dforge/cockpit-view.test.mjs: the kit takes them from what a test answers.
    ['put-in', () => ((w.draft = ''), (w.failFill = true)), 'Not put in: the cockpit could not carry it out. Ask again.'],
  ] as const) {
    act()
    await pane.press({ key })
    await w.clock.advance(5000)
    expect((await noteRowsOf(pane)).join(' ')).toBe([...AS_IT_WAS, `× ${words}`, LINE].join(' '))
  }
  // In one piece: no break of the cockpit's stands in what is selected.
  expect(nodesIn(await pane.find({ key: 'plans' })).filter(one => childrenOf(one).includes(LINE)).map(one => one.props.wrap)).toEqual(['wrap'])
  // Of a note that has changed since nothing is said any more.
  put(w, NOTE, NOTE_TEXT.replace('write the streaming writer test', 'write the reader test'), w.clock.now())
  await w.clock.advance(5000)
  expect((await cardText(pane, 'plans')).includes('Not put in')).toBe(false)
})

test('Copy prompt and Put in input: each note of the list has its own; Copy path is the whole folder; an answer after a /clear says nothing', async ($, on) => {
  const { w } = await panedWith($, on, { files: { [NOTE]: NOTE_TEXT, [D1]: PLAN_TEXT, [IN_PIECE(PIECE)]: OTHER('Search roadmap'), [IN_PIECE(PIECE, 'handoff.md')]: { text: NOTE_TEXT, mtimeMs: NOW - 60_000 } } })
  const pane = await appPane($)
  expect((await buttonsOf(pane)).filter(one => one !== 'Close list')).toEqual(['Copy prompt', 'Put in input', 'Copy prompt', 'Put in input'])
  await pane.press({ key: `copy-prompt-${IN_PIECE(PIECE, 'handoff.md')}` })
  expect(w.copies.at(-1)!.text.startsWith(`Continue from /repo/${IN_PIECE(PIECE, 'handoff.md')}: `)).toBe(true)
  expect((await cardText(pane, 'plans')).split('Copied').length).toBe(2)
  expect(await buttonsOf(pane, 'repo-row-')).toEqual(['Copy path'])
  await pane.press({ key: 'copy' })
  expect(w.copies.at(-1)).toEqual({ text: '/repo', surface: 'desktop' })
  let answers = (_: unknown) => {}
  w.copyAnswer = new Promise(resolve => (answers = resolve))
  const press = pane.press({ key: `copy-prompt-${NOTE}` })
  await w.clock.advance(100)
  clearedTo(w, 'after')
  answers({ value: { isCopied: false, reason: 'unanswered' } })
  await press
  expect((await cardText(pane, 'plans')).includes('Perhaps not copied')).toBe(false)
})

const SAYS = 'Continue 2026-12-10-export-csv'
const sayRowsOf = async (pane: any) => {
  const rows = (await appRowsOf(pane, 'plans-row-')).map(row => row.join(' ')).filter(Boolean)
  return rows.slice(rows.findIndex(row => row.startsWith('Say:')), rows.findIndex(row => row.startsWith('2/4')))
}
test('Copy prompt and Put in input: a phase left half built has them too, with the sentence that stands there; a note beside it has its own', async ($, on) => {
  const { w, pane: terminal } = await panedWith($, on, { files: { [D1]: HALF_BUILT, [NOTE]: NOTE_TEXT }, startedAt: NOW })
  expect((await buttonsOf(terminal)).filter(one => one !== 'Resume')).toEqual([])
  await terminal.unmount()
  const pane = await appPane($)
  expect(await sayRowsOf(pane)).toEqual([`Say: ${SAYS}`, '[Copy prompt] [Put in input]'])
  await pane.press({ key: 'copy-prompt-said' })
  expect([w.copies, await sayRowsOf(pane)]).toEqual([[{ text: SAYS, surface: 'desktop' }], [`Say: ${SAYS}`, '[Copied] [Put in input]']])
  await pane.press({ key: 'put-in-said' })
  expect(w.fills).toEqual([SAYS])
  await w.clock.advance(2000)
  w.copyAnswer = { value: { isCopied: false, reason: 'no-clipboard' } }
  await pane.press({ key: 'copy-prompt-said' })
  expect(await sayRowsOf(pane)).toEqual([`Say: ${SAYS}`, '[Copy prompt] [Put in input]', '× Not copied: no clipboard here.', SAYS])
  expect(await noteRowsOf(pane)).toEqual(AS_IT_WAS)
  await pane.press({ key: 'copy-prompt' })
  expect(w.copies.at(-1)!.text).toBe(LINE)
  // The phase has gone on: of its sentence nothing is said any more.
  put(w, D1, PLAN_TEXT, w.clock.now())
  await w.clock.advance(5000)
  expect((await cardText(pane, 'plans')).includes(SAYS)).toBe(false)
})

// ---- The minimized pane ----

const widgetWords = async (pane: any) => childrenOf(await pane.find({ key: 'widget' })).filter((one: any) => one?.type === 'Box').map((one: any) => appWords(one).join(' '))
for (const [name, given, act, words, progress] of [
  ['M1, a run is on', { files: MIDWAY, tokens: 212_000 }, (w: World) => setRuns(w, { '/repo': RUN }), ['Export orders to CSV 2 of 4', '🚀 auto run 2 of 3', 'Context 212k of 500k'], '50%'],
  ['M2, a run needs you', { files: MIDWAY, tokens: 268_000 }, (w: World) => setRuns(w, { '/repo': { ...RUN, owner: 'gone', state: 'stopped', kind: 'needs', why: 'Sign in' } }), ['Export orders to CSV 2 of 4', '🔔 stopped, needs you', 'Context 268k of 500k'], '50%'],
  ['M5, handoffs wait', { files: { [NOTE]: NOTE_TEXT, [D1]: PLAN_TEXT, [IN_PIECE(PIECE)]: OTHER('Search roadmap'), [IN_PIECE(PIECE, 'handoff.md')]: NOTE_TEXT }, tokens: 38_000 }, null, ['2 handoffs to choose from', 'Context 38k of 500k'], null],
  ['M6, no open plan', { files: { [DESIGN]: '# Gallery characters\n\n**Status:** not planned\n\n## Asked\n\n1. a' }, tokens: 41_000 }, null, ['No open plan. Say what you want to build.', 'Context 41k of 500k'], null],
  ['no reading yet', { files: {}, tokens: undefined }, null, ['No open plan. Say what you want to build.', 'Context no reading yet'], null],
] as [string, any, ((w: World) => void) | null, string[], string | null][]) {
  test(`minimized: ${name}`, async ($, on) => {
    const { w, pane: terminal } = await panedWith($, on, given)
    await terminal.unmount()
    act?.(w)
    await w.clock.advance(1000)
    // It stands so on whatever page the pane was left.
    await answered($, 'settings')
    const pane = await $.ui.mount({ ...PANE(40, 'widget' as any), surface: 'desktop' })
    expect(await widgetWords(pane)).toEqual(words)
    const bars = keyed(await pane.find({ key: 'widget' }), '').filter(one => one.type === 'Box' && one.props?.backgroundColor === APP.blue).map(one => one.props.width)
    expect(bars).toEqual(progress === null ? [] : [progress])
    expect(await allButtons(pane)).toEqual([])
    // The bar is the host's element, and Claude Code 2.1.345 gives its empty part a colour of its own.
    expectAppsOwn(await pane.find({ key: 'widget' }), name, ['userMessageBackground'])
    await expectNoClock(pane, name)
    await pane.unmount()
  })
}
