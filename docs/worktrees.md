# Worktrees

A Git worktree is a second working folder of the same repository, on a branch of its own. Build a
plan in one and your checkout stays yours, or build several plans side by side.

- [Build a plan in a worktree](#build-a-plan-in-a-worktree)
- [Ignored files: `.worktreeinclude`](#ignored-files-worktreeinclude)
- [In the background](#in-the-background)
- [Landing a branch](#landing-a-branch)
- [Removing a worktree](#removing-a-worktree)
- [When something goes wrong](#when-something-goes-wrong)

## Build a plan in a worktree

Once a plan is approved the session asks [where to build it and how it lands](plans.md), in a worktree
of your own too. It recommends another folder when you have uncommitted changes, and offers only that or
`Not now` when another plan is being built here. On `New worktree` the session

1. makes `.claude/worktrees/<the folder's name>` on a [new branch](plans.md#the-branchs-name) such as
   `feat/order-export`;
2. copies the plan there. That copy is the live one from then on, and the one in your main checkout
   only says where it is;
3. installs the project, copies the [ignored files it needs](#ignored-files-worktreeinclude), and
   gives it ports and a database of its own where the project has them.

Your uncommitted changes stay behind.

**With the cockpit** this session then moves into the worktree and asks there how to build the plan.
You open nothing. The same goes for `Auto run` and `New session` on a plan that only a worktree has: the
session moves in first, then starts. **Without it** you get the line to start there:

```text
cd '<the worktree>'; claude 'Ask how <the plan> is built (dforge:planning §5).'
```

It works in PowerShell and in bash. A session under a profile of its own (`CLAUDE_CONFIG_DIR`) sets
that in the line, because a plain `claude` opens your default profile, with another account.

A plan belongs to one place, and [stays where you made it](plans.md#where-a-plan-stays). A copy of it in another checkout is not taken for a second build. A
session in the main checkout that you tell to go on with it [goes into the worktree](handoff.md); any other
builds nothing and says which branch and folder the plan belongs to.

### Worktrees of your own

One that you made, wherever it stands, keeps the plans made in it, and dforge neither offers to remove
it nor starts a background session in it. Claude Code puts its own under `.claude/worktrees/` too, with
names such as `nice-bhaskara-95d3f8`. There dforge takes for its own only a folder whose name begins with
a date, as `2026-12-10-1000-order-export`, or that has the plan of its name in it.

## Ignored files: `.worktreeinclude`

A new worktree has only what Git tracks. Files that Git ignores, such as `.env`, are missing, and a
build may fail without them. dforge copies

- the ignored files that the plan names, and
- those that a file `.worktreeinclude` at the root of the repository lists.

`.worktreeinclude` has the form of a `.gitignore`, one pattern a line. Only files that match and that
Git ignores are copied:

```text
.env
.env.local
config/local.json
```

Claude Code uses the same file for the worktrees it makes itself. The copies are made once: a change
in your checkout's `.env` does not reach the worktree.

## In the background

*Claude Code with the cockpit.* In your main checkout the question where to build also offers
`Background`. The session makes the worktree, and when its turn ends the cockpit starts a Claude Code
background session there. That session builds the plan as an [auto run](auto-run.md) up to its report,
and then its branch [lands as the plan says](auto-run.md#after-the-report). It goes on when you close
the terminal.

- **It has started once its run has begun.** The cockpit waits up to 5 seconds for the run's own record. Until
  that is there you read that the session is there and its run has not begun yet. Where the run is
  refused, because another plan is being built or another session is at work in that worktree for
  one, you read that and why, also where the plan was closed right then.
- **Your session tells you how it goes,** with the cockpit closed too: when a run did not start, and why, has not begun after a
  minute, waits at a prompt for a minute, waits for a limit, stops, has landed, or is finished and
  its branch stays with you. Each is one line in the transcript with the way on, and a notification,
  and no turn of Claude's. Where a part of a design has landed, the line also names each other part that can start
  now, with what to type for it. If you closed the session that started the run, another one open in the
  main checkout tells you two minutes later. A run that you go on with in a terminal of its worktree
  is told there alone.
- **Several at once.** Each plan has its own worktree and its own run. They share the usage limits of
  one account.
- **Watch them** in [Sub-Sessions](cockpit.md#the-sections) in the cockpit, or with `claude agents`.
- **Look in, or answer** with `claude attach <id>`. There `a` goes on after a stop.
- **Permissions.** The run works in the permission mode of the session that planned it, or in
  `manual` where that one cannot build (`default`, `plan`, `dontAsk`). In `manual` it waits at each
  prompt until you answer in `claude attach`.
- **When its session is gone,** Plans says `▲ no session builds it  [ Run in background ]`. The
  button starts it again, and so does `/dforge:cockpit run <plan>` typed in the main checkout. A plan
  that has its report gets no session: it waits [to land](#landing-a-branch). When the last session left
  a handoff note there, its [`Resume`](handoff.md#resume) stands below and goes on in this terminal.
- **Where the cockpit cannot start one** (no terminal, a background session itself, a session already
  there, a list of sessions that cannot be read), you get the line to run yourself.
- **When a start gives no answer in 30 seconds** and no session is found there, nobody knows whether
  it started. You get no line then, because a second session could come of it.
- **With a profile of its own** (`CLAUDE_CONFIG_DIR`) the session starts under that profile, and
  `claude agents`, `claude attach` and `claude stop` need it too.
- **With dforge from a folder** (`claude --plugin-dir`) the session loads it from the same folder.

`claude rm` is yours to use, and so is `claude stop`, but for a background session in a worktree that
you [remove](#removing-a-worktree).

## Landing a branch

After a report you choose a merge, a pull request, or leaving the branch as it is. An auto run lands
it by the answer you gave with the plan, see [After the report](auto-run.md#after-the-report).

**Where it lands.** In its base branch, the one it was made from, and in the checkout that has that branch
out: your main checkout, or a worktree of yours. Started from a worktree on `feat/x`, a plan lands there, and
`main` does not move. A part stacked on another plan's branch lands where that plan does. The session goes to
that checkout by itself.

Claude Code lets a session that stands in one worktree run no Git command in another. So a plan that lands in a
worktree of yours is brought up to date in its own worktree first and merged in yours after it. An auto run does both by itself.
When your branch has moved since, a press of `Merge` does the first, and says to press `Merge` once more.
A pull request goes out from the plan's worktree and changes nothing in yours. A plan built on your own
branch in a worktree looks open there after the merge, until you run the `git merge --ff-only` that the last message gives you.

**With the cockpit** Plans shows `Land it  [ Merge ]  [ Pull request ]`, in the plan's worktree, in the
checkout it lands in and in the main one. A press is your word on the report as it stands.

- `Merge` merges the branch into its base branch on this machine. Nothing is pushed.
- `Pull request` pushes the branch and opens the request with `gh`. Its text also says what the plan
  leaves open. Where `gh` cannot, you get the link that the push printed. Commits of your base
  branch that the remote lacks are pushed along with it: Plans names them first. Where the remote has no such
  branch, the request goes to the default one.
- `It is merged` stands beside either. Press it after you merged the request on the remote: the
  session goes to the checkout that has the request's branch out, pulls and closes the plan. When you closed the request without a merge, take the plan's
  `**Pull request:**` line out, and in a worktree give the plan's copy its `**Worktree:**` line back:
  then `Merge` and `Pull request` are there again. So they are when a landing broke off half way, with the
  reason beside them.

From the press to the end of that turn the plan's row says `landing · merge into main` with a `Stop`. The
merge moves the plan's files aside for a while: then the landing has a row of its own, with its `Stop`,
and with no other plan open the card's head says `landing`. When the turn ends with nothing landed the
buttons are back; a branch that landed has its own row for a day. Where it was a part of a design, a line in
the transcript names each other part that can start now, with what to type for it.

Before it lands anything the session looks at the branch, and asks you about what Plans has not told you,
such as code committed after the report.

A press is refused, with the reason and the next step under the buttons,

- while this session works, holds text you have not sent, or runs an auto run;
- while no checkout has the base branch out, or the one that has it has a build in hand (finish or close it
  first) or uncommitted
  changes in tracked files, but for the lines that dforge itself wrote into a plan and your answers to it.
  Of a changed plan you read the first line that holds the landing;
- while another session lands a plan into the same checkout. Press again to land all the same.
  A session that has not been heard of for ten minutes is taken for gone, and the next one is told to
  look first for a landing half done;
- once, when you wrote into that checkout's copy of the plan while the worktree built it. The
  landing takes that copy away, so Plans names your words first.

The first two reasons go by themselves, within half a minute after they no longer hold.

The conversation is cleared first only when its context is over 75% of the
[handoff budget](settings.md#the-handoff-budget).

**Without the cockpit** the report ends with a line to paste, `cd '<the checkout it lands in>'; claude
'Close …'`. A session in a worktree never merges from there.

`Leave`, in the cockpit's Repo section, takes this session from a worktree back to the main checkout.
That ends no plan. To leave a finished plan's branch as it is, type this in the checkout it lands in:
`Close <the plan's absolute path in the worktree>: leave the branch.`

## Removing a worktree

Remove a worktree through dforge. `git worktree remove` by hand takes files that Git ignores with it,
your handoff note among them, and says nothing.

In the main checkout the cockpit's Repo section lists each worktree of a landed plan with `[ Remove ]`,
within ten seconds of its landing, there or in a [worktree of your own](#worktrees-of-your-own).
The **first press removes nothing.** It shows what would go:

- untracked files with their sizes, and changed files;
- dforge's own files there that the checkout it landed in lacks or has in an older form;
- each other Git repository and each other worktree inside it;
- ignored files with their size, and apart from them what a build makes again, such as
  `node_modules` and `dist`;
- its background sessions, and its branch.

Of each sort twenty are named at most. A repository inside a folder that Git ignores is **not**
looked for.

The **second press**, `Remove`, or `Force remove` when untracked or changed files, a repository or
another worktree would go, reads it all again and removes nothing if anything has changed. Then the
cockpit stops the background sessions there, and the one that built the plan wherever it stands now,
and removes the folder. `Keep it` and Escape take the
first press back.

- **The branch goes too** when Git says that its base branch or your default one, here or on the remote
  as last fetched, has its commits. Else it stays, also after a squash merge, and you get the command to
  delete it.
- **When a session or a program still stands in the folder,** Repo says so and removes nothing.
  On Windows a session that was started there holds it to its end, also after `Leave`: the first press
  says so, and you remove it from a new session. On
  Linux and macOS a terminal standing in it is not seen. There nothing is removed when the sessions
  cannot be listed.
- **On Windows** Git leaves junctions, such as those that `pnpm` makes, with the folders around them.
  The cockpit takes these away, and nothing that a link leads to.
- **When a file stays,** because a program still uses it, Repo names the folder for you to delete.
- **When it was cut off,** as by a closed terminal, it is offered again a minute or two later. So is a
  landed worktree whose folder you deleted by hand: `Remove` then has Git forget it.
- **When dforge was loaded anew in the middle,** as by an update, the row says `removing…` for up to ten
  minutes more, in case Git is still at it. Then it has `Remove` back, and that press only looks again.

## When something goes wrong

### `Filename too long`

On Windows, `.claude/worktrees/<date-time-name>/` adds some 45 characters to every path. In a
repository with long paths Git may stop with `Filename too long`. The branch it made is still there,
so the same command fails again. In your main checkout:

```text
git branch -d <the branch's name>
git config core.longpaths true
```

Then ask for the worktree again. The setting holds for this repository and all its worktrees. Some
programs on Windows still fail on such paths, whatever Git does.

### The branch stays after Remove

`Remove` deletes the branch only when Git's config has it on record for that very plan. When the record
could not be written, or two branches have it, the folder goes and the branch stays. Once you know that
its work has landed, type `git branch -d <the branch's name>`.

### A `feat/…` branch of dforge's is taken for yours

This can happen where the record cannot be seen: in a clone where Git ignores the plans, or in dforge
1.3.0 and older, in Codex or on a colleague's machine. Nothing is deleted then, but a second build of the
same plan could start. Update dforge there, and look at `git branch` before you start a plan again.

### The worktree or its branch is gone

Plans says `its worktree is gone`. Type `Continue <the plan's path>` in the main checkout: the
session looks at what is left and asks you before it changes anything.
