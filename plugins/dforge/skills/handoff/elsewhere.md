# A note that lies in another folder

For a session whose prompt names a note in another folder than its own. It holds over
the `**Resume:**` line of an older note, which sends every such session away.

## Go in

When all of this holds:

- The owner's own prompt names the note, and this is no auto run.
- The folder of its `**Where:**` line stands in this repository's `git worktree list`,
  and not as its first, the main checkout.
- That list has it on the branch that the `**Branch:**` line of the plan there names,
  else on the note's.

Then, and only by the host's own way to move a session into a worktree:

1. Take your shell back to the folder that this session was opened in. From the
   worktree itself the host refuses the entry, and from a folder below it leaving
   ends there later.
2. In a worktree already: leave it first, and keep it.
3. Enter the note's. A shell's `cd` moves no session: git, edits and the cockpit
   would stay with the folder you came from.
4. Say in one line where you stand now, and begin again at 1 of "Resume" there.

In the folder you leave switch, stash and change nothing. A question of the host's
before it lets you in is the owner's to answer.

## Else stop

Change nothing anywhere. Say where the work is and why you do not go in, and give the
folder and the line to paste there. So:

- a folder of another repository;
- a worktree that is on another branch now: name both branches;
- a note of the main checkout while you stand in a worktree;
- an auto run;
- a host that has no such way, or that refuses: try no second one.
