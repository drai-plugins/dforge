// dforge is skills, prompts and agents, plus the cockpit mod for Claude Code: these checks hold what a program reads of
// the texts, names, links, sizes, templates and commands, and keep the mod in its folders. A rule that only a sentence
// carries stands in docs/constraints/dforge.md with a few of its words, so that a rewording turns nothing else red.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const PLUGIN = fileURLToPath(new URL('../../plugins/dforge/', import.meta.url));
// The game studio skills, which come from game-development-studio, each with its references.
const GAME = {
  'game-visual-debugging': ['capture-workflow.md'],
  'game-performance-optimization': ['optimization-loop.md'],
  'game-asset-production': ['commands.md', 'prepare.md'],
  'game-asset-vendoring': ['commands.md'],
  'game-development-studio': ['routes.md'],
};
const SKILLS = ['using-dforge', 'brainstorming', 'planning', 'ui', 'verifying', 'handoff', 'debugging', ...Object.keys(GAME)];
const AGENTS = ['judge-opus', 'judge-opus-xhigh', 'judge-fable', 'judge-sonnet-high'];
const LIMIT = 6000;
// The reference files are short as well, in bytes: the two that hold the rules of the folder, the branch and the worktree get more.
test('where no agent can run, the report has its Reviewed line all the same, in one form that lands nothing by itself (E3.11)', () => {
  const read = name => fs.readFileSync(new URL(`../../plugins/dforge/skills/${name}`, import.meta.url), 'utf8').replace(/\s+/g, ' ');
  const line = '`**Reviewed:** nobody, self-reviewed: no agent could run`';
  assert.ok(read('planning/no-agents.md').includes(line));
  assert.ok(read('verifying/report-template.md').includes('`**Reviewed:** nobody, <why>`'));
});

const REFERENCE_LIMITS = { 'verifying/landing-elsewhere.md': 3000, 'handoff/away.md': 3000, 'handoff/elsewhere.md': 2500, 'handoff/auto-run.md': LIMIT, 'handoff/codex-run.md': 3500, 'handoff/deferred.md': LIMIT, 'handoff/note.md': 4000, 'handoff/reconcile.md': 3000, 'planning/background.md': 3000, 'planning/no-agents.md': 3000, 'planning/panel.md': 4000, 'planning/parts.md': 4000, 'planning/plan-template.md': LIMIT, 'planning/worktree.md': LIMIT, 'using-dforge/branch-name.md': 4000, 'using-dforge/commands.md': 3000, 'using-dforge/contract.md': 3000, 'using-dforge/parallel.md': 3000, 'using-dforge/try-it.md': 3000, 'using-dforge/work-folder.md': LIMIT, 'verifying/clean-merge.md': 2000, 'verifying/landing.md': LIMIT, 'verifying/reviewer.md': 4000 };

const read = (rel) => fs.readFileSync(path.join(PLUGIN, rel), 'utf8');
function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? files(full) : [full];
  });
}
function frontmatter(text) {
  const block = /^---\n([\s\S]*?)\n---\n/.exec(text);
  assert.ok(block, 'starts with a frontmatter block');
  return Object.fromEntries(block[1].split('\n').map(line => [line.slice(0, line.indexOf(':')), line.slice(line.indexOf(':') + 1).trim().replace(/^"|"$/g, '')]));
}
const markdown = files(PLUGIN).filter(file => file.endsWith('.md'));
// The plugin's files as git sees them, tracked or new: a --plugin-dir load
// lays gitignored type declarations beside the mod, which are not the plugin's.
const own = () => execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '--', '.'], { cwd: PLUGIN, encoding: 'utf8', timeout: 30_000 })
  .split('\n').filter(Boolean).filter(rel => fs.existsSync(path.join(PLUGIN, rel)));
// Commands the cockpit mod answers, which a text may name beside the skills and agents.
const COMMANDS = ['cockpit'];

test('the plugin ships its skills, each small and named in its frontmatter', () => {
  assert.deepEqual(fs.readdirSync(path.join(PLUGIN, 'skills')).sort(), [...SKILLS].sort());
  for (const name of SKILLS) {
    const text = read(`skills/${name}/SKILL.md`);
    assert.ok(Buffer.byteLength(text) <= LIMIT, `${name}: ${Buffer.byteLength(text)} bytes, over ${LIMIT}`);
    const fields = frontmatter(text);
    assert.equal(fields.name, name);
    assert.ok(fields.description.startsWith('Use when') || fields.description.startsWith('Use before'), `${name}: the description says when to use it`);
  }
});

test('the reference files stay short', () => {
  for (const [name, limit] of Object.entries(REFERENCE_LIMITS)) {
    const size = Buffer.byteLength(read(`skills/${name}`));
    assert.ok(size <= limit, `${name}: ${size} bytes, over ${limit}`);
  }
});

test('the plugin holds no script or settings: Markdown, its manifests, the cockpit mod in hooks/, types/ and its command, and in hooks/ the Codex hooks and the program for heavy runs', () => {
  // Nor a plugin.json at its root, which other hosts read: with one there Codex 0.179.0 offers none of the hooks for trust.
  const kinds = own()
    .filter(rel => !rel.endsWith('.md') && rel !== '.claude-plugin/plugin.json' && rel !== '.codex-plugin/plugin.json' && !rel.startsWith('LICENSES/'))
    .filter(rel => !rel.startsWith('hooks/') && !rel.startsWith('types/'));
  assert.deepEqual(kinds, []);
  assert.deepEqual([...new Set(own().filter(rel => rel.startsWith('hooks/')).map(rel => rel.split('/')[1]))].sort(), ['cockpit', 'codex', 'heavy.mjs', 'hooks.json']);
  const extraMarkdown = own().filter(rel => rel.endsWith('.md') && !/^(skills|agents|LICENSES)\//.test(rel) && rel !== 'README.md');
  assert.deepEqual(extraMarkdown, COMMANDS.filter(name => fs.existsSync(path.join(PLUGIN, `commands/${name}.md`))).map(name => `commands/${name}.md`));
});

test('the mod reaches Claude Code only: Codex loads the skills and its own run hooks', () => {
  const codex = JSON.parse(read('.codex-plugin/plugin.json'));
  assert.equal(codex.skills, './skills/');
  assert.equal(codex.hooks, './hooks/codex/hooks.json');
  assert.deepEqual(Object.keys(JSON.parse(read('hooks/codex/hooks.json')).hooks).sort(), ['Interrupt', 'SessionStart', 'Stop', 'UserPromptSubmit']);
  assert.deepEqual(JSON.parse(read('hooks/hooks.json')).modules, ['./cockpit/register.tsx']);
});

// A skill or an agent says what to do, never by which tool: that is what lets another host take the skills as they are.
// A real tool name belongs into the line that the cockpit adds on Claude Code. Only names that no sentence uses as a word.
const HOST_TOOLS = {
  'Claude Code': ['AskUserQuestion', 'TodoWrite', 'TaskCreate', 'TaskUpdate', 'TaskList', 'TaskGet', 'TaskOutput', 'TaskStop', 'EnterWorktree', 'ExitWorktree', 'EnterPlanMode', 'ExitPlanMode', 'SendMessage', 'ScheduleWakeup', 'ToolSearch', 'WebFetch', 'WebSearch', 'NotebookEdit', 'BashOutput', 'KillShell', 'subagent_type', 'run_in_background'],
  Codex: ['spawn_agent', 'send_input', 'wait_agent', 'close_agent', 'followup_task', 'list_agents', 'interrupt_agent', 'update_plan', 'request_user_input', 'apply_patch', 'exec_command', 'write_stdin', 'view_image'],
  Antigravity: ['invoke_subagent', 'define_subagent', 'manage_subagents', 'manage_task', 'notify_user', 'ask_question', 'view_file', 'write_to_file', 'replace_file_content', 'multi_replace_file_content', 'grep_search', 'run_command', 'search_web', 'read_url_content'],
  Copilot: ['store_memory', 'report_intent', 'ask_user', 'read_agent', 'write_agent', 'str_replace_editor', 'read_bash', 'stop_bash', 'write_bash', 'web_fetch', 'web_search'],
};
const TOOL_OF_A_HOST = new RegExp(`\\b(?:${Object.values(HOST_TOOLS).flat().join('|')})\\b|\\b(?:Agent|Task|Skill|Bash|Read|Edit|Write|Monitor|PowerShell|Glob|Grep) tool\\b`, 'g');
const toolsIn = text => [...text.replace(/^---\n[\s\S]*?\n---\n/, '').matchAll(TOOL_OF_A_HOST)].map(match => match[0]);

test('no skill and no agent names a tool of one host', () => {
  assert.deepEqual(toolsIn('---\ntools: Read\n---\nAsk with AskUserQuestion, or the Skill tool. In Codex: `spawn_agent`. Monitor the run, read on.'), ['AskUserQuestion', 'Skill tool', 'spawn_agent']);
  // By its place in the plugin: the checkout itself may lie in a folder named skills.
  const placed = markdown.map(file => [path.relative(PLUGIN, file).replaceAll('\\', '/'), file]).filter(([rel]) => /^(?:skills|agents)\//.test(rel));
  assert.ok(placed.length > SKILLS.length);
  const named = placed.flatMap(([rel, file]) => toolsIn(fs.readFileSync(file, 'utf8')).map(tool => `${rel}: ${tool}`));
  assert.deepEqual(named, [], 'say what to do, as "the host\'s question dialog"');
});

test('every relative link in the plugin resolves', () => {
  for (const file of markdown) {
    for (const [, target] of fs.readFileSync(file, 'utf8').matchAll(/\]\(([^)#\s]+)(?:#[^)]*)?\)/g)) {
      if (/^[a-z]+:/.test(target)) continue;
      assert.ok(fs.existsSync(path.resolve(path.dirname(file), target)), `${path.relative(PLUGIN, file)} links ${target}`);
    }
  }
});

test('every skill and agent a text names exists', () => {
  assert.deepEqual(fs.readdirSync(path.join(PLUGIN, 'agents')).sort(), AGENTS.map(name => `${name}.md`).sort());
  for (const file of markdown) {
    const text = fs.readFileSync(file, 'utf8');
    for (const [, name] of text.matchAll(/dforge:([a-z][a-z-]*)/g)) {
      assert.ok(SKILLS.includes(name) || AGENTS.includes(name) || COMMANDS.includes(name), `${path.relative(PLUGIN, file)} names dforge:${name}`);
    }
  }
  for (const name of AGENTS) {
    const fields = frontmatter(read(`agents/${name}.md`));
    assert.equal(fields.name, name);
    // By its family alone: a new generation comes in by itself (H3.16).
    assert.match(fields.model, /^(?:fable|opus|sonnet|haiku)$/, name);
    assert.ok(fields.effort, `${name}: effort`);
    assert.deepEqual(fields.tools.split(', ').sort(), ['Bash', 'Glob', 'Grep', 'Read'], name);
    assert.ok(!/\b(Edit|Write|NotebookEdit)\b/.test(fields.tools), `${name}: a reviewer cannot edit`);
  }
});

test('the planning skill names each lens panel.md defines, and the panel has a judge', () => {
  const lenses = [...read('skills/planning/panel.md').matchAll(/^## ([a-z]+)\s*$/gm)].map(match => match[1]);
  assert.deepEqual(lenses, ['requirements', 'design', 'feasibility', 'verification', 'risk', 'ui']);
  assert.match(read('skills/planning/panel.md'), /^## The judge$/m);
  const skill = read('skills/planning/SKILL.md');
  for (const lens of lenses) assert.ok(skill.includes(`\`${lens}\``), `planning names the ${lens} lens`);
  assert.match(flatText('skills/planning/SKILL.md'), /Then one judge \(`dforge:judge-opus`\)/, 'its findings go to a judge before anything is fixed');
});

test('the plan template carries what the four steps read', () => {
  const template = read('skills/planning/plan-template.md');
  for (const part of ['## Asked', '**Panel:**', '**Approved:**', '## Design decisions', '## Decisions for the owner', '## Phases', '## Sessions', '## Acceptance', '## Gates', '## UI', '## Log']) {
    assert.ok(template.includes(part), part);
  }
});

test('the template names the two forms of "## Sessions" the cockpit reads, and the feasibility lens checks them', () => {
  const sessions = read('skills/planning/plan-template.md').split('## Sessions')[1].split('\n## ')[0];
  assert.match(sessions, /^Session 1: phases 1-2 · Session 2: phase 3 · Session 3: Verify — each ends with a handoff note$/m);
  assert.match(sessions, /the cockpit reads (this|that) line or a `\| Session \| Phases \|` table/);
  const feasibility = read('skills/planning/panel.md').split('## feasibility')[1].split('\n## ')[0];
  assert.match(feasibility, /`## Sessions`/);
  assert.match(feasibility, /`\| Session \| Phases \|` table/);
});

test('the verification report gives every asked item one of the three rows the skill names', () => {
  const rows = ['done and checked', 'not verified', 'gap'];
  const skill = read('skills/verifying/SKILL.md').toLowerCase();
  const report = read('skills/verifying/report-template.md').toLowerCase();
  for (const row of rows) {
    assert.ok(skill.includes(row), `verifying names "${row}"`);
    assert.ok(report.includes(`| ${row} |`), `the report template has a "${row}" row`);
  }
});

const flatText = rel => read(rel).replace(/\s+/g, ' ');
const contract = () => flatText('skills/using-dforge/contract.md');

// A folder with these files, gone with the test.
function toy(t, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dforge-skills-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.join(dir, path.dirname(name)), { recursive: true });
    fs.writeFileSync(path.join(dir, name), text);
  }
  return dir;
}

// What a skill has a session type goes to the host's shell, whichever that is: the lines it prints in each one here.
function inEachShell(command, cwd) {
  const powershell = ['-NoProfile', '-NonInteractive', '-Command'];
  return [[process.env.DR_TEST_BASH ?? 'bash', '-c'], ['sh', '-c'], ['pwsh', ...powershell], ['powershell', ...powershell]].flatMap(([shell, ...args]) => {
    const { error, stdout, stderr } = spawnSync(shell, [...args, command], { cwd, encoding: 'utf8', timeout: 30_000 });
    return error?.code === 'ENOENT' ? [] : [{ lines: stdout.split(/\r?\n/).filter(Boolean).sort(), said: `${shell}: ${stderr}` }];
  });
}

// ---- Brainstorming ----

test('brainstorming is one short file of five steps', () => {
  assert.deepEqual(files(path.join(PLUGIN, 'skills/brainstorming')).map(file => path.basename(file)), ['SKILL.md']);
  const text = read('skills/brainstorming/SKILL.md');
  assert.match(frontmatter(text).description, /^Use when the owner has an idea, a concern or a question about what to build, before the asks are settled - /);
  assert.deepEqual([...text.split('## The design file')[0].matchAll(/^(\d)\. /gm)].map(match => match[1]), ['1', '2', '3', '4', '5']);
});

// ---- What a talk and its plan share ----

test('contract: both skills link it first, and both files have the asks in the one shape the cockpit reads', async () => {
  const { parsePlan, promptForm } = await import('../../plugins/dforge/hooks/cockpit/model.mjs');
  const { problemsOf } = await import('../../plugins/dforge/hooks/cockpit/check.mjs');
  const link = '[contract.md](../using-dforge/contract.md)';
  inOrder(flatText('skills/brainstorming/SKILL.md'), [`First read ${link}`, '1. **Look first**']);
  inOrder(flatText('skills/planning/SKILL.md').split('## 1. Read first')[1], [`First ${link}`, 'look for a `plan.md`', '## 2. Write the plan']);
  for (const text of [fenced('skills/brainstorming/SKILL.md', '# '), read('skills/planning/plan-template.md')]) assert.match(text, /\n## Asked\n\n1\. <item, in the owner's words/);
  assert.deepEqual(parsePlan(read('skills/planning/plan-template.md')).askNumbers, [1, 2]);
  assert.deepEqual(problemsOf('design', fenced('skills/brainstorming/SKILL.md', '# ')), []);
  const dropped = /`(~~2\. [^`]+)`/.exec(read('skills/using-dforge/contract.md').replace(/\s+/g, ' '))[1];
  assert.deepEqual(parsePlan(`# a\n\n## Asked\n\n1. b\n${dropped}\n3. c\n5. d\n`).askNumbers, [1, 3, 5]);
  // The talk's last line is one that the cockpit can send.
  const lines = [...contract().split('## Where the talk ends')[1].matchAll(/`(Plan [^`]+)`/g)].map(match => match[1].replace("<the design's path>", 'docs/dforge/work/2026-05-02-0930-export/design.md'));
  assert.equal(lines.length, 2);
  for (const text of lines) assert.deepEqual(promptForm({ text, isCode: true }, 'D:/work/shop'), { kind: 'plan', path: 'docs/dforge/work/2026-05-02-0930-export/design.md' }, text);
});

// Told to search, real planners wrote "nothing left" over an open finding they had not looked for: the command stands there, and prints it.
// `grep --include={…}` printed nothing in dash, which reads as "nothing left" too, and PowerShell stopped at the braces.
test('contract: its look prints what is open from before, in every shell, also where Git ignores the folder', t => {
  const [, look] = /skips what Git ignores: `([^`]+)`/.exec(contract());
  const open = ['one/deferred.md', 'one/design.md', 'two/verify.md'].map(name => `docs/dforge/work/${name}`);
  const dir = toy(t, { '.gitignore': 'docs/dforge/\n', ...Object.fromEntries([...open, 'docs/dforge/work/two/plan.md'].map(name => [name, '# a\n\n- src/export.js\n'])) });
  execFileSync('git', ['init', '-q'], { cwd: dir, timeout: 30_000 });
  for (const { lines, said } of inEachShell(look.replace('<them>', 'import|export'), dir)) assert.deepEqual(lines, open.map(name => `${name}:3:- src/export.js`), said);
});

test('planning: what a plan puts off is an item in the form the cockpit reads', async () => {
  const { KINDS, parseItems } = await import('../../plugins/dforge/hooks/cockpit/deferred.mjs');
  // What is put off goes where the next planning looks. Real sessions read the kind's name alone and wrote an item that the cockpit cannot read, or filled in a line of the template and wrote no file: the form stands whole, in the steps, behind the status that each of them sets.
  const later = /set its design's `\*\*Status:\*\*`, `planned — plan\.md`, and write what only waits, [^:]*`deferred\.md` beside the plan: `(## 1\. [^`]+)`, under it `([^`]+)`, `([^`]+)` and `([^`]+)`/.exec(flatText('skills/planning/SKILL.md')).slice(1);
  const [item] = parseItems(later.join('\n'));
  assert.ok(KINDS.includes(item.kind));
  assert.deepEqual([item.kind, item.affects, item.why], ['later', { phases: [], asks: [] }, '<why>']);
});

// ---- Checks and gates ----

// The program reaches a session by words alone, the mark in the plan, the clause in Verify, the lines in commands.md.
test("a gate that runs behind the phases: the mark is no part of its name, nor makes it one that CI runs, and the page's line keeps the exit code", async () => {
  const { parsePlan } = await import('../../plugins/dforge/hooks/cockpit/model.mjs');
  const mark = /`(, behind phases 4-9, on CI)` \(or `(in its own checkout)`\)/.exec(read('skills/planning/plan-template.md'));
  for (const tail of [mark[1], mark[1].replace('on CI', mark[2])]) assert.deepEqual(parsePlan(`# a\n\n## Gates\n\n- Guards: \`bash guards.sh\` — budget 420 s${tail}\n`).gates, [{ name: 'Guards', isCi: false, isBehind: true }], tail);
  // A command whose last step writes the file would end well whatever the check said.
  const line = /`(f=[^`]+)`/.exec(read('skills/using-dforge/behind.md'))[1];
  assert.match(line, /<command> > \$f 2>&1; c=\$\?; .+; exit \$c$/);
});
test('a heavy gate waits its turn: the plan marks it, and commands.md has the lines and what the program says', async () => {
  const { parsePlan } = await import('../../plugins/dforge/hooks/cockpit/model.mjs');
  // The plan carries the way with the mark: a session that closes the last part of a design runs its Gates and reads no Verify.
  const mark = /^- <name>: `<command>` — budget <seconds> s<, (`heavy` \(dforge:using-dforge's commands\.md\)) when it fills the machine or measures time>$/m.exec(read('skills/planning/plan-template.md'))[1];
  assert.deepEqual(parsePlan(`# a\n\n## Gates\n\n- Browser flows: \`npm run e2e\` — budget 900 s, ${mark}\n`).gates, [{ name: 'Browser flows', isCi: false }], 'the mark is no part of the name that the report repeats');
  const part = flatText('skills/using-dforge/commands.md').split('## A heavy one')[1].split(' ## ')[0];
  const lines = [...part.matchAll(/- (\w+): `node '<this folder>\/([^']+)' '<command>' ([^`]+)`/g)];
  assert.deepEqual(lines.map(([, shell, , behind]) => [shell, behind]), [['bash', '> <file> 2>&1'], ['PowerShell', '*> <file>']]);
  for (const [, , rel] of lines) assert.equal(path.join(PLUGIN, 'skills/using-dforge', rel), path.join(PLUGIN, 'hooks/heavy.mjs'));
  // Told of the wait in other words than the program's own, a session takes it for a hang and starts another.
  const program = read('hooks/heavy.mjs');
  for (const [told, said] of [['`waits for the run in <folder>, since 14:02`', '`the run in ${said.folder}, since ${'], ['it `starts`', "say('starts')"], ['`runs beside`', 'runs beside ${'], ['may wait 15 minutes', 'DFORGE_HEAVY_WAIT ?? 15'], ['the command has 45 minutes from there (`--limit <minutes>`', "'--limit' ? Number(args.splice(0, 2)[1]) : 45"]]) {
    assert.ok(part.includes(told), told);
    assert.ok(program.includes(said), said);
  }
});

// The host reads no file over 1 MiB; register.tsx was near it before it was taken apart.
test('no file of the cockpit comes near the megabyte that the host reads at most', () => {
  const heavy = files(path.join(PLUGIN, 'hooks/cockpit')).map(file => [path.basename(file), Math.round(fs.statSync(file).size / 1024)]).filter(([, kilobytes]) => kilobytes > 700);
  assert.deepEqual(heavy, []);
});

// ---- Judging ----

test('each judge knows the file of its instructions itself', () => {
  // The host fills the variable in when it loads an agent (tried on Claude Code 2.1.355), so a dispatch that names no file leaves nobody without an order.
  const named = name => [...read(`agents/${name}.md`).matchAll(/`\$\{CLAUDE_PLUGIN_ROOT\}\/([^`]+)`/g)].map(match => match[1]);
  for (const name of ['judge-fable', 'judge-opus', 'judge-opus-xhigh']) assert.deepEqual(named(name), ['skills/planning/panel.md', 'skills/verifying/reviewer.md'], name);
  assert.deepEqual(named('judge-sonnet-high'), ['skills/verifying/reviewer.md']);
  for (const rel of AGENTS.flatMap(named)) assert.ok(fs.existsSync(path.join(PLUGIN, rel)), rel);
});

// ---- Worktrees ----

test('planning asks where to build in the words the cockpit hears, and links the steps', () => {
  assert.ok(flatText('skills/planning/SKILL.md').split('## 5. ')[1].includes('[start.md](start.md)'));
  const start = flatText('skills/planning/start.md');
  for (const part of ['Header `Where`', "`Where should <the plan's path> be built?`", '`This checkout`', '`New branch`', '`New worktree`', '[worktree.md](worktree.md)', 'Header `Landing`', '`How should its branch land after the report?`', '`keep`', '`merge`', '`pull request`']) assert.ok(start.includes(part), part);
});

// `diff` is another command in PowerShell: with `-r` it opened no file and said the same of equal folders as of others, and the worktree's files went over what was newer here.
test('before anything is copied over it, a file that changed here is told from one only here or only there, in every shell', t => {
  const [, compare] = /In order: - `([^`]+)` the plan's folder here with the worktree's/.exec(flatText('skills/planning/worktree.md'));
  const dir = toy(t, { 'here/plan.md': 'the same\n', 'here/design.md': 'talked on\n', 'here/feedback.md': 'new\n', 'there/plan.md': 'the same\n', 'there/design.md': 'as it was\n', 'there/evidence/gate.txt': 'green\n' });
  for (const { lines, said } of inEachShell(`${compare} here there`, dir)) assert.deepEqual(lines, ['A\tthere/evidence/gate.txt', 'D\there/feedback.md', 'M\there/design.md'], said);
});

// A merge with no conflict left a README wrong that no diff showed. By `HEAD^1...HEAD^2` the look found nothing after a second merge or one more commit.
test('after a merge the page finds each file that both sides changed, also after a second merge, one more commit and a move, in every shell (D3.497)', t => {
  const looks = [...read('skills/verifying/clean-merge.md').matchAll(/^- `(git diff [^`]+)`$/gm)].map(match => match[1]);
  assert.equal(looks.length, 2);
  const dir = toy(t, Object.fromEntries(['both.md', 'moved.md', 'ours.md', 'second.md', 'theirs.md'].map(name => [name, 'a\n\n\n\n\n\n\n\nz\n'])));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=a', '-c', 'user.email=a@example.com', ...args], { cwd: dir, encoding: 'utf8', timeout: 30_000 }).trim();
  const change = (from, to, ...names) => {
    for (const name of names) fs.writeFileSync(path.join(dir, name), fs.readFileSync(path.join(dir, name), 'utf8').replace(from, to));
    git('add', '-A');
    git('commit', '-qm', names.join(' '));
  };
  git('init', '-q', '-b', 'main');
  git('config', 'core.autocrlf', 'false');
  change('', '', 'both.md');
  git('switch', '-qc', 'part');
  fs.mkdirSync(path.join(dir, 'there'));
  git('mv', 'moved.md', 'there/moved.md');
  change('a', 'ours', 'both.md', 'ours.md', 'second.md');
  const old = git('rev-parse', 'HEAD');
  for (const names of [['both.md', 'moved.md', 'theirs.md'], ['second.md']]) {
    git('switch', '-q', 'main');
    change('z', 'theirs', ...names);
    git('switch', '-q', 'part');
    git('merge', '-q', '--no-edit', 'main');
  }
  // What is mended after the merge is no change of both sides.
  change('a', 'mended', 'theirs.md');
  const [theirs, ours] = looks.map(look => inEachShell(look.replace('<old>', old).replace('<merged>', 'main'), dir));
  assert.ok(theirs.length > 0);
  for (const [i, { lines, said }] of theirs.entries()) assert.deepEqual(lines.filter(name => ours[i].lines.includes(name)), ['both.md', 'moved.md', 'second.md'], said);
});

// The two places that merge a base have no room to spare: a cut that took the link left "as that page says" with no page.
test('each place that merges a base in leads to the page on what both sides changed (D3.497, D3.499)', () => {
  for (const rel of ['skills/verifying/landing.md', 'skills/planning/parts.md']) {
    const links = [...read(rel).matchAll(/\]\(([^)]*clean-merge\.md)\)/g)].map(match => path.join(path.dirname(rel), match[1]));
    assert.deepEqual(links, [path.join('skills', 'verifying', 'clean-merge.md')], rel);
  }
});

// Where first and alone, a line to start in the worktree, closed from the main checkout.
test('the prompt that closes a worktree\'s plan is one that the cockpit reads, for each landing', async () => {
  const { closeOf } = await import('../../plugins/dforge/hooks/cockpit/run.mjs');
  const closing = flatText('skills/planning/worktree.md').split('## Close it')[1];
  const form = /`(Close <the plan's absolute path in the worktree>: <landing>\.)`/.exec(closing)[1];
  assert.ok(flatText('skills/verifying/SKILL.md').includes(`claude '${form}'`));
  for (const landing of ['merge', 'pull request, before the push', 'pull request, merged']) {
    assert.ok(closing.includes(`\`${landing}\``), landing);
    assert.notEqual(closeOf(form.replace("<the plan's absolute path in the worktree>", 'D:/work/shop/docs/dforge/work/2026-05-02-0930-export/plan.md').replace('<landing>', landing)), null, landing);
  }
});

// With the cockpit Where offers Background, and the session ends with the line it gives.
test('Background is offered with the description that the cockpit gives', async () => {
  const { BACKGROUND_WHY } = await import('../../plugins/dforge/hooks/cockpit/run.mjs');
  assert.match(BACKGROUND_WHY, /with no more questions/);
  assert.ok(flatText('skills/planning/start.md').includes('`Background`'));
});

// A plan stops for the owner to try it.
const TRY_STOP = "- Stop: Try <what>, findings in <feedback.md's absolute path in the live plan's folder>: <what you do, where>; it works when <what you see>.";
// A real session logged the owner's new idea and wrote no design; the step itself now carries the design's form.
const TRY_AFTER = "- After: read feedback.md (none, or empty: nothing is wrong, and the phase is done); fix in this phase what fails an asked item of this plan; write anything else into a new folder's `design.md` with `**Follows:** <this plan's path>`, `**Status:** not planned` and the owner's words under `## Asked` (dforge:using-dforge's try-it.md); the files the trial wrote are the owner's.";
test('Try it: the phase has the same heading and steps in the template as in its rules', () => {
  const tryIt = read('skills/using-dforge/try-it.md');
  for (const text of [tryIt, read('skills/planning/plan-template.md')]) {
    assert.ok(text.includes('### Phase <n>: Try it — <what>') || text.includes('### Phase 2: Try it — <what>'), 'the heading');
    inOrder(text, [TRY_STOP, TRY_AFTER]);
  }
  assert.ok(tryIt.length <= 3000);
});

// ---- The auto run ----

test('an approved plan asks once how to build it, in the words the cockpit hears', () => {
  const skill = flatText('skills/planning/start.md');
  for (const part of ['header `Build`', '`Auto run`', '`This session`', '`New session`', "the plan's path"]) assert.ok(skill.includes(part), part);
});

test('a Build dialog that the cockpit sends back is asked again in its words, and the answer ends the turn on its note', () => {
  assert.ok(flatText('skills/planning/start.md').includes("`How should <the plan's path> be built?`"));
  assert.match(read('hooks/cockpit/run.mjs'), /Ask it again at once as below, with no word of it to the owner\./);
  const mod = files(path.join(PLUGIN, 'hooks/cockpit')).filter(file => file.endsWith('.tsx')).map(file => fs.readFileSync(file, 'utf8')).join('\n');
  for (const pick of ['starts this auto run once your turn ends', 'starts the new session once your turn ends']) assert.match(mod.slice(mod.indexOf(pick)).split('\n')[0], /End the turn now, in one line/, pick);
});

test('the two lines that a session of an auto run may end on stand in its rules', () => {
  const rules = flatText('skills/handoff/auto-run.md');
  for (const line of ['`Continue from <path to the note>: <the next step>.`', '`Auto run stopped: <reason>`']) assert.ok(rules.includes(line), line);
});

test('every handoff ends with one whole prompt, the one the cockpit reads', async () => {
  const skill = read('skills/handoff/SKILL.md');
  const part = /## End with the prompt\n([\s\S]*?)\n## /.exec(skill)[1];
  const example = /^`(Continue from .*)`$/m.exec(part)[1];
  const { handoffPrompt, hasPrompt } = await import('../../plugins/dforge/hooks/cockpit/run.mjs');
  const [, path, step] = /^Continue from (\S+): (.*)\.$/.exec(example);
  assert.equal(handoffPrompt(path, step), example, 'the example has the length and the form the cockpit gives it');
  assert.ok(hasPrompt(`Done.\n\n\`${example}\``, path));
  assert.match(path, /^[A-Z]:\/.*\/docs\/dforge\/work\/\d{4}-\d{2}-\d{2}-\d{4}-[a-z0-9-]+\/handoff\.md$/, 'the full path, in the folder of the piece');
});

test('the part of the handoff skill that the cockpit names for an absent owner is there', async () => {
  const { awayText } = await import('../../plugins/dforge/hooks/cockpit/agents.mjs');
  const part = /its part "([^"]+)"/.exec(awayText(0, true))[1];
  const skill = read('skills/handoff/SKILL.md');
  assert.ok(skill.includes(`\n### ${part}\n`), 'the part the cockpit names is there');
  assert.ok(skill.slice(skill.indexOf(`### ${part}`)).split('\n\n')[1].includes('[away.md](away.md)'));
});

test('a plan that waits for its approval ends with a question, outside code, so that it counts as asked', async () => {
  const { asksOwner } = await import('../../plugins/dforge/hooks/cockpit/agents.mjs');
  const question = /end it with the question "([^"]+)"/.exec(flatText('skills/planning/SKILL.md'))[1];
  assert.ok(asksOwner(question));
});

test('the cockpit reads what the skills write: a built phase is marked (done), the report is verify.md in the folder', () => {
  assert.match(read('skills/using-dforge/SKILL.md'), /\*\*Commit each phase\*\*[^\n]*\n?[^\n]*`\(done\)`/);
  assert.match(read('skills/planning/plan-template.md'), /## Phases\n\n<[^>\n]*`\(done\)`[^>\n]*>/);
  assert.match(read('skills/verifying/SKILL.md'), /Write the report next to the plan as `verify\.md`/);
});

test('the skills and the cockpit share one work folder and one handoff budget', async () => {
  const { WORK_FOLDER } = await import('../../plugins/dforge/hooks/cockpit/model.mjs');
  const planning = read('skills/planning/SKILL.md');
  const handoff = read('skills/handoff/SKILL.md');
  const using = read('skills/using-dforge/SKILL.md');
  assert.ok(planning.includes(`\`${WORK_FOLDER}/<`), `planning writes plans into ${WORK_FOLDER}/`);
  assert.ok(handoff.includes(`/${WORK_FOLDER}/2026-05-02-0930-export/handoff.md:`), `the handoff example sits in ${WORK_FOLDER}/`);
  for (const [name, text] of [['handoff', handoff], ['using-dforge', using]]) {
    const flat = text.replace(/\s+/g, ' ');
    assert.ok(flat.includes("past the handoff budget: half the window unless the cockpit's note names another"), `${name} names the budget`);
  }
});

// ---- User interfaces ----

// Codex draws a Markdown image of a local file in its reply, from 0.174 in the terminal too; where it cannot, the alt text alone is left.
test('a picture that the owner asks to see has the form that Codex draws, wherever one is made', () => {
  // Markdown takes the backslash before `.game-dev` for an escape and drops it, and a path with a space is no picture at all.
  for (const name of ['ui', 'game-visual-debugging', 'game-asset-production']) assert.match(flatText(`skills/${name}/SKILL.md`), /`!\[<what it shows>\]\(<its absolute path, (?:in forward slashes|\/ not \\)>\)`/, name);
  // Asked for a mockup, nine fresh sessions in a row opened no skill: the description is all they have, so the form stands in it.
  assert.ok(frontmatter(read('skills/ui/SKILL.md')).description.includes('`![name](absolute path, with /)`'));
});

// ---- The game studio skills ----

const GAME_LIMIT = 5000;
const GAME_REFERENCE_LIMIT = 7000;
const gameText = name => [`skills/${name}/SKILL.md`, ...GAME[name].map(file => `skills/${name}/references/${file}`)].map(flatText).join(' ');

test('game: a game skill is its SKILL.md and its references, all short', () => {
  for (const [name, references] of Object.entries(GAME)) {
    const folder = path.join(PLUGIN, 'skills', name);
    assert.deepEqual(files(folder).map(file => path.relative(folder, file).replaceAll('\\', '/')).sort(), ['SKILL.md', ...references.map(file => `references/${file}`)].sort());
    const size = Buffer.byteLength(read(`skills/${name}/SKILL.md`));
    assert.ok(size <= GAME_LIMIT, `${name}: ${size} bytes, over ${GAME_LIMIT}`);
    for (const file of references) {
      const length = Buffer.byteLength(read(`skills/${name}/references/${file}`));
      assert.ok(length <= GAME_REFERENCE_LIMIT, `${name}/${file}: ${length} bytes, over ${GAME_REFERENCE_LIMIT}`);
      assert.ok(read(`skills/${name}/SKILL.md`).includes(`(references/${file})`), `${name} links ${file}`);
    }
  }
});

test('game: each skill carries the commands and links that hold everywhere, for it can load without the router', () => {
  for (const name of Object.keys(GAME)) {
    const text = flatText(`skills/${name}/SKILL.md`);
    for (const part of [
      'https://github.com/theisegoria/game-development-studio/blob/main/docs/install.md',
      '`game-dev capabilities --output-dir WORKSPACE --json`',
      '[deferred.md](../handoff/deferred.md)',
      '1. **', '2. **', '3. **',
    ]) assert.ok(text.includes(part), `${name}: ${part}`);
  }
});

test('game: a command in a game skill names its workspace', () => {
  for (const name of Object.keys(GAME)) {
    for (const file of GAME[name]) {
      const blocks = [...read(`skills/${name}/references/${file}`).matchAll(/^```text\n([\s\S]*?)^```/gm)].flatMap(match => match[1].trim().split('\n'));
      assert.ok(blocks.length > 0, `${name}/${file} shows commands`);
      for (const line of blocks) assert.match(line, /^game-dev .*--output-dir WORKSPACE\b/, `${name}/${file}: ${line}`);
    }
    // A command in a sentence is run as it stands too: without the workspace it makes one in Unity's Assets.
    for (const [, line] of gameText(name).matchAll(/`(game-dev [^`]*--json[^`]*)`/g)) assert.match(line, /--output-dir WORKSPACE\b/, `${name}: ${line}`);
  }
});

test('game visual debugging: the commands, and what the adapter of a game needs', () => {
  const text = gameText('game-visual-debugging');
  for (const command of ['adapter sample', 'adapter templates', 'adapter install', 'adapter inspect', 'probe install', 'scenario list', 'scenario plan', 'scenario run', 'capture list', 'capture verify', 'capture diagnostics', 'visual analyze', 'visual compare', 'visual sequence', 'visual stability', 'bisect plan', 'bisect run', 'session run']) assert.ok(text.includes(`game-dev ${command}`), command);
  for (const part of ['--noise-floor', '--aa-tolerance', '--allow-gpu', '--allow-performance', '"runtime": "node"', 'GAME_DEV_RUN_DIR', '`capture.json`', '`docs/adapters.md`', '`adapters/generic-sample/`']) assert.ok(text.includes(part), part);
  for (const kind of ['color', 'depth', 'normal', 'object_id', 'material_id', 'motion', 'overdraw']) assert.ok(text.includes(`\`${kind}\`:`), kind);
});

test('game performance: the commands and their fields', () => {
  const text = gameText('game-performance-optimization');
  for (const command of ['capture verify', 'performance summarize', 'performance breakdown', 'performance compare', 'performance goal-create', 'performance goal-evaluate', ...['plan', 'start', 'status', 'evaluate', 'recover', 'stop', 'export'].map(action => `optimization ${action}`)]) assert.ok(text.includes(`game-dev ${command}`), command);
  for (const part of ['--warmup-frames', '--plan-hash', '--session-root', '`separability`', '`underpowered`', '"maximumIterations"', '"allowedPaths"']) assert.ok(text.includes(part), part);
});

// The words of level 3, which an auto run defers without an approved line.
const level = (name, number) => flatText(`skills/${name}/SKILL.md`).split(`${number}. **`)[1].split(number === 3 ? 'A command that no level names' : `${number + 1}. **`)[0];

test('game asset production: the commands, and which of them only the owner can allow', () => {
  const text = gameText('game-asset-production');
  for (const command of ['credentials status', 'provider tripo', 'provider leonardo', 'job list', 'job show', 'job follow', 'job resume', 'job cancel', 'asset inspect', 'asset validate', 'asset normalize', 'asset preview-usdz', 'package build', 'package verify', 'workflow templates', 'workflow create', 'workflow plan', 'workflow step', 'workflow review', 'tool list', 'tool configure', 'support report', 'tool call']) assert.ok(text.includes(`game-dev ${command}`), command);
  for (const tool of ['prepare_texture_variant', 'compress_texture_variant', 'decompose_collision_mesh', 'prepare_collision_box', 'diagnose_texture_compression', 'diagnose_collision_decomposition', 'plan_platform_preparation', 'save_platform_preparation', 'validate_platform_asset', 'save_production_recipe', 'plan_production_recipe', 'run_production_step', 'create_asset_family', 'plan_family_approval', 'approve_family_sample', 'expand_asset_family', 'create_asset_review', 'decide_asset_review', 'package_reviewed_asset', 'inspect_review_animation', 'render_asset_contact_sheet', 'get_spend_report', 'get_provider_history']) assert.ok(text.includes(`\`${tool}\``) || text.includes(`tool call ${tool} `), tool);
  const word = level('game-asset-production', 3);
  for (const part of ['`provider`', 'SPENDS', '`job resume`', 'a paid recipe step', 'spend ceiling', '`--license`', '`workflow review`', '`decide_asset_review`', '`approve_family_sample`', '`job cancel`', '`reconcile_production_step`', '`workflow recover`', '`tool configure`', '`tool clear`']) assert.ok(word.includes(part), part);
});

test('game asset production: normalize always names its output', () => {
  const lines = gameText('game-asset-production').match(/game-dev asset normalize[^`]*?--json/g);
  assert.ok(lines.length > 0);
  for (const line of lines) assert.match(line, /--output /, line);
});

test('game asset production: the request fields that the CLI does not list', () => {
  const commands = flatText('skills/game-asset-production/references/commands.md');
  for (const category of ['environment_prop', 'architecture', 'weapon', 'vehicle', 'character', 'creature', 'foliage', 'decal', 'other']) assert.ok(commands.includes(`\`${category}\``), category);
  assert.ok(commands.includes('{"spec": {"name": "…", "description": "…"}}'));
});

test('game asset vendoring: the commands, and which of them only the owner can allow', () => {
  const text = gameText('game-asset-vendoring');
  for (const command of ['catalog list', 'catalog show', 'catalog admit', 'catalog rebuild', 'package show', 'package verify', 'vendor admit', 'migrate legacy']) assert.ok(text.includes(`game-dev ${command}`), command);
  const word = level('game-asset-vendoring', 3);
  for (const part of ['`--allow-unknown-license`', '`--allow-invalid`', '`--license`']) assert.ok(word.includes(part), part);
  assert.match(level('game-asset-vendoring', 2), /`vendor admit --confirm`/);
  assert.match(text, /`Assets\/Vendored\//);
});

test('game: the router has all three levels whole', () => {
  const name = 'game-development-studio';
  for (const part of ['always with `--output`', 'package build', 'textures and collision parts', 'rendered reviews', 'a free `workflow step`', '`catalog admit`', '`catalog rebuild`', "the CLI's sample and its runs"]) assert.ok(level(name, 1).includes(part), part);
  for (const part of ['`adapter install`', '`probe install`', '`vendor admit --confirm`', 'goals', '`scenario run`', '`session run`', '`bisect run`', '`optimization` from `start` to `stop`', '`--allow-gpu`', '`--allow-performance`', 'a file written anywhere else', 'Never as a side step nobody asked for']) assert.ok(level(name, 2).includes(part), part);
  for (const part of ['`provider`', 'SPENDS', '`job resume`', 'a paid recipe step', 'spend ceiling', '`--license`', '`--allow-unknown-license`', '`--allow-invalid`', '`workflow review`', '`decide_asset_review`', '`approve_family_sample`', '`decide_visual_regression`', 'retention, purge, lock recovery, quarantine', '`job cancel`', '`reconcile_production_step`', '`tool configure`', '`tool clear`', '`skill install`']) assert.ok(level(name, 3).includes(part), part);
});

test('game: the router names the four workflows, and its description takes any work on a game', () => {
  const text = flatText('skills/game-development-studio/SKILL.md');
  for (const name of Object.keys(GAME)) if (name !== 'game-development-studio') assert.ok(text.includes(`dforge:${name}`), name);
  const description = frontmatter(read('skills/game-development-studio/SKILL.md')).description;
  for (const word of ['game', 'assets', 'pictures', 'frame time', 'Not for']) assert.ok(description.includes(word), word);
});

test("game: the router's reference has the hand-offs and the workspace's upkeep", () => {
  const text = flatText('skills/game-development-studio/references/routes.md');
  for (const tool of ['diagnose_durable_jobs', 'recover_durable_job', 'quarantine_corrupt_job', 'recover_storage_lock', 'recover_production_lock', 'name_visual_baseline', 'compare_visual_matrix', 'decide_visual_regression', 'visual_regression_dashboard', 'inspect_workspace_storage', 'plan_workspace_retention', 'execute_workspace_retention', 'list_workspace_retention', 'restore_workspace_retention', 'export_workspace_files', 'plan_workspace_purge', 'purge_workspace_retention', 'plan_release_change']) assert.ok(text.includes(`\`${tool}\``) || text.includes(`tool call ${tool} `), tool);
  assert.match(text, /`GAME_DEV_MCP_ALLOW_PROJECT_WRITE=1`/);
  const [free, word] = text.split('Everything that changes the records is level 3');
  assert.ok(free.includes('`export_workspace_files`') && !word.includes('export_workspace_files'), 'an export is level 2');
  assert.match(free, /level 2: [^#]*`export_workspace_files`/);
});

test('game: the licence of the skills taken over ships with them', () => {
  const licence = read('LICENSES/game-development-studio-LICENSE');
  assert.match(licence, /^MIT License\n\nCopyright \(c\) 2026 Ben Haire\n/);
  assert.match(licence, /THE SOFTWARE IS PROVIDED "AS IS"/);
});

const PERL = /`(perl -e '[^'`]+') 2700 gh run watch …`/;

// A native Windows perl only imitates fork and signals: the line is for macOS, and runs under Git's perl as well.
const perlOn = spawnSync('perl', ['-e', 'print $^O'], { timeout: 10_000, encoding: 'utf8' }).stdout;
const hasPerl = Boolean(perlOn) && perlOn !== 'MSWin32';

test('the perl line ends a child that listens to no signal, with what it started, and passes an exit code on', { skip: !hasPerl && 'no perl with fork and signals here' }, () => {
  const line = /^perl -e '(.+)'$/.exec(PERL.exec(read('skills/using-dforge/commands.md'))[1])[1];
  // The time it gives them to end by themselves, cut short here.
  assert.match(line, /kill TERM=>-\$p; sleep 5; kill KILL=>-\$p/);
  const program = line.replace('sleep 5', 'sleep 1');
  const limited = (seconds, child) => {
    const since = Date.now();
    const { status } = spawnSync('perl', ['-e', program, String(seconds), 'perl', '-e', child], { timeout: 20_000 });
    return { status, ms: Date.now() - since };
  };
  // One of the two left alive holds the pipe, and the call waits for it.
  const cut = limited(1, '$SIG{ALRM} = $SIG{TERM} = "IGNORE"; fork; sleep 1 for 1..15');
  assert.equal(cut.status, 124);
  assert.ok(cut.ms < 10_000, `${cut.ms} ms`);
  assert.equal(limited(10, 'exit 0').status, 0);
  assert.equal(limited(10, 'exit 3').status, 3);
  assert.equal(limited(10, 'kill TERM => $$; sleep 5').status, 128 + 15);
});

// ---- A folder and a branch for each piece of work ----

const inOrder = (text, steps) => {
  const at = steps.map(step => text.indexOf(step));
  assert.ok(at.every((one, index) => one > (at[index - 1] ?? -1)), steps.map((step, index) => `${at[index]} ${step}`).join('\n'));
};
const workFolder = () => flatText('skills/using-dforge/work-folder.md');
const fenced = (rel, start) => [...read(rel).matchAll(/```markdown\n([\s\S]*?)```/g)].map(match => match[1]).find(block => block.startsWith(start));

test('the cockpit reads the files of a piece, written from the templates, as what they are', async () => {
  const { piecesIn, parsePlan, parseHandoff, parseReport, WORK_FOLDER } = await import('../../plugins/dforge/hooks/cockpit/model.mjs');
  const heads = {
    'design.md': fenced('skills/brainstorming/SKILL.md', '# '),
    'plan.md': read('skills/planning/plan-template.md'),
    'handoff.md': fenced('skills/handoff/note.md', '# '),
    'verify.md': read('skills/verifying/report-template.md'),
  };
  const folder = `${WORK_FOLDER}/2026-05-02-0930-export`;
  const listing = names => ({ folder, files: names.map(name => ({ name, mtimeMs: 1 })), heads: Object.fromEntries(names.map(name => [name, heads[name]])) });
  const [piece] = piecesIn([listing(Object.keys(heads))]);
  assert.deepEqual([piece.name, piece.plan.path, piece.note.path, piece.report.path], ['2026-05-02-0930-export', `${folder}/plan.md`, `${folder}/handoff.md`, `${folder}/verify.md`]);
  const [design] = piecesIn([listing(['design.md'])]);
  assert.equal(design.plan, null, 'a design is no plan');
  const plan = parsePlan(heads['plan.md']);
  assert.deepEqual([plan.approved, plan.closed, plan.branch, plan.worktree, plan.marked], [null, null, null, null, false]);
  assert.equal(parsePlan(heads['plan.md'].replace('**Approved:** -', '**Approved:** 2026-05-02\n**Branch:** dforge/2026-05-02-0930-export')).branch, 'dforge/2026-05-02-0930-export');
  assert.match(heads['handoff.md'].split('\n')[1], /^\*\*Where:\*\* <[^>]*folder[^>]*> · <[^>]*branch[^>]*> · <sha7>$/, 'the second line says where');
  assert.match(parseHandoff(heads['handoff.md']).step, /one sentence/);
  assert.ok(parseReport(heads['verify.md']).rows.length > 0);
});

test('no page gives a branch the old name, but the one that says what the old name was', () => {
  const old = /dforge\/<(?:piece|date|the)|`dforge\/(?:…|\d{4}-)|dforge-phase|--list "dforge/;
  const pages = [...markdown, ...['README.md', 'CONTRIBUTING.md', ...fs.readdirSync(path.join(PLUGIN, '../../docs')).filter(name => name.endsWith('.md')).map(name => `docs/${name}`)].map(rel => path.join(PLUGIN, '../..', rel))];
  // In the owner's page a branch that an older version made stands by its name.
  const lines = file => fs.readFileSync(file, 'utf8').split('\n').filter(line => old.test(line) && !/keep their name/.test(line));
  assert.deepEqual(pages.filter(file => path.basename(file) !== 'branch-name.md').flatMap(file => lines(file).map(line => `${path.basename(file)}: ${line}`)), []);
});

test('an answer that starts the plan elsewhere is no second start here', async () => {
  const { startPick, missedPick } = await import('../../plugins/dforge/hooks/cockpit/run.mjs');
  const { refusalOf, refusalText } = await import('../../plugins/dforge/hooks/cockpit/press.mjs');
  const build = 'How should docs/dforge/work/2026-05-02-0930-export/plan.md be built?';
  const where = 'Where should docs/dforge/work/2026-05-02-0930-export/plan.md be built?';
  const input = { questions: [{ header: 'Build', question: build, options: [{ label: 'Auto run' }, { label: 'This session' }, { label: 'New session' }] }, { header: 'Where', question: where, options: [{ label: 'New worktree' }, { label: 'Not now' }] }] };
  const answered = place => ({ answers: { [build]: 'Auto run', [where]: place } });
  assert.deepEqual(startPick(input, answered('New worktree')), { pick: 'auto', plan: 'docs/dforge/work/2026-05-02-0930-export/plan.md', isWorktree: true });
  assert.equal(startPick(input, answered('Not now')), null);
  assert.equal(missedPick(input, answered('Not now')), null);
  const plan = { approved: '2026-05-02', closed: null, landed: null, worktree: null, branch: null, phases: [], phasesUnread: [] };
  assert.match(refusalText(refusalOf('New session', { path: 'x', plan, lands: null, blocker: 'Export' })), /Switch to a branch for this one, build it in a worktree, or finish or close that one first/);
});

test('the design file, and its statuses where both skills read them', () => {
  const design = fenced('skills/brainstorming/SKILL.md', '# ');
  assert.equal(design.split('\n')[1], '**Status:** not planned');
  for (const part of ['## Asked', '## Ways', '## Decided', '## Not doing', '## Found', '## Open', '## Roadmap']) assert.ok(design.includes(`\n${part}`), part);
  for (const status of ['not planned', 'planned — plan.md', 'partly planned — <n> of <m> parts', 'done — <date>', 'done but for asks 5, 8', 'built without a plan — <commit>', 'dropped — <why>']) assert.ok(contract().includes(`\`${status}\``), status);
});

// ---- The next step after a plan's run ----

test('the report template ends with `## Next`, and its example ending a last message is no handoff, stop or question', async () => {
  const template = read('skills/verifying/report-template.md');
  const next = template.split('\n## Next\n')[1];
  assert.ok(next !== undefined && !next.includes('\n## '), '`## Next` is the last section');
  const steps = next.split('\n').filter(line => /^\d\. /.test(line));
  assert.ok(steps.length >= 1 && steps.length <= 3, `${steps.length} steps`);
  assert.match(steps[0], /^1\. \*\*Recommended:\*\* [^—]+ — [^·]+ · `[^`]+`$/);
  for (const line of steps.slice(1)) assert.match(line, /^\d\. [^—*]+ — [^·]+ · `[^`]+`$/);
  // A real report copied the example's prompts: each is one of the forms §4 lists.
  for (const line of steps) assert.match(line.match(/`([^`]+)`$/)[1], /^(Plan \S+( part \S+)? with dforge:planning\.|Continue \S+|Build \S+ \(dforge:using-dforge\)\.|git |gh )/, line);
  const { decide, newRun } = await import('../../plugins/dforge/hooks/cockpit/run.mjs');
  const { asksOwner } = await import('../../plugins/dforge/hooks/cockpit/agents.mjs');
  const answer = `Every asked item is done and checked.\n\n## Next\n\n${steps.join('\n')}`;
  const run = newRun({ plan: 'docs/dforge/work/2026-05-02-0930-export/plan.md', owner: 's1', now: 0, planned: 1, phasesDone: 1, head: 'aaa', ownerFiles: [] });
  const step = decide(run, { reason: 'answer', answer, hasReport: false, limit: null, isContextFull: false, isNoteFresh: true, isMoved: false, phasesDone: 1, head: 'aaa' });
  assert.ok(!['relay', 'stop'].includes(step.act), `read as ${JSON.stringify(step)}`);
  assert.equal(asksOwner(answer), false, 'no question to the owner');
  assert.equal(asksOwner(next), false, 'the section as written asks nothing');
});

// ---- A Codex auto run is one session the rules keep going ----

test('a Codex auto run: the start line that the skill gives is the one the hooks bind, and the words it looks for are the hooks\' own', async () => {
  const { parseStart } = await import('../../plugins/dforge/hooks/codex/run.mjs');
  const codex = flatText('skills/handoff/codex-run.md');
  const start = /`(Auto run <the plan's path> \(dforge:handoff\)\.)`/.exec(codex)[1];
  assert.equal(parseStart(start.replace("<the plan's path>", 'docs/dforge/work/2026-12-19-0900-x/plan.md')), 'docs/dforge/work/2026-12-19-0900-x/plan.md');
  assert.ok(flatText('skills/handoff/auto-run.md').includes(`\`${start}\` is answered with \`/dforge:cockpit run <the plan's path>\``));
  const hooks = read('hooks/codex/run.mjs');
  for (const words of ["dforge's Codex hooks hold this auto run", 'Auto run not started: ']) {
    assert.ok(codex.includes(words), words);
    assert.ok(hooks.includes(words), `run.mjs: ${words}`);
  }
});

test('the cockpit command names each word that it takes', () => {
  assert.match(read('commands/cockpit.md'), /argument-hint: \[full \| settings \| run \[<plan>\] \| stop \| resume \| handoff \| budget <tokens> \| deferred\]/);
});

// ---- Notes, judges and what a session leaves ----

// The next step's prompt, and so the button after a finish, names the part.
test("Verify's prompt for the next part names it", () => {
  const form = 'Plan <design.md> part <n> with dforge:planning.';
  assert.ok(flatText('skills/verifying/SKILL.md').includes(`Prompts take the skills' forms: \`${form}\``));
  const template = read('skills/verifying/report-template.md');
  assert.match(template, /the design's roadmap has it as part 2 · `Plan [^`]*\/design\.md part 2 with dforge:planning\.`/);
});

test('each step of a report starts by a line that the cockpit sends, and two for one plan say which step they are', async () => {
  const { nextPrompt, promptForm } = await import('../../plugins/dforge/hooks/cockpit/model.mjs');
  const template = read('skills/verifying/report-template.md');
  assert.equal(promptForm(nextPrompt(template), 'D:/work/shop').kind, 'build', 'the recommended one is on the button');
  const prompts = template.split('\n## Next\n')[1].split('\n').filter(line => /^\d\. /.test(line)).map(line => /`([^`]+)`$/.exec(line)[1]);
  assert.deepEqual(prompts.map(text => promptForm({ text, isCode: true }, 'D:/work/shop')?.kind), ['build', 'build', 'plan']);
  assert.equal(new Set(prompts).size, prompts.length);
  assert.ok(flatText('skills/verifying/SKILL.md').includes('`Continue <plan.md>: <why>`'));
});

// ---- A handoff that comes in time ----

test('skills: a note filled in as its template says lacks nothing', async () => {
  const { noteLacks } = await import('../../plugins/dforge/hooks/cockpit/handoff.mjs');
  const template = fenced('skills/handoff/note.md', '# ');
  for (const part of ['## Asked', '## Decided', '## Where things are', '## Commands', '## Done and checked', '## Not verified', '## Gaps against the ask', '## Gotchas', '## Open questions', '## Next']) assert.ok(template.includes(`\n${part}\n`), part);
  // Filled in as the template says, the cockpit finds nothing missing.
  const head = 'abcdef0123456789';
  const filled = template
    .replace(/^\*\*Where:\*\*.*$/m, '**Where:** D:/work/shop · main · abcdef0')
    .replace('<path>', 'docs/dforge/work/2026-05-02-0930-export/plan.md')
    .replace(/^1\. <what the next session.*$/m, '1. Phase 3: write the CSV writer\'s test.');
  const facts = { root: 'D:/work/shop', branch: 'main', head, note: 'docs/dforge/work/2026-05-02-0930-export/handoff.md', plan: 'docs/dforge/work/2026-05-02-0930-export/plan.md', changes: [] };
  assert.deepEqual(noteLacks(filled, facts), []);
  assert.deepEqual(noteLacks(filled, { ...facts, plan: null }), [], 'with no plan its asks count');
});

test('skills: what a resume reads', () => {
  const handoff = read('skills/handoff/SKILL.md');
  // The files a run's session is sent to before it builds, with nothing to take up.
  const size = ['skills/handoff/SKILL.md', 'skills/handoff/auto-run.md', 'skills/using-dforge/SKILL.md'].reduce((sum, rel) => sum + Buffer.byteLength(read(rel)), 0);
  assert.ok(size <= 16_500, `${size} bytes`);
  const resume = handoff.split('\n## Resume\n')[1];
  assert.doesNotMatch(resume, /note\.md/);
});

// ---- Runs to the end ----

const deferredText = () => flatText('skills/handoff/deferred.md');

test('runs to the end: an item has the form the cockpit reads, with one of its kinds', async () => {
  const { KINDS, parseItems, itemsPath } = await import('../../plugins/dforge/hooks/cockpit/deferred.mjs');
  const items = parseItems(fenced('skills/handoff/deferred.md', '## 1. '));
  assert.equal(items.length, 1);
  assert.ok(KINDS.includes(items[0].kind), String(items[0].kind));
  assert.deepEqual(items[0].affects, { phases: [5, 6], asks: [2] });
  assert.ok(items[0].why !== null && items[0].closing !== null && items[0].dropped === null);
  const text = deferredText();
  for (const kind of KINDS) assert.ok(text.includes(`\`${kind}\``), kind);
  // The forms of an Affects line, as a session copies them: an ask with no phase says so, and is still read as an ask.
  const forms = [.../\*\*Affects\*\*(.*?) - A later session/.exec(text)[1].matchAll(/`([^`]+)`/g)].map(match => match[1]);
  assert.deepEqual(forms.map(form => parseItems(`## 1. a\n\n- Affects: ${form}\n`)[0].affects), [{ phases: [5, 6], asks: [2] }, { phases: [], asks: [2] }, { phases: [], asks: [] }]);
  assert.equal(itemsPath('docs/dforge/plans/x.md'), 'docs/dforge/plans/x.deferred.md');
  assert.ok(text.includes('`<plan>.deferred.md`'));
  const struck = parseItems('## 1. a\n\n- Kind: approval\n- State: dropped — settled: the owner said yes\n');
  assert.match(text, /`- State: dropped — settled: <what was said or done>`/);
  assert.equal(struck[0].dropped, 'settled: the owner said yes');
});

test('runs to the end: the line of a run that nothing is left to build in, and the mark of a deferred phase, are the cockpit\'s own', async () => {
  const { stuckWords, parsePlan } = await import('../../plugins/dforge/hooks/cockpit/model.mjs');
  const { decide } = await import('../../plugins/dforge/hooks/cockpit/run.mjs');
  const [, stops] = /## What to stop for(.*?)## A choice that is the owner's/.exec(flatText('skills/handoff/auto-run.md'));
  const words = stuckWords({ phases: [5, 6], items: [1] });
  assert.ok(stops.includes(`\`Auto run stopped: ${words}\``), words);
  const text = deferredText();
  const mark = /`(\(deferred \d+\))`/.exec(text)[1];
  assert.deepEqual(parsePlan(`# a\n\n## Phases\n\n### Phase 1: b ${mark}\n`).phases[0].deferred, [1]);
  // The cockpit takes that line for the stop it is, not for an ask that a Go on would settle.
  for (const flat of [stops, text]) assert.equal(decide({}, { reason: 'answer', stuck: words, limit: null, answer: `Built.\n\n${/`(Auto run stopped: phases[^`]+)`/.exec(flat)[1]}` }).kind, 'stuck');
});

test('runs to the end: a destructive or paid step is a numbered line before the approval, in the form the cockpit reads', async () => {
  const { approvalsOf } = await import('../../plugins/dforge/hooks/cockpit/landing.mjs');
  const template = read('skills/planning/plan-template.md');
  const lines = approvalsOf(template);
  assert.deepEqual(lines.map(one => [one.command !== null, one.tool !== null, one.words.length, one.times, one.answer]), [[true, false, 0, 1, null], [false, true, 1, 3, null]]);
  for (const one of lines) assert.match(one.limit, /^at most /);
  // The answer the hint names is read when it stands at the line's end.
  const answers = [...template.split('## Approvals')[1].split('## Phases')[0].matchAll(/` (— (?:approved|rejected))`/g)].map(match => match[1]);
  assert.deepEqual(answers, ['— approved', '— rejected']);
  assert.deepEqual(answers.map(answer => approvalsOf(template.replace(/^(1\. `.*)$/m, `$1 ${answer}`))[0].answer), ['approved', 'rejected']);
  // How often is read where the hint has it, and only there.
  const hint = template.split('## Approvals')[1].split('\n1. ')[0];
  const often = /`` (.*?) ``/.exec(hint)[1];
  assert.equal(approvalsOf(`## Approvals\n\n1. ${often} the cache; at most 1 GB — approved\n`)[0].times, 2, often);
});

test('runs to the end: planning asks how the branch lands, and the plan has the answer in words the cockpit reads', async () => {
  const { parsePlan } = await import('../../plugins/dforge/hooks/cockpit/model.mjs');
  const template = read('skills/planning/plan-template.md');
  assert.match(template, /\*\*Closed:\*\* -\n\*\*Lands by:\*\* -\n/);
  assert.equal(parsePlan(template).landsBy, null, 'nothing is filled in before the owner answers');
  const decisions = template.split('## Decisions for the owner')[1].split('\n## ')[0];
  const options = [...decisions.matchAll(/^ {3}- `([^`]+)`: /gm)].map(match => match[1]);
  assert.deepEqual(options.map(option => parsePlan(`# a\n\n**Lands by:** ${option}\n`).landsBy), ['merge', 'pull request', 'keep']);
  // One word more is no answer, and a date has to begin the approval.
  assert.equal(parsePlan(`# a\n\n**Lands by:** ${options[0]} (recommended)\n`).landsBy, null);
  const approved = /`\*\*Approved:\*\*` begins with the date: `([^`]+)`/.exec(decisions)[1];
  assert.equal(parsePlan(`# a\n\n**Approved:** ${approved}\n`).approved, approved.slice(0, 10));
});

test('runs to the end: a phase says what it needs, and a gate has a name of its own, in the forms the cockpit reads', async () => {
  const { needsIn } = await import('../../plugins/dforge/hooks/cockpit/model.mjs');
  const template = read('skills/planning/plan-template.md');
  // A `Try it` phase says nothing: it needs all before it.
  assert.ok(template.split('\n').find(line => line.startsWith('Delivers: ')).includes(' · Needs: '));
  const forms = [...template.split('## Phases')[1].split('### Phase 1')[0].matchAll(/`(Needs: [^`]+)`/g)].map(match => match[1]);
  assert.deepEqual(forms.map(form => needsIn(form).phases), [[1, 3], []]);
  // Its own Gates read whole, and so does a project without CI.
  const { parsePlan } = await import('../../plugins/dforge/hooks/cockpit/model.mjs');
  assert.equal(parsePlan(template).gatesUnread, undefined);
  assert.deepEqual(parsePlan(`# a\n\n## Gates\n\n${/With no CI: `([^`]+)`/.exec(template)[1]}\n`).gates, []);
});

test('runs to the end: a branch dforge makes has its From line, in the form the cockpit reads', async () => {
  const { parsePlan } = await import('../../plugins/dforge/hooks/cockpit/model.mjs');
  for (const rel of ['skills/using-dforge/work-folder.md', 'skills/planning/worktree.md']) {
    assert.ok(flatText(rel).includes('`**From:** <branch> at <sha7>`'), rel);
  }
  assert.deepEqual(parsePlan('# a\n\n**From:** main at b6f29d1\n').from, { branch: 'main', commit: 'b6f29d1' });
});

test("an item that is the owner's check names the judge who confirmed it, in the form the cockpit reads (E3.48)", async () => {
  const { parseItems } = await import('../../plugins/dforge/hooks/cockpit/deferred.mjs');
  const at = deferredText().split('## At Verify')[1].split('## Planning the items')[0];
  const [, line] = /That judge's seat goes on the item, `(- Judged: [^`]+)`: without that line `your check` keeps the branch too/.exec(at);
  assert.equal(parseItems(`## 1. a\n\n- Kind: your check\n${line}\n`)[0].judged, 'dforge:judge-opus');
});

test('runs to the end: the items picked become a plan, with a Takes line that the cockpit reads', async () => {
  const { takesOf } = await import('../../plugins/dforge/hooks/cockpit/deferred.mjs');
  const text = deferredText().split('## Planning the items')[1];
  const line = /`\*\*Takes:\*\* ([^`]+)`/.exec(text)[1];
  assert.deepEqual(takesOf(line), { takes: [{ piece: '2026-05-02-0930-export', items: [1, 3] }, { piece: '2026-05-04-1015-import', items: [2] }], unread: [] });
});

test("runs to the end: every skill file the hooks' words name is there", () => {
  const named = new Set();
  for (const file of files(path.join(PLUGIN, 'hooks')).filter(one => /\.(mjs|tsx)$/.test(one) && !/\.test\.|fixture/.test(one))) {
    for (const [, skill, name] of fs.readFileSync(file, 'utf8').matchAll(/dforge:([a-z-]+)\\?'s ([a-z-]+\.md)/g)) named.add(`skills/${skill}/${name}`);
  }
  assert.ok(named.has('skills/handoff/deferred.md') && named.has('skills/verifying/landing.md'), [...named].join(', '));
  for (const rel of named) assert.ok(fs.existsSync(path.join(PLUGIN, rel)), rel);
});

// ---- What lands is what was checked: the report, filled in at the end of long work ----

const template = () => read('skills/verifying/report-template.md');

test("the report's template is short: 5,000 bytes", () => {
  const size = Buffer.byteLength(template());
  assert.ok(size <= 5000, `${size} bytes`);
});

// The template filled in as its hints say, one ask, one gate and one screen; `over` changes a line of it.
function filledReport(over = text => text) {
  const example = /`(\*\*Reviewed:\*\* 1a2b3c4 by [^`]+)`/.exec(template())[1];
  const text = template().split('\n').filter(line => !/^<.*>$/.test(line) && !/^\| [23] \|/.test(line)).join('\n')
    .replace(/\*\*Head:\*\* <[^>]*>/, '**Head:** 1a2b3c4')
    .replace(/\*\*Reviewed:\*\* <.*/, example)
    .replace(/\*\*(Confirmed and not fixed|Not confirmed by the review):\*\* <.*/g, '**$1:** none')
    .replace(/(\| <name> \| `<command>` \|)[^|]+\|/, '$1 pass (212 tests, 0 fail) |')
    .replace(/(\| A2, UX-1 to UX-3 \|[^|]+\|[^|]+\|)[^|]+\|/, '$1 yes |');
  return over(text);
}
const PLAN_FOR_IT = '# T\n\n**Asked:** 1. a\n**Approved:** 2026-05-02\n**Branch:** dforge/x\n**From:** main at abc1234\n**Lands by:** merge\n\n## Phases\n\n### Phase 1: a (done)\n\n## Acceptance\n\n- A2 UI (asked 1): the list\n\n## Gates\n\n- <name>: `npm test`\n';

test('a report filled in as the template says lets its branch land, and its session is told nothing', async () => {
  const { parsePlan, parseReport } = await import('../../plugins/dforge/hooks/cockpit/model.mjs');
  const { outcomeOf } = await import('../../plugins/dforge/hooks/cockpit/landing.mjs');
  const { problemsOf } = await import('../../plugins/dforge/hooks/cockpit/check.mjs');
  const plan = parsePlan(PLAN_FOR_IT);
  const read = text => ({ end: outcomeOf(plan, parseReport(text), []), told: problemsOf('verify', text, { plan, items: [] }).map(one => one.words) });
  assert.deepEqual(read(filledReport()), { end: { kind: 'land', by: 'merge', isOnCi: false, why: null }, told: [] });
  // Left as it is, nothing of it counts as said.
  assert.equal(read(template()).end.kind, 'kept');
  const [, nobody] = /`(\*\*Reviewed:\*\* nobody, <why>)`/.exec(template());
  assert.equal(read(filledReport(text => text.replace(/\*\*Reviewed:\*\* .*/, nobody))).end.why, 'no review on record');
});

// Without a grade the session was told to move it to the Lows, and then nothing kept the branch.
test('what the look after a merge finds keeps the branch as the page writes it, and is not told to be taken back (D3.497)', async () => {
  const { parsePlan, parseReport } = await import('../../plugins/dforge/hooks/cockpit/model.mjs');
  const { outcomeOf } = await import('../../plugins/dforge/hooks/cockpit/landing.mjs');
  const { problemsOf } = await import('../../plugins/dforge/hooks/cockpit/check.mjs');
  const [, line] = /`(\*\*Confirmed and not fixed:\*\*[^`]*)`/.exec(flatText('skills/verifying/clean-merge.md'));
  const plan = parsePlan(PLAN_FOR_IT);
  const text = filledReport(report => report.replace('**Confirmed and not fixed:** none', line.replace('<file>', 'README.md').replace('<base>', 'main')));
  assert.deepEqual(problemsOf('verify', text, { plan, items: [] }), []);
  assert.deepEqual(outcomeOf(plan, parseReport(text), []), { kind: 'kept', by: 'merge', isOnCi: false, why: 'a confirmed finding is not fixed: Medium: README.md is wrong now that main is merged in' });
});

test('each result the template offers for a gate is read as it is meant, and none is told to be taken back', async () => {
  const { parsePlan, parseReport } = await import('../../plugins/dforge/hooks/cockpit/model.mjs');
  const { outcomeOf } = await import('../../plugins/dforge/hooks/cockpit/landing.mjs');
  const { problemsOf } = await import('../../plugins/dforge/hooks/cockpit/check.mjs');
  const plan = parsePlan(PLAN_FOR_IT);
  const [, cell] = /\| <name> \| `<command>` \| ([^|]+) \|/.exec(template());
  const fill = form => form.replace('<test>', 'exports a big file').replace('<why>', 'no docker here').replace('<id>', '50000000066').replace('<sha7>', '1a2b3c4');
  const ends = cell.split(' / ').map(form => {
    const text = filledReport(report => report.replace('pass (212 tests, 0 fail)', fill(form)));
    assert.deepEqual(problemsOf('verify', text, { plan, items: [] }), [], form);
    return [form.split(/[ :,(]/)[0], outcomeOf(plan, parseReport(text), []).kind];
  });
  // What the plan runs here may not be left to CI.
  assert.deepEqual(ends, [['pass', 'land'], ['pass', 'kept'], ['pass', 'land'], ['fail', 'kept'], ['not', 'kept'], ['on', 'open'], ['pass', 'land']]);
});

test('the mark that planning gives the gate of a nightly run is one the cockpit reads as left to CI (E3.507)', async () => {
  const { parsePlan } = await import('../../plugins/dforge/hooks/cockpit/model.mjs');
  const mark = /its\s+line\s+ends\s+in\s+`([^`]+)`/.exec(read('skills/planning/SKILL.md'))?.[1];
  assert.ok(mark, 'planning names the mark');
  for (const line of [`- Nightly: \`gh run watch\`${mark}`, `- Nightly: \`gh run watch\` — budget 900 s${mark}`]) {
    assert.deepEqual(parsePlan(`# T\n\n## Gates\n\n${line}\n`).gates.map(({ name, isCi }) => ({ name, isCi })), [{ name: 'Nightly', isCi: true }], line);
  }
});
