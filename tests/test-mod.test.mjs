// scripts/test-mod.mjs: one shard of the cockpit's tests, as each of CI's jobs for them runs one, and the check of its types.
// A program of these tests stands in for `claude`: it notes what it was given and ends as its case asks.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const SCRIPT = fileURLToPath(new URL('../scripts/test-mod.mjs', import.meta.url));
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const WINDOWS = process.platform === 'win32';
const pause = ms => new Promise(done => setTimeout(done, ms));

const filesOf = dir => readdirSync(dir, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile()).map(entry => join(entry.parentPath, entry.name).slice(dir.length + 1).replaceAll('\\', '/')).sort();
const isTest = file => /\.test\.tsx?$/.test(file);
const testsIn = text => text.match(/^[ \t]*test\(/gm)?.length ?? 0;

// As the kit does, it says at the end how many tests it ran in how many files. Asked to hang, it starts one program more, as
// the kit starts one for each file, and talks on; both last half a minute at most. A deaf one heeds neither SIGTERM nor that
// nobody reads it any more.
const KIT = `import { spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const { KIT_LOG, KIT_RAN, KIT_CODE = '0', KIT_HANGS, KIT_GO } = process.env;
const [,, command, what, folder] = process.argv;
const files = readdirSync(folder, { recursive: true, withFileTypes: true }).filter(entry => entry.isFile()).map(entry => join(entry.parentPath, entry.name));
writeFileSync(KIT_LOG, JSON.stringify({ homes: [process.env.HOME, process.env.USERPROFILE, process.env.CLAUDE_CONFIG_DIR], asked: [command, what], folder, files: files.map(file => file.slice(folder.length + 1).replaceAll('\\\\', '/')).sort() }));
console.log('Testing the mod in ' + folder);
const until = (isSo, then, end = Date.now() + 30_000) => { if (isSo() || Date.now() > end) then(); else setTimeout(until, 50, isSo, then, end); };
const finish = () => {
  const tests = files.filter(file => /\\.test\\.tsx?$/.test(file));
  const ran = tests.reduce((sum, file) => sum + readFileSync(file, 'utf8').match(/^[ \\t]*test\\(/gm).length, 0);
  console.log(KIT_RAN ?? 'Ran ' + ran + (ran === 1 ? ' test' : ' tests') + ' across ' + tests.length + (tests.length === 1 ? ' file' : ' files') + '. [0.01s]');
  if (KIT_CODE.startsWith('SIG')) process.kill(process.pid, KIT_CODE);
  process.exitCode = Number(KIT_CODE);
};
if (KIT_HANGS) {
  if (KIT_HANGS === 'deaf') { process.on('SIGTERM', () => {}); process.stdout.on('error', () => {}); }
  spawn(process.execPath, [join(import.meta.dirname, 'beat.mjs'), KIT_LOG + '.beat'], { stdio: 'inherit' });
  until(() => console.log('goes on'), () => {});
} else until(() => KIT_GO === undefined || existsSync(KIT_GO), finish);
`;
// It heeds no signal, so that whoever ends the kit has to end this one too. By its last beat a test knows when it was gone:
// Windows gives a dead process's number away too soon for that.
const BEAT = `import { writeFileSync } from 'node:fs';
process.on('SIGTERM', () => {});
const end = Date.now() + 30_000;
const beat = setInterval(() => { writeFileSync(process.argv[2], ''); if (Date.now() > end) clearInterval(beat); }, 50);
`;

// A small repository, whose tests are 6, 4, 3 and 1 to a file, those in a loop counted once.
const some = (count, indent = '') => Array.from({ length: count }, (_, i) => `${indent}test('${i}', () => {})\n`).join('');
const MOD = {
  '.claude-plugin/plugin.json': '{}', 'hooks/hooks.json': '{}', 'hooks/cockpit/register.tsx': '', 'hooks/cockpit/model.mjs': '', 'types/index.d.ts': '',
};
const TESTS = {
  'register.fixture.tsx': '', 'a.test.tsx': some(6), 'b.test.ts': `${some(3)}for (const one of [1, 2]) {\n${some(1, '  ')}}\n// test('taken out', () => {})\n/^1/.test('1')\n`, 'c.test.tsx': some(3), 'd.test.ts': some(1),
};
/** What the copy of a shard holds beside its test files. */
const REST = [...Object.keys(MOD), 'hooks/cockpit/register.fixture.tsx'].sort();

// A temporary folder of its own for the program, so that whatever it leaves there is seen, and the stand-in for `claude`.
function world(t) {
  const dir = mkdtempSync(join(tmpdir(), 'test-mod-test-'));
  const temp = join(dir, 'temp'), repo = join(dir, 'a repo'), bin = join(dir, 'bin'), log = join(dir, 'log.json');
  const write = (file, text) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); };
  for (const [file, text] of Object.entries(MOD)) write(join(repo, 'plugins/dforge', file), text);
  for (const [file, text] of Object.entries(TESTS)) write(join(repo, 'tests/dforge/cockpit', file), text);
  write(join(repo, 'scripts/test-mod.mjs'), readFileSync(SCRIPT, 'utf8'));
  mkdirSync(temp);
  write(join(bin, 'kit.mjs'), KIT);
  write(join(bin, 'beat.mjs'), BEAT);
  const claude = join(bin, WINDOWS ? 'claude.cmd' : 'claude');
  write(claude, WINDOWS ? `@"${process.execPath}" "%~dp0kit.mjs" %*\r\n` : `#!/bin/sh\nexec "${process.execPath}" "${bin}/kit.mjs" "$@"\n`);
  chmodSync(claude, 0o755);
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  const start = (args, env = {}, script = join(repo, 'scripts/test-mod.mjs')) => {
    const child = spawn(process.execPath, [script, ...args], { cwd: dir, env: { ...process.env, TMPDIR: temp, TEMP: temp, TMP: temp, CLAUDE: claude, KIT_LOG: log, ...env }, stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000 });
    const run = { child, started: Date.now(), out: '', said: '' };
    child.stdout.on('data', chunk => { run.out += chunk; });
    child.stderr.on('data', chunk => { run.said += chunk; });
    // The program's own end, and that of all who hold its pipes.
    run.gone = new Promise(done => child.on('exit', done));
    run.ended = new Promise(done => child.on('close', done));
    run.until = async (what, isSo) => {
      const end = Date.now() + 25_000;
      while (!isSo()) {
        assert.ok(child.exitCode === null && Date.now() < end, `not before it ended, or within 25 s: ${what}\n${run.out}${run.said}`);
        await pause(50);
      }
    };
    return run;
  };
  return { dir, temp, repo, bin, log, start, kit: () => (existsSync(log) ? JSON.parse(readFileSync(log, 'utf8')) : undefined) };
}

test("each test file of the cockpit is in exactly one shard, of one to four, and of three none is half again as heavy as another", async t => {
  const w = world(t);
  const [plugin, beside] = ['plugins/dforge', 'tests/dforge/cockpit'].map(folder => join(ROOT, folder));
  assert.deepEqual(filesOf(plugin).filter(file => /\.(?:test|fixture)\b/.test(file)), [], 'people download no tests');
  const all = [...filesOf(plugin), ...filesOf(beside).map(file => `hooks/cockpit/${file}`)].sort();
  const shardsOf = async count => {
    const shards = [];
    for (let k = 1; k <= count; k += 1) {
      const run = w.start(['--shard', `${k}/${count}`], {}, SCRIPT);
      assert.equal(await run.ended, 0, `${k}/${count}: ${run.out}${run.said}`);
      const { files } = w.kit();
      assert.deepEqual(files.filter(file => !isTest(file)), all.filter(file => !isTest(file)), `${k}/${count} has all that is no test`);
      shards.push(files.filter(isTest));
    }
    return shards;
  };
  for (const count of [1, 2, 3, 4]) {
    const shards = await shardsOf(count);
    assert.ok(shards.every(files => files.length > 0), `${count}: ${shards.join(' | ')}`);
    assert.deepEqual(shards.flat().sort(), all.filter(isTest), `of ${count}`);
    if (count !== 3) continue;
    const tests = shards.map(files => files.reduce((sum, file) => sum + testsIn(readFileSync(join(beside, file.split('/').pop()), 'utf8')), 0));
    assert.ok(Math.max(...tests) <= 1.5 * Math.min(...tests), `tests of each shard: ${tests}; split the heaviest file, for a file goes whole into one`);
    assert.deepEqual(await shardsOf(count), shards, 'the same files give the same shards');
  }
});

test('a shard runs the kit on a copy: the whole plugin, and beside the mod the fixtures and its own test files, the heaviest file apart; the copy goes with it', async t => {
  const w = world(t);
  const shards = [];
  for (const shard of ['1/2', '2/2']) {
    const run = w.start(['--shard', shard]);
    assert.equal(await run.ended, 0, run.said);
    const { asked, folder, files } = w.kit();
    assert.deepEqual(asked, ['plugin', 'test']);
    assert.ok(!folder.startsWith(w.repo) && !existsSync(folder), folder);
    assert.deepEqual(files.filter(file => !isTest(file)), REST);
    shards.push(files.filter(isTest));
  }
  assert.deepEqual(shards, [['hooks/cockpit/a.test.tsx', 'hooks/cockpit/d.test.ts'], ['hooks/cockpit/b.test.ts', 'hooks/cockpit/c.test.tsx']]);
  assert.deepEqual([readdirSync(w.temp), filesOf(join(w.repo, 'plugins/dforge'))], [[], Object.keys(MOD).sort()]);
});

test("the kit's words come as it says them, and a kit that fails fails the shard with its own code", async t => {
  const w = world(t);
  const go = join(w.dir, 'go');
  const run = w.start(['--shard', '1/2'], { KIT_GO: go, KIT_CODE: '3' });
  await run.until('its first line', () => run.out.includes('Testing the mod in '));
  assert.doesNotMatch(run.out, /^Ran /m);
  writeFileSync(go, '');
  assert.equal(await run.ended, 3, run.said);
  assert.match(run.out, /^Ran 7 tests across 2 files\./m);
  assert.deepEqual(readdirSync(w.temp), []);
});

// On Windows a shell starts the kit, and has a code of its own for one that is not there.
for (const [what, env, code] of [
  ['something else kills', { KIT_CODE: 'SIGKILL' }, 137],
  ['is not there', { CLAUDE: 'no-claude' }, WINDOWS ? 1 : 127],
]) {
  test(`a kit that ${what} fails the shard, and no copy stays`, { skip: WINDOWS && 'KIT_CODE' in env && 'no program on Windows ends by a signal' }, async t => {
    const w = world(t);
    const run = w.start(['--shard', '1/2'], env);
    assert.equal(await run.ended, code, run.said);
    assert.deepEqual(readdirSync(w.temp), []);
  });
}

test('fewer tests or files than were counted fail a shard that the kit calls green, and it says so', async t => {
  const w = world(t);
  const says = async ran => {
    const run = w.start(['--shard', '1/2'], { KIT_RAN: ran });
    return [await run.ended, run.said];
  };
  assert.deepEqual(await says(' 9 pass\n 0 fail\nRan 9 tests across 2 files. [0.01s]'), [0, '']);
  for (const [ran, told] of [['Ran 6 tests across 2 files. [0.01s]', '6, files: 2'], ['Ran 7 tests across 1 file. [0.01s]', '7, files: 1'], ['All is well.', '0, files: 0']]) {
    const [code, said] = await says(ran);
    assert.equal(code, 1, ran);
    assert.match(said, new RegExp(`^test-mod: tests run: ${told}; shard 1/2 has at least 7 tests in 2 files$`, 'm'), ran);
  }
});

test('a shard that no test file is left for fails and says so, and runs no kit', async t => {
  const w = world(t);
  const run = w.start(['--shard', '5/5']);
  assert.equal(await run.ended, 1);
  assert.match(run.said, /^test-mod: tests\/dforge\/cockpit has 4 test files .*, too few for shard 5\/5$/m);
  assert.deepEqual([w.kit(), readdirSync(w.temp)], [undefined, []]);
});

// A deaf kit has to be killed. Windows can only kill, and the killed hears nothing of it: `timeout`, which ends a shard in CI,
// runs on Linux.
for (const [how, act, code, { limit = '50', kit = 'yes', words = `^test-mod: cut off by ${how}$` } = {}] of [
  ['its limit of 8 s', () => {}, 124, { limit: '8', kit: 'deaf' }],
  ['SIGTERM', child => child.kill('SIGTERM'), 143],
  ['SIGINT', child => child.kill('SIGINT'), 130],
  ['a reader that goes away', child => child.stdout.destroy(), 1, { kit: 'deaf', words: 'EPIPE|ECONNRESET' }],
]) {
  test(`cut off by ${how}, a shard leaves no copy and no process, and says what cut it off`, { skip: WINDOWS && how.startsWith('SIG') && 'no program on Windows hears a signal of another' }, async t => {
    const w = world(t);
    const beat = `${w.log}.beat`;
    const run = w.start(['--shard', '1/2', '--limit', limit], { KIT_HANGS: kit });
    await run.until('the kit has started its program', () => existsSync(beat));
    assert.equal(readdirSync(w.temp).length, 1);
    act(run.child);
    const status = await run.gone;
    const gone = Date.now();
    assert.ok(gone - run.started < 25_000, 'the kit was ended, before its own half minute was over');
    await pause(500);
    assert.ok(statSync(beat).mtimeMs <= gone, 'the program that the kit started is gone');
    assert.deepEqual(readdirSync(w.temp), []);
    await run.ended;
    assert.equal(status, code, run.said);
    assert.match(run.said, new RegExp(words, 'm'));
  });
}

test('without CLAUDE it runs the claude on PATH', async t => {
  const w = world(t);
  const run = w.start(['--shard', '1/1'], { CLAUDE: undefined, PATH: `${w.bin}${delimiter}${process.env.PATH}` });
  assert.equal(await run.ended, 0, run.said);
  assert.equal(w.kit().files.filter(isTest).length, 4);
});

test('called wrongly it runs nothing', async t => {
  const w = world(t);
  for (const args of [[], ['plugins/dforge', '--shard', '1/2'], ['--shard', '1/2', '--types'], ['--shard', '1/2', '--limit', '0'], ['--shard', '1/2', '--limit', 'long'], ['--shard', '3/2'], ['--shard', '0/2'], ['--shard', '2']]) {
    const run = w.start(args);
    assert.equal(await run.ended, 2, args.join(' '));
    assert.match(run.said, /^test-mod: /);
  }
  assert.deepEqual([w.kit(), readdirSync(w.temp)], [undefined, []]);
});

test('the kit gets a home of its own, not the one of whoever runs the tests', async t => {
  const w = world(t);
  const run = w.start(['--shard', '1/1']);
  assert.equal(await run.ended, 0, run.said);
  const { homes, folder } = w.kit();
  assert.deepEqual(homes.map(home => home?.startsWith(dirname(folder))), [true, true, true], homes.join());
});

test('a shard says how long it took, and warns past three quarters of its limit, while there is still room', async t => {
  const w = world(t);
  const go = join(w.dir, 'go');
  const quick = w.start(['--shard', '1/2']);
  assert.equal(await quick.ended, 0, quick.said);
  assert.match(quick.out, /^Shard 1\/2 took \d+ s of its 360 s\.$/m);
  assert.doesNotMatch(quick.out, /::warning::/);
  const slow = w.start(['--shard', '1/2', '--limit', '6'], { KIT_GO: go });
  // Counted from where the shard counts, for on a busy machine the kit alone takes a second to start.
  await slow.until('the shard has begun', () => slow.out.includes('Shard 1/2: '));
  await pause(4800);
  writeFileSync(go, '');
  assert.equal(await slow.ended, 0, slow.said);
  assert.match(slow.out, /^::warning::.*make its tests faster, the limit stays\.$/m);
});

test('the types are checked on a copy with every test file; without the types it says so and has a code of its own', async t => {
  const w = world(t);
  const bare = w.start(['--types']);
  assert.equal(await bare.ended, 3);
  assert.match(bare.said, /^test-mod: Claude Code lays the types .* none has yet$/m);
  // A stand-in for npx that says what it was given and what stands there.
  mkdirSync(join(w.repo, 'plugins/dforge/.claude-plugin/types'), { recursive: true });
  writeFileSync(join(w.repo, 'plugins/dforge/.claude-plugin/types/tsconfig.json'), '{}');
  writeFileSync(join(w.bin, 'npx.mjs'), `import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
const args = process.argv.slice(2);
console.log(JSON.stringify({ args: args.slice(0, -1), tests: readdirSync(join(dirname(args.at(-1)), '../../hooks/cockpit')).filter(file => file.includes('.test.')) }));
process.exitCode = 2;
`);
  const npx = join(w.bin, WINDOWS ? 'npx.cmd' : 'npx');
  writeFileSync(npx, WINDOWS ? `@"${process.execPath}" "%~dp0npx.mjs" %*\r\n` : `#!/bin/sh\nexec "${process.execPath}" "${w.bin}/npx.mjs" "$@"\n`);
  chmodSync(npx, 0o755);
  const run = w.start(['--types'], { PATH: `${w.bin}${delimiter}${process.env.PATH}` });
  assert.equal(await run.ended, 2, run.said);
  assert.deepEqual(JSON.parse(run.out), { args: ['-y', '-p', 'typescript@5', 'tsc', '--noEmit', '--pretty', 'false', '-p'], tests: Object.keys(TESTS).filter(isTest) });
  assert.deepEqual(readdirSync(w.temp), []);
});
