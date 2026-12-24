# dforge in Codex

The skills, the plan and the report work as in Claude Code. There is no cockpit, so what the cockpit does
is missing: no pane, no `Resume` button, nothing that lands a branch, nothing that counts an approved step,
and no refusal of a push.

- [Install and update](#install-and-update)
- [What is different](#what-is-different)
- [Auto run in Codex](#auto-run-in-codex)
- [The sandbox](#the-sandbox)

## Install and update

```text
codex plugin marketplace add https://github.com/drai-plugins/marketplace.git
codex plugin add dforge@drai-plugins
```

To update run the second line again.

dforge brings hooks, small programs that keep an [auto run](#auto-run-in-codex) going. Codex runs them only
once you trust them, and asks at its start screen after every install or update. They need Node 18 or newer
on the `PATH`. Without them the skills work, but an auto run may stop after a phase or two.

## What is different

- **Reviewers.** The three reviewers of dforge are agents for Claude Code. In Codex a fresh agent of its own
  reads the plan and the change with the same instructions, and a second one judges the findings. Where no
  agent can be started the session does it itself, and the plan and the report say `self-reviewed`.
- **Independent phases** can be [built at once](plans.md#phases-built-at-once), when the plan you approved
  says so.
- **Handoffs.** You paste the `Continue from …` line yourself, see [Handoffs](handoff.md#go-on-from-a-note).
- **Approved steps** are counted by nobody but the session, in the plan's log.

## Auto run in Codex

In Codex an auto run is one long session that builds on, through Codex's own compaction, to the report.
There are no fresh sessions and no handoff budget.

**Start.** Pick `Auto run` in the question after your approval. You get a line. Send it yourself, in this
session or a new one; the pick alone starts nothing:

```text
Auto run docs/dforge/work/2026-05-02-0930-export/plan.md (dforge:handoff).
```

**While it runs** the hooks send the session on when a turn ends with work left, and repeat the rules after a
compaction. After 20 turns in a row with no phase done and no note rewritten they stop it with
`Auto run stopped: no progress`.

- **What you type comes first.** The session answers you, and the run waits until you write `go on`. Escape
  makes it wait too. Ask it to stop, and it stops.
- **To go on after a stop** send the start line again. The session ends with it.
- **The newest start line holds a plan.** A session that held it before stops at its next turn end, so end
  that session first.
- **It waits at each prompt** that your approval mode raises. With approvals off, only the skills' words stop
  a push or a deletion.
- **When the hooks do not answer,** the session's first message says so, with the likely cause. An update of
  dforge during a run stops them until you trust them again: then send the start line once more.
- **`codex exec` never asks for trust.** There the hooks run once you trusted them in the start screen, or,
  for automation that checks them itself, with `--dangerously-bypass-hook-trust`.

**What it leaves to you** stands in the plan's [`deferred.md`](auto-run.md#what-a-run-leaves-to-you). It takes
the option it would recommend where a choice is yours, and reports it.

**Nothing lands afterwards,** whatever the plan's `**Lands by:**` line says. After the report you tell the
session how.

**Beside Claude Code.** A run in Codex does not start in a checkout where one of Claude Code is on; the answer
names that run and how to end it. The cockpit in turn refuses its buttons once on a plan that is marked as on
in Codex. It cannot know whether that session still lives, so the next press goes.

Each decision of the hooks is a line in `runs.log`, in `<CODEX_HOME>/plugins/data/dforge-<marketplace>/`.

## The sandbox

Under `workspace-write` Codex keeps `.git` read-only, so commits and worktrees need `.git` in `writable_roots`
of `[sandbox_workspace_write]`. That has a risk: the sandboxed model can then write `.git/config` and
`.git/hooks`, and Git runs what stands there **outside** the sandbox at your next command.
