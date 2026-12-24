# Games

Five skills for work on a game, taken over from
[game-development-studio](https://github.com/theisegoria/game-development-studio) by Ben Haire (MIT) and
fitted to dforge. They load by themselves when the work calls for one.

| Skill | What it does |
|---|---|
| `dforge:game-development-studio` | The place to start: sends to the other four, and has the rules they share. |
| `dforge:game-asset-production` | Generates, inspects, normalizes, validates and packages models, textures and sounds. |
| `dforge:game-asset-vendoring` | Copies a verified package into a game once its licence and validation are in order. |
| `dforge:game-visual-debugging` | Captures the game into sealed runs, compares them, and finds the commit that changed the picture. |
| `dforge:game-performance-optimization` | Compares measured runs and works toward one bounded target. |

## What you need

- **The `game-dev` program.** The skills are written for `game-dev` 1.5.1. dforge neither ships nor installs
  it. Without it the skills say what they cannot do, and link its
  [install guide](https://github.com/theisegoria/game-development-studio/blob/main/docs/install.md).
- **Blender,** to normalize a model.
- **A small adapter in your game,** before it can be captured. There is no ready one for Unity or Godot.

## What can cost money

A session asks you before anything that bills, before it states or waives a licence that nobody gave, and
where the judgement is a person's. In an [auto run](auto-run.md) only what you
[approved with the plan](plans.md#approving-a-plan) runs, a paid call with its ceiling. A judgement is never
approved that way: it waits for you on the list.

**Only the skills' words hold a session to that.** The program's own gates are flags that the session types
itself. So before you give it a Tripo or Leonardo credential, deny the paid commands in Claude Code's
permission rules as well. `Bash(game-dev provider *)` alone is not enough: `tool call`, `job resume` and
`workflow step` can bill too, and PowerShell has rules of its own.

## In Codex

The original Game Development Studio plugin has skills of the same names. With both installed, Codex may pick
either copy.
