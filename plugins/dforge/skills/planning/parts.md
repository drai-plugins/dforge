# One design, several plans

## The roadmap

In `design.md`, under `## Roadmap`, one row a part, all before the first is planned:

`| Part | Asks | Areas it changes | Depends on | Folder |`

No state column: each part's `plan.md`, `verify.md` and `**Landed:**` line say it,
`**Closed:**` does not. Parts whose areas overlap, or that need the same editor, port
or build, get a `Depends on`. Where the owner wants none, each plan names the files
that both change, and its phase 1 begins with a step: read the other's live plan, mend
this one by it, with a line in the Log. What changes an ask is the owner's.

## Planning a part

**Send the design through the panel before you plan its first part**, once: SKILL.md §3
with the design's path, for `requirements`, `design` and `risk`, and what falls
between two parts. Its `**Panel:**` line goes under the design's status.

A part is planned in the checkout that SKILL.md §2 says and stays there; so do
the roadmap, the part's Folder and the design's status, `partly planned — 1 of 2
parts`. When a plan in any worktree has a `**Design:**` line that names this part, say
where and stop. Read the plans and reports of the parts it depends on: what they
decided otherwise is changed in the design. A part whose plan takes fewer asks than its row
has first gives the rest a row of their own. A part's plan opens with `**Design:** <the
design's path from the root> · part <n> of <m>; the last to land takes
dforge:planning's parts.md`. No session in a worktree writes to the main checkout.

A part that needs what an earlier one teaches is planned once that one is built. A
part starts only once every part it `Depends on` has its report. Its report
is its `verify.md` in its live folder: the worktree its `**Worktree:**` line names,
else where it was planned. Landed in another base it counts only if your branch has
it.

## Stacked parts

A part is stacked when its branch is made, never at planning.
work-folder.md's "Its branch" and worktree.md's "Make it" step 1 make it from its
parent's branch when the parent has a report and no `**Landed:**` line,
and write `**Stacked on:** <its piece>, <its branch>; lands after it;
its Verify takes dforge:planning's parts.md first` under `**Approved:**` then; from
the base branch, with no such line, when the parent has landed. `<base>` is the
branch the first part was made from (`**From:**`).

While its parent has not landed, a stacked part merges the parent's branch, never
`<base>`. Once the parent has landed there, the part's first step, before
Verify and any merge of `<base>`, drops the parent's commits:
`git -C <worktree> rebase --onto <base> <the commit the parent's **Landed:**
line names after "from">`. Then write its `**From:**` line anew: `<base>`
and its commit. Never after a merge of `<base>`, nor when the parent landed elsewhere. Whether the
parent has landed is read where it was planned: a worktree's copy does not say.

## Before its Verify

Read [clean-merge.md](../verifying/clean-merge.md) and merge `<base>` in: `git
fetch` and `origin/<base>` where the remote has it, else the local one. On a conflict
`git merge --abort`, stop and name the files; without one, look as that page says. The
review diffs against `<base>` (`git diff <base>...HEAD`), or against the parent's
branch while that has not landed. When `<base>` moves after Verify, the part merges it,
looks again and runs its Gates, not the review. In a worktree the report gives the next part as `cd '<where this
one was planned>'; claude 'Plan <the design's path> part <n> with dforge:planning.'`, on
another host the folder and the prompt.

## The last part to land

Once every other part has landed, the "Close it" of the last one runs
the plans' Gates once on `<base>` where it is out, then looks up each ask of the
design in the `verify.md` of every part. The status is
`done — <date>` only when each has a row "done and checked", else `done but for asks
5, 8`: name those to the owner, with what closes them.
