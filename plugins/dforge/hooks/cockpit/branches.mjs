// How dforge knows a branch that it made: by the record in Git's config,
// `branch.<name>.dforge = <piece>`, which the session that makes the branch
// writes and Git moves and deletes with it; by the words "made for this plan"
// in the plan's Branch line, as long as that plan is open; and by the name
// that older versions gave, `dforge/<piece>`. Nothing here reads a file or
// writes one. dforge:using-dforge's branch-name.md is the page for sessions.

const OLD = 'dforge/';
/** The piece in a branch's old name, null for any other. */
const oldPiece = branch => (typeof branch === 'string' && branch.startsWith(OLD) && branch.length > OLD.length ? branch.slice(OLD.length) : null);

/** The name that older versions gave a piece's branch: read, and never given any more. */
export const oldName = piece => `${OLD}${piece}`;
/** Where the branches with such a name stand among Git's refs. */
export const OLD_REFS = `refs/heads/${OLD}`;

// A section's head, `[branch "a\"b"]`, and what may stand behind it on its line.
const HEAD = /^\s*\[\s*([\w.-]+)(?:\s+"((?:\\.|[^"\\])*)")?\s*\](.*)$/;
const KEY = /^\s*dforge\s*=\s*(?:"([^"]*)"|([^\s;#"]+))\s*(?:[;#].*)?$/i;

/** The branches on record in the text of Git's config, each with the piece it was made for; none for no text. The last word on a branch counts, as with Git. */
export function recordsFrom(configText) {
  const pieces = new Map();
  let branch = null;
  for (const line of String(configText ?? '').split(/\r?\n/)) {
    const head = HEAD.exec(line);
    if (head !== null) branch = head[1].toLowerCase() === 'branch' && head[2] ? head[2].replace(/\\(.)/g, '$1') : null;
    // One that is broken belongs to no branch, nor does what follows it.
    else if (/^\s*\[/.test(line)) branch = null;
    const found = branch === null ? null : KEY.exec(head === null ? line : head[3]);
    const piece = found?.[1] || found?.[2];
    if (piece) pieces.set(branch, piece);
  }
  return [...pieces].map(([name, piece]) => ({ branch: name, piece }));
}

const isOpen = plan => plan.landed === null && plan.closed === null;

/**
 * The branches that dforge made, each with its piece. `plans`: the plans that
 * are here, each with its piece, a copy that a worktree has beside the main
 * checkout's; `trees`: the pieces whose worktree is still there. A record says
 * nothing where the plan of its piece names another branch, for it is a copy
 * then, and where that plan has landed and its worktree is gone: the name was
 * used again.
 */
export function madeFrom(records, plans, trees) {
  const there = new Set(trees);
  const counts = ({ branch, piece }) => {
    const own = plans.filter(one => one.piece === piece).map(one => one.plan);
    const names = own.flatMap(one => one.branch ?? []);
    if (names.length > 0 && !names.includes(branch)) return false;
    return there.has(piece) || own.every(one => one.landed === null);
  };
  const words = plans.filter(({ plan }) => plan.isMade && isOpen(plan)).map(({ piece, plan }) => [plan.branch, piece]);
  return new Map([...words, ...records.filter(counts).map(one => [one.branch, one.piece])]);
}

/** The piece that a branch was made for, null for one of the owner's. */
export function pieceOf(branch, made) {
  // Never taken for the owner's because a caller had nothing to ask.
  if (!(made instanceof Map)) throw new TypeError('which branches dforge made is not known here');
  return oldPiece(branch) ?? made.get(branch) ?? null;
}

/** Whether `branch` was made for this plan or another one: by what is known of all, or by this plan's own line. */
export const isOwn = (plan, branch, made) => pieceOf(branch, made) !== null || (plan !== null && plan.isMade && plan.branch === branch && isOpen(plan));

/** The branches on record for a piece. */
export const onRecord = (piece, records) => records.filter(one => one.piece === piece).map(one => one.branch);

/** Whether a branch may be deleted with `piece`, whose plan is closed or whose worktree goes and which it belongs to by that plan's line or that worktree: the words in a plan alone never do. */
export const mayDelete = (branch, piece, records) => oldPiece(branch) === piece || (records.some(one => one.branch === branch && one.piece === piece) && onRecord(piece, records).length === 1);

/** Why a branch stays though its piece goes, for want of its record; null where it may go. */
export function whyKept(branch, piece, records) {
  if (mayDelete(branch, piece, records)) return null;
  const own = onRecord(piece, records);
  if (own.includes(branch)) return `${own.slice(0, -1).join(', ')} and ${own.at(-1)} are ${own.length === 2 ? 'both' : 'all'} on record for this plan, and Git cannot say which is the copy`;
  const other = records.find(one => one.branch === branch)?.piece;
  return `Git's config ${other === undefined ? 'does not have it on record as made for this plan' : `has it on record for another plan, ${other}`}`;
}
