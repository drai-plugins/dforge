# A check behind the work

For a gate that the plan marks `behind`: too long for a phase, and it finds what the
phase's check cannot. It runs after phases, and nobody waits for it. A push's CI run
is one too.

## Start it

After the phase's commit, in the background, with a limit, as
[commands.md](commands.md) says:

`f=<the work's folder>/evidence/behind-<sha7>.txt; <command> > $f 2>&1; c=$?; echo "exit $c" >> $f; exit $c`

- **On the commit, never on files that change meanwhile.** The plan says how: on CI,
  or in a second checkout that only it uses. That one is made once,
  `git worktree add --detach <folder> <sha7>`, and moved to each new commit with
  `git -C <folder> switch --detach <sha7>`. A check that reads only what no later
  phase touches runs here. With none of the three it is no `behind` gate: Verify
  runs it.
- **One at a time.** While one runs, a phase that ends starts none: the next start
  covers both.

## Go on

Hand off or build the next phase at once; start nothing that waits for it. At a
hand-off name it, `Stays: <its id> — behind <sha7>`, and in the note under "What
still runs": its id, its file and its commit.

## Take its result

The host wakes whichever session is there when it ends. The first that finds it ended
reads the end of the file:

- **`exit 0`:** a line in the plan's Log, `behind <sha7>: green`.
- **Red:** finish the edit in hand, then mend it before this phase is committed, at
  once when the phase builds on what is broken. See the red test fail alone first,
  mend the cause and never the check, and commit that by itself. When it is the
  fault of this phase's half-done files, it is none: it ran on the commit.
- **No `exit` line, and nothing runs:** it was cut off, which is no result. Start it
  on the head.
- **Red twice for the same cause:** what finds it goes into the phase's own check,
  when that stays under a minute.

A push that is due after it is made by the session that found it green, or mended it.

## Verify

Only Verify waits. The gate's row is the run on the last commit that changes more
than documents. While a red one is not mended or one is not read, the gate has not
passed. Then `git worktree remove <folder>`, without force.
