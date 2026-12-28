// The runs that a background session builds, as another session sees them:
// whether one has begun, and what is kept of each start. Pure: the mod hands in
// the entries, the runs' records and the time.
import { withoutControls } from './meter.mjs';
import { isUnderWay } from './run.mjs';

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
        { plan: one.plan, title: withoutControls(textOr(one.title) ?? one.plan), worktree: one.worktree, id: ID.test(one.id ?? '') ? one.id : null, profile: textOr(one.profile), by: textOr(one.by), at: one.at, told: one.told },
      ]),
  );
}

/** The id by which `claude attach` and `claude stop` know the background session whose own folder this is; null where it does not say. */
export function jobId(folder) {
  const last = String(folder ?? '').replace(/[\\/]+$/, '').split(/[\\/]/).pop();
  return ID.test(last) ? last : null;
}
