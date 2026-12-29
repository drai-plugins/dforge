# dforge

**Plan work with your coding agent, let it build, and get a report that says what was checked and what was not.**

[![Check](https://github.com/drai-plugins/dforge/actions/workflows/check.yml/badge.svg?branch=main)](https://github.com/drai-plugins/dforge/actions/workflows/check.yml)
[![Release](https://img.shields.io/github/v/release/drai-plugins/dforge)](https://github.com/drai-plugins/dforge/releases)
[![License: MIT](https://img.shields.io/github/license/drai-plugins/dforge)](LICENSE)

dforge is a plugin for [Claude Code](https://github.com/anthropics/claude-code) and
[Codex](https://github.com/openai/codex). It puts the effort at the two ends of a piece of work:

- **Before the build**, you approve one short plan. A second agent has looked for mistakes in it,
  and a third has decided which of its findings are right.
- **After the build**, every item you asked for has a row in a report: done and checked, not
  verified, or a gap, with the evidence or with what is missing.
- **In between**, the agent builds phase by phase, with you or in an [auto run](#auto-run) on its
  own.

**What it costs:** dforge is free, and it uses more of your tokens than building straight away: each plan
and each verification usually starts two extra agents. A small, obvious change the agent makes without a
plan and without them.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/auto-run-terminal-dark.png">
    <img src="docs/images/auto-run-terminal-light.png" width="860" alt="Claude Code in a terminal: on the left a session writes a test and a CSV writer for phase 3 of a plan; on the right the dforge cockpit shows the account's limits, 212k of 500k context, one running shell, the plan at 2 of 4 phases with auto run session 2 of 3 and a Stop button, and the repository.">
  </picture>
  <br>
  <sub>An auto run builds phase 3 of 4, with dforge's cockpit beside the chat. Real program; sample project, made-up account and answers.</sub>
</p>

[Quick start](#quick-start) · [How it works](#how-it-works) · [Cockpit](#the-cockpit) ·
[Auto run](#auto-run) · [What it writes](#what-it-writes-into-your-project) ·
[Requirements and limits](#requirements-and-limits) · [Documentation](#documentation)

## Quick start

**1. Install it.** In Claude Code, type these two lines, then start a new session or type
`/reload-plugins`:

```text
/plugin marketplace add drai-plugins/marketplace
/plugin install dforge@drai-plugins
```

<details>
<summary><b>Codex</b></summary>

Run these two lines in a shell:

```text
codex plugin marketplace add https://github.com/drai-plugins/marketplace.git
codex plugin add dforge@drai-plugins
```

At its next start Codex asks whether you trust dforge's hooks, small programs that keep an auto run
going. Codex has the skills but no cockpit: [dforge in Codex](docs/codex.md).

</details>

**2. Say what you want.** Open a session in your project and send a normal message, for example:

```text
Plan this with dforge:planning: an Export CSV button on the orders page, a settings
page where I choose the columns, and an upload of the file to our accounting service.
```

**3. Approve the plan.** The settings page is drawn as a mockup, a picture made before the build.
Then you get something like this:

```text
Plan: docs/dforge/work/2026-05-02-0930-export-csv/plan.md
Asked: 1. Export CSV button   2. Settings page   3. Upload to accounting
One command needs your permission, because it sends something out:
  `npm run upload:test`, twice: uploads a sample file to the test account; at most 2 uploads
1. What happens to the branch after the report? Recommended: merge.
2. All orders, or only the filtered ones? Recommended: the filtered ones.
Do you approve the plan?
```

A plain yes approves the plan and the upload command and takes both recommendations, here also the
merge. You can change an answer or reject the command instead. Then you choose where to build, in
this checkout or in a Git worktree (a second working folder of the same repository), and how: in
this session, in a new one, or as an auto run.

**4. Read the report.** It has one row for each item you asked for:

| # | Asked | Result | Evidence or what is missing |
|---|---|---|---|
| 1 | Export CSV button | done and checked | test `exports the filtered orders` passes |
| 2 | Settings page | done and checked | tried in the browser; matches the mockup |
| 3 | Upload to accounting | not verified | built, but the test account refused the key; you have to get a new one |

**To update**, run `claude plugin update dforge@drai-plugins` in a shell. In Codex, run the
`codex plugin add` line again.

## How it works

dforge is a set of skills, written instructions that the agent follows, and on Claude Code a pane
that shows the plan and its progress.

| Step | Skill | What happens |
|---|---|---|
| Talk it through | `dforge:brainstorming` | For an idea that is not settled. Ends with a numbered list of what to build, or with "not worth building". |
| Plan | `dforge:planning` | Writes the plan, has it reviewed, asks for your approval. |
| Mock up | `dforge:ui` | Draws the screens, when there are any. You approve them with the plan. |
| Build | `dforge:using-dforge` | Builds phase by phase. Each phase ends with a short check and a commit. |
| Verify | `dforge:verifying` | Has the code reviewed, runs the long tests, tries the screens, writes the report. |

You can name a skill or let the agent pick one. There are also `dforge:debugging`, `dforge:handoff` for
a note to the next session, and five skills for [games](docs/games.md).

## The cockpit

*Claude Code only.* The cockpit shows your usage limits, how full the context is, background
sessions, running commands and agents, the plan with its phases, and the repository. It opens when a
session starts: beside the chat when Claude Code is in fullscreen mode and at least 144 columns wide,
otherwise as a small card above the input. In the Claude desktop app it is a pane. `/dforge:cockpit` opens or closes it.

<table>
  <tr>
    <td width="60%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/card-terminal-dark.png">
        <img src="docs/images/card-terminal-light.png" alt="A small terminal with Claude Code: above the input stands the dforge card with the plan Export orders to CSV at 2 of 4, phase 3 Streaming writer, auto run 2 of 3 with a Stop button, 212k of 500k context, the limits, the model and the branch.">
      </picture>
    </td>
    <td width="40%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/pane-desktop-dark.png">
        <img src="docs/images/pane-desktop-light.png" alt="The Claude desktop app with dforge's pane beside the chat: the context, the plan with its phases and a handoff note with the buttons Copy prompt and Put in input, and the repository.">
      </picture>
    </td>
  </tr>
  <tr>
    <td align="center"><sub>In a narrow terminal: a card above the input</sub></td>
    <td align="center"><sub>In the Claude desktop app: a pane beside the chat</sub></td>
  </tr>
</table>

The cockpit also does a few things by itself. When the context, the text the model can keep in view,
is half full, a session that builds a plan stops at the end of its phase and writes a note, and
`Resume` starts a fresh one from it. After 50 idle minutes with a command still running it sends the
session a short message, three in a row at most; each costs some tokens. The page `Automatic` in
`/dforge:cockpit settings` lists everything it does without being asked, half of it with a switch.
[More on the cockpit](docs/cockpit.md)

## Auto run

An auto run builds an approved plan in one fresh session after another, up to the report. Pick it
after you approve the plan, or type `/dforge:cockpit run`. It clears your current conversation
first; `/resume` brings that back.

**What you can count on**

- **It asks no questions of its own.** It takes the option it would recommend and lists that at the
  top of the report. What only you can do goes on a list, and it carries on with the rest.
- **By itself it never** pushes your default branch, merges a pull request or answers a permission
  prompt. This is no lock: a script that pushes gets through.
- **It stops** when everything left needs you, when it makes no progress, or at an error such as an
  expired login. At a 5-hour or 7-day usage limit it waits for the reset and goes on by itself. You
  stop it with `Stop`, or at once with Escape.

**What to know before you start one**

- **It waits at permission prompts.** To leave it alone, use the permission mode `auto`, or allow the
  commands it needs beforehand.
- **Leave the checkout alone while it runs.** A file you change there can end up in its commits, or
  stop it.
- **Afterwards the branch goes where you chose with the plan**, before you have read the report:
  `merge` merges it, on your machine, into the branch it was made from, `pull request` pushes it and
  opens the request.
  To look first, choose `keep`. When an item is not done or a test fails, the branch is kept; a check
  that only you can make does not hold it once a judge agrees.
- **It needs an open terminal** and a computer that is awake. Only `Background`, an auto run in a new
  worktree that you can pick before the build, goes on without the terminal.

[More on auto run](docs/auto-run.md)

## What it writes into your project

| Place | What |
|---|---|
| `docs/dforge/work/<date-time>-<name>/` | A folder for each piece of work: the plan, the report, the mockups, test output and screenshots. |
| Commits | On a new branch, `feat/<name>`, `fix/<name>` and so on, when you start from your default branch, otherwise on the branch you are on. |
| `.git/config` | One line for each branch that dforge makes, `branch.<name>.dforge`: how it knows the branch as its own. Git deletes the line with the branch. |
| `.claude/worktrees/` | Worktrees, when you choose one. Let dforge remove them: removing one by hand also deletes what Git ignores in it. |
| `.dforge/` | The cockpit's records, kept out of Git. |
| `~/.darkraise/dforge/` | Outside the project: your settings, and which commands you approved. |

You decide whether Git tracks `docs/dforge`. If it does, everyone who can see the repository sees
these files. If Git ignores it, they are on your disk only, and `git clean -fdX` deletes them.

## Requirements and limits

| | Claude Code | Codex |
|---|---|---|
| Version | 2.1.345 or newer | tried with 0.179 and 0.180 |
| Skills, plan, report | yes | yes |
| Cockpit | in the terminal and in the desktop app | no |
| Auto run | in the terminal; the desktop app starts none | as one long session; its hooks need Node 18 or newer |
| What stops a push during a run | the cockpit refuses it, unless you approved it with the plan | only Codex's own prompts |

- **It costs tokens.** The extra agents of a plan and of a verification run on Opus or Fable, the one
  that compares screens on Sonnet, and a large change gets more of them. An auto run can use much of your limits.
- **Commands that delete, pay or send something** have to be approved in the plan. For one that the
  plan does not name, this is only an instruction to the agent, so keep Claude Code's permission
  prompts on where a mistake would hurt.
- **Reviewers can miss things.** They are models too. Read the report's open rows, and the change
  itself, before you release it.
- **Heavy test suites** of several sessions take turns through a small program that needs Node 18 or
  newer.

### When something else fits better

- **You want each task built by its own agent and reviewed on its own:** use
  [dagents](https://github.com/drai-plugins/dagents), from the same marketplace. Turn on only one of
  the two per project.
- **You use another coding agent than Claude Code or Codex:**
  [superpowers](https://github.com/obra/superpowers), which dforge builds on, supports many more.
- **Your changes are mostly small:** Claude Code's own plan mode may be all you need.

## Documentation

| Page | What is in it |
|---|---|
| [Plans](docs/plans.md) | The plan's file, approvals, how a piece of work is closed |
| [Worktrees](docs/worktrees.md) | Several plans side by side |
| [Cockpit](docs/cockpit.md) and [settings](docs/settings.md) | Every section, key and switch |
| [Handoffs](docs/handoff.md) | How work goes from one session to the next |
| [Auto run](docs/auto-run.md) | What starts, stops and lands a run |
| [Codex](docs/codex.md) | What is different there |
| [Games](docs/games.md) | The five skills for game projects |

## Contributing and support

- **A bug or a question:** [open an issue](https://github.com/drai-plugins/dforge/issues).
- **A change:** read [CONTRIBUTING.md](CONTRIBUTING.md) first.
- **A security problem:** report it privately, as [SECURITY.md](SECURITY.md) says.
- **What changed:** each version has its notes under
  [releases](https://github.com/drai-plugins/dforge/releases).

## Credits and license

[MIT](LICENSE) © 2026 Darkraise. dforge builds on these MIT projects:
[superpowers](https://github.com/obra/superpowers) by Jesse Vincent,
[andrej-karpathy-skills](https://github.com/multica-ai/andrej-karpathy-skills) by forrestchang and,
for games, [game-development-studio](https://github.com/theisegoria/game-development-studio) by Ben
Haire. Their license texts are in the plugin's folder [LICENSES](plugins/dforge/LICENSES).
