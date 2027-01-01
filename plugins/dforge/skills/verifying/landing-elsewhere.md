# Landing in a worktree of the owner's

For a plan built in a worktree whose base branch is out in another one that is not
the main checkout. A session that stands in the one is refused every `git` command
and edit in the other. Never go round that, with `--git-dir`, `cd` or a script. Reading
there, `git diff --no-index` and copying from there go.

So each turn takes one step, named in its prompt, where the cockpit put the session.
It takes the place only of what the host refuses: all else in
[landing.md](landing.md) and in "Close it" of [worktree.md](../planning/worktree.md)
holds, for a press too. `<branch>` and `<base>` are landing.md's.

## `branch`: where the plan was built

§2 of landing.md alone. A part with a `**Stacked on:**` line drops its parent's commits here,
by [parts.md](../planning/parts.md). Commit what
of the plan's folder is uncommitted, where Git tracks it. Close nothing: the plan
keeps its lines. End with `Brought up to date: <commit>`, the branch's last, also when
there was nothing to do; where §2 ends with `Not landed`, end so. After a press say
above `Brought up to date` that Merge, pressed once more, lands it.

## `home`: where it lands

Fetch nothing. Look for another plan on this branch, as §3 of landing.md says, by
reading its folder there. Then steps 2 and 3 of "Close it", whole, with these changes:

- The merge is `git merge --ff-only <branch>`; for `pull request, merged` it is `git
  pull`, once `gh pr view <branch>` says MERGED. `Already up to date` is a landing that broke off:
  go on behind it.
- When it refuses, put back what you moved aside, and end with Git's reason: `Not
  landed: <base> has moved`, or the file in the way by its name. Merge, pressed
  again, brings the branch up to date.
- After it, copy over each of the plan's files that still differs there: it was
  never committed.
- Step 1's lines go only now, out of the plan here, in the one commit that
  writes its `**Closed:**` and `**Landed:**` lines. The plan there stays as it is.
- A plan built on a branch of the owner's own, not one made for it: say last that the plan
  there looks open, and give them
  `git -C <the worktree> merge --ff-only <base>`.

End with `Landed: <commit>`.

## `request`: where the plan was built

First §2 of landing.md, before a press too. Where it brought the branch up to date
after a run, that ends this turn as §2 says, and the next prompt names this step again;
after a press go on, once the gates pass and the look finds nothing wrong. Then step 1
of "Close it", its `**Closed:**` line left for `home`, and `pull request, before the
push` in §3 of landing.md, whole: its looks for keys and for the commits that go along too. Never go
to the base's checkout, and leave the copy of the plan there as it is. End with
`Pull request: <link>`.
