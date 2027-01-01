# dforge: for whoever changes it

A plugin for Claude Code and Codex. `plugins/dforge` is what people install; everything
beside it stays here. `CLAUDE.md` holds one line, `@AGENTS.md`, so both hosts read this page.

| Folder | What is in it |
|---|---|
| `plugins/dforge/skills`, `agents`, `commands` | words for a model, short: a skill or reference has at most 6,000 bytes, some less |
| `plugins/dforge/hooks/cockpit` | the cockpit, a mod in TypeScript, for Claude Code alone: `register.tsx` holds the hooks, the `.tsx` files beside it what they call, by topic. An atom is read and changed through `state.tsx` alone, a function that takes `$` is a `function`, and what is worked out while files load or written by several stands in `memory.tsx`: the engine asks for it |
| `plugins/dforge/hooks/codex` | the hooks of an auto run in Codex |
| `tests/dforge` | node tests, and in `cockpit/` those that Claude Code's own kit runs |
| `tools/drive` | starts the real program on a toy project, to see the cockpit at work |
| `docs` | pages for users; `docs/constraints/dforge.md` is what dforge has to hold; `docs/dforge` is ignored: the maintainer's own plans |

## Check a change

- **Before a commit:** `node scripts/check.mjs`, about half a minute. It reads the manifests,
  links and commit messages, runs the node tests, and checks the mod's types where a session
  has laid them. It names what it left out.
- **While you change the cockpit, and before a push of a branch that lands by a pull
  request:** the test files your work touched, by topic:
  `node scripts/test-mod.mjs --files told,enters`. All of the cockpit's tests are CI's
  there: a plan names that gate `on CI`, and nobody merges before `Check` is green.
- **Before anything that touches `hooks/` goes to `main` without a pull request:**
  `node scripts/check.mjs --all`, some three minutes: the cockpit's own tests and the slow
  node tests too. The cockpit's part can take eleven when late tests get their second try.

CI runs the same again. What no test sees, do by hand and say so in the commit, or say
there that you did not:

- **A skill's description, or when dforge is entered:** three fresh sessions that are told
  nothing else.
- **A new rule for how a session behaves:** one session without the rule. The commit says
  what it did.
- **`reviewer.md`, or an agent's words, model or effort:** the change with 41 known defects,
  `tests/dforge/fixtures/known-defects.md`. The commit has both counts.
- **How the cockpit lands, runs or removes:** one real session on a toy project. The commit
  names what was not driven.

## Rules

- **Constraints.** Hold the change against the lines of `docs/constraints/dforge.md` that it
  touches. A change that drops one takes its line out in the same commit, with its number
  and the reason.
- **See a new test fail** for the reason you expect, then make it pass.
- **A test fails for a fault, not for a rewording.** Of a skill, test what a program reads:
  names, links, sizes, templates, commands. A rule that only words hold gets a short quote
  in its constraint line, and no test of its own.
- **A slow check is made faster.** Its limit is never raised. A warning that a check came
  near its limit counts too.
- **What a test or script starts ends by itself:** a fixed number of programs, each with an
  end inside it. A helper without one took a machine down.
- **Never the real home.** A real start for a test stands in a toy checkout, with `HOME`,
  `USERPROFILE` and `CLAUDE_CONFIG_DIR` in a scratch folder.
- **No tests in the plugin's folder:** people download all of it. `scripts/test-mod.mjs`
  lays the cockpit's tests beside the mod in a copy.
- **No host's tool name in a skill.** Say what is to be done; Codex reads the same words.
- Never `git clean -ffdx` here: it deletes `docs/dforge`, a repository of its own.

## Commits and releases

- `type(scope): subject`, at most 72 characters, then at most three lines of why. The type
  chooses the version: `feat` the middle number, `!` the first, anything else the last.
  Nobody writes a version by hand.
- No AI attribution: no `Co-Authored-By`, no session link, no "Generated with". CI refuses it.
- A change that a user sees changes the page that tells of it in the same commit.
- Merging to `main` releases by itself once the checks on Linux and Windows pass, and moves
  `stable`, which people install from. The release does not wait for the Mac.
- A push is done once `Check` is green. The Mac's tests are a run of their own, `Mac`, for a
  Mac can be hours away: whoever works here next reads it when it has ended.
