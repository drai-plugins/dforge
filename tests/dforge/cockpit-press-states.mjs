// Every combination of place, plan, report, run, landing and note that Plans and the card can be given, for the table in
// cockpit-press.test.mjs. Plans, reports and records are texts and stored records, each parsed once by the cockpit's own
// readers; how they come together is the cockpit's too, so what the code cannot produce is never made.
import { moreWords } from '../../plugins/dforge/hooks/cockpit/claims.mjs';
import { landingNow, landingOffer, NO_FROM, NO_REMOTE, NOT_KNOWN } from '../../plugins/dforge/hooks/cockpit/landing.mjs';
import { buildingPhases, designSeen, isBehind, isOver, landingState, parseHandoff, parsePlan, parseReport, reportSummary, withItems } from '../../plugins/dforge/hooks/cockpit/model.mjs';
import { noteEndOf, planInWay, runSeen } from '../../plugins/dforge/hooks/cockpit/press.mjs';
import { runFrom } from '../../plugins/dforge/hooks/cockpit/run.mjs';
import { closedAs, D1, D1u, D3a, HALF, ITEMS, NOW, phased, REPORT_TEXT } from './cockpit-states.mjs';

const PIECE = '2026-12-22-0930-export-csv';
export const PATH = `docs/dforge/work/${PIECE}/plan.md`;
export const TREE = `.claude/worktrees/${PIECE}`;
const BRANCH = `dforge/${PIECE}`;
const BG = '5f3a9c1e';

// ---- The six dimensions ----

/** Where the plan is built, seen from this session. `from`: `outside` is the main checkout, `inside` the worktree; `tree`: dforge made it. */
export const PLACES = {
  here: { stands: 'here' },
  'another branch': { stands: 'elsewhere' },
  'the worktree, from outside': { stands: 'elsewhere', tree: true },
  'the worktree, from inside': { stands: 'here', tree: true, isInside: true },
  "the owner's worktree, from outside": { stands: 'elsewhere', isOwners: true },
  "the owner's worktree, from inside": { stands: 'here', isOwners: true, isInside: true },
  'the worktree is gone': { stands: 'gone', tree: true },
  'in Codex': { stands: 'here', line: '**Run:** auto run in Codex since 2026-12-14 14:02' },
  'outside Git': { stands: 'here', isNoGit: true },
};
/** With the one that a press alone tells from `the worktree, from outside`: Plans draws the two alike. */
export const PRESSED_AT = { ...PLACES, 'its own worktree, on another branch': { stands: 'elsewhere', tree: true, isOffBranch: true } };

const STUCK = phased(D1, ['Order row type (done)', 'Column mapping (done)', 'Write the file (done)', 'Delete the old exports (deferred 1)', 'Tidy the store', 'Report the size']);
/** The plan's own text; `isLeft`: its marked phase is from before this session. */
export const STATES = {
  'none on show': { text: null },
  'its file not read': { text: D1, isUnread: true },
  'not approved': { text: D1u.replace('**Approved:** 2026-12-10', '**Approved:** -') },
  'a phase not read': { text: D3a.replace(/### Phase 2: ([^\n]*)/, '### Phase two - $1') },
  'not started': { text: D1u },
  building: { text: HALF },
  'left half': { text: HALF, isLeft: true },
  paused: { text: D1 },
  stuck: { text: STUCK, items: ITEMS },
  built: { text: D3a },
  closed: { text: closedAs(D3a, '2026-12-14 — accepted') },
};

const reviewed = text => text.replace(/## Review[^]*$/, '## Review\n\n**Reviewed:** 9b1e2d0 by dforge:judge-opus\n**Confirmed and not fixed:** none\n**Not confirmed by the review:** none\n');
const clean = reviewed(REPORT_TEXT.replace('| not verified |', '| done and checked |').replace('| gap |', '| done and checked |').replace('pass (also at base: yes)', 'pass'));
const gate = said => clean.replace('| `npm run lint` | pass |', `| \`npm run lint\` | ${said} |`);
export const REPORTS = {
  none: null,
  clean,
  'asks open': reviewed(REPORT_TEXT.replace('pass (also at base: yes)', 'pass')),
  'a gate failed': gate('fail'),
  'a gate on CI': gate('on CI'),
  'a gate in doubt': gate('not run: no such machine here'),
  'not read': '# Verification\n\nIt went well.\n',
};

const RECORD = { plan: PATH, owner: 's1', stampedAt: NOW, state: 'running', planned: 3, cap: 6, sessions: [{ id: 's0' }, { id: 's1' }], phasesDone: 2, head: null, ownerFiles: [], retries: 0, nudged: false };
const stop = over => ({ record: { state: 'stopped', ...over } });
const LIMIT = { kind: 'limit', limit: 'five_hour', resetsAt: NOW + 7_800_000 };
/** The record of the plan's run, or `after`, the mode that its start waits for; `of`: another plan's. */
export const RUNS = {
  none: {},
  'starts after a mode': { after: 'plan mode' },
  on: { record: {} },
  'on in another session': { record: {}, isElsewhere: true },
  'waits for you': { record: { state: 'waiting', waitingFor: 'you' } },
  'waits for a dialog': { record: { state: 'waiting', waitingFor: 'permission prompt' } },
  'stopped by you': stop({ kind: 'owner' }),
  'stopped, needs you': stop({ kind: 'session', reason: 'Phase 3 needs the staging key' }),
  'waits for a limit': stop({ ...LIMIT, auto: true }),
  'set aside': { ...stop({ kind: 'owner' }), isAside: true },
  finished: { record: { state: 'finished' } },
  "another plan's": { ...stop({ kind: 'owner' }), of: 'docs/dforge/work/2026-12-20-1000-other/plan.md' },
};

const FROM = '**From:** main at 1a2b3c4';
const by = (how, ...more) => [FROM, `**Lands by:** ${how}`, ...more];
const INTO = { by: 'merge', into: 'main' };
/** The plan's own lines on its landing, and what was told of it `before`. */
export const LANDINGS = {
  'nothing to land': { lines: [] },
  'keeps its branch': { lines: by('keep') },
  merge: { lines: by('merge') },
  'pull request': { lines: by('pull request') },
  landing: { lines: by('merge'), before: { state: 'landing', ...INTO } },
  'its gates run again': { lines: by('merge'), before: { state: 'moved', ...INTO } },
  'asked how it ended': { lines: by('merge'), before: { state: 'asked', ...INTO } },
  'waits to land': { lines: by('merge'), before: { state: 'waiting', why: 'session 4bdef421 is landing here' } },
  'you stopped it': { lines: by('merge'), before: { state: 'not landed', why: 'you stopped it' } },
  'to mend': { lines: by('merge'), before: { state: 'not landed', why: 'main has a conflict in src/export.ts', isMendable: true } },
  'branch pushed': { lines: by('pull request', '**Pull request:** https://github.com/acme/orders/pull/new/export') },
  'request open': { lines: by('pull request', '**Pull request:** https://github.com/acme/orders/pull/7') },
  merged: { lines: by('merge', '**Landed:** 2026-12-15 in 1a2b3c4') },
  'request merged': { lines: by('pull request', '**Pull request:** https://github.com/acme/orders/pull/7', '**Landed:** 2026-12-15 in 1a2b3c4') },
  'a false Landed line': { lines: by('merge', '**Landed:** 2026-12-15 in 1a2b3c4'), before: { state: 'not landed', why: 'main does not hold 1a2b3c4, though its plan says that it has landed', isMendable: true }, isFalse: true },
};

/** The plan's handoff note: `taken`, by the conversation that went on from it; `isOld`: not written after the report. */
export const NOTES = { none: null, ready: {}, 'in use': { isTaken: true }, 'older than the report': { isOld: true } };
const NOTE = parseHandoff('# Export orders to CSV handoff 2 — 2026-12-12\n\n## Next\n\n1. Phase 3, the streaming writer\n');

// ---- Read once ----

const PARSED = Object.fromEntries(Object.entries(REPORTS).map(([name, text]) => [name, text === null ? null : parseReport(text)]));
const SUMMARY = Object.fromEntries(Object.entries(PARSED).map(([name, report]) => [name, report === null || 'error' in report ? null : reportSummary(report)]));
const memo = make => {
  const known = new Map();
  return (...keys) => {
    const key = keys.join('|');
    if (!known.has(key)) known.set(key, make(...keys));
    return known.get(key);
  };
};
const linesOf = ({ tree, isNoGit, line }) => [...(isNoGit ? [] : [`**Branch:** ${BRANCH}`]), ...(tree ? [`**Worktree:** ${TREE}`] : []), ...(line ? [line] : [])];
/** The plan as its file says it. */
export const planIn = memo((place, state, landing) => {
  const { text, items = [] } = STATES[state];
  const lines = [...linesOf(PRESSED_AT[place]), ...LANDINGS[landing].lines];
  const plan = parsePlan(text.replace(/^(\*\*Approved:\*\*[^\n]*)$/m, `$1${lines.map(line => `\n${line}`).join('')}`));
  return withItems(plan, items);
});
const recordOf = memo(run => (RUNS[run].record === undefined ? null : runFrom({ ...RECORD, ...RUNS[run].record, ...(RUNS[run].of ? { plan: RUNS[run].of } : {}) }, NOW)));

// Where the plan's branch lands from here, as subs.tsx has it: nothing outside Git or with its worktree gone, and from a worktree only with a report that is read.
const landingIn = memo((place, state, report, landing) => {
  const { stands, tree, isInside, isNoGit } = PRESSED_AT[place];
  const plan = planIn(place, state, landing);
  const read = PARSED[report];
  const isRead = SUMMARY[report] !== null;
  if (isNoGit || stands === 'gone') return { land: null, landing: null };
  const isFar = tree === true && stands === 'elsewhere';
  if ((isFar || isInside) && !isRead) return { land: null, landing: null };
  const told = LANDINGS[landing].before;
  const before = told === undefined ? null : LANDINGS[landing].isFalse ? { ...told, falseLine: plan.landed } : told;
  const items = STATES[state].items ?? [];
  const view = landingNow(plan, read, items, before);
  // With a main copy that lands it by hand the offer hangs on the two copies.
  const kind = (isFar || isInside) && view === null ? landingState(plan, plan, read, null) : landingOffer(plan, read, view, items);
  return { land: kind === null ? null : { kind, ...(kind === 'pull request' && landing === 'branch pushed' ? { isUnopened: true } : {}) }, landing: view?.state === 'pull request' ? null : view };
});

const at = record => ({ record, id: BG, now: NOW });
// What the main checkout sees of who builds in the worktree: its report, its run, a session, or none.
function viewOf({ tree, stands }, report, run) {
  if (!tree || stands !== 'elsewhere') return null;
  if (SUMMARY[report] !== null) return { kind: 'report', summary: SUMMARY[report] };
  if (RUNS[run].after !== undefined) return { kind: 'starting' };
  const more = PARSED[report] === null ? {} : { isReported: true };
  if (run === 'on in another session') return { kind: 'session', id: BG, ...more };
  if (run === 'set aside') return { kind: 'unlisted', ...more };
  return recordOf(run) === null || RUNS[run].of !== undefined ? { kind: 'none', said: null, ...more } : { kind: 'run', ...at(recordOf(run)), ...more };
}

/** What Plans and the card are given of one combination. `isTerminal`: a mod can clear the conversation there alone. */
export function seenAt({ place, state, report, run, landing, note }, isTerminal = true) {
  const { stands: drawn, tree, isNoGit } = PRESSED_AT[place];
  const own = RUNS[run];
  const record = recordOf(run);
  const isLive = record !== null && ['running', 'waiting'].includes(record.state);
  const isOwn = own.of === undefined;
  // A live run of this session's plan stands here on whatever branch its phase tries things.
  const stands = isLive && isOwn && !own.isElsewhere && !tree ? 'here' : drawn;
  const isFar = tree === true && stands === 'elsewhere';
  const read = isFar ? null : PARSED[report];
  const shownRun = record === null || own.isAside || isFar ? null : { run: record, isElsewhere: own.isElsewhere === true, isTurnRunning: false, retryAt: null };
  if (STATES[state].text === null) return { shown: null, shownRun, notes: NOTES[note] === null ? [] : [{ name: 'Export orders to CSV', step: NOTE.step }] };
  const plan = planIn(place, state, landing);
  const { isUnread = false, isLeft = false } = STATES[state];
  const aside = own.isAside === true && !isFar ? record : null;
  const given = NOTES[note];
  const isListed = given !== null && !isBehind({ isOver: isOver(plan, read), reportedAt: read === null ? null : 1 }, given.isOld ? 1 : 2);
  const usedPlan = shownRun !== null && (isLive || record.auto === true) ? record.plan : null;
  const phases = buildingPhases(plan.phases);
  return {
    shownRun,
    // Whether anything goes on from the plan's note, as a Resume reads it.
    way: given === null || isUnread ? null : planInWay({ plan, isOver: isOver(plan, read), reportedAt: read === null ? null : 1 }, PATH, given.isOld ? 1 : 2),
    shown: {
      plan: isUnread ? null : plan,
      path: PATH,
      note: given === null ? null : NOTE,
      error: isUnread ? 'unreadable' : null,
      last: isUnread ? plan : null,
      deferred: null,
      report: read,
      run: runSeen({ shownRun, aside, path: PATH, stands, isRead: !isUnread, isTerminal }),
      now: NOW,
      isLeft: isLeft && !isUnread && plan.closed === null && phases.length > 0 && (shownRun === null || !isOwn || record.state === 'finished'),
      stands,
      worktree: viewOf({ tree, stands }, report, run),
      ...landingIn(place, state, report, landing),
      startsAfter: own.after ?? null,
      noteEnd: noteEndOf({ isUsed: usedPlan === PATH, isTaken: isListed && given.isTaken === true, isReady: isListed && isTerminal }),
    },
  };
}

// ---- The reasons of the moment ----

/** What a press reads on top of that, with nothing in its way. */
export const CALM = { lands: null, isWriting: false, runsUnread: null, atWork: null, builds: null, waitsFor: [], blocker: null, isCodexTold: false, mode: 'auto', changes: { files: [], folders: {}, conflicts: { n: 0, words: '' } }, isOlder: false, hasLeft: null, stood: 'a1', isAnswered: false, isBackground: false, standsThere: null, hasRunThere: false, busy: null, runInWay: null, way: null, isInto: true, hasTalked: true, begun: null, sending: null, isTurnDue: false, design: designSeen('**Status:** not planned'), hasPlan: false, picked: { n: 1, unfinished: null }, isOnBranch: true, build: null, landsAs: 'home', offBase: null, dirty: null, claim: null, ownWords: null, hasRemote: true, answers: null, outcome: { kind: 'land', why: null }, mayLand: true, base: null, along: null, nextOnIt: null, tip: '1a2b3c4d', uncovered: null, unreviewed: null, swept: null, missing: null, offBranch: null };
const OTHER_RUN = runFrom({ ...RECORD, plan: 'docs/dforge/work/2026-12-20-1000-other/plan.md' }, NOW);
/** Each reason that one press can meet. `on`: what it changes of the record that was read, where there is one. */
export const REASONS = {
  'this session lands another': { lands: { title: 'Other plan', command: 'dforge:cockpit' } },
  'a handoff is being written': { isWriting: true },
  'the runs cannot be read': { runsUnread: '/repo/docs/dforge/state/runs/main.json' },
  'a session is at work': { atWork: { id: 'bbbb2222', isTold: false } },
  'that session was named before': { atWork: { id: 'bbbb2222', isTold: true } },
  'this session builds elsewhere': { builds: OTHER_RUN },
  'a part has no report': { waitsFor: ['1 Kernels'] },
  'two parts have none, one landed elsewhere': { waitsFor: ['1 Kernels', 'B — Net', { label: '2 Hosts', landedIn: 'feat/x' }] },
  'a part landed elsewhere': { waitsFor: [{ label: '2 Hosts', landedIn: 'feat/x' }] },
  'another build on the branch': { blocker: 'Search roadmap' },
  'plan mode': { mode: 'plan' },
  dontAsk: { mode: 'dontAsk' },
  'the changes cannot be read': { changes: { files: null, folders: {}, conflicts: { n: 0, words: '' } } },
  'a merge has conflicts': { changes: { files: ['src/a.ts', 'src/b.ts'], folders: {}, conflicts: { n: 2, words: 'src/a.ts, src/b.ts' } } },
  'an older dforge has it': { isOlder: true },
  'its session stands elsewhere': { hasLeft: '/repo/.claude/worktrees/x' },
  'the text changed': { stood: 'b2' },
  'its last turn goes on': { on: { isTurnOn: true } },
  'it is another run': { on: { isAsked: false } },
  'it stopped anew': { on: { isSame: false } },
  'its files are listed by nobody': { on: { run: { leftFiles: undefined } } },
  'typed, not pressed': { isTyped: true },
  'this session is a background one': { isBackground: true },
  'the sessions cannot be listed': { standsThere: 'unread' },
  'a session stands in the worktree': { standsThere: { id: 'bbbb2222', worktree: '/repo/.claude/worktrees/x' } },
  'its run has stopped there': { hasRunThere: true },
  'a dialog is open': { busy: { is: 'dialog' } },
  'its turn runs': { busy: { is: 'turn' } },
  'an agent runs': { busy: { is: 'agent', name: 'Map the code' } },
  'a command runs': { busy: { is: 'command', name: 'npm test' } },
  'text is not sent': { busy: { is: 'text' } },
  'a run is on there': { runInWay: { title: 'Other plan' } },
  'a last turn goes on there': { runInWay: { title: null } },
  'nothing was said': { hasTalked: false },
  'a turn began meanwhile': { begun: 'turn' },
  'a start is on its way': { begun: 'start' },
  'a prompt is being sent': { sending: 'prompt' },
  'the session is leaving': { sending: 'leave' },
  'a prompt has gone in': { isTurnDue: true },
  'no item is picked': { picked: { n: 0, unfinished: null } },
  'an item of a plan that is not finished': { picked: { n: 1, unfinished: 'Other plan' } },
  'a build stands where the plan goes': { build: { title: 'Other plan', place: 'the main checkout' } },
  'another branch is out where it lands': { offBase: { place: 'the main checkout', now: 'feat/x', wanted: 'main' } },
  'files lie changed where it lands': { dirty: { place: 'the main checkout', n: 2, names: 'src/a.mjs, README.md' } },
  'another session lands there': { claim: { session: '7c1d0e2a-1111', at: NOW, isTold: false } },
  'that claim was told before': { claim: { session: '7c1d0e2a-1111', at: NOW, isTold: true } },
  "the copy there has the owner's words": { ownWords: { said: moreWords(['7. Sort it']), isTold: false } },
  'those words were told before': { ownWords: { said: moreWords(['7. Sort it']), isTold: true } },
  'Git knows no remote': { hasRemote: false },
  'it cannot be landed from here': { landsAs: 'elsewhere' },
  'an answer of the plan was changed': { answers: 'line 1 of its Approvals is not as you answered it' },
  'the report keeps its branch': { outcome: { kind: 'kept', why: 'ask 2 is not done' } },
  'the report is not read': { outcome: null },
  'landings are turned off': { mayLand: false },
  "its branch was made from another plan's": { base: 'its branch was made from dforge/base, not from main' },
  'nobody knows the branch to land on': { base: NOT_KNOWN },
  'its From line is missing': { base: NO_FROM },
  'nothing is there to push to': { base: NO_REMOTE },
  'another plan goes on its branch': { nextOnIt: 'Other plan' },
  'its branch is gone': { tip: null },
  'the report does not cover it': { uncovered: 'its report does not cover cccc000' },
  'the review did not read it': { unreviewed: 'its review did not read cccc000' },
  "its commits hold the owner's files": { swept: 'its commits hold src/a.ts, which had uncommitted changes of yours' },
  'git lists no files of its commits': { swept: 'unread' },
  'a file of it is not committed': { missing: 'src/a.ts is not committed where it was built' },
  'nobody can say what is not committed': { missing: 'unread' },
  'its design is over': { design: designSeen('**Status:** dropped') },
  'its design is not read': { design: designSeen(null) },
  'its plan was written since': { hasPlan: true },
  ...Object.fromEntries([
    { is: 'note gone', plan: PATH }, { is: 'note gone', plan: null }, { is: 'note unread', plan: PATH }, { is: 'note unread', plan: null }, { is: 'note changed' }, { is: 'plan unread' }, { is: 'plan closed' }, { is: 'plan reported', path: PATH }, { is: 'branch unread' },
    { is: 'folder', line: "Paste this: cd '/other'; claude 'Continue from /other/handoff.md'" }, { is: 'branch', branch: 'feat/other', now: 'main' }, { is: 'branch', branch: null, now: 'main' }, { is: 'branch', branch: 'feat/other', now: null }, { is: 'unknown', note: '/repo/handoff.md' },
    { is: 'design gone' }, { is: 'run', run: { title: 'Other plan' } }, { is: 'elsewhere', path: PATH, stands: 'gone', plan: { worktree: TREE, branch: BRANCH } }, { is: 'elsewhere', path: PATH, stands: 'elsewhere', plan: { worktree: TREE, branch: BRANCH } }, { is: 'elsewhere', path: PATH, stands: 'elsewhere', plan: { worktree: null, branch: BRANCH } },
  ].map(way => [`way: ${JSON.stringify(way)}`, { way }])),
};
/** What a press goes by: the facts of Plans, `seen` by seenAt, the record of the run as it was read, and the reasons of the moment by their names. */
export function pressedAt(one, reasons = [], isTerminal = true, { shown, shownRun, way = null } = seenAt(one, isTerminal)) {
  const { on: { run: changed = {}, ...on } = {}, ...more } = Object.assign({}, ...reasons.map(name => REASONS[name]));
  const record = shownRun?.run ?? null;
  const isHere = shownRun !== null && !shownRun.isElsewhere && record.state !== 'stopped';
  const onRecord = record === null ? null : { run: { leftFiles: [], stood: 'a1', ...record, ...changed }, isHere, isAtWork: false, isTurnOn: false, isAsked: true, isSame: true, title: RUNS[one.run].of ? 'Other plan' : 'Export orders to CSV', ...on };
  return { ...shown, isOffBranch: PRESSED_AT[one.place].isOffBranch === true, isTerminal, ...CALM, way, onRecord, ...more };
}
