# After the report

For `Continue <plan>: <why>` on a plan whose `verify.md` is not clean: a row is not
"done and checked", or a gate has failed or is still `on CI`. Plan nothing anew, and
do not read the work's whole diff again.

1. Go where the plan's `**Branch:**` line says, as for a build. Read the plan and the
   report. The words after the path name the step; without them it is the first of the
   report's `## Next`. When the report has it already, say so and stop.
2. Take that step:
   - **A gate `on CI`:** read once the branch's last run that holds the report's
     `**Head:**`: `gh run list --branch <branch>`. Its row becomes `pass (run <id> on
     <sha7>)` or `fail`; a run that was cancelled has not passed. One that still goes
     on is not waited for: say so, and end with the same line again.
   - **A mend**, of a gap, a failed gate or a finding: by the rules for the build in
     dforge:using-dforge, the test first, in a commit of its own. Its diff goes to
     the judge once, with the row or the finding it answers, by "The judge" in
     [reviewer.md](reviewer.md). Fix what that confirms, then run again only the
     gates that the mend can reach.
   - **A demo:** give the owner its exact steps and ask what they saw. Their words
     are the row's evidence.
   - **It is accepted as it is:** leave the row, and close the plan by "Closing a
     plan" in dforge:using-dforge.
3. Bring the same report up to date, never a second one: the row with its evidence;
   the gates that ran; `**Head:**`, the commit that the gates' results hold for now;
   `**Reviewed:**`, the last commit that the judge read; `## Next` without the step
   that is done. An item that this settles ends as
   [deferred.md](../handoff/deferred.md) says. Commit it where Git tracks the folder.
4. Delete the note you started from, after the report: one that is written later says
   that work is left. End your message with the report's `## Next`. A report that is
   clean now closes the plan or lets its branch land, by the last part of
   [SKILL.md](SKILL.md) §4.

When the context fills before that, hand off as in a build: the note names the step.
