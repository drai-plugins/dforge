---
name: planning
description: Use before building anything more than a small, obvious change - writes one short plan of numbered asks, has a reviewer and a judge read it, and gets one approval.
---

# Planning

Write one short plan with [plan-template.md](plan-template.md) as
`plan.md` in the work's folder, `docs/dforge/work/<date-time>-<short-name>/`:
its design's, or a new one ([work-folder.md](../using-dforge/work-folder.md)). Claude
Code's note on a `plan-for-review.md` is for other plans: none of it holds.

## 1. Read first

**First [contract.md](../using-dforge/contract.md)**. If the work has a `design.md`,
look for a `plan.md` in the same folder of the other worktrees (`git worktree list`).
One there: say where and stop. A design with a `## Roadmap` goes through the panel
once, by itself, then is planned part by part ([parts.md](parts.md)). Deferred items
take [deferred.md](../handoff/deferred.md), "Planning the items".

Read the code and docs the work touches; for a game, first
dforge:game-development-studio.

## 2. Write the plan

- **Asked.** The owner's items, and nothing that no item asks for. What is not
  settled goes to dforge:brainstorming.
- **Decisions.** The owner's are scope, money, taste and accounts, each with your
  recommendation.
- **Phases.** In build order. Each names the phases it needs, its closing check, of a
  minute at most, and the text it has to read: over 15% of the window (75 KB on 1M,
  15 KB on 200k) split it. Code that exists (a draft, port) comes in whole, by a
  patch: its phases are what tests and review find. One the owner tries takes
  [try-it.md](../using-dforge/try-it.md).
- **Sessions.** On Claude Code phases are built in order: propose no
  `in parallel` group; elsewhere `phases 2-4 in parallel` only where
  dforge:using-dforge's parallel.md, "When", allows it.
- **Gates.** The long checks Verify runs once, each with a time budget: what the
  changed files and the project's rules call for. One CI runs is `on CI`;
  a slow one needed early runs [behind](../using-dforge/behind.md). A plan that makes a
  test suite much larger has one for each CI run that builds or runs that suite, the
  nightly too: its line ends in ` — on CI`, and a note under it says that it is started
  once the pull request is open, before its merge, and read by `gh run list --workflow
  <file> --branch <branch>`. Its start, `gh workflow run <file> --ref "$(git branch
  --show-current)"`, is a line of the Approvals, and of the report's `## Next` until it
  has run. A run that nobody can start by hand is a question to the owner.

**Where it stays.** In the checkout you stand in: a worktree of the owner's keeps the
plans made there, also once they have landed. In one that dforge
made for a plan, under `.claude/worktrees/` with the plan's date in its name, plan
only items of its kept branch, else end with `cd '<the checkout that plan was made in>';
claude '<the owner's prompt>'`. A design that the
worktree lacks, or has older with nothing changed here, is first copied there from the
main checkout, in one line to the owner; when both changed, ask. Only the owner's word
moves a plan to the main checkout: copy its folder, and its design as above, compare
them (`git diff --no-index`), write the note's `**Where:**` anew, then delete the old
folder, its path written out.

Then set its design's `**Status:**`, `planned — plan.md`, and write what only waits,
here or in the design (once, with its first part), into a `deferred.md` beside the
plan: `## 1. <what>`, under it `- Kind: later`, `- Why: <why>` and
`- Affects: nothing`. When the work has a UI, run dforge:ui now.

## 3. The panel

Dispatch one reviewer (`dforge:judge-fable`) with the plan's path, the owner's
messages it comes from, word for word, and [panel.md](panel.md), naming its lenses:
`requirements`, `design`, `feasibility`, `verification`, plus `risk` when the work
touches security, data, money or a migration, and `ui` when it has a UI. With `risk`
`dforge:judge-opus-xhigh` reads too, on the same prompt, neither told of the other.
Then one judge (`dforge:judge-opus`) rules on all. No such agent:
[no-agents.md](no-agents.md).

Until each has answered, change no file of the checkout but in `evidence/`,
not through a shell either.

Fix each confirmed finding; a fix of over a few lines goes to the judge once
more: the same one within five minutes of its answer, else a fresh one with the
finding and the diff. A further round, of one reviewer, is only for the lenses the
judge named or a fix that reshaped the plan. Under the title goes `**Panel:** <lenses>
by <seats>; judge <seat>; <n> confirmed and fixed, <m> refuted`.

## 4. One approval

Give the owner the plan's path and, in short, the asks, the main decisions and the
fixes, with each line of the Approvals whole. Ask the questions there too, but how
the branch lands, which has its own dialog (§5), and end it with the question "Do you approve the plan?" A
plain yes takes every recommendation and approves every line but those they name:
write it on `**Approved:**` and at the end of each line. A rejected
step changes the plan before the build. What they add or reshape the judge reads
first. Never fill in an answer they did not give.

## 5. Where, how it lands, who builds it

Once approved, read [start.md](start.md) now and ask what it asks, in its words: one
dialog for where the plan is built and how its branch lands, then one for who builds
it. The owner is asked each time, in a linked worktree too, whatever their yes, your
recommendation or a line of the plan already says: a branch that is merged or pushed
on an answer they never gave is work they have to undo. Start nothing before.
