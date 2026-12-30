// scripts/check.mjs in small repositories of their own, each with one fault: the check names it and ends with 1. Programs of
// these tests stand in for Claude Code and Codex.
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test, { after } from 'node:test';

const SCRIPT = fileURLToPath(new URL('../scripts/check.mjs', import.meta.url));
const WINDOWS = process.platform === 'win32';
const base = mkdtempSync(join(tmpdir(), 'check-test-'));
const temp = join(base, 'temp');
mkdirSync(temp);
after(() => rmSync(base, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
writeFileSync(join(base, 'gitconfig'), '[user]\n\tname = Dev\n\temail = dev@example.com\n[init]\n\tdefaultBranch = main\n[core]\n\tautocrlf = false\n');
const env = { ...process.env, GIT_CONFIG_GLOBAL: join(base, 'gitconfig'), GIT_CONFIG_NOSYSTEM: '1', CI: '', CLAUDE: join(base, 'no-claude'), TMPDIR: temp, TEMP: temp, TMP: temp };
// A node test that starts another run of node's tests must not hand on that it is one.
delete env.NODE_TEST_CONTEXT;

const ADDRESS = 'https://github.com/drai-plugins/dforge';
const claude = { name: 'dforge', version: '1.0.0', description: 'Plans.', homepage: ADDRESS, repository: ADDRESS, engines: { 'claude-code': '>=2.1.345' }, types: './types/index.d.ts' };
const codex = { name: 'dforge', version: '1.0.0', description: 'Plans.', skills: './skills/', hooks: './hooks/codex/hooks.json' };
const FILES = {
  'README.md': '# dforge\n\nNeeds Claude Code 2.1.345 or newer: [how](docs/use.md#two-words).\n\n![The pane](docs/pane.png)\n',
  'docs/use.md': '# Use\n\n## Two words\n\n[Back](../README.md)\n',
  'docs/pane.png': '',
  '.github/workflows/check.yml': 'env:\n  CLAUDE_VERSION: 2.1.345\n',
  'plugins/dforge/.claude-plugin/plugin.json': JSON.stringify(claude),
  'plugins/dforge/.codex-plugin/plugin.json': JSON.stringify(codex),
  'plugins/dforge/types/index.d.ts': '',
  'plugins/dforge/skills/one/SKILL.md': '# One\n',
  'plugins/dforge/hooks/hooks.json': '{"modules":["./cockpit/register.tsx"]}',
  'plugins/dforge/hooks/cockpit/register.tsx': '',
  'plugins/dforge/hooks/codex/hooks.json': '{}',
  'plugins/dforge/hooks/heavy.mjs': '',
  'tests/one.test.mjs': "import test from 'node:test';\ntest('one', () => {});\n",
  'tests/dforge/heavy.test.mjs': "import test from 'node:test';\ntest('heavy', () => {});\n",
};
let count = 0;
function world(files = {}) {
  const repo = join(base, `w${count += 1}`);
  const write = (path, text) => { mkdirSync(dirname(join(repo, path)), { recursive: true }); writeFileSync(join(repo, path), text); };
  const git = (...args) => execFileSync('git', args, { cwd: repo, env, encoding: 'utf8', timeout: 30_000, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  write('scripts/check.mjs', readFileSync(SCRIPT, 'utf8'));
  write('scripts/test-mod.mjs', "console.error('test-mod: no types here');\nprocess.exitCode = 3;\n");
  for (const [path, text] of Object.entries({ ...FILES, ...files })) if (text !== null) write(path, text);
  git('init', '-q');
  const commit = (message, ...more) => { git('add', '-A'); git('commit', '-q', '--allow-empty', '-m', message, ...more); return git('rev-parse', 'HEAD'); };
  commit('feat: dforge');
  const check = (args, more = {}) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, ['scripts/check.mjs', ...args], { cwd: repo, env: { ...env, ...more }, encoding: 'utf8', timeout: 60_000 });
    return { status, out: stdout, said: stderr };
  };
  return { repo, write, git, commit, check };
}
const json = (value, change) => JSON.stringify({ ...value, ...change });
/** Has the part find just what `faults` say, in their order. */
function finds(w, args, ...faults) {
  const { status, out } = w.check(args);
  const said = out.split('\n').filter(line => line.startsWith('  '));
  assert.equal(said.length, faults.length, out);
  faults.forEach((one, index) => assert.ok(said[index].includes(one), `${one}\n${out}`));
  assert.equal(status, faults.length === 0 ? 0 : 1, out);
}

test('manifests: names, versions, addresses and the oldest Claude Code agree in both manifests, the pages and CI', () => {
  const [CLAUDE, CODEX] = ['.claude-plugin', '.codex-plugin'].map(dir => `plugins/dforge/${dir}/plugin.json`);
  finds(world(), ['manifests']);
  for (const [files, ...faults] of [
    [{ [CODEX]: json(codex, { version: '1.0.1' }) }, 'not the same version: 1.0.0 | 1.0.1'],
    [{ [CODEX]: json(codex, { name: 'forge' }) }, 'not dforge and forge'],
    [{ [CODEX]: json(codex, { description: 'Builds.' }) }, 'not the same description'],
    [{ [CLAUDE]: json(claude, { homepage: 'https://example.com' }) }, `homepage is https://example.com, not ${ADDRESS}`],
    [{ 'plugins/dforge/hooks/codex/hooks.json': null }, './hooks/codex/hooks.json, which is not there'],
    [{ 'plugins/dforge/hooks/cockpit/register.tsx': null }, './cockpit/register.tsx, which is not there'],
    [{ [CLAUDE]: json(claude, { engines: undefined }) }, 'engines names the oldest Claude Code', 'README.md says 2.1.345 or newer', "CI's CLAUDE_VERSION is 2.1.345"],
    [{ 'docs/use.md': '## Two words\nClaude Code 2.1.346 or\nnewer' }, 'docs/use.md says 2.1.346 or newer, and engines 2.1.345'],
    [{ 'README.md': '# dforge\n' }, 'no page says "2.1.345 or newer"'],
    [{ '.github/workflows/check.yml': 'env:\n  CLAUDE_VERSION: 2.1.357\n' }, "CI's CLAUDE_VERSION is 2.1.357"],
  ]) finds(world(files), ['manifests'], ...faults);
});

test('pages: a link, an anchor or a picture that is not there is named, and a picture without words', () => {
  finds(world(), ['pages']);
  const w = world({
    'README.md': [
      '# dforge', '[a](docs/gone.md) [b](docs/use.md#gone) [c](#dforge) [d](#gone "why") [e](https://example.com/x.md#y) [f](docs/use.md#two-words-1) [g](docs)',
      '![](docs/pane.png) ![The pane](docs/gone.png)',
      '<picture><source srcset="docs/dark.png 2x"><img src="docs/pane.png"></picture> <a href="docs/use.md#own">x</a>',
      '`[h](docs/never.md)` ``[i](`docs/never.md)``', '```md', '# Hidden', '[j](docs/never.md)', '```', '[k](#hidden)', '[l]: docs/lost.md', '[m](../outside.md)',
    ].join('\n'),
    'docs/use.md': '# Use `it`, *now*!\n## Two words\n## Two words\n<a id="own"></a>\n[a](#use-it-now) [b](/README.md) [c](%67one.md)\n',
    'tests/sample.md': '[a](gone.md)\n',
  });
  finds(w, ['pages'], 'README.md: the picture docs/pane.png has no words', 'README.md: the picture docs/pane.png has no words',
    'docs/gone.md is not there', 'docs/use.md has no heading #gone', 'README.md has no heading #gone', 'docs/gone.png is not there', 'README.md has no heading #hidden', '../outside.md is not there', 'docs/lost.md is not there', 'docs/dark.png is not there', 'docs/use.md: %67one.md is not there');
  // A page that Git ignores is nobody's.
  w.write('.gitignore', 'README.md\ndocs/use.md\n');
  w.git('rm', '-q', '--cached', 'README.md', 'docs/use.md');
  finds(w, ['pages']);
});

test('messages: a type and at most 72 characters, but for what Git and GitHub write themselves', () => {
  const w = world();
  const from = w.git('rev-parse', 'HEAD');
  const long = `fix(run): ${'x'.repeat(62)}`;
  w.git('checkout', '-q', '-b', 'side');
  w.commit(`${long} (#1234)`);
  w.commit('feat(cockpit)!: another way');
  w.commit('Revert "fix: a thing"');
  w.git('checkout', '-q', 'main');
  w.commit('docs: a page');
  w.git('merge', '-q', '--no-ff', '-m', 'Merge pull request #12 from someone/side', 'side');
  finds(w, ['messages', '--since', from]);
  assert.match(w.check(['messages', '--since', from]).out, /^messages: ok, 5 commits, since /);
  for (const message of ['a thing', 'Fix: a thing', 'fix a thing', 'fix(run) a thing', 'fixed: a thing']) {
    const before = w.git('rev-parse', 'HEAD');
    const hash = w.commit(message).slice(0, 7);
    finds(w, ['messages', '--since', before], `${hash} "${message}" begins with no type`);
  }
  const before = w.commit('chore: go on');
  w.commit(`${long}y`);
  finds(w, ['messages', '--since', before], 'has a subject of 73 characters, over 72');
});

test('messages: no AI as co-author, author or committer, no session link and no line that an AI wrote it; people are welcome', () => {
  const w = world();
  for (const [body, fault] of [
    ['Co-Authored-By: Claude <noreply@anthropic.com>', 'names an AI as co-author'],
    ['co-authored-by: Claude Opus 5.5 (1M context) <someone@example.com>', 'names an AI as co-author'],
    ['Co-authored-by: Copilot <175728472+Copilot@users.noreply.github.com>', 'names an AI as co-author'],
    ['Co-authored-by: Codex <codex@openai.com>', 'names an AI as co-author'],
    ['Claude-Session: https://example.com/x', 'links a session'],
    ['See https://claude.ai/code/session_01', 'links a session'],
    ['\u{1F916} Generated with [Claude Code](https://claude.com/claude-code)', 'says that an AI wrote it'],
    ['Co-authored-by: Claude Dupont <claude@dupont.example>\nCo-authored-by: Ann <ann@example.com>', null],
    ['Claude Code and Codex read it. The list is generated by the script.', null],
  ]) {
    const before = w.git('rev-parse', 'HEAD');
    w.commit('fix: a thing', '-m', body);
    finds(w, ['messages', '--since', before], ...(fault === null ? [] : [fault]));
  }
  for (const [name, fault] of [['Claude <noreply@anthropic.com>', 'has an AI as author or committer'], ['Claude Dupont <claude@dupont.example>', null]]) {
    const before = w.git('rev-parse', 'HEAD');
    w.commit('fix: a thing', `--author=${name}`);
    finds(w, ['messages', '--since', before], ...(fault === null ? [] : [fault]));
  }
  // An AI that only made the commit, as a rebase by it does.
  const before = w.git('rev-parse', 'HEAD');
  w.git('-c', 'user.name=Claude', '-c', 'user.email=noreply@anthropic.com', 'commit', '-q', '--allow-empty', '-m', 'fix: a thing', '--author=Ann <ann@example.com>');
  finds(w, ['messages', '--since', before], 'has an AI as author or committer');
});

test('messages: every commit is read where none is named before them: none, zeros, one that is gone; and a part of them is refused', () => {
  const w = world();
  w.commit('a first fault');
  const second = w.commit('fix: a thing');
  for (const since of ['', '0'.repeat(40), 'f'.repeat(40), '--all']) {
    const { status, out } = w.check(['messages', `--since=${since}`]);
    assert.deepEqual([status, /"a first fault" begins with no type/.test(out), /3 commits, every one there is/.test(out)], [1, true, true], `${since}: ${out}`);
  }
  finds(w, ['messages', '--since', second]);
  // By itself it goes by the main branch as GitHub has it, and reads all where there is none.
  finds(w, ['messages'], 'a first fault');
  w.git('update-ref', 'refs/remotes/origin/main', second);
  w.commit('a second fault');
  finds(w, ['messages'], 'a second fault');
  const part = join(base, 'part');
  w.git('clone', '-q', '--depth', '1', `file://${WINDOWS ? '/' : ''}${w.repo.replaceAll('\\', '/')}`, part);
  const { status, stdout } = spawnSync(process.execPath, [join(part, 'scripts/check.mjs'), 'messages'], { env, encoding: 'utf8', timeout: 30_000 });
  assert.deepEqual([status, stdout.includes('only a part of the commits')], [1, true], stdout);
});

test('one command: each broken part is named, only what failed is told of a red test run, and what was left out is said', () => {
  const w = world();
  w.git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  const good = w.check([]);
  assert.equal(good.status, 0, good.out + good.said);
  for (const words of [/^tests: ok, 1 tests/m, /^not checked: validate: Claude Code is not installed$/m, /^not checked: types: no types here$/m, /^not checked: tests: tests\/dforge\/heavy\.test\.mjs: nothing/m, /^not checked: cockpit: .*--all$/m]) assert.match(good.out, words);
  w.write('plugins/dforge/hooks/heavy.mjs', '// changed\n');
  assert.match(w.check(['--all']).out, /^tests: ok, 2 tests/m);
  assert.match(w.check([]).out, /^tests: ok, 2 tests/m);
  w.write('tests/two.test.mjs', "import test from 'node:test';\ntest('it breaks', () => { throw new Error('so'); });\n");
  w.write('README.md', '# dforge\n2.1.345 or newer [a](gone.md)\n');
  w.write('plugins/dforge/.codex-plugin/plugin.json', json(codex, { version: '2.0.0' }));
  w.commit('no type');
  const { status, out } = w.check([]);
  assert.equal(status, 1);
  for (const words of [/^manifests: FAILED$/m, /^pages: FAILED$/m, /^messages: FAILED, 1 commits/m, /^tests: FAILED, 3 tests/m, /✖ it breaks/, /^Failed: manifests, pages, messages, tests$/m]) assert.match(out, words);
  assert.doesNotMatch(out, /✔/);
});

test('one command: a new test file is run by itself, wherever it lies under tests/', () => {
  const w = world({ 'tests/deep/er/new.test.mjs': "import test from 'node:test';\ntest('new', () => {});\n" });
  assert.match(w.check(['tests']).out, /^tests: ok, 3 tests/m);
});

/** A program that stands in for one of the apps: node with a script of its own. */
function app(name, text) {
  const file = join(base, `${name}.mjs`), program = join(base, WINDOWS ? `${name}.cmd` : name);
  writeFileSync(file, text);
  writeFileSync(program, WINDOWS ? `@"${process.execPath}" "${file}" %*\r\n` : `#!/bin/sh\nexec "${process.execPath}" "${file}" "$@"\n`);
  chmodSync(program, 0o755);
  return program;
}

test('validate: what Claude Code finds fails the check, in a home of its own', () => {
  const w = world();
  const says = app('validates', "console.log(process.argv.slice(2).join(' '), process.env.CLAUDE_CONFIG_DIR.startsWith(process.env.HOME));\nprocess.exitCode = Number(process.env.SAYS);\n");
  assert.match(w.check(['validate'], { CLAUDE: says, SAYS: '0' }).out, /^validate: ok/);
  assert.match(w.check(['validate'], { CLAUDE: says, SAYS: '1' }).out, /^validate: FAILED\n  plugin validate plugins\/dforge true$/m);
  assert.deepEqual(readdirSync(temp), []);
});

test('without Claude Code a check that was asked for fails, and only the quick one goes on and says what it left out', () => {
  const w = world();
  for (const args of [['validate'], ['cockpit'], ['--all']]) {
    const { status, out } = w.check(args);
    assert.deepEqual([status, out.includes('Claude Code is not installed')], [1, true], `${args}: ${out}`);
  }
  assert.deepEqual([w.check([]).status, w.check([], { CI: 'true' }).status], [0, 1]);
});

// Stands in for scripts/test-mod.mjs: says what says.json has for its shard or its topic, and notes when it began and ended.
// A shard that is not named there is green; a second try passes each title it is given.
const MOD = `import { appendFileSync, readFileSync } from 'node:fs';
const args = process.argv.slice(2);
const after = name => args[args.indexOf(name) + 1];
const { shards = {}, again = {} } = JSON.parse(readFileSync('says.json', 'utf8'));
const only = args.filter(one => one.startsWith('--only=')).map(one => one.slice(7));
const note = what => appendFileSync('log.txt', JSON.stringify({ what, args, only }) + '\\n');
const passes = [\`register.\${after('--files')}.test.tsx:\`, ...only.map(title => \`(pass) \${title} [812.40ms]\`), '', \` \${only.length} pass\`, ' 0 fail', \`Ran \${only.length} tests across 1 file. [0.10s]\`].join('\\n');
const { said, code = 0, wait = 0 } = (args.includes('--shard') ? shards[after('--shard').split('/')[0]] : again[after('--files')]) ?? { said: args.includes('--shard') ? ' 2 pass\\n 0 fail\\nRan 2 tests across 1 file. [0.10s]' : passes };
note('begins');
// As the real one does, it ends by its limit.
const limit = args.includes('--limit') ? Number(after('--limit')) * 1000 : Infinity;
setTimeout(() => {
  console.log(wait < limit ? said : 'test-mod: cut off by its limit');
  process.exitCode = wait < limit ? code : 124;
  note('ends');
}, Math.min(wait, limit));
`;
/** What a red shard says, as the kit does: its files with their tests, [title, ms, error], one without an error passed. */
function red(files, { fail, after = '' } = {}) {
  const all = Object.values(files).flat();
  const bad = all.filter(([, , error]) => error !== undefined).length;
  const each = Object.entries(files).map(([topic, tests]) => `\nhooks${WINDOWS ? '\\' : '/'}cockpit${WINDOWS ? '\\' : '/'}register.${topic}.test.tsx:\n${tests.map(([title, ms, error]) => `(${error === undefined ? 'pass' : 'fail'}) ${title} [${ms.toFixed(2)}ms]${error === undefined ? '' : `\n  ${error}`}`).join('\n')}`);
  return { code: 1, said: `Testing the mod in /tmp/x${each.join('\n')}\n\n ${all.length - bad} pass\n ${fail ?? bad} fail\nRan ${all.length} tests across ${each.length} files. [9.00s]${after}` };
}
const LATE = 'Error: timed out after 5000 ms';
const late = title => [title, 5002.16, LATE];
const WRONG = ['a wrong one', 12, 'AssertionError: expect(received).toBe()\n  \n  Expected: 2\n  Received: 1'];
/** The part `cockpit` on these words: how it ended, what it said, and the second tries that ran. */
async function gate(says, change = text => text) {
  const w = world({ 'scripts/test-mod.mjs': MOD, 'says.json': JSON.stringify(says) });
  w.write('scripts/check.mjs', change(readFileSync(SCRIPT, 'utf8')));
  // Not `w.check`, which waits: the cases of a test run side by side.
  const child = spawn(process.execPath, ['scripts/check.mjs', 'cockpit'], { cwd: w.repo, env: { ...env, CLAUDE: process.execPath }, stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000 });
  let out = '';
  for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', chunk => { out += chunk; });
  const status = await new Promise(done => child.on('close', done));
  const log = readFileSync(join(w.repo, 'log.txt'), 'utf8').trim().split('\n').map(line => JSON.parse(line));
  return { status, out, log, tries: log.filter(one => one.what === 'begins' && one.args.includes('--files')).map(({ args, only }) => [args[args.indexOf('--files') + 1], only]) };
}

test('cockpit: what a part warns of is passed on, also of a green one', async () => {
  const warning = '::warning::register.close.test.tsx: 220 tests ran in it, more than 150: split it.';
  const { status, out } = await gate({ shards: { 2: { said: `Ran 2 tests across 1 file. [0.10s]\n${warning}` } } });
  assert.equal(status, 0, out);
  assert.match(out, /^cockpit: ok, \d+ tests/m);
  assert.ok(out.split(/\r?\n/).includes(warning), out);
});

test('cockpit: tests that were only late run once more by themselves, and leave the check green, counted and named', async () => {
  // What a shell, a pattern or a replacement would take for its own.
  const odd = 'it\'s "odd": C:\\a\\ and \\n, $& $1 ${x} `y` %PATH% [3ms] ✓';
  const { status, out, log, tries } = await gate({ shards: {
    1: { ...red({ close: [late('one'), ['fine', 3], late(odd)], run: [late('one'), ['slow by itself', 60_004.5, 'Error: timed out after 60000 ms\n  a hook was skipped']] }), wait: 1500 },
    2: red({ pane: [late('two')] }),
  } });
  assert.equal(status, 0, out);
  // The same title in two files is tried in each of them.
  assert.deepEqual(tries, [['close', ['one', odd]], ['run', ['one', 'slow by itself']], ['pane', ['two']]]);
  assert.match(out, /^cockpit: ok, \d+ tests, 5 on a second try/m);
  for (const line of [`  register.close.test.tsx: ${odd}: 5002 ms, on the second try 812 ms`, '  register.run.test.tsx: slow by itself: 60005 ms, on the second try 812 ms', '  register.pane.test.tsx: two: 5002 ms, on the second try 812 ms']) assert.ok(out.split(/\r?\n/).includes(line), `${line}\n${out}`);
  // One after another, once the last part has ended.
  const first = log.findIndex(one => one.args.includes('--files'));
  assert.ok(log.slice(first).every(one => one.args.includes('--files')), 'every part had ended');
  assert.deepEqual(log.slice(first).map(one => one.what), ['begins', 'ends', 'begins', 'ends', 'begins', 'ends']);
});

test('cockpit: a second try is for however many were late', async () => {
  const titles = Array.from({ length: 132 }, (_, i) => `late ${i} ${'x'.repeat(300)}`);
  const { status, out, tries } = await gate({ shards: { 1: red({ close: titles.map(late) }) } });
  assert.equal(status, 0, out);
  assert.deepEqual(tries.flatMap(([, only]) => only), titles);
  assert.match(out, /^cockpit: ok, \d+ tests, 132 on a second try/m);
});

test('cockpit: one that is late or wrong on its second try, or does not run there, leaves the check red, and there is no third', async () => {
  const shards = { 1: red({ close: [late('one')], run: [late('two')] }) };
  await Promise.all([
    [red({ close: [late('one')] }), LATE],
    [red({ close: [['one', 12, WRONG[2]]] }), 'Expected: 2'],
    [{ said: ' 0 pass\n 0 fail\nRan 0 tests across 1 file. [0.10s]' }, 'Ran 0 tests'],
    [{ said: '', code: 1 }, 'ended with 1'],
  ].map(async ([again, words]) => {
    const { status, out, tries } = await gate({ shards, again: { close: again } });
    assert.equal(status, 1, out);
    assert.deepEqual(tries, [['close', ['one']], ['run', ['two']]]);
    assert.match(out, /^cockpit: FAILED, \d+ tests, 2 on a second try/m);
    assert.ok(out.includes(words), out);
    assert.match(out, /register\.close\.test\.tsx: one: 5002 ms, and not green on the second try$/m);
    assert.match(out, /register\.run\.test\.tsx: two: 5002 ms, on the second try 812 ms$/m);
  }));
});

test('cockpit: a wrong result, a part that was cut off or ran too few, and words that do not add up get no second try', async () => {
  const lates = { close: [late('one')] };
  await Promise.all([
    ['a wrong result beside a late one', red({ close: [late('one'), WRONG] })],
    ['a wrong result that speaks of time', red({ close: [late('one'), ['quick', 0.38, LATE]] })],
    ['cut off', { ...red(lates, { after: '\ntest-mod: cut off by its limit of 360 s' }), code: 124 }],
    ['too few', red(lates, { after: '\ntest-mod: tests run: 1, files: 1; shard 1/3 has at least 7 tests in 2 files' })],
    ['more failures than are named', red(lates, { fail: 2 })],
    ['no end', { code: 1, said: red(lates).said.replace(/^Ran .*/m, '') }],
    ['no test at all', { code: 1, said: 'The mod does not load.' }],
    ['green tests, and red', red({ close: [['one', 3]] })],
  ].map(async ([what, part]) => {
    // Another part's late test does not get one either: the check is red anyway.
    const { status, out, tries } = await gate({ shards: { 1: part, 2: red({ pane: [late('two')] }) } });
    assert.deepEqual([status, tries], [1, []], `${what}: ${out}`);
    assert.match(out, /^cockpit: FAILED, \d+ tests(?:, \d+ s)?$/m, what);
  }));
});

test('cockpit: the second tries end by themselves, and past their time the check is red and says so', async () => {
  const started = Date.now();
  const { status, out, tries } = await gate({ shards: { 1: red({ close: [late('one')], run: [late('two')] }) }, again: { close: { said: '', wait: 40_000 } } }, text => {
    assert.match(text, /^const SECOND_TRIES = 300;$/m);
    return text.replace('const SECOND_TRIES = 300;', 'const SECOND_TRIES = 22;');
  });
  assert.equal(status, 1, out);
  assert.ok(Date.now() - started < 30_000);
  assert.deepEqual(tries, [['close', ['one']]]);
  assert.match(out, /the second tries have 22 s together, and that was not enough/);
  for (const line of ['close.test.tsx: one', 'run.test.tsx: two']) assert.ok(out.includes(`register.${line}: 5002 ms, and not green on the second try`), out);
});

test('installed: both apps have to bring the released version, whole and without a test', () => {
  const w = world();
  const INSTALL = `import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
const [, what, id] = process.argv.slice(2);
if (what !== 'marketplace') for (const file of process.env.BRINGS.split(' ')) {
  const at = join(process.env.HOME, FOLDER, 'plugins/cache/drai-plugins/dforge/1.2.0', file);
  mkdirSync(dirname(at), { recursive: true });
  writeFileSync(at, '');
}
`;
  const both = { CLAUDE: app('claude', INSTALL.replace('FOLDER', "'.claude'")), CODEX: app('codex', INSTALL.replace('FOLDER', "'.codex'")) };
  const whole = 'skills/using-dforge/SKILL.md hooks/cockpit/register.tsx hooks/codex/hooks.json';
  const check = (version, brings) => w.check(['--installed', '--marketplace', w.repo, '--version', version], { ...both, BRINGS: brings });
  assert.match(check('v1.2.0', whole).out, /^installed: ok, dforge 1\.2\.0 in both apps/);
  const older = check('v1.3.0', whole);
  assert.deepEqual([older.status, older.out.match(/installed 1\.2\.0, and 1\.3\.0 was released/g).length], [1, 2]);
  assert.match(check('v1.2.0', `${whole} hooks/cockpit/a.test.tsx`).out, /Codex: hooks\/cockpit\/a\.test\.tsx came, and is a test's/);
  assert.match(check('v1.2.0', 'skills/using-dforge/SKILL.md').out, /Claude Code: hooks\/cockpit\/register\.tsx did not come/);
});

test('called wrongly it checks nothing', () => {
  const w = world();
  for (const args of [['links'], ['--none'], ['--installed', 'pages']]) assert.deepEqual([w.check(args).status, w.check(args).out], [2, ''], args.join(' '));
});

// ---- CI's own files: what only GitHub runs, and so no test above sees ----

const workflow = name => readFileSync(new URL(`../.github/workflows/${name}.yml`, import.meta.url), 'utf8');
const YML = workflow('check');
/** A job's lines, by its name. */
const job = (name, yml = YML) => new RegExp(`^  ${name}:\\n((?:(?: {4}.*)?\\n)+)`, 'm').exec(yml)?.[1] ?? assert.fail(`no job ${name}`);

test("CI: a release waits for the checks, the tests on Linux and Windows and the cockpit's, and only a release is installed", () => {
  assert.match(job('release'), /^    needs: \[plugin, tests, cockpit\]\n    if: github\.ref == 'refs\/heads\/main'$/m);
  assert.match(job('release'), /release\.mjs dforge --checked "\$GITHUB_SHA" --branch stable$/m);
  assert.match(job('installed'), /^    needs: release\n    if: needs\.release\.outputs\.made != ''$/m);
  assert.match(job('cockpit'), /part: \[1, 2, 3\]/);
  // Write access is the release's alone.
  assert.equal(YML.match(/: write$/gm).length, 1);
  assert.match(YML, /^permissions:\n  contents: read$/m);
});

test('CI: the node tests run whole on Linux, Windows and macOS, the last without holding a release up', () => {
  assert.match(job('tests'), /on: \[ubuntu-latest, windows-latest\]/);
  assert.match(job('tests'), /^      - run: node scripts\/check\.mjs tests$/m);
  // The Mac's have a run of their own: one that no Mac takes up leaves `Check` green.
  assert.doesNotMatch(YML, /macos/i);
  const mac = workflow('mac');
  assert.match(job('mac', mac), /^    runs-on: macos-15$/m);
  assert.match(job('mac', mac), /^      - run: node scripts\/check\.mjs tests$/m);
  const triggers = yml => /^on:\n(?: .*\n)+/m.exec(yml)?.[0] ?? assert.fail('no triggers');
  assert.equal(triggers(mac), triggers(YML));
  assert.match(mac, /^permissions:\n  contents: read$/m);
  assert.doesNotMatch(mac, /: write/);
  // A newer push ends the older run of its pull request; each run of main has a group of its own, and not `Check`'s.
  assert.match(mac, /^  group: mac-\$\{\{ github\.event\.pull_request\.number \|\| github\.run_id \}\}$/m);
});
