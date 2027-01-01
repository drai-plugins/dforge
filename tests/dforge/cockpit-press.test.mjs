// What a press may do (hooks/cockpit/press.mjs), over every combination of place, plan, report, run, landing and note
// (cockpit-press-states.mjs), against the four rules: what the words tell to press is there; nothing done is offered
// again; each refusal says the next step; the pane and the card agree.
import assert from 'node:assert/strict';
import test from 'node:test';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';

import { PRESSES, brokenTree, landsFirst, noRepository, noTree, offersOf, oldChanged, oldTurnOn, olderRun, promptOf, refusalOf, refusalText, runMayBeOn, runsUnread, takenFirst, usesUnread } from '../../plugins/dforge/hooks/cockpit/press.mjs';
import { glanceOf, statusOf } from '../../plugins/dforge/hooks/cockpit/status.mjs';
import { plansCard } from '../../plugins/dforge/hooks/cockpit/view.mjs';
import { CALM, LANDINGS, NOTES, PLACES, planIn, pressedAt, REASONS, REPORTS, RUNS, seenAt, STATES } from './cockpit-press-states.mjs';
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
const THREADS = 5;
function shared(places, work) {
  const shares = Array.from({ length: THREADS }, (_, i) => places.filter((_, at) => at % THREADS === i));
  return Promise.all(shares.map(share => new Promise((resolve, reject) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: { places: share, work } });
    worker.once('message', resolve);
    worker.once('error', reject);
    worker.once('exit', code => reject(new Error(`a thread ended with ${code} and no answer`)));
  }))).then(found => found.flat());
}

// ---- Every refusal ----

const FREE = { place: 'here', state: 'paused', report: 'none', run: 'none', landing: 'merge', note: 'none' };
/** Auto run and Go on with the buttons of their question, the command, the dialog that asks how a plan is built, Run in background and Codex's start line, and who asks for each. */
const ASKERS = { 'Auto run': ['press'], Start: ['press', 'follows'], 'Go on': ['press'], 'Fresh session': ['press', 'goOn'], 'Go on here': ['press'], 'New session': ['press'], 'Take up': ['press'], 'This session': ['press'], 'Run in background': ['press'], Codex: ['press'] };
/** Nobody elsewhere hears of these: the owner is where they pressed. */
const HEARD_HERE = ['Go on', 'Fresh session', 'Go on here', 'This session', 'Run in background', 'Codex'];
/** Where each can go: a session in the background is for a plan in a worktree. */
const FREE_FOR = press => (press === 'Run in background' ? { ...FREE, place: 'the worktree, from outside' } : FREE);
/** Those that a Go on is asked for where the run has stopped; the others take a plan that no run is on. */
const OF_A_RUN = ['Go on', 'Fresh session', 'Go on here'];
const READERS = ['here', 'there', 'codex', 'goOn', 'follows'];
/** What a second press of the owner's lets pass, and nobody else's. */
const TOLD = { 'a session is at work': { atWork: { ...REASONS['a session is at work'].atWork, isTold: true } } };
const SPEAKS_OF_HERE = /\b(?:this checkout|this branch|here|press)\b/i;

/** What is wrong with a refusal: it says the next step to each of its readers, and a press that it names is one of those `offered`. */
function wrongIn(press, refusal, offered) {
  if ('needs' in refusal) return [`asks for ${refusal.needs}, which was read`];
  return READERS.flatMap(reader => {
    const text = refusalText(refusal, reader);
    const { why, next } = refusal[reader] ?? refusal;
    return [
      ...(text.length > why.length + 2 && text.endsWith('.') && !/undefined|null|\.\.|\.:/.test(text) ? [] : [`${reader}: no next step: ${text}`]),
      // Of a start alone a reader elsewhere hears.
      ...(reader === 'there' && !HEARD_HERE.includes(press) && SPEAKS_OF_HERE.test(text) ? [`${reader}: speaks of here: ${text}`] : []),
      ...(reader === 'here' ? [...named(text), ...(next.press ?? [])].filter(name => !offered.includes(name)).map(name => `names ${name}, which does not stand: ${text}`) : []),
    ];
  });
}

const STARTED_BY = Object.entries(ASKERS).flatMap(([press, askers]) => askers.map(by => [press, by]));
/** Each refusal of a start and of a Go on in one place, with no reason of the moment and with each: what is wrong in any, and the reasons met. */
function refusedIn(place) {
  const wrong = new Set();
  const met = new Set();
  const looked = new Set();
  for (const state of Object.keys(STATES)) for (const report of FEW) for (const run of Object.keys(RUNS)) for (const landing of LANDED_AS) {
    if (STATES[state].text === null) continue;
    const one = { ...FREE, place, state, report, run, landing };
    const seen = seenAt(one);
    const offered = offersOf(seen.shown);
    const beside = offered.join();
    for (const reasons of [[], ...Object.keys(REASONS).map(name => [name])]) {
      const facts = pressedAt(one, reasons, true, seen);
      for (const [press, by] of STARTED_BY) {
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
    for (const [press, by] of isOver ? STARTED_BY : []) {
      // A report that cannot be read may be held by another program for a moment: the cockpit's own Go on alone goes past it.
      if (by === 'goOn' && report === 'not read' && plan.closed === null && plan.landed === null) continue;
      // Codex has its own folder alone, and no view of a worktree from outside.
      if (press === 'Codex' && PLACES[place].stands !== 'here') continue;
      // Its own session takes up what a report leaves open, and one in the background is told what to do about one that is cut off (B3.341).
      const isLeft = plan.closed === null && plan.landed === null && (press === 'This session' ? report !== 'clean' : press === 'Run in background' && report === 'not read');
      if (!isLeft && refusalOf(press, { ...facts, by }) === null) wrong.push(`${press}, ${by}, goes on finished work: ${Object.values(one).join(' · ')}`);
    }
    const offers = offersOf(seen.shown);
    for (const press of ['Auto run', 'Go on']) {
      // One that waits for its owner gets their word, and is asked for no more.
      if (!offers.includes(press) || (press === 'Go on' && RUNS[run].record?.waitingFor === 'you')) continue;
      const why = refusalOf(press, facts);
      if (why !== null) wrong.push(`${press} stands and says "${why.why}": ${Object.values(one).join(' · ')}`);
    }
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
      [{}, 'here', 'No "## Phases" read. Write the phases as "### Phase <n>: <name>" under "## Phases".', { plan: { ...at({}).plan, phases: [] } }],
      [{}, 'codex', 'No "## Phases" read. Write them as "### Phase <n>: <name>" under "## Phases", then send the line again.', { plan: { ...at({}).plan, phases: [] } }],
      [{ place: 'another branch' }, 'there', 'Its worktree stands on another branch, not on dforge/2026-12-22-0930-export-csv. Switch it there, then start it again.'],
      [{ state: 'its file not read' }, 'here', `${path} cannot be read. Look whether it is there and whole, then press again.`],
      [{ state: 'its file not read' }, 'codex', `${path} cannot be read. Look whether it is there and whole, then send the line again.`],
      [{ state: 'its file not read' }, 'ended', `${path} cannot be read. Look whether it is there and whole, then press Merge or Pull request.`],
      [{ state: 'its file not read' }, 'waiting', `${path} cannot be read. It lands by itself once that has gone.`],
    ]) assert.equal(said('Auto run', over, reader, more), words);
  });

  test('a refusal names its next step, and a press it names stands there', async () => {
    const found = await shared(Object.keys(PLACES), 'refusedIn');
    const byThemselves = [landsFirst({ title: 'Other plan', command: 'dforge:cockpit' }), runsUnread('/repo/runs.json'), runMayBeOn('/repo/runs.json'), olderRun(), noRepository('/repo'), usesUnread(), oldTurnOn(), oldChanged(), oldChanged(', so nothing was set aside'), takenFirst()];
    const wrong = [...new Set([...found.flatMap(one => one.wrong), ...byThemselves.flatMap(refusal => wrongIn('Start', refusal, [])), ...[noTree('docs/x/plan.md'), brokenTree('docs/x/plan.md')].flatMap(refusal => wrongIn('Run in background', refusal, []))])];
    assert.deepEqual(wrong.slice(0, 20), [], `${wrong.length} are wrong`);
    const met = new Set(found.flatMap(one => one.met));
    assert.ok(met.size > 40, `only ${met.size} reasons were met`);
  });

  test('what is done is refused whoever asks, and what stands goes when nothing of the moment is in its way', async () => {
    const wrong = (await shared(Object.keys(PLACES), 'goesIn')).flat();
    assert.deepEqual(wrong.slice(0, 20), [], `${wrong.length} are wrong`);
  });

  test('two reasons at once: the one that is asked for first is said, and the press goes once both are gone', () => {
    const names = Object.keys(REASONS);
    for (const [press, by] of STARTED_BY) {
      const one = { ...FREE_FOR(press), run: OF_A_RUN.includes(press) ? 'stopped by you' : 'none' };
      const facts = { ...pressedAt(one), by };
      const isMet = reasons => refusalOf(press, { ...pressedAt(one, reasons), ...(press === 'Go on here' ? { onRecord: { ...pressedAt(one, reasons).onRecord, isHere: true } } : {}), by });
      assert.equal(refusalOf(press, press === 'Go on here' ? { ...facts, onRecord: { ...facts.onRecord, isHere: true } } : facts), null, `${press}, ${by}, goes`);
      for (const first of names) for (const second of names) {
        // Two of one fact are one.
        if (Object.keys(REASONS[first]).some(fact => fact in REASONS[second])) continue;
        const both = isMet([first, second]);
        const alone = [isMet([first]), isMet([second])].filter(found => found !== null);
        // Two reasons can give one that neither gives alone: files that nobody listed, and changes that cannot be read.
        if (alone.length === 0) continue;
        assert.ok(both !== null, `${press}, ${by}: ${first} and ${second}`);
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
    for (const [press, by] of STARTED_BY.filter(([press]) => !['New session', 'Go on here', 'This session', 'Run in background', 'Codex'].includes(press))) assert.deepEqual([inCodex(press, by, false).again, inCodex(press, by, true)], ['codex', null], `${press}, ${by}`);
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
    for (const [state, words] of [['not approved', /^Not approved\. Read /], ['building', /half built: finish it, or say Continue /], ['a phase not read', /^A phase of the plan is not read/]]) {
      assert.deepEqual(refusalOf('Run in background', { ...at({ state }), hasRunThere: undefined }), { needs: 'hasRunThere' }, state);
      assert.match(said({ state }), words);
      assert.equal(said({ state }, ['its run has stopped there']), null, `${state}: a stopped run goes on`);
    }
    assert.equal(said({}, ['a session stands in the worktree']), 'session bbbb2222 already stands in /repo/.claude/worktrees/x. Look in with claude attach bbbb2222.');
    assert.equal(said({ report: 'not read' }), 'It has a report: it cannot be read. Say: Continue docs/dforge/work/2026-12-22-0930-export-csv/plan.md.', 'as Plans shows it');
    assert.equal(refusalOf('Run in background', { ...at({}), report: { error: 'cut off' } }), null, 'its session says what to do about it');
  });

  test('New session sends the one prompt that names its plan', () => {
    const { path } = pressedAt(FREE);
    assert.equal(promptOf('New session', { path }), `Build ${path} (dforge:using-dforge).`);
  });
}
