// What is left on the disk of a worktree that Git removed. On Windows Git deletes no junction: it takes the files, forgets
// the worktree and ends well, and the links stay with every folder they stand in.

/** Folders read, and names removed, side by side: each is a trip to the host of some milliseconds, and a package folder has a thousand. */
const AT_ONCE = 32;
const isGone = error => /\bENOENT$/.test(String(error?.message ?? error));

/** What `act` makes of each of `list`, so many at a time, until one of them answers. */
async function firstOf(list, act) {
  for (let at = 0; at < list.length; at += AT_ONCE) {
    const found = (await Promise.all(list.slice(at, at + AT_ONCE).map(act))).find(one => one !== null);
    if (found !== undefined) return found;
  }
  return null;
}

/**
 * Takes away the folder that a removal left, as long as it holds nothing but
 * folders and links: the links first, then the folders from the deepest up.
 * Null once it is gone, else the path of what stays. Everything is looked at
 * before anything goes, and no link is ever entered: one name at a time goes, a
 * link and never what it leads to, a folder only while it is empty. So a file,
 * or a folder that cannot be read, keeps all of it as it is. `fs`: `$.fs`.
 */
export async function clearLeft(fs, folder) {
  const own = await fs.stat(folder).catch(error => (isGone(error) ? null : { isLink: true }));
  if (own === null) return null;
  // Not the folder that a worktree stood in, or one that nobody can look at.
  if (own.isLink || own.kind !== 'dir') return folder;
  const levels = [[folder]];
  const links = [];
  while (levels.at(-1).length > 0) {
    const next = [];
    const stays = await firstOf(levels.at(-1), async at => {
      const list = await fs.list(at).catch(error => (isGone(error) ? [] : null));
      if (list === null) return at;
      for (const one of list) {
        const path = `${at}/${one.name}`;
        if (one.isLink) links.push(path);
        else if (one.kind === 'dir') next.push(path);
        else return path;
      }
      return null;
    });
    if (stays !== null) return stays;
    levels.push(next);
  }
  const drop = path => fs.remove(path).then(() => null, error => (isGone(error) ? null : path));
  for (const some of [links, ...levels.reverse()]) {
    const stays = await firstOf(some, drop);
    if (stays !== null) return stays;
  }
  return null;
}
