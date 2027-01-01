# The cockpit

*Claude Code only.* The cockpit shows the work in hand beside the chat or above the input: the usage
limits, how full the context is, what runs in the background, the plan with its phases, and the
repository. Most of it only reads. It acts when you press something, in an [auto run](auto-run.md)
you started, and in the ways that the page [Automatic](settings.md#what-dforge-does-by-itself) lists.

- [Where it stands](#where-it-stands)
- [Commands](#commands)
- [Keys](#keys)
- [The sections](#the-sections)
- [In the desktop app](#in-the-desktop-app)
- [Long waits](#long-waits)
- [Commands left running](#commands-left-running)
- [While a judge reads](#while-a-judge-reads)
- [What it runs and writes](#what-it-runs-and-writes)

## Where it stands

It stands in one place at a time:

- **Beside the chat,** as a pane, in Claude Code's fullscreen mode in a terminal of 144 columns or
  more. From 110 columns on it stands there too once you have opened it by its command.
- **Above the input,** as a small card, wherever that pane has no room: in a narrower terminal, and
  out of fullscreen mode.
- **Over the whole window,** by `/dforge:cockpit full` or the card's `Open`. Escape leads back.

By default it opens at every session start, also when you closed it the last time.
[`Never`](settings.md) keeps it closed. The keys stay with the prompt.

**The card** has two lines in a frame. The first has the plan, how far it is and how it stands, with
the one button that fits that. The second has the context, the usage limits, the model and the
branch. Its lower edge says why the plan stands still, or what the session waits for, and where to
read it whole. While you have words in the input its button opens nothing and says so: Claude Code
would show only some rows of the cockpit over it. In a very
narrow or low terminal the frame goes, and one line under the input says it instead. That line stands
too while the cockpit is closed.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/card-terminal-dark.png">
    <img src="images/card-terminal-light.png" width="700" alt="A small terminal with Claude Code: above the input stands the dforge card with the plan Export orders to CSV at 2 of 4, phase 3 Streaming writer, auto run 2 of 3 with a Stop button, 212k of 500k context, the limits, the model and the branch.">
  </picture>
  <br>
  <sub>The card during an auto run. Real program; sample project, made-up account and answers.</sub>
</p>

## Commands

| Command | What it does |
|---|---|
| `/dforge:cockpit` | Opens or closes it. |
| `/dforge:cockpit full` | Shows all of it over the whole window. |
| `/dforge:cockpit settings` | Opens [the settings](settings.md), one file for all your sessions. |
| `/dforge:cockpit run [<plan>]`, `stop` | Starts, takes up or ends an [auto run](auto-run.md); of the plan on show where you name none. A plan you name, by its path or its folder's name, with or without the date, comes on show, and the same question is asked before it starts. |
| `/dforge:cockpit resume`, `handoff` | Goes on [from a note](handoff.md#resume), or [writes one](handoff.md#hand-off) first. |
| `/dforge:cockpit budget <tokens>` | Sets [the handoff budget](settings.md#the-handoff-budget), as in `300k`; `half` for half of the window. |
| `/dforge:cockpit deferred` | Lists [what runs left to you](auto-run.md#what-a-run-leaves-to-you). |

`/cockpit` is the same command in short, and the one to type while the agent is working: Claude Code
runs it at once, while `/dforge:cockpit …` waits until the turn has ended. Where `/cockpit` is a
command of yours or of another plugin already, it stays that one, and you have the long form.

## Keys

The keys go to the pane when you open it by its command, and to the pane or the card by `ctrl+x tab`
or a click beside a button. Escape gives them back to the prompt. The mouse works in fullscreen mode
only.

| Key | What it does |
|---|---|
| `s`, `r` | Settings, Refresh |
| `[`, `]` | The plan before, the plan after; over the whole window `p` and `n` |
| `b`, Escape | One step back; over the whole window `b` closes a list, Escape the window |
| `a`, `x`, `d` | Auto run or Go on, Stop, Dismiss |
| `e`, `l` | Resume, the list of handoffs |
| `h`, `f` | Hand off, the list of deferred items |
| `o` | Open, on the card above the input |
| Tab, Enter | The next button, and its press; on a section's title Enter folds it |

They work with their section folded too. On the card only the key of its own button does.

## The sections

| Section | What it shows |
|---|---|
| Account | Your account's email and plan, the model and effort, Remote Control on or off, and the usage limits. Under the 5-hour limit stand the time left and whether it lasts at your pace; under the 7-day one only when it will not, or is nearly used up. |
| Context | How much of the [handoff budget](settings.md#the-handoff-budget) is in use. The bar is the whole window, with the budget as `┃`. Past the budget it says at which phase to hand off, or that a handoff is due. It also says how much of what was sent came from the prompt cache. |
| Sub-Sessions | There while [background sessions](worktrees.md#in-the-background) of this project run: up to four, those that need you first, each with its age, how its auto run stands and the command to look in. While it shows the plan in hand, Plans only points to it; folded or hidden, Plans says how that run stands. |
| Shells | There while something runs beside the session: the commands in the background, and one in the foreground after ten seconds, each with its age, three of them by name, one that an agent started as `agent: …`. What only watches, such as a dev server you were told [runs on](#commands-left-running), has a dim row: nothing waits for it. |
| Agents | There once the conversation has called one: those that run now, each with its age, and one bar of all calls by the kind of agent. |
| Plans | The plan in hand: its name; how it stands, with the reason and the buttons for that; its phases; its handoff note with `Resume`, or the next step; the handoffs of other plans below them; and once it is verified, how many of the asked items are done and how many checks pass. Below it stand the other plans that wait to land, what is deferred, and the designs that have no plan yet or are done but for some asks. |
| Repo | The branch and how far it stands from its upstream, the checkout's folder with `[ Copy ]` for its whole path, the changes, and when the last fetch was. In the main checkout also the [landed worktrees to remove](worktrees.md#removing-a-worktree) and the branches made by dforge that have not landed. It is read in a trusted workspace only. |

- **What the session waits for** shows with every section folded: Shells then names the command that
  has run longest. So Shells cannot be hidden. One that you stop from the tasks dialog
  leaves within five seconds, and an auto run that waited for it goes on, as a landing does.
- **Colours.** The bar of a usage limit or of the context is green, yellow from 50%, orange from 75%
  and red from 90%, with ▲ before the figure. Every state has its own sign or word as well.
- **The header** names the version of dforge that is loaded. After an update the new one shows once
  the plugins are reloaded.
- **A button that stands can be pressed.** When something of the moment is in its way, as a turn that runs or
  text in the input, the press says what, and on a row of its own what to do next. The card and the command say
  the same in the conversation. What makes no sense for the plan any more has no button.
- **A section that cannot be drawn** says so with the reason, and the others stay.

**Which plan is shown.** The one this session works on: its auto run's, also once that has ended, the
one it builds, or the one it is writing. Else the plan of the branch that is checked out, so in a
worktree its own. You can turn to another at any time: with several open plans `[` and `]` step
through them, those with a handoff note first. A closed plan is no longer shown. For a plan built on another branch or in a worktree
Plans says where, and its phases show in the cockpit of that checkout. With no open plan the
headline is `none`, or `landing` or `waits to land` while a branch does, and under it stands what you
can go on with.

**Files it cannot read.** When a session writes a `plan.md`, a `design.md`, a `verify.md` or a
`deferred.md`, it is told once which lines the cockpit does not read, each with its right form, and
what in the file would keep the branch from landing. Nothing is refused. Plans shows with `×` what it
does not read of a plan's asks, dates, phases and sessions, and while a phase stands there the branch
does not land. Plans that stand in `docs/plans` are counted, not shown: `git mv` them to
`docs/dforge/plans`.
The same note tells a session whose report has a next step that merges its branch while no pull request of it is open.

## In the desktop app

The Code tab of the Claude desktop app has the same sections in the same words, as a pane. It has no
card above the input. It was looked at in the real app on Windows, in the dark and the light theme;
the other systems only the tests have seen.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/pane-desktop-dark.png">
    <img src="images/pane-desktop-light.png" width="860" alt="The Claude desktop app with dforge's pane beside the chat: the context, the plan with its phases and a handoff note with the buttons Copy prompt and Put in input, and the repository.">
  </picture>
  <br>
  <sub>A handoff note in the desktop app. Real program; sample project.</sub>
</p>

**What starts, stops or goes on with an auto run, and what clears a conversation, stays with the
terminal:** `Auto run`, `Go on`, `Stop`, `Run in background`, `Resume` and `Hand off` are not there.
By hand you go on like this:

- **From a note, a next step or a phase left half built:** `Copy prompt` puts the line to send on the
  clipboard. Open a new session in that folder and paste it. `Put in input` puts it into this
  session's input, and you send it.
- **A run:** its row says how it stands and why. `/dforge:cockpit stop` ends it from here too. To
  start one or go on with it, open the folder in Claude Code's terminal and type
  `/dforge:cockpit run`.

A press in the app never clears the conversation: `Merge` or `Plan` sends its prompt into it as it
is, however full it is.

With `Open at start` on `Always` the pane opens when the app's window joins the session, with
`With a plan` when there is one, and not again after you closed it.

## Questions in a dialog

What a message of dforge asks you opens in Claude Code's question dialog, under the message, with the
recommended answer first: pick one, or type your own. It comes as a step of its own because Claude
Code shows what stands before a dialog in the same reply only in short, so you would not see the
findings that the question rests on. A question that the message answers itself, or puts off, opens
none. An auto run opens none, and neither does a conversation that
used no dforge skill. `Ask in a dialog` under [Settings](settings.md#what-dforge-does-by-itself)
turns it off.

## Long waits

An hour without a request costs a session its prompt cache, and the next turn pays for writing the
whole context again. In an interactive session the cockpit does three things about it, also while it
is closed. Each has a [switch](settings.md#what-dforge-does-by-itself).

- **A wake-up.** When the session has been idle for 50 minutes with a command, an agent or other work
  still running, the cockpit sends it a short prompt: look once whether the work moves, say so in one
  line, change nothing. Three in a row at most, until you write or answer. Each costs some tokens,
  about a tenth of what writing the cache again would. There is none in an auto run, while a dialog is
  open, while words stand in the prompt box, or where the cache lasts only five minutes. It cannot
  help a machine that sleeps.
- **A handoff when you are away.** A question you have not answered for 50 minutes makes the session
  [hand off](handoff.md): the dialog closes, the open questions go into a note with their options and
  the recommendation, and a fresh session asks them again. Nothing is decided for you and nothing is
  committed. It comes once, until you write or answer, and only in a conversation that used a dforge
  skill, in the permission modes `auto` and `bypassPermissions`. You can still answer in the old
  session: it then deletes the note and goes on.
- **Two minutes in the foreground.** A Bash or PowerShell call of the main agent that asks for more
  goes out with a limit of two minutes. Claude Code then moves the command to the background, where it
  goes on, and says when it ends. Subagents keep their limits, and so does everyone where
  `CLAUDE_CODE_DISABLE_BACKGROUND_TASKS` is set.

## Commands left running

When a session ends its turn with a handoff, a stopped run or a report, and commands it started still
run, the cockpit holds that end once and gives the session their list. The session stops them, or
names one that has to run on in a line `Stays: <id> — <why>`. **What no line names the cockpit
stops,** and a `dforge:` line says which ran on and which were stopped. A `Stays:` line that names nothing
on the list stops nothing.

A command that runs on is watched and no more: nothing waits for it. To keep a dev server without a
handoff, a `Stays:` line at the end of any other turn does that too. A command that this conversation
or this auto run did not start is never listed and never stopped: another session's, or one you
started yourself.

## While a judge reads

Two rules hold while one of dforge's reviewers works, in every session and with no switch:

- **The files stay.** The session's own editing tools are refused in the whole checkout, but for a
  work's `evidence/` folder, until the reviewer has answered or is gone, 45 minutes at most. A change
  made with a shell command is not caught.
- **Its commands end.** A reviewer's command in the background, or one that asks for more than two
  minutes, is refused. One that reaches its limit is stopped at once.

## What it runs and writes

The cockpit lists and reads files and asks the session for its usage and the repository's status. It
reads after a turn has ended and beside the model's requests, so it never holds the session up.

With no press and no auto run the only programs it starts are

- `git branch --list`, `git for-each-ref`, `git diff --name-only`, `git show` and
  `git worktree list`, for the upstream, the plans on other branches and the worktrees;
- `claude agents --json`, while plans have worktrees or a run was started in the background, and to see whether another session is at work
  on the same plan;
- `git fetch`, once you turn fetching on.

It sends nothing to a server of its own, and there is none. The only files it writes are
[its own](settings.md#what-it-keeps-and-where).
