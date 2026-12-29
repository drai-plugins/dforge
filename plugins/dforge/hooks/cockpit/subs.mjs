// The runs that a background session builds, as another session sees them:
// whether one has begun, how it stands, and what of that is news for the owner,
// with what is kept of each start. Pure: the mod hands in the entries, the
// runs' records, the landings and the time.
import { sessionsIn } from './agents.mjs';
import { landingWords } from './landing.mjs';
import { withoutControls } from './meter.mjs';
import { STALE_MS, clockWords, isLimitWait, isUnderWay, limitName, sessionWords, stoppedFor, waitWords } from './run.mjs';

const ID = /^[0-9a-f]{6,}$/;

/**
 * Whether the plan's run has begun since `from`, the moment before its session
 * was started: by a record of this plan that was stamped since, and goes on, is
 * through, or had a session begin since. A stopped one from before may be
 * stamped anew, and that is no beginning.
 */
export function hasBegun(record, plan, from) {
  if (record === null || record.plan !== plan || record.stampedAt < from) return false;
  return isUnderWay(record) || record.state === 'finished' || (record.sessions.at(-1)?.startedAt ?? -Infinity) >= from;
}

const textOr = value => (typeof value === 'string' && value !== '' ? value : null);

/** The entries of the file of starts, checked, by the name of their checkout: what is no entry is left out. */
export function entriesFrom(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return {};
  const sound = one => one !== null && typeof one === 'object' && textOr(one.plan) !== null && textOr(one.worktree) !== null && Number.isFinite(one.at) && textOr(one.told) !== null;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, one]) => sound(one))
      .map(([name, one]) => [
        name,
        { plan: one.plan, title: withoutControls(textOr(one.title) ?? one.plan), worktree: one.worktree, id: ID.test(one.id ?? '') ? one.id : null, profile: textOr(one.profile), by: textOr(one.by), at: one.at, told: one.told, ...(one.hasRun === true ? { hasRun: true } : {}), ...(textOr(one.refused) === null ? {} : { refused: withoutControls(one.refused) }) },
      ]),
  );
}

/** Whether the run of a start is known to have begun: its own session put that on record, or it was told of. Without a word of it a report in its checkout is one of a build by hand. */
export const didBegin = entry => entry.hasRun === true || !NOT_BEGUN.includes(entry.told);
// What is told of a start whose run has not begun.
const NOT_BEGUN = ['none', 'late', 'refused'];

/** The id by which `claude attach` and `claude stop` know the background session whose own folder this is; null where it does not say. */
export function jobId(folder) {
  const last = String(folder ?? '').replace(/[\\/]+$/, '').split(/[\\/]/).pop();
  return ID.test(last) ? last : null;
}

/** From then on a run that has not begun, or that waits at a prompt, needs its owner. */
const LATE_MS = 60_000;
/** The time between two looks. */
const SECOND_LOOK_MS = 5000;
/** A begun run whose record has gone so soon was put back as it began; one that goes later was dismissed, or its plan is over. */
const PUT_BACK_MS = 5 * 60_000;

/** The stops that an old stamp alone makes of a run that was under way. */
const GUESSED = new Set(['closed', 'limit', 'context']);

const deeds = record => (Array.isArray(record.did) ? record.did : []);
/** When the run was last gone on with, 0 where nothing says so: a stop after that is another one than the last told. */
const wentOnAt = record => deeds(record).findLast(one => one?.act !== 'stop')?.at ?? 0;
const stoppedAt = record => deeds(record).findLast(one => one?.act === 'stop')?.at ?? record.stampedAt;

/**
 * How a background run stands, by what lies on the disk. `landing`: what is told
 * of its branch, since when, and `isGuess` where an old stamp alone says that it
 * is over. `listed`: whether its session is in the list of sessions, null where
 * nobody looked or could. `isClosed`: its plan was closed. `report`: that of a
 * run which is through and whose branch no landing takes, null for any other: its
 * record goes with it. `wokeAt`: when a look came late, as after the machine
 * slept: for as long as a stamp counts, a session that seems gone may only not
 * have stamped yet, which is `unsure` and no news.
 */
export function subState({ entry, record, landing = null, listed = null, isClosed = false, report = null, wokeAt = null, now }) {
  const age = now - entry.at;
  const own = record !== null && record.plan === entry.plan && record.stampedAt >= entry.at ? record : null;
  const wasTold = !NOT_BEGUN.includes(entry.told);
  const run = own !== null && (wasTold || hasBegun(own, entry.plan, entry.at)) ? own : null;
  // One of an earlier build of the plan says nothing of this one.
  const view = landing !== null && landing.at >= entry.at ? landing.view : null;
  if (run !== null && isUnderWay(run)) {
    if (isLimitWait(run)) return { kind: 'limit', resetsAt: run.resetsAt, limit: limitName(run), until: clockWords(run.resetsAt, now), record: run };
    if (run.state !== 'waiting') return { kind: 'running', record: run };
    if (run.waitingFor === 'you') return { kind: 'talks', record: run };
    return { kind: 'waits', since: run.waitedAt ?? null, isLong: run.waitedAt !== undefined && now - run.waitedAt >= LATE_MS, why: waitWords(run), record: run };
  }
  const isStopped = run?.state === 'stopped';
  const isAsleep = wokeAt !== null && now - wokeAt < STALE_MS;
  if (view !== null && (!isStopped || landing.at >= stoppedAt(run))) {
    if (landing.isGuess === true && isAsleep && entry.told !== `landing:${view.state}`) return { kind: 'unsure', record: null };
    // Its session stands at a prompt of its own: that is the owner's, as in the run.
    if (view.state === 'waiting' && Number.isFinite(view.promptAt)) return { kind: 'waits', since: view.promptAt, isLong: now - view.promptAt >= LATE_MS, why: withoutControls(view.why) };
    if (view.state === 'waiting') return { kind: 'waits to land', view };
    return ['landing', 'asked', 'moved'].includes(view.state) ? { kind: 'landing' } : { kind: 'landed', view };
  }
  if (isClosed) return { kind: 'done' };
  if (isStopped) {
    const key = `${run.sessions.length}:${run.kind}:${wentOnAt(run)}`;
    const isGuess = GUESSED.has(run.kind) && now - run.stampedAt > STALE_MS && entry.told !== `stopped:${key}`;
    if (isGuess && isAsleep) return { kind: 'unsure', record: run };
    return { kind: 'stopped', why: run.kind === 'closed' ? ': its session was closed' : stoppedFor(run, now), isOwn: run.kind === 'owner' || run.kind === 'interrupted', isGone: run.kind === 'closed', key, record: run };
  }
  if (report !== null) return entry.told === 'finished' ? { kind: 'done' } : { kind: 'finished', report };
  if (run !== null) return { kind: 'done' };
  if (wasTold && (entry.told !== 'begun' || age >= PUT_BACK_MS)) return { kind: 'done' };
  // Its session's own word, said as it came to be: nobody waits a minute for it.
  if (entry.refused !== undefined) return { kind: 'refused', why: entry.refused };
  return age >= LATE_MS ? { kind: 'late', listed } : { kind: 'starting' };
}

/**
 * What a state is to the owner, who was last told `entry.told`: what is told
 * from now on, and the line that says it, empty where it only stands so again;
 * null for no news. `seenFor`: for how long the state has been seen, which
 * counts where a wait has no time of its own. `isQuiet`: a line is enough.
 */
export function newsOf(entry, state, seenFor) {
  const run = `The auto run of "${entry.title}"`;
  const attach = entry.id === null ? 'claude agents' : `claude attach ${entry.id}`;
  const under = entry.profile === null ? '' : ` · with CLAUDE_CONFIG_DIR=${withoutControls(entry.profile).replaceAll('\\', '/')}`;
  const news = (told, text, isQuiet = false) => (told === entry.told ? null : { told, text, isQuiet });
  const start = `/dforge:cockpit run ${entry.plan}`;
  switch (state.kind) {
    case 'running':
      if (!NOT_BEGUN.includes(entry.told)) return news('begun', '', true);
      return news('begun', `${run} has begun in the background${entry.id === null ? '' : `, session ${entry.id}`}.`, true);
    case 'refused':
      return news('refused', `${run} did not start: ${state.why.replace(/\.$/, '')}. Look in: ${attach}${entry.id === null ? '' : ` · Stop it: claude stop ${entry.id}`}${under}`);
    case 'late':
      if (state.listed === 'gone') return news('late', `${entry.id === null ? 'Its session' : `Session ${entry.id}`} has ended before the auto run of "${entry.title}" began. Start it again: ${start}`);
      if (state.listed === null || entry.id === null) return news('late', `${run} has not begun. Look in: ${attach}${under}`);
      return news('late', `${run} has not begun: session ${entry.id} is there for a minute with no run. Look in: ${attach} · Stop it: claude stop ${entry.id}${under}`);
    case 'waits':
      return state.isLong || (state.since === null && seenFor >= LATE_MS) ? news(`waits:${state.since ?? 0}`, `${run} waits for you: ${state.why}. Answer it: ${attach}${under}`) : null;
    case 'limit':
      return news(`limit:${state.resetsAt}`, `${run} waits for the ${state.limit}: it goes on by itself at ${state.until}.`);
    case 'stopped':
      return news(`stopped:${state.key}`, `${run} stopped${state.why}. Go on: ${state.isGone ? start : `${attach}, then /dforge:cockpit run${under}`}`, state.isOwn);
    case 'waits to land':
      return news('landing:waiting', `"${entry.title}" waits to land: ${withoutControls(state.view.why).replace(/\.$/, '')}.`);
    // It goes on: when it waits again that is told again.
    case 'landing':
      return entry.told === 'landing:waiting' ? news('begun', '', true) : null;
    // Its landing's file is written a moment after the run's: a second look tells that there is none.
    case 'finished':
      return seenFor < SECOND_LOOK_MS ? null : news('finished', `${run} is finished, and its branch is kept. How it went: ${withoutControls(state.report)}`);
    case 'landed':
      return news(`landing:${state.view.state}`, landingWords(entry.title, state.view, `${entry.worktree}/${entry.plan}`));
    default:
      return null;
  }
}

// ---- The section: one row a session ----

/** What a row says of its run: `on` goes on, `need` waits for the owner, `done` is over. `short`: the same for a narrow pane. */
function standsAs(state, status) {
  switch (state.kind) {
    case 'unsure':
      if (state.record === null) return { mark: 'on', words: 'landing its branch' };
    // falls through
    case 'running':
      return { mark: 'on', words: `auto run · ${sessionWords(state.record)}` };
    case 'talks':
      return { mark: 'on', words: 'you talk with it' };
    case 'limit':
      return { mark: 'on', words: `waits for the ${state.limit} until ${state.until}`, short: `waits for the limit until ${state.until}` };
    case 'starting':
      return { mark: 'on', words: 'its run has not begun yet' };
    case 'landing':
      return { mark: 'on', words: 'landing its branch' };
    case 'waits':
      return { mark: 'need', words: `waits for you: ${state.why}` };
    case 'refused':
      return { mark: 'need', words: `did not start: ${state.why}` };
    case 'late':
      return { mark: 'need', words: 'its run has not begun' };
    case 'stopped':
      return { mark: 'need', words: `stopped${state.why}` };
    // Whether its branch has landed, and why not, stands in Plans.
    default:
      return { mark: 'done', words: `done, ${status}` };
  }
}

const ORDER = ['need', 'on', 'done'];

/**
 * The background sessions of a project, those that need the owner first, then
 * the longest there. `list`: what claude agents lists, null where it cannot be
 * read; `folders`: the project's checkouts; `entries` and `states`: the starts
 * on record and how each stands, by the name of their checkout; `own`: the
 * ids of the session that this is drawn in, which has its run in Plans. A session that
 * the list lacks is gone. One of another profile is in no list of this one, and
 * goes by its record, as all do where there is no list.
 */
export function subRows({ entries, states, list, folders, own, profile }) {
  const there = (list ?? []).filter(one => one?.kind === 'background' && !own.includes(one.sessionId) && !own.includes(one.id) && folders.some(folder => sessionsIn([one], folder).length > 0));
  const nameIn = one => withoutControls(String(one.name ?? '')).trim();
  const idOf = one => sessionsIn([one], one.cwd)[0].id;
  const taken = new Set();
  const rows = [];
  for (const [name, entry] of Object.entries(entries)) {
    const isListed = list !== null && entry.profile === profile;
    const isIts = one => (entry.id !== null ? idOf(one) === entry.id : sessionsIn([one], entry.worktree).length > 0 || nameIn(one) === entry.worktree.split(/[\\/]/).pop());
    const session = isListed ? there.find(one => !taken.has(one) && isIts(one)) : undefined;
    const state = states[name];
    if (state === undefined || own.includes(entry.id) || (isListed && session === undefined)) continue;
    // With no list only what its record still says of a session shows that there is one.
    if (!isListed && (['done', 'finished', 'landed', 'waits to land'].includes(state.kind) || state.isGone === true)) continue;
    if (session !== undefined) taken.add(session);
    const id = entry.id ?? (session === undefined ? null : idOf(session));
    rows.push({ ...standsAs(state, String(session?.status ?? '')), title: entry.title, id, since: session?.startedAt ?? null, plan: entry.plan, profile: entry.profile === profile ? null : (entry.profile ?? 'of your home folder') });
  }
  for (const one of there) {
    if (taken.has(one)) continue;
    const [id, isWaiting] = [idOf(one), one.status === 'waiting'];
    rows.push({ mark: isWaiting ? 'need' : 'on', words: `no auto run · ${isWaiting ? 'waits for you' : withoutControls(String(one.status ?? ''))}`, title: nameIn(one) || `session ${id}`, id, since: one.startedAt ?? null, plan: null, profile: null });
  }
  return rows.sort((a, b) => ORDER.indexOf(a.mark) - ORDER.indexOf(b.mark) || (a.since ?? Infinity) - (b.since ?? Infinity));
}
