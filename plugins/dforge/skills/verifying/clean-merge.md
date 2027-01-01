# After a merge with no conflict

Git merges lines, not what they say. What one side wrote and the other side made
wrong gives no conflict and mostly no red test, and it stands in no diff that a
reviewer reads. So whoever merged a base or a parent's branch in looks, right after
the merge and before the gates.

`<old>` is the branch's commit before the first merge: note it before you merge. For
each branch that was merged in, `<merged>`:

- `git diff --no-renames --name-only <old>...<merged>`
- `git diff --no-renames --name-only <merged>...<old>`

A name in both was changed on both sides; this holds after a second merge and after
more commits too. No name in both: go on.

Read each such file whole, as it is now, with the plan or report that brought the
other side's change. One whose name is gone was moved: read it where it went. Look
for what one side says or assumes that the other made wrong.

- **Before a Verify** mend it and commit that before the gates and the review, with a
  line in the plan's Log, so that no reviewer takes it for something nobody asked.
- **After a report,** at the owner's press too, mend nothing: no reviewer would read
  it. The gates run and the report is brought up to date as ever. What is wrong goes
  on the line of its `## Review` that keeps the branch, as a Medium however small it
  is, for a Low keeps nothing:
  `**Confirmed and not fixed:** Medium: <file> is wrong now that <base> is merged in`.
  Commit that, and end with `Not landed: <file> is wrong now that <base> is
  merged in`, in place of `Brought up to date`. At a press the message also gives
  `Continue <plan>: <why>`, above that line.

It does not find a sentence in a file that only one side changed.
