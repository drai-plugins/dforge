// What a removed worktree leaves on the disk, with real links and a real git: on Windows the links are junctions.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { clearLeft } from '../../plugins/dforge/hooks/cockpit/removal.mjs';

/** `$.fs` as the engine answered on Windows, asked in a real session: a link is `other`, and a removal takes one name, an empty folder or the link itself. */
const failed = (at, error) => { throw new Error(`$.fs.x(${at}) failed: ${error.code}`); };
const kindOf = one => (one.isSymbolicLink() ? 'other' : one.isDirectory() ? 'dir' : one.isFile() ? 'file' : 'other');
const disk = (over = {}) => ({
  stat: async at => { try { const own = fs.lstatSync(at); return { kind: kindOf(own.isSymbolicLink() && fs.existsSync(at) ? fs.statSync(at) : own), isLink: own.isSymbolicLink() }; } catch (error) { return failed(at, error); } },
  list: async at => { try { return fs.readdirSync(at, { withFileTypes: true }).map(one => ({ name: one.name, kind: kindOf(one), isLink: one.isSymbolicLink() })); } catch (error) { return failed(at, error); } },
  remove: async at => { try { fs[fs.lstatSync(at).isDirectory() ? 'rmdirSync' : 'unlinkSync'](at); } catch (error) { failed(at, error); } },
  ...over,
});
const there = at => fs.lstatSync(at, { throwIfNoEntry: false }) !== undefined;
const filesIn = at => fs.readdirSync(at, { recursive: true, withFileTypes: true }).filter(one => one.isFile()).map(one => one.name).sort();

/** A folder of its own, gone with the test; `left` in it holds folders and links alone, one of them to `store` outside. */
function room(t) {
  const at = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'dforge-removal-')));
  t.after(() => fs.rmSync(at, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }));
  const put = (name, text = 'x') => { fs.mkdirSync(path.dirname(path.join(at, name)), { recursive: true }); fs.writeFileSync(path.join(at, name), text); };
  const link = (to, from) => { fs.mkdirSync(path.dirname(path.join(at, from)), { recursive: true }); fs.symlinkSync(path.join(at, to), path.join(at, from), 'junction'); };
  put('store/pad/index.js');
  put('store/keep.txt');
  fs.mkdirSync(path.join(at, 'left/src/ui'), { recursive: true });
  link('store', 'left/node_modules/store');
  link('store/pad', 'left/node_modules/.pnpm/pad@1/node_modules/pad');
  link('left/src/ui', 'left/node_modules/ui');
  link('nowhere', 'left/node_modules/broken');
  return { at, put, link, left: path.join(at, 'left') };
}

test('clearLeft: folders and links go, what the links lead to stays (F3.341)', async t => {
  const { at, left } = room(t);
  assert.equal(await clearLeft(disk(), left), null);
  assert.equal(there(left), false);
  assert.deepEqual(filesIn(path.join(at, 'store')), ['index.js', 'keep.txt']);
  assert.equal(await clearLeft(disk(), left), null, 'nothing is there any more');
});

test('clearLeft: one file, however deep, or a folder that cannot be read keeps every link and folder (F3.341)', async t => {
  const { left, put, at } = room(t);
  const before = () => fs.readdirSync(left, { recursive: true }).length;
  const all = before();
  const pnpm = `${left}/node_modules/.pnpm`;
  assert.equal(await clearLeft(disk({ list: async one => (one === pnpm ? failed(one, { code: 'EACCES' }) : disk().list(one)) }), left), pnpm);
  assert.equal(before(), all);
  put('left/node_modules/.pnpm/pad@1/mine.txt');
  assert.equal(await clearLeft(disk(), left), `${pnpm}/pad@1/mine.txt`);
  assert.equal(before(), all + 1);
  assert.deepEqual(filesIn(path.join(at, 'store')), ['index.js', 'keep.txt']);
});

test('clearLeft: a file that comes while it works is not taken, nor a folder that is a link itself (F3.341)', async t => {
  const { at, left, put, link } = room(t);
  let isFirst = true;
  const late = disk({ remove: async one => { if (isFirst) { isFirst = false; put('left/src/late.txt'); } return disk().remove(one); } });
  assert.equal(await clearLeft(late, left), `${left}/src`);
  assert.equal(there(path.join(left, 'src/late.txt')), true);
  link('store', 'moved');
  assert.equal(await clearLeft(disk(), path.join(at, 'moved')), path.join(at, 'moved'));
  assert.deepEqual([there(path.join(at, 'moved')), filesIn(path.join(at, 'store'))], [true, ['index.js', 'keep.txt']]);
});

test('clearLeft: after a real git worktree remove nothing of it is left, and a file behind each link still stands (F3.341)', async t => {
  const { at, put, link } = room(t);
  const env = { ...process.env, GIT_CONFIG_GLOBAL: path.join(at, 'none'), GIT_CONFIG_NOSYSTEM: '1' };
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: path.join(at, 'repo'), env, stdio: 'pipe', timeout: 30_000 }).toString();
  put('repo/.gitignore', 'node_modules/\nnode_modules\n');
  put('repo/src/a.js');
  git('init', '-q', '-b', 'main', '.');
  git('add', '-A');
  git('commit', '-qm', 'start');
  git('worktree', 'add', '-q', 'tree', '-b', 'tree');
  const tree = path.join(at, 'repo/tree');
  put('repo/tree/node_modules/real/index.js');
  link('store', 'repo/tree/node_modules/store');
  link('repo/tree/src', 'repo/tree/node_modules/own');
  git('worktree', 'remove', tree);
  // Git leaves them on Windows alone, and says nothing.
  assert.equal(there(tree), process.platform === 'win32');
  assert.equal(await clearLeft(disk(), tree), null);
  assert.equal(there(tree), false);
  assert.deepEqual(filesIn(path.join(at, 'store')), ['index.js', 'keep.txt']);
  git('worktree', 'add', '-q', 'tree', 'tree');
});
