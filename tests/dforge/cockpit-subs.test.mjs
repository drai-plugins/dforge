// The runs that a background session builds: whether one has begun, and what is kept of each start.
import assert from 'node:assert/strict';
import test from 'node:test';

import { runFrom } from '../../plugins/dforge/hooks/cockpit/run.mjs';
import { entriesFrom, hasBegun, jobId } from '../../plugins/dforge/hooks/cockpit/subs.mjs';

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
