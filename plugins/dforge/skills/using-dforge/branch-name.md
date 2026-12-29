# The branch that dforge makes

Its name, the two signs that it is dforge's, and what may be deleted. `<piece>` is
the name of the work's folder ([work-folder.md](work-folder.md)).

## Its name

`<type>/<short-name>`, as `feat/order-export`:

- **The type** is that of the one commit that would describe the whole plan, by
  Conventional Commits: `feat`, `fix`, `docs`, `refactor`, `perf`, `test`, `build`,
  `ci`, `chore`. **The short name** is `<piece>` without its date and time.
- **The project's own rule goes first:** look for one on branch names in `CLAUDE.md`,
  `AGENTS.md` and `CONTRIBUTING.md`. It gets an issue's number when the request names
  the issue. The names of older branches are no rule.
- Where a branch is called just `feat`, Git takes no `feat/…`: `feat-<short-name>`.
- None begins with `dforge`: that is the old form, `dforge/<piece>`. Rename none.

**Is it taken,** here or on a remote as last fetched (`git branch -a --list '<name>'
'*/<name>'`)? Look whose it is. It is this piece's by its record ("Whose is it"), or when
the plan there, `git show <name>:<the plan's path>`, names it on its `**Branch:**`
line. Then it is this work's own build: go by work-folder.md's "Before you build", 3,
and make no second one. Any other keeps its name, and yours gets `-2`, then `-3`.

## Make it

1. `git branch <name> <commit> && git config branch.<name>.dforge <piece>`: the
   second half is its record, which Git moves and deletes with the branch. When only
   that half fails, as on a locked file, run it again by itself, up to three times.
   Still none: go on, and say in the plan's Log that the branch has no record.
2. `git switch <name>`, or `git worktree add <folder> <name>`.
3. In the plan `**Branch:** <name>, made for this plan`.

**Both signs are for a branch that you made for this plan, no other.** A build on a
branch that was there, as after `This checkout`, gets `**Branch:** <name>` alone and no
record. When the owner names another branch for that line, the words go.

## Whose is it

`git config --get-regexp '^branch\..*\.dforge$'` prints a line for each record,
`branch.<name>.dforge <piece>`. A branch is a piece's by its record, by its plan's
`made for this plan`, or as `dforge/<piece>`; any other is the owner's. A record says
nothing when the plan of its piece names another branch (it is a copy), or has landed
and its worktree is gone (the name was used again).

## Delete it

Only by `git branch -d`, for a plan that has landed or whose worktree goes, and only
when one of these is true, looked up before the plan's line and the folder go:

- `git config --get branch.<name>.dforge` prints this very plan's `<piece>`, no other
  branch has that piece on record, and the plan's line or worktree names the branch;
- it is `dforge/<piece>` of this very plan.

Else it stays, whatever the plan's words say: tell the owner so, with the command `git
branch -d <name>`. Never write a record to make this true. With two on record name both.

## A parallel phase's

`<the plan's branch>-p<n>`, with neither sign. It is dforge's while it is out in
`.claude/worktrees/<piece>-p<n>`, the folder and the name both exact: only then merge it,
abort its merge, or delete it. Look before `git worktree remove`, and run `git branch
-d` in the same step. When the name is taken build the phases in order. The old form is
`dforge-phase/<piece>/p<n>`.
