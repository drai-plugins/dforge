// What a press may do (hooks/cockpit/press.mjs), over every combination of place, plan, report, run, landing and note
// (cockpit-press-states.mjs), against the four rules: what the words tell to press is there; nothing done is offered
// again; each refusal says the next step; the pane and the card agree.
import assert from 'node:assert/strict';
import test from 'node:test';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

import { PRESSES, offersOf } from '../../plugins/dforge/hooks/cockpit/press.mjs';
import { glanceOf, statusOf } from '../../plugins/dforge/hooks/cockpit/status.mjs';
import { plansCard } from '../../plugins/dforge/hooks/cockpit/view.mjs';
import { LANDINGS, NOTES, PLACES, planIn, REPORTS, RUNS, seenAt, STATES } from './cockpit-press-states.mjs';
import { CARDS, PLANS } from './cockpit-states.mjs';

// ---- The rules, told from the facts and never from press.mjs ----

const LABEL = new RegExp(`\\b[Pp]ress (?:"?(${PRESSES.join('|')})"?)(?: or "?(${PRESSES.join('|')})"?)?`, 'g');
const named = text => [...text.matchAll(LABEL)].flatMap(([, one, other]) => [one, other].filter(Boolean));
const wordsOf = status => [status.words, status.why, status.say, status.or, status.refused, status.below?.words].filter(Boolean).join(' ');

const STARTS = ['Auto run', 'Go on', 'Run in background'];
/** The presses whose work is done in this combination, as its files have it. */
function doneIn({ place, state, report, run, landing, note }) {
  const plan = planIn(place, state, landing);
  const isOver = plan.closed !== null || plan.landed !== null;
  const own = RUNS[run];
  const record = own.of === undefined ? own.record : undefined;
  const isOn = record !== undefined && (['running', 'waiting'].includes(record.state ?? 'running') || record.auto === true);
  const isLanding = LANDINGS[landing].before !== undefined && LANDINGS[landing].before.state !== 'not landed';
  return [
    ...(isOver || REPORTS[report] !== null ? STARTS : []),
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

/** So many threads share the places: one alone takes over 10 seconds. Each ends with its last place. */
const THREADS = 4;
function shared(places) {
  const shares = Array.from({ length: THREADS }, (_, i) => places.filter((_, at) => at % THREADS === i));
  return Promise.all(shares.map(share => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { places: share } });
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', code => reject(new Error(`a thread ended with ${code} and no answer`)));
  }))).then(found => found.flat());
}

if (!isMainThread && workerData?.places !== undefined) parentPort.postMessage(workerData.places.map(lookAt));
else {
  test('every combination of place, plan, report, run, landing and note holds the four rules', async () => {
    const found = await shared(Object.keys(PLACES));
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
}
