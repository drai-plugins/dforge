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
  settled yet goes to dforge:brainstorming first.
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
  changed files and the project's rules call for. One CI runs is `on CI`.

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
fixes, with each line of the Approvals whole. Ask the questions there too, how the
branch lands among them, and end it with the question "Do you approve the plan?" A
plain yes takes every recommendation and approves every line but those they name:
write it on `**Approved:**`, `**Lands by:**` and at the end of each line. A rejected
step changes the plan before the build. What they add or reshape the judge reads
first. Never fill in an answer they did not give.

## 5. How to build it

Once approved, ask in the host's dialog. In a main checkout in Git ask first,
alone, header `Where`, the question `Where should <the plan's path> be built?` and
no other word: `This checkout`, or `New worktree`, recommended when the checkout has
uncommitted changes. When another plan is in the way (work-folder.md), say which and
offer `New worktree` and `Not now` alone, in a linked worktree too; on `Not now` start
nothing. With the cockpit's line a main checkout's `Where` also offers `Background`,
first for a design's part, with uncommitted changes or another plan in the way; on it
take [background.md](background.md). On `New worktree` take
[worktree.md](worktree.md)'s "Make it", and ask nothing more.

On `This checkout`, in a linked worktree and outside Git, ask header `Build`,
the question `How should <the plan's path> be built?` and no other word, and
these options, each with the whole text below as description:

- `Auto run`: fresh sessions one after another to the verification report,
  with no more questions; then the branch lands as the plan says. Its sessions
  never push or merge, take the recommended option on a choice of the
  owner's and report it, and defer what only the owner can settle. It waits at
  each prompt the permission mode raises, and under `bypassPermissions` only its
  rules stop a deletion. This conversation is cleared. Leave this
  checkout alone until it ends.
- `This session`: build here, with the owner.
- `New session`: with the owner, in a clean conversation.

With a phase half built offer `Auto run` only if its run stopped.

Recommended first: `Auto run` for a plan of several sessions,
else `This session`.

The cockpit carries out `Auto run` and `New session`, as its line here says. Without
the cockpit's line, leave `Auto run` out and say so, but in Codex: there
[codex-run.md](../handoff/codex-run.md) gives its description and what follows. On
`New session` give the owner `Build <the plan's path> (dforge:using-dforge).` On
`This session`, and where nothing can be asked, build under dforge:using-dforge.
