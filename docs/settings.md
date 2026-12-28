# Settings

*For Claude Code: Codex has no cockpit and no settings page.* `/dforge:cockpit settings` opens them.
They hold in every session, project and Claude profile of yours, and in the sessions that are open
too.

Installed dforge before from another marketplace? End its sessions and uninstall it first, because
two cockpits get in each other's way. Your settings come over by themselves at the next start.

- [What you can choose](#what-you-can-choose)
- [The handoff budget](#the-handoff-budget)
- [What dforge does by itself](#what-dforge-does-by-itself)
- [What it keeps, and where](#what-it-keeps-and-where)

## What you can choose

| Setting | What it does |
|---|---|
| Cards shown | Hides a section. Shells always stands, because nothing else would say what the session waits for. What you hide is not on the card above the input either, but for the plan. |
| Usage limits | Shows or hides them in Account. |
| Handoff budget | See [below](#the-handoff-budget). `-` and `+` move it by 25k tokens; `/dforge:cockpit budget 310k` sets it to the token. |
| Open at start | `Always` (the default), `With a plan` or `Never`. |
| Icons | Picture icons; those of a Nerd Font, which you install yourself and choose as the font of your terminal; or plain shapes. |
| Automatic | [What dforge does by itself](#what-dforge-does-by-itself). |
| Reset options | Asks first, then puts all of them back. |

## The handoff budget

The budget is a number of tokens, 50k to 1M. Past it a session hands its work to a fresh one, at the
end of its phase. Until you set one it is half of the context window, and `/dforge:cockpit budget half`
goes back to that. A percentage that you set in an older dforge holds until you change it.

It is what you set, wherever Claude Code compacts the conversation. **Where a compaction comes before
the budget that you set, the session goes on through it and is not handed off,** not at the breaks of
the plan's sessions either: so an auto run stays in one session. Settings says so under the budget.
For fresh sessions instead, set a budget below that point, or turn auto-compact off. While you have
set none, the plan's breaks hold there.

In a window smaller than the budget a session is told at 90% of the window, before it is full.

- **At the budget** a session that builds or verifies a plan is told to finish what is in hand, commit
  and [hand off](handoff.md). One on no plan is told to say that a handoff is due.
- **Ten percent of the window later** a build is told to stop inside its phase.
- **At a phase's end** it is told to hand off when one more phase like the plan's largest would pass
  the budget.
- **After a compaction** it is told which files to read again.

## What dforge does by itself

The page `Automatic` lists everything dforge does without a press of yours, with when it does it and
when it last did it in this project. Half of the rows have a switch, on by default but for the fetch.
This is what happens when you turn one off:

| Switch | Turned off |
|---|---|
| Hand off at the budget | No session on a plan is told to at the budget. An auto run goes on in one session until the next line, or until its context is full. |
| Hand off by the budget and 10% | It is not told to stop inside a phase. |
| Offer a handoff without a plan | A session on no plan hears nothing, and Context has no `Hand off`. |
| Keep the cache warm | No [wake-up](cockpit.md#long-waits) while work runs in the background. |
| Ask in a dialog | A question stands in the message's text alone, and you type the answer. On, it opens in Claude Code's dialog in every project with a `docs/dforge/` folder, also when no dforge skill ran or you asked for plain text: the text then stands above the dialog. |
| Hand off when you are away | A question stands until you answer it. |
| Carry on by itself | An auto run stops at a usage limit, an API error or a full context, and waits for `Go on`. One that waits already stops for good, and says so. |
| Defer what only you can do | An auto run stops at the first step that only you can settle, and names it. |
| Land as agreed in the plan | The branch is kept after a run. `Merge` and `Pull request` work as ever. |
| Hold a command to 2 minutes | A command of the main agent runs in the foreground as long as it asks to. A reviewer's is held all the same. |
| Keep AI lines out of commits | A commit or a pull request may name an AI or link a session. On, dforge asks Claude for no such line, and a command that would write one is sent back, an agent's too. |
| Fetch from the remote | Off by default. Turned on it runs `git fetch --quiet` at once, and then whenever the last fetch is 15 minutes old, while Repo is shown and unfolded and no turn and no auto run is on. It never asks for a password. A failure shows in Repo with Git's own words. |

The page names the first two by their size in tokens, such as `Hand off at 500k`. The rows under
Safety say `always` and have no switch: they guard your work, or tell you something. Among them are
that nothing is pushed in an auto run and that no file is edited while a reviewer reads.

## What it keeps, and where

| File | What stands in it |
|---|---|
| `~/.darkraise/dforge/settings.json` | Your settings. |
| `~/.darkraise/dforge/landings` | One file a plan: how its branch lands, the [steps you approved](plans.md#approving-a-plan), commands included, with how often each was used, and how the landing went. |
| `~/.darkraise/dforge/claims` | Who went on from a note, for thirty days, and who lands a plan at the moment. |
| `~/.darkraise/dforge/heavy` | The turns of [heavy checks](plans.md#heavy-checks). |
| `.dforge/runs/<checkout>.json` | The [auto run](auto-run.md) of one checkout and the runs set aside there. `<checkout>.last.json` beside it is the same as of its last change. |
| `.dforge/background.json` | The [runs in the background](worktrees.md#in-the-background) that were started here, and what you were last told of each. |
| `.dforge/cockpit.json` | The plan you picked in each checkout, how much context each built phase took, when the remote was last fetched, and when dforge last did each thing of the page `Automatic`. |

`.dforge/` stands in the project's main checkout, and a `.gitignore` in it hides it from Git. Every
worktree, every Claude profile and Codex look there, so none of them starts a run beside one that is
on. Where `.dforge/` is a link, nothing is written there and no run starts.

**You can delete `.dforge/`** while no run is on, stopped or set aside there; `git clean -fdx` does it
too. A stopped run is lost with it, and so is its list of the files that are yours.

**A file that a power cut left cut short** is not taken for an empty one. A `dforge:` line names it.
Until it is written anew the session keeps the settings it has, a run shows as its `.last.json` has
it, and each approved step counts as used. Your next press that changes such a file writes it anew,
and what stood in it stays beside it as `<file>.broken-<when>-<session>`, which you can delete.
