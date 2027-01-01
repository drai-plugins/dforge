// What a press may do: the one function from the facts to the buttons that stand, and to why a press does not go.
import { landingHereWords, mergeClaimWords, noteClaimWords } from './claims.mjs';
import { planItemsPrompt } from './deferred.mjs';
import { pressPrompt } from './handoff.mjs';
import { asksLeft, asksLeftWords, gateDoubt, gateWhy, isLandingOn as isUnderWayIn, neverLands, NO_FROM, NO_REMOTE, NOT_KNOWN, offerOf, YOU_STOPPED } from './landing.mjs';
import { buildingPhases, isBehind, phaseWords, pieceName } from './model.mjs';
import { branchWords, codexSays, cutText, handoffPrompt, isLimitWait, isUnderWay as isGoing, landingPrompt, newSessionPrompt, sessionWords, stopWords, waitsWords } from './run.mjs';
import { withoutControls } from './meter.mjs';

// ---- What the pane knows of a run and a note ----

/** What the pane knows of an auto run of the plan on show: its record with who holds it, 'offer' where the place for one is free, null where it is not. Whether the plan itself may have one the rules below say. */
export function runSeen({ shownRun, aside = null, path, stands, isRead, isTerminal }) {
  if (stands !== 'here') return null;
  if (shownRun !== null && shownRun.run.plan === path) {
    return { record: shownRun.run, isElsewhere: shownRun.isElsewhere, isTurnRunning: shownRun.isTurnRunning, canGoOn: isTerminal, retryAt: shownRun.retryAt };
  }
  if (aside !== null) return { record: aside, isElsewhere: false, isTurnRunning: false, canGoOn: false, retryAt: null, isAside: true };
  return isTerminal && isRead && (shownRun === null || shownRun.run.state === 'finished') ? 'offer' : null;
}

/** What stands beside the plan's note: who has it, 'main' or `{ at }` for its Resume, null where it has none. */
export const noteEndOf = ({ isUsed, isTaken, isReady, at = null }) => (isUsed ? 'used' : isTaken ? 'here' : !isReady ? null : at === null ? 'main' : { at });

// ---- What a report leaves open ----

const counted = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
// "no row for ask 6 in the report", "the gate "Lint" failed: see the report"
const inReport = why => `${why}${why.startsWith('no ') ? ' in' : ': see'} the report`;

// What a report leaves open and why, the asks before the gates; null for nothing.
function leftInReport(plan, report, isToLand) {
  const gatesIn = one => (report.gateRows ?? []).filter(({ result, said }) => result === one && said !== '');
  const asks = asksLeft(plan, report);
  const n = asks.open.length + asks.missing.length;
  if (n > 0) return { words: `${counted(n, 'ask')} open`, why: inReport(asksLeftWords(asks)) };
  const gate = gateWhy(plan, report);
  if (gate !== null) return { words: gate.endsWith(' failed') ? `${counted(gatesIn('fail').length, 'gate')} failed` : 'gates open', why: inReport(gate) };
  const doubt = gateDoubt(plan, report, false);
  if (doubt !== null) return { words: `${counted(gatesIn('doubt').length, 'gate')} in doubt`, why: doubt };
  // Where the branch lands, its landing says what still runs on CI.
  const onCi = isToLand ? [] : gatesIn('ci');
  return onCi.length === 0 ? null : { words: `${counted(onCi.length, 'gate')} on CI`, why: `the gate "${onCi[0].name}" is still on CI` };
}

// The same of one in a worktree, of which only the counts are known here.
function leftThere({ done, total, gatesPass, gatesTotal, gatesOnCi = 0 }) {
  const why = 'see the report in its worktree';
  const gates = gatesTotal - gatesPass - gatesOnCi;
  if (total > done) return { words: `${counted(total - done, 'ask')} open`, why };
  return gates > 0 ? { words: `${counted(gates, 'gate')} not passed`, why } : null;
}

/** What the plan's report leaves open, in words, and why; null for nothing. Of one in a worktree only the counts are known here. */
export const leftOpen = ({ plan, report, worktree = null, land }) => (report !== null ? leftInReport(plan, report, land != null) : worktree?.summary === undefined ? null : leftThere(worktree.summary));

// ---- The facts in the words of the rules ----

const recordOf = ({ run }) => (run === null || run === 'offer' || run.record.state === 'finished' ? null : run.record);
const isUnread = f => f.error !== null || f.plan === null;
const isClosed = f => f.plan?.closed != null;
const isLanded = f => f.plan?.landed != null;
/** The plan's path where it is built, for a line that a session goes on by. A session in the plan's own worktree has the file beside it, whatever branch is out. */
export const builtAt = ({ plan, path, stands, isOffBranch = false }) => (stands === 'elsewhere' && plan.worktree !== null && !isOffBranch ? `${plan.worktree}/${path}` : path);
const hasReport = f => f.report !== null || f.worktree?.kind === 'report' || f.worktree?.isReported === true;
const isLandingOn = ({ landing }) => isUnderWayIn(landing);
/** Whether the plan's work is over for a run: nothing of it is gone on with. */
const isDone = f => isClosed(f) || isLanded(f) || hasReport(f);
const isUnderWay = f => ['running', 'waiting'].includes(recordOf(f)?.state) || recordOf(f)?.auto === true;
const isAside = f => f.run?.isAside === true;

const isUnreadReport = f => f.report !== null && 'error' in f.report;
/** Whether the report ends the run: one that cannot be read ends none, for Verify is owed, unless the branch is landing by now. */
const endsRun = f => hasReport(f) && !(isUnreadReport(f) && !isLandingOn(f));
/** Whether the plan's own run says how it stands: one under way does, one that has stopped only until a report ends it or the plan has landed, which then say more. */
export const isRunTold = f => recordOf(f) !== null && (isUnderWay(f) || f.run.isElsewhere || !(isLanded(f) || endsRun(f)));

// A run at work whose report is there already has not finished: its last turn goes on, and what comes of it is the cockpit's to begin.
const atWork = f => (recordOf(f)?.state === 'running' ? { ...f, land: null, landing: null } : f);

// ---- Why a press does not go ----

/** Made here alone: `why`, and `next`, the one step that leads on. `there` and `codex`: the same for a reader elsewhere, where it is not worked out of these. */
const refuse = (why, next, more = {}) => ({ why, next, ...more });
const SAY_NEXT = { act: 'Say what you want to build next' };
const LAND = ['Merge', 'Pull request'];

const STOP_IT = 'stop it with /dforge:cockpit stop';
/** `lead`, or Stop: its button where that stands, else the command that ends what is on from anywhere. */
const orStop = (f, lead) => (!f.isTyped && offersOf(f).includes('Stop') ? { act: `${lead}, or press Stop`, press: ['Stop'] } : { act: `${lead}, or ${STOP_IT}` });

const sayContinue = f => ({ say: PROMPTS.Continue({ path: f.plan == null ? f.path : builtAt(f) }) });
const over = { why: 'It is over:', next: { act: 'see Plans' } };

/** What a plan that is built and verified still has to come: its landing, in each of its states. */
function verified(f) {
  if (isLandingOn(f)) return refuse('It is built, and its branch is landing.', orStop(f, 'Wait for it'), { there: over });
  const offered = offersOf(f);
  // Of a plan that is not on show nobody has looked where its branch lands.
  if (f.land === undefined) return refuse('It is built and verified.', sayContinue(f), { there: over });
  if (offered.includes('It is merged')) return refuse('It is built, and its pull request is open.', { press: ['It is merged'], when: 'once it is' }, { there: over });
  return refuse('It is built and verified.', offered.includes('Merge') ? { press: LAND } : SAY_NEXT, { there: over });
}

const builtElsewhere = f => {
  const { worktree, branch } = f.plan;
  if (f.stands === 'gone') return refuse('Its worktree is gone:', { act: `say Continue ${pieceName(f.path)}` });
  // In its own worktree with another branch out it is the branch that is in the way: the session is where it was built.
  if (worktree === null || f.isOffBranch === true) {
    const on = withoutControls(branch);
    return refuse(`Built on ${on}.`, { act: 'Switch to that branch, then start it' }, { there: { why: `Its worktree stands on another branch, not on ${on}.`, next: { act: 'Switch it there', isAgain: true } } });
  }
  const id = f.worktree?.id;
  const there = { why: `Built in ${worktree}, and its session stands elsewhere.`, next: { act: 'Start it there' } };
  if (id !== undefined) return refuse(`Built in ${worktree}.`, { type: `claude attach ${id}`, lead: 'Look in with' }, { there });
  return refuse(`Built in ${worktree}.`, offersOf(f).includes('Run in background') ? { press: ['Run in background'], when: ', or start it there' } : { act: 'Start it there' }, { there });
};

const halfBuilt = f => {
  const building = buildingPhases(f.plan.phases);
  const words = phaseWords(building);
  const isOne = building.length === 1;
  return refuse(`${words[0].toUpperCase()}${words.slice(1)} ${isOne ? 'is' : 'are'} half built:`, { act: `finish ${isOne ? 'it' : 'them'}, or say Continue ${pieceName(f.path)}` });
};

const reportWhy = f => (isUnreadReport(f) || f.worktree?.isReported === true ? 'it cannot be read' : (leftOpen(f)?.why ?? null));

// ---- The rules ----
// Each in the order that it is asked in: `holds`, with the facts there are; `says`, why the press does not go.
// `hides`: it makes no sense in this state, so its button does not stand.
// `needs`: the facts of the moment that it goes by, each `undefined` until a press has read it.
// `when`: it is asked only then. `by`: of these askers alone, `press`, `goOn`, `follows` and `landing`; of each without it.
// `isFirst`: it is asked before the press touches anything; `isOfRecord`: later, and again inside the change of the record. `stays`: what it says stands until the next press.

const hides = (holds, says, needs) => ({ holds, says, hides: true, needs });

const LOOK_WHOLE = { act: 'Look whether it is there and whole', isAgain: true };
const FILE = hides(isUnread, f => refuse(`${withoutControls(f.path)} cannot be read.`, LOOK_WHOLE), ['plan']);
const CLOSED = hides(isClosed, () => refuse('It is closed.', SAY_NEXT, { there: over }));
const LANDED = hides(isLanded, () => refuse('It has landed.', SAY_NEXT, { there: over }));
const REPORTED = hides(hasReport, f => {
  const why = reportWhy(f);
  return { ...(why === null ? verified(f) : refuse(`It has a report: ${withoutControls(why)}.`, sayContinue(f), { there: over })), codex: { why: 'It has a report.', next: sayContinue(f) } };
});
/** One that leaves nothing open: no session has anything left to build. */
const VERIFIED = { ...REPORTED, holds: f => hasReport(f) && reportWhy(f) === null };
const REPORT_READ = { ...REPORTED, holds: endsRun };
// A landing, or a request, is told of a plan that is built, also while a merge has its report aside.
const LANDS = hides(f => landingSeen(f) !== null, verified);
/** The same for a session that may take up what the report leaves open: a landing that is on, and a request, go first. */
const LANDS_NOW = { ...LANDS, holds: f => landingSeen(f) !== null && (reportWhy(f) === null || isLandingOn(f) || landingSeen(f).state === 'pull request') };
const TERMINAL = hides(f => f.isTerminal === false, () => refuse('Only in the terminal.', { act: 'Open this project there' }));
const NOT_APPROVED = hides(f => f.plan.approved === null, f => refuse('Not approved.', { act: `Read ${withoutControls(f.path)}, then say that it is approved` }, {
  there: { why: 'It is not approved.', next: { act: `Read ${withoutControls(f.path)} in its worktree`, isAgain: true } },
  codex: { why: 'Not approved.', next: { act: `Read ${withoutControls(f.path)}, say that it is approved`, isAgain: true } },
}));
const ELSEWHERE = hides(f => f.stands !== 'here', builtElsewhere);
/** What has its report is said ahead of where it was built: "start it there" would offer it again. */
const doneThere = rule => ({ ...rule, holds: f => f.stands !== 'here' && rule.holds(f) });
const PHASE_UNREAD = hides(f => (f.plan.phasesUnread ?? []).length > 0, f => refuse(`A phase of the plan is not read, so a run would leave it out: "${cutText(withoutControls(f.plan.phasesUnread[0]), 60)}".`, { act: 'Write "### Phase <n>: <name>" there' }));
const PHASES_ARE = 'Write the phases as "### Phase <n>: <name>" under "## Phases"';
const NO_PHASES = hides(f => (f.plan.phases ?? []).length === 0, () => refuse('No "## Phases" read.', { act: PHASES_ARE }, { there: { why: 'No "## Phases" read.', next: { act: `${PHASES_ARE} in its worktree`, isAgain: true } }, codex: { why: 'No "## Phases" read.', next: { act: PHASES_ARE.replace('the phases', 'them'), isAgain: true } } }));
const HALF_BUILT = hides(f => buildingPhases(f.plan.phases).length > 0, halfBuilt);

// ---- The same, of the moment ----

const LOOK_AGAIN = { act: 'Look at how it stands now', isStill: true };
const isLive = run => run.state === 'running' || run.state === 'waiting';
/** A run that is on in this session. */
const isOn = (f, run) => refuse(`The auto run is on: ${sessionWords(run)}.`, orStop(f, 'Let it end'), { there: { why: 'An auto run is on in its session.', next: { act: 'Let it end', isAgain: true } } });
/** What another session has, by the names of its record; said too where the claim of a start did not hold. */
const inOther = () => refuse('A run is on in another session.', { act: `Let it end, or ${STOP_IT}` }, { there: { why: 'A run is on in another session of its worktree.', next: { act: 'Let it end', isAgain: true } } });

/** This session carries out a landing, which everything else in it waits for. */
export const landsFirst = ({ title, command }) => refuse(`this session lands "${withoutControls(title)}":`, { act: `let it end, or end it with /${command} stop` }, { there: { why: `Its session lands "${withoutControls(title)}" first.`, next: { wait: 'once that is over' } } });
/** The session writes the note of a Hand off. */
export const noteBeingWritten = () => refuse('a handoff is being written.', { act: `Wait for it, or ${STOP_IT}` }, { there: { why: 'Its session writes a handoff.', next: { wait: 'once that is over' } } });
const THIS_LANDS = { isFirst: true, needs: ['lands'], holds: f => f.lands !== null, says: f => landsFirst(f.lands) };
const WRITING = { isFirst: true, needs: ['isWriting'], holds: f => f.isWriting, says: () => noteBeingWritten() };
const RUNS_UNREAD = { isFirst: true, by: ['follows'], needs: ['runsUnread'], holds: f => f.runsUnread !== null, says: f => runsUnread(f.runsUnread) };
/** Another session of this profile in the middle of a turn in the checkout. Once it is told its second press goes, and of nobody else's. */
const AT_WORK = { isFirst: true, by: ['press'], needs: ['atWork'], holds: f => f.atWork !== null && !f.atWork.isTold, says: ({ atWork: { id } }) => refuse(`session ${id} is at work in this checkout, and both would change its files.`, { act: 'Start it again to run beside it' }, { again: 'atWork', there: { why: `Session ${id} is at work in its worktree already, and both would change its files.`, next: { wait: 'once that has ended' } } }) };
const BUILDS_ELSEWHERE = { isFirst: true, needs: ['builds'], holds: f => f.builds !== null, says: f => isOn({ ...f, isTyped: true }, f.builds) };
const IS_ON = { needs: ['onRecord'], holds: f => f.onRecord !== null && isLive(f.onRecord.run), says: f => (f.onRecord.isHere ? isOn(f, f.onRecord.run) : inOther()) };
const IS_STOPPED = { needs: ['onRecord'], holds: f => f.onRecord?.run.state === 'stopped', says: ({ onRecord: { title } }) => refuse(`The auto run of "${withoutControls(title)}" is stopped in this checkout.`, { act: 'Go on with it or dismiss it first: /dforge:cockpit run asks which' }, { there: { why: `The auto run of "${withoutControls(title)}" is stopped in its worktree.`, next: { act: 'Go on with that one or dismiss it there', isAgain: true } } }) };
const BLOCKED = { needs: ['blocker'], holds: f => f.blocker !== null, says: f => refuse(`"${withoutControls(f.blocker)}" is being built on this branch.`, { act: 'Switch to a branch for this one, build it in a worktree, or finish or close that one first' }, { there: { why: `"${withoutControls(f.blocker)}" is being built in its worktree already.`, next: { act: 'Let that end, then start this one' } } }) };
/** The plan's Run line says that Codex has it, and nothing stamps that line: told once in this session, every asker goes. */
const IN_CODEX = { needs: ['isCodexTold'], when: f => f.plan.codexRun != null, holds: f => !f.isCodexTold, says: f => {
  const said = codexSays(f.plan.codexRun);
  const why = `T${said.slice(1)}.`;
  return refuse(why, { act: 'If that run is over, press again to start all the same' }, { again: 'codex', there: { why, next: { act: 'If that run is over, start it again to go all the same' } } });
} };
const MODES = { plan: 'Plan mode cannot build.', dontAsk: 'dontAsk mode denies what needs a prompt.' };
/** Whether the permission mode keeps a run from its work. */
export const isModeInWay = mode => Object.hasOwn(MODES, mode ?? '');
const MODE = { needs: ['mode'], holds: f => isModeInWay(f.mode), shown: true, says: f => refuse(MODES[f.mode], { act: 'Change it with shift+tab, then ask again' }, { there: { why: MODES[f.mode], next: { act: 'Change the mode of its session', isAgain: true } } }) };
const CHANGES = { needs: ['changes'], holds: f => f.changes.files === null, says: () => refuse('the uncommitted changes cannot be read, and a run has to know which are yours.', { act: 'Run git status here, mend what it says', isAgain: true }, { there: { why: 'the uncommitted changes in its worktree cannot be read, and a run has to know which are yours.', next: { act: 'Run git status there, mend what it says', isAgain: true } } }) };
const CONFLICTS = { needs: ['changes'], holds: f => f.changes.conflicts.n > 0, says: ({ changes: { conflicts } }) => refuse(`${conflicts.words} ${conflicts.n === 1 ? 'has' : 'have'} conflicts of a merge that is not finished.`, { act: 'Finish it or abort it first' }) };

// Of a run that has stopped. Its files are asked about where its session gave no list of them; one still at work here lists them when it is done.
const TURN_ELSEWHERE = { isOfRecord: true, needs: ['onRecord'], holds: f => f.onRecord?.isTurnOn === true, says: () => refuse('Its last session still finishes its turn:', { act: 'go on once that ends' }) };
const OLDER = { needs: ['isOlder'], holds: f => f.isOlder, says: () => olderRun() };
const UNLISTED = { ...CHANGES, when: f => f.onRecord !== null && f.onRecord.run.leftFiles === undefined && !f.onRecord.isAtWork };
const STILL = { isFirst: true, needs: ['onRecord'] };
const NOT_STOPPED = { ...STILL, holds: f => f.onRecord?.run.state !== 'stopped', says: () => refuse('it is no longer stopped.', LOOK_AGAIN) };
/** The cockpit's own Go on compares with the very stop that it was due for. */
const TAKEN_BACK = { ...STILL, by: ['goOn'], holds: f => !f.onRecord.isSame, says: () => refuse('you stopped it or went on with it meanwhile.', LOOK_AGAIN) };
const NOT_ASKED_RUN = { ...STILL, holds: f => !f.onRecord.isAsked, says: () => refuse('the run is no longer the one you were asked about.', { act: 'Ask again' }) };
const NOT_HERE = { ...STILL, holds: f => !f.onRecord.isHere, says: () => refuse('this session has the run no longer.', { act: 'Ask again' }) };
const HAS_LEFT = { ...STILL, needs: ['hasLeft'], holds: f => f.hasLeft !== null, says: f => refuse(`${stopWords({ ...f.onRecord.run, kind: 'moved' }, 0)}.`, { act: `Go on with it from a session in ${withoutControls(f.hasLeft)}` }) };
const TEXT_CHANGED = { by: ['goOn'], needs: ['stood'], holds: f => f.onRecord.run.stood !== undefined && f.onRecord.run.stood !== f.stood, says: () => refuse("the plan's text changed while it waited (you, or another session).", { act: 'Go on with /dforge:cockpit run, or press a in the cockpit' }) };
const NOT_ANSWERED = { needs: ['isAnswered'], holds: f => f.onRecord.run.leftFiles === undefined && !f.isAnswered && !f.onRecord.isHere, says: () => refuse('its files are no longer as you were asked.', { act: 'Ask again' }) };

// Of a start in the background. Its session goes by the rules of a start itself, in the worktree, and its word is told here: these keep one from standing there with no work.
const IS_BACKGROUND = { needs: ['isBackground'], holds: f => f.isBackground, says: () => refuse('this session is itself a background session, and claude --bg from it reaches a hidden second service.', { act: 'Start it from a session in a terminal of yours' }) };
/** `standsThere`: the session that stands in the worktree, null for none, `unread` where nobody can say. */
const LIST_UNREAD = { needs: ['standsThere'], holds: f => f.standsThere === 'unread', says: () => refuse('claude agents could not be read, and a session may stand there already.', { act: 'Run claude agents in a terminal, mend what it says', isAgain: true }) };
const STANDS_THERE = { needs: ['standsThere'], holds: f => f.standsThere !== null, says: ({ standsThere: { id, worktree } }) => refuse(`session ${id} already stands in ${withoutControls(worktree)}.`, { type: `claude attach ${id}`, lead: 'Look in with' }) };
/** The row of a plan in a worktree does not say these, so the button stands and its press does. */
const saidAtPress = rule => ({ ...rule, hides: false });
/** What a first run is refused for and a stopped one is not: looked for there only where it would count. */
const unlessRunThere = rule => ({ ...saidAtPress(rule), needs: ['hasRunThere'], when: rule.holds, holds: f => rule.holds(f) && f.hasRunThere !== true });

// ---- Resume and Hand off, which clear the conversation ----

/** A turn runs here, or is about to. */
export const stillWorking = () => refuse('this session is still working.', { wait: 'once its turn is over' });
/** A start or another press is on its way. */
export const startDue = () => refuse('a start is already on its way.', { act: `Wait for it, or ${STOP_IT}` });
const BUSY_WITH = {
  dialog: () => refuse('a dialog is open:', { act: 'answer it first' }),
  turn: stillWorking,
  agent: ({ name }) => refuse(`${name} still runs.`, { wait: 'once it has ended' }),
  command: ({ name }) => refuse(`a background command still runs (${name}).`, { act: 'Press again once it has ended, or stop it: ↓, Enter, x' }, { ended: { why: `a background command still runs (${name}).`, next: { press: LAND, when: 'once it has ended, or stop it: ↓, Enter, x' } } }),
  text: () => refuse('the input holds text you have not sent.', { act: 'Send or clear it', isAgain: true }),
};
/** What this session is in the middle of, so that nothing may be cleared in it. */
export const busyWith = busy => BUSY_WITH[busy.is](busy);
/** An auto run is on in the checkout, or, with no `title`, the last turn of one that has stopped still goes on elsewhere. */
export const runThere = ({ title }) => (title === null ? refuse('its last session still finishes its turn elsewhere.', { wait: 'once that turn is over' }) : refuse(`the auto run of "${title}" is on.`, { act: 'Stop it first' }));

const goOnWith = plan => (plan === null ? { act: 'Say what to go on with' } : sayContinue({ path: plan }));
/** What a look at the note or the step that a Resume goes on from finds in its way, by its name. */
const NO_WAY = {
  'note gone': ({ plan }) => refuse('the note is gone.', goOnWith(plan)),
  'note unread': ({ plan }) => refuse('the note cannot be read.', goOnWith(plan)),
  'note changed': () => refuse('the note has changed:', { act: 'look again' }),
  'plan unread': () => refuse('its plan cannot be read.', LOOK_WHOLE),
  'plan closed': () => refuse('its plan is closed.', SAY_NEXT),
  'plan reported': ({ path }) => refuse('its plan has a report.', sayContinue({ path })),
  'branch unread': () => refuse('the branch of this checkout cannot be read.', { act: 'Run git status here, mend what it says', isAgain: true }),
  folder: ({ line }) => refuse('it belongs to another folder.', { paste: line }),
  branch: ({ branch, now }) => refuse(`it belongs to ${branch === null ? '' : 'branch '}${branchWords(branch)}; this is ${branchWords(now)}.`, { act: `Switch to ${branch === null ? 'the commit that its Where line names' : branchWords(branch)}`, isAgain: true }),
  unknown: ({ note }) => refuse('the note does not say which worktree it belongs to.', { act: `Open Claude Code in the right one and say: Continue from ${withoutControls(note)}` }),
  'design gone': () => refuse('the design it names is gone.', { act: 'Say what you want to build' }),
  run: ({ run }) => runThere(run),
  elsewhere: ({ path, plan, stands, isOffBranch }) => builtElsewhere({ ...NO_FACTS, path, plan, stands, isOffBranch }),
};
/** Whether anything is gone on with of a plan, by a note written at `notedAt` or by a step: not once it is over, nor by a note from before its report. `beside`: undefined where it cannot be read, null where there is none. */
export function planInWay(beside, path, notedAt = Infinity) {
  if (beside === undefined) return { is: 'plan unread' };
  if (beside === null || !isBehind(beside, notedAt)) return null;
  return beside.plan.closed !== null ? { is: 'plan closed' } : { is: 'plan reported', path };
}

const BUSY = { needs: ['busy'], holds: f => f.busy !== null, says: f => busyWith(f.busy) };
const RUN_THERE = { hides: true, needs: ['runInWay'], holds: f => f.runInWay != null, says: f => runThere(f.runInWay) };
const WAY = { needs: ['way'], holds: f => f.way !== null, says: f => NO_WAY[f.way.is](f.way) };
const RESUMED_IN_CODEX = { ...IN_CODEX, when: f => f.plan?.codexRun != null, says: f => refuse(`${codexSays(f.plan.codexRun)}.`, { act: 'If that run is over, press again to resume all the same' }, { again: 'codex' }) };
/** It goes into another worktree, where a session is in the middle of a turn. */
const BESIDE = { needs: ['atWork'], when: f => f.isInto === true, holds: f => f.atWork !== null && !f.atWork.isTold, says: ({ atWork: { id } }) => refuse(`session ${id} is at work in the worktree this goes into, and both would change its files.`, { act: 'Press Resume again to go in beside it', press: ['Resume'] }, { again: 'atWork' }) };
/** What began while all that was read. */
const BEGUN = { needs: ['begun'], holds: f => f.begun !== null, says: f => (f.begun === 'turn' ? stillWorking() : startDue()) };
const NOTHING_SAID = { needs: ['hasTalked'], holds: f => !f.hasTalked, says: () => refuse('nothing has been said here yet.', { act: 'There is nothing to hand off: say what to do' }) };
/** For its button alone: who asks for a hand-off that nobody is told of gets one. */
const NOT_DUE = hides(f => f.isDue === false, () => refuse('no hand-off is due.', { act: 'Go on: Context says when one is' }));
/** For what is drawn: a press reads the note and its plan themselves. */
const asDrawn = (holds, says) => hides(f => f.way === undefined && holds(f), says);

// ---- Leave, Plan and Plan them, which go to another checkout or send a prompt from here ----

/** One press at a time leaves, plans or lands in this conversation. */
const SENDING = { isFirst: true, needs: ['sending'], holds: f => f.sending !== null, says: f => refuse(f.sending === 'leave' ? 'this session is leaving its worktree.' : 'a prompt is being sent.', { wait: 'in a moment' }) };
const STARTING = { needs: ['begun'], holds: f => f.begun === 'start', says: () => startDue() };
/** The host has a prompt that no request was made for yet. */
const TURN_DUE = { needs: ['isTurnDue'], holds: f => f.isTurnDue, says: () => stillWorking() };
const LEAVES = [WRITING, STARTING, THIS_LANDS, BUSY, TURN_DUE, { ...RUN_THERE, hides: false }];
const NO_LONGER = 'its design no longer waits for a plan.';
const DESIGNS = {
  planned: () => refuse(NO_LONGER, { act: 'Its plan stands in Plans' }),
  elsewhere: () => refuse(NO_LONGER, { act: 'Its plan stands in another checkout: go on there' }),
  over: () => refuse(NO_LONGER, SAY_NEXT),
  unread: () => refuse('its design cannot be read.', LOOK_WHOLE),
};
const NOT_WAITING = { hides: true, needs: ['design'], holds: f => f.design.is !== 'waits', says: f => DESIGNS[f.design.is]() };
/** A plan of it was written since it was drawn, and its own line is not written anew yet. */
const HAS_PLAN = { needs: ['hasPlan'], when: f => f.design.parts === null && f.design.open === undefined, holds: f => f.hasPlan, says: () => DESIGNS.planned() };
const NONE_PICKED = { needs: ['picked'], holds: f => f.picked.n === 0, says: () => refuse('no item is picked.', { act: 'Pick one', isAgain: true }) };
const UNFINISHED = { needs: ['picked'], holds: f => f.picked.unfinished !== null, says: f => refuse(`"${withoutControls(f.picked.unfinished)}" is not finished.`, { act: 'Tell its session what you decide, and it goes on' }) };
/** As much of a title as leaves a refusal readable. */
const BUILD_TITLE = 44;
/** Another plan is being built in `place`. */
export const buildInHand = ({ title, place }) => refuse(`${place} has a build in hand: "${cutText(title, BUILD_TITLE)}".`, { act: 'Finish or close it first', isAgain: true });
/** Nothing is switched under a build. */
const BUILDING = { needs: ['build'], when: f => f.isOnBranch === true, holds: f => f.build !== null, says: f => buildInHand(f.build) };
/** What a pick says that let go of the others. */
export const pickedApart = isOfBranch => refuse(`${isOfBranch ? 'Items of a kept branch are planned by themselves' : "Another checkout's items are planned apart"}, so your other picks were taken out.`, { press: ['Plan them'], when: ', then pick those' });

// ---- Merge, Pull request and It is merged ----

/** The checkout at `place` has another branch out than the one that the plan goes into. */
export const offBase = ({ place, now, wanted }) => refuse(`${place} is on ${branchWords(now)}, not ${withoutControls(wanted)}.`, { act: `Switch it to ${withoutControls(wanted)}`, isAgain: true });
/** `names`: the first of the `n` files that lie changed there. */
export const changesThere = ({ place, n, names }) => refuse(`${place} has ${counted(n, 'uncommitted change')}: ${names}.`, { act: 'Commit or stash them', isAgain: true });
const LAND_IT = { press: LAND, when: 'to land it' };
const LAND_IT_SO = { press: LAND, when: 'to land it all the same' };
const ALL_THE_SAME = { act: 'Press again to land all the same' };
/** A rule that is asked only of a plan that lands so: `here`, in the checkout that built it; `home`, into another one; `apart`, by a request that leaves that one as it is. */
const landing = (ways, rule) => ({ ...rule, needs: ['landsAs', ...rule.needs], when: f => f.landsAs === undefined || ways.includes(f.landsAs) });
/** Once it was told the owner's press goes past it, and never a landing by itself: nobody has pressed again there. */
const counts = (f, met) => met !== null && (f.by === 'landing' || !met.isTold);
const OFF_BASE = landing(['home'], { needs: ['offBase'], holds: f => f.offBase !== null, says: f => offBase(f.offBase) });
const BUILD_THERE = { needs: ['build'], holds: f => f.build !== null, says: f => buildInHand(f.build) };
const DIRTY = landing(['home'], { needs: ['dirty'], holds: f => f.dirty !== null, says: f => changesThere(f.dirty) });
/** Another session lands there. A landing by itself only reads that: taking a claim over is a second press of the owner's. */
const CLAIM = landing(['here', 'home'], { needs: ['claim'], holds: f => counts(f, f.claim), says: f => (f.by === 'landing' ? refuse(`${landingHereWords(f.claim)}.`, { wait: 'once it is done' }) : refuse(mergeClaimWords(f.claim), ALL_THE_SAME, { again: 'claim' })) });
/** The owner's own words in the copy that the landing takes away. */
const OWN_WORDS = landing(['home', 'apart'], { needs: ['ownWords'], holds: f => counts(f, f.ownWords), says: f => refuse(`${f.ownWords.said}.`, ALL_THE_SAME, { again: 'ownWords', ended: { why: `${f.ownWords.said}.`, next: LAND_IT_SO } }) });
/** What holds a landing back at its press, once nothing in this session does. */
const LANDS_BY = [
  { needs: ['landsAs'], holds: f => f.landsAs === 'elsewhere', says: f => refuse(`it was built on ${withoutControls(f.plan.branch)}, and not in this worktree.`, { act: 'Go to the main checkout', isAgain: true }) },
  OFF_BASE,
  landing(['here', 'home'], BUILD_THERE),
  DIRTY,
  CLAIM,
  OWN_WORDS,
];
const NO_REMOTE_HERE = { stays: true, needs: ['hasRemote'], holds: f => !f.hasRemote, says: () => refuse(`${NO_REMOTE}.`, { press: ['Merge'], when: ', or add a remote' }) };

// ---- A landing by itself, after an auto run's report ----
// `itself`, what a rule does to it. `soon`: it waits, for what passes; `ends`: it is over; `home`: it waits for the checkout that it goes into.

const itself = (does, rules) => rules.map(rule => ({ ...rule, itself: does }));
/** What a session can mend, and the owner's press alone does not: how it goes on is one prompt, in `landingWords`. */
export const toMend = (why, f) => refuse(`${withoutControls(why)}.`, sayContinue(f), { isMendable: true });
/** A landing that has not begun cannot: its plan or its report is not there to read. */
export const planUnread = () => NO_WAY['plan unread']();
export const reportUnread = path => toMend('its report cannot be read', { path });
const NOT_READ = { act: 'Run git status there and mend what it says', isAgain: true };

/** The answers that the plan carries are not those that its owner gave. */
export const notAnswered = why => refuse(`${why}.`, { act: `Read ${why.startsWith('its asks') ? 'them' : 'it'} in the plan`, isAgain: true });
/** Its owner has turned landings off. */
export const landsOff = () => refuse('landing is turned off in Settings.', { act: 'Turn it on there, or press Merge or Pull request', press: LAND });
/** Each time that the branch was brought up to date, `into` had moved on. */
export const movedOn = into => refuse(`${withoutControls(into)} moved again each time the branch was brought up to date.`, { press: LAND, when: 'once it rests' });
/** Commands that its session named as staying, `names`, run on, and the gate of one may mend `why`. */
export const stillRuns = (names, n, why) => refuse(`${names} still ${n === 1 ? 'runs' : 'run'}, and ${why}.`, { wait: `once ${n === 1 ? 'it has' : 'they have'} ended` });
/** What its own lines say of a plan, or what its branch was made from, so that nothing lands by itself. */
const BASE_NEXT = {
  [NO_REMOTE]: { press: ['Merge'], when: ', or add a remote' },
  [NOT_KNOWN]: { act: "Write the plan's From line: **From:** <branch> at <commit>" },
  [NO_FROM]: { act: 'Write it', isAgain: true },
};
const PLAN_UNREAD = { holds: f => f.plan === null, says: planUnread };
const ANSWERS = { needs: ['answers'], holds: f => f.answers !== null, says: f => notAnswered(f.answers) };
const OUTCOME = { needs: ['outcome'], holds: f => f.outcome?.kind !== 'land', says: f => (f.outcome === null ? reportUnread(f.path) : toMend(f.outcome.why, f)) };
const NEVER = { holds: f => neverLands(f.plan) !== null, says: f => toMend(neverLands(f.plan), f) };
const LAND_OFF = { needs: ['mayLand'], holds: f => !f.mayLand, says: () => landsOff() };
const NO_BASE = { needs: ['base'], holds: f => f.base !== null, says: f => refuse(`${f.base}.`, BASE_NEXT[f.base] ?? LAND_IT_SO) };
const ALONG = { needs: ['along'], when: f => f.plan.landsBy === 'pull request', holds: f => f.along !== null, says: f => refuse(`${f.along.said}.`, { act: f.along.isUnknown ? 'Run git fetch' : 'Push that branch yourself', isAgain: true }) };
/** Another plan, approved and not begun, goes on the same branch. */
const NEXT_ON_IT = { needs: ['nextOnIt'], when: f => f.plan.branch !== null, holds: f => f.nextOnIt !== null, says: f => refuse(`${waitsOnIt(f.nextOnIt)}.`, { press: LAND, when: 'to land it all the same, or build or close that one first' }) };
export const waitsOnIt = title => `"${withoutControls(title)}" is approved and still to be built on its branch`;
const NO_COMMIT = { holds: f => f.report.head === null, says: f => toMend('its report names no commit', f) };
const NO_TIP = { needs: ['tip'], holds: f => f.tip === null, says: f => toMend(`git finds no commit of its branch ${f.plan.branch}`, f) };
const NOT_COVERED = { needs: ['uncovered'], holds: f => f.uncovered !== null, says: f => toMend(f.uncovered, f) };
const NOT_REVIEWED = { needs: ['unreviewed'], holds: f => f.unreviewed !== null, says: f => toMend(f.unreviewed, f) };
/** Files of the owner's went into the run's commits. */
const SWEPT = { needs: ['swept'], holds: f => f.swept !== null, says: f => (f.swept === 'unread' ? refuse('git cannot list the files of its commits.', NOT_READ) : refuse(`${f.swept}.`, { act: 'Look at them', isAgain: true })) };
const LOOSE = { needs: ['missing'], holds: f => f.missing !== null, says: f => (f.missing === 'unread' ? refuse('what is uncommitted where it was built cannot be read.', NOT_READ) : toMend(f.missing, f)) };
/** A press lands all the same: its prompt goes to the branch first. */
const OFF_BRANCH = landing(['here'], { needs: ['offBranch'], holds: f => f.offBranch !== null, says: f => refuse(`this checkout is on ${withoutControls(f.offBranch.now ?? 'a detached head')}, not on ${withoutControls(f.plan.branch)}.`, { press: LAND, when: ': that goes to the branch first' }) });
const RUN_ON = { ...RUN_THERE, hides: false, says: f => {
  const { why, next } = runThere(f.runInWay);
  return refuse(why, next, { ended: { why, next: { ...next, ...(next.act === undefined ? {} : { isAgain: true }) } } });
} };
/** What will keep a plan's branch whatever its report says, known before its run begins. */
const NEVER_ITSELF = [LAND_OFF, NO_BASE, ALONG, NEXT_ON_IT];
const AT_HOME = itself('home', [OFF_BASE, landing(['home'], BUILD_THERE), DIRTY]);
const LANDS_ITSELF = [
  ...itself('soon', [WRITING, STARTING, THIS_LANDS, BUSY, TURN_DUE, CLAIM]),
  ...itself('ends', [PLAN_UNREAD, ANSWERS, OUTCOME, ...NEVER_ITSELF, NO_COMMIT, NO_TIP, NOT_COVERED, NOT_REVIEWED, SWEPT, LOOSE, RUN_ON, OFF_BRANCH, landing(['here'], BUILD_THERE), OWN_WORDS]),
  ...AT_HOME,
];

// ---- Stop and Dismiss, asked inside the change of the record that they are about ----

const STOPS_ALL = '/dforge:cockpit stop';
/** Neither an auto run nor a landing is there to stop. */
export const nothingOn = () => refuse('No auto run and no landing is on here.', { act: 'There is nothing to stop' });
/** What says whether the button stands, and no more: of a press the record alone decides, as it is when it is changed. */
const buttonOnly = rule => ({ ...rule, when: () => false });
const NO_RECORD = { needs: ['onRecord'], holds: f => f.onRecord === null, says: nothingOn };
const RUN_OVER = { needs: ['onRecord'], holds: f => !isGoing(f.onRecord.run), says: f => {
  if (f.onRecord.run.state === 'finished') return refuse('it has finished.', { act: 'There is nothing left to stop' });
  const offered = offersOf(f);
  const press = ['Dismiss', 'Go on'].filter(one => offered.includes(one));
  return refuse('it has stopped already.', press[0] === 'Dismiss' ? { act: `Press Dismiss to take it away${press.length > 1 ? ', or Go on' : ''}`, press } : { act: `Take it away with ${STOPS_ALL}` });
} };
const RUN_LIVE = { needs: ['onRecord'], holds: f => isLive(f.onRecord.run), says: f => refuse('the auto run is on.', offersOf(f).includes('Stop') ? { press: ['Stop'], when: 'first' } : { act: `Stop it first with ${STOPS_ALL}` }) };
/** What that turn still writes would be nobody's. */
const LAST_TURN = press => ({ needs: ['onRecord'], holds: f => f.onRecord.isTurnOn, says: () => refuse('its last session still finishes its turn.', { act: `${press} it once that ends` }) });
/** The command given again behind the long turn in which it stopped the run: it may be the same one, held back till then. */
export const stoppedAgain = () => refuse('The auto run is stopped already.', { act: 'Give the command once more to dismiss it' });
/** What was pressed a moment ago and has begun nothing yet goes with a Stop or a Dismiss. */
export const stoppedEarly = (kind, path) => (kind === 'resume' ? refuse('Resume stopped, and nothing was cleared.', { press: ['Resume'], when: 'to start it again' })
  : kind === 'new' ? refuse('New session stopped before it began.', askHow(path))
  : refuse('Auto run stopped before it began.', { press: ['Auto run'], when: 'to start it again' }));

// ---- Remove, and the buttons under what it shows ----

/** Whether what goes with a worktree has the owner press Force remove: its untracked and changed files, and a checkout inside it, which git takes along with no word. */
export const needsForce = ({ status, inner = [] }) => status.length + inner.length > 0;
/** The buttons of a landed worktree, by the step that its removal is at, in the order that Repo has them. */
const REMOVES = {
  Remove: step => step.kind === 'listed' || (step.kind === 'seen' && !needsForce(step.seen)),
  'Force remove': step => step.kind === 'seen' && needsForce(step.seen),
  Retry: step => step.kind === 'failed' || (step.kind === 'held' && step.isOwn !== true),
  'Keep it': step => ['seen', 'held', 'failed'].includes(step.kind),
  OK: step => step.kind === 'kept',
};
/** One goes at a time. */
const REMOVING = { needs: ['removing'], holds: f => f.removing !== null, says: ({ removing: { piece, isLook } }) => refuse(isLook ? `what goes with ${withoutControls(piece)} is being read.` : `${withoutControls(piece)} is being removed.`, { wait: 'once that is done' }) };
const ROW_GONE = hides(f => f.removal === null, () => refuse('it is gone already.', { act: 'There is nothing left to remove' }), ['removal']);
const REMOVAL_RULES = Object.fromEntries(Object.entries(REMOVES).map(([press, isIts]) => [press, [REMOVING, ROW_GONE, hides(f => !isIts(f.removal), () => refuse('its row has moved on.', LOOK_AGAIN))]]));
export const removalOffers = removal => Object.keys(REMOVES).filter(press => stands(press, { removal }));
/** Who holds the folder, so that it does not go: this very process, a session, or a program that nobody can name. */
export const heldOpen = ({ session, isOwn = false }) => (isOwn ? refuse('In use: this session was started there.', { act: 'End it, and remove the folder from a new one' })
  : session ? refuse(`In use: session ${session} stands in it.`, { act: 'Leave it there, or close it, then Retry' })
  : refuse('In use: a terminal or a program stands in the folder, or has a file of it open.', { act: 'Close it, then Retry' }));
/** A fresh load of the plugin cut it off. `branch`: of a worktree that Git has no more, null while it has. */
export const removalCut = branch => (branch === null ? refuse('its removal broke off.', { press: ['Remove'], when: 'to look again: nothing goes by that press' }) : refuse('its removal broke off, and Git has its worktree no more.', { type: `git branch --list ${withoutControls(branch)}`, lead: 'Look whether its branch is still there:' }));

// ---- And what a look at the stored files finds, for whoever looks there ----

const lookAt = file => `Look at ${withoutControls(file)}`;
/** The file of this checkout's auto runs cannot be read. */
export const runsUnread = file => refuse('the auto runs on record here cannot be read.', { act: `${lookAt(file)}: mend or delete it`, isAgain: true }, { there: { why: 'The auto runs on record in its worktree cannot be read.', next: { act: lookAt(file), isAgain: true } } });
const IN_THREE = { wait: 'in three minutes' };
/** Nor can it, and it was written a moment ago. */
export const runMayBeOn = file => refuse(`${file} cannot be read and was written a moment ago, so an auto run may be on here in another session:`, { act: 'three minutes will tell' }, { there: { why: `${file} cannot be read and was written a moment ago, so an auto run may be on in its worktree in another session.`, next: IN_THREE } });
/** A session of an older dforge has the run in hand. */
export const olderRun = () => refuse('the auto run on record here is in the hands of a session that was opened before dforge was updated:', { act: 'stop it first, or ask again in three minutes' }, { there: { why: 'the auto run on record in its worktree is in the hands of a session that was opened before dforge was updated.', next: IN_THREE } });
export const noRepository = folder => refuse(`Git does not say which repository ${folder} belongs to.`, { act: 'Run git status there and mend what it says' });
export const usesUnread = () => refuse('the uses of its approved steps cannot be read.', { act: 'Answer its Approvals again in the plan', isAgain: true });
/** The run that a start was to take the place of: its last turn goes on, or it changed before the start was written. */
export const oldTurnOn = () => refuse('the run this checkout holds still finishes its turn in its own session, so nothing was set aside.', { act: 'Pick Auto run again once that turn ends' }, { there: { why: 'the run that its worktree holds still finishes its turn in its own session, so nothing was set aside.', next: IN_THREE } });
export const oldChanged = (so = '') => refuse(`the run this checkout held went on or changed meanwhile${so}.`, LOOK_AGAIN, { there: { why: `the run that its worktree held went on or changed meanwhile${so}.`, next: { act: 'Look at how that one stands now', isStill: true } } });
/** No worktree to start a session in: none was made, or its making broke off. */
const askHow = path => ({ say: `Ask how ${withoutControls(path)} is built (dforge:planning §5)` });
export const noTree = path => refuse(`${withoutControls(path)} has no worktree here.`, askHow(path));
export const brokenTree = path => refuse('its worktree is there without the plan: its making broke off.', { act: `Say here: finish the worktree of ${pieceName(path)}, as "Make it" in dforge:planning's worktree.md says from step 2 on` });
/** Another session's claim of the checkout was there first. */
export const takenFirst = inOther;
/** A plan of another checkout. */
export const notOurs = (path, folder) => refuse(`${withoutControls(path)} belongs to ${withoutControls(folder)}:`, { act: 'start it there' });
export const noSuchPlan = (name, command) => refuse(`no plan here is named "${withoutControls(name)}".`, { act: `/${command} run <plan> takes its path or its folder's name` });
export const noPlan = () => refuse('No open plan in docs/dforge.', { act: 'Say what you want to build' });
export const noNotes = () => refuse('No handoff note here.', { act: 'Say what to go on with' });
/** A list stands in a card that the owner has hidden. */
export const cardHidden = list => refuse(list === 'deferred' ? 'The Deferred list stands in the Plans card:' : 'Several handoff notes are here:', { act: list === 'deferred' ? 'show that card in the settings' : 'show the Plans card in the settings to choose one' });

// ---- What an action came to ----
// The press was allowed and did not go through: no rule can say so before, and what is told has its next step all the same.

/** What the cockpit meant to do threw, in no words of its own. */
export const notCarriedOut = () => refuse('the cockpit could not carry it out.', { act: 'Ask again' }, { ended: { why: 'the cockpit could not carry it out.', next: LAND_IT } });
/** `instead`: the button that goes on from there, where it is another than the one that was pressed; `say`: the prompt that was to go in. */
export const notCleared = ({ instead, say } = {}) =>
  refuse('the conversation could not be cleared.', say !== undefined ? { act: `Type /clear, then say: ${say.replace(/\.$/, '')}` } : instead !== undefined ? { act: `Type /clear, then press ${instead}`, press: [instead] } : { act: 'Type /clear', isAgain: true });
/** A prompt of the cockpit's that the host did not take. */
export const promptLost = press => refuse('the prompt did not go in.', press === 'Hand off' ? HAND_OFF_AGAIN : LAND_IT);
/** One that is not lost: it stands in the input, or is a line to copy. */
export const promptKept = (isFilled, text) => refuse('the prompt did not go in.', isFilled ? { act: 'It is in your input: send it' } : { paste: `Paste this: ${text}` });
/** The host did not take the session to `folder`; `words`: what its /cd said, null where it said that it went. */
export const notMoved = (folder, words) => refuse(words === null ? `this session did not get into ${withoutControls(folder)}.` : `/cd was refused: ${withoutControls(words.replace(/\.$/, '') || 'the session stayed where it is')}.`, { act: `Type /cd ${withoutControls(folder)}`, isAgain: true });

const HAND_OFF_AGAIN = { press: ['Hand off'], when: 'again' };
/** What became of a Hand off: how the turn that was to write its note ended, and what is wrong with that note. `lacks`: what it lacks. */
const NOT_HANDED = {
  interrupted: () => refuse('the turn was interrupted.', HAND_OFF_AGAIN),
  failed: () => refuse('the turn failed.', HAND_OFF_AGAIN),
  typed: () => refuse('you typed a prompt.', HAND_OFF_AGAIN),
  asks: () => refuse('it asks you something:', { act: 'answer, then press Hand off again', press: ['Hand off'] }),
  'no note': () => refuse('no note was written.', HAND_OFF_AGAIN),
  'git unread': () => refuse('Git cannot be read here.', { act: 'Run git status here, mend what it says', isAgain: true }),
  lacks: lacks => refuse(`the note lacks: ${withoutControls(lacks)}.`, { press: ['Hand off'], when: 'again, and the session adds it' }),
};
export const notHandedOff = (is, lacks) => NOT_HANDED[is](lacks);

/** Another session took the note; `claim` null for one that cannot be read. With the next press it is taken all the same. */
export const noteTaken = (claim, now) => refuse(noteClaimWords(claim, now), { act: 'Press again to take it all the same' });
export const claimUnwritten = (reason, text) => refuse(`the claim cannot be written (${withoutControls(reason)}).`, { paste: `Type /clear, then paste: ${text}` });

/** What the cockpit keeps on the disk, and what the disk does not give or take. */
export const fileUnread = path => refuse(`${withoutControls(path)} cannot be read.`, { act: `${lookAt(path)}: mend or delete it`, isAgain: true });
export const fileUnwritten = (path, why) => refuse(`${withoutControls(path)} could not be written (${withoutControls(why)}).`, { act: 'Look whether it can be', isAgain: true });
export const folderUnread = folder => refuse(`${withoutControls(folder)} cannot be looked at.`, LOOK_WHOLE);
export const folderLinked = folder => refuse(`${withoutControls(folder)} is a link, and the cockpit keeps nothing behind one.`, { act: 'Make it a folder', isAgain: true });

/** A press that waited for the session to be idle went with the process that knew of it. */
export const loadedAnew = () => refuse('dforge was loaded anew before it began.', { act: 'Start it once more' });
/** A pick in a dialog that was not asked in the words of the cockpit. */
export const pickUnread = pick => refuse('the question was not in the words the cockpit reads.', { act: pick === 'auto' ? 'Start it with /dforge:cockpit run' : 'Type /clear, then ask for the plan to be built' });
/** A pick that its owner took back before it began, or left: `why`. */
export const pickDropped = (why, path) => refuse(`${why}.`, askHow(path));

/** `claude --bg` did not start a session: `words`, its own, null where the program did not run. */
export const notInBackground = words => (words === null ? refuse('claude could not start.', { act: 'Run claude in a terminal, mend what it says', isAgain: true }) : refuse(`${withoutControls(words).replace(/\.$/, '')}.`, { act: 'Press again once that is mended' }));
/** Nobody can say whether it did. */
export const maybeInBackground = words => refuse(`${withoutControls(words)}.`, { act: 'The Plans card shows it if it comes; if not, start it again' });
/** Its session is there, and its run did not begin, by that session's own word. */
export const notBegunThere = (why, id) => refuse(`${withoutControls(why).replace(/\.$/, '')}.`, { act: `Look in with claude attach ${id}, or stop it with claude stop ${id}` });

/** A removal that did not go through. `byHand`: the command that does it. */
export const gitRefused = (words, byHand = null) => refuse(`${withoutControls(words).replace(/\.$/, '')}.`, byHand === null ? { press: ['Retry'], when: 'once that is mended' } : { act: `By hand: ${byHand}` });
export const holdersUnlisted = byHand => refuse('who stands in it could not be listed.', { act: `Retry, or by hand: ${byHand}` });
export const folderAside = aside => refuse(`the folder is now at ${withoutControls(aside)}, and nothing else ran.`, { act: 'It gets its name back by itself in a minute or two: Retry then' });
/** What is left of a removal that broke off, or of one that somebody made by hand; `prunes`: what Git is told once the folder is gone. */
export const folderUnknown = (folder, prunes) => refuse('a removal of it broke off, and Git no longer knows the folder.', { act: `Delete it by hand: ${withoutControls(folder)}. Then: ${prunes}` });
export const stillAside = aside => refuse(`a removal of it broke off, and its folder is at ${withoutControls(aside)}.`, { act: 'It gets its name back by itself in a minute or two: Retry then' });
export const removedElsewhere = () => refuse('it is not there any more, and Git does not list it: somebody else has removed it.', { act: 'There is nothing left to remove' });
export const lockedGone = () => refuse('its folder is not there, and Git still holds it, as one that is locked.', { act: 'See: git worktree list --verbose' });
export const removalTooLong = folder => refuse(`it ran past ten minutes: ${withoutControls(folder)} may be half removed.`, { act: 'Look at it, then press Retry', press: ['Retry'] });

/** How a landing ended that no rule ended. */
const LANDING_ENDS = {
  stopped: YOU_STOPPED,
  'went on': 'you went on in its session',
  interrupted: 'its turn was interrupted',
  'cut off': 'the cockpit was stopped in the middle of it',
  'other work': 'its session was given other work',
  silent: 'its session did not say how it ended',
  left: 'its conversation was left',
  closed: 'its session was closed',
};
export const landingEnded = is => refuse(`${LANDING_ENDS[is]}.`, LAND_IT);

const ON_ITS_WAY = hides(f => f.startsAfter !== null, () => refuse('A start is already on its way.', { act: 'Wait for it, or stop it with /dforge:cockpit stop' }));
const NO_RUN = hides(f => recordOf(f) === null, nothingOn, ['onRecord']);
const TAKEN = hides(f => f.run?.isElsewhere === true, inOther);
// For what is drawn: a press reads the record itself, and says what it finds.
const NOT_FREE = hides(f => f.onRecord === undefined && f.run !== 'offer', () => refuse('Another auto run is on or stopped in this checkout.', { act: 'Go on with it or dismiss it first: /dforge:cockpit run asks which' }));
const IS_LANDING = hides(isLandingOn, f => refuse('Its branch is landing.', orStop(f, 'Wait for it')));

/** What a part that waits for others says ahead of any press, beside the button that stays. */
const WAITS = { needs: ['waitsFor'], holds: f => (f.waitsFor ?? []).length > 0, says: f => refuse(waitsWords(f.waitsFor), { act: freeing(f.waitsFor) }), shown: true };
/** What lets a part start: the reports of the others, and the branches that they landed in. */
function freeing(parts) {
  const n = parts.filter(one => typeof one === 'string').length;
  const away = [...new Set(parts.flatMap(one => (typeof one === 'string' ? [] : [withoutControls(one.landedIn)])))];
  const bring = `bring ${away.join(' and ')} into this one's branch first`;
  if (n === 0) return bring;
  return `It can start once ${n === 1 ? 'that one is' : 'those are'} verified${away.length === 0 ? '' : `; then ${bring}`}`;
}

const nothingToLand = kind => hides(f => f.land?.kind !== kind, () => refuse(kind === 'land' ? 'There is nothing of it to land here.' : 'No pull request of it is open.', SAY_NEXT));
const canStop = f => f.startsAfter !== null || (isRunTold(f) && !f.run.isElsewhere && !isAside(f) && (['running', 'waiting'].includes(recordOf(f).state) || isLimitWait(recordOf(f)))) || (!isRunTold(f) && isLandingOn(f));
const canGoOn = f => !isAside(f) && f.run.canGoOn === true && (recordOf(f).state === 'stopped' || recordOf(f).waitingFor === 'you');

const LANDING_RULES = {
  Merge: [IS_LANDING, nothingToLand('land')],
  'Pull request': [IS_LANDING, nothingToLand('land')],
  'It is merged': [IS_LANDING, nothingToLand('pull request')],
};
/** What the press of a landing asks, `first` ahead of the rest: the same for the plan on show and for another plan's row. */
const landsBy = (press, first = []) => [SENDING, ...first, ...LANDING_RULES[press], ...LEAVES, ...LANDS_BY, ...(press === 'Pull request' ? [NO_REMOTE_HERE] : [])];
const STARTS = [THIS_LANDS, WRITING, BUILDS_ELSEWHERE, FILE, IS_ON, IS_STOPPED, TERMINAL, CLOSED, LANDED, doneThere(REPORTED), ELSEWHERE, NOT_APPROVED, REPORTED, LANDS, PHASE_UNREAD, NO_PHASES, WAITS, BLOCKED, IN_CODEX, HALF_BUILT, NOT_FREE, ON_ITS_WAY];
const GOES_ON = [THIS_LANDS, WRITING, BUILDS_ELSEWHERE, NOT_STOPPED, TAKEN_BACK, NOT_ASKED_RUN, HAS_LEFT, TURN_ELSEWHERE, FILE, CLOSED, LANDED, doneThere(REPORTED), ELSEWHERE, REPORT_READ, IN_CODEX, TEXT_CHANGED, MODE, CHANGES, NOT_ANSWERED];
const RULES = {
  'Auto run': STARTS,
  'Go on': [THIS_LANDS, WRITING, TERMINAL, NO_RUN, TAKEN, TURN_ELSEWHERE, OLDER, FILE, CLOSED, LANDED, ELSEWHERE, REPORT_READ, IN_CODEX, ON_ITS_WAY, UNLISTED, hides(f => !canGoOn(f), f => refuse('The auto run is on.', orStop(f, 'Let it end')))],
  // One that is cut off ends nothing, and its session says what to do about it (B3.341). Codex's line goes ahead of a phase in hand, which is Codex's (F3.322).
  'Run in background': [saidAtPress(TERMINAL), IS_BACKGROUND, LIST_UNREAD, STANDS_THERE, FILE, CLOSED, LANDED, REPORT_READ, ...[NOT_APPROVED, PHASE_UNREAD, NO_PHASES].map(unlessRunThere), IN_CODEX, unlessRunThere(HALF_BUILT), hides(f => f.stands !== 'elsewhere' || f.worktree?.kind !== 'none' || f.isInSubs === true, f => (f.stands === 'here' ? refuse('It is built in this checkout.', { act: 'Start it here' }) : builtElsewhere(f)))],
  Stop: [NO_RECORD, RUN_OVER, LAST_TURN('Stop'), buttonOnly(hides(f => !canStop(f), nothingOn))],
  Dismiss: [NO_RECORD, RUN_LIVE, LAST_TURN('Dismiss'), OLDER, ...[NO_RUN, TAKEN, ON_ITS_WAY, hides(f => !isAside(f) && recordOf(f).state !== 'stopped', RUN_LIVE.says), hides(f => !isRunTold(f) && isLandingOn(f), IS_LANDING.says)].map(buttonOnly)],
  ...Object.fromEntries(Object.keys(LANDING_RULES).map(press => [press, landsBy(press, [FILE, CLOSED, LANDED])])),
  Deferred: [hides(f => isUnread(f) || isClosed(f) || f.startsAfter !== null || isRunTold(f) || !(f.deferred?.own > 0) || !['kept', 'landed', 'left'].includes(landingSeen(f)?.state), () => refuse('Nothing of it is left to you.', SAY_NEXT))],
  // A landing is told once the notes were read anew: what stands beside the refusal is drawn from them.
  Resume: [{ ...saidAtPress(TERMINAL), isFirst: true }, WRITING, { ...THIS_LANDS, isFirst: false }, BUSY, { ...RUN_THERE, hides: false }, WAY, RESUMED_IN_CODEX, BESIDE, BEGUN,
    asDrawn(isUnread, FILE.says),
    asDrawn(f => f.worktree?.kind === 'report' || f.worktree?.isReported === true, NO_WAY['plan reported']),
    asDrawn(f => landingSeen(f)?.state === 'landed', () => refuse('its plan has landed.', SAY_NEXT)),
    asDrawn(f => f.worktree?.kind === 'session' || f.worktree?.kind === 'starting' || (f.worktree?.kind === 'run' && ['running', 'waiting'].includes(f.worktree.record.state)), builtElsewhere),
    asDrawn(f => f.noteEnd === null || f.noteEnd === 'used' || f.noteEnd === 'here', f => refuse(f.noteEnd === null ? 'the note is gone.' : 'the note is in use.', sayContinue(f)))],
};
export const PRESSES = Object.keys(RULES);
/**
 * The buttons of the question that Auto run and Go on open, and of the dialog that asks how a plan is built. `Take up`: the
 * command for a plan whose own run has stopped or was set aside, which goes on; `Codex`: the start line there.
 */
const ASKED = {
  Start: [...STARTS.slice(0, 3), RUNS_UNREAD, AT_WORK, ...STARTS.slice(3), MODE, CHANGES, CONFLICTS],
  'Fresh session': GOES_ON,
  'Go on here': [...GOES_ON, NOT_HERE],
  'Take up': [THIS_LANDS, WRITING, BUILDS_ELSEWHERE, FILE, IS_ON, TERMINAL, CLOSED, LANDED, doneThere(REPORTED), ELSEWHERE, REPORT_READ, LANDS, IN_CODEX],
  'This session': [FILE, CLOSED, LANDED, doneThere(REPORTED), ELSEWHERE, VERIFIED, LANDS_NOW],
  'New session': [THIS_LANDS, FILE, CLOSED, LANDED, doneThere(REPORTED), ELSEWHERE, REPORTED, LANDS, BLOCKED],
  Codex: [FILE, NO_PHASES, CLOSED, LANDED, NOT_APPROVED, REPORTED],
  // Its button stands in Context, beside the words that one is due.
  'Hand off': [TERMINAL, { ...WRITING, hides: true }, NOTHING_SAID, THIS_LANDS, BUSY, RUN_THERE, BEGUN, NOT_DUE],
  // In Repo, beside a design, and under the Deferred list.
  Leave: [SENDING, ...LEAVES],
  Plan: [SENDING, NOT_WAITING, ...LEAVES, BUILDING, HAS_PLAN],
  'Plan them': [SENDING, NONE_PICKED, UNFINISHED, ...LEAVES, BUILDING],
  // In Repo, of a landed worktree.
  ...REMOVAL_RULES,
  // No button: the landing by itself, and what is said of it before its run.
  Landing: LANDS_ITSELF,
  'Landing to come': [...itself('ends', [NEVER, ...NEVER_ITSELF]), ...AT_HOME],
};
/** Each press that has rules. */
export const RULED = [...PRESSES, ...Object.keys(ASKED)];
/** The same in the row of another plan, whose files may stand on its branch alone: how its landing was told is all there is to go by. */
const OF_ROWS = {
  Stop: [hides(f => f.canStop !== true, () => refuse('No landing of it is on here.', { act: 'There is nothing to stop' }))],
  ...Object.fromEntries(Object.keys(LANDING_RULES).map(press => [press, landsBy(press)])),
  Dismiss: [IS_LANDING],
};
const rulesOf = (press, f) => (f.isRow === true ? OF_ROWS[press] : undefined) ?? RULES[press] ?? ASKED[press];

/** How the plan's landing stands: what is told of it, else what the plan's own line says where nobody reads more. */
export function landingSeen({ plan, landing, land }) {
  if (landing !== null) return landing;
  if (plan != null && plan.landed !== null) return { state: 'landed', by: plan.pullRequest === null ? 'merge' : 'pull request', into: plan.from?.branch ?? 'the default branch' };
  return land?.kind === 'pull request' ? { state: 'pull request', ...(land.isUnopened ? { isUnopened: true } : {}) } : null;
}

const NO_FACTS = { plan: null, error: null, report: null, run: null, stands: 'here', worktree: null, land: null, landing: null, deferred: null, startsAfter: null, waitsFor: [], noteEnd: null };
const KNOWN = Object.keys(NO_FACTS);
// A press asks again after each fact that it read: what is whole already is not copied.
const given = facts => atWork(KNOWN.every(name => name in facts) ? facts : { ...NO_FACTS, ...facts, ...(facts.isRow === true ? { land: landOf(facts.landing) } : {}) });
const landOf = view => {
  const kind = offerOf(view);
  return kind === null ? null : { kind };
};

/** The presses whose buttons stand in this state, in the order that the pane has them. `isRow`: in the row of another plan, by its `landing` and whether this session `canStop` it. */
export function offersOf(facts) {
  const f = given(facts.plan === undefined ? { ...facts, plan: null } : facts);
  return (f.isRow === true ? Object.keys(OF_ROWS) : PRESSES).filter(press => standsIn(press, f));
}
const standsIn = (press, f) => !rulesOf(press, f).some(rule => rule.hides === true && rule.holds(f));
/** The one button of a run whose plan file is gone: nothing else can be asked of it. */
export const lostOffers = ({ isOn }) => [isOn ? 'Stop' : 'Dismiss'];
/** Whether the button of `press` stands where no plan is on show beside it: Resume in the list of handoffs and under an answer, Hand off in Context. */
export const stands = (press, facts) => standsIn(press, given({ plan: undefined, ...facts }));

/**
 * Why `press` does not go in this state: the first of its rules that holds;
 * null when it goes, and `{ needs }` for a fact of the moment that the next
 * rule goes by and nobody has read yet. `facts.part`: `first` for the rules that
 * are asked before the press touches anything, `rest` for the others, and
 * `record` for the first and those that go by the run on record, asked of the
 * very reading that a change of it is written against; of a landing by itself
 * `soon`, `ends` or `home`.
 */
export function refusalOf(press, facts) {
  const f = given(facts);
  const { by = 'press', part } = f;
  for (const rule of rulesOf(press, f)) {
    if (part === 'record' ? rule.isFirst !== true && rule.isOfRecord !== true : part !== undefined && (rule.itself ?? (rule.isFirst === true ? 'first' : 'rest')) !== part) continue;
    if (rule.by?.includes(by) === false) continue;
    const answer = answerOf(rule, f);
    if (answer !== null) return answer;
  }
  return null;
}
/** The rule that each refusal came of. */
const madeBy = new WeakMap();
function answerOf(rule, f) {
  if (rule.when?.(f) === false) return null;
  const needs = rule.needs?.find(name => f[name] === undefined);
  if (needs !== undefined) return { needs };
  if (!rule.holds(f)) return null;
  const refusal = rule.says(f);
  madeBy.set(refusal, rule);
  return refusal;
}
/** Whether `refusal` goes with its reason, before any other press: not one that the next press goes past, nor one that only its owner's doing ends. */
export const goesByItself = refusal => refusal.again === undefined && madeBy.has(refusal) && madeBy.get(refusal).stays !== true;
/** The rule that `refusal` came of, asked once more by these facts and alone: what it says now, null where it holds no longer, `{ needs }` as refusalOf. */
export const askedAgain = (refusal, facts) => answerOf(madeBy.get(refusal), given(facts));

/**
 * What the dialog that asks how a plan is built cannot offer, each with why, null for what it can: `build`, any session,
 * `fresh`, New session, and `run`, Auto run. What is in the way in this checkout it asks about itself, and a run of the
 * plan's own, `isKept`, goes on.
 */
export function notOffered(facts, isKept = false) {
  const now = { ...facts, isTerminal: true, lands: null, isWriting: false, builds: null, onRecord: null, run: 'offer', startsAfter: null, blocker: null, isCodexTold: true };
  const why = press => {
    const refusal = refusalOf(press, now);
    return refusal === null ? null : refusalText(refusal);
  };
  const build = why('This session');
  const fresh = build ?? why('New session');
  return { build, fresh, run: fresh ?? (isKept ? null : why('Auto run')) };
}

/** What an owner says to settle a deferred item, by its kind. */
const SETTLES = { 'your check': 'I looked, it is fine', approval: 'approved, do it' };
/** The prompt that goes on with a plan whose branch was not landed: for what a session can mend, which its report says or `isMendable`. Null for the rest, which the owner's press lands. */
function goOnPrompt(view, path) {
  const isForSession = view !== null && (view.state === 'kept' || view.state === 'open' || (view.state === 'not landed' && view.isMendable === true));
  return isForSession ? PROMPTS.Continue({ path, why: view.why }) : null;
}
/** The three landings, each by its button, as the prompt that carries it out and the plan's Close have them. */
export const LANDINGS_OF = { Merge: 'merge', 'Pull request': 'pr', 'It is merged': 'pr-merged' };
const PROMPTS = {
  ...Object.fromEntries(Object.entries(LANDINGS_OF).map(([press, by]) => [press, ({ path, way }) => landingPrompt(path, by, way)])),
  // The landing that follows a run goes by the plan's answer, `by`, and not by a button.
  Landing: ({ path, by, way }) => landingPrompt(path, by, { ...way, isAfterRun: true }),
  'New session': ({ path }) => newSessionPrompt(path),
  // By the note's whole path and its step.
  Resume: ({ path, step = null }) => handoffPrompt(path, step),
  'Hand off': ({ path, transcript, gaps }) => pressPrompt({ plan: path, transcript, gaps }),
  // No button: what a sentence tells the owner to say. `landing`: of a plan whose branch was not landed, null for one that the press lands.
  Continue: ({ path, landing, why = null }) => (landing !== undefined ? goOnPrompt(landing, path) : `Continue ${path}${why === null ? '' : `: ${withoutControls(why)}`}`),
  Settle: ({ path, n, kind }) => (SETTLES[kind] === undefined ? null : `Deferred item ${n} of ${path}: ${SETTLES[kind]}.`),
  Plan: ({ path, design }) => `Plan ${path}${design.parts === null ? '' : ` part ${design.parts.next}`} with dforge:planning.`,
  'Plan them': ({ groups, isAway }) => planItemsPrompt(groups, isAway),
};
/** The prompt that a press sends, or that a sentence hands out: one for each that has any, and made nowhere else. */
export const promptOf = (press, facts) => PROMPTS[press]?.(facts) ?? null;

/** Why `press` would not go, said beside its button before anybody presses it: in the two parts that the pane draws, a Start's as one sentence for its question; null for nothing. */
export function shownWhy(press, facts) {
  const f = given(facts);
  const said = rulesOf(press, f).find(rule => rule.shown === true && rule.holds(f))?.says(f);
  return said === undefined ? null : press === 'Start' ? refusalText(said) : inParts(said);
}

// ---- A refusal, and an outcome, in words ----

const ENDS = { here: 'press again', there: 'start it again', codex: 'send the line again', ended: 'press Merge or Pull request', goOn: 'press Go on', follows: 'press Auto run' };
const capital = text => text[0].toUpperCase() + text.slice(1);

// The next step for its reader. `press`: a button; `say`, `type`, `paste`: what to hand on, word for word; `wait`: until when; `act`: anything else, `isAgain` with the press to come after it, `isStill` where that is the owner's to want.
function nextWords(next, reader) {
  if (next.act !== undefined) return `${capital(next.act)}${next.isAgain ? `, then ${ENDS[reader]}` : next.isStill ? `, and ${ENDS[reader]} if you still want to` : ''}.`;
  if (next.wait !== undefined) return `${capital(ENDS[reader])} ${next.wait}.`;
  if (next.press !== undefined) return `Press ${next.press.join(' or ')}${next.when === undefined ? '' : `${/^[,:]/.test(next.when) ? '' : ' '}${next.when}`}.`;
  // A line to paste is one for the shell: nothing stands behind it.
  if (next.paste !== undefined) return next.paste;
  return next.say !== undefined ? `Say: ${next.say}.` : `${next.lead ?? 'Type'} ${next.type}.`;
}

/**
 * A refusal as its reader has it, the next step last: `here`; `there`, in the
 * main session, of a run in a worktree; `codex`, where no button is; `waiting`,
 * a landing that waits by itself; and where nobody pressed before, `ended`, a
 * landing that ended by itself, `goOn`, a run that did not go on by itself, and
 * `follows`, one that was to follow another.
 */
export function refusalText(refusal, reader = 'here') {
  if (reader === 'waiting') return `${reasonOf(refusal)}. It lands by itself once that has gone.`;
  const { why, next } = inParts(refusal, { reader });
  LATELY.delete(next);
  LATELY.add(next);
  if (LATELY.size > 20) LATELY.delete(LATELY.values().next().value);
  return `${why} ${next}`;
}
/** The same in its two parts, for the pane: there the step begins a row of its own, and no row of it is cut. `lead`: what did not go. */
export function inParts(refusal, { lead = null, reader = 'here' } = {}) {
  const { why, next } = refusal[reader] ?? refusal;
  const step = nextWords(next, reader);
  // A reason that ends in a colon has its step in the same sentence.
  return { why: lead === null ? why : `${lead}: ${why}`, next: why.endsWith(':') ? step[0].toLowerCase() + step.slice(1) : step };
}
/** The next steps that were worded last, each once: nothing is decided by them, `inTwo` alone reads them. */
const LATELY = new Set();
/** A line that the whole view draws in the conversation's place: in two parts where it ends with a next step, whatever a press put ahead of its refusal; else as it is. */
export function inTwo(text) {
  const next = [...LATELY].filter(one => text.endsWith(` ${one}`)).sort((a, b) => b.length - a.length)[0];
  return next === undefined ? text : { why: text.slice(0, -next.length - 1), next };
}
/** The same behind what did not go, as `lead` names it. */
export const notDone = (lead, refusal, reader) => `${lead}: ${refusalText(refusal, reader)}`;
/** Its reason alone, with no full stop, for a file that keeps it: one that ends in a colon is whole with its step only. */
export const reasonOf = refusal => (refusal.why.endsWith(':') ? refusalText(refusal) : refusal.why).replace(/\.$/, '');
/** The step alone, for the reader of a landing that ended by itself. */
export const landsNext = refusal => nextWords((refusal.ended ?? refusal).next, 'ended');

/** What the owner is told of a landing that ended, or of a branch that a run's report keeps; `path` its plan's, for the prompt that goes on; `next`: what they do first, where the press alone is not the step. */
export function landingWords(title, view, path, next = nextWords(LAND_IT, 'ended')) {
  const name = `"${withoutControls(title)}"`;
  if (view.state === 'landed') return view.by === 'merge' ? `${name} is merged into ${withoutControls(view.into)} on this machine; nothing is pushed.` : `${name}: its pull request is merged into ${withoutControls(view.into)}.`;
  if (view.isUnopened) return `${name}: its branch is pushed, and its pull request is yours to open. Press "It is merged" in the cockpit once it is.`;
  if (view.state === 'pull request') return `${name}: its pull request is open and its checks run now; /steward, typed in a session on its branch, watches them. Press "It is merged" in the cockpit once it is.`;
  const prompt = goOnPrompt(view, path);
  // The prompt ends with the reason: it is told once.
  if (prompt !== null) return `${name} is not landed, its branch is kept. To go on, say: ${prompt}`;
  return `${name} is not landed: ${withoutControls(view.why)}. Its branch is kept. ${next}`;
}
