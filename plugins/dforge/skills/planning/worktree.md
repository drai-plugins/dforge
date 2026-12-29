# A plan in a worktree of its own

`<piece>` is the name of the work's folder, or an old plan's file name without `.md`
([work-folder.md](../using-dforge/work-folder.md)). The plan's files are its folder; in
`docs/dforge/plans/`, the plan and all beside it named `<piece>.*`. The main checkout is
the first line of `git worktree list`.

## Make it

1. In the main checkout make the branch, `<made>`, by
   [branch-name.md](../using-dforge/branch-name.md) from `<commit>`, then `git worktree
   add .claude/worktrees/<piece> <made>`. `<commit>` is the `HEAD` of the checkout you
   came from, but the default branch when that is on another piece's branch, or that
   branch for a design's part stacked on that piece, with the `**Stacked on:**` line
   ([parts.md](parts.md)). When `<commit>` is on a branch another open plan names,
   say that it carries that plan's commits. When `git check-ignore` knows no rule
   for the folder, write `*` to `.claude/worktrees/.gitignore`.
2. In the plan where it stands, before any copy, write four lines under
   `**Approved:**`: `**Branch:** <made>, made for this plan`, `**From:** <branch> at <sha7>`,
   step 1's `<commit>`, `**Worktree:** .claude/worktrees/<piece>`, always relative
   to the main checkout, and `**Landing:** dforge:planning's worktree.md, "Close
   it"; a bare merge and removal lose this folder`. Then copy the plan's files to the same folder there, the note too, its
   `.gitignore` as work-folder.md says: that copy is the live plan. Rewrite every
   absolute path into the plan's folder in that copy to the worktree's. Write its
   note's `**Where:**` anew.
3. Run the project's install there, finished before the turn ends, and copy the
   ignored files that the plan names or `.worktreeinclude` matches. Give it its own
   ports, database and data folder; name what cannot be doubled: one checkout at a time.
4. Delete the handoff note in the checkout you came from.
5. With the cockpit none: it moves this session in or starts the
   background one. Else the last line of your message, alone, in backticks:
   on `Background` background.md's; on Claude Code `cd '<the worktree's absolute
   path>'; claude 'Ask how <the plan's path in the worktree> is built
   (dforge:planning §5).'`; elsewhere the folder, then `Ask how <the plan's path> is
   built (dforge:planning §5).`

Commit nothing on the owner's branch. When step 1 fails, remove nothing. If a
later step fails, take back the lines, the folder (`git worktree remove --force
<folder>`) and the branch (`git branch -d <made>`).

## Close it

The owner picks. A session in the checkout with its base branch out (its `**From:**`
line's, or where a merged request went; `git worktree list`) closes it, told `Close <the plan's
absolute path in the worktree>: <landing>.`: `merge`; `pull request, before the
push` (step 1, then [landing.md](../verifying/landing.md) §3: push, open it, write its
line; give the `Close …: pull request, merged.` line); `pull request, merged` (the
others, `git pull` for the merge, if `gh pr view` says MERGED); `leave the branch`
(step 1). Until the merge the copy here keeps its lines. A session in the worktree
never moves itself or merges: with the cockpit the owner presses Merge or Pull
request; else, and for `leave the branch`, it gives the line. The prompt is their word: `**Closed:** <date> —
landed on the owner's word`, `left …` where the branch stays.

1. Ask before a note in the worktree goes. Take the Worktree, Branch and Landing
   lines out of the live plan. When Git ignores its folder the Landing line stays
   until the copy of step 3; else commit all the plan's files there with `git -C
   <worktree>`.
2. It lands in that base branch, a stacked part in its parent's. When it is
   out nowhere, or its checkout has a build in hand or uncommitted
   changes in the way, stop and say which: never switch it,
   never merge into another branch. A stacked part lands
   after its parent: stop while the parent has no `**Landed:**` line, else drop
   the parent's commits first (parts.md).
3. In order:
   - `git diff --no-index --name-status` the plan's folder here with the worktree's:
     what changed here beside the plan stays as `<name>.main.md`. Name it.
   - Move the plan's files here to `<folder>.aside`, those the branch brings
     (`git diff --name-only HEAD...<made>`), then `git merge <made>`.
     On success delete them, the path written out: `rm -r` on a variable asks.
     Else `git merge --abort` if one is in progress, put the copies back, name
     what stood in its way and stop.
   - Copy over the plan's files that the branch did not bring: all when Git ignores
     them. Made in a third checkout: its copy there too, once landed. Copy each
     `docs/dforge/work/*/design.md` of the worktree whose `**Follows:**` names this
     plan too, with its folder.
   - Write `**Landed:** <date> <commit on the base branch>, from <the branch's
     last>` under `**Approved:**` in the plan here, committed if Git tracks
     it. Another plan with a report that names this branch gets it too.
   - A plan with a `**Design:**` line: now do parts.md's "The last part to land".
4. Name each other file only the worktree holds: `git
   ls-files --others -- ':!<folder>'`, run there, with a `:!` for each folder the
   install made. On their word, with the cockpit its Remove press, `git worktree
   remove <folder>`, and the branch by branch-name.md's "Delete it".
   Never force one unless they know what it takes.

After a squash `-d` refuses and Remove keeps it: `git branch -D`, once the merged
pull request's last commit is the branch's.

A plan built without a worktree closes the same way in its
checkout on its branch, its files committed, its lines kept till landed, a
pull request too. Else `git switch` to its base (an older plan's
is in its Log; a stacked part's its parent's) and merge, or where a
merged request went and pull; the `**Landed:**` line for the Branch line; then "Delete it".
