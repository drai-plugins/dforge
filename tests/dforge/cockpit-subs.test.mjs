// The runs that a background session builds: whether one has begun, and what is kept of each start.
import assert from 'node:assert/strict';
import test from 'node:test';

import { landsFirst, oldChanged, oldTurnOn, olderRun, refusalOf, refusalText, runMayBeOn, runsUnread, takenFirst } from '../../plugins/dforge/hooks/cockpit/press.mjs';
import { runFrom } from '../../plugins/dforge/hooks/cockpit/run.mjs';
import { didBegin, entriesFrom, hasBegun, jobId, newsOf, subState } from '../../plugins/dforge/hooks/cockpit/subs.mjs';

const PLAN = 'docs/dforge/work/2026-12-10-1000-export/plan.md';
const FROM = 1_000_000_000;
const record = (over = {}) => ({ plan: PLAN, owner: 's1', stampedAt: FROM + 2600, state: 'running', planned: 2, cap: 5, sessions: [{ id: 's1', startedAt: FROM + 2600 }], phasesDone: 0, head: null, ownerFiles: [], retries: 0, nudged: false, ...over });

test('a run has begun by a record of its plan from after the start, and by no older one', () => {
  const began = over => hasBegun(record(over), PLAN, FROM);
  const old = [{ id: 's0', startedAt: FROM - 9_000_000 }];
  assert.equal(began({}), true, 'a new record');
  assert.equal(began({ state: 'waiting', waitingFor: 'permission prompt' }), true, 'it waits at a prompt already');
  assert.equal(began({ state: 'finished' }), true, 'it is through already');
  assert.equal(began({ state: 'stopped', kind: 'owner' }), true, 'it began and stopped at once');
  assert.equal(began({ sessions: old }), true, 'an older run that goes on');
  assert.equal(began({ state: 'stopped', kind: 'limit', auto: true, sessions: old }), true, 'one that waits for a limit goes on by itself');
  assert.equal(began({ state: 'stopped', kind: 'owner', sessions: old }), false, 'a stopped run that was only stamped anew');
  assert.equal(began({ stampedAt: FROM - 1, sessions: [{ id: 's1', startedAt: FROM - 1 }] }), false, 'from before the start');
  assert.equal(began({ plan: PLAN.replace('export', 'import') }), false, 'another plan');
  assert.equal(hasBegun(null, PLAN, FROM), false, 'no record');
  // A dead session's record says `running` still; its stamp is from before.
  assert.equal(hasBegun(runFrom(record({ stampedAt: FROM - 9_000_000, sessions: old }), FROM + 100), PLAN, FROM), false, 'a run whose session died');
  // A record of an older dforge may know no time of a session.
  assert.equal(began({ state: 'stopped', kind: 'owner', sessions: [{ id: 's1' }] }), false);
});

test('of the file of starts only sound entries are taken, and nothing in it breaks the reading', () => {
  const entry = { plan: PLAN, title: 'Export orders to CSV', worktree: '/repo/.claude/worktrees/export', id: '5f3a9c1e', profile: null, by: 's0', at: FROM, told: 'none' };
  assert.deepEqual(entriesFrom({ export: entry }), { export: entry });
  assert.deepEqual(entriesFrom({ export: { ...entry, id: null, by: null, profile: 'C:/Users/me/.claude-work' } }), { export: { ...entry, id: null, by: null, profile: 'C:/Users/me/.claude-work' } });
  // Its session's own word that the run began; anything else there is none.
  assert.deepEqual([entriesFrom({ export: { ...entry, hasRun: true } }), entriesFrom({ export: { ...entry, hasRun: 'yes' } })], [{ export: { ...entry, hasRun: true } }, { export: entry }]);
  // Told of as anything but one that has not begun, it did begin.
  assert.deepEqual(['none', 'late', 'begun', 'waits:7'].map(told => didBegin({ ...entry, told })), [false, false, true, true]);
  assert.equal(didBegin({ ...entry, hasRun: true }), true);
  // What is no id is shown to nobody as one: it would stand in a command to paste.
  assert.equal(entriesFrom({ export: { ...entry, id: '5f3a; rm -rf ~' } }).export.id, null);
  assert.equal(entriesFrom({ export: { ...entry, title: 'Export\u001b[31m\norders' } }).export.title.includes('\u001b'), false);
  for (const bad of [null, 7, 'x', [], { ...entry, plan: 7 }, { ...entry, worktree: undefined }, { ...entry, at: 'now' }, { ...entry, told: null }]) assert.deepEqual(entriesFrom({ export: bad }), {}, JSON.stringify(bad));
  for (const bad of [null, undefined, 7, 'x', []]) assert.deepEqual(entriesFrom(bad), {});
});

test("a background session's id is the last folder of its own, where that is one", () => {
  assert.equal(jobId('C:\\Users\\me\\.claude\\jobs\\5f3a9c1e'), '5f3a9c1e');
  assert.equal(jobId('/home/me/.claude/jobs/5f3a9c1e/'), '5f3a9c1e');
  for (const none of ['', null, undefined, 'C:\\jobs\\1', '/jobs/session', '/jobs/5F3A9C1E;x', '5f3a9c1e/tmp']) assert.equal(jobId(none), null, String(none));
});

const MINUTE = 60_000;
const NOW = FROM + 10 * MINUTE;
const TREE = '/repo/.claude/worktrees/export';
const entry = (over = {}) => ({ plan: PLAN, title: 'Export orders to CSV', worktree: TREE, id: '5f3a9c1e', profile: null, by: 's0', at: FROM, told: 'begun', ...over });
const look = (given = {}) => subState({ entry: entry(), record: record({ stampedAt: NOW - 1000 }), now: NOW, ...given });
/** What the owner is told of a state, after `told`: null for no news, '' for a state that is only kept. */
const said = (given, told = 'begun', over = {}, seenFor = 0) => {
  const one = entry({ told, ...over });
  return newsOf(one, look({ ...given, entry: one }), seenFor)?.text ?? null;
};
const toldBy = (given, told = 'begun', seenFor = 0) => newsOf(entry({ told }), look({ ...given, entry: entry({ told }) }), seenFor)?.told ?? null;
const RUN = 'The auto run of "Export orders to CSV"';
const waits = (over = {}) => record({ state: 'waiting', waitingFor: 'permission prompt', waitedAt: NOW - MINUTE, stampedAt: NOW - 1000, ...over });
const stopped = (over = {}) => record({ state: 'stopped', kind: 'session', reason: 'phase 3 was cut three times', stampedAt: NOW - 1000, did: [{ at: NOW - 1000, act: 'stop' }], ...over });
const landing = (view, at = NOW - 500) => ({ record: record({ state: 'finished', stampedAt: NOW - 2000 }), landing: { view, at } });

test('L1: each line that the main session says, with the way on', () => {
  assert.equal(said({}, 'none'), `${RUN} has begun in the background, session 5f3a9c1e.`);
  assert.equal(said({}, 'late'), `${RUN} has begun in the background, session 5f3a9c1e.`, 'one that begins after all');
  assert.equal(said({ record: null, listed: 'there' }, 'none'), `${RUN} has not begun: session 5f3a9c1e is there for a minute with no run. Look in: claude attach 5f3a9c1e · Stop it: claude stop 5f3a9c1e`);
  assert.equal(said({ record: null, listed: 'gone' }, 'none'), `Session 5f3a9c1e has ended before the auto run of "Export orders to CSV" began. Start it again: /dforge:cockpit run ${PLAN}`);
  assert.equal(said({ record: null }, 'none'), `${RUN} has not begun. Look in: claude attach 5f3a9c1e`, 'nobody could look');
  assert.equal(said({ record: waits() }), `${RUN} waits for you: a permission prompt is open. Answer it: claude attach 5f3a9c1e`);
  assert.equal(said({ record: stopped() }), `${RUN} stopped: phase 3 was cut three times. Go on: claude attach 5f3a9c1e, then /dforge:cockpit run`);
  assert.equal(said({ record: stopped({ kind: 'closed', reason: undefined }) }), `${RUN} stopped: its session was closed. Go on: /dforge:cockpit run ${PLAN}`);
  assert.equal(said({ record: stopped({ kind: 'owner', reason: undefined }) }), `${RUN} stopped by you. Go on: claude attach 5f3a9c1e, then /dforge:cockpit run`);
  const resets = new Date(NOW);
  resets.setHours(resets.getHours(), resets.getMinutes() + 90, 0, 0);
  const at = `${String(resets.getHours()).padStart(2, '0')}:${String(resets.getMinutes()).padStart(2, '0')}`;
  const limit = said({ record: stopped({ kind: 'limit', auto: true, limit: 'five_hour', resetsAt: resets.getTime() }) });
  assert.match(limit, new RegExp(`^${RUN} waits for the 5-hour limit: it goes on by itself at (?:\\w{3} )?${at}\\.$`));
  assert.equal(said(landing({ state: 'landed', by: 'merge', into: 'main' })), '"Export orders to CSV" is merged into main on this machine; nothing is pushed.');
  assert.equal(said(landing({ state: 'waiting', why: 'main has uncommitted changes in src/app.ts' })), '"Export orders to CSV" waits to land: main has uncommitted changes in src/app.ts.');
  assert.match(said(landing({ state: 'pull request' })), /its pull request is open/);
  assert.match(said(landing({ state: 'kept', why: 'ask 2 is open' })), new RegExp(`its branch is kept\\. To go on, say: Continue ${TREE}/${PLAN}: ask 2 is open$`));
  assert.match(said(landing({ state: 'not landed', why: 'main moved' })), /is not landed: main moved\. Its branch is kept/);
});

test('L1: with no known id, and under a profile, the line still names a command that works', () => {
  assert.equal(said({ record: waits() }, 'begun', { id: null }), `${RUN} waits for you: a permission prompt is open. Answer it: claude agents`);
  assert.equal(said({}, 'none', { id: null }), `${RUN} has begun in the background.`);
  const profile = 'C:\\Users\\me\\.claude-work';
  const under = ' · with CLAUDE_CONFIG_DIR=C:/Users/me/.claude-work';
  assert.equal(said({ record: waits() }, 'begun', { profile }), `${RUN} waits for you: a permission prompt is open. Answer it: claude attach 5f3a9c1e${under}`);
  assert.ok(said({ record: stopped() }, 'begun', { profile }).endsWith(under));
  assert.ok(said({ record: null, listed: 'there' }, 'none', { profile }).endsWith(`claude stop 5f3a9c1e${under}`));
  // These name no command of claude's.
  for (const given of [{}, { record: null, listed: 'gone' }]) assert.equal(said(given, 'none', { profile }).includes('CLAUDE_CONFIG_DIR'), false);
});

test('what is no news: a run that goes on, a stop it carries on from, the owner in its session, a wait under a minute, a closed plan', () => {
  assert.equal(said({}), null);
  assert.equal(said({ record: stopped({ kind: 'context', auto: true }) }), null);
  assert.equal(said({ record: record({ state: 'waiting', waitingFor: 'you', stampedAt: NOW }) }), null);
  assert.equal(said({ record: waits({ waitedAt: NOW - MINUTE + 1 }) }), null);
  assert.equal(said({ record: stopped(), isClosed: true }), null);
  assert.equal(said({ record: null, now: FROM + MINUTE - 1 }, 'none'), null, 'it may still begin');
  for (const state of ['landing', 'asked', 'moved']) assert.equal(said(landing({ state, by: 'merge', into: 'main' })), null, state);
  assert.equal(said({ record: record({ state: 'finished', stampedAt: NOW }) }), null);
  // Its record was dismissed, or went with its plan: no run that has not begun.
  for (const told of ['begun', 'stopped:1:session:0', 'landing:landed']) assert.equal(said({ record: null }, told), null, told);
});

test('a claim that was put back is a run that has not begun, though it was told as begun', () => {
  assert.match(said({ record: null, now: FROM + MINUTE }, 'begun'), /has not begun/);
  assert.equal(toldBy({ record: null, now: FROM + MINUTE }, 'late'), null, 'and that once');
});

test('each is told once, and the next of its kind anew', () => {
  for (const given of [{ record: waits() }, { record: stopped() }, landing({ state: 'landed', by: 'merge', into: 'main' })]) assert.equal(toldBy(given, toldBy(given)), null, JSON.stringify(given));
  const first = toldBy({ record: stopped() });
  // Its stamp moves while its last turn ends, and as another session finds it closed.
  assert.equal(toldBy({ record: stopped({ stampedAt: NOW }) }, first), null);
  // Gone on with and stopped again for the same reason, with nobody looking in between.
  const again = { record: stopped({ did: [{ at: NOW - 5000, act: 'stop' }, { at: NOW - 3000, act: 'here' }, { at: NOW - 1000, act: 'stop' }] }) };
  assert.notEqual(toldBy(again, first), null);
  // A second prompt right after an answered one.
  assert.notEqual(toldBy({ record: waits({ waitedAt: NOW - MINUTE - 1 }) }, toldBy({ record: waits() })), null);
  // Under way again it is back at that, without a word.
  assert.deepEqual([toldBy({}, first), said({}, first)], ['begun', '']);
  // Not landed, and landed at the next press.
  assert.match(said(landing({ state: 'landed', by: 'merge', into: 'main' }), 'landing:not landed'), /is merged/);
});

test('a wait of a run that an older dforge keeps has no time: it is told after a minute of being seen, and once', () => {
  const given = { record: waits({ waitedAt: undefined }) };
  assert.equal(toldBy(given, 'begun', MINUTE - 1), null);
  assert.equal(toldBy(given, 'begun', MINUTE), 'waits:0');
  assert.equal(toldBy(given, 'waits:0', MINUTE), null);
  for (const bad of ['soon', null, NaN]) assert.equal('waitedAt' in runFrom({ ...waits(), waitedAt: bad }, NOW), false, String(bad));
});

test('after the machine slept a session has the time of a stamp to say that it lives', () => {
  const dead = runFrom(record({ stampedAt: NOW - 3 * MINUTE - 1 }), NOW);
  assert.equal(said({ record: dead, wokeAt: NOW - MINUTE }), null);
  assert.match(said({ record: dead, wokeAt: NOW - 3 * MINUTE }), /its session was closed/);
  assert.match(said({ record: dead }), /its session was closed/);
  // One that waits for a limit goes on by itself, and has only not stamped yet.
  const wait = { state: 'stopped', kind: 'limit', auto: true, limit: 'five_hour', resetsAt: NOW + MINUTE };
  const asleep = runFrom(record({ ...wait, stampedAt: NOW - 5 * MINUTE }), NOW);
  for (const kept of [asleep, runFrom(record({ state: 'stopped', kind: 'context', auto: true, stampedAt: NOW - 5 * MINUTE }), NOW), dead]) {
    const at = { record: kept, wokeAt: NOW };
    // Nothing is said of it, and what was told stands: it would else be said again.
    for (const told of ['begun', `limit:${NOW + MINUTE}`, 'waits:7', 'none']) assert.equal(toldBy(at, told), null, `${kept.kind}, ${told}`);
    const told = toldBy({ record: kept });
    assert.match(told, /^stopped:/);
    assert.deepEqual([look({ ...at, entry: entry({ told }) }).kind, toldBy(at, told)], ['stopped', null], 'a stop that was told stays one');
  }
  assert.match(said({ record: asleep, wokeAt: NOW - 3 * MINUTE }), /stopped/);
  // A stop that its session wrote itself is no guess.
  assert.match(said({ record: stopped({ kind: 'closed', reason: undefined }), wokeAt: NOW }), /its session was closed/);
});

test('after the machine slept a landing whose stamp is old may only not have stamped yet: nothing is said, and what was told stands', () => {
  const lost = { ...landing({ state: 'not landed', why: 'its session ended in the middle of it' }, NOW - 9000) };
  lost.landing.isGuess = true;
  for (const told of ['begun', 'landing:waiting', 'waits:7']) assert.equal(toldBy({ ...lost, wokeAt: NOW }, told), null, told);
  assert.equal(look({ ...lost, wokeAt: NOW }).kind, 'unsure');
  // Still without a stamp after the time of one, and one that was never slept through.
  for (const given of [{ ...lost, wokeAt: NOW - 3 * MINUTE }, lost]) assert.match(said(given), /is not landed: its session ended/);
  // Its own word that it did not land is no guess, and one that was told stays.
  assert.match(said({ ...landing({ state: 'not landed', why: 'main moved' }), wokeAt: NOW }), /main moved/);
  assert.equal(look({ ...lost, wokeAt: NOW, entry: entry({ told: 'landing:not landed' }) }).kind, 'landed');
});

test('a prompt in the turn that lands is a wait for the owner as any other: after its minute, with the way on, and the next one too', () => {
  const prompt = (promptAt, at = NOW) => landing({ state: 'waiting', why: 'a permission prompt is open', promptAt }, at);
  assert.equal(said(prompt(NOW - MINUTE + 1)), null);
  // The landing's file is stamped anew each minute: that is no new prompt.
  assert.equal(said(prompt(NOW - MINUTE)), `${RUN} waits for you: a permission prompt is open. Answer it: claude attach 5f3a9c1e`);
  assert.equal(toldBy(prompt(NOW - MINUTE, NOW - 100), toldBy(prompt(NOW - MINUTE))), null);
  assert.notEqual(toldBy(prompt(NOW - MINUTE), toldBy(prompt(NOW - 3 * MINUTE))), null);
  // It waited for the base branch, went on, and waits for it again.
  const busy = landing({ state: 'waiting', why: 'main has uncommitted changes in src/app.ts' });
  assert.deepEqual([toldBy(busy), toldBy(busy, toldBy(busy)), toldBy(landing({ state: 'landing', by: 'merge', into: 'main' }), toldBy(busy)), toldBy(busy, 'begun')], ['landing:waiting', null, 'begun', 'landing:waiting']);
});

test('a finished run that no landing follows is told once, with its report', () => {
  const given = { record: record({ state: 'finished', stampedAt: NOW }), report: `${TREE}/docs/verify.md` };
  // Its landing's file is written a moment after the run's: the next look tells whether there is one.
  assert.equal(said(given), null);
  assert.equal(said(given, 'begun', {}, 5000), `${RUN} is finished, and its branch is kept. How it went: ${TREE}/docs/verify.md`);
  assert.equal(toldBy(given, toldBy(given, 'begun', 5000), 5000), null);
  assert.match(said({ ...given, ...landing({ state: 'landed', by: 'merge', into: 'main' }) }, 'finished'), /is merged/, 'landed by a press later on');
  // Its record goes with its clean report: a run that is through, and none that has not begun, however short it was.
  for (const told of ['none', 'begun', 'waits:7']) assert.deepEqual([look({ record: null, report: given.report, now: FROM + MINUTE, entry: entry({ told }) }).kind], ['finished'], told);
  assert.equal(look({ record: null, report: given.report, isClosed: true }).kind, 'done');
  assert.equal(said({ record: given.record }, 'begun', {}, 5000), null, 'its landing is still to come');
});

test('what is told of a landing is of this start: one of an earlier build of the plan is none, nor one from before the run stopped anew', () => {
  assert.equal(said({ landing: { view: { state: 'landed', by: 'merge', into: 'main' }, at: FROM - 1 }, record: record({ state: 'finished', stampedAt: NOW }) }), null);
  assert.match(said({ landing: { view: { state: 'kept', why: 'ask 2 is open' }, at: NOW - 9000 }, record: stopped() }), /stopped: phase 3/);
  assert.equal(said({ landing: { view: { state: 'kept', why: 'ask 2 is open' }, at: NOW - 9000 } }), null, 'its session works on');
});

test("the owner's own stop, and a start, are told by a line alone; the rest by a notification too", () => {
  const isQuiet = (given, told = 'begun') => newsOf(entry({ told }), look({ ...given, entry: entry({ told }) }), 0).isQuiet;
  assert.deepEqual([isQuiet({}, 'none'), isQuiet({ record: stopped({ kind: 'owner' }) }), isQuiet({ record: stopped({ kind: 'interrupted' }) })], [true, true, true]);
  assert.deepEqual([isQuiet({ record: stopped() }), isQuiet({ record: waits() }), isQuiet({ record: null }, 'none'), isQuiet(landing({ state: 'landed', by: 'merge', into: 'main' }))], [false, false, false, false]);
});

// ---- A run that refused to start ----

const WHY = '"Search roadmap" is being built in its worktree already.';
test('a refusal is told once and at once, with its reason and the way on, and a run that begins afterwards is told as begun', () => {
  const refused = { refused: WHY };
  const none = { record: null };
  const line = `${RUN} did not start: ${WHY} Look in: claude attach 5f3a9c1e · Stop it: claude stop 5f3a9c1e`;
  // Within the minute, after it, and where it was told as late before.
  for (const [told, now] of [['none', FROM + 1000], ['none', NOW], ['late', NOW]]) assert.equal(said({ ...none, now }, told, refused), line, `${told} ${now}`);
  assert.deepEqual(look({ ...none, entry: entry({ told: 'none', ...refused }) }), { kind: 'refused', why: WHY });
  const news = newsOf(entry({ told: 'none', ...refused }), { kind: 'refused', why: WHY }, 0);
  assert.deepEqual([news.told, news.isQuiet], ['refused', false]);
  assert.equal(said(none, 'refused', refused), null, 'told once');
  assert.equal(look({ ...none, entry: entry({ told: 'refused', ...refused }) }).kind, 'refused', 'its row stands on');
  // It was gone into, and started there.
  assert.equal(said({}, 'refused', refused), `${RUN} has begun in the background, session 5f3a9c1e.`);
  assert.equal(look({ entry: entry({ told: 'refused', ...refused }) }).kind, 'running');
  assert.equal(didBegin(entry({ told: 'refused', ...refused })), false);
  // Another profile, no known id, and a reason that has no full stop or is long.
  assert.ok(said(none, 'none', { ...refused, profile: 'C:/Users/me/.claude-work' }).endsWith('claude stop 5f3a9c1e · with CLAUDE_CONFIG_DIR=C:/Users/me/.claude-work'));
  assert.equal(said(none, 'none', { ...refused, id: null }), `${RUN} did not start: ${WHY} Look in: claude agents`);
  assert.ok(said(none, 'none', { refused: 'the plan\'s Run line says "session 1"' }).includes('says "session 1". Look in'));
  const long = `${'x'.repeat(400)}.`;
  assert.ok(said(none, 'none', { refused: long }).includes(long), 'never cut');
});

test('a refusal is kept with its start as one line of text, and anything else there is none', () => {
  const kept = refused => entriesFrom({ export: { ...entry(), refused } }).export.refused;
  assert.equal(kept(WHY), WHY);
  assert.equal(kept('It has\u001b[31m a report.').includes('\u001b'), false);
  for (const none of [undefined, null, '', 7, {}]) assert.equal(kept(none), undefined, String(none));
});

/** A plan in its worktree, which can be built, and a press on it with nothing in its way. */
const planThere = { title: 'Export', approved: '2026-12-10', closed: null, landed: null, codexRun: null, worktree: null, branch: null, from: null, phasesUnread: [], phases: [{ n: 1, name: 'One', done: false, building: null }] };
const START = { path: PLAN, plan: planThere, isTerminal: true, lands: null, isWriting: false, runsUnread: null, atWork: null, builds: null, onRecord: null, run: 'offer', waitsFor: [], blocker: null, isCodexTold: true, mode: 'auto', changes: { files: [], folders: {}, conflicts: { n: 0, words: '' } } };
const there = refusal => refusalText(refusal, 'there');
test('a refusal in the words of the main session: the plan in the way is named, the branch there is none of its reader\'s; the rest is as it was said', () => {
  const said = over => there(refusalOf('Auto run', { ...START, ...over }));
  assert.equal(said({ blocker: 'Search roadmap' }), `${WHY} Let that end, then start this one.`);
  assert.equal(said({ plan: { ...planThere, closed: { date: '2026-12-14', why: '' } } }), 'It is over: see Plans.');
  assert.equal(said({ plan: { ...planThere, approved: null } }), `It is not approved. Read ${PLAN} in its worktree, then start it again.`);
  // The worktree is the plan's own: what is wrong there is the branch that is out.
  assert.equal(said({ stands: 'elsewhere', plan: { ...planThere, branch: 'feat/export' } }), 'Its worktree stands on another branch, not on feat/export. Switch it there, then start it again.');
});

test('no refusal of a start speaks in the main session of "this checkout", "this branch" or "here": each that speaks of the place of its own session has words for a reader elsewhere', () => {
  const isOfAPlace = /\bthis (?:checkout|branch|session)\b|\bhere\b/i;
  const name = 'one (of) $& two';
  const other = { run: { state: 'running', plan: 'p', sessions: [{}], planned: 3 }, isHere: false, isAtWork: false, isTurnOn: false, isAsked: true, isSame: true, title: name };
  const all = {
    lands: landsFirst({ title: name, command: 'dforge:cockpit' }), unread: runsUnread(name), mayBeOn: runMayBeOn(name), older: olderRun(), turnOn: oldTurnOn(), changed: oldChanged(), taken: takenFirst(),
    ...Object.fromEntries(Object.entries({
      blocked: { blocker: name }, builtOn: { stands: 'elsewhere', plan: { ...planThere, branch: name } }, builtIn: { stands: 'elsewhere', plan: { ...planThere, worktree: name } }, atWork: { atWork: { id: name, isTold: false } }, writing: { isWriting: true },
      isOn: { onRecord: { ...other, isHere: true } }, onElsewhere: { onRecord: other }, stopped: { onRecord: { ...other, run: { ...other.run, state: 'stopped' } } }, noPhases: { plan: { ...planThere, phases: [] } }, codex: { isCodexTold: false, plan: { ...planThere, codexRun: name } }, mode: { mode: 'plan' }, changes: { changes: { files: null, folders: {}, conflicts: { n: 0, words: '' } } },
    }).map(([kind, over]) => [kind, refusalOf('Start', { ...START, ...over })])),
  };
  for (const [kind, refusal] of Object.entries(all)) {
    const own = refusalText(refusal);
    const said = there(refusal);
    assert.notEqual(said, own, kind);
    assert.doesNotMatch(said, isOfAPlace, kind);
    // Who or what is in the way is named there too.
    if (own.includes('one (of)') && kind !== 'isOn') assert.ok(said.includes(name), kind);
  }
});
