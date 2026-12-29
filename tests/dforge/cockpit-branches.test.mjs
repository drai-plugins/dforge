// How dforge knows its own branches: the record in Git's config, the words in the plan's line, and the old name.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { isOwn, madeFrom, mayDelete, onRecord, pieceOf, recordsFrom, whyKept } from '../../plugins/dforge/hooks/cockpit/branches.mjs';
import { deferredGroups, plansOnce } from '../../plugins/dforge/hooks/cockpit/deferred.mjs';
import { baseOf, baseWhy, isOnOwners } from '../../plugins/dforge/hooks/cockpit/landing.mjs';
import { parsePlan, toRemove } from '../../plugins/dforge/hooks/cockpit/model.mjs';

const MOD = fileURLToPath(new URL('../../plugins/dforge/hooks/cockpit/', import.meta.url));
const CSV = '2026-12-10-1000-export-csv';
const PRICES = '2026-12-11-1000-price-list';
const plan = head => parsePlan(`# Export\n\n**Approved:** 2026-12-10\n${head}\n\n## Asked\n\n1. a\n\n## Phases\n\n### Phase 1: All\n`);
const MADE = '**Branch:** feat/export-csv, made for this plan\n**From:** main at abc1234';
const NO_WORDS = '**Branch:** feat/export-csv\n**From:** main at abc1234';
const REC = [{ branch: 'feat/export-csv', piece: CSV }];

// ---- The records ----

test('recordsFrom: the branches on record in the text of Git\'s config, in each form that Git writes and takes', () => {
  const one = text => recordsFrom(text).map(({ branch, piece }) => [branch, piece]);
  assert.deepEqual(one('[core]\n\tbare = false\n[branch "feat/x"]\n\tremote = origin\n\tdforge = 2026-p\n'), [['feat/x', '2026-p']]);
  assert.deepEqual(one('[branch "a\\"b\\\\c"]\n\tdforge = p\n'), [['a"b\\c', 'p']], 'escapes in the name');
  assert.deepEqual(one('[BRANCH "Feat/X"]\n\tDForge=p\n'), [['Feat/X', 'p']], 'the key in any case, the name as it is');
  assert.deepEqual(one('[branch "x"]\n\tdforge = p\n[user]\n\tdforge = no\n[branch "x"]\n\tdforge = q\n'), [['x', 'q']], 'a section twice: the last one, as Git says');
  assert.deepEqual(one('[branch "x"] dforge = "p" ; why\n[branch "y"]\r\n\tdforge = q # why\r\n'), [['x', 'p'], ['y', 'q']], 'on the head\'s own line, in quotes, with a comment, with the line ends of Windows');
  assert.deepEqual(one('[branch "x"]\n\tdforge\n[branch "y"]\n\tdforge =\n[branch]\n\tdforge = p\n; [branch "z"]\n#\tdforge = p\n'), [], 'no value, no name, a comment');
  for (const text of ['', null, undefined, '[branch "x', '[branch "x"\n\tdforge = p\n', '\0\0', 'dforge = p\n']) assert.deepEqual(one(text), [], `none, or a broken one: ${JSON.stringify(text)}`);
});

test('pieceOf: a branch is known by its record, by the words of its plan, or by the old name', () => {
  const at = (records, plans = [], trees = []) => madeFrom(records, plans, trees);
  assert.equal(pieceOf('feat/export-csv', at(REC)), CSV, 'the record alone: its plan is nowhere here');
  assert.equal(pieceOf(`dforge/${CSV}`, at([])), CSV);
  assert.equal(pieceOf('feat/export-csv', at([], [{ piece: CSV, plan: plan(MADE) }])), CSV, 'the words alone');
  assert.equal(pieceOf('feat/export-csv', at([], [{ piece: CSV, plan: plan(NO_WORDS) }])), null, 'Branch and From alone, as after "This checkout"');
  for (const branch of ['main', 'feat/x', 'dforge', 'dforge/', null, undefined]) assert.equal(pieceOf(branch, at(REC)), null, String(branch));
});

test('madeFrom: a record of a copy, or of a name that is used again, says nothing', () => {
  const copied = [...REC, { branch: 'mine/copy', piece: CSV }];
  const made = madeFrom(copied, [{ piece: CSV, plan: plan(NO_WORDS) }], []);
  assert.deepEqual(['feat/export-csv', 'mine/copy'].map(one => pieceOf(one, made)), [CSV, null], 'git branch -c: the plan names the other');
  assert.deepEqual(['feat/export-csv', 'mine/copy'].map(one => pieceOf(one, madeFrom(copied, [{ piece: CSV, plan: plan('') }], []))), [CSV, CSV], 'a plan that names none tells neither from the other');
  const landed = [{ piece: CSV, plan: plan('**Landed:** 2026-12-12 def5678, from aaa1111') }];
  assert.equal(pieceOf('feat/export-csv', madeFrom(REC, landed, [])), null, 'landed and its worktree gone: the name was used again');
  assert.equal(pieceOf('feat/export-csv', madeFrom(REC, landed, [CSV])), CSV, 'landed and its worktree still there');
  const closed = head => pieceOf('feat/export-csv', madeFrom(REC, [{ piece: CSV, plan: plan(`${head}\n**Closed:** 2026-12-12 — left`) }], []));
  assert.deepEqual([closed(NO_WORDS), closed('')], [CSV, CSV], 'closed and its branch kept: the record stays in force');
  assert.equal(pieceOf('feat/export-csv', madeFrom([], [{ piece: CSV, plan: plan(`${MADE}\n**Closed:** 2026-12-12 — left`) }], [])), null, 'the words end with the plan');
  // The main checkout's copy of a plan that a worktree builds names no branch, or an older one's does.
  const both = [{ piece: CSV, plan: plan('') }, { piece: CSV, plan: plan(MADE) }];
  assert.equal(pieceOf('feat/export-csv', madeFrom(REC, both, [CSV])), CSV);
});

test('mayDelete: a branch goes only for the very piece that its record names, or by the old name of that piece', () => {
  const two = [...REC, { branch: 'mine/copy', piece: CSV }];
  for (const [name, said, want] of [
    ['on record for this piece', mayDelete('feat/export-csv', CSV, REC), true],
    ['for another one', mayDelete('feat/export-csv', PRICES, REC), false],
    ['none: the words alone do not', mayDelete('feat/export-csv', CSV, []), false],
    ['the old name of this piece', mayDelete(`dforge/${CSV}`, CSV, []), true],
    ['the old name of another', mayDelete(`dforge/${PRICES}`, CSV, []), false],
    ['two on record for it: neither', [mayDelete('feat/export-csv', CSV, two), mayDelete('mine/copy', CSV, two)].join(), 'false,false'],
  ]) assert.equal(said, want, name);
  assert.deepEqual(onRecord(CSV, two), ['feat/export-csv', 'mine/copy']);
  assert.throws(() => mayDelete('feat/export-csv', CSV), TypeError);
});

test('whyKept: why a branch stays, by what Git has on record; null where it may go', () => {
  assert.equal(whyKept('feat/export-csv', CSV, REC), null);
  assert.equal(whyKept('feat/export-csv', CSV, []), "Git's config does not have it on record as made for this plan");
  assert.equal(whyKept('feat/export-csv', PRICES, REC), `Git's config has it on record for another plan, ${CSV}`);
  assert.equal(whyKept('mine/copy', CSV, [...REC, { branch: 'mine/copy', piece: CSV }]), 'feat/export-csv and mine/copy are both on record for this plan, and Git cannot say which is the copy');
});

// ---- What reads the signs ----

const COPY = { defaultBranch: 'main', remote: 'https://x/y.git' };
const NONE = madeFrom([], [], []);
const MADE_PRICES = madeFrom([{ branch: 'feat/price-list', piece: PRICES }], [], []);

test('the base of a plan and whose its branch is, by each sign as by the old name', () => {
  const from = branch => plan(`${MADE.replace('main at', `${branch} at`)}`);
  assert.equal(baseOf(from('feat/price-list'), MADE_PRICES, COPY), 'main', "another plan's, by its record");
  assert.equal(baseOf(from('feat/price-list'), NONE, COPY), 'feat/price-list', "the owner's own");
  const words = madeFrom([], [{ piece: PRICES, plan: plan(MADE.replace('export-csv', 'price-list')) }], []);
  assert.equal(baseOf(from('feat/price-list'), words, COPY), 'main', 'by the words of its plan');
  const stacked = plan(`${MADE.replace('main at', 'feat/price-list at')}\n**Stacked on:** ${PRICES}, feat/price-list; lands after it`);
  assert.equal(baseOf(stacked, NONE, COPY), 'main', 'a part whose parent has landed and lost its branch and its record');
  assert.equal(isOnOwners(plan(''), NONE, COPY, 'feat/price-list'), true);
  assert.equal(isOnOwners(plan(''), MADE_PRICES, COPY, 'feat/price-list'), false);
  assert.equal(isOnOwners(plan('**Branch:** feat/export-csv'), NONE, COPY, 'main'), true);
  assert.equal(isOnOwners(plan('**Branch:** feat/export-csv, made for this plan'), NONE, COPY, 'main'), false, 'its own words');
  assert.match(baseWhy(plan('**Branch:** feat/export-csv, made for this plan\n**Lands by:** merge'), NONE, COPY, null), /^its plan has no "\*\*From:/);
  assert.match(baseWhy(plan('**Branch:** feat/export-csv\n**Lands by:** merge'), NONE, COPY, null), /a branch of yours$/);
  assert.equal(baseWhy(plan(`${MADE}\n**Lands by:** merge`), NONE, COPY, null), null, 'the words alone: it lands');
  assert.equal(baseWhy(from('feat/price-list'), MADE_PRICES, COPY, null), 'its branch was made from feat/price-list, not from main');
});

test('toRemove: a landed worktree by its place and its plan, whichever branch is out there; plansOnce: a branch counts for the plan on its record', () => {
  const main = 'C:/src/orders';
  const at = (branch, piece = CSV) => [{ folder: main, branch: 'main' }, { folder: `${main}/.claude/worktrees/${piece}`, branch }];
  const rows = (branch, made) => toRemove(at(branch), made, [CSV]).map(one => one.branch);
  const made = madeFrom(REC, [], []);
  assert.deepEqual(rows('feat/export-csv', made), ['feat/export-csv']);
  assert.deepEqual(rows('feat/export-csv', NONE), ['feat/export-csv'], 'with no record: its folder goes');
  assert.deepEqual(rows('feat/price-list', MADE_PRICES), ['feat/price-list'], "with another piece's");
  assert.deepEqual([rows(`dforge/${PRICES}`, NONE), rows(null, NONE)], [[], []], 'as before: not one of another old name, nor a detached head');
  const found = { path: `docs/dforge/work/${CSV}/plan.md`, plan: plan(''), report: null };
  const there = { ...found, plan: plan('**Landed:** 2026-12-12 def5678') };
  const place = branch => [{ branch, folder: null, found: [there] }];
  assert.equal(plansOnce([found], made, place('feat/export-csv'))[0], there);
  assert.equal(plansOnce([found], NONE, place('feat/export-csv'))[0], found);
  assert.deepEqual(deferredGroups(plansOnce([found], made, place('feat/export-csv')), place('feat/export-csv'), []), []);
});

test('without what dforge made none of them goes on with a wrong answer: each throws', () => {
  const one = plan(MADE);
  for (const [name, call] of Object.entries({
    pieceOf: () => pieceOf(`dforge/${CSV}`),
    isOwn: () => isOwn(one, 'main'),
    baseOf: () => baseOf(one, undefined, COPY),
    'baseOf, its old arguments': () => baseOf(null, COPY),
    isOnOwners: () => isOnOwners(one, COPY, 'main'),
    baseWhy: () => baseWhy(one, COPY, 'main'),
    toRemove: () => toRemove([{ folder: 'C:/a', branch: 'main' }], [CSV]),
    plansOnce: () => plansOnce([], []),
  })) assert.throws(call, TypeError, name);
});

test('no other file of the cockpit tells a branch of dforge\'s by its name, and none of its words makes one of the old form', () => {
  // `docs/dforge/…` and `.dforge/` are folders, and `dforge:` a skill.
  const old = /(?<![\w./-])dforge\/(?![\w-]+\.(?:md|mjs)\b)/;
  const files = fs.readdirSync(MOD).filter(name => /\.(mjs|tsx)$/.test(name) && name !== 'branches.mjs');
  assert.ok(files.length > 20);
  assert.deepEqual(files.flatMap(name => fs.readFileSync(path.join(MOD, name), 'utf8').split('\n').flatMap((line, at) => (old.test(line) ? [`${name}:${at + 1}: ${line.trim()}`] : []))), []);
});

// ---- A real Git ----

test('a real git keeps the record with the branch: made in a worktree, renamed, copied, packed and deleted, and with its config locked', t => {
  const top = fs.mkdtempSync(path.join(os.tmpdir(), 'dforge-branches-'));
  t.after(() => fs.rmSync(top, { recursive: true, force: true, maxRetries: 5 }));
  const [main, tree] = [path.join(top, 'shop'), path.join(top, 'tree')];
  fs.mkdirSync(main);
  // Neither the owner's settings nor a hook of theirs has a part in it.
  const env = { ...process.env, GIT_CONFIG_GLOBAL: path.join(top, 'none'), GIT_CONFIG_SYSTEM: path.join(top, 'none'), GIT_CONFIG_NOSYSTEM: '1' };
  const git = (cwd, ...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], { cwd, env, encoding: 'utf8', timeout: 20_000, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  const records = () => recordsFrom(fs.readFileSync(path.join(main, '.git', 'config'), 'utf8')).map(one => `${one.branch}=${one.piece}`);
  git(main, 'init', '-q', '-b', 'main');
  git(main, 'commit', '-q', '--allow-empty', '-m', 'one');
  git(main, 'worktree', 'add', '-q', '-b', 'other', tree);
  git(tree, 'branch', 'feat/x', 'HEAD');
  git(tree, 'config', 'branch.feat/x.dforge', CSV);
  assert.deepEqual(records(), [`feat/x=${CSV}`], 'written in a worktree, it stands in the config of all');
  git(main, 'pack-refs', '--all');
  git(main, 'branch', '-m', 'feat/x', 'feat/a.b');
  assert.deepEqual(records(), [`feat/a.b=${CSV}`], 'renamed');
  git(main, 'branch', '-c', 'feat/a.b', 'mine/copy');
  assert.deepEqual(records().sort(), [`feat/a.b=${CSV}`, `mine/copy=${CSV}`]);
  assert.equal(mayDelete('feat/a.b', CSV, recordsFrom(fs.readFileSync(path.join(main, '.git', 'config'), 'utf8'))), false, 'copied: neither');
  git(main, 'branch', '-d', 'mine/copy');
  assert.deepEqual(records(), [`feat/a.b=${CSV}`], 'deleted');
  // Another session writes the file at this moment.
  const lock = path.join(main, '.git', 'config.lock');
  const locked = (...args) => {
    fs.writeFileSync(lock, '');
    try {
      git(main, ...args);
    } catch { /* The branch may go and its record stay, as below. */ }
    fs.rmSync(lock);
  };
  locked('branch', '-d', 'feat/a.b');
  const isLeft = records().length > 0;
  if (git(main, 'branch', '--list', 'feat/a.b') === '') {
    git(main, 'branch', 'feat/a.b', 'HEAD');
    const landed = [{ piece: CSV, plan: plan('**Landed:** 2026-12-12 def5678') }];
    if (isLeft) assert.equal(pieceOf('feat/a.b', madeFrom(recordsFrom(fs.readFileSync(path.join(main, '.git', 'config'), 'utf8')), landed, [])), null, 'its name used again, after the plan has landed');
  }
  git(main, 'config', 'branch.feat/a.b.dforge', CSV);
  locked('branch', '-m', 'feat/a.b', 'feat/y');
  const branch = git(main, 'branch', '--list', 'feat/*', '--format=%(refname:short)');
  const known = recordsFrom(fs.readFileSync(path.join(main, '.git', 'config'), 'utf8'));
  assert.equal(mayDelete('feat/y', CSV, known), branch === 'feat/y' && known.some(one => one.branch === 'feat/y'), 'renamed with the file locked: without its record it stays');
});
