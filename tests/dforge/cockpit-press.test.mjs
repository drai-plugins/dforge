// What a press may do (hooks/cockpit/press.mjs), over every combination of place, plan, report, run, landing and note
// (cockpit-press-states.mjs), against the four rules: what the words tell to press is there; nothing done is offered
// again; each refusal says the next step; the pane and the card agree.
import assert from 'node:assert/strict';
import test from 'node:test';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

import { LANDINGS_OF, PRESSES, askedAgain, brokenTree, goesByItself, heldOpen, landsFirst, landsNext, movedOn, noRepository, noTree, nothingOn, offersOf, oldChanged, oldTurnOn, olderRun, pickedApart, promptOf, reasonOf, refusalOf, refusalText, removalCut, removalOffers, runMayBeOn, runsUnread, stands, stillRuns, stoppedAgain, stoppedEarly, takenFirst, usesUnread } from '../../plugins/dforge/hooks/cockpit/press.mjs';
import * as press from '../../plugins/dforge/hooks/cockpit/press.mjs';
import { designSeen } from '../../plugins/dforge/hooks/cockpit/model.mjs';
import { glanceOf, statusOf } from '../../plugins/dforge/hooks/cockpit/status.mjs';
import { noPlansCard, plansCard } from '../../plugins/dforge/hooks/cockpit/view.mjs';
import { CALM, LANDINGS, NOTES, PATH, PLACES, planIn, PRESSED_AT, pressedAt, REASONS, REPORTS, RUNS, seenAt, STATES, TREE } from './cockpit-press-states.mjs';
import { CARDS, PLANS } from './cockpit-states.mjs';

// ---- The rules, told from the facts and never from press.mjs ----

const LABEL = new RegExp(`\\b[Pp]ress (?:"?(${PRESSES.join('|')})"?)(?: or "?(${PRESSES.join('|')})"?)?`, 'g');
const named = text => [...text.matchAll(LABEL)].flatMap(([, one, other]) => [one, other].filter(Boolean));
const wordsOf = status => [status.words, status.why, status.say, status.or, status.refused, status.below?.words].filter(Boolean).join(' ');

const STARTS = ['Auto run', 'Go on', 'Run in background'];
const isLandingIn = ({ landing }) => LANDINGS[landing].before !== undefined && LANDINGS[landing].before.state !== 'not landed';
/** Whether its branch is landing as far as this place can tell beside a report that is not read: in a worktree, and of one, nobody knows. */
const isLandingHere = one => { const { isInside, tree, isNoGit } = PRESSED_AT[one.place]; return !isInside && !tree && !isNoGit && isLandingIn(one); };
/** The presses whose work is done in this combination, as its files have it. */
function doneIn({ place, state, report, run, landing, note }) {
  const plan = planIn(place, state, landing);
  const isOver = plan.closed !== null || plan.landed !== null;
  const own = RUNS[run];
  const record = own.of === undefined ? own.record : undefined;
  const isOn = record !== undefined && (['running', 'waiting'].includes(record.state ?? 'running') || record.auto === true);
  const isLanding = isLandingIn({ landing });
  return [
    // A report that cannot be read ends nothing: a run that has stopped beside it goes on, and nothing begins anew.
    ...(isOver || REPORTS[report] !== null ? STARTS.filter(one => isOver || report !== 'not read' || isLandingHere({ place, landing }) || one !== 'Go on') : []),
    ...(isOver || landing === 'request open' ? ['Merge', 'Pull request'] : []),
    ...(plan.landed !== null ? ['It is merged'] : []),
    ...(!isOn && !isLanding && own.after === undefined ? ['Stop'] : []),
    ...(record === undefined ? ['Dismiss'] : []),
    ...(note === 'in use' || note === 'older than the report' || note === 'none' ? ['Resume'] : []),
  ];
}

// The pane's ways on that take a press of the owner's: the card has one of them, or leads there. A Resume counts where nothing goes on.
const WAYS = ['Stop', 'Auto run', 'Go on', 'Run in background', 'Merge', 'Pull request', 'It is merged'];
/** What the card's button has to be, from the pane's: by one order where the session's own state, a step or a note comes first. */
function cardOf({ status, offers, shown }) {
  if (status.busy !== null || (shown.plan?.codexRun && status.words.includes('in Codex'))) return [null];
  // It goes on by itself: the press that changes that.
  if (offers.includes('Stop')) return shown.run?.record?.waitingFor === 'you' && offers.includes('Go on') ? ['Go on'] : ['Stop'];
  if (offers.includes('Resume') && (status.isAtRest || shown.worktree?.kind === 'none')) return ['Resume', ...(shown.worktree?.kind === 'none' ? ['Open'] : [])];
  const [first] = ['Auto run', 'Go on', 'Deferred'].filter(one => offers.includes(one));
  if (first !== undefined) return [first];
  return offers.some(one => WAYS.includes(one)) ? ['Open'] : ['Open', null];
}

// ---- Every combination ----

/** What no files can give, each with the code that says so (evidence/cannot-come.md), and how many go by it. */
const CANNOT_COME = { 'a note older than a report that is not there': { is: ({ report, note }) => report === 'none' && note === 'older than the report', n: 17_820 } };

const DIMENSIONS = Object.entries({ place: PLACES, state: STATES, report: REPORTS, run: RUNS, landing: LANDINGS, note: NOTES }).map(([name, all]) => [name, Object.keys(all)]);
function* combinations(at = 0, one = {}) {
  if (at === DIMENSIONS.length) return yield one;
  const [name, all] = DIMENSIONS[at];
  for (const value of all) yield* combinations(at + 1, { ...one, [name]: value });
}

const buttonsIn = card => card.rows.flat().filter(one => one.button !== undefined).map(one => one.button);

/** A state by its words, without what differs from plan to plan, and the buttons that stand in it. */
const kindOf = (status, offers) => [status.words.replace(/^closed .*/, 'closed').replace(/ · \d+ choices?$/, '').replace(/since [\d-]* ?[\d:]+/, 'since then').replace(/^built on \S+/, 'built on a branch').replace(/phases? [\d-]+/, 'phase n').replace(/\d+ \(\d+ planned\)|\d+ of \d+/, 'n of n').replace(/\d+ asks?/, 'n asks'), offers.filter(one => one !== 'Deferred').join(', ')].join(' | ');
/** The pictures of what none of the six says: another session at work on the marked phase, and a worktree that nobody has looked into yet, or whose start is on its way. */
const BESIDE = ['P2s', 'P3', 'U2', 'WT1h'];

/** What breaks a rule in one place, how many were looked at, and how many were left out by each reason. */
function lookAt(place) {
  const broken = [];
  const left = Object.fromEntries(Object.keys(CANNOT_COME).map(name => [name, 0]));
  const drawn = new Set();
  const kinds = new Set();
  let n = 0;
  const fails = (rule, what, one) => broken.push(`${rule}: ${what} — ${Object.values(one).join(' · ')}`);
  for (const one of combinations(1, { place })) {
    const why = Object.keys(CANNOT_COME).find(name => CANNOT_COME[name].is(one));
    if (why !== undefined) {
      left[why] += 1;
      continue;
    }
    n += 1;
    const { shown } = seenAt(one);
    if (shown === null) continue;
    const status = statusOf(shown);
    const offers = offersOf(shown);
    kinds.add(kindOf(status, offers));
    const { press } = glanceOf({ shown });
    for (const name of named(wordsOf(status))) if (!offers.includes(name)) fails('1, the words name a button that is not there', name, one);
    for (const name of doneIn(one)) if (offers.includes(name)) fails('2, done and offered again', name, one);
    const wanted = cardOf({ status, offers, shown });
    if (!wanted.includes(press)) fails('4, the card', `has ${press}, and the pane ${offers.join(', ')}`, one);
    // What is drawn hangs on these alone: each picture of them is drawn once.
    const sign = JSON.stringify([status, shown.land, shown.noteEnd, offers, shown.note === null]);
    if (drawn.has(sign)) continue;
    drawn.add(sign);
    const buttons = buttonsIn(plansCard(shown, 56)).sort();
    if (buttons.join() !== [...offers].sort().join()) fails('4, the pane draws', `${buttons.join(', ')} where ${offers.join(', ')} are offered`, one);
  }
  return { n, left, broken: broken.slice(0, 20), all: broken.length, kinds: [...kinds] };
}

/** One thread for each place: one alone takes over 10 seconds. Each ends with its place, and one that has none is not begun. */
const THREADS = Object.keys(PRESSED_AT).length;
function shared(places, work) {
  const shares = Array.from({ length: THREADS }, (_, i) => places.filter((_, at) => at % THREADS === i));
  return Promise.all(shares.filter(share => share.length > 0).map(share => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { places: share, work } });
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', code => reject(new Error(`a thread ended with ${code} and no answer`)));
  }))).then(found => found.flat());
}

// ---- Every refusal ----

const FREE = { place: 'here', state: 'paused', report: 'none', run: 'none', landing: 'merge', note: 'none' };
/** Auto run and Go on with the buttons of their question, the command, the dialog that asks how a plan is built, Run in background, Codex's start line, Resume and Hand off, what is sent from here, and who asks for each. */
const ASKERS = { 'Auto run': ['press'], Start: ['press', 'follows'], 'Go on': ['press'], 'Fresh session': ['press', 'goOn'], 'Go on here': ['press'], 'New session': ['press'], 'Take up': ['press'], 'This session': ['press'], 'Run in background': ['press'], Codex: ['press'], Resume: ['press'], 'Hand off': ['press'], Leave: ['press'], Plan: ['press'], 'Plan them': ['press'], Merge: ['press'], 'Pull request': ['press'], 'It is merged': ['press'], Landing: ['landing'] };
/** Nobody elsewhere hears of these: the owner is where they pressed. */
const HEARD_HERE = ['Stop', 'Dismiss', 'Go on', 'Fresh session', 'Go on here', 'This session', 'Run in background', 'Codex', 'Resume', 'Hand off', 'Leave', 'Plan', 'Plan them', 'Merge', 'Pull request', 'It is merged'];
/** These go by no plan on show. */
const SENDS = ['Leave', 'Plan', 'Plan them'];
const LANDS = ['Merge', 'Pull request', 'It is merged'];
/** No button: what the cockpit does by itself after a run. */
const ITSELF = 'Landing';
/** What clears the conversation, or may do so for its prompt, goes by more than the plan. */
const CLEARS = ['Resume', 'Hand off', ...SENDS, ...LANDS, ITSELF];
const OF_SENDS = ['sending', 'isTurnDue', 'picked', 'build', 'design', 'hasPlan', 'landsAs', 'offBase', 'dirty', 'claim', 'ownWords', 'hasRemote', 'answers', 'outcome', 'mayLand', 'base', 'nextOnIt', 'tip', 'uncovered', 'unreviewed', 'swept', 'missing'];
/** The reasons that these alone are asked for: the test of two reasons at once holds that no other press minds one. */
const OF_CLEARS = Object.keys(REASONS).filter(name => Object.keys(REASONS[name]).every(fact => ['busy', 'runInWay', 'way', 'hasTalked', 'begun', ...OF_SENDS].includes(fact)));
/** Where each can go: a session in the background is for a plan in a worktree, and what lands is built. */
const FREE_FOR = press => (press === 'Run in background' ? { ...FREE, place: 'the worktree, from outside' } : LANDS.includes(press) || press === ITSELF ? { ...FREE, state: 'built', report: 'clean', landing: press === 'It is merged' ? 'request open' : 'merge' } : FREE);
/** Those that a Go on is asked for where the run has stopped; the others take a plan that no run is on. */
const OF_A_RUN = ['Go on', 'Fresh session', 'Go on here'];
/** With the command for a plan whose own run has stopped. */
const GO_ON = [...OF_A_RUN, 'Take up'];
const READERS = ['here', 'there', 'codex', 'goOn', 'follows'];
/** What a second press of the owner's lets pass, and nobody else's. */
const TOLD = { 'a session is at work': { atWork: { ...REASONS['a session is at work'].atWork, isTold: true } } };
const SPEAKS_OF_HERE = /\b(?:this checkout|this branch|here|press)\b/i;

/** The cells that the pane leaves a card at 40 columns. */
const NARROW = 36;
const squeezed = text => text.replace(/\s/g, '');
/** What is wrong with a refusal as the pane draws it at 40 columns: its next step begins a row of its own and is whole, its reason takes three rows at most (UX-3). */
function cutIn(refusal, reader = 'here') {
  const { why } = refusal[reader] ?? refusal;
  const step = squeezed(refusalText(refusal, reader).slice(why.length));
  const rows = noPlansCard({ oldPlans: 0, notResumed: press.inParts(refusal, { reader }) }, NARROW).rows.map(row => row.map(one => one.text).join(''));
  const said = rows.slice(rows.findIndex(row => row.startsWith('× '))).map(row => row.slice(2));
  const from = said.findIndex((_, at) => squeezed(said.slice(at).join('')) === step);
  return from >= 1 && from <= 3 ? [] : [`${reader}: at 40 columns ${from < 1 ? 'the step has no rows of its own' : `the reason takes ${from} rows`}: ${said.join(' / ')}`];
}
const drawnOnce = new Set();

/** What is wrong with a refusal: it says the next step to each of its readers, and a press that it names is one of those `offered`. */
function wrongIn(press, refusal, offered) {
  if ('needs' in refusal) return [`asks for ${refusal.needs}, which was read`];
  return READERS.flatMap(reader => {
    const text = refusalText(refusal, reader);
    const { why, next } = refusal[reader] ?? refusal;
    const isDrawn = ['here', 'goOn', 'follows'].includes(reader) && !drawnOnce.has(text) && drawnOnce.add(text);
    return [
      ...(isDrawn ? cutIn(refusal, reader) : []),
      ...(text.length > why.length + 2 && (text.endsWith('.') || (next.paste !== undefined && text.endsWith(next.paste))) && !/undefined|null|\.\.|\.:/.test(text) ? [] : [`${reader}: no next step: ${text}`]),
      // Of a start alone a reader elsewhere hears.
      ...(reader === 'there' && !HEARD_HERE.includes(press) && SPEAKS_OF_HERE.test(text) ? [`${reader}: speaks of here: ${text}`] : []),
      ...(reader === 'here' ? [...named(text), ...(next.press ?? [])].filter(name => !offered.includes(name)).map(name => `names ${name}, which does not stand: ${text}`) : []),
    ];
  });
}

const STARTED_BY = Object.entries(ASKERS).flatMap(([press, askers]) => askers.map(by => [press, by]));
const CLEARED_BY = STARTED_BY.filter(([press]) => ['Resume', 'Hand off'].includes(press));
const LOOKED_BY = STARTED_BY.filter(([press]) => ![...SENDS, ...LANDS, ITSELF].includes(press));
/** Each refusal of a start and of a Go on in one place, with no reason of the moment and with each: what is wrong in any, and the reasons met. */
function refusedIn(place) {
  const wrong = new Set();
  const met = new Set();
  const looked = new Set();
  for (const state of Object.keys(STATES)) for (const report of FEW) for (const run of Object.keys(RUNS)) for (const landing of LANDED_AS) {
    if (STATES[state].text === null) continue;
    const one = { ...FREE, place, state, report, run, landing, note: 'ready' };
    const seen = seenAt(one);
    const offered = offersOf(seen.shown);
    const beside = offered.join();
    const calm = pressedAt(one, [], true, seen);
    // A landing goes by its buttons and by what is read at its press: all states with the same buttons are one.
    const ways = looked.has(beside) ? [] : LANDS.filter(press => offered.includes(press));
    looked.add(beside);
    for (const press of ways) for (const name of Object.keys(REASONS)) {
      const refusal = refusalOf(press, { ...calm, ...REASONS[name] });
      if (refusal === null) continue;
      met.add(refusal.why);
      for (const what of wrongIn(press, refusal, offered)) wrong.add(`${press}: ${what}`);
    }
    for (const reasons of [[], ...Object.keys(REASONS).map(name => [name])]) {
      const isOfClears = OF_CLEARS.includes(reasons[0]);
      // Of a plan these two read no more than its note's way and its Run line: all states with the same of both, and the same buttons, are one.
      if (isOfClears) {
        const sign = `${reasons[0]}|${beside}|${calm.way?.is}|${calm.plan?.codexRun}`;
        if (looked.has(sign)) continue;
        looked.add(sign);
      }
      const facts = isOfClears ? { ...calm, ...REASONS[reasons[0]] } : pressedAt(one, reasons, true, seen);
      for (const [press, by] of isOfClears ? CLEARED_BY : LOOKED_BY) {
        // A command may ask for what has no button: it is refused the same, but for the words of its button.
        if (press === 'Resume' && !offered.includes(press)) continue;
        facts.by = by;
        const refusal = refusalOf(press, facts);
        if (refusal === null) continue;
        met.add(refusal.why);
        // The same words beside the same buttons are looked at once.
        const sign = `${press}|${by}|${beside}|${refusal.why}|${refusal.next?.act}`;
        if (looked.has(sign)) continue;
        looked.add(sign);
        for (const what of wrongIn(press, refusal, offered)) wrong.add(`${press}, ${by}: ${what}`);
      }
    }
  }
  return { wrong: [...wrong], met: [...met] };
}
const FEW = ['none', 'clean', 'asks open', 'not read'];
const LANDED_AS = ['nothing to land', 'merge', 'landing', 'request open', 'merged'];

/** In one place, with no reason of the moment: what goes on finished work, and what stands and does not go. */
function goesIn(place) {
  const wrong = [];
  for (const state of Object.keys(STATES)) for (const report of Object.keys(REPORTS)) for (const run of Object.keys(RUNS)) for (const landing of Object.keys(LANDINGS)) {
    if (STATES[state].text === null) continue;
    const one = { ...FREE, place, state, report, run, landing };
    const seen = seenAt(one);
    const facts = { ...pressedAt(one, [], true, seen), isCodexTold: true };
    const plan = planIn(place, state, landing);
    const isOver = doneIn(one).includes('Auto run') && !STATES[state].isUnread;
    for (const [press, by] of isOver ? STARTED_BY.filter(([press]) => !CLEARS.includes(press)) : []) {
      // A report that cannot be read ends no run: what goes on with one that has stopped here goes past it.
      if (GO_ON.includes(press) && report === 'not read' && plan.closed === null && plan.landed === null && seen.shown.stands === 'here' && !isLandingHere(one)) continue;
      // Codex has its own folder alone, and no view of a worktree from outside.
      if (press === 'Codex' && PRESSED_AT[place].stands !== 'here') continue;
      // Its own session takes up what a report leaves open, and one in the background is told what to do about one that is cut off (B3.341).
      const isLeft = plan.closed === null && plan.landed === null && (press === 'This session' ? seen.shown.stands === 'here' && report !== 'clean' : press === 'Run in background' && report === 'not read');
      const why = isLeft ? undefined : refusalOf(press, { ...facts, by });
      // A gate on CI is the landing's to wait for where there is one, and open where there is none: either answer is right.
      if (isLeft && press === 'This session' && report !== 'a gate on CI') {
        const not = refusalOf(press, { ...facts, by });
        if (not !== null && !/is landing|pull request is open/.test(not.why)) wrong.push(`${press} says "${not.why}" of what a report leaves open: ${Object.values(one).join(' · ')}`);
      }
      if (why === null) wrong.push(`${press}, ${by}, goes on finished work: ${Object.values(one).join(' · ')}`);
      // Nor does the refusal send its owner to another place to start it there. While a session starts in the worktree nobody has seen that the report there is cut off.
      else if (why !== undefined && !(report === 'not read' && facts.worktree?.kind === 'starting') && /\bstart it\b|Run in background/i.test(refusalText(why))) wrong.push(`${press}, ${by}, says "${refusalText(why)}" of finished work: ${Object.values(one).join(' · ')}`);
    }
    const offers = offersOf(seen.shown);
    for (const press of ['Auto run', 'Go on']) {
      // One that waits for its owner gets their word, and is asked for no more.
      if (!offers.includes(press) || (press === 'Go on' && RUNS[run].record?.waitingFor === 'you')) continue;
      const why = refusalOf(press, facts);
      if (why !== null) wrong.push(`${press} stands and says "${why.why}": ${Object.values(one).join(' · ')}`);
    }
    for (const press of LANDS) {
      const why = offers.includes(press) ? refusalOf(press, facts) : null;
      if (why !== null) wrong.push(`${press} stands and says "${why.why}": ${Object.values(one).join(' · ')}`);
    }
    // A Resume that stands goes on from the plan's note, whatever its report says.
    const noted = { ...one, note: 'ready' };
    const seenSo = seenAt(noted);
    if (!offersOf(seenSo.shown).includes('Resume')) continue;
    const not = refusalOf('Resume', { ...pressedAt(noted, [], true, seenSo), isCodexTold: true });
    if (not !== null) wrong.push(`Resume stands and says "${not.why}": ${Object.values(noted).join(' · ')}`);
  }
  return wrong;
}

const WORK = { lookAt, refusedIn, goesIn };
if (!isMainThread && workerData?.places !== undefined) parentPort.postMessage(workerData.places.map(WORK[workerData.work]));
else {
  test('every combination of place, plan, report, run, landing and note holds the four rules', async () => {
    const found = await shared(Object.keys(PLACES), 'lookAt');
    const sum = of => found.reduce((all, one) => all + of(one), 0);
    assert.deepEqual(found.flatMap(one => one.broken).slice(0, 20), [], `${sum(one => one.all)} of ${sum(one => one.n)} break a rule`);
    const kinds = new Set(found.flatMap(one => one.kinds));
    assert.deepEqual(Object.entries(PLANS).flatMap(([key, given]) => [given].flat().map(facts => `${key}: ${kindOf(statusOf(facts), offersOf(facts))}`)).filter(one => !kinds.has(one.slice(one.indexOf(': ') + 2))).map(one => one.split(':')[0]), BESIDE, 'each pictured state is one of the table');
    // Each of the six at every value, but for what is left out, by its reason.
    assert.equal(sum(one => one.n + Object.values(one.left).reduce((a, b) => a + b, 0)), DIMENSIONS.reduce((all, [, values]) => all * values.length, 1));
    for (const [name, { n }] of Object.entries(CANNOT_COME)) assert.equal(sum(one => one.left[name]), n, name);
  });

  test('each state that has a picture has the buttons that are offered in it, and its words name no other', () => {
    for (const [key, given] of Object.entries(PLANS)) for (const facts of [given].flat()) {
      const offers = offersOf(facts);
      // A list of what is deferred, and what stands of other plans, have buttons of their own.
      // A press at work stands in the place of its buttons.
      const land = facts.land ? { ...facts.land, isSending: false } : null;
      assert.deepEqual(buttonsIn(plansCard({ ...facts, land, deferred: null, ...(offers.includes('Deferred') ? { deferred: { ...facts.deferred, items: 0 } } : {}) }, 56)).sort(), [...offers].sort(), key);
      for (const name of named(wordsOf(statusOf(facts)))) assert.ok(offers.includes(name), `${key}: ${name}`);
    }
    for (const [key, { facts }] of Object.entries(CARDS)) {
      const { press } = glanceOf(facts);
      if (facts.shown && ['Auto run', 'Go on', 'Stop', 'Deferred'].includes(press)) assert.ok(offersOf(facts.shown).includes(press), `${key}: ${press}`);
    }
  });

  test('outside the terminal nothing stands that would clear the conversation', () => {
    for (const run of Object.keys(RUNS)) for (const note of Object.keys(NOTES)) {
      const { shown } = seenAt({ place: 'here', state: 'paused', report: 'none', run, landing: 'merge', note }, false);
      assert.deepEqual(offersOf({ ...shown, isTerminal: false }).filter(one => ['Auto run', 'Go on', 'Resume'].includes(one)), [], `${run} · ${note}`);
    }
  });

  test('a refusal is said for each of its five readers, the next step last', () => {
    const at = over => pressedAt({ ...FREE, ...over });
    const said = (press, over, reader, more = {}) => refusalText(refusalOf(press, { ...at(over), ...more }), reader);
    const { path } = at({});
    for (const [over, reader, words, more] of [
      [{ state: 'closed' }, 'here', 'It is closed. Say what you want to build next.'],
      [{ state: 'closed' }, 'there', 'It is over: see Plans.'],
      [{ state: 'not approved' }, 'here', `Not approved. Read ${path}, then say that it is approved.`],
      [{ state: 'not approved' }, 'codex', `Not approved. Read ${path}, say that it is approved, then send the line again.`],
      [{ state: 'not approved' }, 'there', `It is not approved. Read ${path} in its worktree, then start it again.`],
      [{ state: 'built', report: 'clean' }, 'here', 'It is built and verified. Press Merge or Pull request.'],
      [{ state: 'built', report: 'clean', landing: 'request open' }, 'here', 'It is built, and its pull request is open. Press It is merged once it is.'],
      [{ state: 'built', report: 'clean', landing: 'landing' }, 'here', 'It is built, and its branch is landing. Wait for it, or press Stop.'],
      [{ state: 'built', report: 'clean', landing: 'nothing to land' }, 'here', 'It is built and verified. Say what you want to build next.'],
      [{ report: 'asks open' }, 'here', `It has a report: asks 5 and 6 are not done: see the report. Say: Continue ${path}.`],
      [{ report: 'asks open' }, 'codex', `It has a report. Say: Continue ${path}.`],
      [{ place: 'the worktree, from outside' }, 'here', 'Built in .claude/worktrees/2026-12-22-0930-export-csv. Press Run in background, or start it there.'],
      [{ place: 'another branch' }, 'here', 'Built on dforge/2026-12-22-0930-export-csv. Switch to that branch, then start it.'],
      [{ place: 'the worktree, from outside', state: 'built', report: 'clean' }, 'here', 'It is built and verified. Press Merge or Pull request.'],
      [{ place: 'the worktree, from outside', state: 'built', report: 'clean', landing: 'landing' }, 'here', 'It is built, and its branch is landing. Wait for it, or press Stop.'],
      [{ place: 'the worktree, from outside', state: 'built', report: 'asks open' }, 'here', `It has a report: see the report in its worktree. Say: Continue .claude/worktrees/2026-12-22-0930-export-csv/${path}.`],
      [{}, 'here', 'No "## Phases" read. Write the phases as "### Phase <n>: <name>" under "## Phases".', { plan: { ...at({}).plan, phases: [] } }],
      [{}, 'codex', 'No "## Phases" read. Write them as "### Phase <n>: <name>" under "## Phases", then send the line again.', { plan: { ...at({}).plan, phases: [] } }],
      [{ place: 'its own worktree, on another branch' }, 'here', 'Built on dforge/2026-12-22-0930-export-csv. Switch to that branch, then start it.'],
      [{ place: 'its own worktree, on another branch' }, 'there', 'Its worktree stands on another branch, not on dforge/2026-12-22-0930-export-csv. Switch it there, then start it again.'],
      [{ place: 'another branch' }, 'there', 'Its worktree stands on another branch, not on dforge/2026-12-22-0930-export-csv. Switch it there, then start it again.'],
      [{ state: 'its file not read' }, 'here', `${path} cannot be read. Look whether it is there and whole, then press again.`],
      [{ state: 'its file not read' }, 'codex', `${path} cannot be read. Look whether it is there and whole, then send the line again.`],
      [{ state: 'its file not read' }, 'ended', `${path} cannot be read. Look whether it is there and whole, then press Merge or Pull request.`],
      [{ state: 'its file not read' }, 'waiting', `${path} cannot be read. It lands by itself once that has gone.`],
    ]) assert.equal(said('Auto run', over, reader, more), words);
  });

  test('what is built in a worktree and verified, or landing, is said as that from outside, by each start', () => {
    const said = (press, over) => refusalOf(press, { ...pressedAt({ ...FREE, place: 'the worktree, from outside', state: 'built', ...over }), by: 'press' })?.why;
    for (const press of ['Auto run', 'Start', 'Take up', 'New session', 'This session']) {
      assert.equal(said(press, { report: 'clean' }), 'It is built and verified.', press);
      assert.equal(said(press, { report: 'clean', landing: 'landing' }), 'It is built, and its branch is landing.', press);
    }
  });

  test('what a report leaves open is said as that by the dialog that asks how a plan is built, wherever it was built, and a session here may take it up', () => {
    const not = over => press.notOffered(pressedAt({ ...FREE, state: 'built', ...over }));
    const has = (why, at = '') => `It has a report: ${why}. Say: Continue ${at}${PATH}.`;
    for (const [report, why] of [['asks open', 'asks 5 and 6 are not done: see the report'], ['a gate failed', 'the gate "Lint" failed: see the report'], ['not read', 'it cannot be read']]) for (const landing of ['nothing to land', 'merge', 'pull request']) {
      assert.deepEqual(not({ report, landing }), { build: null, fresh: has(why), run: has(why) }, `${report} · ${landing}`);
    }
    // From outside by its path there; in that folder, whatever branch is out, by the path that the session has.
    for (const [place, at] of [['the worktree, from outside', `${TREE}/`], ['its own worktree, on another branch', '']]) for (const [report, why] of [['asks open', 'see the report in its worktree'], ['not read', 'it cannot be read']]) {
      const words = has(why, at);
      assert.deepEqual(not({ place, report }), { build: words, fresh: words, run: words }, `${place} · ${report}`);
    }
    // A landing that is on, or a request, goes first: nobody builds under it.
    assert.match(not({ report: 'not read', landing: 'landing' }).build, /^It is built, and its branch is landing\./);
    assert.match(not({ report: 'asks open', landing: 'request open' }).build, /^It is built, and its pull request is open\./);
  });

  test('a refusal and the state of one plan hand out the same path to go on with', () => {
    const pathIn = text => /Continue (\S+?)[:.]?(?: |$)/.exec(text)?.[1];
    for (const place of Object.keys(PRESSED_AT)) for (const landing of ['nothing to land', 'merge']) for (const report of ['asks open', 'not read']) {
      const one = { ...FREE, place, state: 'built', report, landing };
      const said = statusOf(seenAt(one).shown).say;
      if (said === null) continue;
      assert.equal(pathIn(refusalText(refusalOf('Auto run', pressedAt(one)))), report === 'not read' && !said.includes('docs/') ? PATH : pathIn(said), `${place} · ${landing} · ${report}`);
    }
  });

  test('a run that has stopped beside a report that cannot be read goes on by each of its ways, and nothing begins anew there', () => {
    const at = (run, more = {}) => ({ ...pressedAt({ ...FREE, state: 'built', report: 'not read', run }), ...more });
    const seen = run => { const { shown } = seenAt({ ...FREE, state: 'built', report: 'not read', run }); return [statusOf(shown).buttons, glanceOf({ shown }).press]; };
    assert.deepEqual([seen('stopped by you'), seen('none')], [[['Go on', 'Dismiss'], 'Go on'], [[], null]]);
    for (const press of ['Go on', 'Fresh session', 'Take up']) assert.equal(refusalOf(press, at('stopped by you')), null, press);
    for (const press of ['Auto run', 'Start', 'New session']) assert.match(refusalOf(press, at('none')).why, /^It has a report: it cannot be read/, press);
    for (const press of ['Go on', 'Fresh session', 'Take up']) assert.match(refusalOf(press, pressedAt({ ...FREE, state: 'built', report: 'asks open', run: 'stopped by you' })).why, /^It has a report: /, press);
  });

  test('the record that a claim is written against is asked for the turn that its last session still has (A3.02)', () => {
    const at = reasons => ({ ...pressedAt({ ...FREE, run: 'stopped by you' }, reasons), part: 'record' });
    for (const press of ['Fresh session', 'Go on here']) for (const by of ['press', ...(press === 'Fresh session' ? ['goOn'] : [])]) {
      assert.equal(refusalOf(press, { ...at(['its last turn goes on']), by }).why, 'Its last session still finishes its turn:', `${press}, ${by}`);
      assert.equal(refusalOf(press, { ...at(['it is another run']), by }).why, 'the run is no longer the one you were asked about.', `${press}, ${by}`);
    }
    // What the files say was asked ahead of it, and is not read again.
    assert.equal(refusalOf('Fresh session', { ...at([]), plan: undefined, mode: undefined, changes: undefined }), null);
  });

  test('a refusal names its next step, and a press it names stands there', async () => {
    const found = await shared(Object.keys(PRESSED_AT), 'refusedIn');
    const byThemselves = [landsFirst({ title: 'Other plan', command: 'dforge:cockpit' }), runsUnread('/repo/runs.json'), runMayBeOn('/repo/runs.json'), olderRun(), noRepository('/repo'), usesUnread(), oldTurnOn(), oldChanged(), oldChanged(', so nothing was set aside'), takenFirst()];
    const wrong = [...new Set([...found.flatMap(one => one.wrong), ...byThemselves.flatMap(refusal => wrongIn('Start', refusal, [])), ...[noTree('docs/x/plan.md'), brokenTree('docs/x/plan.md')].flatMap(refusal => wrongIn('Run in background', refusal, []))])];
    assert.deepEqual(wrong.slice(0, 20), [], `${wrong.length} are wrong`);
    const met = new Set(found.flatMap(one => one.met));
    assert.ok(met.size > 65, `only ${met.size} reasons were met`);
  });

  test('what is done is refused whoever asks, and what stands goes when nothing of the moment is in its way', async () => {
    const wrong = (await shared(Object.keys(PRESSED_AT), 'goesIn')).flat();
    assert.deepEqual(wrong.slice(0, 20), [], `${wrong.length} are wrong`);
  });

  test('each reason of the moment holds back the presses that it is there for, and no other', () => {
    const names = Object.keys(REASONS);
    const HERE = ['this session lands another', 'a handoff is being written'];
    const BUSY = ['a dialog is open', 'its turn runs', 'an agent runs', 'a command runs', 'text is not sent', 'a run is on there', 'a last turn goes on there', 'a start is on its way'];
    const PARTS = ['a part has no report', 'two parts have none, one landed elsewhere', 'a part landed elsewhere'];
    const TO_START = [...HERE, 'this session builds elsewhere', ...PARTS, 'another build on the branch'];
    const TO_BUILD = ['plan mode', 'dontAsk', 'the changes cannot be read'];
    const TO_GO_ON = [...HERE, 'this session builds elsewhere', ...TO_BUILD, 'its session stands elsewhere', 'its last turn goes on', 'it is another run'];
    const TO_SEND = [...HERE, ...BUSY, 'a prompt is being sent', 'the session is leaving', 'a prompt has gone in'];
    const AT_HOME = ['a build stands where the plan goes', 'another branch is out where it lands', 'files lie changed where it lands', 'another session lands there', "the copy there has the owner's words"];
    const TO_LAND = [...TO_SEND, ...AT_HOME, 'it cannot be landed from here'];
    const HELD = {
      'Auto run, press': TO_START,
      'Start, press': [...TO_START, ...TO_BUILD, 'a session is at work', 'a merge has conflicts'],
      'Start, follows': [...TO_START, ...TO_BUILD, 'the runs cannot be read', 'a merge has conflicts'],
      'Go on, press': [...HERE, 'an older dforge has it', 'its last turn goes on'],
      'Fresh session, press': [...TO_GO_ON, 'its files are listed by nobody'],
      'Fresh session, goOn': [...TO_GO_ON, 'its files are listed by nobody', 'the text changed', 'it stopped anew'],
      'Go on here, press': TO_GO_ON,
      'New session, press': ['this session lands another', 'another build on the branch'],
      'Take up, press': [...HERE, 'this session builds elsewhere'],
      'This session, press': [],
      'Run in background, press': ['this session is a background one', 'the sessions cannot be listed', 'a session stands in the worktree'],
      'Codex, press': [],
      'Resume, press': [...HERE, ...BUSY, 'a session is at work', 'a turn began meanwhile', ...names.filter(name => name.startsWith('way: '))],
      'Hand off, press': [...HERE, ...BUSY, 'nothing was said', 'a turn began meanwhile'],
      'Leave, press': TO_SEND,
      'Plan, press': [...TO_SEND, 'a build stands where the plan goes', 'its design is over', 'its design is not read', 'its plan was written since'],
      'Plan them, press': [...TO_SEND, 'a build stands where the plan goes', 'no item is picked', 'an item of a plan that is not finished'],
      'Merge, press': TO_LAND,
      'Pull request, press': [...TO_LAND, 'Git knows no remote'],
      'It is merged, press': TO_LAND,
      // It waits for what passes, never goes past what was told, and minds what its plan, its report and its branch say.
      'Landing, landing': [...HERE, ...BUSY, 'a prompt has gone in', ...AT_HOME, 'that claim was told before', 'those words were told before', 'an answer of the plan was changed', 'the report keeps its branch', 'the report is not read', 'landings are turned off', "its branch was made from another plan's", 'nobody knows the branch to land on', 'its From line is missing', 'nothing is there to push to', 'another plan goes on its branch', 'its branch is gone', 'the report does not cover it', 'the review did not read it', "its commits hold the owner's files", 'git lists no files of its commits', 'a file of it is not committed', 'nobody can say what is not committed'],
    };
    assert.deepEqual(Object.keys(HELD), STARTED_BY.map(([press, by]) => `${press}, ${by}`));
    for (const [press, by] of STARTED_BY) {
      const one = { ...FREE_FOR(press), run: OF_A_RUN.includes(press) ? 'stopped by you' : 'none', ...(press === 'Resume' ? { note: 'ready' } : {}) };
      const isMet = name => {
        const facts = pressedAt(one, [name]);
        return refusalOf(press, { ...facts, ...(press === 'Go on here' ? { onRecord: { ...facts.onRecord, isHere: true } } : {}), by }) !== null;
      };
      assert.deepEqual(names.filter(isMet).sort(), [...HELD[`${press}, ${by}`]].sort(), `${press}, ${by}`);
    }
  });

  test('what the record of a run in this checkout says to a start, to the command for its plan, and to a Go on', () => {
    const [ON, AWAY, STOPPED, NONE] = ['The auto run is on', 'A run is on in another session.', 'The auto run of ', 'No auto run and no landing is on here.'];
    const SAYS = {
      none: [null, null, NONE], 'starts after a mode': ['A start is already on its way.', null, NONE], on: [ON, ON, ON], 'on in another session': [AWAY, AWAY, AWAY],
      'waits for you': [ON, ON, null], 'waits for a dialog': [ON, ON, ON], 'stopped by you': [STOPPED, null, null], 'stopped, needs you': [STOPPED, null, null], 'waits for a limit': [STOPPED, null, null],
      'set aside': [null, null, ON], finished: [null, null, NONE], "another plan's": [STOPPED, null, NONE],
    };
    assert.deepEqual(Object.keys(SAYS), Object.keys(RUNS));
    for (const [run, [start, takeUp, goOn]] of Object.entries(SAYS)) for (const [press, says] of [['Auto run', start], ['Start', start], ['Take up', takeUp], ['Go on', goOn]]) {
      const why = refusalOf(press, { ...pressedAt({ ...FREE, run }), by: 'press' })?.why ?? null;
      assert.ok(says === null ? why === null : why?.startsWith(says), `${press}, ${run}: ${why}`);
    }
  });

  test('what is said before a run of its landing, for which button a hand-off is due, and a run that this session has no longer', () => {
    const before = (reasons, more = {}) => { const facts = pressedAt(FREE, reasons); return refusalOf('Landing to come', { ...facts, ...more, plan: { ...facts.plan, ...more.plan }, by: 'landing' }); };
    assert.deepEqual(Object.keys(REASONS).filter(name => before([name]) !== null), ['a build stands where the plan goes', 'another branch is out where it lands', 'files lie changed where it lands', 'landings are turned off', "its branch was made from another plan's", 'nobody knows the branch to land on', 'its From line is missing', 'nothing is there to push to', 'another plan goes on its branch']);
    const along = { said: '2 commits of main would be pushed with it', isUnknown: false };
    assert.deepEqual(['pull request', 'merge'].map(landsBy => before([], { along, plan: { landsBy } })?.why ?? null), [`${along.said}.`, null]);
    assert.deepEqual([true, false].map(isDue => stands('Hand off', { ...pressedAt(FREE), isDue })), [true, false]);
    assert.equal(refusalText(refusalOf('Go on here', { ...pressedAt({ ...FREE, run: 'stopped by you' }), by: 'press' })), 'this session has the run no longer. Ask again.');
  });

  test('the buttons of a run stand by its record: Dismiss for one that has stopped here, Stop for what is under way, none for one in another session', () => {
    const offered = (over, more = {}) => { const { shown } = seenAt({ ...FREE, ...over }); return offersOf({ ...shown, ...more, run: more.run ? { ...shown.run, ...more.run } : shown.run }).join(', '); };
    const STAND = { none: 'Auto run', 'starts after a mode': 'Stop', on: 'Stop', 'on in another session': '', 'waits for you': 'Go on, Stop', 'waits for a dialog': 'Stop', 'stopped by you': 'Go on, Dismiss', 'stopped, needs you': 'Go on, Dismiss', 'waits for a limit': 'Go on, Stop, Dismiss', 'set aside': 'Dismiss', finished: '', "another plan's": '' };
    assert.deepEqual(Object.fromEntries(Object.keys(RUNS).map(run => [run, offered({ run })])), STAND);
    const stopped = { run: 'stopped by you' };
    assert.equal(offered(stopped, { startsAfter: 'plan' }), 'Stop', 'a start of it is on its way');
    assert.equal(offered(stopped, { run: { isElsewhere: true } }), '', 'another session has it');
    assert.equal(offered({ ...stopped, state: 'built', report: 'clean', landing: 'landing' }), 'Stop', 'its branch is landing');
  });

  test('what a press says that only two facts together, or a session outside the terminal, bring about', () => {
    const said = (press, facts) => { const refusal = refusalOf(press, { ...facts, by: 'press' }); return refusal === null ? null : refusalText(refusal); };
    const there = pressedAt(FREE_FOR('Run in background'));
    const noPhases = { ...there, plan: { ...there.plan, phases: [] } };
    assert.equal(said('Run in background', { ...there, isTerminal: false }), 'Only in the terminal. Open this project there.');
    assert.equal(said('Run in background', noPhases), 'No "## Phases" read. Write the phases as "### Phase <n>: <name>" under "## Phases".');
    // Its run has stopped there, and goes on.
    assert.equal(said('Run in background', { ...noPhases, hasRunThere: true }), null);
    // The files of a run that listed none are asked about, and only then have to be read.
    const unlisted = ['its files are listed by nobody', 'the changes cannot be read'];
    const goOn = reasons => said('Go on', pressedAt({ ...FREE, run: 'stopped by you' }, reasons));
    assert.deepEqual([goOn(unlisted), goOn([unlisted[0]]), goOn([unlisted[1]])], ['the uncommitted changes cannot be read, and a run has to know which are yours. Run git status here, mend what it says, then press again.', null, null]);
  });

  test('two reasons at once: the one that is asked for first is said, and the press goes once both are gone', () => {
    const names = Object.keys(REASONS);
    for (const [press, by] of STARTED_BY) {
      const one = { ...FREE_FOR(press), run: OF_A_RUN.includes(press) ? 'stopped by you' : 'none' };
      const facts = { ...pressedAt(one), by };
      const isMet = reasons => refusalOf(press, { ...pressedAt(one, reasons), ...(press === 'Go on here' ? { onRecord: { ...pressedAt(one, reasons).onRecord, isHere: true } } : {}), by });
      assert.equal(refusalOf(press, press === 'Go on here' ? { ...facts, onRecord: { ...facts.onRecord, isHere: true } } : facts), null, `${press}, ${by}, goes`);
      if (!CLEARS.includes(press)) for (const name of OF_CLEARS) assert.equal(isMet([name]), null, `${press}, ${by}, does not mind: ${name}`);
      const isMetAlone = Object.fromEntries(names.map(name => [name, isMet([name]) !== null]));
      for (const first of names) for (const second of names) {
        // Two of one fact are one.
        if (Object.keys(REASONS[first]).some(fact => fact in REASONS[second])) continue;
        // What lands by itself was built by this very session.
        if (press === ITSELF && [first, second].includes('it cannot be landed from here')) continue;
        // Two reasons can give one that neither gives alone: files that nobody listed, and changes that cannot be read.
        if (!isMetAlone[first] && !isMetAlone[second]) continue;
        assert.ok(isMet([first, second]) !== null, `${press}, ${by}: ${first} and ${second}`);
      }
    }
  });

  test("what was told lets the owner's second press go, and nobody else's: each asker is held back by what the plan says (A3.07, A3.452)", () => {
    const at = (reasons, more) => ({ ...pressedAt(FREE, reasons), ...more });
    assert.equal(refusalOf('Start', at(['a session is at work'])).again, 'atWork');
    assert.equal(refusalOf('Start', at(['a session is at work'], TOLD['a session is at work'])), null);
    // A plan that follows a run is held back by nobody at work there.
    assert.equal(refusalOf('Start', at(['a session is at work'], { by: 'follows' })), null);
    // Nobody is at the prompt to mend a file that holds the runs, and an owner's press mends it.
    assert.equal(refusalOf('Start', at(['the runs cannot be read'])), null);
    assert.match(refusalOf('Start', at(['the runs cannot be read'], { by: 'follows' })).why, /^the auto runs on record here cannot be read/);
    // Codex's line: each asker is told once, and goes after that.
    const inCodex = (press, by, isCodexTold) => refusalOf(press, { ...pressedAt({ ...FREE, place: 'in Codex', run: OF_A_RUN.includes(press) ? 'stopped by you' : 'none' }), by, isCodexTold });
    for (const [press, by] of STARTED_BY.filter(([press]) => !['New session', 'Go on here', 'This session', 'Run in background', 'Codex', 'Hand off', ...SENDS, ...LANDS, ITSELF].includes(press))) assert.deepEqual([inCodex(press, by, false).again, inCodex(press, by, true)], ['codex', null], `${press}, ${by}`);
    const behind = pressedAt(FREE_FOR('Run in background'));
    const line = { ...behind, plan: { ...behind.plan, codexRun: 'auto run in Codex since 2026-12-14 14:02' } };
    assert.deepEqual([refusalOf('Run in background', line).again, refusalOf('Run in background', { ...line, isCodexTold: true })], ['codex', null]);
    // The cockpit's own Go on alone is held to the very stop, and to the text, that it was due for.
    for (const name of ['it stopped anew', 'the text changed']) {
      const facts = pressedAt({ ...FREE, run: 'waits for a limit' }, [name]);
      assert.equal(refusalOf('Fresh session', facts), null, name);
      assert.notEqual(refusalOf('Fresh session', { ...facts, by: 'goOn' }), null, name);
    }
  });

  test('a fact that nobody has read is asked for, one at a time, and no rule behind one that holds asks', () => {
    const read = pressedAt(FREE);
    const asked = (press, facts, more) => {
      const names = [];
      for (let now = { path: read.path, plan: undefined, waitsFor: undefined, ...more }; ;) {
        const answer = refusalOf(press, now);
        if (answer === null || !('needs' in answer)) return [names.join(' '), answer === null ? null : answer.why];
        names.push(answer.needs);
        now = { ...now, ...(answer.needs === 'plan' ? { ...facts, ...Object.fromEntries(Object.keys(CALM).concat('onRecord').map(name => [name, now[name]])) } : { [answer.needs]: facts[answer.needs] }) };
      }
    };
    assert.deepEqual(asked('Auto run', read), ['lands isWriting builds plan onRecord waitsFor blocker', null]);
    assert.deepEqual(asked('Start', read), ['lands isWriting builds atWork plan onRecord waitsFor blocker mode changes', null]);
    assert.deepEqual(asked('Start', read, { part: 'first' }), ['lands isWriting builds atWork', null]);
    assert.deepEqual(asked('Auto run', pressedAt({ ...FREE, state: 'closed' })), ['lands isWriting builds plan onRecord', 'It is closed.']);
    assert.deepEqual(asked('Auto run', pressedAt(FREE, ['this session lands another'])), ['lands', 'this session lands "Other plan":']);
  });

  test('a start in the background reads what it needs in order, and looks for a stopped run only where that would count (B3.341)', () => {
    const at = (over, reasons) => pressedAt({ ...FREE_FOR('Run in background'), ...over }, reasons);
    const said = (over, reasons) => { const refusal = refusalOf('Run in background', at(over, reasons)); return refusal && refusalText(refusal); };
    const unread = { ...at({}), plan: undefined, isBackground: undefined, standsThere: undefined, hasRunThere: undefined };
    assert.deepEqual(refusalOf('Run in background', unread), { needs: 'isBackground' });
    assert.deepEqual(refusalOf('Run in background', { ...unread, isBackground: false }), { needs: 'standsThere' });
    assert.deepEqual(refusalOf('Run in background', { ...unread, isBackground: false, standsThere: null }), { needs: 'plan' });
    assert.equal(refusalOf('Run in background', { ...at({}), hasRunThere: undefined }), null, 'one that can be built needs no more');
    // That Codex has it goes ahead of a phase in hand: that one is Codex's, and nobody is told to say Continue (F3.322).
    const inCodex = { ...at({ state: 'building' }), plan: { ...at({ state: 'building' }).plan, codexRun: 'auto run in Codex since 2026-12-14 14:02' } };
    assert.match(refusalOf('Run in background', inCodex).why, /^The plan's Run line says/);
    assert.equal(refusalOf('Run in background', { ...inCodex, isCodexTold: true, hasRunThere: true }), null);
    for (const [state, words] of [['not approved', /^Not approved\. Read /], ['building', /half built: finish it, or say Continue /], ['a phase not read', /^A phase of the plan is not read/]]) {
      assert.deepEqual(refusalOf('Run in background', { ...at({ state }), hasRunThere: undefined }), { needs: 'hasRunThere' }, state);
      assert.match(said({ state }), words);
      assert.equal(said({ state }, ['its run has stopped there']), null, `${state}: a stopped run goes on`);
    }
    assert.equal(said({}, ['a session stands in the worktree']), 'session bbbb2222 already stands in /repo/.claude/worktrees/x. Look in with claude attach bbbb2222.');
    assert.equal(said({ report: 'not read' }), 'It has a report: it cannot be read. Say: Continue .claude/worktrees/2026-12-22-0930-export-csv/docs/dforge/work/2026-12-22-0930-export-csv/plan.md.', 'as Plans shows it');
    assert.equal(refusalOf('Run in background', { ...at({}), report: { error: 'cut off' } }), null, 'its session says what to do about it');
  });

  test('Resume and Hand off: each reason with its next step, and what each reads, in order', () => {
    const facts = reasons => pressedAt({ ...FREE, note: 'ready' }, reasons);
    const said = (press, reasons) => { const refusal = refusalOf(press, facts(reasons)); return refusal && refusalText(refusal); };
    const plan = facts([]).path;
    for (const [reason, words] of [
      ['a dialog is open', 'a dialog is open: answer it first.'],
      ['its turn runs', 'this session is still working. Press again once its turn is over.'],
      ['a turn began meanwhile', 'this session is still working. Press again once its turn is over.'],
      ['an agent runs', 'Map the code still runs. Press again once it has ended.'],
      ['a command runs', 'a background command still runs (npm test). Press again once it has ended, or stop it: ↓, Enter, x.'],
      ['text is not sent', 'the input holds text you have not sent. Send or clear it, then press again.'],
      ['a handoff is being written', 'a handoff is being written. Wait for it, or stop it with /dforge:cockpit stop.'],
      ['a start is on its way', 'a start is already on its way. Wait for it, or stop it with /dforge:cockpit stop.'],
      ['a run is on there', 'the auto run of "Other plan" is on. Stop it first.'],
      ['a last turn goes on there', 'its last session still finishes its turn elsewhere. Press again once that turn is over.'],
      ['this session lands another', 'this session lands "Other plan": let it end, or end it with /dforge:cockpit stop.'],
    ]) assert.deepEqual([said('Resume', [reason]), said('Hand off', [reason])], [words, words], reason);
    const way = given => refusalText(refusalOf('Resume', { ...facts([]), way: given }));
    for (const [given, words] of [
      [{ is: 'note gone', plan }, `the note is gone. Say: Continue ${plan}.`],
      [{ is: 'note gone', plan: null }, 'the note is gone. Say what to go on with.'],
      [{ is: 'note unread', plan }, `the note cannot be read. Say: Continue ${plan}.`],
      [{ is: 'note changed' }, 'the note has changed: look again.'],
      [{ is: 'plan unread' }, 'its plan cannot be read. Look whether it is there and whole, then press again.'],
      [{ is: 'plan closed' }, 'its plan is closed. Say what you want to build next.'],
      [{ is: 'plan reported', path: plan }, `its plan has a report. Say: Continue ${plan}.`],
      [{ is: 'branch unread' }, 'the branch of this checkout cannot be read. Run git status here, mend what it says, then press again.'],
      [{ is: 'folder', line: "Paste this: cd '/a'; claude 'Continue from /a/handoff.md'" }, "it belongs to another folder. Paste this: cd '/a'; claude 'Continue from /a/handoff.md'"],
      [{ is: 'branch', branch: 'dforge/x', now: 'main' }, 'it belongs to branch dforge/x; this is main. Switch to dforge/x, then press again.'],
      [{ is: 'branch', branch: 'dforge/x', now: null }, 'it belongs to branch dforge/x; this is a detached head. Switch to dforge/x, then press again.'],
      [{ is: 'branch', branch: null, now: 'main' }, 'it belongs to a detached head; this is main. Switch to the commit that its Where line names, then press again.'],
      [{ is: 'unknown', note: '/r/handoff.md' }, 'the note does not say which worktree it belongs to. Open Claude Code in the right one and say: Continue from /r/handoff.md.'],
      [{ is: 'design gone' }, 'the design it names is gone. Say what you want to build.'],
      [{ is: 'run', run: { title: 'Other plan' } }, 'the auto run of "Other plan" is on. Stop it first.'],
      [{ is: 'elsewhere', path: plan, stands: 'elsewhere', plan: { worktree: null, branch: 'dforge/x' } }, 'Built on dforge/x. Switch to that branch, then start it.'],
      [{ is: 'elsewhere', path: plan, stands: 'gone', plan: { worktree: '.claude/worktrees/x', branch: 'dforge/x' } }, 'Its worktree is gone: say Continue 2026-12-22-0930-export-csv.'],
    ]) assert.equal(way(given), words);
    assert.equal(said('Hand off', ['nothing was said']), 'nothing has been said here yet. There is nothing to hand off: say what to do.');
    assert.deepEqual(['Resume', 'Hand off'].map(press => refusalText(refusalOf(press, { ...facts([]), isTerminal: false }))), Array(2).fill('Only in the terminal. Open this project there.'));
    // Only one that goes into another worktree looks for a session at work there, and its second press goes.
    assert.equal(said('Resume', ['a session is at work']), 'session bbbb2222 is at work in the worktree this goes into, and both would change its files. Press Resume again to go in beside it.');
    assert.equal(refusalOf('Resume', { ...facts(['a session is at work']), isInto: false }), null);
    assert.equal(refusalOf('Resume', facts(['that session was named before'])), null);
    const inCodex = pressedAt({ ...FREE, place: 'in Codex', note: 'ready' });
    // The line is the plan's own, and a model may have written it.
    const line = 'auto run in Codex since 2026-12-14 14:02';
    for (const [press, words] of [['Resume', `the plan's Run line says "${line}". If that run is over, press again to resume all the same.`], ['Auto run', `The plan's Run line says "${line}". If that run is over, press again to start all the same.`]]) assert.equal(refusalText(refusalOf(press, { ...inCodex, plan: { ...inCodex.plan, codexRun: `${line}\u0007` } })), words);
    const order = (press, given) => {
      const names = [];
      for (let now = { path: given.path, isTerminal: true, plan: undefined }; ;) {
        const answer = refusalOf(press, now);
        if (answer === null || !('needs' in answer)) return names.join(' ');
        names.push(answer.needs);
        now = { ...now, [answer.needs]: given[answer.needs], ...(answer.needs === 'way' ? { plan: given.plan, isInto: given.isInto } : {}) };
      }
    };
    assert.equal(order('Resume', facts([])), 'isWriting lands busy runInWay way atWork begun');
    // Ahead of the reading of the notes only what no note changes.
    assert.equal(refusalOf('Resume', { path: '', plan: undefined, isTerminal: true, isWriting: false, part: 'first' }), null);
    assert.equal(order('Resume', { ...inCodex, isCodexTold: true, isInto: false }), 'isWriting lands busy runInWay way isCodexTold begun');
    assert.equal(order('Hand off', facts([])), 'isWriting hasTalked lands busy runInWay begun');
  });

  test('Leave, Plan and Plan them: each reason with its next step, and what each reads, in order', () => {
    const facts = (...reasons) => pressedAt(FREE, reasons);
    const said = (press, ...reasons) => { const refusal = refusalOf(press, facts(...reasons)); return refusal && refusalText(refusal); };
    for (const [reason, words] of [
      ['a prompt is being sent', 'a prompt is being sent. Press again in a moment.'],
      ['the session is leaving', 'this session is leaving its worktree. Press again in a moment.'],
      ['a handoff is being written', 'a handoff is being written. Wait for it, or stop it with /dforge:cockpit stop.'],
      ['a start is on its way', 'a start is already on its way. Wait for it, or stop it with /dforge:cockpit stop.'],
      ['this session lands another', 'this session lands "Other plan": let it end, or end it with /dforge:cockpit stop.'],
      ['its turn runs', 'this session is still working. Press again once its turn is over.'],
      ['a prompt has gone in', 'this session is still working. Press again once its turn is over.'],
      ['text is not sent', 'the input holds text you have not sent. Send or clear it, then press again.'],
      ['a run is on there', 'the auto run of "Other plan" is on. Stop it first.'],
    ]) assert.deepEqual(SENDS.map(press => said(press, reason)), Array(3).fill(words), reason);
    const build = 'the main checkout has a build in hand: "Other plan". Finish or close it first, then press again.';
    assert.deepEqual(SENDS.map(press => said(press, 'a build stands where the plan goes')), [null, build, build]);
    assert.equal(refusalOf('Plan', { ...facts('a build stands where the plan goes'), isOnBranch: false }), null, 'nothing is switched there');
    assert.deepEqual(SENDS.map(press => said(press, 'no item is picked')), [null, null, 'no item is picked. Pick one, then press again.']);
    assert.equal(said('Plan them', 'an item of a plan that is not finished'), '"Other plan" is not finished. Tell its session what you decide, and it goes on.');
    assert.equal(said('Plan', 'its design is not read'), 'its design cannot be read. Look whether it is there and whole, then press again.');
    for (const press of SENDS) for (const name of Object.keys(REASONS)) {
      const refusal = refusalOf(press, facts(name));
      if (refusal !== null) assert.deepEqual(wrongIn(press, refusal, offersOf(facts(name))), [], `${press}: ${name}`);
    }
    for (const isOfBranch of [true, false]) assert.deepEqual(wrongIn('Plan them', pickedApart(isOfBranch), ['Plan them']), []);
    const order = press => {
      const names = [];
      for (let now = { path: '', plan: undefined, isOnBranch: true }; ;) {
        const answer = refusalOf(press, now);
        if (answer === null || !('needs' in answer)) return names.join(' ');
        names.push(answer.needs);
        now = { ...now, [answer.needs]: facts()[answer.needs] };
      }
    };
    const leaves = 'isWriting begun lands busy isTurnDue runInWay';
    assert.deepEqual(SENDS.map(order), [`sending ${leaves}`, `sending design ${leaves} build hasPlan`, `sending picked ${leaves} build`]);
  });

  test('Merge, Pull request and It is merged: each reason with its next step, and what each reads, in order', () => {
    const facts = (press, ...reasons) => pressedAt(FREE_FOR(press), reasons);
    const said = (press, reasons, more) => { const refusal = refusalOf(press, { ...facts(press, ...reasons), ...more }); return refusal && refusalText(refusal); };
    const all = (reason, more) => LANDS.map(press => said(press, [reason], more));
    for (const [reason, words, more] of [
      ['a prompt is being sent', 'a prompt is being sent. Press again in a moment.'],
      ['the session is leaving', 'this session is leaving its worktree. Press again in a moment.'],
      ['a handoff is being written', 'a handoff is being written. Wait for it, or stop it with /dforge:cockpit stop.'],
      ['a start is on its way', 'a start is already on its way. Wait for it, or stop it with /dforge:cockpit stop.'],
      ['this session lands another', 'this session lands "Other plan": let it end, or end it with /dforge:cockpit stop.'],
      ['its turn runs', 'this session is still working. Press again once its turn is over.'],
      ['a prompt has gone in', 'this session is still working. Press again once its turn is over.'],
      ['text is not sent', 'the input holds text you have not sent. Send or clear it, then press again.'],
      ['a run is on there', 'the auto run of "Other plan" is on. Stop it first.'],
      ['it cannot be landed from here', 'it was built on dforge/x, and not in this worktree. Go to the main checkout, then press again.', { plan: { ...facts('Merge').plan, branch: 'dforge/x' } }],
      ['another branch is out where it lands', 'the main checkout is on feat/x, not main. Switch it to main, then press again.'],
      ['a build stands where the plan goes', 'the main checkout has a build in hand: "Other plan". Finish or close it first, then press again.'],
      ['files lie changed where it lands', 'the main checkout has 2 uncommitted changes: src/a.mjs, README.md. Commit or stash them, then press again.'],
      ["the copy there has the owner's words", 'your copy of the plan in the main checkout says more: "7. Sort it". Press again to land all the same.'],
    ]) assert.deepEqual(all(reason, more), Array(3).fill(words), reason);
    assert.match(said('Merge', ['another session lands there']), /^session 7c1d0e2a is landing a plan in this checkout, since \d\d:\d\d\. Press again to land all the same\.$/);
    assert.deepEqual(all('Git knows no remote'), [null, 'there is no remote to push its branch to. Press Merge, or add a remote.', null]);
    assert.equal(said('Merge', ['another branch is out where it lands'], { offBase: { place: '/repo/x', now: null, wanted: 'main' } }), '/repo/x is on a detached head, not main. Switch it to main, then press again.');
    assert.equal(said('Merge', ['files lie changed where it lands'], { dirty: { place: 'the main checkout', n: 1, names: 'src/a.mjs' } }), 'the main checkout has 1 uncommitted change: src/a.mjs. Commit or stash them, then press again.');
    // A press that was drawn for another state does not land.
    assert.equal(said('Merge', [], { land: { kind: 'pull request' } }), 'There is nothing of it to land here. Say what you want to build next.');
    const order = (press, landsAs) => {
      const given = { ...facts(press), landsAs };
      const names = [];
      for (let now = Object.fromEntries(['path', 'plan', 'land', 'landing', 'isTerminal'].map(name => [name, given[name]])); ;) {
        const answer = refusalOf(press, now);
        if (answer === null || !('needs' in answer)) return names.join(' ');
        names.push(answer.needs);
        now = { ...now, [answer.needs]: given[answer.needs] };
      }
    };
    const session = 'sending isWriting begun lands busy isTurnDue runInWay landsAs';
    assert.deepEqual(['here', 'home', 'elsewhere'].map(as => order('Merge', as)), [`${session} build claim`, `${session} offBase build dirty claim ownWords`, session]);
    // A request that goes out of the worktree which built it leaves the other checkout as it is.
    assert.deepEqual(['here', 'home', 'apart'].map(as => order('Pull request', as)), [`${session} build claim hasRemote`, `${session} offBase build dirty claim ownWords hasRemote`, `${session} ownWords hasRemote`]);
    for (const reason of ['another branch is out where it lands', 'a build stands where the plan goes', 'files lie changed where it lands', 'another session lands there']) assert.equal(said('Pull request', [reason], { landsAs: 'apart' }), null, reason);
  });

  test('a landing by itself: what each reason does to it, in which order, and its next step once it has ended, which is never to press again', () => {
    const facts = (reasons, more) => ({ ...pressedAt({ ...FREE, state: 'built', report: 'clean' }, reasons), by: 'landing', ...more });
    const PARTS = ['soon', 'ends', 'home'];
    const DO = 'Press Merge or Pull request';
    const say = facts([]).path;
    const met = new Set();
    const AT_HOME = 'landsAs: home';
    const HERE = { landsAs: 'here' };
    for (const [reason, part, why, next, more] of [
      ['a handoff is being written', 'soon', 'a handoff is being written', 'Wait for it, or stop it with /dforge:cockpit stop.'],
      ['a start is on its way', 'soon', 'a start is already on its way', 'Wait for it, or stop it with /dforge:cockpit stop.'],
      ['this session lands another', 'soon', 'this session lands "Other plan": let it end, or end it with /dforge:cockpit stop', 'Let it end, or end it with /dforge:cockpit stop.'],
      ['a dialog is open', 'soon', 'a dialog is open: answer it first', 'Answer it first.'],
      ['its turn runs', 'soon', 'this session is still working', `${DO} once its turn is over.`],
      ['a prompt has gone in', 'soon', 'this session is still working', `${DO} once its turn is over.`],
      ['an agent runs', 'soon', 'Map the code still runs', `${DO} once it has ended.`],
      ['a command runs', 'soon', 'a background command still runs (npm test)', `${DO} once it has ended, or stop it: ↓, Enter, x.`],
      ['text is not sent', 'soon', 'the input holds text you have not sent', 'Send or clear it, then press Merge or Pull request.'],
      ['another session lands there', 'soon', 'session 7c1d0e2a is landing here', `${DO} once it is done.`],
      // Nobody has pressed again over what an earlier press was told.
      ['that claim was told before', 'soon', 'session 7c1d0e2a is landing here', `${DO} once it is done.`],
      ['an answer of the plan was changed', 'ends', 'line 1 of its Approvals is not as you answered it', 'Read it in the plan, then press Merge or Pull request.'],
      ['the report keeps its branch', 'ends', 'ask 2 is not done', `Say: Continue ${say}.`],
      ['the report is not read', 'ends', 'its report cannot be read', `Say: Continue ${say}.`],
      ['landings are turned off', 'ends', 'landing is turned off in Settings', 'Turn it on there, or press Merge or Pull request.'],
      ["its branch was made from another plan's", 'ends', 'its branch was made from dforge/base, not from main', `${DO} to land it all the same.`],
      ['nobody knows the branch to land on', 'ends', 'the default branch is not known here', "Write the plan's From line: **From:** <branch> at <commit>."],
      ['its From line is missing', 'ends', 'its plan has no "**From:** <branch> at <commit>" line, so the branch to land on is not known', 'Write it, then press Merge or Pull request.'],
      ['nothing is there to push to', 'ends', 'there is no remote to push its branch to', 'Press Merge, or add a remote.'],
      ['another plan goes on its branch', 'ends', '"Other plan" is approved and still to be built on its branch', `${DO} to land it all the same, or build or close that one first.`],
      ['its branch is gone', 'ends', 'git finds no commit of its branch dforge/2026-12-22-0930-export-csv', `Say: Continue ${say}.`],
      ['the report does not cover it', 'ends', 'its report does not cover cccc000', `Say: Continue ${say}.`],
      ['the review did not read it', 'ends', 'its review did not read cccc000', `Say: Continue ${say}.`],
      ["its commits hold the owner's files", 'ends', 'its commits hold src/a.ts, which had uncommitted changes of yours', 'Look at them, then press Merge or Pull request.'],
      ['git lists no files of its commits', 'ends', 'git cannot list the files of its commits', 'Run git status there and mend what it says, then press Merge or Pull request.'],
      ['a file of it is not committed', 'ends', 'src/a.ts is not committed where it was built', `Say: Continue ${say}.`],
      ['nobody can say what is not committed', 'ends', 'what is uncommitted where it was built cannot be read', 'Run git status there and mend what it says, then press Merge or Pull request.'],
      ['a run is on there', 'ends', 'the auto run of "Other plan" is on', 'Stop it first, then press Merge or Pull request.'],
      ['a last turn goes on there', 'ends', 'its last session still finishes its turn elsewhere', `${DO} once that turn is over.`],
      ["the copy there has the owner's words", 'ends', 'your copy of the plan in the main checkout says more: "7. Sort it"', `${DO} to land it all the same.`],
      ['those words were told before', 'ends', 'your copy of the plan in the main checkout says more: "7. Sort it"', `${DO} to land it all the same.`],
      ['a build stands where the plan goes', 'ends', 'this checkout has a build in hand: "Other plan"', 'Finish or close it first, then press Merge or Pull request.', { ...HERE, build: { title: 'Other plan', place: 'this checkout' } }],
      ['a build stands where the plan goes', 'home', 'the main checkout has a build in hand: "Other plan"', 'Finish or close it first, then press Merge or Pull request.'],
      ['another branch is out where it lands', 'home', 'the main checkout is on feat/x, not main', 'Switch it to main, then press Merge or Pull request.'],
      ['files lie changed where it lands', 'home', 'the main checkout has 2 uncommitted changes: src/a.mjs, README.md', 'Commit or stash them, then press Merge or Pull request.'],
      [null, 'ends', 'this checkout is on main, not on dforge/2026-12-22-0930-export-csv', `${DO}: that goes to the branch first.`, { ...HERE, offBranch: { now: 'main' } }],
      [null, 'ends', 'its plan cannot be read', 'Look whether it is there and whole, then press Merge or Pull request.', { plan: null }],
      [null, 'ends', '2 commits of main would be pushed with it', 'Push that branch yourself, then press Merge or Pull request.', { along: { said: '2 commits of main would be pushed with it', isUnknown: false }, plan: { ...facts([]).plan, landsBy: 'pull request' } }],
      [null, 'ends', 'git does not know main of the remote here', 'Run git fetch, then press Merge or Pull request.', { along: { said: 'git does not know main of the remote here', isUnknown: true }, plan: { ...facts([]).plan, landsBy: 'pull request' } }],
      [null, 'ends', 'its report names no commit', `Say: Continue ${say}.`, { report: { ...facts([]).report, head: null } }],
    ]) {
      const now = facts(reason === null ? [] : [reason], more);
      const answers = PARTS.map(part => refusalOf(ITSELF, { ...now, part }));
      assert.deepEqual(answers.map(one => one !== null), PARTS.map(one => one === part), `${reason ?? why}, ${part}`);
      const refusal = answers.find(one => one !== null);
      assert.deepEqual([reasonOf(refusal), landsNext(refusal)], [why, next], reason ?? why);
      assert.equal(refusalText(refusal, 'waiting'), `${why}. It lands by itself once that has gone.`);
      // A session goes on with what it can mend, and the owner's press with the rest.
      assert.equal(refusal.isMendable === true, next.startsWith('Say: '), why);
      const ended = refusalText(refusal, 'ended');
      assert.doesNotMatch(ended, /\bagain\b/i, why);
      for (const name of named(ended)) assert.ok(offersOf(seenAt({ ...FREE, state: 'built', report: 'clean', landing: 'you stopped it' }).shown).includes(name), `${why}: ${name}`);
      met.add(reason);
    }
    // No other reason keeps it from landing.
    for (const name of Object.keys(REASONS)) if (!met.has(name)) assert.equal(refusalOf(ITSELF, facts([name])), null, name);
    // With changes in the home checkout and the owner's words in the copy it ends, for the words.
    assert.match(refusalOf(ITSELF, facts(['files lie changed where it lands', 'those words were told before'])).why, /^your copy of the plan/);
    for (const [refusal, words] of [
      [movedOn('main'), 'main moved again each time the branch was brought up to date. Press Merge or Pull request once it rests.'],
      [stillRuns('npm run e2e', 1, 'ask 2 is not done'), 'npm run e2e still runs, and ask 2 is not done. Press Merge or Pull request once it has ended.'],
      [stillRuns('a, b', 2, 'x'), 'a, b still run, and x. Press Merge or Pull request once they have ended.'],
    ]) assert.equal(refusalText(refusal, 'ended'), words);
    // What each look reads, in its order; a request that leaves the other checkout as it is asks nothing of it.
    const order = (part, landsAs, by = 'merge', press = ITSELF) => {
      const all = facts([], { landsAs });
      const plan = { ...all.plan, landsBy: by };
      const names = [];
      for (let now = { path: all.path, plan, report: all.report, by: 'landing', part, isTerminal: true }; ;) {
        const answer = refusalOf(press, now);
        if (answer === null || !('needs' in answer)) return names.join(' ');
        names.push(answer.needs);
        now = { ...now, [answer.needs]: all[answer.needs] };
      }
    };
    const session = 'isWriting begun lands busy isTurnDue landsAs';
    const first = 'answers outcome mayLand base';
    const then = 'nextOnIt tip uncovered unreviewed swept missing runInWay landsAs';
    assert.deepEqual(PARTS.map(part => order(part, 'home')), [`${session} claim`, `${first} ${then} ownWords`, 'landsAs offBase build dirty']);
    assert.deepEqual(PARTS.map(part => order(part, 'here')), [`${session} claim`, `${first} ${then} offBranch build`, 'landsAs']);
    assert.deepEqual(PARTS.map(part => order(part, 'apart', 'pull request')), [session, `${first} along ${then} ownWords`, 'landsAs']);
    // Before the run only what its report cannot change is asked.
    assert.deepEqual(['ends', 'home'].map(part => order(part, 'home', 'pull request', 'Landing to come')), ['mayLand base along nextOnIt', 'landsAs offBase build dirty']);
    assert.equal(reasonOf(refusalOf('Landing to come', facts([], { part: 'ends', plan: { ...facts([]).plan, landsBy: null } }))), 'its plan has no "Lands by" line');
  });

  test("a landing that was told of a claim, or of the owner's words, goes at the next press; each other refusal goes with its reason, by its own rule alone", () => {
    for (const press of LANDS) {
      assert.deepEqual(['that claim was told before', 'those words were told before'].map(reason => refusalOf(press, pressedAt(FREE_FOR(press), [reason]))), [null, null], press);
      for (const name of Object.keys(REASONS)) {
        const facts = pressedAt(FREE_FOR(press), [name]);
        const refusal = refusalOf(press, facts);
        if (refusal === null) continue;
        const isLeft = ['another session lands there', "the copy there has the owner's words", 'Git knows no remote'].includes(name);
        assert.equal(goesByItself(refusal), !isLeft, `${press}: ${name}`);
        // With a second reason met since, the first still says the same; once it is gone it says nothing, whatever else is there.
        assert.deepEqual(askedAgain(refusal, { ...facts, ...REASONS['a dialog is open'], ...REASONS[name] }), refusal, name);
        const calm = pressedAt(FREE_FOR(press), name === 'a dialog is open' ? [] : ['a dialog is open']);
        assert.equal(askedAgain(refusal, Object.keys(REASONS[name])[0] === 'busy' ? { ...calm, busy: null } : calm), null, `${name}, gone`);
      }
    }
  });

  test('each landing sends one prompt, which names the plan where it is built, its rules and the branch or the step it is for', () => {
    const at = '/repo/docs/x/plan.md';
    const ends = { Merge: 'merge', 'Pull request': 'pull request, before the push', 'It is merged': 'pull request, merged' };
    assert.deepEqual(Object.keys(LANDINGS_OF), LANDS);
    for (const press of LANDS) assert.equal(promptOf(press, { path: at, way: { rules: '/s/landing.md' } }), `Close ${at}: ${ends[press]}.`);
    assert.match(promptOf('Merge', { path: at, way: { rules: '/s/landing.md', branch: 'dforge/x' } }), /^Close [^\n]+: merge\.\nThe plan is on its branch dforge\/x, .*`\/s\/landing\.md`/);
    assert.match(promptOf('Merge', { path: at, way: { rules: '/s/landing.md', step: 'home' } }), /\n.*take the step `home` of `\/s\/landing-elsewhere\.md`/);
  });

  test("another plan's row: its buttons by how its landing was told, Stop alone while this session has it in hand, and each goes by what stands", () => {
    const views = Object.values(LANDINGS).flatMap(({ before }) => (before === undefined ? [] : [before]));
    const ROWS = { landing: [], asked: [], moved: [], waiting: [], landed: ['Dismiss'], open: ['Dismiss'], kept: ['Merge', 'Pull request', 'Dismiss'], 'not landed': ['Merge', 'Pull request', 'Dismiss'], left: ['Merge', 'Pull request', 'Dismiss'], 'pull request': ['It is merged', 'Dismiss'] };
    for (const state of Object.keys(ROWS)) for (const landing of [{ state, why: 'ask 2 is not done', by: 'merge', into: 'main' }, ...views.filter(one => one.state === state)]) {
      const offered = offersOf({ isRow: true, landing, canStop: false });
      assert.deepEqual(offered, ROWS[state], state);
      const isOn = ROWS[state].length === 0;
      assert.deepEqual(offersOf({ isRow: true, landing, canStop: isOn }), isOn ? ['Stop'] : ROWS[state], `${state}, in this session`);
      const facts = { ...CALM, path: 'docs/x/plan.md', plan: undefined, isRow: true, landing, canStop: false };
      for (const press of LANDS) {
        const refusal = refusalOf(press, facts);
        assert.equal(refusal === null, offered.includes(press), `${state}: ${press}`);
        if (refusal !== null) assert.deepEqual(wrongIn(press, refusal, offered), [], `${state}: ${press}`);
      }
    }
  });

  test('Plan stands beside a design as long as one plan of it is still to be made, goes for no other, and names the part that is next', () => {
    const roadmap = folders => `# Shop\n\n**Status:** ${folders.every(one => one === '') ? 'not' : 'partly'} planned\n\n## Roadmap\n\n| Part | Delivers | Needs | Folder |\n|---|---|---|---|\n${folders.map((folder, i) => `| ${i + 1}. Part | asked ${i + 1} | ${i === 0 ? '-' : i} | ${folder || '-'} |`).join('\n')}\n`;
    const made = '`2026-12-20-0900-shop-1`';
    const PARTS = { none: ['', ''], some: [made, ''], all: [made, made] };
    const path = 'docs/dforge/work/2026-12-19-0900-shop/design.md';
    const seen = {};
    const look = (name, text, taken, hasPlan, isDone, step) => {
      const design = designSeen(text, taken, hasPlan);
      const refusal = refusalOf('Plan', { ...pressedAt(FREE), path, design });
      assert.deepEqual([stands('Plan', { design }), refusal === null], [!isDone, !isDone], name);
      assert.equal(refusal === null ? promptOf('Plan', { path, design }) : refusalText(refusal), step, name);
      seen[design.is] = true;
    };
    const gone = next => `its design no longer waits for a plan. ${next}`;
    const SHOWN = gone('Its plan stands in Plans.');
    const AWAY = gone('Its plan stands in another checkout: go on there.');
    for (const [parts, folders] of Object.entries(PARTS)) for (const taken of [[], ['1'], ['2'], ['1', '2']]) {
      const left = folders.flatMap((folder, i) => (folder === '' && !taken.includes(String(i + 1)) ? [i + 1] : []));
      look(`${parts} planned, ${taken.join(' and ') || 'none'} taken`, roadmap(folders), taken, false, left.length === 0, left.length > 0 ? `Plan ${path} part ${left[0]} with dforge:planning.` : parts === 'all' ? SHOWN : AWAY);
    }
    const sends = `Plan ${path} with dforge:planning.`;
    for (const [status, taken, hasPlan, isDone, step] of [
      ['not planned', [], false, false, sends],
      ['not planned', [''], false, true, AWAY],
      ['not planned', [], true, true, SHOWN],
      ['planned in docs/dforge/work/x/plan.md', [], false, true, SHOWN],
      ['dropped — not worth it', [], false, true, gone('Say what you want to build next.')],
      ['done', [], true, true, gone('Say what you want to build next.')],
      ['done but for 3, 4', [], true, false, sends],
    ]) look(`${status}, ${taken.length} taken, ${hasPlan}`, `# Shop\n\n**Status:** ${status}\n`, taken, hasPlan, isDone, step);
    look('not read', null, [], false, true, 'its design cannot be read. Look whether it is there and whole, then press again.');
    assert.deepEqual(Object.keys(seen).sort(), ['elsewhere', 'over', 'planned', 'unread', 'waits']);
    // One that was written since it was drawn.
    assert.equal(refusalText(refusalOf('Plan', pressedAt(FREE, ['its plan was written since']))), SHOWN);
  });

  test('with no plan open the card has the Stop of the landing that this session carries out, whatever else stands, and of no other', () => {
    const LAND_ROWS = [{ state: 'waiting', why: 'main has uncommitted changes' }, { state: 'landing', by: 'merge', into: 'main' }, { state: 'landing', by: 'pull request', into: 'main' }, { state: 'asked' }, { state: 'moved', into: 'main' }, { state: 'left' }, { state: 'kept', why: 'a part is open' }, { state: 'not landed', why: 'a conflict' }, { state: 'pull request' }, { state: 'landed', by: 'merge', into: 'main' }];
    for (const landing of LAND_ROWS) for (const canStop of [true, false]) for (const hand of [null, { isWriting: false, after: null, lacks: 'your asks', hasButton: true }]) for (const next of [null, { text: 'Plan it.', isAsking: false, canResume: true }]) for (const designs of [0, 1]) {
      if (canStop && !['waiting', 'landing', 'asked', 'moved'].includes(landing.state)) continue;
      const { press, below } = glanceOf({ shown: null, hand, next, designs, landings: [{ piece: 'x', title: 'Import', landing }, { piece: 'prices', title: 'Prices', landing, canStop }] });
      const inPane = offersOf({ isRow: true, landing, canStop }).includes('Stop');
      assert.equal(press === 'Stop', inPane, `${landing.state}, ${canStop ? 'here' : 'elsewhere'}`);
      if (inPane) assert.match(below.words, /^Prices · /);
    }
  });

  test('the card: Hand off, the Resume of a step and that of a note stand as the pane has them, a duty first', () => {
    const NEXT = { text: 'Plan docs/x/design.md part A1 with dforge:planning.', isAsking: false };
    const NOTES_OF = [[], ['One'], ['One', 'Two']].map(names => names.map(name => ({ name, step: 'phase 3' })));
    const HANDS = { none: null, due: { words: 'hand off when this phase is done', lacks: null, isWriting: false }, lacks: { words: null, lacks: 'its Where line', isWriting: false }, writing: { words: null, lacks: null, isWriting: true } };
    const context = { tokens: 600_000, window: 1_000_000 };
    const seen = new Set();
    for (const place of ['here', 'the worktree, from outside']) for (const state of Object.keys(STATES)) for (const run of Object.keys(RUNS)) for (const note of Object.keys(NOTES)) for (const [what, hand] of Object.entries(HANDS)) for (const step of [null, 'sent', 'copied']) for (const notes of NOTES_OF) {
      const { shown, shownRun } = seenAt({ place, state, report: 'none', run, landing: 'merge', note });
      if (shown !== null && notes.length !== 1) continue;
      const isRunOn = shownRun !== null && (['running', 'waiting'].includes(shownRun.run.state) || shownRun.run.auto === true);
      const hasButton = hand !== null && stands('Hand off', { isTerminal: true, isWriting: hand.isWriting, isDue: hand.words !== null || hand.lacks !== null, runInWay: isRunOn ? { title: null } : null });
      assert.equal(hasButton, ['due', 'lacks'].includes(what) && !isRunOn, `${what}, ${run}`);
      const { press } = glanceOf({ shown, hand: hand === null ? null : { ...hand, hasButton }, context, budget: 400_000, next: step === null ? null : { ...NEXT, canResume: step === 'sent' }, notes });
      seen.add(press);
      const one = [place, state, run, note, what, step, notes.length].join(' · ');
      if (press === 'Hand off') assert.ok(hasButton, one);
      if (press === 'Resume') assert.ok(step === 'sent' || (shown === null ? notes.length === 1 : offersOf(shown).includes('Resume')), one);
    }
    for (const press of ['Hand off', 'Resume', 'Handoffs']) assert.ok(seen.has(press), press);
    // In the list, and under an answer, where no plan is on show.
    assert.deepEqual(['main', { at: 'x' }, 'used', 'here', null].map(noteEnd => stands('Resume', { noteEnd })), [true, true, false, false, false]);
  });

  test('Stop and Dismiss: what each record answers, its next step last, and a press that it names stands there', () => {
    const said = (press, run, { on, ...more } = {}, over = {}) => {
      const facts = pressedAt({ ...FREE, run, ...over });
      const now = { ...facts, ...more, onRecord: on === undefined ? facts.onRecord : { ...facts.onRecord, ...on } };
      const refusal = refusalOf(press, now);
      if (refusal === null) return null;
      assert.deepEqual(wrongIn(press, refusal, offersOf(now)), [], `${press}, ${run}`);
      return refusalText(refusal);
    };
    const NONE = 'No auto run and no landing is on here. There is nothing to stop.';
    const DONE = 'it has finished. There is nothing left to stop.';
    const OVER = 'it has stopped already. Press Dismiss to take it away, or Go on.';
    const ON = 'the auto run is on. Press Stop first.';
    for (const [run, stop, dismiss] of [
      ['none', NONE, NONE],
      ['on', null, ON],
      ['on in another session', null, 'the auto run is on. Stop it first with /dforge:cockpit stop.'],
      ['waits for you', null, ON],
      ['waits for a dialog', null, ON],
      ['stopped by you', OVER, null],
      ['stopped, needs you', OVER, null],
      ['waits for a limit', null, null],
      ['finished', DONE, null],
      ["another plan's", 'it has stopped already. Take it away with /dforge:cockpit stop.', null],
    ]) assert.deepEqual([said('Stop', run), said('Dismiss', run)], [stop, dismiss], run);
    // Go on is named only while it stands.
    for (const over of [{ state: 'closed' }, { state: 'its file not read' }]) assert.equal(said('Stop', 'stopped by you', {}, over), 'it has stopped already. Press Dismiss to take it away.', JSON.stringify(over));
    assert.equal(said('Stop', 'stopped by you', {}, { state: 'built', report: 'clean' }), 'it has stopped already. Press Dismiss to take it away.', 'nothing goes on with a plan that is done');
    // What its last turn still writes would be nobody's.
    const isTurnOn = { on: { isTurnOn: true } };
    assert.deepEqual(['Stop', 'Dismiss'].map(press => said(press, 'waits for a limit', isTurnOn)), ['Stop', 'Dismiss'].map(press => `its last session still finishes its turn. ${press} it once that ends.`));
    assert.equal(said('Dismiss', 'stopped by you', { ...isTurnOn, isOlder: true }), 'its last session still finishes its turn. Dismiss it once that ends.');
    // A session of an older dforge reads a stop, and would bring back what was taken away.
    for (const run of ['stopped by you', 'finished', 'waits for a limit']) assert.match(said('Dismiss', run, { isOlder: true }), /^the auto run on record here is in the hands of a session .*: stop it first, or ask again in three minutes\.$/, run);
    assert.deepEqual(['on', 'waits for a limit'].map(run => said('Stop', run, { isOlder: true })), [null, null]);
    // The record is asked for first, and nothing else for a Stop.
    const unread = { path: PATH, run: 'offer' };
    assert.deepEqual(['Stop', 'Dismiss'].map(press => refusalOf(press, unread)), [{ needs: 'onRecord' }, { needs: 'onRecord' }]);
    assert.deepEqual(refusalOf('Dismiss', { ...pressedAt({ ...FREE, run: 'stopped by you' }), isOlder: undefined }), { needs: 'isOlder' });
    assert.deepEqual([nothingOn(), stoppedAgain(), ...['resume', 'start', 'new'].map(kind => stoppedEarly(kind, PATH))].map(one => refusalText(one)), [
      NONE,
      'The auto run is stopped already. Give the command once more to dismiss it.',
      'Resume stopped, and nothing was cleared. Press Resume to start it again.',
      'Auto run stopped before it began. Press Auto run to start it again.',
      `New session stopped before it began. Say: Ask how ${PATH} is built (dforge:planning §5).`,
    ]);
  });

  test('Remove: the buttons of each of its seven steps, who holds the folder, and another removal at work', () => {
    const seen = more => ({ kind: 'seen', seen: { status: [], ...more }, changed: null });
    const HOLDERS = [[{ session: '8d21c0aa' }, 'In use: session 8d21c0aa stands in it. Leave it there, or close it, then Retry.'], [{ session: null }, 'In use: a terminal or a program stands in the folder, or has a file of it open. Close it, then Retry.'], [{ session: null, isOwn: true }, 'In use: this session was started there. End it, and remove the folder from a new one.']];
    const STEPS = [
      [{ kind: 'listed' }, ['Remove']],
      [{ kind: 'reading' }, []],
      [{ kind: 'removing' }, []],
      [seen(), ['Remove', 'Keep it']],
      [seen({ status: [{ path: 'a.txt', state: 'untracked' }] }), ['Force remove', 'Keep it']],
      [seen({ inner: [{ name: 'nested/', kind: 'repository' }] }), ['Force remove', 'Keep it']],
      ...HOLDERS.map(([who]) => [{ kind: 'held', ...who }, who.isOwn ? ['Keep it'] : ['Retry', 'Keep it']]),
      [{ kind: 'failed', words: 'fatal: locked' }, ['Retry', 'Keep it']],
      [{ kind: 'kept', why: null }, ['OK']],
    ];
    const ALL = ['Remove', 'Force remove', 'Retry', 'Keep it', 'OK'];
    const other = [{ piece: '2026-12-01-other', isLook: false }, { piece: '2026-12-01-other', isLook: true }];
    for (const [step, buttons] of STEPS) {
      const name = JSON.stringify(step);
      assert.deepEqual(removalOffers(step), buttons, name);
      for (const press of ALL) {
        const now = refusalOf(press, { removal: step, removing: null });
        if (buttons.includes(press)) assert.equal(now, null, `${name}: ${press}`);
        else assert.equal(refusalText(now), 'its row has moved on. Look at how it stands now, and press again if you still want to.', `${name}: ${press}`);
        assert.deepEqual(other.map(removing => refusalText(refusalOf(press, { removal: step, removing }))), ['2026-12-01-other is being removed. Press again once that is done.', 'what goes with 2026-12-01-other is being read. Press again once that is done.'], `${name}: ${press}`);
      }
    }
    // The folder and the branch are gone.
    assert.deepEqual(removalOffers(null), []);
    for (const press of ALL) assert.equal(refusalText(refusalOf(press, { removal: null, removing: null })), 'it is gone already. There is nothing left to remove.');
    assert.deepEqual(['removing', 'removal'].map(name => refusalOf('Remove', { removing: null, [name]: undefined })), [{ needs: 'removing' }, { needs: 'removal' }]);
    for (const [who, words] of HOLDERS) {
      const text = refusalText(heldOpen(who));
      assert.equal(text, words);
      // A way on that it names stands beside it.
      assert.equal(/\bRetry\b/.test(text), removalOffers({ kind: 'held', ...who }).includes('Retry'));
    }
    // What a fresh load of the plugin cut off: a row that is there again is a look, and goes by that press no further.
    assert.equal(refusalText(removalCut(null)), 'its removal broke off. Press Remove to look again: nothing goes by that press.');
    assert.equal(refusalText(removalCut('dforge/x')), 'its removal broke off, and Git has its worktree no more. Look whether its branch is still there: git branch --list dforge/x.');
  });

  test('New session sends the one prompt that names its plan', () => {
    const { path } = pressedAt(FREE);
    assert.equal(promptOf('New session', { path }), `Build ${path} (dforge:using-dforge).`);
  });
}

test('what an action came to: each in its words, the next step last, for whoever pressed and for a landing by itself', () => {
  const CLAIM = { session: '4f2a91c0-7', at: new Date(2026, 11, 10, 14, 2).getTime() };
  for (const [outcome, here, ended = null] of [
    [press.notCarriedOut(), 'the cockpit could not carry it out. Ask again.', 'the cockpit could not carry it out. Press Merge or Pull request to land it.'],
    [press.notCleared(), 'the conversation could not be cleared. Type /clear, then press again.', 'the conversation could not be cleared. Type /clear, then press Merge or Pull request.'],
    [press.notCleared({ instead: 'Resume' }), 'the conversation could not be cleared. Type /clear, then press Resume.'],
    [press.notCleared({ say: 'Build a.md (dforge:using-dforge).' }), 'the conversation could not be cleared. Type /clear, then say: Build a.md (dforge:using-dforge).'],
    [press.promptLost('Hand off'), 'the prompt did not go in. Press Hand off again.'],
    [press.promptLost('Landing'), 'the prompt did not go in. Press Merge or Pull request to land it.'],
    [press.promptKept(true, 'Build a.md.'), 'the prompt did not go in. It is in your input: send it.'],
    [press.promptKept(false, 'Build a.md.'), 'the prompt did not go in. Paste this: Build a.md.'],
    [press.notMoved('D:/shop', 'the folder is not trusted.'), '/cd was refused: the folder is not trusted. Type /cd D:/shop, then press again.', '/cd was refused: the folder is not trusted. Type /cd D:/shop, then press Merge or Pull request.'],
    [press.notMoved('D:/shop', ''), '/cd was refused: the session stayed where it is. Type /cd D:/shop, then press again.'],
    [press.notMoved('D:/shop', null), 'this session did not get into D:/shop. Type /cd D:/shop, then press again.'],
    ...[['interrupted', 'the turn was interrupted.'], ['failed', 'the turn failed.'], ['typed', 'you typed a prompt.'], ['no note', 'no note was written.']].map(([is, why]) => [press.notHandedOff(is), `${why} Press Hand off again.`]),
    [press.notHandedOff('asks'), 'it asks you something: answer, then press Hand off again.'],
    [press.notHandedOff('git unread'), 'Git cannot be read here. Run git status here, mend what it says, then press again.'],
    [press.notHandedOff('lacks', 'the branch'), 'the note lacks: the branch. Press Hand off again, and the session adds it.'],
    [press.noteTaken(CLAIM, CLAIM.at), 'session 4f2a… took this note at 14:02. Press again to take it all the same.'],
    [press.claimUnwritten('EBUSY', 'Continue from a.md'), 'the claim cannot be written (EBUSY). Type /clear, then paste: Continue from a.md'],
    [press.fileUnread('a.json'), 'a.json cannot be read. Look at a.json: mend or delete it, then press again.'],
    [press.fileUnwritten('a.json', 'EBUSY'), 'a.json could not be written (EBUSY). Look whether it can be, then press again.'],
    [press.folderUnread('.dforge'), '.dforge cannot be looked at. Look whether it is there and whole, then press again.'],
    [press.folderLinked('.dforge'), '.dforge is a link, and the cockpit keeps nothing behind one. Make it a folder, then press again.'],
    [press.loadedAnew(), 'dforge was loaded anew before it began. Start it once more.'],
    [press.pickUnread('auto'), 'the question was not in the words the cockpit reads. Start it with /dforge:cockpit run.'],
    [press.pickUnread('new'), 'the question was not in the words the cockpit reads. Type /clear, then ask for the plan to be built.'],
    [press.pickDropped('you stopped it', 'a.md'), 'you stopped it. Say: Ask how a.md is built (dforge:planning §5).'],
    [press.notInBackground('error: not logged in'), 'error: not logged in. Press again once that is mended.'],
    [press.notInBackground(null), 'claude could not start. Run claude in a terminal, mend what it says, then press again.'],
    [press.maybeInBackground('claude --bg gave no answer'), 'claude --bg gave no answer. The Plans card shows it if it comes; if not, start it again.'],
    [press.notBegunThere('Not approved.', '5f3a'), 'Not approved. Look in with claude attach 5f3a, or stop it with claude stop 5f3a.'],
    [press.gitRefused('fatal: broken'), 'fatal: broken. Press Retry once that is mended.'],
    [press.gitRefused('fatal: submodules', 'git worktree remove x'), 'fatal: submodules. By hand: git worktree remove x.'],
    [press.holdersUnlisted('git worktree remove x'), 'who stands in it could not be listed. Retry, or by hand: git worktree remove x.'],
    [press.folderAside('D:/x-check'), 'the folder is now at D:/x-check, and nothing else ran. It gets its name back by itself in a minute or two: Retry then.'],
    [press.removalTooLong('D:/x'), 'it ran past ten minutes: D:/x may be half removed. Look at it, then press Retry.'],
    [press.folderUnknown('D:/x', 'git worktree prune'), 'a removal of it broke off, and Git no longer knows the folder. Delete it by hand: D:/x. Then: git worktree prune.'],
    [press.stillAside('D:/x-check'), 'a removal of it broke off, and its folder is at D:/x-check. It gets its name back by itself in a minute or two: Retry then.'],
    [press.removedElsewhere(), 'it is not there any more, and Git does not list it: somebody else has removed it. There is nothing left to remove.'],
    [press.lockedGone(), 'its folder is not there, and Git still holds it, as one that is locked. See: git worktree list --verbose.'],
    [press.landingEnded('went on'), 'you went on in its session. Press Merge or Pull request to land it.'],
    [press.noSuchPlan('csv', 'cockpit'), 'no plan here is named "csv". /cockpit run <plan> takes its path or its folder\'s name.'],
    [press.notOurs('D:/b/a.md', 'D:/b'), 'D:/b/a.md belongs to D:/b: start it there.'],
    [press.noPlan(), 'No open plan in docs/dforge. Say what you want to build.'],
    [press.noNotes(), 'No handoff note here. Say what to go on with.'],
    [press.cardHidden('deferred'), 'The Deferred list stands in the Plans card: show that card in the settings.'],
    [press.cardHidden('handoffs'), 'Several handoff notes are here: show the Plans card in the settings to choose one.'],
  ]) {
    assert.equal(refusalText(outcome), here);
    if (ended !== null) assert.equal(refusalText(outcome, 'ended'), ended);
    assert.deepEqual(cutIn(outcome), []);
  }
  assert.equal(press.notDone('Not planned', press.notCarriedOut()), 'Not planned: the cockpit could not carry it out. Ask again.');
});
