"""The toys: a small web shop with a plan of dforge in one of eight states, and what the stand-in for the model does in each.

Each case says on which Claude Code it last ran: a host that has changed since may show something else.
"""
import dataclasses, os, pathlib, subprocess, typing

PIECE, TITLE = '2026-12-10-1000-export', 'Export orders to CSV'
FOLDER, BRANCH = f'docs/dforge/work/{PIECE}', f'dforge/{PIECE}'
AUTHOR = {'GIT_AUTHOR_NAME': 'Demo', 'GIT_AUTHOR_EMAIL': 'demo@example.com', 'GIT_COMMITTER_NAME': 'Demo', 'GIT_COMMITTER_EMAIL': 'demo@example.com'}


@dataclasses.dataclass
class Phase:
    name: str
    says: str
    needs: str
    subject: str
    files: dict


PHASES = [
    Phase('Parse the order query', 'The export takes the same filters as the page, so both read the address in one place.', 'none', 'feat(orders): read the filters of the orders page', {
        'src/orders/query.js': """const FILTERS = ['status', 'from', 'to'];

/** The filters of the orders page, from its address. */
export function parseQuery(address) {
  const params = new URL(address, 'http://shop').searchParams;
  return Object.fromEntries(FILTERS.filter(name => params.get(name)).map(name => [name, params.get(name)]));
}
""",
        'test/query.test.js': """import assert from 'node:assert/strict';
import test from 'node:test';
import { parseQuery } from '../src/orders/query.js';

test('a filter that is empty or unknown is left out', () => {
  assert.deepEqual(parseQuery('/orders?status=paid&from=&page=2'), { status: 'paid' });
});
"""}),
    Phase('Column mapping', "The file's columns come from the table's own list, so the two cannot drift apart.", 'phase 1', "feat(export): map the table's columns", {
        'src/export/columns.js': """import { COLUMNS } from '../orders/table.js';

const asText = value => (value instanceof Date ? value.toISOString() : String(value ?? ''));

/** The head and one row for each order, in the order of the table. */
export const head = () => COLUMNS.map(one => one.title);
export const rowOf = order => COLUMNS.map(one => asText(order[one.key]));
""",
        'test/columns.test.js': """import assert from 'node:assert/strict';
import test from 'node:test';
import { head, rowOf } from '../src/export/columns.js';

test('the columns stand as in the table', () => {
  assert.deepEqual(head(), ['Order', 'Date', 'Customer', 'Total']);
});

test('a date sorts as text', () => {
  const [, date] = rowOf({ id: 7, date: new Date('2026-12-01T09:30:00Z') });
  assert.equal(date, '2026-12-01T09:30:00.000Z');
});
"""}),
    Phase('Streaming writer', 'Rows go out as they are read, so a large export needs no more memory than a small one.', 'phase 2', 'feat(export): write the orders row by row', {
        'src/export/writer.js': """import { head, rowOf } from './columns.js';

const quoted = text => `"${text.replaceAll('"', '""')}"`;
const cell = text => (/[",\\r\\n]/.test(text) ? quoted(text) : text);
const line = cells => `${cells.map(cell).join(',')}\\r\\n`;

/** The orders as CSV, one line at a time: RFC 4180. */
export async function* writeCsv(orders) {
  yield line(head());
  for await (const order of orders) yield line(rowOf(order));
}
""",
        'test/writer.test.js': """import assert from 'node:assert/strict';
import test from 'node:test';
import { writeCsv } from '../src/export/writer.js';

test('a quote in a name is doubled', async () => {
  const orders = [{ id: 1, customer: 'Jo "JJ" Smith' }];
  const lines = await Array.fromAsync(writeCsv(orders));
  assert.equal(lines[1], '1,,"Jo ""JJ"" Smith",\\r\\n');
});
"""}),
    Phase('Download button', 'The button carries the filters that are set on the page.', 'phases 1, 3', 'feat(orders): download the filtered orders', {
        'src/orders/button.js': """/** The link that downloads what the page shows. */
export const button = filters => `<a class="button" href="/orders.csv?${new URLSearchParams(filters)}">Download CSV</a>`;
""",
        'test/button.test.js': """import assert from 'node:assert/strict';
import test from 'node:test';
import { button } from '../src/orders/button.js';

test('the button carries the filters', () => {
  assert.match(button({ status: 'paid' }), /orders\\.csv\\?status=paid/);
});
"""}),
]
ASKED = ['Export the filtered orders to CSV.', 'Keep the columns in the order of the table, with dates that sort as text.', 'Export a million rows without running out of memory.', 'A download button on the orders page.', 'The file opens in Excel.']
DELIVERS = ['1', '2', '3', '4, 5']
BASE = {
    '.gitignore': 'node_modules/\n.env\n',
    'package.json': '{\n  "name": "shop",\n  "version": "1.0.0",\n  "type": "module",\n  "scripts": { "test": "node --test test/", "test:large": "node test/large.js" }\n}\n',
    'README.md': '# Shop\n\nThe orders page of a small web shop.\n',
    'src/orders/table.js': "/** The columns of the orders table. */\nexport const COLUMNS = [\n  { key: 'id', title: 'Order' },\n  { key: 'date', title: 'Date' },\n  { key: 'customer', title: 'Customer' },\n  { key: 'total', title: 'Total' },\n];\n",
    'test/table.test.js': "import assert from 'node:assert/strict';\nimport test from 'node:test';\nimport { COLUMNS } from '../src/orders/table.js';\n\ntest('each column has a title', () => {\n  assert.ok(COLUMNS.every(one => one.title));\n});\n",
    # What an auto run waits for: it ends by itself after a minute and a half.
    'test/large.js': "let rows = 0;\nconst timer = setInterval(() => {\n  rows += 100_000;\n  console.log(`${rows} rows`);\n  if (rows === 1_800_000) clearInterval(timer);\n}, 5000);\n",
}


def plan(title, asked, phases, done=0, lines=(), lands='keep', closed='-', sessions='Session 1: phases 1-2 · Session 2: phases 3-4 · Session 3: Verify — each ends with a handoff note'):
    """A plan by skills/planning/plan-template.md. `phases`: name, what it delivers, what it needs, the files."""
    each = '\n'.join(f'### Phase {n}: {name}{" (done)" if n <= done else ""}\nDelivers: asked {delivers} · Needs: {needs} · Changes: {files} · about 2 KB to read\n- Write it, its test first\n- Check: `npm test`\n'
                     for n, (name, delivers, needs, files) in enumerate(phases, 1))
    numbered = '\n'.join(f'{n}. {one}' for n, one in enumerate(asked, 1))
    head = '\n'.join(['**Panel:** requirements, design, feasibility; judge opus; 3 confirmed and fixed, 1 refuted', '**Approved:** 2026-12-10, as recommended', *lines, f'**Closed:** {closed}', f'**Lands by:** {lands}'])
    return (f'# {title}\n\n{head}\n\n## Asked\n\n{numbered}\n\n## Design decisions\n\n- D1: the export and the page share one list of columns — they cannot drift apart\n- Out of scope: other formats than CSV\n\n'
            f'## Approvals\n\nNone.\n\n## Phases\n\n{each}\n## Sessions\n\n{sessions}\n\n## Acceptance\n\n- A1: `npm test`\n\n## Gates\n\n- Tests: `npm test` — budget 20 s\n- On CI: none\n\n## Log\n')


class Shop:
    """The toy checkout: what a case lays there, and what the stand-in looks up while the session runs."""

    def __init__(self, at):
        self.at = pathlib.Path(at)

    def git(self, *args, cwd=None):
        env = {**os.environ, **AUTHOR, 'GIT_CONFIG_GLOBAL': str(self.at.parent / '.gitconfig'), 'GIT_CONFIG_NOSYSTEM': '1'}
        done = subprocess.run(['git', *args], cwd=cwd or self.at, env=env, capture_output=True, text=True, encoding='utf-8', timeout=30, creationflags=0x08000000)
        if done.returncode != 0:
            raise RuntimeError(f'git {" ".join(args)}: {done.stderr.strip()}')
        return done.stdout.strip()

    head = property(lambda self: self.git('rev-parse', '--short=7', 'HEAD'))

    def put(self, files, at=None):
        for path, text in files.items():
            to = (at or self.at) / path
            to.parent.mkdir(parents=True, exist_ok=True)
            to.write_text(text, encoding='utf-8', newline='\n')

    def commit(self, subject, cwd=None):
        self.git('add', '-A', cwd=cwd)
        self.git('commit', '-qm', subject, cwd=cwd)

    def start(self):
        self.at.mkdir(parents=True)
        (self.at.parent / '.gitconfig').write_text('[user]\n\tname = Demo\n\temail = demo@example.com\n[init]\n\tdefaultBranch = main\n[core]\n\tautocrlf = false\n', encoding='utf-8')
        self.git('init', '-q')
        self.put(BASE)
        self.commit('feat: the orders page')

    def export(self, done=0, lands='keep'):
        """The plan "Export orders to CSV", approved, with its first `done` phases built on its branch and a note for the next."""
        rows = [(one.name, delivers, one.needs, next(iter(one.files))) for one, delivers in zip(PHASES, DELIVERS)]
        self.put({f'{FOLDER}/plan.md': plan(TITLE, ASKED, rows, lands=lands), f'{FOLDER}/.gitignore': '*handoff.md\n.gitignore\n'})
        self.commit('docs: plan the export')
        if done == 0:
            return
        made_from = self.head
        self.git('switch', '-qc', BRANCH)
        for n, phase in enumerate(PHASES[:done], 1):
            self.put({f'{FOLDER}/plan.md': plan(TITLE, ASKED, rows, n, [f'**Branch:** {BRANCH}', f'**From:** main at {made_from}'], lands), **phase.files})
            self.commit(phase.subject)
        self.put({f'{FOLDER}/handoff.md': self.note(done)})

    def waiting(self):
        """The export is a part of a design and depends on another part, which has no report: no run of it can start."""
        row = lambda n, name, needs, folder: f'| {n}. {name} | {n} | src/ | {needs} | {folder} |'
        rows = '\n'.join([row(10, 'Browse and find', '-', ''), row(11, TITLE, '10', PIECE)])
        self.put({DESIGN: f'# Orders, whole\n\n**Status:** partly planned — 1 of 2 parts\n\n## Asked\n\n10. Browse and find the orders.\n11. {ASKED[0]}\n\n## Roadmap\n\n| Part | Asks | Areas it changes | Depends on | Folder |\n|---|---|---|---|---|\n{rows}\n'})
        self.export()
        written = (self.at / PLAN).read_text(encoding='utf-8')
        self.put({PLAN: written.replace('**Closed:** -', f'**Design:** {DESIGN} · part 11 of 11\n**Closed:** -')})
        self.commit('docs: the export is a part of the orders')

    def misplaced(self):
        """Half built, and the note for the next session belongs to another folder, as one does that was copied."""
        self.export(2)
        here = self.at.as_posix()
        self.put({f'{FOLDER}/handoff.md': self.note(2).replace(f'{here} ·', f'{here}-2 ·')})

    def unlanded(self):
        """The export is built and verified in a worktree, and two files of the owner's are changed in the checkout where it lands."""
        rows = [(one.name, delivers, one.needs, next(iter(one.files))) for one, delivers in zip(PHASES, DELIVERS)]
        made_from, tree = self.head, self.at / '.claude/worktrees' / PIECE
        whose = [f'**Branch:** {BRANCH}', f'**Worktree:** .claude/worktrees/{PIECE}', f'**From:** main at {made_from}']
        self.put({PLAN: plan(TITLE, ASKED, rows, 0, whose), '.claude/worktrees/.gitignore': '*\n'})
        self.commit('docs: plan the export')
        self.git('worktree', 'add', '-q', str(tree), '-b', BRANCH)
        self.put({PLAN: plan(TITLE, ASKED, rows, len(rows), whose), **{path: text for one in PHASES for path, text in one.files.items()}}, tree)
        self.commit('feat(orders): export them to CSV', tree)
        asked = '\n'.join(f'| {n} | {words.rstrip(".")} | done and checked | `npm test` → 6 tests, 0 fail |' for n, words in enumerate(ASKED, 1))
        self.put({f'{FOLDER}/verify.md': REPORT.format(title=TITLE, folder=FOLDER, branch=BRANCH, head=self.git('rev-parse', '--short=7', BRANCH), asked=asked, tests=6, review='nobody, the toy has no reviewer', after='1. Nothing is left to do.')}, tree)
        self.commit('docs: report on the export', tree)
        self.put({'README.md': BASE['README.md'] + '\nAsk Jo about the new logo.\n', 'package.json': BASE['package.json'].replace('1.0.0', '1.1.0')})

    def note(self, done):
        following = f'Phase {done + 1}: {PHASES[done].name.lower()}, its test first.' if done < len(PHASES) else 'Verify the whole plan with dforge:verifying.'
        return (f'# {TITLE} handoff {done} — 2026-12-11\n**Where:** {self.at.as_posix()} · {BRANCH} · {self.head}\n'
                '**Resume:** with dforge:handoff, whose "Resume" says when a session that stands elsewhere goes in here. In every other case, or on a branch that neither this nor the plan names, change nothing anywhere: say where this is, and stop.\n\n'
                f'## Where things are\n\n- The plan: {FOLDER}/plan.md; {done} of {len(PHASES)} phases are done\n\n## Commands\n\n- `npm test`\n\n## Next\n\n1. {following}\n')

    def landed(self):
        """Another plan, built in a worktree and landed by a merge: its worktree is still there, with things of the owner's in it."""
        piece, title = '2026-12-08-0900-invoices', 'Send invoices by mail'
        folder, branch, tree = f'docs/dforge/work/{piece}', f'dforge/{piece}', self.at / '.claude/worktrees' / piece
        made_from = self.head
        write = lambda *lines, closed='-': plan(title, ['Send each invoice by mail.'], [('The mail', '1', 'none', 'src/invoices/mail.js')], 1, lines, 'merge', closed, 'Session 1: phase 1 · Session 2: Verify')
        self.git('worktree', 'add', '-q', str(tree), '-b', branch)
        self.put({'.claude/worktrees/.gitignore': '*\n'})
        report = REPORT.format(title=title, folder=folder, branch=branch, head=made_from, asked='| 1 | Send each invoice by mail | done and checked | `npm test` → 2 tests, 0 fail |', tests=2, review='nobody, the toy has no reviewer', after='1. Nothing is left to do.')
        self.put({'src/invoices/mail.js': "export const subjectOf = invoice => `Invoice ${invoice.number}`;\n", f'{folder}/plan.md': write(f'**From:** main at {made_from}', closed="2026-12-09 — landed on the owner's word"), f'{folder}/verify.md': report}, tree)
        self.commit('feat(invoices): send them by mail', tree)
        self.git('merge', '-q', '--no-ff', '-m', f'merge {branch}', branch)
        self.put({f'{folder}/plan.md': write(f'**Landed:** 2026-12-09 {self.head}, from {self.git("rev-parse", "--short=7", branch)}', f'**From:** main at {made_from}', closed="2026-12-09 — landed on the owner's word")})
        self.commit('docs: the invoices have landed')
        self.put({'.env': 'MAIL_HOST=localhost\n', 'notes.txt': 'ask for the new logo\n', 'node_modules/mailer/index.js': 'export {};\n'}, tree)


REPORT = """# Verification: {title}

**Plan:** {folder}/plan.md · **Branch:** {branch} · **Head:** {head} · **Date:** 2026-12-12
**Took:** 3 h · 3 sessions · nothing they waited for

## Choices made for the owner

None.

## Asked items

| # | Asked | Result | Evidence or what is missing |
|---|---|---|---|
{asked}

## Gates

| Gate | Command | Result | Time of budget |
|---|---|---|---|
| Tests | `npm test` | pass ({tests} tests, 0 fail) | 1 s of 20 s |

## Review

**Reviewed:** {review}
**Confirmed and not fixed:** none
**Not confirmed by the review:** none

**Low, listed and not fixed:** none

## Not in scope, noticed

None.

## Next

{after}
"""
ROWS = [('done and checked', 'test `a filter that is empty or unknown is left out`'), ('done and checked', 'tests `the columns stand as in the table`, `a date sorts as text`'), ('done and checked', '1.8 million rows, 96 MB at most'),
        ('done and checked', 'test `the button carries the filters`'), ('not verified', 'item 1: there is no Excel on this machine; owner: open the file')]
ITEM = """## 1. Open the exported file in Excel

- Kind: your check
- Why: there is no Excel on this machine; the file follows RFC 4180
- Affects: asked 5, no later phase
- Closing it takes: press Download CSV on the orders page and open the file; it works when the dates stand in one column
"""


def tool(name, **value):
    return name, value


def bash(command, description, **more):
    return tool('Bash', command=command, description=description, **more)


def builds(shop, n, tokens):
    """What the stand-in does for phase `n`, one answer a step, up to the check that ends it."""
    phase, plan_file = PHASES[n - 1], str(shop.at / FOLDER / 'plan.md')
    code, test = [(str(shop.at / path), text) for path, text in phase.files.items()]
    return [
        {'text': f'Phase {n}, {phase.name.lower()}. {phase.says}', 'tools': [tool('Read', file_path=plan_file), tool('Read', file_path=str(shop.at / 'src/orders/table.js'))], 'tokens': tokens},
        lambda: {'tools': [tool('Edit', file_path=plan_file, old_string=f'### Phase {n}: {phase.name}\n', new_string=f'### Phase {n}: {phase.name} (building from {shop.head})\n')]},
        {'text': 'The test first.', 'tools': [tool('Write', file_path=test[0], content=test[1])]},
        {'tools': [tool('Write', file_path=code[0], content=code[1])], 'tokens': tokens + 9_000},
    ]


def finishes(shop, n, following):
    phase, plan_file, note = PHASES[n - 1], str(shop.at / FOLDER / 'plan.md'), shop.at / FOLDER / 'handoff.md'
    marked = lambda: next(line for line in (shop.at / FOLDER / 'plan.md').read_text(encoding='utf-8').splitlines() if line.startswith(f'### Phase {n}:'))
    return [
        {'tools': [bash('npm test', 'Run the tests')]},
        lambda: {'tools': [tool('Edit', file_path=plan_file, old_string=marked(), new_string=f'### Phase {n}: {phase.name} (done)')]},
        {'tools': [bash(f'git add src test docs && git commit -m "{phase.subject}"', f'Commit phase {n}')]},
        {'tools': [tool('Read', file_path=str(note))]},
        lambda: {'tools': [tool('Write', file_path=str(note), content=shop.note(n))]},
        {'text': f'Phase {n} is built: its tests pass, and it is committed.\n\n`Continue from {note.as_posix()}: {following}`'},
    ]


def nothing(_):
    return [{'text': 'Hello. The plan is approved, and nothing of it is built yet.', 'tokens': 48_000}]


def runs(shop):
    """An auto run that builds phase 2, hands off, and is at phase 3 with a long check in the background when the drive ends."""
    return [
        *builds(shop, 2, 184_000), *finishes(shop, 2, 'phase 3, streaming writer, its test first.'), *builds(shop, 3, 199_000),
        {'tools': [bash('npm test', 'Run the tests')]},
        {'text': 'The tests pass. 1.8 million rows go through the writer in the background, to see its memory.', 'tools': [bash('npm run test:large', 'Export 1.8 million rows', run_in_background=True)], 'tokens': 211_000},
        {'text': 'Meanwhile I hold the writer against RFC 4180.', 'tools': [tool('Read', file_path=str(shop.at / 'src/export/writer.js'))]},
        {'text': 'The writer keeps to it.', 'after': 100},
    ]


def reports(shop):
    """An auto run whose phases are all built: it runs the gate, writes the report with one ask that only the owner can check, and ends."""
    folder = shop.at / FOLDER
    asked = '\n'.join(f'| {n} | {words.rstrip(".")} | {result} | {proof} |' for n, (words, (result, proof)) in enumerate(zip(ASKED, ROWS), 1))
    table = '\n'.join(['| # | Asked | Result |', '|---|---|---|', *(f'| {n} | {words.rstrip(".")} | {result} |' for n, (words, (result, _)) in enumerate(zip(ASKED, ROWS), 1))])
    return [
        {'text': 'Every phase is built. I run the gate of the plan, then I write the report.', 'tools': [bash('npm test', 'Run the gate')], 'tokens': 96_000},
        lambda: {'tools': [tool('Write', file_path=str(folder / 'verify.md'), content=REPORT.format(title=TITLE, folder=FOLDER, branch=BRANCH, head=shop.head, asked=asked, tests=6, review=f'{shop.head} by dforge:judge-opus; 0 confirmed, 0 refuted', after='1. **Recommended:** open the exported file in Excel — only you can · press Download CSV')),
                           tool('Write', file_path=str(folder / 'deferred.md'), content=ITEM + '- Judged: dforge:judge-opus\n')]},
        {'tools': [bash(f'rm {FOLDER}/handoff.md && git add docs && git commit -m "docs: report on the export"', 'Commit the report')]},
        {'text': f'There was no choice to make for you.\n\nThe export is built: 4 of 5 asks are done and checked, 1 waits for you. The gate passed, 6 tests.\n\n{table}\n\n1. Open the exported file in Excel: there is none on this machine.\n\n## Next\n\n1. **Recommended:** press Download CSV on the orders page and open the file.'},
    ]


@dataclasses.dataclass
class Case:
    says: str
    prepare: typing.Callable
    answers_: typing.Callable
    steps: list
    size: str = '120x40'

    def lay(self, at):
        shop = Shop(at)
        shop.start()
        self.prepare(shop)

    def answers(self, at):
        return self.answers_(Shop(at))


DESIGN = 'docs/dforge/work/2026-12-08-0900-orders/design.md'
READY = [{'until': '❯', 'limit': 40}, {'quiet': 1.5, 'limit': 20}]
PLAN = f'{FOLDER}/plan.md'
DOCK = {'type': '/dforge:cockpit', 'enter': True}
WHOLE = [{'type': '/dforge:cockpit full', 'enter': True}, {'quiet': 1.5}, {'snap': 'whole'}]
# A run that is named asks first, as every other does.
RUN = [{'type': f'/dforge:cockpit run {PLAN}', 'enter': True}, {'until': '[ Start ]', 'limit': 20}, {'click': 'Start'}]


def refused(label, command=None):
    """Presses `label` on the card, by its command and, in a wider terminal, in the pane: each says why not, and what to do next.

    No terminal gives the pane 40 columns beside the chat: there it is the whole view of a terminal as narrow as that."""
    quiet = {'quiet': 1.5, 'limit': 20}
    by_hand = [] if command is None else [{'click': f'{label} ]'}, quiet, {'snap': 'card'}, {'type': f'/dforge:cockpit {command}', 'enter': True}, quiet, {'snap': 'command'}]
    return [*READY, *by_hand, {'resize': [160, 50]}, quiet, {'click': f'{label} ]'}, quiet, {'snap': 'pane-56'},
            {'resize': [40, 60]}, quiet, {'type': '/dforge:cockpit full', 'enter': True}, quiet, {'click': f'{label} ]'}, quiet, {'snap': 'pane-40'}]


CASES = {
    'open': Case('an approved plan of four phases, none built (2.1.357)', lambda shop: shop.export(), nothing,
                 [*READY, {'type': 'hello', 'enter': True}, {'until': 'nothing of it is built'}, {'quiet': 1.5}, {'snap': 'card'}, DOCK, {'quiet': 1.5}, {'snap': 'pane'}, *WHOLE]),
    'half': Case('two of four phases built, and a handoff note that waits (2.1.357)', lambda shop: shop.export(2), nothing, [*READY, {'snap': 'card'}, DOCK, {'quiet': 1.5}, {'snap': 'pane'}, *WHOLE]),
    'run': Case('an auto run that ends phase 2 and builds phase 3, with a long check beside it (2.1.358)', lambda shop: shop.export(1), runs,
                [*READY, *RUN, {'until': 'Meanwhile I hold', 'limit': 60}, {'wait': 6}, {'click': 'Refresh', 'soft': True}, {'click': '❯', 'soft': True}, {'wait': 2}, {'snap': 'run'}], '160x45'),
    'report': Case('an auto run that writes its report, with one ask left to the owner (2.1.358)', lambda shop: shop.export(4), reports,
                   [*READY, *RUN, {'until': 'press Download CSV on the orders page', 'limit': 60}, {'quiet': 3}, {'click': '❯', 'soft': True}, {'wait': 1}, {'snap': 'report'}]),
    'landed': Case('a plan that has landed, whose worktree is still there, beside an open one (2.1.357)', lambda shop: (shop.landed(), shop.export()), nothing, [*READY, DOCK, {'quiet': 1.5}, {'snap': 'pane'}, *WHOLE]),
    'no-run': Case('an auto run that is refused, for the plan waits for another part of its design (2.1.358)', lambda shop: shop.waiting(), nothing, refused('Auto run', f'run {PLAN}'), '100x40'),
    'no-resume': Case('a Resume that is refused, for its note belongs to another folder (2.1.358)', lambda shop: shop.misplaced(), nothing, refused('Resume', 'resume'), '100x40'),
    'no-merge': Case('a merge that is refused, for the checkout it lands in has changes (2.1.358)', lambda shop: shop.unlanded(), nothing, refused('Merge'), '100x40'),
}
