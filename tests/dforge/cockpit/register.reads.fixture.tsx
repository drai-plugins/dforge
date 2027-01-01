// What each press asks of Git, of the disk and of the engine, when it goes and at each of its refusals: no more than
// reads.fixture.mjs has of it, counted before the presses had one function that says what they may do.
import { expect } from 'claude-code/testing'
import { claimName, claimText } from './claims.mjs'
import { READS } from './reads.fixture.mjs'
import type { World } from './register.fixture'
import {
  BUILT, BUILT_OTHER, CLAIMS, CLOSED, CSV_PIECE, D1, DESIGN, FINISHED_REPORT, GAP_REPORT, HALF_BUILT, HERE, HOUR, ITEMS, ITEM_FILE, LANDS, LEFT_OUT,
  LIVE_THERE, MERGE_CLAIM, NOTE, NOTE_TEXT, NOW, OLD_RUN, ON, OTHER, PIECE, PIECE_PLAN, PLAN_NEXT, PLAN_TEXT, PR_OPEN, REFUSALS, REPORT, REPORT_TEXT, RM_PIECE, ROADMAP,
  RUN, SECOND, SETTLE, START, STUDIO, THEIRS, UNMARKED, VERIFIED, WORK, WORKTREE, answered, asked, attended, cardText, defers, detect, inWorktree, landing, landsHere, mainStep,
  makesWorktree, paneOf, pickItem, picks, placedAt, put, putLanding, removable, resumable, runSession, runsFileOf, says, sessionStart, setPicked, setRuns, stands, started, status, turn,
} from './register.fixture'

type Count = { git: number; files: number; engine: number }
const GIT = ['vcs.detect', 'vcs.status', 'vcs.diff']
const FILES = ['fs.exists', 'fs.stat', 'fs.list', 'fs.read', 'fs.write', 'fs.copy', 'fs.remove']
const ENGINE = ['session.info', 'session.usage', 'session.repo', 'agent.list', 'prompt.read', 'settings.read', 'config.list', 'store.get', 'store.set']
/** `on` for a test's world, which counts there what the mod asks: one event takes one hook alone, so the count stands in the world's own answers. */
function counted(on: any): { count: Count; on: any } {
  const count: Count = { git: 0, files: 0, engine: 0 }
  const of = (event: string, e: any): keyof Count | null =>
    event === 'process.run' ? (e.argv[0] === 'git' ? 'git' : 'engine') : GIT.includes(event) ? 'git' : FILES.includes(event) ? 'files' : ENGINE.includes(event) ? 'engine' : null
  const heard = (event: string, ...given: any[]) => {
    const hook = given.pop()
    return on(event, ...given, event.startsWith('turn.') ? hook : (on$: unknown, e: any, next: any) => {
      const by = of(event, e)
      if (by !== null) count[by] += 1
      return hook(on$, e, next)
    })
  }
  return { count, on: heard }
}

/** What stands before the press, the press with what came of it in words, and words that only this case has. `goes`: what follows within a second is part of it. */
type Ready = { w: World; pane?: any }
type Case = { name: string; before: ($: any, on: any) => Promise<Ready>; press: ($: any, one: Ready) => Promise<unknown>; says: string; goes?: true }

const command = (args: string) => ($: any) => answered($, args)
/** One that asks a broken file again and again, with the clock between its tries. */
const patient = (args: string) => async ($: any, { w }: Ready) => {
  const said = answered($, args)
  for (let n = 0; n < 10; n += 1) await w.clock.advance(SETTLE)
  return said
}
/** A press in the pane: the words under it, or the line that it left. */
const key = (name: string, card = 'plans') => async (_: any, { w, pane }: Ready) => {
  const lines = w.logs.length
  await pane.press({ key: name })
  await w.clock.advance(0)
  return [...w.logs.slice(lines), await cardText(pane, card)].join(' | ')
}
const withPane = async ($: any, w: World): Promise<Ready> => {
  await answered($, '')
  const pane = await paneOf($)
  await w.clock.advance(SETTLE)
  return { w, pane }
}
const MAIN = { detect: detect({ mainRoot: '/repo' }) }
const plan = (text: string, more: Record<string, string> = {}, given = {}) => async ($: any, on: any): Promise<Ready> => ({ w: await runSession($, on, { ...MAIN, files: { [D1]: text, ...more }, ...given }) })
const then = (before: Case['before'], act: ($: any, one: Ready) => unknown): Case['before'] => async ($, on) => {
  const one = await before($, on)
  await act($, one)
  return one
}
const busy = async ($: any, { w }: Ready) => {
  await says($, w, 'busy')
  await mainStep($)
}
const typed = (_: any, { w }: Ready) => void (w.draft = 'half a thought')
const runElse = (_: any, { w }: Ready) => setRuns(w, { '/repo': { ...RUN, plan: SECOND, owner: 'other', stampedAt: w.clock.now() } })
const atWork = (cwd: string) => (_: any, { w }: Ready) => void (w.agentsList = [{ id: '8d21c0aa', kind: 'interactive', cwd, sessionId: '8d21c0aa-0000', name: 'export', startedAt: NOW, status: 'busy' }])

const PROGRAMME = `${WORK}/2026-12-01-0900-remote/design.md`
const FIRST = `${WORK}/2026-12-01-0901-kernels`
const PARTS = `# Remote\n\n**Status:** partly planned — 2 of 2 parts\n\n## Asked\n\n1. a\n\n## Roadmap\n\n| Part | Asks | Areas it changes | Depends on | Folder |\n|---|---|---|---|---|\n| 1 Kernels | 1 | a | - | \`${FIRST}\` |\n| 2 Terminal | 1 | b | 1 | \`${WORK}/${PIECE}\` |\n`
const PART = STUDIO(UNMARKED).replace('**Approved:**', `**Design:** ${PROGRAMME} · part 2 of 2\n**Approved:**`)
const PARENT = (lines = '') => OTHER('Kernels').replace('**Approved:** 2026-12-01', `**Approved:** 2026-12-01${lines}`)
const IN_CODEX = UNMARKED.replace('**Approved:** 2026-12-10', '**Approved:** 2026-12-10\n**Run:** auto run in Codex since 2026-12-15 13:10')
const GALLERY = `${WORK}/2026-12-09-0900-gallery/design.md`
const IDEA = '# Gallery characters\n\n**Status:** not planned\n\n## Asked\n\n1. a\n'

const stopped = (over: Record<string, unknown> = {}) => (_: any, { w }: Ready) => setRuns(w, { '/repo': { ...OLD_RUN, plan: D1, leftFiles: [], ...over } })
const asks = async ($: any, one: Ready) => void (one.pane = await asked($, one.w))

export const STARTS: Case[] = [
  { name: 'Auto run: asks', before: plan(UNMARKED), press: command('run'), says: 'Cockpit opened.' },
  { name: 'Auto run, the button: asks', before: async ($, on) => withPane($, (await plan(UNMARKED)($, on)).w), press: key('run-ask'), says: '', goes: true },
  { name: 'Start: goes', before: then(plan(UNMARKED), asks), press: key('run-start'), says: '', goes: true },
  { name: 'Start: another run came meanwhile', before: then(then(plan(UNMARKED), asks), runElse), press: key('run-start'), says: 'on in another session', goes: true },
  { name: 'Start: a stopped run came meanwhile', before: then(then(plan(UNMARKED), asks), stopped({ plan: SECOND })), press: key('run-start'), says: 'is stopped', goes: true },
  { name: 'Start: another session at work', before: then(then(plan(UNMARKED), asks), atWork('/repo')), press: key('run-start'), says: '8d21c0aa', goes: true },
  { name: 'Start: another session at work, pressed again', before: then(then(then(then(plan(UNMARKED), asks), atWork('/repo')), async ($, one) => {
    await key('run-start')($, one)
    await one.w.clock.advance(SETTLE)
    await one.pane.unmount()
  }), asks), press: key('run-start'), says: '', goes: true },
  { name: 'Start: the changes cannot be read', before: then(then(plan(UNMARKED), asks), (_, { w }) => void (w.status = { unknown: 'not trusted' })), press: key('run-start'), says: 'uncommitted changes cannot be read', goes: true },
  { name: 'Start: unsent text waits', before: then(then(plan(UNMARKED), asks), typed), press: key('run-start'), says: '', goes: true },
  { name: 'Auto run: only in the terminal', before: then(plan(UNMARKED), $ => sessionStart($, { ...START, surface: 'desktop' })), press: command('run'), says: 'Only in the terminal' },
  { name: 'Auto run: closed', before: plan(CLOSED(UNMARKED, '2026-12-14 — given up')), press: command(`run ${D1}`), says: 'It is closed' },
  { name: 'Auto run: a clean report', before: plan(BUILT(PLAN_TEXT), { [REPORT]: FINISHED_REPORT }), press: command(`run ${D1}`), says: '' },
  { name: 'Auto run: a report with an ask open', before: plan(BUILT(PLAN_TEXT), { [REPORT]: REPORT_TEXT }), press: command(`run ${D1}`), says: 'It has a report' },
  { name: 'Auto run: not approved', before: plan(UNMARKED.replace('**Approved:** 2026-12-10\n', '')), press: command(`run ${D1}`), says: 'Not approved' },
  { name: 'Auto run: a phase that is not read', before: plan(UNMARKED.replace('### Phase 2:', '### Phase two:')), press: command(`run ${D1}`), says: 'Phase' },
  { name: 'Auto run: half built', before: plan(HALF_BUILT), press: command('run'), says: 'half built' },
  { name: 'Auto run: on another branch', before: plan(ON('feat/other', UNMARKED)), press: command(`run ${D1}`), says: 'Built on feat/other' },
  { name: 'Auto run: in a worktree that is gone', before: then(plan(UNMARKED), (_, { w }) => {
    makesWorktree(w)
    for (const path of Object.keys(w.files).filter(one => one.startsWith(`${WORKTREE}/`) || one.includes('/.git/worktrees/'))) delete w.files[path]
    for (const dir of [...w.dirs].filter(one => one.startsWith(WORKTREE) || one.includes('/.git/worktrees'))) w.dirs.delete(dir)
    stands(w, '/repo')
  }), press: command(`run ${D1}`), says: 'worktree' },
  { name: 'Auto run: a part waits for another', before: plan(UNMARKED, { [PIECE_PLAN]: PART, [PROGRAMME]: PARTS, [`${FIRST}/plan.md`]: PARENT() }), press: command(`run ${PIECE_PLAN}`), says: 'has no report yet' },
  { name: 'Auto run: a part whose parent landed elsewhere', before: then(
    plan(UNMARKED, { [PIECE_PLAN]: PART, [PROGRAMME]: PARTS, [`${FIRST}/plan.md`]: PARENT('\n**From:** feat/x at abc1234\n**Landed:** 2026-12-02 def5678, from aaa1111'), [`${FIRST}/verify.md`]: REPORT_TEXT }),
    (_, { w }) => void (w.onProc = argv => (argv.includes('--is-ancestor') ? { exitCode: 1, stdout: '', stderr: '' } : undefined)),
  ), press: command(`run ${PIECE_PLAN}`), says: 'which this one is not built on' },
  { name: 'Auto run: another build here', before: plan(UNMARKED, { [SECOND]: ON(HERE, BUILT_OTHER) }), press: command(`run ${D1}`), says: 'Other plan' },
  { name: 'Auto run: a run in another session', before: then(plan(UNMARKED), runElse), press: command(`run ${D1}`), says: 'on in another session' },
  { name: 'Auto run: the run is on here', before: async ($, on) => ({ w: await started($, on) }), press: command('run'), says: 'The auto run is on' },
  { name: 'Auto run: the plan cannot be read', before: then(plan(UNMARKED), (_, { w }) => void w.failRead.add(`/repo/${D1}`)), press: command(`run ${D1}`), says: 'cannot be read' },
  { name: 'Auto run: the runs on record cannot be read', before: then(plan(UNMARKED), (_, { w }) => put(w, runsFileOf(), '\0'.repeat(64))), press: patient(`run ${D1}`), says: 'three minutes will tell' },
  { name: 'Auto run: Codex has the plan', before: plan(IN_CODEX), press: command(`run ${D1}`), says: 'Codex' },
  { name: 'Auto run: Codex has the plan, pressed again', before: then(plan(IN_CODEX), $ => answered($, `run ${D1}`)), press: command(`run ${D1}`), says: 'Cockpit opened.' },
  { name: 'Auto run: a handoff is being written', before: async ($, on) => {
    const one = await attended($, on)
    await answered($, 'handoff')
    await one.w.clock.advance(SETTLE)
    return one
  }, press: command('run'), says: 'a handoff is being written' },
  { name: 'Auto run: the run of an older dforge', before: then(plan(UNMARKED), (_, { w }) => void (w.stored.runs = { '/repo': { ...OLD_RUN, kind: 'limit', limit: 'five_hour', resetsAt: NOW + HOUR, auto: true, reason: undefined, stampedAt: w.clock.now() } })), press: command('run'), says: 'not started' },
  { name: 'Auto run: Git names no repository', before: then(plan(UNMARKED), (_, { w }) => {
    makesWorktree(w)
    w.sessionRoot = WORKTREE
    w.failVcs = true
  }), press: command(`run ${D1}`), says: 'does not say which repository' },
  { name: 'Auto run, a pick: goes', before: plan(UNMARKED), press: async ($, { w }) => {
    await picks($, w, 'Auto run')
    return turn($, w, 'The cockpit starts it.')
  }, says: '', goes: true },
  { name: 'Go on: asks', before: then(plan(PLAN_TEXT), stopped()), press: command('run'), says: 'Cockpit opened.' },
  { name: 'Go on: goes', before: then(then(plan(PLAN_TEXT), stopped()), asks), press: key('run-fresh'), says: '', goes: true },
  { name: 'Go on: its turn still runs elsewhere', before: then(plan(PLAN_TEXT), (_, { w }) => setRuns(w, { '/repo': { ...OLD_RUN, plan: D1, isTurnOn: true, stampedAt: w.clock.now() } })), press: command('run'), says: 'still finishes its turn' },
  { name: 'Go on: the plan cannot be read', before: then(then(plan(PLAN_TEXT), stopped()), (_, { w }) => void w.failRead.add(`/repo/${D1}`)), press: command('run'), says: 'cannot be read' },
  { name: 'Go on: the changes cannot be read', before: then(then(plan(PLAN_TEXT), stopped({ leftFiles: undefined })), (_, { w }) => void (w.status = { unknown: 'not trusted' })), press: command('run'), says: 'uncommitted changes cannot be read' },
  { name: 'Go on: its plan is built on another branch', before: then(plan(ON('feat/other', PLAN_TEXT)), stopped()), press: command('run'), says: 'feat/other' },
  { name: 'Go on: Codex has the plan', before: then(plan(IN_CODEX), stopped()), press: command('run'), says: 'Codex' },
  { name: 'Go on: it went on meanwhile', before: then(then(then(plan(PLAN_TEXT), stopped()), asks), (_, { w }) => setRuns(w, { '/repo': { ...LIVE_THERE, plan: D1, stampedAt: w.clock.now() } })), press: key('run-fresh'), says: 'not started', goes: true },
]

const inBackground = (act: (w: World) => void = () => {}): Case['before'] => async ($, on) => {
  const w = await runSession($, on, MAIN)
  w.mode = 'auto'
  inWorktree(w)
  act(w)
  return withPane($, w)
}
const there = (change: (text: string) => string) => (w: World) => put(w, `${WORKTREE}/${D1}`, change(w.files[`${WORKTREE}/${D1}`]!.text), NOW + 9000)
/** What came meanwhile the button's press does not look for at 79d8055: the session that it starts refuses. */
export const BACKGROUND: Case[] = [
  { name: 'Run in background: goes', before: inBackground(), press: key('run-background'), says: '', goes: true },
  { name: 'Run in background: Codex has the plan', before: inBackground(there(text => text.replace('**Worktree:**', '**Run:** auto run in Codex since 2026-12-15 13:10\n**Worktree:**'))), press: key('run-background'), says: 'Codex' },
  { name: 'Run in background: not approved meanwhile', before: then(inBackground(), (_, { w }) => there(text => text.replace('**Approved:** 2026-12-10', '**Approved:** -'))(w)), press: key('run-background'), says: '', goes: true },
  { name: 'Run in background: closed meanwhile', before: then(inBackground(), (_, { w }) => there(text => CLOSED(text, '2026-12-15 — done'))(w)), press: key('run-background'), says: '', goes: true },
  { name: 'Run in background: a report came meanwhile', before: then(inBackground(), (_, { w }) => put(w, `${WORKTREE}/${REPORT}`, REPORT_TEXT, NOW + 9000)), press: key('run-background'), says: '', goes: true },
  { name: 'Run in background: a session stands there already', before: then(inBackground(), (_, { w }) => void (w.agentsList = [{ id: '5f3a9c1e', kind: 'background', cwd: WORKTREE, sessionId: '5f3a9c1e-0000', name: CSV_PIECE, startedAt: NOW, status: 'busy' }])), press: key('run-background'), says: '', goes: true },
]

export const RESUMES: Case[] = [
  { name: 'Resume: goes', before: async ($, on) => ({ w: await resumable($, on) }), press: command('resume'), says: 'Clearing, then', goes: true },
  { name: 'Resume, the button: goes', before: async ($, on) => withPane($, await resumable($, on)), press: key('resume'), says: '', goes: true },
  ...REFUSALS.map(([name, why, given, act]): Case => ({ name: `Resume: ${name}`, before: async ($, on) => {
    const w = await resumable($, on, given)
    await act?.($, w)
    await w.clock.advance(0)
    return { w }
  }, press: command('resume'), says: why.slice(0, 20) })),
  ...([
    ['the note is gone', w => void delete w.files[`/repo/${NOTE}`]],
    ['the note cannot be read', w => void w.failRead.add(`/repo/${NOTE}`)],
    ['the note has changed', w => put(w, NOTE, `${NOTE_TEXT}\nMore.\n`, NOW + 5)],
    ['its plan is closed', w => put(w, D1, CLOSED(PLAN_TEXT, '2026-12-15 — done'), NOW + 5)],
    ['its plan has a report', w => put(w, REPORT, REPORT_TEXT, NOW + 5)],
    ['took this note', w => {
      const file = `${CLAIMS}/${claimName(`/repo/${NOTE}`, NOTE_TEXT)}`
      w.files[file] = { text: claimText('4f2a9c', w.clock.now()), mtimeMs: w.clock.now() }
    }],
  ] as [string, (w: World) => void][]).map(([why, act]): Case => ({ name: `Resume, the button: ${why}`, before: then(async ($, on) => withPane($, await resumable($, on)), (_, { w }) => act(w)), press: async ($, one) => {
    const lines = one.w.logs.length
    await key('resume')($, one)
    await one.w.clock.advance(SETTLE)
    return one.w.logs.slice(lines).join(' | ')
  }, says: why, goes: true })),
  { name: 'Resume: a start is on its way', before: then(async ($, on) => ({ w: await resumable($, on) }), $ => answered($, 'resume')), press: command('resume'), says: 'already on its way' },
  { name: 'Resume: only in the terminal', before: then(async ($, on) => ({ w: await resumable($, on) }), $ => sessionStart($, { ...START, surface: 'desktop' })), press: command('resume'), says: 'Only in the terminal' },
  { name: 'Resume: of a step, goes', before: then(async ($, on) => ({ w: await runSession($, on, { files: { [D1]: PLAN_TEXT, [REPORT]: REPORT_TEXT, [DESIGN]: '# A list\n' } }) }), ($, { w }) => turn($, w, VERIFIED(PLAN_NEXT))), press: command('resume'), says: 'Clearing, then', goes: true },
]

export const HANDS: Case[] = [
  { name: 'Hand off: goes', before: ($, on) => attended($, on), press: command('handoff'), says: 'writes its note', goes: true },
  { name: 'Hand off, the button: goes', before: ($, on) => attended($, on), press: key('hand-off', 'context'), says: '', goes: true },
  { name: 'Hand off: nothing has been said', before: async ($, on) => ({ w: await runSession($, on, { files: {}, tokens: undefined, limits: [] }) }), press: command('handoff'), says: 'nothing has been said' },
  { name: 'Hand off: only in the terminal', before: then(($, on) => attended($, on), $ => sessionStart($, { ...START, surface: 'desktop' })), press: command('handoff'), says: 'Only in the terminal' },
  { name: 'Hand off: a turn', before: then(($, on) => attended($, on), busy), press: command('handoff'), says: 'still working' },
  { name: 'Hand off: unsent text', before: then(($, on) => attended($, on), typed), press: command('handoff'), says: 'the input holds text' },
  { name: 'Hand off: a run is on', before: then(($, on) => attended($, on), runElse), press: command('handoff'), says: 'Stop it first' },
  { name: 'Hand off: one is being written', before: then(($, on) => attended($, on), async ($, { w }) => {
    await answered($, 'handoff')
    await w.clock.advance(SETTLE)
  }), press: command('handoff'), says: 'being written' },
]

export const LEAVES: Case[] = ([
  ['goes', () => {}, 'main'],
  ['a turn', busy, 'still working'],
  ['unsent text', typed, 'the input holds text'],
  ['a run is on', (_: any, { w }: Ready) => setRuns(w, { [WORKTREE]: { ...RUN, owner: 'other', stampedAt: w.clock.now() } }), 'Stop it first'],
  ['a refused /cd', (_: any, { w }: Ready) => void (w.cdRefusal = 'the folder is not trusted'), 'not trusted'],
] as [string, ($: any, one: Ready) => unknown, string][]).map(([name, act, says]): Case => ({ name: `Leave: ${name}`, before: then(($, on) => landing($, on, WORKTREE), act), press: key('leave', 'repo'), says, ...(name === 'goes' ? { goes: true } : {}) }))

const designs: Case['before'] = ($, on) => defers($, on, { [GALLERY]: IDEA })
const items: Case['before'] = async ($, on) => {
  const { w, pane } = await defers($, on, { ...ROADMAP, [D1]: LEFT_OUT(LANDS('merge', UNMARKED)), [ITEM_FILE]: ITEMS })
  await pane.press({ key: 'deferred' })
  await w.clock.advance(SETTLE)
  await pickItem(pane, w, PIECE, 1)
  return { w, pane }
}
export const PLANS: Case[] = ([['Plan', designs, `plan-${GALLERY}`], ['Plan them', items, 'deferred-plan']] as [string, Case['before'], string][]).flatMap(([label, before, button]): Case[] => [
  { name: `${label}: goes`, before, press: key(button), says: '', goes: true },
  { name: `${label}: a turn`, before: then(before, busy), press: key(button), says: 'still working' },
  { name: `${label}: unsent text`, before: then(before, typed), press: key(button), says: 'the input holds text' },
  { name: `${label}: a run is on`, before: then(before, runElse), press: key(button), says: 'Stop it first' },
  label === 'Plan'
    ? { name: 'Plan: its design waits no longer', before: then(before, (_, { w }) => put(w, GALLERY, IDEA.replace('not planned', 'dropped — not worth it'), w.clock.now())), press: key(button), says: 'no longer waits' }
    : { name: 'Plan them: of a plan that is not finished', before: then(before, (_, { w, pane }) => pickItem(pane, w, CSV_PIECE, 1)), press: key(button), says: 'is not finished' },
])

const lands = (text = LANDS('merge'), given = {}, report = FINISHED_REPORT): Case['before'] => ($, on) => landsHere($, on, { [D1]: text, [REPORT]: report }, given)
const more = (_: any, { w }: Ready) => put(w, `/repo/${D1}`, w.files[`/repo/${D1}`]!.text.replace('## Phases', '7. Leave out the test orders.\n\n## Phases'), NOW + 600_000)
const inTree: Case['before'] = ($, on) => landing($, on, '/repo')
export const LANDINGS: Case[] = [
  { name: 'Merge: goes', before: lands(), press: key('land-merge'), says: '', goes: true },
  { name: 'Merge: with an ask open, goes', before: lands(LANDS('merge'), {}, GAP_REPORT), press: key('land-merge'), says: '', goes: true },
  { name: 'Pull request: goes', before: lands(), press: key('land-pr'), says: '', goes: true },
  { name: 'It is merged: goes', before: lands(PR_OPEN(LANDS('pull request'))), press: key('land-merged'), says: '', goes: true },
  ...['land-merge', 'land-pr'].flatMap((button): Case[] => {
    const label = button === 'land-merge' ? 'Merge' : 'Pull request'
    return [
      { name: `${label}: a turn`, before: then(lands(), busy), press: key(button), says: 'still working' },
      { name: `${label}: unsent text`, before: then(lands(), typed), press: key(button), says: 'the input holds text' },
      { name: `${label}: a build in hand`, before: then(lands(), (_, { w }) => {
        setPicked(w, { '/repo': D1 })
        put(w, SECOND, ON(HERE, BUILT_OTHER), NOW + 5)
      }), press: key(button), says: 'a build in hand' },
      { name: `${label}: a run is on`, before: then(lands(), runElse), press: key(button), says: 'Stop it first' },
    ]
  }),
  { name: 'Merge: another session lands', before: then(lands(), (_, { w }) => {
    const theirs = THEIRS(w, 60_000)
    put(w, MERGE_CLAIM, claimText(theirs.session, theirs.at), theirs.at)
  }), press: key('land-merge'), says: 'Not landed' },
  { name: 'Pull request: no remote', before: then(lands(LANDS('pull request')), (_, { w }) => void (w.detect = detect({ mainRoot: '/repo', remote: null }))), press: key('land-pr'), says: 'no remote' },
  { name: 'It is merged: unsent text', before: then(lands(PR_OPEN(LANDS('pull request'))), typed), press: key('land-merged'), says: 'the input holds text' },
  { name: 'Merge, of a worktree: goes', before: inTree, press: key('land-merge'), says: '', goes: true },
  { name: 'Merge, of a worktree: the main checkout on another branch', before: then(inTree, (_, { w }) => placedAt(w, '/repo', detect({ mainRoot: '/repo', branch: 'fix/tax' }))), press: key('land-merge'), says: 'fix/tax' },
  { name: 'Merge, of a worktree: changes in the main checkout', before: then(inTree, (_, { w }) => void (w.status = status({ modified: 2 }, 0))), press: key('land-merge'), says: '2 uncommitted changes' },
  { name: "Merge, of a worktree: the copy here has the owner's words", before: then(inTree, more), press: key('land-merge'), says: 'Press again' },
  { name: "Merge, of a worktree: the copy here has the owner's words, pressed again", before: then(then(inTree, more), key('land-merge')), press: key('land-merge'), says: '', goes: true },
  { name: 'Merge, in the row of another plan: goes', before: then(lands(), (_, { w }) => {
    putLanding(w, { landing: { state: 'not landed', why: 'a conflict in src/read.ts', at: w.clock.now() } })
    put(w, SECOND, OTHER('Other plan').replace(' (done)', ''), NOW + 5)
    setPicked(w, { '/repo': SECOND })
    return w.clock.advance(62_000)
  }), press: key(`land-merge-${CSV_PIECE}`), says: '', goes: true },
]

const shown = (act: ($: any, one: Ready) => unknown): Case['before'] => async ($, on) => {
  const one = await withPane($, await started($, on))
  await act($, one)
  return one
}
const over = (change: Record<string, unknown>) => (_: any, { w }: Ready) => setRuns(w, { '/repo': { ...JSON.parse(w.files[runsFileOf()]!.text).run, ...change } })
const NEEDS = { state: 'stopped', kind: 'session', reason: 'it needs the key', leftFiles: [] }
export const STOPS: Case[] = [
  { name: 'Stop: goes', before: shown(() => {}), press: key('run-stop'), says: 'Auto run stopped' },
  { name: 'Stop, the command: goes', before: shown(() => {}), press: command('stop'), says: 'Auto run stopped' },
  { name: 'Stop: of a run in another session', before: then(plan(UNMARKED), runElse), press: command('stop'), says: 'Auto run stopped' },
  { name: 'Stop: nothing is on', before: plan(UNMARKED), press: command('stop'), says: 'No auto run' },
  { name: 'Stop: it has finished', before: shown(over({ state: 'finished' })), press: key('run-stop'), says: 'it has finished' },
  { name: 'Stop: it has stopped already', before: shown(over(NEEDS)), press: key('run-stop'), says: 'it has stopped already' },
  { name: 'Dismiss: goes', before: shown(async ($, one) => {
    over(NEEDS)($, one)
    await one.w.clock.advance(SETTLE)
  }), press: key('run-dismiss'), says: 'dismissed' },
  { name: 'Dismiss: it went on', before: shown(async ($, one) => {
    const live = one.w.files[runsFileOf()]!.text
    over(NEEDS)($, one)
    await one.w.clock.advance(SETTLE)
    put(one.w, runsFileOf(), live, one.w.clock.now())
  }), press: key('run-dismiss'), says: 'Not dismissed' },
  { name: 'Dismiss: its turn still runs elsewhere', before: then(plan(PLAN_TEXT), (_, { w }) => setRuns(w, { '/repo': { ...OLD_RUN, plan: D1, isTurnOn: true, stampedAt: w.clock.now() } })), press: command('stop'), says: 'Not dismissed' },
  { name: 'Dismiss: the run of an older dforge', before: then(plan(UNMARKED), (_, { w }) => void (w.stored.runs = { '/repo': { ...OLD_RUN, state: 'finished', kind: undefined, reason: undefined, stampedAt: w.clock.now() } })), press: command('stop'), says: 'Not dismissed' },
]

const looked: Case['before'] = then(($, on) => removable($, on), ($, one) => key(`remove-${RM_PIECE}`, 'repo')($, one))
export const REMOVALS: Case[] = [
  { name: 'Remove: looks', before: ($, on) => removable($, on), press: key(`remove-${RM_PIECE}`, 'repo'), says: 'Goes with it', goes: true },
  { name: 'Remove: a session stands there', before: then(($, on) => removable($, on), (_, { w }) => void (w.agentsList = [{ id: '8d21c0aa', kind: 'interactive', cwd: `/repo/.claude/worktrees/${RM_PIECE}`, sessionId: '8d21c0aa-0000', name: 'export', startedAt: NOW, status: 'idle' }])), press: key(`remove-${RM_PIECE}`, 'repo'), says: '8d21c0aa', goes: true },
  { name: 'Remove: goes', before: looked, press: key('remove', 'repo'), says: '', goes: true },
]

/** One case, held to what it asked before. */
export const holds = (one: Case) => async ($: any, on: any) => {
  const { count, on: heard } = counted(on)
  const ready = await one.before($, heard)
  await ready.w.clock.advance(0)
  const before = { ...count }
  const said = String(await one.press($, ready))
  if (one.goes) await ready.w.clock.advance(SETTLE)
  const words = `${said} | ${ready.w.logs.join(' | ')}`
  expect(words).toContain(one.says)
  const now: Count = { git: count.git - before.git, files: count.files - before.files, engine: count.engine - before.engine }
  const most = READS[one.name]
  if (most === undefined) throw new Error(`reads.fixture.mjs has no "${one.name}", which asked ${JSON.stringify(now)}: ${words.slice(0, 260)}`)
  for (const of of ['git', 'files', 'engine'] as const) expect([of, now[of], now[of] <= most[of]]).toEqual([of, now[of], true])
}
