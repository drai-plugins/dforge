# Where a plan is built, how it lands, who builds it

The owner is asked all three, each time. A line of the plan that is filled in
already, a yes to the plan and a recommendation are no answer to them. Ask in the
host's dialog, in these words: the cockpit reads them.

## 1. Where, and how it lands

Two questions in one dialog, in every checkout in Git, a linked worktree too. Skip
them only for a plan with a phase marked, one with a `**Worktree:**` line, and
outside Git.

**Header `Where`,** the question `Where should <the plan's path> be built?`:

- `This checkout`: on `<the branch it is on>`, as it is. On the default branch say
  that the commits go straight onto it and nothing is left to land.
- `New branch`: `dforge/<piece>`, made here from the present commit.
- `New worktree`: the same branch in a folder of its own; this checkout stays free.
- `Background`: only with the cockpit's line and in a main checkout, with the
  description that line gives, word for word.

Recommended first: `Background` for a design's part and with uncommitted changes,
without it `New worktree`; else `New branch` on the default branch, a detached head or
another piece's `dforge/…` branch; else `This checkout`. When another plan is in the
way ([work-folder.md](../using-dforge/work-folder.md)) name it ahead of the question
and offer `New worktree` and `Not now` alone, with the cockpit in a main checkout
`Background` too, first; on `Not now` start nothing.

**Header `Landing`,** the question `How should its branch land after the report?`:

- `keep`: nothing is merged or pushed; the branch stays.
- `merge`: merged into `<default>` on this machine; nothing is pushed.
- `pull request`: pushed, with a pull request that the owner merges. Left out where
  there is no remote.

Recommended first is what the plan's Questions say. Say how many commits from before
this plan go along: in `merge` those of `git log --oneline <default>..HEAD`, in `pull
request` those of `origin/<default>..HEAD`, the default branch's own unpushed ones
among them. When a gate runs on CI, say in `merge` that it would not land by itself.

**Write the answers** into the plan before anything else, the landing's word alone on
`**Lands by:**`:

- `This checkout`: `**Branch:** <the branch>`, and `Built from <sha7>` in the Log.
- `New branch`: make it and write its lines as work-folder.md's "Its branch" says.
- `New worktree`: [worktree.md](worktree.md)'s "Make it", and ask nothing more.
- `Background`: [background.md](background.md).

On or from a branch of the owner's nothing lands by itself without their word. `merge`
and `pull request` are that word, for all the branch holds: write `**From:** <default>
at <sha7 of git merge-base <default> HEAD>`, and `Built from <sha7>` in the Log. On
`keep`, `This checkout` gets no `**From:**` line.

## 2. Who builds it

After `This checkout` and `New branch`, and where 1 is skipped: header `Build`, the
question `How should <the plan's path> be built?` and no other word, and these
options, each with the whole text below as description:

- `Auto run`: fresh sessions to the verification report, with no
  more questions; then the branch lands as the plan says. They push or
  merge only what is approved, take the recommended option on a choice of the
  owner's and report it, and defer what only the owner can settle. It waits at
  each permission prompt, and under `bypassPermissions` only its
  rules stop a deletion. It clears this conversation. Leave this
  checkout alone meanwhile.
- `This session`: with the owner.
- `New session`: with the owner, a clean one.

With a phase half built offer `Auto run` only if its run stopped. Recommended first:
`Auto run` for a plan of several sessions, else `This session`.

The cockpit carries out `Auto run` and `New session`, as its line here says. Without
the cockpit's line, leave `Auto run` out and say so, but in Codex: there
[codex-run.md](../handoff/codex-run.md) gives its description and what follows. On
`New session` give the owner `Build <the plan's path> (dforge:using-dforge).` On
`This session`, and where nothing can be asked, build under dforge:using-dforge.
