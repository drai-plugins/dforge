# Auto run

An auto run builds an approved plan in one fresh session after another, up to the report, with
nobody at the prompt. This page is about Claude Code's terminal. In Codex a run is one long session:
[Codex](codex.md#auto-run-in-codex).

- [Before you start one](#before-you-start-one)
- [Start, stop and go on](#start-stop-and-go-on)
- [What it may do without you](#what-it-may-do-without-you)
- [What stops it](#what-stops-it)
- [What a run leaves to you](#what-a-run-leaves-to-you)
- [After the report](#after-the-report)

## Before you start one

- **Leave the checkout alone while it runs.** A file you change there can go into its commits, or stop
  it. To go on working, build the plan in a [worktree](worktrees.md).
- **Choose the permission mode.** A run works in the mode you are in, and waits for you at each
  prompt. To leave it alone use `auto`, or allow the commands it needs beforehand. `default` and
  `acceptEdits` ask even when a session reads dforge's own skill files, unless a rule such as
  `Read(~/.claude/plugins/cache/drai-plugins/**)` allows it. Under `bypassPermissions` no prompt stops
  a deletion, only a deny rule of your settings does.
- **Keep the terminal open and the computer awake.** Only a run in the
  [background](worktrees.md#in-the-background) goes on without the terminal.
- **Make a stop ring.** Few terminals show a notification by themselves. In Windows Terminal and most
  others set `Local notifications` in `/config` to `Terminal bell`. For your phone turn on Remote
  Control and `Push when actions required`.
- **It costs tokens.** Every session reads the plan and the code it needs anew, and the reviewers at
  the end come on top. A run can use much of your limits.

## Start, stop and go on

| To | Do this |
|---|---|
| Start | Pick `Auto run` in the question after your approval, press `Auto run` in Plans, or type `/dforge:cockpit run`, with a plan's path for another plan than the one on show. The last two ask first, and name the plan, the branch, the permission mode, your uncommitted changes and how the branch lands. |
| Stop after this turn | `Stop` (`x`), or `/cockpit stop` while it works. No further session starts, and the turn in hand ends by itself. |
| Stop at once | Escape. Plans says `stopped by you`, as after `Stop`, and `Go on` takes the run up again. |
| Go on | `Go on` (`a`), or `/dforge:cockpit run`. In the same conversation when it is still open, else in a fresh one. |
| Forget a stopped run | `Dismiss` (`d`), or `/dforge:cockpit stop` once more. What it built stays. |

**It clears your current conversation first;** `/resume` brings that back. From `Start` until the run
is there its row says `starting…`; when that takes more than ten seconds, a line says what it waits for.

As a run starts, one line in the transcript says how its branch lands or what already keeps it from
landing, which approved steps it may take, on which model it builds, and how much of the 7-day limit
is used.

- **One run at a time in a checkout,** whichever profile started it. Plans in two worktrees can each
  have one.
- **When another session is at work in this checkout,** the first press starts nothing and names that
  session. Press again within ten minutes to run beside it. Only sessions of the same profile are seen.
- **When this checkout holds the stopped run of another plan,** the cockpit asks: `Set it aside`
  starts the new run and keeps the old one until you pick `Auto run` for its plan again; `Go on with it
  first` starts the new one once the old one finishes; `Not now` starts nothing.
- **Picked in plan mode or `dontAsk`,** a run waits until the mode allows one. A prompt you type
  cancels it.
- **You can type in a run's session.** That never stops it. It answers you and waits, until you type
  `go on` or press `Go on`.
- **A part of a design** gets no first run before every part it depends on has its report: in this
  checkout, in the main one, or in the worktree that the part's plan names.
- **A plan with a phase left half built** gets no first run. `Continue <plan>` takes that phase up first.
- **A plan with a phase heading that cannot be read** gets none either: the refusal shows the heading and the
  form to write.
- **After a crash** `Go on` names every uncommitted file it does not know and asks whose they are:
  `The run's work` hands them to the next session, `Mine` leaves them alone.

Plans, the card above the input or the line under it says what the run is doing. A notification says
when it stops, finishes, or has waited on you for a minute. Of a run in the background the session
that started it [says so too](worktrees.md#in-the-background).

## What it may do without you

**It asks nothing.** Where a choice is yours it takes the option it would recommend and writes it in the
plan's log. The report opens with every such choice, why, and what it affected.

**It leaves your files alone:** those you had changed before the run, and those with uncommitted changes
you make while it is stopped. Once you commit or stash a file of yours, `Go on` lets the run change it.

**It does not push, merge or release.** The branch lands [after the report](#after-the-report), as you
said with the plan. In a run the cockpit refuses `git push`, `gh pr create`, `gh pr merge`,
`gh release create` and `npm publish`, in whatever permission mode, unless you
[approved](plans.md#approving-a-plan) that command in the plan. A `--dry-run` goes through. **This is no
lock:** the cockpit reads the command that is typed, not what a script of yours does. To have the run's
session push something for you, stop the run first. A `Close …` that you type into it may push and merge
until your next prompt.

The cockpit never changes your permission mode and never answers a permission prompt for you.

## What stops it

A run has no limit on its number of sessions. It stops

- **when everything left needs you:** every phase left waits for something [only you can
  settle](#what-a-run-leaves-to-you), or it reaches a step that the plan marks `- Stop:`;
- **when you stop it,** press Escape, clear the conversation or close the terminal;
- **when it makes no progress:** a handoff with nothing new, two sessions in a row that finish no phase,
  one phase that fills three sessions, a note that lacks something twice, or three sessions of
  verifying without a report;
- **when it stands in the wrong place:** its session left the checkout, the checkout is on another
  branch than the plan names, or it has committed on the default branch of a plan that names none;
- **at an error that no waiting mends:** a login that has run out, a bill, an account on hold, a model
  that is not there, or a turn that the model refuses;
- **at a spend limit;**
- **when the cockpit cannot take the next step,** because the disk refuses to write or nothing has moved
  for some minutes.

What it waits out by itself:

- **A 5-hour or 7-day usage limit.** It goes on at the reset, in a fresh session, unless you typed in
  its session meanwhile, went on with the plan in another session, or the plan's text has changed. Then
  it stays stopped and tells you. Claude Code's own "continue automatically" does not go on in the old
  session, where the run's rules no longer hold, nor after you stopped or dismissed the run; it says
  there that it did not run. Once you have typed in that session it is yours, and it does go on.
- **Other API errors.** It tries again after 1, 5, 15 and 30 minutes and then once an hour. Nearly seven
  hours of nothing but errors stop it.
- **A full context.** It goes on once in a fresh session. A second in a row stops it.
- **A command in the background.** It waits for it 50 minutes at most and then asks the session once.
  Between two sessions and after the report, a server you started there yourself holds it 20 minutes at
  most.

At every stop its row says why and how to go on. A run that no notification could reach you about says
how the next one can.

## What a run leaves to you

What only you can settle a run writes into the plan's `deferred.md`, one numbered item each: a step to
approve, a key or an account, a check on a phone, a change to a file of yours, a push or a release, an
ask that is not done. It builds on with every phase that does not need the item. The report names the
item of each row that is not done.

**Approved steps.** A step that deletes, overwrites for good, pays or sends something out runs only when
a line of the plan's Approvals [approves exactly that command](plans.md#approving-a-plan).

- The cockpit counts the use before the command starts and refuses it past its count. One that was cut
  off counts as used.
- A step without a line, a rejected one, and one that differs from its line do not run. They are left to
  you. Other spaces, quotes round a plain word, `./` before a path or the flags of `rm` in another order
  make no difference.
- Where a tool does the step, its line can hold the amount with its field, `count: 1`. A call with another
  amount is another step.
- Your answers count as you gave them. A run that changes one approves nothing. In a plan that somebody
  else gave you they count as they stand when a run of it first starts, and the line at its start names
  them: read it.
- When the file with the counts is lost, each step counts as used, and a `dforge:` line says so. A higher
  count on its line, from `once` to `twice`, allows a step again.

**The list.** Plans counts what is deferred: `3 deferred items in 2 plans  [ Show ]`. The button, `f` or
`/dforge:cockpit deferred` opens the list, with the items of every plan here, in the worktrees and on
branches that have not landed. Pick items with Enter or a click. `Plan them` sends one prompt that plans
the picked ones as one small plan. A picked item says why it is left and what closes it; over the whole
window each does. For `your check` and `approval` it also has the line to say, which settles it without a
plan. Once you approve that plan they are off the list; give it up and they
are back.

- Items of a branch that was kept are planned by themselves, on that branch. The new plan then decides how
  the whole branch lands.
- Items of a plan that stays in a worktree of yours are planned there, by themselves too.
- To end an item by hand, write `- State: dropped — <why>` under it.
- A `docs/dforge/deferred.md` that you keep by hand is on the list too.

A `design.md` that no plan was made of yet shows in Plans as well, with a `Plan` button.

## After the report

The plan's `**Lands by:**` line has the answer you gave to `Landing` before the build. After the report the cockpit
sends the prompt that does it, before you have read the report:

| Answer | What happens |
|---|---|
| `merge` | The branch is merged into its base branch, the one it was made from, on this machine. Nothing is pushed. |
| `pull request` | The branch is pushed and a pull request opened. Merging it is yours: press `[ It is merged ]` afterwards. |
| `keep` | Nothing. To look first, choose this; `[ Merge ]` and `[ Pull request ]` stand in its row in Plans for a day, or until you dismiss it. |

Once a part of a design has landed, the line that says so names each other part that can start now, with what
to type for it.

**The branch is kept,** and Plans says why, unless all of this holds:

- Every ask is done and every phase is built. A check that only you can make does not hold the branch, once
  a judge has confirmed that it is one.
- Every long check of the plan has passed, by a result that says so and no more. One that runs on CI holds a
  merge, and not a pull request.
- Somebody other than its builder has read the change, every finding that had to be fixed is fixed, and no
  code was committed after that.
- The report covers the branch's last commit, and your asks and answers stand as you gave them.
- The plan names the branch that dforge made its own from, and no other plan you approved is still to be built on it.
- Its commits hold no change of yours that was uncommitted as the run began, and nothing that the run made is
  left uncommitted.
- For a pull request: the base branch has no commits that the remote lacks, because the push would take
  them along.

When the base branch has moved, the session merges it into the plan's branch first, runs the checks again
and brings the report up to date. The cockpit waits up to 45 minutes for another landing, or for text you
have not sent.

**Into a worktree of yours** the landing takes two prompts for a merge, because Claude Code lets a session that
stands in one worktree run no Git command in another. The first brings the branch up to date in the plan's own
worktree, the second merges it in yours. A pull request goes out from the plan's worktree: yours is left
as it is, and need not be free.

**The checkout it lands in is busy** when a plan was built in a worktree and that checkout, the main one or
a worktree of yours, has uncommitted changes, another branch out or a build in hand.
What dforge wrote into a plan you had committed, your answers among it, does not count as a change.
The landing then waits, for a day at most: you get one notice, Plans says what it waits for, and the branch
lands by itself once that is over. The session has to stay open. Where another plan is to follow the run,
the landing ends at once and the branch is kept, so that the next plan can start.

A branch that was kept still has `Land it  [ Merge ]  [ Pull request ]` in Plans, but after a check that
failed; see [Landing a branch](worktrees.md#landing-a-branch). Where a session can mend what is missing, the
prompt for it stands there too.

**To end a landing** that goes on, press `Stop` or Escape, type `/cockpit stop`, or say no at its permission
prompt. The branch is kept. `/dforge:cockpit stop` typed in the session that lands is heard only when its turn
is over, and by then it may have landed. The same holds for a prompt you type meanwhile.
