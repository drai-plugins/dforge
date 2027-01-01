// What a press may do: the one function from the facts to the buttons that stand, and to why a press does not go.
import { buildingPhases, phaseWords, pieceName } from './model.mjs';
import { cutText, isLimitWait, waitsWords } from './run.mjs';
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

// ---- The facts in the words of the rules ----

const recordOf = ({ run }) => (run === null || run === 'offer' || run.record.state === 'finished' ? null : run.record);
const isUnread = f => f.error !== null || f.plan === null;
const isClosed = f => f.plan?.closed != null;
const isLanded = f => f.plan?.landed != null;
const hasReport = f => f.report !== null || f.worktree?.kind === 'report' || f.worktree?.isReported === true;
const isLandingOn = ({ landing }) => landing !== null && ['landing', 'asked', 'moved', 'waiting'].includes(landing.state);
/** Whether the plan's work is over for a run: nothing of it is gone on with. */
const isDone = f => isClosed(f) || isLanded(f) || hasReport(f);
const isUnderWay = f => ['running', 'waiting'].includes(recordOf(f)?.state) || recordOf(f)?.auto === true;
const isAside = f => f.run?.isAside === true;

/** Whether the plan's own run says how it stands: one under way does, one that has stopped only until there is a report or the plan has landed, which then say more. */
export const isRunTold = f => recordOf(f) !== null && (isUnderWay(f) || f.run.isElsewhere || !(isLanded(f) || hasReport(f)));

// A run at work whose report is there already has not finished: its last turn goes on, and what comes of it is the cockpit's to begin.
const atWork = f => (recordOf(f)?.state === 'running' ? { ...f, land: null, landing: null } : f);

// ---- Why a press does not go ----

/** Made here alone: `why`, and `next`, the one step that leads on. `there` and `codex`: the same for a reader elsewhere, where it is not worked out of these. */
const refuse = (why, next, more = {}) => ({ why, next, ...more });
const SAY_NEXT = { act: 'Say what you want to build next' };
const LAND = ['Merge', 'Pull request'];

const sayContinue = f => ({ say: `Continue ${f.path}` });
const over = { why: 'It is over:', next: { act: 'see Plans' } };

/** What a plan that is built and verified still has to come: its landing, in each of its states. */
function verified(f) {
  if (isLandingOn(f)) return refuse('It is built, and its branch is landing.', { act: 'Wait for it, or press Stop', press: ['Stop'] }, { there: over });
  const offered = offersOf(f);
  if (offered.includes('It is merged')) return refuse('It is built, and its pull request is open.', { press: ['It is merged'], when: 'once it is' }, { there: over });
  return refuse('It is built and verified.', offered.includes('Merge') ? { press: LAND } : SAY_NEXT, { there: over });
}

const builtElsewhere = f => {
  const { worktree, branch } = f.plan;
  if (f.stands === 'gone') return refuse('Its worktree is gone:', { act: `say Continue ${pieceName(f.path)}` });
  if (worktree === null) {
    const on = withoutControls(branch);
    return refuse(`Built on ${on}.`, { act: 'Switch to that branch, then start it' }, { there: { why: `Its worktree stands on another branch, not on ${on}.`, next: { act: 'Switch it there', isAgain: true } } });
  }
  const id = f.worktree?.id;
  if (id !== undefined) return refuse(`Built in ${worktree}.`, { type: `claude attach ${id}`, lead: 'Look in with' });
  return refuse(`Built in ${worktree}.`, f.worktree?.kind === 'none' ? { press: ['Run in background'], when: ', or start it there' } : { act: 'Start it there' });
};

const halfBuilt = f => {
  const building = buildingPhases(f.plan.phases);
  const words = phaseWords(building);
  const isOne = building.length === 1;
  return refuse(`${words[0].toUpperCase()}${words.slice(1)} ${isOne ? 'is' : 'are'} half built:`, { act: `finish ${isOne ? 'it' : 'them'}, or say Continue ${pieceName(f.path)}` });
};

const reportWhy = f => (f.report !== null && 'error' in f.report ? 'it cannot be read' : null);

// ---- The rules ----
// Each in the order that it is asked in: `holds`, with the facts there are; `says`, why the press does not go. `hides`: it
// makes no sense in this state, so its button does not stand.

const hides = (holds, says) => ({ holds, says, hides: true });

const FILE = hides(isUnread, f => refuse(`${withoutControls(f.path)} cannot be read.`, { act: 'Look whether it is there and whole', isAgain: true }));
const CLOSED = hides(isClosed, () => refuse('It is closed.', SAY_NEXT, { there: over }));
const LANDED = hides(isLanded, () => refuse('It has landed.', SAY_NEXT, { there: over }));
const REPORTED = hides(hasReport, f => {
  const why = f.open ?? reportWhy(f);
  return why === null ? verified(f) : refuse(`It has a report: ${withoutControls(why)}.`, sayContinue(f), { there: over, codex: { why: 'It has a report.', next: sayContinue(f) } });
});
// A landing, or a request, is told of a plan that is built, also while a merge has its report aside.
const LANDS = hides(f => landingSeen(f) !== null, verified);
const TERMINAL = hides(f => f.isTerminal === false, () => refuse('Only in the terminal.', { act: 'Open this project there' }));
const NOT_APPROVED = hides(f => f.plan.approved === null, f => refuse('Not approved.', { act: `Read ${withoutControls(f.path)}, then say that it is approved` }, {
  there: { why: 'It is not approved.', next: { act: `Read ${withoutControls(f.path)} in its worktree`, isAgain: true } },
  codex: { why: 'Not approved.', next: { act: `Read ${withoutControls(f.path)}, say that it is approved`, isAgain: true } },
}));
const ELSEWHERE = hides(f => f.stands !== 'here', builtElsewhere);
const PHASE_UNREAD = hides(f => (f.plan.phasesUnread ?? []).length > 0, f => refuse(`A phase of the plan is not read, so a run would leave it out: "${cutText(withoutControls(f.plan.phasesUnread[0]), 60)}".`, { act: 'Write "### Phase <n>: <name>" there' }));
const HALF_BUILT = hides(f => buildingPhases(f.plan.phases).length > 0, halfBuilt);
const ON_ITS_WAY = hides(f => f.startsAfter !== null, () => refuse('A start is already on its way.', { act: 'Wait for it, or stop it with /dforge:cockpit stop' }));
const NO_RUN = hides(f => recordOf(f) === null, () => refuse('No auto run and no landing is on here.', { act: 'There is nothing to stop' }));
const TAKEN = hides(f => f.run?.isElsewhere === true, () => refuse('A run is on in another session.', { act: 'Let it end, or stop it with /dforge:cockpit stop' }));
const NOT_FREE = hides(f => f.run !== 'offer', () => refuse('Another auto run is on or stopped in this checkout.', { act: 'Go on with it or dismiss it first: /dforge:cockpit run asks which' }));
const IS_LANDING = hides(isLandingOn, () => refuse('Its branch is landing.', { act: 'Wait for it, or press Stop', press: ['Stop'] }));

/** What a part that waits for others says ahead of any press, beside the button that stays. */
const WAITS = { holds: f => (f.waitsFor ?? []).length > 0, says: f => refuse(waitsWords(f.waitsFor), { act: 'It can start once that one is verified' }), shown: true };

const nothingToLand = kind => hides(f => f.land?.kind !== kind, () => refuse(kind === 'land' ? 'There is nothing of it to land here.' : 'No pull request of it is open.', SAY_NEXT));
const canStop = f => f.startsAfter !== null || (isRunTold(f) && !f.run.isElsewhere && !isAside(f) && (['running', 'waiting'].includes(recordOf(f).state) || isLimitWait(recordOf(f)))) || (!isRunTold(f) && isLandingOn(f));
const canGoOn = f => !isAside(f) && f.run.canGoOn === true && (recordOf(f).state === 'stopped' || recordOf(f).waitingFor === 'you');

const LANDING_RULES = kind => [FILE, CLOSED, LANDED, IS_LANDING, nothingToLand(kind)];
const RULES = {
  'Auto run': [TERMINAL, FILE, CLOSED, LANDED, ELSEWHERE, NOT_APPROVED, REPORTED, LANDS, PHASE_UNREAD, WAITS, HALF_BUILT, NOT_FREE, ON_ITS_WAY],
  'Go on': [FILE, CLOSED, LANDED, REPORTED, NO_RUN, TAKEN, ON_ITS_WAY, hides(f => !canGoOn(f), () => refuse('The auto run is on.', { act: 'Let it end, or press Stop', press: ['Stop'] }))],
  'Run in background': [FILE, CLOSED, LANDED, REPORTED, hides(f => f.stands !== 'elsewhere' || f.worktree?.kind !== 'none' || f.isInSubs === true, f => (f.stands === 'here' ? refuse('It is built in this checkout.', { act: 'Start it here' }) : builtElsewhere(f)))],
  Stop: [hides(f => !canStop(f), () => refuse('No auto run and no landing is on here.', { act: 'There is nothing to stop' }))],
  Dismiss: [NO_RUN, TAKEN, ON_ITS_WAY, hides(f => !isAside(f) && recordOf(f).state !== 'stopped', () => refuse('Not dismissed: the auto run is on.', { press: ['Stop'], when: 'first' })), hides(f => !isRunTold(f) && isLandingOn(f), () => refuse('Its branch is landing.', { press: ['Stop'], when: 'first' }))],
  Merge: LANDING_RULES('land'),
  'Pull request': LANDING_RULES('land'),
  'It is merged': LANDING_RULES('pull request'),
  Deferred: [hides(f => isUnread(f) || isClosed(f) || f.startsAfter !== null || isRunTold(f) || !(f.deferred?.own > 0) || !['kept', 'landed', 'left'].includes(landingSeen(f)?.state), () => refuse('Nothing of it is left to you.', SAY_NEXT))],
  Resume: [FILE, hides(f => f.worktree?.kind === 'report' || f.worktree?.isReported === true, f => refuse('its plan has a report.', sayContinue(f))),
    hides(f => landingSeen(f)?.state === 'landed', () => refuse('its plan has landed.', SAY_NEXT)),
    hides(f => f.worktree?.kind === 'session' || f.worktree?.kind === 'starting' || (f.worktree?.kind === 'run' && ['running', 'waiting'].includes(f.worktree.record.state)), builtElsewhere),
    hides(f => f.noteEnd === null || f.noteEnd === 'used' || f.noteEnd === 'here', f => refuse(f.noteEnd === null ? 'the note is gone.' : 'the note is in use.', sayContinue(f)))],
};
export const PRESSES = Object.keys(RULES);

/** How the plan's landing stands: what is told of it, else what the plan's own line says where nobody reads more. */
export function landingSeen({ plan, landing, land }) {
  if (landing !== null) return landing;
  if (plan !== null && plan.landed !== null) return { state: 'landed', by: plan.pullRequest === null ? 'merge' : 'pull request', into: plan.from?.branch ?? 'the default branch' };
  return land?.kind === 'pull request' ? { state: 'pull request', ...(land.isUnopened ? { isUnopened: true } : {}) } : null;
}

const NO_FACTS = { plan: null, error: null, report: null, run: null, stands: 'here', worktree: null, land: null, landing: null, deferred: null, startsAfter: null, waitsFor: [], noteEnd: null };
const given = facts => atWork({ ...NO_FACTS, ...facts });

/** The presses whose buttons stand in this state, in the order that the pane has them. */
export function offersOf(facts) {
  const f = given(facts);
  return PRESSES.filter(press => !RULES[press].some(rule => rule.hides === true && rule.holds(f)));
}

/** Why `press` does not go in this state: the first of its rules that holds; null when it goes. */
export function refusalOf(press, facts) {
  const f = given(facts);
  return RULES[press].find(rule => rule.holds(f))?.says(f) ?? null;
}

/** Why `press` would not go, said beside its button before anybody presses it; null for nothing. */
export function shownWhy(press, facts) {
  const f = given(facts);
  return RULES[press].find(rule => rule.shown === true && rule.holds(f))?.says(f).why ?? null;
}
