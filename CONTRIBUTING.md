# Contributing

Bug reports, fixes and better words are welcome. For a new feature
[open an issue](https://github.com/drai-plugins/dforge/issues) first, so that we agree on
what it does before you write it.

1. Branch from `main`, named `<type>/<short-name>` with the type of its commits, as
   `fix/repo-card`. You need Git, Node.js 22 or newer and Claude Code.
2. Read [AGENTS.md](AGENTS.md): where things are, the rules, and how to check a change. It is
   written for people and for coding agents alike.
3. Make the change, with its test and the page that tells of it.
4. Run `node scripts/check.mjs`. When you touched `plugins/dforge/hooks/cockpit`, run its test
   files for that too, by topic: `node scripts/test-mod.mjs --files told,enters`. CI runs all
   of them on your pull request; only what goes to `main` without one needs
   `node scripts/check.mjs --all` first. All of these use no model and leave your own
   settings alone.
5. Open a pull request. Say what changed and why, what you checked, and what you did not.
   Commits have the form `fix(cockpit): what is different now`, with no AI attribution.

To make dforge run in another host than Claude Code or Codex, read [Hosts](docs/hosts.md) first.

A security problem goes the private way that [SECURITY.md](SECURITY.md) names, not into an
issue. What you contribute is under the [MIT License](LICENSE).
