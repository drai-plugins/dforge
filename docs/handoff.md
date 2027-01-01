# Handoffs

A long build runs as a chain of fresh sessions instead of one that fills its context. Each session
ends with a note, `handoff.md` in the plan's folder, and the next one goes on from it.

- [When a session hands off](#when-a-session-hands-off)
- [Go on from a note](#go-on-from-a-note)
- [`Resume`](#resume)
- [`Hand off`](#hand-off)
- [When a press does nothing](#when-a-press-does-nothing)

## When a session hands off

- at a break that the plan's Sessions line names;
- at the end of a phase, once the context is past the
  [handoff budget](settings.md#the-handoff-budget), half of the window until you set one;
- inside a phase only when the context is far past the budget;
- when you stop, or the work waits for something outside the session;
- when a question to you stays open for 50 minutes, see
  [Long waits](cockpit.md#long-waits).

It commits what is done first. A plan has at most one note, and the report takes its place. When the
report is not clean and somebody still works on what it lacks, a note written after it is offered
like any other. Git never sees a note, so it lies on this disk alone.

While a question to you is open there is no line to go on with: a session asks or hands off, never
both.

## Go on from a note

A session that hands off ends its message with a line for the next one:

```text
Continue from D:/work/shop/docs/dforge/work/2026-05-02-0930-export/handoff.md: phase 3, write the CSV writer's test.
```

Open a new session in the same folder, or clear this one, and paste it. The next session checks the
note against the repository, tells you of commits or changes that the note does not know, asks you
what the note has as open questions, and goes on.

**You can also paste it in the main checkout** when the note lies in a worktree of the same repository.
In Claude Code the session goes into that worktree and goes on there, with nothing changed in the folder it
leaves. For a worktree outside `.claude/worktrees` Claude Code asks you first. The cockpit then shows that
plan, and names another session that is at work there. When the worktree is on another branch, the note is of
another repository, or the note is of the main checkout and the session in a worktree, the session changes
nothing and says where the work is. So does one in Codex.

After a crash there may be no note. `Continue <the plan's path>` takes up what the last session left.
Typed in the main checkout, with the path or the name of the plan's folder alone, it goes into the worktree
that builds the plan in the same way, and so does `Build <the plan's path>`.

With the cockpit you need no pasting.

## Resume

*Claude Code's terminal.* One press clears the conversation and sends the note's line. `/resume`
brings the old conversation back, and the note stays on disk.

- **`Resume`** beside a note in Plans or on the card, or `e`.
- **The list.** A new conversation with several notes and no run shows them all, the newest first,
  each with its own `Resume`. `l` opens and closes the list.
- **Beside an [auto run](auto-run.md) that stopped** `Go on` is the way to its end with nobody at the prompt;
  `Resume` builds one session with you.
- **After a finish** there is no note. When the last answer's first next step is one that dforge can
  start, such as `Plan … with dforge:planning.` or `Continue …/plan.md: fix F3`, Plans shows it as
  `next step` with a `Resume` of its own. A line such as `git …` is shown only to copy.
  A step that only goes on with the plan whose note stands there gets no row beside it.
- **Work that lives in a worktree.** A press in the main checkout on a note that names a worktree of this repository,
  or on a next step whose plan is built in one, takes the session in there first, and Plans then shows that plan.
  Nothing changes in the folder it leaves. When the conversation could not be cleared the session goes back.
- **A note that lies in the worktree.** While no session builds the plan there, the main checkout shows that note
  under the plan, with its next step and its `Resume`, beside `Run in background`. It stands in the list too. When the main
  checkout has a note of the same plan, the newer of the two is shown.
- **A press that sends nothing** says why in red under the row, and below that what to do next, until your
  next press or the end of a turn.
- **`/dforge:cockpit resume`** does the same with the cockpit closed. When there are several notes it
  opens the list.

In the desktop app a plugin cannot clear a conversation. There a note has
[`Copy prompt` and `Put in input`](cockpit.md#in-the-desktop-app).

**When another session has the same work.** A press on a note that another session went on from is told
who took it. Pressing again takes it all the same. So is a press that goes into a worktree where another
session is at work: it names that session, and pressing again goes in beside it. A `Continue …` that you
type goes in whatever else is on. When an auto run of that plan is on elsewhere, or another session is at
work on it in this checkout or in the worktree that the line leads to, a `dforge:` line says so, and the
session asks you before it changes a file.

## Hand off

*Claude Code's terminal, while no auto run is on.* Past the handoff budget Context and the card have a
`Hand off` button. `h` and `/dforge:cockpit handoff` do the same, the command at any size of the
context, once something was said in the conversation. One press:

1. The session writes its note. It commits what stands on its own when it builds a plan, stops what it
   left running or names it, and puts an open question into the note.
2. The cockpit checks the note: that it fits this folder, branch and commit, names every uncommitted
   file and the work it belongs to, and has a next step.
3. The conversation is cleared and goes on from the note, as `Resume` does.

Nothing is cleared when the note lacks something, when the session asks you something, when its turn
fails, or when you press Escape, type a prompt or `/dforge:cockpit stop` meanwhile. What the note lacks stays in Context, and
the next press tells the session.

An [auto run](auto-run.md) hands off by itself, and its notes are checked the same way.

## When a press does nothing

A line `dforge: not resumed:` or `dforge: not handed off:` says why, and ends with what to do next. A press
waits for you

- while this session works, a dialog is open, or an agent or a command of its own still runs;
- while the input holds text you have not sent;
- while an auto run is on in this checkout;
- when the note has changed since it was drawn;
- when its plan is closed, or has a clean report or one written after the note;
- when the note belongs to another branch, or to a folder that a press does not go into: one of another
  repository, the main checkout from a worktree, or a worktree that is on another branch, has an auto run on or a
  newer note of the same plan. For a folder the line to paste there comes with it.

When a press had moved the session already and it could not go back, the line says where it stands now.

A prompt that does not go in after the clearing is put in your input.
