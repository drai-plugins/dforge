import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plansCard, subsCard } from '../../plugins/dforge/hooks/cockpit/view.mjs';
import { parsePlan } from '../../plugins/dforge/hooks/cockpit/model.mjs';
import { statusOf } from '../../plugins/dforge/hooks/cockpit/status.mjs';
import { subRows } from '../../plugins/dforge/hooks/cockpit/subs.mjs';
import { cellWidth } from '../../plugins/dforge/hooks/cockpit/meter.mjs';

// The Sub-Sessions section against docs/dforge's mockups U1 to U4: its rows from the sessions there are, and each as it is drawn.

const NOW = Date.UTC(2026, 11, 28, 14, 0, 0);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const MAIN = '/repo';
const at = piece => `${MAIN}/.claude/worktrees/${piece}`;
const planOf = piece => `docs/dforge/work/${piece}/plan.md`;
const entry = (piece, title, id, over = {}) => ({ plan: planOf(piece), title, worktree: at(piece), id, profile: null, by: 's1', at: NOW - 5 * HOUR, told: 'begun', ...over });
const session = (id, cwd, age, over = {}) => ({ id, sessionId: `${id}-0000-4000`, cwd, kind: 'background', name: cwd.split('/').pop(), status: 'busy', startedAt: NOW - age, ...over });
const record = (n, of) => ({ sessions: Array.from({ length: n }, (_, i) => ({ id: `s${i}`, startedAt: NOW })), planned: of });

const CSV = 'Export orders to CSV';
const RUNNING = { kind: 'running', record: record(2, 4) };
const PROMPT = { kind: 'waits', since: NOW - 1000, isLong: false, why: 'a permission prompt is open' };
const rowsOf = ({ one = entry('csv', CSV, '5f3a9c1e'), state = RUNNING, list = [session('5f3a9c1e', at('csv'), 134 * MINUTE)], ...over } = {}) =>
  subRows({ entries: { csv: one }, states: { csv: state }, list, folders: [MAIN, at('csv')], own: ['mine'], profile: null, ...over });

const text = (rows, width, over = {}) => {
  const card = subsCard({ rows, isUnlisted: false, profile: null, now: NOW, isCollapsed: false, ...over }, width);
  if (card === null) return null;
  const lines = card.rows.map(row => row.map(one => one.text).join(''));
  for (const line of lines) assert.ok(cellWidth(line) <= width, `${line} is wider than ${width}`);
  const head = card.headline.map(one => one.text).join('');
  assert.ok(cellWidth(`▾ ${card.icon} ${card.title}  ${head}`) <= width, head);
  return [`${card.icon} ${card.title} | ${head}`, ...lines.map(line => line.trimEnd().replace(/(?<=\S) {2,}/, '  '))];
};
/** The one row of a state, without its age. */
const drawn = (state, over = {}, width = 52) => text(rowsOf({ state, ...over }), width).slice(1);

const FIVE = () => {
  const names = { csv: [CSV, '5f3a9c1e', RUNNING, 134], map: ['Search roadmap', '8d21c0aa', PROMPT, 12], imp: ['Rework the importer so that large uploads go through', '3d7e10cc', { kind: 'limit', limit: '5-hour limit', until: '14:20', resetsAt: NOW + 20 * MINUTE }, 41], pdf: ['Print as PDF', '77aa0011', { kind: 'done' }, 2] };
  const of = pick => Object.fromEntries(Object.entries(names).map(([piece, one]) => [piece, pick(piece, one)]));
  const list = [session('9c0b7dfd', MAIN, 5 * MINUTE, { name: 'Fix the flaky upload test' }), ...Object.entries(names).map(([piece, one]) => session(one[1], at(piece), one[3] * MINUTE))];
  return subRows({ entries: of((piece, [title, id]) => entry(piece, title, id)), states: of((_, one) => one[2]), list, folders: [MAIN, ...Object.keys(names).map(at)], own: ['mine'], profile: null });
};

test('U1: several sessions, those that need the owner first, then by age; four rows and how many more', () => {
  assert.deepEqual(text(FIVE(), 52), [
    '🧵 Sub-Sessions | 1 needs you · 3 running',
    '▲ Search roadmap  12m',
    '  waits for you: a permission prompt is open',
    '  claude attach 8d21c0aa',
    '● Export orders to CSV  2h 14m',
    '  auto run · session 2 of 4 · 5f3a9c1e',
    '● Rework the importer so that large uploads go … 41m',
    '  waits for the 5-hour limit until 14:20 · 3d7e10cc',
    '● Fix the flaky upload test  5m',
    '  no auto run · busy · 9c0b7dfd',
    '  +1 more: claude agents',
  ]);
});

test('U2: the states of one row: words, mark and the way on', () => {
  const young = [session('5f3a9c1e', at('csv'), 8000)];
  assert.deepEqual(drawn({ kind: 'starting' }, { list: young }), ['● Export orders to CSV  8s', '  its run has not begun yet · 5f3a9c1e']);
  assert.deepEqual(drawn({ kind: 'late', listed: null }), ['▲ Export orders to CSV  2h 14m', '  its run has not begun', '  claude attach 5f3a9c1e']);
  assert.deepEqual(drawn({ kind: 'stopped', why: ': phase 3 was cut three times' }, { list: [session('5f3a9c1e', at('csv'), 62 * MINUTE)] }), ['▲ Export orders to CSV  1h 02m', '  stopped: phase 3 was cut three times', '  claude attach 5f3a9c1e']);
  assert.deepEqual(drawn({ kind: 'landing' }).slice(1), ['  landing its branch · 5f3a9c1e']);
  // It landed from the main checkout, and stands there since.
  const home = [session('5f3a9c1e', MAIN, 224 * MINUTE, { status: 'idle' })];
  assert.deepEqual(drawn({ kind: 'landed', view: { state: 'landed', by: 'merge', into: 'main' } }, { list: home }), ['✓ Export orders to CSV  3h 44m', '  done, idle · claude stop 5f3a9c1e']);
  assert.deepEqual(drawn({ kind: 'done' }, { list: [{ ...home[0], status: 'busy' }] }).slice(1), ['  done, busy · 5f3a9c1e'], 'nobody is told to stop one at work');
  assert.deepEqual(drawn({ kind: 'waits to land', view: { state: 'waiting', why: 'x' } }).at(-1), '  done, busy · 5f3a9c1e', 'Plans says what its landing waits for');
  assert.deepEqual(drawn({ kind: 'talks' }).slice(1), ['  you talk with it · 5f3a9c1e']);
});

test('R1: a run that refused to start: its row says so at once, with the reason whole at both widths', () => {
  const refused = { kind: 'refused', why: '"Search roadmap" is being built in its worktree already.' };
  const young = { list: [session('5f3a9c1e', at('csv'), 12_000)] };
  assert.deepEqual(drawn(refused, young), ['▲ Export orders to CSV  12s', '  did not start: "Search roadmap" is being built in', '  its worktree already.', '  claude attach 5f3a9c1e']);
  assert.deepEqual(drawn(refused, young, 36), ['▲ Export orders to CSV  12s', '  did not start: "Search roadmap" is', '  being built in its worktree', '  already.', '  claude attach 5f3a9c1e']);
});

test('U3: 36 cells: the id goes first, what stands under a ▲ is wrapped and never cut', () => {
  const rows = FIVE().slice(0, 2);
  assert.deepEqual(text(rows, 36), ['🧵 Sub-Sessions | 1 needs you', '▲ Search roadmap  12m', '  waits for you: a permission prompt', '  is open', '  claude attach 8d21c0aa', '● Export orders to CSV  2h 14m', '  auto run · session 2 of 4']);
  assert.equal(drawn({ kind: 'limit', limit: '5-hour limit', until: '14:20' }, {}, 36).at(-1), '  waits for the limit until 14:20', 'its time stays');
});

test('U4: folded, none, a list that cannot be read, a profile of its own', () => {
  assert.equal(text(FIVE(), 52, { isCollapsed: true })[0], '🧵 Sub-Sessions | 1 needs you · 3 running');
  assert.equal(text([], 52), null);
  // Its rows are what the records say, without an age; one whose run is over is not known to be there.
  assert.deepEqual(text(rowsOf({ list: null }), 52, { isUnlisted: true }), ['🧵 Sub-Sessions | 1 running', '● Export orders to CSV', '  auto run · session 2 of 4 · 5f3a9c1e', '▲ claude agents could not be read']);
  for (const state of [{ kind: 'done' }, { kind: 'finished', report: 'verify.md' }]) assert.deepEqual(rowsOf({ list: null, state }), []);
  assert.deepEqual(text([], 52, { isUnlisted: true }), ['🧵 Sub-Sessions | not known', '▲ claude agents could not be read']);
  assert.equal(text(FIVE(), 52, { profile: 'C:/Users/me/.claude-12345678', home: 'C:\\Users\\me' }).at(-1), '  these need the profile ~/.claude-12345678');
  assert.equal(text(FIVE(), 52, { profile: 'C:\\Users\\me\\.claude-work', home: 'C:/Users/me' }).at(-1), '  these need the profile ~/.claude-work', 'as Windows has it in the environment');
  assert.match(text(FIVE(), 36, { profile: 'D:/somewhere/deep/below/.claude-work' }).at(-1), /^ {2}these need the profile …\S*work$/);
});

test('the rows: one that the list lacks is gone, the own session and those of the terminal are left out, and an entry of another profile goes by its record', () => {
  assert.deepEqual(rowsOf({ list: [] }), []);
  assert.deepEqual(rowsOf({ own: ['5f3a9c1e-0000-4000'] }), []);
  assert.deepEqual(rowsOf({ list: [session('5f3a9c1e', at('csv'), 1000, { kind: 'interactive' })] }), []);
  assert.deepEqual(rowsOf({ list: [session('9c0b7dfd', '/elsewhere', 1000)] }), [], 'another project');
  const theirs = entry('csv', CSV, '5f3a9c1e', { profile: 'C:/Users/me/.claude-work' });
  assert.deepEqual(rowsOf({ one: theirs, list: [] }).map(one => [one.mark, one.plan, one.since]), [['on', planOf('csv'), null]]);
  const stops = { kind: 'stopped', why: ': phase 3 was cut three times', isGone: false };
  assert.deepEqual(text(rowsOf({ one: theirs, list: [], state: stops }), 52).slice(2), ['  stopped: phase 3 was cut three times', '  claude attach 5f3a9c1e', '  with the profile C:/Users/me/.claude-work']);
  assert.deepEqual(rowsOf({ one: theirs, list: [], state: { ...stops, isGone: true } }), [], 'its session was closed: Plans has the way on');
});

test('the rows: without an id the session is found by its worktree or its name, and one with no run that waits needs the owner', () => {
  const nameless = entry('csv', CSV, null);
  assert.deepEqual(rowsOf({ one: nameless }).map(one => [one.plan, one.id]), [[planOf('csv'), '5f3a9c1e']]);
  assert.deepEqual(rowsOf({ one: nameless, list: [session('5f3a9c1e', MAIN, 1000, { name: 'csv' })] }).length, 1);
  const hand = subRows({ entries: {}, states: {}, list: [session('9c0b7dfd', MAIN, 1000, { status: 'waiting', name: '' })], folders: [MAIN], own: ['mine'], profile: null });
  assert.deepEqual(text(hand, 52), ['🧵 Sub-Sessions | 1 needs you', '▲ session 9c0b7dfd  1s', '  no auto run · waits for you', '  claude attach 9c0b7dfd']);
});

test('names with control characters and wide letters stay in their row', () => {
  const rows = rowsOf({ one: entry('csv', '注文をCSVに書き出す\u001b[31m注文をCSVに書き出す注文をCSVに書き出す', '5f3a9c1e') });
  const lines = text(rows, 36);
  assert.ok(!lines.join('').includes('\u001b'));
  assert.match(lines[1], /2h 14m$/);
});

const PLAN = parsePlan(`# ${CSV}\n\n**Approved:** 2026-12-28\n**Branch:** dforge/csv\n**From:** main at abc1234\n**Worktree:** .claude/worktrees/csv\n\n## Phases\n\n### Phase 1: One (building from abc1234)\n`);
const WORDS = { isInSubs: false, view: { kind: 'run', record: { ...record(2, 4), state: 'running' }, id: '5f3a9c1e', now: NOW } };
const inPlans = over => { const { view, isInSubs } = { ...WORDS, ...over }; return statusOf({ plan: PLAN, path: planOf('csv'), stands: 'elsewhere', worktree: view, isInSubs, now: NOW }); };

test('U6: Plans points to the section while that draws a row of this plan, whatever its state, and has the state itself in every other case', () => {
  const session = { kind: 'session', id: '5f3a9c1e' };
  const late = { ...session, isLate: true };
  for (const view of [WORDS.view, session, late, { kind: 'unlisted' }, { kind: 'none' }]) {
    const { icon, words, buttons = [], say = null } = inPlans({ view, isInSubs: true });
    assert.deepEqual([icon, words, buttons, say], ['tree', 'in a background session: see Sub-Sessions', [], null]);
  }
  const drawnIn = isInSubs => plansCard({ plan: PLAN, path: planOf('csv'), stands: 'elsewhere', worktree: WORDS.view, isInSubs, now: NOW }, 52).rows.map(row => row.map(one => one.text).join('').trim());
  assert.equal(drawnIn(true)[1], '🌳 in a background session: see Sub-Sessions');
  assert.ok(!drawnIn(true).join().includes('claude attach') && drawnIn(false).join().includes('claude attach 5f3a9c1e'));
  assert.deepEqual([inPlans({}).words, inPlans({ view: session }).words], ['auto run 2 of 4 in the background', 'session 5f3a9c1e, no run yet']);
  const { icon, words, why, say } = inPlans({ view: late });
  assert.deepEqual([icon, words, `${why} ${say}`], ['need', 'its run has not begun', 'session 5f3a9c1e has no run: look in with claude attach 5f3a9c1e']);
  // Nobody builds it, a start at work, a list that cannot be read: Plans', with its button.
  for (const [view, said] of [[{ kind: 'none' }, 'no session builds it'], [{ kind: 'starting' }, 'no session builds it'], [{ kind: 'unlisted' }, 'its session cannot be looked up']]) assert.equal(inPlans({ view }).words, said);
  assert.equal(inPlans({ view: { kind: 'starting' }, isInSubs: true }).words, 'no session builds it', 'a start shows where its button was');
});
