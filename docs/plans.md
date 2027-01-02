# Plans

How a piece of work goes from an idea to a report, and which files it leaves in your project.
For what happens between approval and report with nobody at the prompt, see [Auto run](auto-run.md).

- [The steps](#the-steps)
- [The files of a piece of work](#the-files-of-a-piece-of-work)
- [Should Git track them?](#should-git-track-them)
- [Approving a plan](#approving-a-plan)
- [While it is built](#while-it-is-built)
- [A design with several plans](#a-design-with-several-plans)
- [A stop to try the product](#a-stop-to-try-the-product)
- [Phases built at once](#phases-built-at-once)
- [Heavy checks](#heavy-checks)
- [Checks behind the work](#checks-behind-the-work)
- [The report](#the-report)
- [Closing a plan](#closing-a-plan)

## The steps

| Step | Skill | What happens |
|---|---|---|
| Talk it through, when what to build is not settled | `dforge:brainstorming` | The agent reads the code first and says plainly what it thinks. It asks in rounds, with a recommended answer to each question, and shows the ways there are, the smallest one among them. The talk ends with your numbered asks, in chat and in a short `design.md`, or with "not worth building". |
| Plan | `dforge:planning` | One short plan: your asks, the design decisions, questions for you, phases that each end with a check of a minute at most, and for each ask how you will see that it is done. One reviewer reads the plan for missing asks, design, feasibility and checks, and for risk and screens where they apply. Where the work touches security, data, money or a migration, a second one on another model reads it too, without knowing of the first. One judge rules on what they found. You approve once. |
| Mock up | `dforge:ui` | For work with a user interface: a picture of each screen in each state, with the interactions beside it. You approve them with the plan. |
| Build | `dforge:using-dforge` | Phase by phase: a test first where one is cheap, the simplest code that does it, a short check, then one commit with the phase's own files. |
| Verify | `dforge:verifying` | A reviewer who did not build it reads the change against the plan, and a judge rules on the findings. What is Medium or worse is fixed, the rest is listed. The long checks run once. Each screen is driven in the running app and compared with its mockup, a second time by an agent that did not drive it. Then the report. |

Two more skills help on the way: `dforge:debugging` looks for the cause of a fault before it changes
code, and `dforge:handoff` [passes the work on](handoff.md) to a fresh session. Work on a game
starts at `dforge:game-development-studio`, see [Games](games.md).

Where the host has no agents of its own to start, the session reviews its own plan and change, and
the plan and the report say `self-reviewed`.

## The files of a piece of work

Each piece of work has a folder in `docs/dforge/work`, named by its date and time and a short name,
such as `2026-05-02-0930-export`:

| File | What it is |
|---|---|
| `design.md` | What a talk settled. Its `**Status:**` line says how far it is: `not planned`, `planned — plan.md`, `partly planned — 1 of 3 parts`, `done — <date>`, `done but for asks 5, 8`, `built without a plan — <commit>` or `dropped — <why>`. |
| `plan.md` | The plan, and how far its build is. |
| `handoff.md` | The note for the next session. Git never sees it: a `.gitignore` beside it hides both. |
| `verify.md` | The report. |
| `deferred.md` | What an auto run [left to you](auto-run.md#what-a-run-leaves-to-you), and what you put off yourself. |
| `mockups/`, `evidence/` | The approved screens; what reviewers found, the output of long checks, screenshots. |

A plan that stands as a file in `docs/dforge/plans` is read, built and closed there too, with its
files beside it. New work goes into `docs/dforge/work`.

## Should Git track them?

That is yours to choose, and each way has a cost:

- **Git tracks `docs/dforge`:** everyone who can see the repository sees your plans and reports.
  Where Git tracks the folder, closing a plan commits all of it, and the screenshots of a plan with
  screens, megabytes at times, stay in the project's history. `docs/dforge/**/evidence/` in
  `.gitignore` leaves them out and keeps the texts.
- **Git ignores it:** every design, plan and report lies on this disk alone, and
  `git clean -fdX` deletes them all.
- **A repository of its own:** `git init docs/dforge` gives the folder its own history. `git clean`
  passes over it unless `-f` is given twice, and a private remote there helps against a dead disk.
  dforge makes no commits in it, so ask for them in your project's `CLAUDE.md` or `AGENTS.md`.

## Approving a plan

The agent gives you the plan's path and, in short, your asks, the main decisions and the questions.
In Claude Code its question dialog then opens under that message, the
recommended answer first. A plain yes approves the plan, takes the recommended answer to each question, and approves every
command listed under Approvals. Name the ones you want otherwise.

**How the branch lands** is one of the questions of every plan in Git: `merge` into your default
branch on this machine, `pull request`, or `keep`. An auto run does it
[after the report](auto-run.md#after-the-report) without asking again.

**Approvals.** Every step that deletes, overwrites for good, pays or sends something out is a
numbered line in the plan, with the exact command, what it touches and the most it may cost or
delete:

```text
1. `npm run upload:test`, twice: uploads a sample file to the test account; at most 2 uploads
```

- An approved step runs once, unless its line says how often.
- A step with no line is asked about. In an auto run, where nobody is there to ask, it is
  [left to you](auto-run.md#what-a-run-leaves-to-you).
- While an auto run is on, the cockpit counts the uses and refuses a step past its count. Everywhere
  else the count is an instruction to the agent. Keep your host's permission prompts on where a
  mistake would hurt.

**Where, how it lands, and who builds it.** After your yes the agent asks three things, each time and in
every checkout, whatever the plan recommends. The first two come in one dialog:

| Where | What it does |
|---|---|
| `This checkout` | Builds on the branch you are on. |
| `New branch` | Makes a branch here, from the present commit; the option [names it](#the-branchs-name). |
| `New worktree` | The same branch in a second working folder; this one stays free. See [Worktrees](worktrees.md). |
| `Background` | With the cockpit, from the main checkout: a background session builds it in a worktree. |

| Landing | What happens after the report |
|---|---|
| `keep` | Nothing is merged or pushed. |
| `merge` | The branch is merged into its base branch on this machine; nothing is pushed. |
| `pull request` | The branch is pushed and a pull request opened. You merge it. |

**A plan that needs a place says so:** `**Place:** This checkout — the test needs your phone at this desk`
in its head. That answer then comes first, with the reason. You are asked all the same.

**The base branch** is the one you were on: started from `feat/x`, a new branch or worktree lands in
`feat/x`, not in `main`. The options name it. `This checkout` on a branch of your own lands that branch
in your default one. A pull request goes to the default branch where the remote lacks the base branch.

On a branch of your own, `This checkout` with `merge` or `pull request` takes all of its commits along,
also those from before the plan; the dialog says how many. A pull request also carries what your local
base branch has and the remote one lacks. Your own branch is never deleted.

Then it asks who builds it:

| Choice | What it does |
|---|---|
| `Auto run` | Fresh sessions one after another up to the report, with no more questions. Recommended for a plan of more than one session. |
| `This session` | Builds here, with you. |
| `New session` | Builds with you in a clean conversation. |

## Which effort

Plan at `xhigh`, build at `medium`. `/effort` sets it for the session, and an auto run builds at
what is set when it starts. So once the plan is approved, close the question of how to build with
Escape, type `/effort medium`, and press `Auto run` in Plans.

This was measured on one real project with Opus 5.6, each case tried once, so take it as a
hint and not as a law:

| | medium | high | xhigh |
|---|---|---|---|
| **The same plan, written three times:** real faults it found in the code it builds on | 1 | 3 | 14 |
| its cost at list price | $28 | $38 | $49 |
| **The same phase, built three times from one plan:** planted faults caught by its tests, of 15 | 15 | 15 | 15 |
| its cost at list price | $3.78 | $3.98 | $6.57 |

The build was that even because the plan named each rule, case and fault. Where a plan leaves
more open, or you build without one, a higher effort may well pay. The agents that review a
plan and the finished work have an effort of their own, whatever you set.

## While it is built

**Phases.** A phase's heading says `(building from <commit>)` while it is built and `(done)` after.
When a crash or a closed terminal ends a session in between, type `Continue <the plan's path>`: the
next session finds the commits, the uncommitted files and the processes that were left, tells you,
and finishes the phase. For a plan that a worktree builds you can type it in the main checkout too:
the session [goes in there](handoff.md).

**The branch.** The plan's `**Branch:**` line says where it is built. A plan built in your checkout
uses the branch you are on. Only on the default branch, on a detached head, on the branch that dforge
made for other work, or on a branch that another open plan names does the session make a new one and
switch to it. When you rename, merge or delete that branch
yourself, the next session asks what became of it.

<a id="the-branchs-name"></a>**The branch's name** is `<type>/<short-name>`, as `feat/order-export`: the kind of change, as in
[Conventional Commits](https://www.conventionalcommits.org), and the name of the work's folder without
its date. A rule for branch names in your `CLAUDE.md`, `AGENTS.md` or `CONTRIBUTING.md` goes first. A
name that is taken gets `-2`.

**How dforge knows its own branches.** It writes one line into the repository's Git config,
`branch.<name>.dforge`, and `made for this plan` behind the branch in the plan. Only a branch whose
line names the very plan that is closed or removed is ever deleted, and `git branch -d` refuses one
that is not merged. Where the line is missing the branch is built and landed all the same, and stays
until you delete it. Where you allowed only `git branch`, Claude Code asks once more: answer `Yes`, not
"don't ask again", which would allow every `git config`. Branches of older versions,
`dforge/<the folder's name>`, keep their name and work as before.

**One plan at a time in a checkout.** A second start is refused, and names the plan that is in the
way. Build the second in a [worktree](worktrees.md), or finish or close the first. A build already
under way always goes on. Two sessions that start in the same second are not caught, nor is a build
that uses neither the skills nor the cockpit.

**Your own changes.** What you had not committed when a phase starts stays yours: the session notes
the files and asks before it changes one.

## A design with several plans

A design too big for one plan is split into parts. Each part is a plan of its own that is useful
alone. The design's roadmap names each part's asks, the areas it changes, the parts it depends on
and its folder.

- The reviewers and the judge read the whole design once, before its first part is planned.
- A part is planned where you ask for it, see [below](#where-a-plan-stays). It starts once every part it
  depends on has its report, and one that landed in another branch than yours does not count: before that the cockpit starts no auto run of it, and names the part that is missing, and says when it can start, under the
  plan's `Auto run`, before you press it.
- A part that starts before its parent has landed is made from the parent's branch, and lands after
  it.
- Where you want two parts that change the same files built side by side, each reads the other's plan
  again in its first phase and corrects its own by it, with a line in its Log. What you asked for,
  decided and accept by stays yours.
- Before its report a part takes in the base branch, and is reviewed against it. Where Git finds no
  conflict the session still reads each file that both sides changed, for what one made wrong in
  the other: before the review it is mended, after the report it keeps the branch and you are told.
- The last part to land runs the plans' long checks once on the base branch and looks up each ask
  of the design in the parts' reports. The design is then `done`, or `done but for` the asks it
  tells you of.

## Where a plan stays

A plan stays in the checkout you made it in: your main one, or a [worktree of yours](worktrees.md#worktrees-of-your-own). Its report, its
deferred items and the design's roadmap stay beside it, also after its branch has landed. In a worktree the
session copies the design there first when it is missing, and tells you.

- **To move one** to the main checkout, say so. Nothing else moves it.
- **The design in your main checkout does not show** a part that you planned in a worktree as planned; the
  cockpit passes over it all the same when you press `Plan`. The worktree's copy comes over once its branch
  lands in the main checkout.
- **Where Git ignores `docs/dforge/`,** deleting that worktree by hand deletes its plans and reports.

## A stop to try the product

Where later phases depend on what you find when you use the product, a plan can have a phase
`Try it — <what>`. Its stop line says what to try, where, how you see that it works, and the
`feedback.md` your findings go in. Go on when you are done: with no file, or an empty one, nothing
is wrong. What breaks an ask of the plan is fixed in that phase. Anything new becomes a design of
its own, for a later plan.

## Phases built at once

On Claude Code phases are always built one after another. To build at the same time, give each
**plan** its own [worktree](worktrees.md).

On other hosts, Codex among them, planning may propose to build two or three phases at once when
they share no file and need nothing from each other. You approve that with the plan, whose Sessions
line then reads `phases 2-4 in parallel`. The session makes a worktree for each phase under
`.claude/worktrees/`, on a branch called `<the plan's branch>-p2` and so on, starts one agent in each, merges them one by one
with a check after each, and removes the worktrees. Where there is any doubt it builds them in order.

## Heavy checks

Two test suites at once on one machine make each other fail at their time limits. So a check that
the plan marks `heavy`, because it fills the machine or measures time, waits its turn. A small
program, `hooks/heavy.mjs`, holds it back until no earlier heavy command is left, in any session,
project or profile, of Claude Code or of Codex. Then it runs the command in the shell it was typed
in, with its own output and exit code.

- After **15 minutes** of waiting a command runs beside the other and says so. A check that fails
  then is run once more, alone.
- After **45 minutes** of its own a command is ended, with what it started. A program whose own
  parent has ended by then may go on.
- The turns are small files in `~/.darkraise/dforge/heavy`. One whose program was killed counts no
  more.
- It needs Node 18 or newer. Without it a check runs as it is.

## Checks behind the work

Some checks are too slow for the end of a phase, yet what they find is dear to find late: a whole test
suite, a native build, the CI run of a push. A plan marks such a check `behind` and names its phases:

```
- Guards: `bash guards.sh` — budget 420 s, behind phases 4-9, in its own checkout
```

**Nobody waits for it.** It starts after a phase's commit, and the session builds on or hands off at
once. The next session is told what still runs, and the host wakes it at the end.

- **It checks a commit,** on CI or in a second checkout that only it uses, so that work on the next
  phase changes nothing under it.
- **One at a time.** A phase that ends while one runs starts none; the next one covers both.
- **What it finds is mended at once,** by the session that is there when it ends: as a commit of its
  own, before that session commits its phase.
- **Nothing counts by default.** One that was cut off has no result and starts again. The report needs
  a good one of the last commit, and only for that does a session wait.

The second checkout stands under `git worktree list` until the report is written.

## The report

`verify.md` has a row for each item you asked for, and the agent's message tells you the same:

| Result | What it means |
|---|---|
| done and checked | There is evidence: a test, a command and its result, or a screenshot. |
| not verified | It is built, but something kept it from being checked. The row says what, and what you can try. |
| gap | Something you asked for is missing. The row says what closing it takes. |

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/report-terminal-dark.png">
    <img src="images/report-terminal-light.png" width="860" alt="The end of an auto run in Claude Code: a table of five asks, four done and checked and one not verified, then the next step for you; the cockpit beside it says finished, branch kept, and has the buttons Merge, Pull request and Deferred.">
  </picture>
  <br>
  <sub>The end of an auto run. Real program; sample project, made-up account and answers.</sub>
</p>

Below that stand the plan's long checks with their results, the screens beside their mockups, the
review with every finding that was not fixed, and at most three next steps, each with the prompt that
starts it. A report after an auto run opens with the choices that were made for you.

**While something in it is open**, a row, a check that failed or one that CI still runs, the plan goes
on by a line that names the step, such as
`Continue docs/dforge/work/2026-05-02-0930-export/plan.md: fix F3`. The session does that one step,
has a fix judged, and brings the same report up to date. With the cockpit `Resume` sends the line
when it is the first next step, and Plans shows one for what is open.

## Closing a plan

A plan is closed by a clean report, one with every ask done and checked and every long check passed.
One whose branch is to land stays open until it has landed. You can also close it yourself: accept
the report as it is, or give the plan up, and the session writes a `**Closed:**` line with the
reason. Only you do that.

Let dforge land the branch, by a [press or a prompt](worktrees.md#landing-a-branch). A bare
`git merge` and `git worktree remove` lose the plan's files where Git ignores them.
