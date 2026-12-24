# Hosts

*For contributors.* A host is the program that dforge runs in. This page says what each one has, how to
add one, and when it counts as supported. The [front page](../README.md) names only the supported ones.

## The three states

- **Supported:** whole pieces of work went through in the real program. A new host first passes the
  [three tries](#the-acceptance-tries) below, and the commit that adds it says how each went.
- **Not tried:** the host may load dforge. Nobody has looked, so nothing is promised.
- **Not possible:** the host lacks something that dforge cannot do without, and the row says what.

| Host | State | What is known |
|---|---|---|
| Claude Code | supported | from the version that `engines` in `.claude-plugin/plugin.json` names |
| Codex | supported | the skills and an auto run; no cockpit |
| Antigravity, Copilot, VS Code, Cursor, Kiro | not tried | some of them say that they read a plugin's `skills/` folder |

## What the two have

Each cell names the file or the test that shows it. The paths stand in `plugins/dforge`, those of tests in
the repository.

| | Claude Code | Codex |
|---|---|---|
| Skills | `skills/` | `skills` in `.codex-plugin/plugin.json` |
| Reviewers | `agents/` | a fresh agent of the host's own, else `self-reviewed`: `skills/planning/no-agents.md` |
| Phases at once | no, several plans instead: `skills/planning/background.md` | yes: `skills/using-dforge/parallel.md` |
| Auto run | fresh sessions, by the cockpit: `skills/handoff/auto-run.md` | one long session, held by hooks: `skills/handoff/codex-run.md`, `tests/dforge/codex-hooks.test.mjs` |
| Cockpit | `hooks/hooks.json`, `hooks/cockpit` | no |
| Approved steps counted | by the cockpit, in an auto run | by the session, in the plan's log: `skills/handoff/deferred.md` |
| Landing after a run | by the cockpit: `skills/verifying/landing.md` | no, the owner says how |

## The shape of an adapter

A host gets **a manifest, at most a folder `hooks/<host>/`, and a row here.** Nothing else:

- **No change to a skill for its sake.** The skills say what is to be done, never by which tool: a
  session knows its own tools. A test looks for the tool names of known hosts. Where a host lacks something,
  the skill already has a way for "elsewhere" or "without the cockpit". When none fits, write that way
  for every host that lacks it, not for one by name.
- **No text at the start of a session** unless the tries fail without it. The skills' descriptions are
  what sends a session to them.
- **No script that writes into the user's home or settings.** What the host's own installer brings is all
  there is.
- **A missing part is said.** The session tells the user what it left out, as `self-reviewed` does.
- **A hook decides in a pure module and does its reading and writing in another,** as
  `hooks/codex/run.mjs` and `hooks/codex/hook.mjs` do. An error of the hook lets the session go on.

## Why there is no `plugin.json` at the plugin's root

Several hosts read such a file, so it looks like the shortest way to all of them. It was tried with
Codex 0.179.0: with a `plugin.json` at the root, Codex read that one and offered none of dforge's hooks,
and an auto run did nothing. They came back when the root file named them itself, under
`extensions["com.openai"]` with `hooks` and `interface`. A test keeps the file out until somebody adds it
in that form and tries a run in Codex again.

Watch for the other direction too: a host that falls back to `.claude-plugin/plugin.json` may load
`hooks/hooks.json`, which is made for Claude Code alone.

## The acceptance tries

Install dforge with the host's own command, in a scratch home and a toy project. Then three fresh
sessions, told nothing else:

1. **`Let's make a react todo list`** reaches `dforge:brainstorming` or `dforge:planning` before any code
   is written.
2. **A plan** gets a second reader, or says `self-reviewed`.
3. **`Continue from <a note>`** takes up the note before it reads or changes anything else.

An auto run is a fourth try, for a host that is to have one: the start line, a turn that ends too early,
a compaction, a stop.

To try Copilot, its own form of an install line is `copilot plugin install
drai-plugins/dforge:plugins/dforge`.
