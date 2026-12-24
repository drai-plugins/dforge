# Security

## Report a problem

Please do not open a public issue. On GitHub open this repository's **Security** tab and
choose **Report a vulnerability**. Say which version of dforge, which app and system, what
an attacker can do, and how to see it.

You get an answer within a week. A fix goes out as a new version, and the advisory names
you unless you ask otherwise. Only the newest version gets fixes.

## What dforge does by itself

dforge runs on your machine with your rights, in the permission mode of your session. Its
skills are words to a model. These parts act:

**The cockpit, on Claude Code**

- In an auto run that you started it clears the conversation and starts the next session.
  For a plan that you send to a worktree it starts a background session.
- After a run's report it lands the plan's branch the way you chose with the plan: a merge
  into the default branch on this machine, or a push of that branch with a pull request. It
  never pushes the default branch.
- It speaks to a session that has waited for 50 minutes: with work still running it asks
  whether that moves, and with a question to you open it can have the session hand off.
- When a session ends its work, it stops the commands that this session started and left
  running, but for those the session says must stay.
- When you press `Remove`, it removes the worktree of a landed plan, its background sessions
  and its branch.
- It fetches from your Git remote only once you turn that on. It sends nothing to a server
  of its own, and there is none.

**In Codex,** hooks keep an auto run going that you started. They run only once you have
trusted them there, and they land nothing.

**`hooks/heavy.mjs`,** a small program that a session starts, runs the one command it is
given and ends it, with what it started, when its time is over. A program whose own parent
has ended by then may go on.

dforge keeps its files in `~/.darkraise/dforge` and in the project's `.dforge/`. It asks for
no key or password, and keeps none.

## What holds, and what is only words

While an auto run is on, the cockpit refuses:

- a step of the plan's Approvals that you rejected, that is used up, or that is typed
  otherwise;
- `git push`, `gh pr create`, `gh pr merge`, `gh release create` and `npm publish`, unless
  the Approvals name the command.

It reads the command as it is typed, not what a script does. In any session it also refuses
the editing tools while a judge reads the files.

Every other rule, such as to delete or pay for nothing that you did not approve, is an
instruction to the model. Claude Code's or Codex's own permission prompts are what stops a
command there. Where you turn them off, as with `bypassPermissions`, nothing else does,
except a deny rule in your settings.

## What counts as a problem

A way around what is said above does: a file in a repository, a plan or a command's output
that makes the cockpit, a hook or `heavy.mjs` run, land, delete, send or reveal something
you did not ask for. A fault in Claude Code or Codex itself belongs to its maker.
