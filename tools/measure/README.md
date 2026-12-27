# What a session took

Reads Claude Code's transcripts and says for each conversation, its agents included: model and
effort, minutes, requests, tokens, the peak of its context, what was written to the cache a second
time and why, and the cost at list price. It changes nothing and sends nothing.

```sh
node tools/measure/measure.mjs ~/.claude/projects/<project> --since 2026-05-02
node tools/measure/measure.mjs <transcript.jsonl> --label "part 8, high" --ledger sessions.jsonl
node tools/measure/measure.mjs --from-ledger sessions.jsonl
```

`--json` prints all it knows, with each agent and the ten slowest commands. A session that stands in
the ledger twice counts as it was measured last.

| Lost cache | What happened |
|---|---|
| `expired` | a pause longer than the cache lives: an hour in a session, five minutes in an agent |
| `prefix` | the start of the request changed, for example the list of tools |
| `model` | the model or the effort was changed |
| `compacted` | the conversation was summarized; the table leaves it out |

The prices stand at the top of `measure.mjs` with their date. On a subscription nobody pays them:
they compare sessions with each other.
