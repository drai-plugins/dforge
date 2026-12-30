// The one check of this repository, the same for whoever changes it and for CI:
//   node scripts/check.mjs                 before a commit: all but the slowest, under half a minute; it names what it left out
//   node scripts/check.mjs --all           before anything that touches the cockpit goes to main without a pull request: everything
//                                          (a pull request has CI for it: run the files you touched, scripts/test-mod.mjs --files)
//   node scripts/check.mjs <part>...       only these parts, each whole, as CI's jobs do
//     manifests  names, addresses and versions agree: the plugin's, the oldest Claude Code, and CI's
//     pages      every relative link, anchor and picture of a page is there, and a picture has its words
//     messages   the form of each commit message, and no AI attribution; --since <commit> says from where
//     validate   `claude plugin validate`
//     types      the cockpit's types, where Claude Code has laid its own
//     tests      the node tests
//     cockpit    the cockpit's own tests, in three shards side by side, six with room for them
//   node scripts/check.mjs --installed [--marketplace <source>] [--version <tag>]
//                                          after a release: both apps install the plugin from the marketplace
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PLUGIN = 'plugins/dforge';
const ADDRESS = 'https://github.com/drai-plugins/dforge';
const MARKETPLACE = 'drai-plugins';
const TYPES = ['feat', 'fix', 'perf', 'refactor', 'docs', 'test', 'build', 'ci', 'chore', 'style', 'revert'];
const SUBJECT = 72;
/** Test files that a check before a commit leaves out unless one of their files changed: together they take longer than all the others. */
const SLOW = {
  'tests/dforge/heavy.test.mjs': [`${PLUGIN}/hooks/heavy.mjs`, 'tests/dforge/heavy.test.mjs'],
  'tests/test-mod.test.mjs': ['scripts/test-mod.mjs', 'tests/test-mod.test.mjs'],
  'tests/release.test.mjs': ['scripts/release.mjs', 'tests/release.test.mjs'],
  'tests/check.test.mjs': ['scripts/check.mjs', 'tests/check.test.mjs'],
};

const read = rel => readFileSync(join(ROOT, rel), 'utf8');
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', timeout: 30_000, maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const gitSays = (...args) => { try { return git(...args); } catch { return null; } };
const lines = text => (text ?? '').split('\n').filter(Boolean);
/** The files of the repository as Git sees them, new ones too, ignored ones not. */
const tracked = (...paths) => lines(git('ls-files', '--cached', '--others', '--exclude-standard', '--', ...paths)).filter(rel => existsSync(join(ROOT, rel)));

// ---- Programs ----

const onWindows = process.platform === 'win32';
/** Runs a program to its end, or for `limit` seconds, and then ends what it started; its words, and null as `code` when it is not there. */
function run(command, args, { limit, env = process.env }) {
  return new Promise(done => {
    let said = '';
    // On Windows npm's programs are .cmd files, which start only through a shell.
    const child = onWindows && command !== process.execPath
      ? spawn([command, ...args].map(one => (/^[\w.@:/\\-]+$/.test(one) ? one : `"${one}"`)).join(' '), { cwd: ROOT, env, shell: true, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
      : spawn(command, args, { cwd: ROOT, env, detached: !onWindows, stdio: ['ignore', 'pipe', 'pipe'] });
    const end = () => {
      if (child.exitCode !== null) return;
      if (onWindows) spawnSync('taskkill', ['/F', '/T', '/PID', String(child.pid)], { timeout: 10_000, stdio: 'ignore', windowsHide: true });
      else try { process.kill(-child.pid, 'SIGKILL'); } catch {}
    };
    const timer = setTimeout(() => { said += `\nended after its limit of ${limit} s`; end(); }, limit * 1000);
    for (const stream of [child.stdout, child.stderr]) stream.setEncoding('utf8').on('data', chunk => { said += chunk; });
    child.on('error', error => { clearTimeout(timer); done({ code: error.code === 'ENOENT' ? null : 1, said: error.message }); });
    child.on('close', code => { clearTimeout(timer); done({ code: code ?? 1, said }); });
  });
}
const CLAUDE = process.env.CLAUDE || 'claude';
const hasClaude = () => existsSync(CLAUDE) || spawnSync(onWindows ? 'where' : 'which', [CLAUDE], { timeout: 10_000, stdio: 'ignore', windowsHide: true }).status === 0;

/** Runs `work` with a home of its own, so that no check reads or changes the settings of whoever runs it. */
async function withHome(work) {
  const home = mkdtempSync(join(tmpdir(), 'dforge-check-'));
  try {
    for (const one of ['.claude', '.codex']) mkdirSync(join(home, one));
    return await work({ ...process.env, HOME: home, USERPROFILE: home, CLAUDE_CONFIG_DIR: join(home, '.claude'), CODEX_HOME: join(home, '.codex'), DISABLE_AUTOUPDATER: '1' }, home);
  } finally {
    rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

// ---- The parts: each answers what is wrong, in lines, and may say what it left out or what it saw ----

function manifests() {
  const faults = [];
  const must = (isSo, words) => { if (!isSo) faults.push(words); };
  const [claude, codex] = ['.claude-plugin', '.codex-plugin'].map(dir => JSON.parse(read(`${PLUGIN}/${dir}/plugin.json`)));
  must(claude.name === 'dforge' && codex.name === 'dforge', `both manifests name the plugin dforge, not ${claude.name} and ${codex.name}`);
  must(/^\d+\.\d+\.\d+$/.test(claude.version), `a version is three numbers, not ${claude.version}`);
  for (const key of ['version', 'description']) must(claude[key] === codex[key], `the two manifests have not the same ${key}: ${claude[key]} | ${codex[key]}`);
  for (const key of ['homepage', 'repository']) must(claude[key] === ADDRESS, `${key} is ${claude[key]}, not ${ADDRESS}`);
  for (const one of [claude.types, codex.skills, codex.hooks]) must(typeof one === 'string' && existsSync(join(ROOT, PLUGIN, one)), `a manifest names ${one}, which is not there`);
  for (const one of JSON.parse(read(`${PLUGIN}/hooks/hooks.json`)).modules) must(existsSync(join(ROOT, PLUGIN, 'hooks', one)), `hooks/hooks.json names ${one}, which is not there`);
  // The oldest Claude Code: the manifest keeps older ones out, the pages say it, and CI tests with it.
  const oldest = /^>=(\d+\.\d+\.\d+)$/.exec(claude.engines?.['claude-code'])?.[1];
  must(oldest !== undefined, 'engines names the oldest Claude Code, as ">=2.1.345"');
  const told = pagesOf().flatMap(page => [...read(page).matchAll(/\b(\d+\.\d+\.\d+)\s+or\s+newer\b/g)].map(([, version]) => [page, version]));
  must(told.length > 0, `no page says "${oldest} or newer"`);
  for (const [page, version] of told) must(version === oldest, `${page} says ${version} or newer, and engines ${oldest}`);
  const ci = /^ +CLAUDE_VERSION: (\S+)$/m.exec(existsSync(join(ROOT, '.github/workflows/check.yml')) ? read('.github/workflows/check.yml') : '')?.[1];
  must(ci === oldest, `CI's CLAUDE_VERSION is ${ci}, and engines names ${oldest}`);
  return { faults };
}

/** What people read: not the tests' samples, nor the list of constraints, which quotes other files with their links. */
const pagesOf = () => tracked('*.md').filter(rel => !/^(?:tests|docs\/constraints)\//.test(rel));
const withoutCode = text => text.replace(/^( *)(`{3,}|~{3,})[^\n]*\n[\s\S]*?^ *\2`*~* *$/gm, '').replace(/(`+)[^`]([\s\S]*?[^`])??\1(?!`)/g, code => code.replace(/[^\n]/g, 'x'));
/** The anchors of a page as GitHub makes them: of each heading, a second one of the same words with a number, and those written by hand. */
function anchorsOf(text) {
  const seen = new Map();
  const bare = text.replace(/^( *)(`{3,}|~{3,})[^\n]*\n[\s\S]*?^ *\2`*~* *$/gm, '');
  const made = [...bare.matchAll(/^ {0,3}#{1,6} +(.+?)(?: +#+)? *$/gm)].map(([, words]) => {
    const slug = words.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/<[^>]+>/g, '').toLowerCase().replace(/[^\p{L}\p{N}\p{M}_ -]/gu, '').replaceAll(' ', '-');
    const count = seen.get(slug) ?? 0;
    seen.set(slug, count + 1);
    return count === 0 ? slug : `${slug}-${count}`;
  });
  return new Set([...made, ...[...bare.matchAll(/<\w+[^>]* (?:id|name)="([^"]+)"/g)].map(([, id]) => id)]);
}
function pages() {
  const faults = [];
  const anchors = new Map();
  for (const page of pagesOf()) {
    const text = withoutCode(read(page));
    const tags = [...text.matchAll(/<(img|a|source)\b([^>]*)>/g)].map(([, tag, rest]) => ({ tag, ...Object.fromEntries([...rest.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value])) }));
    const pictures = [...text.matchAll(/!\[([^\]]*)\]\(\s*<?([^)>\s]+)/g)].map(([, alt, src]) => ({ alt, src })).concat(tags.filter(one => one.tag === 'img').map(({ alt, src }) => ({ alt, src })));
    for (const { alt, src } of pictures) if (!alt?.trim()) faults.push(`${page}: the picture ${src} has no words (alt) for whoever does not see it`);
    const written = [...text.matchAll(/\]\(\s*<?([^)>\s]+)/g), ...text.matchAll(/^ {0,3}\[[^\]]+\]:\s*<?([^>\s]+)/gm)].map(([, target]) => target);
    const targets = [...written, ...tags.flatMap(({ src, href, srcset }) => [src, href, ...(srcset ?? '').split(',').map(one => one.trim().split(/\s+/)[0])]).filter(Boolean)];
    for (const target of new Set(targets)) {
      if (/^(?:[a-z][a-z+.-]*:|\/\/)/i.test(target)) continue;
      const [path, anchor] = target.split('#');
      const to = path === '' ? page : posix.normalize(posix.join(path.startsWith('/') ? '' : posix.dirname(page), decodeURIComponent(path.split('?')[0])));
      if (to.startsWith('../') || !existsSync(join(ROOT, to))) faults.push(`${page}: ${target} is not there`);
      else if (anchor && to.endsWith('.md')) {
        if (!anchors.has(to)) anchors.set(to, anchorsOf(read(to)));
        if (!anchors.get(to).has(decodeURIComponent(anchor))) faults.push(`${page}: ${to} has no heading #${anchor}`);
      }
    }
  }
  return { faults };
}

const AI = String.raw`(?:claude(?: (?:code|opus|sonnet|haiku|fable|\d)[^<\n]*)?|(?:openai )?codex|chatgpt|gpt-[^<\n]*|(?:github )?copilot|cursor(?: agent)?|gemini[^<\n]*|devin[^<\n]*)`;
const AI_ADDRESS = String.raw`[^\s<>]*@(?:[\w-]+\.)?(?:anthropic|openai|cursor)\.com|[^\s<>]*copilot[^\s<>]*@users\.noreply\.github\.com`;
const ATTRIBUTION = [
  [new RegExp(String.raw`^co-authored-by:\s*(?:${AI}\s*<|.*<(?:${AI_ADDRESS})>)`, 'im'), 'names an AI as co-author'],
  [/^claude-session:|\bclaude\.ai\/(?:code|chat|share)\b/im, 'links a session'],
  [/🤖|\bgenerated (?:with|by)\b.*\b(?:claude|codex|copilot|chatgpt|cursor|gemini|AI)\b/i, 'says that an AI wrote it'],
];
const AI_PERSON = new RegExp(String.raw`^(?:${AI}\s*<|.*<(?:${AI_ADDRESS})>)`, 'i');
/** The first commit not to read: the one asked for; else the main branch as GitHub has it; null, and so every commit, where there is none. */
function startOf(since) {
  const from = since ?? 'refs/remotes/origin/main';
  // GitHub names no commit for a run started by hand, zeros for the first push of a branch, and one that is gone after a forced push.
  if (from === '' || /^0+$/.test(from)) return null;
  return gitSays('rev-parse', '--verify', '--quiet', '--end-of-options', `${from}^{commit}`);
}
function messages({ since }) {
  if (gitSays('rev-parse', '--verify', 'HEAD') === null) return { faults: [], saw: 'no commit yet' };
  if (git('rev-parse', '--is-shallow-repository') === 'true') return { faults: ['this checkout has only a part of the commits: fetch them all (fetch-depth: 0)'] };
  const start = startOf(since);
  const commits = git('log', '--format=%h%x1f%P%x1f%an <%ae>%x1f%cn <%ce>%x1f%s%x1f%B%x1e', ...(start === null ? [] : [`${start}..HEAD`]), '--').split('\x1e').map(one => one.trim()).filter(Boolean).map(one => one.split('\x1f'));
  const faults = commits.flatMap(([hash, parents, author, committer, subject, body]) => {
    const wrong = [];
    // Git and GitHub write the subject of a merge and of a revert, and a squash gets the pull request's number behind it.
    const isWritten = !parents.includes(' ') && !subject.startsWith('Revert "');
    const own = subject.replace(/ \(#\d+\)$/, '');
    if (isWritten && !new RegExp(`^(?:${TYPES.join('|')})(?:\\([^()]+\\))?!?: \\S`).test(own)) wrong.push(`begins with no type, as "fix(scope): …" does (${TYPES.join(', ')})`);
    if (isWritten && [...own].length > SUBJECT) wrong.push(`has a subject of ${[...own].length} characters, over ${SUBJECT}`);
    for (const [form, words] of ATTRIBUTION) if (form.test(body)) wrong.push(words);
    if (AI_PERSON.test(author) || AI_PERSON.test(committer)) wrong.push('has an AI as author or committer');
    return wrong.map(words => `${hash} "${subject}" ${words}`);
  });
  return { faults, saw: `${commits.length} commits, ${start === null ? 'every one there is' : `since ${start.slice(0, 7)}`}` };
}

/** Without Claude Code a part that somebody asked for has failed: an end with 0 would read as checked. */
const needsClaude = isWhole => (isWhole || process.env.CI ? { faults: ['Claude Code is not installed: `claude`, or the program that CLAUDE names'] } : { faults: [], left: 'Claude Code is not installed' });
const outcome = ({ code, said }) => ({ faults: code === 0 ? [] : [said.trim() || `ended with ${code}`] });
const validate = async ({ isWhole }) => (hasClaude() ? withHome(async env => outcome(await run(CLAUDE, ['plugin', 'validate', PLUGIN], { limit: 60, env }))) : needsClaude(isWhole));

async function types() {
  const ran = await run(process.execPath, ['scripts/test-mod.mjs', '--types', '--limit', '100'], { limit: 120 });
  return ran.code === 3 ? { faults: [], left: ran.said.trim().replace('test-mod: ', '') } : outcome(ran);
}

/** The files that differ from the main branch as GitHub has it, or null where nothing tells. */
function changedFiles() {
  const base = gitSays('merge-base', 'refs/remotes/origin/main', 'HEAD');
  return base === null ? null : new Set([...lines(git('diff', '--name-only', base)), ...lines(git('ls-files', '--others', '--exclude-standard'))]);
}
async function tests({ isWhole }) {
  const all = tracked('tests').filter(rel => rel.endsWith('.test.mjs'));
  const changed = isWhole ? null : changedFiles();
  const left = all.filter(rel => changed !== null && SLOW[rel] !== undefined && !SLOW[rel].some(one => changed.has(one)));
  const ran = await run(process.execPath, ['--test', '--test-reporter=spec', ...all.filter(rel => !left.includes(rel))], { limit: 300 });
  const count = /^\D*tests (\d+)$/m.exec(ran.said)?.[1];
  // Of a red run only what failed: Node says it again at the end.
  const end = ran.said.indexOf('failing tests:');
  return { ...outcome({ ...ran, said: end < 0 ? ran.said : ran.said.slice(end) }), saw: `${count ?? 'no'} tests`, ...(left.length === 0 ? {} : { left: `${left.join(' and ')}: nothing they test has changed` }) };
}

/** The seconds that all second tries have together. */
const SECOND_TRIES = 300;
/** The titles that go into one command, for the longest have 260 characters and Windows takes 32,000 in all. */
const TITLES = 40;
const ranIn = said => Number(/^Ran (\d+) tests?\b/m.exec(said)?.[1] ?? 0);
/**
 * The tests of a red run of test-mod.mjs, each { file, title, ms }, when all that failed there ran past their time and
 * nothing else is wrong; null where a failure is of another kind, or the run did not reach its end with all its tests.
 */
function lateIn(said) {
  if (/^test-mod: |^ended after its limit/m.test(said) || ranIn(said) === 0) return null;
  const late = [];
  let file;
  const all = said.split(/\r?\n/);
  for (const [index, line] of all.entries()) {
    file = /^\S.*?([^\\/]+\.test\.tsx?):$/.exec(line)?.[1] ?? file;
    const [, title, ms] = /^\(fail\) (.*) \[([\d.]+)ms\]$/.exec(line) ?? [];
    if (title === undefined) continue;
    // By its time too: a test can throw the same words.
    const limit = /^ +Error: timed out after (\d+) ms$/.exec(all[index + 1] ?? '')?.[1];
    if (file === undefined || limit === undefined || Number(ms) < Number(limit)) return null;
    late.push({ file, title, ms: Number(ms) });
  }
  return late.length > 0 && late.length === Number(/^ *(\d+) fail$/m.exec(said)?.[1]) ? late : null;
}
/** Runs each file's late tests once more, one file after another with nothing beside them, under the limits they had. */
async function tryAgain(late) {
  const end = Date.now() + SECOND_TRIES * 1000;
  const faults = [], notes = [];
  const files = [...new Set(late.map(one => one.file))].map(file => late.filter(one => one.file === file));
  const turns = files.flatMap(tests => Array.from({ length: Math.ceil(tests.length / TITLES) }, (_, k) => tests.slice(k * TITLES, (k + 1) * TITLES)));
  let isOver = false;
  for (const tests of turns) {
    // It ends by its own limit, and has some seconds then to end what it started.
    const limit = Math.floor((end - Date.now()) / 1000) - 20;
    isOver ||= limit < 1;
    const topic = tests[0].file.replace(/^register\.|\.test\.tsx?$/g, '');
    const { code, said } = isOver ? { code: 1, said: '' } : await run(process.execPath, ['scripts/test-mod.mjs', '--files', topic, ...tests.map(one => `--only=${one.title}`), '--limit', String(limit)], { limit: limit + 20 });
    isOver ||= code === 124;
    const isGreen = code === 0 && ranIn(said) >= tests.length;
    if (!isGreen) faults.push(`the second try of ${tests[0].file}: ${said.trim() || (isOver ? 'it did not come' : `ended with ${code}`)}`);
    for (const { file, title, ms } of tests) {
      const then = said.split(/\r?\n/).find(line => line.startsWith(`(pass) ${title} [`))?.slice(`(pass) ${title} [`.length);
      notes.push(`${file}: ${title}: ${Math.round(ms)} ms, ${then === undefined ? 'and not green on the second try' : `on the second try ${Math.round(parseFloat(then))} ms`}`);
    }
  }
  if (isOver) faults.push(`the second tries have ${SECOND_TRIES} s together, and that was not enough`);
  return { faults, notes };
}
async function cockpit({ isWhole }) {
  if (!hasClaude()) return needsClaude(isWhole);
  // The kit runs a shard's files side by side, so a machine with few processors gets fewer shards, of the same tests.
  const count = availableParallelism() >= 24 ? 6 : 3;
  const ran = await Promise.all(Array.from({ length: count }, (_, k) => run(process.execPath, ['scripts/test-mod.mjs', '--shard', `${k + 1}/${count}`], { limit: 380 })));
  const saw = `${ran.reduce((sum, { said }) => sum + ranIn(said), 0)} tests`;
  const warnings = ran.flatMap(({ said }) => said.match(/^::warning::.*$/gm) ?? []);
  // The kit gives a test five seconds of the clock, and on a machine with other work a good one can run past them.
  const late = ran.filter(({ code }) => code !== 0).map(({ said }) => lateIn(said));
  if (late.length === 0 || late.includes(null)) return { faults: ran.flatMap(one => outcome(one).faults), saw, warnings };
  return { ...await tryAgain(late.flat()), saw: `${saw}, ${late.flat().length} on a second try`, warnings };
}

const PARTS = { manifests, pages, messages, validate, types, tests, cockpit };

// ---- After a release ----

/** Installs dforge in both apps as people do, each in an empty home, and looks at what came. */
async function installed({ marketplace, version }) {
  const wanted = (version ?? JSON.parse(read(`${PLUGIN}/.claude-plugin/plugin.json`)).version).replace(/^\D+/, '');
  if (/^[\w.-]+\/[\w.-]+$/.test(marketplace) && !existsSync(marketplace)) {
    const { status } = await fetch(`https://github.com/${marketplace}`, { method: 'HEAD', signal: AbortSignal.timeout(20_000) });
    if (status !== 200) return { faults: [], left: `the marketplace ${marketplace} is not published yet (GitHub answers ${status})` };
  }
  const id = `dforge@${MARKETPLACE}`;
  const apps = [
    ['Claude Code', CLAUDE, [['marketplace', 'add', marketplace], ['install', id]], '.claude'],
    ['Codex', process.env.CODEX || 'codex', [['marketplace', 'add', marketplace], ['add', id]], '.codex'],
  ];
  const each = await Promise.all(apps.map(([name, program, steps, folder]) => withHome(async (env, home) => {
    for (const step of steps) {
      const { code, said } = await run(program, ['plugin', ...step], { limit: 120, env });
      if (code !== 0) return [`${name}: plugin ${step.join(' ')}: ${said.trim() || `ended with ${code}`}`];
    }
    const cache = join(home, folder, 'plugins/cache', MARKETPLACE, 'dforge');
    const found = existsSync(cache) ? readdirSync(cache) : [];
    if (!found.includes(wanted)) return [`${name} installed ${found.join(', ') || 'nothing'}, and ${wanted} was released`];
    const files = readdirSync(join(cache, wanted), { recursive: true }).map(one => String(one).replaceAll('\\', '/'));
    const missing = ['skills/using-dforge/SKILL.md', 'hooks/cockpit/register.tsx', 'hooks/codex/hooks.json'].filter(one => !files.includes(one));
    const extra = files.filter(one => /\.(?:test|fixture)\b/.test(one));
    return [...missing.map(one => `${name}: ${one} did not come`), ...extra.map(one => `${name}: ${one} came, and is a test's`)];
  })));
  const faults = each.flat();
  return { faults, ...(faults.length === 0 ? { saw: `dforge ${wanted} in both apps` } : {}) };
}

// ---- What was asked ----

function fail(words) {
  console.error(`check: ${words}`);
  process.exit(2);
}
let asked;
try {
  asked = parseArgs({ allowPositionals: true, options: { all: { type: 'boolean', default: false }, since: { type: 'string' }, installed: { type: 'boolean', default: false }, marketplace: { type: 'string', default: `${MARKETPLACE}/marketplace` }, version: { type: 'string' } } });
} catch (error) { fail(error.message); }
const { values: { all, since, installed: isInstalled, marketplace, version }, positionals } = asked;
const unknown = positionals.filter(one => !Object.hasOwn(PARTS, one));
if (unknown.length > 0) fail(`no part is called ${unknown.join(', ')}: ${Object.keys(PARTS).join(', ')}`);
if (isInstalled && (all || positionals.length > 0)) fail('--installed is a check of its own');

const isWhole = all || positionals.length > 0;
const names = positionals.length > 0 ? positionals : Object.keys(PARTS).filter(one => all || one !== 'cockpit');
const work = isInstalled ? [['installed', () => installed({ marketplace, version })]] : names.map(name => [name, () => PARTS[name]({ since, isWhole })]);
const doPart = async ([name, does]) => {
  const started = Date.now();
  const result = await Promise.resolve().then(does).catch(error => ({ faults: [error.stack ?? String(error)] }));
  const seconds = Math.round((Date.now() - started) / 1000);
  const [isLeft, isBad] = [result.left !== undefined && result.saw === undefined, result.faults.length > 0];
  if (isBad) console.log(`${name}: FAILED${result.saw === undefined ? '' : `, ${result.saw}`}\n${result.faults.map(one => `  ${one.replace(/\n/g, '\n  ')}`).join('\n')}`);
  else if (!isLeft) console.log(`${name}: ok${result.saw === undefined ? '' : `, ${result.saw}`}${seconds > 1 ? `, ${seconds} s` : ''}`);
  for (const one of result.notes ?? []) console.log(`  ${one}`);
  for (const one of result.warnings ?? []) console.log(one);
  return { name, isBad, left: result.left };
};
// Side by side, but the cockpit's tests after the rest: its kit gives a test five seconds of the clock, however busy the processor is.
const results = [
  ...await Promise.all(work.filter(([name]) => name !== 'cockpit').map(doPart)),
  ...await Promise.all(work.filter(([name]) => name === 'cockpit').map(doPart)),
];
const left = [...results.filter(one => one.left !== undefined).map(one => `${one.name}: ${one.left}`), ...(isWhole || isInstalled ? [] : ["cockpit: its own tests: those you touched by node scripts/test-mod.mjs --files <topic>[,<topic>…]; all of them run in CI on a pull request, and before main without one by node scripts/check.mjs --all"])];
for (const one of left) console.log(`${process.env.CI ? '::notice::' : ''}not checked: ${one}`);
const bad = results.filter(one => one.isBad).map(one => one.name);
if (bad.length > 0) console.log(`Failed: ${bad.join(', ')}`);
process.exitCode = bad.length > 0 ? 1 : 0;
