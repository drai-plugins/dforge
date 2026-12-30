// The cockpit's own tests, which Claude Code's kit runs, and the check of its types:
//   node scripts/test-mod.mjs --shard <k>/<n> [--limit <seconds>]
//   node scripts/test-mod.mjs --files <topic>[,<topic>…] [--only '<whole title>']… [--limit <seconds>]
//   node scripts/test-mod.mjs --types [--limit <seconds>]
// People download all of plugins/dforge, so the tests stand outside it, in tests/dforge/cockpit.
// Each run works on a copy in which they lie beside the mod, as their imports expect. The copy has
// the test files of the shard alone, or those named by topic: `told` is register.told.test.tsx.
// --only takes one topic, and of its file runs the tests of these titles: the kit has no such choice,
// so the copy's `test` stands behind a filter. A file weighs as much as it has tests, since most of
// a test's time goes to the host, which reads the whole mod anew for each; so no table names the
// files, and a new one finds its shard by itself.
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { constants, tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PLUGIN = join(ROOT, 'plugins/dforge');
const TESTS = join(ROOT, 'tests/dforge/cockpit');
// The kit runs a file's tests one after another, so a shard takes as long as its longest file.
const MOST = 150;

function fail(words, code = 1) {
  console.error(`test-mod: ${words}`);
  process.exit(code);
}
let given;
try { given = parseArgs({ options: { shard: { type: 'string' }, files: { type: 'string' }, only: { type: 'string', multiple: true }, types: { type: 'boolean', default: false }, limit: { type: 'string', default: '360' } } }).values; } catch (error) { fail(error.message, 2); }
const { shard, types, limit } = given;
const topics = given.files && [...new Set(given.files.split(','))];
const only = given.only && [...new Set(given.only)];
if ([shard !== undefined, given.files !== undefined, types].filter(Boolean).length !== 1 || (only && topics?.length !== 1) || !(Number(limit) > 0)) fail("usage: node scripts/test-mod.mjs (--shard <k>/<n> | --files <topic>[,<topic>…] | --types) [--limit <seconds>]; one topic can have --only '<whole title>', as often as needed", 2);

const isTest = file => /\.test\.tsx?$/.test(file);
const files = readdirSync(TESTS).filter(isTest).sort();
// The tests that a file has at least: one in a loop counts once, and the kit fails a file that has none.
const tests = Object.fromEntries(files.map(file => [file, readFileSync(join(TESTS, file), 'utf8').match(/^[ \t]*test\(/gm)?.length ?? 1]));

/** The files of the shard `k/n`: the heaviest first, each to the lightest shard so far. */
function filesOf(k, n) {
  const shards = Array.from({ length: n }, () => ({ weight: 0, files: [] }));
  for (const file of files.toSorted((a, b) => tests[b] - tests[a] || files.indexOf(a) - files.indexOf(b))) {
    const lightest = shards.reduce((best, one) => (one.weight < best.weight ? one : best));
    lightest.files.push(file);
    lightest.weight += tests[file];
  }
  return shards[k - 1].files.sort();
}
let mine = files;
if (given.files !== undefined) {
  const topicOf = file => file.replace(/^register\.|\.test\.tsx?$/g, '');
  const none = (topics || ['']).find(topic => !files.some(file => topicOf(file) === topic));
  if (none !== undefined) fail(`no test file has the topic "${none}"; there are ${files.map(topicOf).join(', ')}`, 2);
  mine = files.filter(file => topics.includes(topicOf(file)));
} else if (shard !== undefined) {
  const [k, n] = (/^([1-9]\d?)\/([1-9]\d?)$/.exec(shard) ?? []).slice(1).map(Number);
  if (!(k <= n)) fail(`a shard is <k>/<n>, as 1/3, not ${shard}`, 2);
  if (files.length < n) fail(`tests/dforge/cockpit has ${files.length} test files (*.test.ts, *.test.tsx), too few for shard ${shard}`);
  mine = filesOf(k, n);
}
const counted = only?.length ?? mine.reduce((sum, file) => sum + tests[file], 0);
const name = shard === undefined ? `Files ${given.files}` : `Shard ${shard}`;
// The one file with its `test` behind the filter, on the import's own line, so that a failure names the right one.
let filtered;
if (only) {
  const text = readFileSync(join(TESTS, mine[0]), 'utf8');
  filtered = text.replace(/^import \{ ((?:\w+, )*)test((?:, \w+)*) \} from 'claude-code\/testing'(?=\r?$)/m, (_, before, after) => `import { ${before}test as kitTest${after} } from 'claude-code/testing'; const test = (...given) => { if (${JSON.stringify(only)}.includes(given[0])) kitTest(...given) }`);
  if (filtered === text) fail(`${mine[0]} imports \`test\` in a form that --only does not know: it has to be one line, as import { expect, test } from 'claude-code/testing'`);
}
if (types && !existsSync(join(PLUGIN, '.claude-plugin/types/tsconfig.json'))) fail('Claude Code lays the types into plugins/dforge/.claude-plugin/types when a session loads the plugin from this folder, and none has yet', 3);

const onWindows = process.platform === 'win32';
let child;
// Ends the program with the children it runs the files in: its tree on Windows, its process group elsewhere.
function end(signal) {
  if (!onWindows) { try { process.kill(-child.pid, signal); } catch {} }
  // Once it has ended, Windows may have given its number to another program.
  else if (child.exitCode === null) spawnSync('taskkill', ['/F', '/T', '/PID', String(child.pid)], { timeout: 10_000, stdio: 'ignore', windowsHide: true });
}
let cut;
function cutOff(by, code) {
  if (cut !== undefined) return;
  cut = code;
  console.error(`test-mod: cut off by ${by}`);
  end('SIGTERM');
  // Within the ten seconds after which CI's `timeout` kills this program outright.
  setTimeout(end, 5000, 'SIGKILL').unref();
}
// Before the copy is made: a signal that comes meanwhile waits until the program has started.
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, () => cutOff(signal, 128 + constants.signals[signal]));

const dir = mkdtempSync(join(tmpdir(), 'test-mod-'));
// Unless this program is killed outright, its child ends with it, and then the copy goes.
process.on('exit', () => {
  if (child?.exitCode === null && child.signalCode === null) end('SIGKILL');
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
});
const copy = join(dir, 'dforge');
cpSync(PLUGIN, copy, { recursive: true });
for (const file of readdirSync(TESTS)) if (!isTest(file) || mine.includes(file)) cpSync(join(TESTS, file), join(copy, 'hooks/cockpit', file), { recursive: true });
if (filtered !== undefined) writeFileSync(join(copy, 'hooks/cockpit', mine[0]), filtered);

// On Windows npm's programs are .cmd files, which start only through a shell, and npx.cmd finds itself only by a bare name.
const start = (program, args, env) => (onWindows
  ? spawn([program, ...args].map(one => (/^[\w.@-]+$/.test(one) ? one : `"${one}"`)).join(' '), { shell: true, windowsHide: true, env, stdio: ['ignore', 'pipe', 'inherit'] })
  : spawn(program, args, { detached: true, env, stdio: ['ignore', 'pipe', 'inherit'] }));
const started = Date.now();
if (types) child = start('npx', ['-y', '-p', 'typescript@5', 'tsc', '--noEmit', '--pretty', 'false', '-p', join(copy, '.claude-plugin/types/tsconfig.json')], process.env);
else {
  console.log(`${name}: ${mine.map(file => `${file} (${tests[file]})`).join(', ')}`);
  // A home of its own: the tests neither read nor change the settings of whoever runs them.
  const home = join(dir, 'home');
  mkdirSync(home);
  child = start(process.env.CLAUDE || 'claude', ['plugin', 'test', copy], { ...process.env, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: join(home, '.claude') });
}
setTimeout(cutOff, Number(limit) * 1000, `its limit of ${limit} s`, 124).unref();
let said = '';
// Or a letter that two chunks share would be lost.
child.stdout.setEncoding('utf8');
child.stdout.on('data', chunk => { process.stdout.write(chunk); said += chunk; });
child.on('error', error => fail(error.message, 127));
child.on('exit', () => {
  // What the program left behind would hold its output open.
  end('SIGKILL');
  setTimeout(() => child.stdout.destroy(), 5000).unref();
});
child.on('close', (code, signal) => {
  const failed = cut ?? code ?? 128 + constants.signals[signal];
  process.exitCode = failed;
  if (types || cut !== undefined) return;
  const [ran, among] = (/^Ran (\d+) tests? across (\d+) files?\b/m.exec(said) ?? [0, 0, 0]).slice(1).map(Number);
  const missed = (only ?? []).filter(title => !['pass', 'fail'].some(how => said.includes(`\n(${how}) ${title} [`)));
  if (ran < counted || among < mine.length || missed.length > 0) {
    console.error(`test-mod: tests run: ${ran}, files: ${among}; ${name.replace(/^./, first => first.toLowerCase())} has at least ${counted} tests in ${mine.length} files`);
    for (const title of missed) console.error(`test-mod: ${mine[0]} ran no test with the title: ${title}`);
    process.exitCode ||= 1;
  }
  for (const file of mine) {
    // The kit names each test that ran on a line of its own, under one with its file.
    const count = said.split(/^(?=\S.*\.test\.tsx?:\r?$)/m).find(part => /^.*/.exec(part)[0].split(/[\\/]/).at(-1).trim() === `${file}:`)?.match(/^\((?:pass|fail)\) /gm)?.length ?? 0;
    if (count > MOST) console.log(`::warning::${file}: ${count} tests ran in it, more than ${MOST}: split it.`);
  }
  if (failed !== 0) return;
  const took = (Date.now() - started) / 1000;
  const words = `${name} took ${Math.round(took)} s of its ${limit} s`;
  console.log(`${words}.`);
  if (took > limit * 0.75) console.log(`::warning::${words}: make its tests faster, the limit stays.`);
});
