import { expect, test } from 'claude-code/testing'
import { PALETTES } from './palette.mjs'
import type { File, Surface, World } from './register.fixture'
import {
  NOW, FOLDER, PLAN_TEXT, NOTE_TEXT, REPORT_TEXT, FAILED_GATE, BUILT, CLOSED, HALF_BUILT, ON_CI, PARALLEL, UNMARKED, OTHER, OLDER, REWORK, THIRTY, D1, NOTE,
  REPORT, SECOND, HOME, ACCOUNT_FILE, SESSION_REPO, detect, status, CLEAN, world, START, TURN, STEP, stepTurn, cardText, sessionStart, turnEnd, run, PANE,
  SURFACES, runsIn, childrenOf, CARD_KEYS, rowText, headline, label, place, opened, expectState, start, onPlan, HOUR, limitsOf, KEPT_EFFORT, closedPlans,
  spawns, background, leaves, shownTitle, mainStep, MINUTE, runSession, answered, RUN, paneOf, put, setOptions, optionsSet, setRuns, setPicked, cachedBy,
} from './register.fixture'

// ---- The cards view against the mockups ----

/** A state past the budget, the session on its plan. */
async function expectPast($: any, surface: Surface, key: string) {
  await start($, surface)
  await onPlan($)
  await turnEnd($, TURN)
  await expectState($, surface, key)
}

for (const surface of SURFACES) {
  test(`C1 on ${surface}: no plan, before the first reply`, async ($, on) => {
    world(on, { files: {}, tokens: undefined, limits: [], detect: detect({ branch: 'main' }), status: CLEAN, git: 'origin/main\t\n', fetchedAt: NOW - 4 * 60_000 })
    await start($, surface)
    await expectState($, surface, 'C1')
  })

  test(`C2 on ${surface}: building, at 380k with a 50% budget, every card open`, async ($, on) => {
    const w = world(on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT, [SECOND]: { text: OTHER('Other plan'), mtimeMs: NOW - 90_000 } } })
    await start($, surface)
    w.usage = { input_tokens: 10_000, cache_read_input_tokens: 4_050_000, cache_creation_input_tokens: 140_000, output_tokens: 58_000 }
    await stepTurn($, { ...STEP, model: 'claude-opus-5-5[1m]', effort: 'high' })
    await expectState($, surface, 'C2')
  })

  test(`C3 on ${surface}: past a 40% budget, compaction at 65%`, async ($, on) => {
    const w = world(on, { files: { [D1]: PLAN_TEXT, [NOTE]: NOTE_TEXT }, tokens: 450_000, compactAt: 650_000 })
    setOptions(w, { budget: 400_000 })
    await expectPast($, surface, 'C3')
  })

  test(`C3u on ${surface}: past the budget with an unmarked plan and a note`, async ($, on) => {
    world(on, { files: { [D1]: UNMARKED, [NOTE]: NOTE_TEXT }, tokens: 560_000 })
    await expectPast($, surface, 'C3u')
  })

  test(`C3b on ${surface}: past the budget, all built and no report`, async ($, on) => {
    const w = world(on, { files: { [D1]: HALF_BUILT }, tokens: 560_000 })
    await start($, surface)
    await onPlan($)
    put(w, D1, BUILT(PLAN_TEXT), NOW + 9)
    await w.clock.advance(1000)
    await turnEnd($, TURN)
    await expectState($, surface, 'C3b')
  })

  test(`C3n on ${surface}: past the budget a session on no plan is due a handoff, whatever Plans shows`, async ($, on) => {
    world(on, { files: { [D1]: UNMARKED }, tokens: 560_000 })
    await start($, surface, false)
    await expectState($, surface, 'C3n')
  })

  test(`C3w on ${surface}: a 200k window, the budget past it: the card counts to 90% of the window`, async ($, on) => {
    const w = world(on, { tokens: 120_000, window: 200_000 })
    setOptions(w, { budget: 350_000 })
    await start($, surface)
    w.usage = cachedBy(92)
    await mainStep($)
    await expectState($, surface, 'C3w')
  })

  test(`C4 on ${surface}: all built, verified with a gap and a failed gate`, async ($, on) => {
    world(on, { files: { [D1]: BUILT(PLAN_TEXT), [REPORT]: FAILED_GATE } })
    await start($, surface)
    await expectState($, surface, 'C4')
  })

  test(`C5 on ${surface}: an unmarked plan, then an older one with no phases`, async ($, on) => {
    const w = world(on, { files: { [D1]: UNMARKED, [NOTE]: NOTE_TEXT, [`${FOLDER}/2026-11-02-importer.md`]: { text: OLDER, mtimeMs: NOW - 99_000 } } })
    await start($, surface)
    await expectState($, surface, 'C5', cards => [cards[0]])
    delete w.files[`/repo/${NOTE}`]
    setPicked(w, { '/repo': `${FOLDER}/2026-11-02-importer.md` })
    w.sessionId = 's2'
    await w.clock.advance(1000)
    await expectState($, surface, 'C5', cards => [cards[1]])
  })

  test(`C6 on ${surface}: the shown plan cannot be read, the error leads its last reading`, async ($, on) => {
    const w = world(on, { files: { [D1]: PLAN_TEXT, [SECOND]: { text: OTHER('Other plan'), mtimeMs: NOW - 90_000 } } })
    await start($, surface)
    w.files[`/repo/${D1}`] = { text: PLAN_TEXT, mtimeMs: NOW + 1 }
    w.failRead.add(`/repo/${D1}`)
    await w.clock.advance(1000)
    await expectState($, surface, 'C6')
  })

  test(`C7 on ${surface}: no claude.ai login with a gateway spend limit`, async ($, on) => {
    world(on, {
      env: { HOME, CLAUDE_CONFIG_DIR: 'D:\\work\\.claude-api\\' },
      files: { [D1]: PLAN_TEXT, '/work/.claude-api/.claude.json': JSON.stringify({ numStartups: 3 }) },
      model: 'claude-sonnet-5-5',
      settings: { effortLevel: 'medium' },
      remoteControl: 'false',
      limits: [{ kind: 'spend_limit', percentUsed: 64 }],
    })
    await start($, surface)
    await expectState($, surface, 'C7', cards => [cards[0]])
  })

  test(`C7 on ${surface}: a phone attached, the model not known yet, no limits after a reply`, async ($, on) => {
    world(on, {
      files: { [D1]: PLAN_TEXT, [ACCOUNT_FILE]: JSON.stringify({ oauthAccount: { emailAddress: 'a.very.long.address.for.the.worst.case@example-company.com', planDisplayName: 'Claude Team' } }) },
      model: null,
      settings: {},
      remoteControl: 'false',
      limits: [],
    })
    await start($, surface)
    await $.session.attach({ surface: 'mobile', clientId: 'mobile:1' })
    await turnEnd($, TURN)
    await expectState($, surface, 'C7', cards => [cards[1]])
  })

  test(`C7 on ${surface}: no account file read`, async ($, on) => {
    world(on, { env: { HOME, CLAUDE_CONFIG_DIR: '' }, model: null, settings: {}, failConfig: true, limits: [] })
    await start($, surface)
    await expectState($, surface, 'C7', cards => [cards[2]])
  })

  test(`C8 on ${surface}: clean on main, then a detached head with a conflict`, async ($, on) => {
    const w = world(on, { detect: detect({ branch: 'main' }), status: CLEAN, git: 'origin/main\t\n', fetchedAt: NOW - 4 * 60_000 })
    await start($, surface)
    await expectState($, surface, 'C8', cards => [cards[0]])
    w.detect = detect({ branch: null })
    w.status = status({ conflict: 1, modified: 3 }, 0)
    await w.clock.advance(5000)
    await expectState($, surface, 'C8', cards => [cards[1]])
  })

  test(`C8 on ${surface}: a failed read keeps the last reading, stale`, async ($, on) => {
    const w = world(on)
    await start($, surface)
    w.failVcs = true
    await w.clock.advance(5000)
    await expectState($, surface, 'C8', cards => [cards[2]])
  })

  test(`C8 on ${surface}: reading, before the status answers`, async ($, on) => {
    world(on, { failVcs: true })
    await start($, surface)
    await expectState($, surface, 'C8', cards => [cards[3]])
  })

  test(`C8 on ${surface}: not a repository, then an untrusted workspace`, async ($, on) => {
    const w = world(on, { repo: null, detect: null, status: null })
    await start($, surface)
    await expectState($, surface, 'C8', cards => [cards[4]])
    // Outside the trusted workspace the engine still finds the copy, but keeps its status.
    w.repo = SESSION_REPO
    w.detect = detect()
    w.status = { unknown: 'untrusted workspace' }
    await w.clock.advance(5000)
    await expectState($, surface, 'C8', cards => [cards[5]])
  })

  test(`C9 on ${surface}: collapsed cards keep their title and headline`, async ($, on) => {
    const w = world(on, { files: { [D1]: PLAN_TEXT, [SECOND]: { text: OTHER('Other plan'), mtimeMs: NOW - 90_000 } } })
    setOptions(w, { collapsed: ['account', 'repo'] })
    setPicked(w, { '/repo': SECOND })
    await start($, surface)
    w.usage = cachedBy(96)
    await mainStep($)
    await expectState($, surface, 'C9')
  })

  test(`C10 on ${surface}: the worst case, a long title, 11 phases, a long branch`, async ($, on) => {
    const w = world(on, {
      files: {
        [`${FOLDER}/2026-12-01-importer-rework.md`]: { text: REWORK, mtimeMs: NOW - 1000 },
        [`${FOLDER}/2026-11-20-in-flight.md`]: { text: OTHER('In flight'), mtimeMs: NOW - 9000 },
        [`${FOLDER}/2026-11-20-in-flight.handoff.md`]: { text: '# In flight handoff 1 — 2026-11-21\n', mtimeMs: NOW - 8000 },
        [`${FOLDER}/2026-11-01-old.md`]: { text: OTHER('Old'), mtimeMs: NOW - 99_000 },
      },
      detect: detect({ branch: 'feature/a-very-long-branch-name-for-the-importer-rework' }),
      status: status({ modified: 128, untracked: 4 }, 12),
      git: 'origin/feature/a-very-long-branch-name-for-the-importer-rework\tahead 12, behind 1043\n',
      fetchedAt: NOW - 12 * 60_000,
    })
    setPicked(w, { '/repo': `${FOLDER}/2026-12-01-importer-rework.md` })
    await start($, surface)
    await expectState($, surface, 'C10')
  })

  test(`C10b on ${surface}: many phases`, async ($, on) => {
    world(on, { files: { [D1]: THIRTY } })
    await start($, surface)
    await expectState($, surface, 'C10b', cards => cards.filter(card => card.title === 'Plans'))
  })

  test(`Plans on ${surface}: plans in docs/dforge/plans in a form that is not read are counted (B3.364)`, async ($, on) => {
    world(on, { files: { 'docs/dforge/plans/2026-09-07-a.md': '# A plan\n\n**Goal:** x\n', 'docs/dforge/plans/2026-09-08-b.md': '# B plan\n', 'docs/dforge/plans/completed.md': '# Done\n' } })
    await start($, surface)
    const pane = await $.ui.mount({ ...PANE(80), surface })
    expect(await cardText(pane, 'plans')).toContain('2 plans in docs/dforge/plans are not read')
    await pane.unmount()
  })

  test(`C11 on ${surface}: plans left in docs/plans are named`, async ($, on) => {
    world(on, {
      files: {
        'docs/plans/2026-11-01-a.md': OTHER('A'),
        'docs/plans/2026-11-02-b.md': OTHER('B'),
        'docs/plans/2026-11-03-c.md': OTHER('C'),
        'docs/plans/2026-11-03-c.handoff.md': '# C handoff 1 — 2026-11-04\n',
        'docs/plans/readme.md': '# Not a plan\n',
      },
    })
    await start($, surface)
    await expectState($, surface, 'C11')
  })
}

for (const surface of SURFACES) {
  test(`B1, B2 on ${surface}: the usage limits at each step, then running out`, async ($, on) => {
    const w = world(on, { settings: {}, failConfig: true })
    await start($, surface)
    for (const [key, at, limits] of [
      ['B1', 0, limitsOf(['five_hour', 49, 2 * HOUR], ['seven_day', 50, 72 * HOUR])],
      ['B1', 1, limitsOf(['five_hour', 74, HOUR], ['seven_day', 75, 48 * HOUR])],
      ['B1', 2, limitsOf(['five_hour', 12, 4 * HOUR], ['seven_day', 89, 24 * HOUR])],
      ['B2', 0, limitsOf(['five_hour', 90, HOUR / 2], ['seven_day', 96, 24 * HOUR])],
      ['B2', 1, limitsOf(['five_hour', 100, (3 * HOUR) / 4], ['seven_day', 41, 96 * HOUR])],
    ] as const) {
      w.limits = limits
      await turnEnd($, TURN)
      await expectState($, surface, key, cards => [cards[at]])
    }
  })

  test(`B3, B4 on ${surface}: the context before, at and past the handoff budget`, async ($, on) => {
    const w = world(on, { files: { [D1]: HALF_BUILT } })
    await start($, surface, false)
    await onPlan($)
    for (const [key, at, tokens] of [['B3', 0, 240_000], ['B3', 1, 260_000], ['B3', 2, 380_000], ['B3', 3, 440_000], ['B4', 0, 490_000], ['B4', 1, 560_000]] as const) {
      w.tokens = tokens
      await turnEnd($, TURN)
      await expectState($, surface, key, cards => [cards[at]])
    }
  })

  test(`B5 on ${surface}: a folded card warns in its headline`, async ($, on) => {
    const w = world(on)
    setOptions(w, { collapsed: ['account', 'context'] })
    await start($, surface)
    for (const [at, tokens, percent] of [[0, 380_000, 89], [1, 490_000, 92], [2, 560_000, 92]] as const) {
      w.tokens = tokens
      w.limits = limitsOf(['five_hour', 12, 4 * HOUR], ['seven_day', percent, 24 * HOUR])
      await turnEnd($, TURN)
      await expectState($, surface, 'B5', cards => [cards[at], cards[percent === 89 ? 3 : 4]])
    }
  })
}

test('Account: effort at the start, from modelSettings with no top-level effortLevel, as the owner\'s profiles hold it', async ($, on) => {
  const w = world(on, { settings: KEPT_EFFORT() })
  const pane = await opened($)
  expect((await rowText(pane, 'account'))[0]).toBe('Opus 5.5   ⚡ high   📡 remote on')
  w.settings = { ...KEPT_EFFORT(), effortLevel: 'low' }
  await pane.press({ key: 'pane-refresh' })
  expect((await rowText(pane, 'account'))[0]).toBe('Opus 5.5   ⚡ high   📡 remote on') // the model's own is the more precise
  await stepTurn($, { ...STEP, model: 'claude-opus-5-5', effort: 'medium' })
  expect((await rowText(pane, 'account'))[0]).toBe('Opus 5.5   ⚡ medium   📡 remote on') // then the request's
})

test('Account: a session started at another effort than the settings keep shows its own before the first request', async ($, on) => {
  const w = world(on, { settings: KEPT_EFFORT() })
  const pane = await opened($)
  const welcome = (model: string, isLive = true) => $.ui.render({ surface: 'terminal', component: 'Welcome', props: { version: '2.1.358', model, plan: 'Claude Max', cwd: '/repo', agent: null, isLive } } as any)
  const welcomed = async (...given: Parameters<typeof welcome>) => {
    await welcome(...given)
    await w.clock.advance(1)
  }
  const effort = async () => /⚡ (\w+)/.exec((await rowText(pane, 'account'))[0]!)?.[1]
  await welcomed('Opus 5.5 with low effort', false) // a copy of the header: another session's
  expect(await effort()).toBe('high')
  await welcomed('Opus 5.5 with medium effort')
  expect(await effort()).toBe('medium')
  await pane.press({ key: 'pane-refresh' })
  expect(await effort()).toBe('medium') // read anew, the settings do not put theirs back
  await stepTurn($, { ...STEP, model: 'claude-opus-5-5', effort: 'max' })
  await welcomed('Opus 5.5 with medium effort')
  expect(await effort()).toBe('max') // the request's holds
  w.model = 'claude-haiku-5-5'
  await pane.press({ key: 'pane-refresh' })
  expect(await effort()).toBe(undefined) // nothing was heard of this model, and the settings keep nothing for it
  w.model = 'claude-opus-5-5'
  await pane.press({ key: 'pane-refresh' })
  expect(await effort()).toBe('max') // it is kept outside the state that a /clear empties
})

test('Account: an effort the owner sets by /effort shows at once, before the next request (G3.454)', async ($, on) => {
  world(on, { settings: KEPT_EFFORT() })
  let said: string | undefined = 'Set effort level to medium (saved as your default for new sessions): Balanced approach'
  on('command.run', { command: 'effort' }, () => ({ text: said }) as any)
  const pane = await opened($)
  const effort = async () => /⚡ (\w+)/.exec((await rowText(pane, 'account'))[0]!)?.[1]
  await stepTurn($, { ...STEP, model: 'claude-opus-5-5', effort: 'xhigh' })
  expect(await effort()).toBe('xhigh')
  await $.command.run({ command: 'effort', args: 'medium' } as any)
  expect(await effort()).toBe('medium')
  said = 'Invalid argument: hihg. Valid options are: low, medium, high'
  await $.command.run({ command: 'effort', args: 'hihg' } as any)
  expect(await effort()).toBe('medium')
})

test('Account: with no start screen the effort is what CLAUDE_CODE_EFFORT_LEVEL names', async ($, on) => {
  world(on, { settings: KEPT_EFFORT(), env: { HOME, CLAUDE_CODE_EFFORT_LEVEL: 'medium' } })
  expect((await rowText(await opened($), 'account'))[0]).toBe('Opus 5.5   ⚡ medium   📡 remote on')
})

for (const surface of SURFACES) {
  test(`P1 on ${surface}: finished phases dim, two marked building, the closed plans not counted`, async ($, on) => {
    world(on, { files: { [`${FOLDER}/2026-12-14-export-formats.md`]: PARALLEL, [SECOND]: { text: OTHER('Other plan'), mtimeMs: NOW - 90_000 }, ...closedPlans('2026-12-01', '2026-12-02', '2026-12-03') } })
    await start($, surface)
    await expectState($, surface, 'P1')
  })

  test(`P2 on ${surface}: a phase building since before this session`, async ($, on) => {
    world(on, { files: { [D1]: HALF_BUILT, [NOTE]: NOTE_TEXT }, startedAt: NOW })
    await sessionStart($, { ...START, surface })
    await expectState($, surface, 'P2r')
  })

  test(`P4 on ${surface}: closed with its report while its run is stopped, then on in another session`, async ($, on) => {
    const w = world(on, { files: { [D1]: CLOSED(BUILT(PLAN_TEXT), '2026-12-14 — accepted with 1 gap'), [REPORT]: FAILED_GATE } })
    // Its last turn still goes on: once that is over the run goes, and its plan with it.
    setRuns(w, { '/repo': { ...RUN, owner: 'theirs', state: 'stopped', kind: 'owner', isTurnOn: true } })
    await start($, surface)
    await expectState($, surface, 'P4')
    setRuns(w, { '/repo': { ...RUN, owner: 'theirs' } })
    await w.clock.advance(1000)
    await expectState($, surface, 'P4c')
  })

  test(`P5 on ${surface}: every plan closed`, async ($, on) => {
    world(on, { files: closedPlans('2026-12-01', '2026-12-02', '2026-12-03') })
    await start($, surface)
    await expectState($, surface, 'P5')
  })

  test(`V1 on ${surface}: a report with a gate left to CI`, async ($, on) => {
    world(on, { files: { [D1]: BUILT(PLAN_TEXT), [REPORT]: ON_CI } })
    await start($, surface)
    await expectState($, surface, 'V1')
  })
}

// ---- The cards ----

test('cards order: Account, Context, Shells, Agents, Plans, Repo; a hidden one is skipped, and Shells cannot be hidden', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  const order = async () => (await pane.findAll({ type: 'Box' })).map((one: any) => one.key).filter((key: string | undefined) => key !== undefined && CARD_KEYS.includes(key))
  expect(await order()).toEqual(['account', 'context', 'plans', 'repo'])
  await spawns($, w, 'a', 'Look')
  expect(await order()).toEqual(['account', 'context', 'agents', 'plans', 'repo'])
  await leaves($, w, [background('b1', 'npm test')])
  await w.clock.advance(1000)
  expect(await order()).toEqual(CARD_KEYS)
  await pane.press({ key: 'pane-settings' })
  for (const key of ['card-verify', 'card-shells']) expect(await pane.find({ key })).toBeUndefined()
  await pane.press({ key: 'card-account' })
  expect(optionsSet(w).hidden).toEqual(['account'])
  await pane.press({ key: 'settings-back' })
  expect(await order()).toEqual(['context', 'shells', 'agents', 'plans', 'repo'])
  // A file that names it, by hand or from a later dforge, hides it no more.
  setOptions(w, { hidden: ['shells'] })
  await w.clock.advance(1000)
  expect(await order()).toEqual(CARD_KEYS)
})

test("what lies below the pane's edge is counted by the host: the cards and every page scroll under their first row, which stays (G3.04)", async ($, on) => {
  const w = await runSession($, on)
  const pane = await paneOf($)
  await w.clock.advance(1000)
  const keysOf = (node: any) => (childrenOf(node) as any[]).map(one => one.props.key)
  /** The rows of what is drawn: the one that stays, those that scroll. */
  const parts = async () => {
    const [stays, scrolls, ...more] = childrenOf(await pane.find({ key: 'page' })) as any[]
    expect([scrolls.props.overflowY, more]).toEqual(['scroll', []])
    return [stays.props.key, ...keysOf(scrolls)]
  }
  expect(await parts()).toEqual(['header', 'context', 'plans'])
  await pane.press({ key: 'pane-settings' })
  expect((await parts()).slice(0, 3)).toEqual(['settings-row-0', 'settings-row-1', 'settings-row-2'])
  await pane.press({ key: 'options-reset' })
  expect(await parts()).toEqual([0, 1, 2, 3, 4].map(row => `settings-row-${row}`))
  await answered($, 'run')
  expect((await parts()).slice(0, 3)).toEqual(['run-row-0', 'run-row-1', 'run-row-2'])
})

test('the palette follows the theme /config names, light or dark', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  const frame = async () => (await pane.find({ key: 'repo' }))?.props.borderColor
  expect(await frame()).toBe(PALETTES.dark.blue)
  w.theme = 'light'
  await pane.press({ key: 'pane-refresh' })
  expect(await frame()).toBe(PALETTES.light.blue)
})

test('no Log card, toggle or wording', async ($, on) => {
  world(on)
  const pane = await opened($)
  expect(JSON.stringify(await pane.drawn())).not.toMatch(/\bLog\b/)
  await pane.press({ key: 'pane-settings' })
  expect(await pane.find({ key: 'card-log' })).toBeUndefined()
  expect(JSON.stringify(await pane.drawn())).not.toMatch(/\bLog\b/)
})

test('the header has the switcher, Settings and Refresh, and no clock', async ($, on) => {
  world(on, { files: { [D1]: PLAN_TEXT, [SECOND]: { text: OTHER('Other plan'), mtimeMs: NOW - 90_000 } } })
  const pane = await opened($)
  expect(await place(pane)).toBe('1 of 2')
  expect(await pane.find({ key: 'header-read' })).toBeUndefined()
  await pane.unmount()
  const narrow = await $.ui.mount({ ...PANE(40), surface: 'terminal' })
  expect([await place(narrow), await label(narrow, 'pane-settings'), await label(narrow, 'pane-refresh')]).toEqual(['1 of 2', 'Settings', 'Refresh'])
})

test("the header and a page's Back name no key to the host in the terminal, which writes it before the name and broke the row in two; the desktop, which tells a plugin of no key, has them", async ($, on) => {
  world(on, { files: { [D1]: PLAN_TEXT, [SECOND]: { text: OTHER('Other plan'), mtimeMs: NOW - 90_000 } } })
  await sessionStart($, START)
  const keysOf = async (surface: Surface) => {
    const pane = await $.ui.mount({ ...PANE(), surface })
    const keyOf = async (key: string) => (await pane.find({ key }))!.props.hotkey
    const header = [await keyOf('plan-previous'), await keyOf('plan-next'), await keyOf('pane-settings'), await keyOf('pane-refresh')]
    await pane.press({ key: 'pane-settings' })
    const page = [await keyOf('settings-back'), await keyOf('options-reset')]
    await answered($, 'run')
    const question = await keyOf('run-back')
    await pane.press({ key: 'run-back' })
    await pane.unmount()
    return [...header, ...page, question]
  }
  expect(await keysOf('terminal')).toEqual(Array(7).fill(undefined))
  // Reset options has no key any more, on either.
  expect(await keysOf('desktop')).toEqual(['[', ']', 's', 'r', 'b', undefined, 'b'])
})

test('Settings opened by its button, or by the command, has the ring on Back, where a second Enter changes nothing', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  const rings = () => w.calls.filter(one => one.startsWith('focus ')).map(one => one.slice('focus '.length))
  // No ring stands in a pane without the keys, and the command was typed in the prompt: it asks for them, the pane open already or not.
  const keysAsked = () => w.calls.filter(one => one === 'open dforge-cockpit focus').length
  await pane.press({ key: 'pane-settings' })
  await pane.press({ key: 'settings-back' })
  const before = keysAsked()
  await $.command.run(run('settings'))
  expect(keysAsked()).toBe(before + 1)
  await pane.press({ key: 'settings-back' })
  w.isPaneUp = false
  await $.command.run(run('settings'))
  expect(keysAsked()).toBe(before + 2)
  // The kit of Claude Code 2.1.345 raises no ui.focus of a plugin's own.
  if (rings().length === 0) return
  expect(rings()).toEqual(['settings-back', 'pane-settings', 'settings-back', 'pane-settings', 'settings-back'])
})

test("Back puts the ring on the button that opened the page: the auto run's, or Settings", async ($, on) => {
  const w = await runSession($, on)
  const pane = await paneOf($)
  await answered($, 'run')
  await pane.press({ key: 'run-back' })
  await pane.press({ key: 'pane-settings' })
  await pane.press({ key: 'settings-back' })
  const rings = w.calls.filter(one => one.startsWith('focus ')).map(one => one.slice('focus '.length))
  // The kit of Claude Code 2.1.345 raises no ui.focus of a plugin's own.
  if (rings.length === 0) return
  expect(rings).toEqual(['run-cancel', 'run-ask', 'settings-back', 'pane-settings'])
})

test('the plans folder is docs/dforge/plans under the repository root, from a session started in a subfolder', async ($, on) => {
  const w = world(on, { sessionRoot: '/repo/packages/web' })
  w.dirs.add('/repo/packages/web')
  const pane = await opened($)
  expect(await shownTitle(pane)).toBe('Export orders to CSV')
})

test('a stored plans folder changes nothing', async ($, on) => {
  const w = world(on, { files: { [D1]: PLAN_TEXT, 'docs/specs/2026-12-01-specs.md': OTHER('Specs plan') } })
  w.stored.folders = { '/repo': 'docs/specs' }
  const pane = await opened($)
  expect((await rowText(pane, 'plans'))[0]).toBe('Export orders to CSV')
  expect(w.calls.some(call => call === 'list /repo/docs/specs')).toBe(false)
  await pane.press({ key: 'pane-settings' })
  expect(await pane.find({ type: 'Input' })).toBeUndefined()
  expect(await pane.find({ key: 'folder-change' })).toBeUndefined()
})

test('the old stored keys are ignored, the new ones checked', async ($, on) => {
  const w = world(on)
  setOptions(w, { cards: ['plan', 'context'], folders: { '/repo': 'docs/specs' }, budget: 33, collapsed: ['plan', 'log', 'verify', 'repo'], limits: 'yes', openAtStart: 'sometimes', hidden: ['log', 'verify'] })
  const pane = await opened($)
  await leaves($, w, [background('b1', 'npm test')])
  await w.clock.advance(1000)
  await spawns($, w, 'a', 'Look')
  for (const key of CARD_KEYS) expect(await pane.find({ key })).toBeDefined()
  expect(await headline(pane, 'context')).toBe('380k of 500k')
  expect(await label(pane, 'repo-title')).toBe('▸ acme/orders')
  expect(await label(pane, 'plans-title')).toBe('▾ Plans')
  expect((await rowText(pane, 'account')).some(row => row.startsWith('5h'))).toBe(true)
  expect(w.calls).toContain('open dforge-cockpit')
})

test('control characters from a plan, a note, the account and git are stripped', async ($, on) => {
  const evil = '\u001b[2J\u202E'
  world(on, {
    files: {
      [D1]: PLAN_TEXT.replace('# Export orders to CSV', `# Export${evil} orders`),
      [NOTE]: NOTE_TEXT.replace('1. Phase 3: write', `1. Phase 3:${evil} write`),
      [ACCOUNT_FILE]: JSON.stringify({ oauthAccount: { emailAddress: `dev${evil}@example.com`, planDisplayName: `Max${evil}` } }),
    },
    detect: detect({ branch: `main\u001b]0;title\u0007${evil}` }),
  })
  const pane = await opened($)
  const drawn = runsIn(await pane.drawn())
    .map(([text]) => text)
    .join('\n')
  expect(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(drawn)).toBe(false)
  expect((await rowText(pane, 'plans'))[0]).toBe('Export orders')
  expect(await headline(pane, 'account')).toBe('Max')
  expect((await rowText(pane, 'repo'))[0]).toMatch(/^🌿 main  /)
})

test('a report that cannot be parsed says so in Plans', async ($, on) => {
  world(on, { files: { [D1]: BUILT(PLAN_TEXT), [REPORT]: '# Verification: Export orders to CSV\n\nNo table yet.\n' } })
  const pane = await opened($)
  expect(await headline(pane, 'plans')).toBe('report not read')
  const rows = await rowText(pane, 'plans')
  expect(rows.slice(1, 3).map(row => row.trim())).toEqual(['❌ its report cannot be read', 'No "## Asked items" table'])
})

test('a report under another name is found by its heading and Plan line', async ($, on) => {
  world(on, { files: { [D1]: BUILT(PLAN_TEXT), [`${FOLDER}/2026-12-14-report.md`]: REPORT_TEXT } })
  const pane = await opened($)
  expect(await headline(pane, 'plans')).toBe('4 of 6 asks')
})

test('a folder that can no longer be read keeps the last reading, stale', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  w.failList.add(`/repo/${FOLDER}`)
  await w.clock.advance(1000)
  expect(await headline(pane, 'plans')).toBe('stale')
  expect((await rowText(pane, 'plans')).slice(0, 3).map(row => row.trim())).toEqual(['Export orders to CSV', '❌ plan.md could not be read', 'the last reading:'])
})

// ---- Account readers ----

test('Account: the model and effort follow each main-loop step, not a subagent', async ($, on) => {
  world(on)
  const pane = await opened($)
  expect((await rowText(pane, 'account'))[0]).toBe('Opus 5.5   ⚡ high   📡 remote on')
  await stepTurn($, { ...STEP, agentId: 'agent-1' })
  expect((await rowText(pane, 'account'))[0]).toBe('Opus 5.5   ⚡ high   📡 remote on')
  await stepTurn($, STEP)
  expect((await rowText(pane, 'account'))[0]).toBe('Fable 5.2   ⚡ max   📡 remote on')
  await stepTurn($, { ...STEP, effort: 42 })
  expect((await rowText(pane, 'account'))[0]).toBe('Fable 5.2   ⚡ 42   📡 remote on') // a number as the effort
})

test('Account: remote on with a device attached or the setting on, remote off otherwise, no device named', async ($, on) => {
  const w = world(on, { remoteControl: 'false' })
  const pane = await opened($)
  expect((await rowText(pane, 'account'))[0]).toBe('Opus 5.5   ⚡ high   📡 remote off')
  await $.session.attach({ surface: 'mobile', clientId: 'mobile:1' })
  expect((await rowText(pane, 'account'))[0]).toBe('Opus 5.5   ⚡ high   📡 remote on')
  await $.session.detach({ surface: 'mobile', clientId: 'mobile:1', reason: 'detach' })
  expect((await rowText(pane, 'account'))[0]).toBe('Opus 5.5   ⚡ high   📡 remote off')
  w.remoteControl = 'true'
  await pane.press({ key: 'pane-refresh' })
  expect((await rowText(pane, 'account'))[0]).toBe('Opus 5.5   ⚡ high   📡 remote on')
})

test('Account: a device that was attached before this conversation began is seen', async ($, on) => {
  const w = world(on, { remoteControl: 'false', clients: [{ id: 'mobile:1', surface: 'mobile' }] })
  const pane = await opened($)
  const remote = async () => (await rowText(pane, 'account'))[0]!.split('   ')[2]
  expect(await remote()).toBe('📡 remote on')
  // A second phone leaves, and the first is still there.
  await $.session.attach({ surface: 'mobile', clientId: 'mobile:2' })
  await $.session.detach({ surface: 'mobile', clientId: 'mobile:2', reason: 'detach' })
  expect(await remote()).toBe('📡 remote on')
  await $.session.detach({ surface: 'mobile', clientId: 'mobile:1', reason: 'detach' })
  expect(await remote()).toBe('📡 remote off')
})

test('Account: with no answer on Remote Control the card has no word of it, and once it answers it has', async ($, on) => {
  const w = world(on, { remoteControl: 'false', failConfig: true })
  const pane = await opened($)
  const remote = async () => (await rowText(pane, 'account'))[0]!.split('   ')[2]
  expect(await remote()).toBeUndefined()
  w.failConfig = false
  await pane.press({ key: 'pane-refresh' })
  expect(await remote()).toBe('📡 remote off')
  w.failConfig = true
  await pane.press({ key: 'pane-refresh' })
  expect(await remote()).toBe('📡 remote off')
})

const loginOf = (emailAddress: string): File => ({ text: JSON.stringify({ oauthAccount: { emailAddress, planDisplayName: 'Claude Max' } }), mtimeMs: NOW })

for (const [when, isDoneFirst, limits, row] of [
  ['once its dialog is done', true, limitsOf(['five_hour', 3, 4 * HOUR]), expect.stringMatching(/ 3%/)],
  ['as its dialog opens', false, [], 'no usage limits on this account'],
] as [string, boolean, World['limits'], unknown][]) {
  test(`Account: after /login, which comes back ${when}, the card is the second account's, with none of the first one's limits`, async ($, on) => {
    const signsIn = () => (w.files[ACCOUNT_FILE] = loginOf('second@example.com'))
    on('command.run', { command: 'login' }, () => {
      if (isDoneFirst) signsIn()
      return { text: 'Login successful' }
    })
    const w = world(on, { files: { [D1]: PLAN_TEXT, [ACCOUNT_FILE]: loginOf('first@example.com') }, limits: limitsOf(['five_hour', 97, HOUR]) })
    const pane = await opened($)
    const shown = async () => [await label(pane, 'account-title'), await headline(pane, 'account'), (await rowText(pane, 'account')).slice(1).join(' ')]
    const first = ['▾ first@example.com', '▲ 5h 97% · Max', expect.stringMatching(/ 97%/)]
    expect(await shown()).toEqual(first)
    await $.command.run({ command: 'login', args: '' } as any)
    await w.clock.advance(0)
    expect(await shown()).toEqual(isDoneFirst ? ['▾ second@example.com', 'Max', 'limits after the first reply'] : first)
    signsIn()
    w.limits = limits
    await turnEnd($, TURN)
    expect(await shown()).toEqual(['▾ second@example.com', 'Max', row])
    // Read for that one command, and not at every turn's end from then on.
    const reads = () => w.calls.filter(call => /\.claude\.json$/.test(call)).length
    const before = reads()
    await turnEnd($, TURN)
    expect(reads()).toBe(before)
  })
}

test('Account: another theme or Remote Control turned on in /config shows at once', async ($, on) => {
  on('command.run', { command: 'config' }, () => {
    w.remoteControl = 'true'
    return { text: '' }
  })
  const w = world(on, { remoteControl: 'false' })
  const pane = await opened($)
  await $.command.run({ command: 'config', args: '' } as any)
  await w.clock.advance(0)
  expect((await rowText(pane, 'account'))[0]).toBe('Opus 5.5   ⚡ high   📡 remote on')
})

test('Account: a file that was half written as the pane opened, or at a Refresh, is read again within a minute', async ($, on) => {
  const w = world(on, { files: { [D1]: PLAN_TEXT, [ACCOUNT_FILE]: '{"oauthAcc' } })
  const pane = await opened($)
  expect(await label(pane, 'account-title')).toBe('▾ Account')
  w.files[ACCOUNT_FILE] = loginOf('first@example.com')
  await w.clock.advance(MINUTE)
  expect(await label(pane, 'account-title')).toBe('▾ first@example.com')
  w.files[ACCOUNT_FILE] = { text: '{"oauthAcc', mtimeMs: NOW }
  await pane.press({ key: 'pane-refresh' })
  expect(await headline(pane, 'account')).toMatch(/^stale · /)
  w.files[ACCOUNT_FILE] = loginOf('second@example.com')
  await w.clock.advance(MINUTE)
  expect([await label(pane, 'account-title'), await headline(pane, 'account')]).toEqual(['▾ second@example.com', 'Max'])
})

test('Account: the limits read "after the first reply" until a turn ends, then "no usage limits"', async ($, on) => {
  world(on, { limits: [] })
  const pane = await opened($)
  expect((await rowText(pane, 'account')).at(-1)).toBe('limits after the first reply')
  await turnEnd($, TURN)
  expect((await rowText(pane, 'account')).at(-1)).toBe('no usage limits on this account')
})

test('Account: an interrupted or failed turn is not a reply', async ($, on) => {
  world(on, { limits: [] })
  const pane = await opened($)
  await turnEnd($, { ...TURN, isAborted: true, reason: 'aborted' })
  expect((await rowText(pane, 'account')).at(-1)).toBe('limits after the first reply')
  await turnEnd($, { ...TURN, reason: 'error' })
  expect((await rowText(pane, 'account')).at(-1)).toBe('limits after the first reply')
  await turnEnd($, TURN)
  expect((await rowText(pane, 'account')).at(-1)).toBe('no usage limits on this account')
})

test('Account: Refresh takes a model chosen since, and keeps the last step\'s effort while the model holds', async ($, on) => {
  const w = world(on)
  const pane = await opened($)
  await stepTurn($, { ...STEP, model: 'claude-opus-5-5', effort: 'max' })
  await pane.press({ key: 'pane-refresh' })
  expect((await rowText(pane, 'account'))[0]).toBe('Opus 5.5   ⚡ max   📡 remote on')
  // The session spells the same model with its window: nothing changed.
  expect(w.toasts.at(-1)).toBe('Reread: no change')
  w.model = 'claude-sonnet-5-5'
  await pane.press({ key: 'pane-refresh' })
  expect((await rowText(pane, 'account'))[0]).toBe('Sonnet 5.5   ⚡ high   📡 remote on')
})
