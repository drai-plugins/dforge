# Drive the real thing

Starts the real Claude Code with this checkout's dforge on a small made-up web shop, plays
steps in it, and saves what the screen shows. A stand-in on this machine answers in place of
the model: no login, no cost, and no request leaves the machine. Windows only.

Use it to see a change of the cockpit at work, and to take the pictures for the pages. It is
not part of CI.

## Start

Once, with Python 3.12 or newer, in the repository's root:

```sh
python -m venv .venv
.venv/Scripts/python -m pip install pyte==0.8.2 pywinpty==3.1.2
```

Then one command starts a session, opens the cockpit, saves the screens and ends:

```sh
.venv/Scripts/python tools/drive/drive.py open
```

It ends with 0 when each step went through and no program is left. `--help` has all options;
`--claude` names another Claude Code, `--plugin` another dforge, to compare two.

| Case | What the toy holds, and what happens |
|---|---|
| `open` | an approved plan of four phases, none built; the card, the pane, the whole view |
| `half` | two phases built, and a handoff note that waits |
| `run` | an auto run ends phase 2, starts a new session and builds phase 3, with a long check in the background |
| `report` | an auto run writes its report; one of five asks is left to the owner |
| `landed` | an open plan, beside one that has landed and whose worktree is still there |
| `no-run` | a part of a design that waits for another part: its `Auto run` is refused by the card, the command and the pane |
| `no-resume` | a handoff note that belongs to another folder: its `Resume` is refused by the same three |
| `no-merge` | a plan built in a worktree, and two changed files where it lands: its `Merge` is refused in the pane |

The last three draw the pane at 56 columns, then the whole view in a terminal of 40.

The cases stand in `cases.py`, each with the last Claude Code that it ran on. After a run on
a newer one, write that version there.

## What it leaves

Screens go to `--out`, else to the temporary folder; the last line says where.

- `<name>.txt` is the screen, `<name>.colours.txt` each coloured character with its place.
- `drive.log` has the steps with their times, `model.log` what the stand-in heard and said,
  and each address outside that was refused.
- `stopped.txt` is the screen at a step that did not go through, `closing.txt` the last one.

## Steps of your own

`--steps steps.json` plays a list like this one in place of the case's:

```json
[
  {"until": "❯", "limit": 40}, {"quiet": 1.5},
  {"type": "/dforge:cockpit settings", "enter": true}, {"quiet": 1.5}, {"snap": "settings"},
  {"key": "esc"}, {"snap": "back"}
]
```

| Step | What it does |
|---|---|
| `type`, with `enter` | types the text, and presses Enter after it |
| `key` | `esc`, `enter`, `tab`, `shift-tab`, `backspace`, `up`, `down`, `left`, `right`, `pgup`, `pgdn`, `ctrl-a`, `ctrl-c`, `ctrl-x` |
| `click`, with `nth` | clicks on the text; the first one on the screen, or the nth |
| `wheel`, with `times` and `up` | turns the wheel over the text |
| `resize` | makes the terminal `[columns, rows]` large |
| `until`, `gone`, with `limit` | waits until the text, or one of a list, is there or gone |
| `quiet`, with `limit` | waits until nothing was drawn for so many seconds |
| `wait` | waits so many seconds |
| `run` | runs a command, as a list, in the toy |
| `snap` | saves the screen under this name |

`"soft": true` goes on when a step does not go through; `"if": "text"` plays a step only when
that text is on the screen. `--answers file.py` replaces what the stand-in says: its function
`answers(shop)` returns a list, one answer for each request of the conversation, in the form
that `model.py` describes and `cases.py` shows.

## Pictures

With `--window` each `snap` is a picture too, of the real session in a real Windows Terminal.
The window opens on a desktop of its own that nobody sees: it takes no focus, and you can go
on working.

Unzip the portable Windows Terminal (the `.zip` of its
[releases](https://github.com/microsoft/terminal/releases)) into a folder of its own and put
an empty file `.portable` beside `WindowsTerminal.exe`. The tool writes that copy's settings;
your own Windows Terminal is not touched. One copy draws one drive at a time.

```sh
.venv/Scripts/python tools/drive/drive.py run --window <folder>/WindowsTerminal.exe --at D:/demo --theme light --font 18 --limits 38,44 --out pictures
```

The first three stand in `docs/images`, each taken with `--theme dark` and `--theme light`:

| Picture | Case and options |
|---|---|
| `auto-run-terminal`: a run, with the cockpit docked | `run`, which is 160x45 |
| `card-terminal`: the card above the input | `run --size 100x30` |
| `report-terminal`: a report | `report --size 120x37` |
| an account near its limits | `open --size 90x34 --limits 92,71`, the picture `whole` |

- **`--at`** says where the toy stands, for the cockpit shows its path: a new folder, deleted
  at the end. A picture that would show your user name is not taken.
- **`--font`** is the size of the letters: a larger one gives a finer picture, as long as the
  window fits on this machine's screen.
- **The account is made up:** `you@example.com`, with the percentages of `--limits`.
- Look at each picture in full size before it goes onto a page. The caption says what is
  staged: "Sample project, made-up account".

## How it ends

Everything that a drive starts is held by a Windows job: when the drive ends, or is itself
ended, Windows ends all of it. The terminal and the stand-in have limits of their own, and
`--limit` ends the drive after 150 seconds, or what you give, 600 at most. At the end it
looks through all programs for the toy's folder and says `programs left: 0`; one that got
out is named with its number, and the drive ends with 1. The toy, its home and its profile
are deleted, unless you say `--keep`.

Nothing of yours is read or written: `HOME`, `USERPROFILE`, `CLAUDE_CONFIG_DIR` and the
folders for programs' data stand beside the toy.
