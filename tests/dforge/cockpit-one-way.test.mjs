// What a press of the cockpit may do is decided in one file, press.mjs: the others ask it, and word, offer and send nothing of their own.
// The files are read here as text. That what shows a refusal takes one and no string, the type check holds: press.mjs alone makes them.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { RULED } from '../../plugins/dforge/hooks/cockpit/press.mjs';

const MOD = fileURLToPath(new URL('../../plugins/dforge/hooks/cockpit/', import.meta.url));
/** Each file but press.mjs by its rows, comments out. */
const ROWS = new Map(fs.readdirSync(MOD).filter(name => /\.(?:mjs|tsx)$/.test(name) && name !== 'press.mjs')
  .map(name => [name, fs.readFileSync(MOD + name, 'utf8').replace(/^[ \t]*\/\*[^]*?\*\//gm, all => all.replace(/[^\n]/g, '')).split('\n').map(row => row.replace(/^\s*\/\/.*$/, ''))]));
const textOf = name => ROWS.get(name).join('\n');

/** The buttons that no rule is about, each with why. */
const NO_RULES = {
  '◂': 'shows another plan', '▸': 'shows another plan', Settings: 'opens a page', Refresh: 'reads again', Open: 'opens the whole view', Back: 'goes a page back', Cancel: 'leaves the question',
  Handoffs: 'opens a list', More: 'turns a page', Show: 'opens a list', 'Close list': 'closes a list', Pick: 'marks an item, which Plan them reads',
  "The run's work": 'an answer in the question: Fresh session with whose the files are', Mine: 'an answer in the question: Fresh session with whose the files are',
  Copy: 'to the clipboard, in the words of the app’s hand-out buttons', 'Copy path': 'the same', 'Copy prompt': 'the same', 'Put in input': 'the same',
};
/** Where a press is asked for under a name that is not in the call. */
const ASKED_BY = {
  'land.tsx': ["mayPress($, press, due)", ['Merge', 'Pull request', 'It is merged']],
  'remove.tsx': ['mayPress($, label,', ['Remove', 'Force remove', 'Retry', 'Keep it', 'OK']],
  'deferred.tsx': ['mayPress($, press,', ['Plan', 'Plan them']],
  'start.tsx': ['mayPress($, press,', ['Go on here', 'Fresh session']],
  'ask.tsx': ['refusedOn(press,', ['Stop', 'Dismiss']],
};
/** Ruled, and no press of it asks: why. */
const NOT_ASKED = { Deferred: 'opens a list', 'This session': 'the dialog that asks how a plan is built has it from `notOffered`', Codex: 'the hook of Codex asks it, where no cockpit is' };

/** What a press goes in by: these are called in way.tsx alone, and where they are made. */
const PRESSERS = ['onHand', 'pressHand', 'pressBackground', 'pressLeave', 'pressLanding', 'pressRemove', 'pressDesign', 'pressDeferred', 'pressHandoff', 'pressRun', 'askResume', 'stopRun', 'backgroundRun', 'dismissLanding'];
const OWN_CALLS = { 'handoff.tsx': ['pressHand'], 'ask.tsx': ['stopRun'] };

/** The prompts that a press sends or a sentence hands out: `promptOf` alone makes them. */
const PROMPTS = ['landingPrompt', 'goOnPrompt', 'handoffPrompt', 'planItemsPrompt', 'newSessionPrompt', 'pressPrompt'];
const MADE_IN = { 'run.mjs': ['handoffPrompt'] };

/** Sentences that refuse, or that tell the owner what to press, say or try: none stands beside press.mjs. */
const SENTENCES = [
  /\bnot (?:started|resumed|stopped|dismissed|planned|landed|handed off|removed|opened|changed): (?!\$\{|'|`)/i,
  /\b[Pp]ress (?:again|Merge|Pull request|Auto run|Go on|Resume|Hand off|Stop|Dismiss|Remove|Retry|Plan|Run in background|"It is merged")/,
  /\b(?:start it|ask|try|press it) (?:again|once more)\b/i,
  /(?:cannot be read|could not be (?:written|cleared)|did not go in|was refused|could not carry it out)\b/,
  // Thrown words with a second sentence: a step that the pane would take for a part of the reason, and cut.
  /\bnew Error\(.*\. [A-Z]/,
  /\bSay: (?!\$\{)|`(?:Say )?(?:Continue|Plan|Build|Close) \$\{|`Continue from \$\{/,
];
/** What stands beside it all the same: a part of its row, and why. */
const MODEL = 'what the model reads, and no owner';
const DEFINED = 'where the prompt is made that promptOf gives';
const NOTICE = 'what the cockpit says of a file by itself, with what ends it: no press is refused';
const EXEMPT = {
  'handoff.mjs': { 'The next session of this auto run has not started': MODEL, '`Continue ${planIn(piece)}`': 'the line that its owner typed, without what stood around it' },
  'judge.tsx': { "why: 'its prompt did not go in.'": 'why a run stopped, as its record keeps it: the buttons of its row are the step' },
  'kept.mjs': { 'cannot be read, nor its copy': NOTICE, 'The auto runs of this checkout are shown as': NOTICE, 'Until it can be, what it holds of this profile': NOTICE, 'Until it can be, or you step to another plan': NOTICE },
  'landing.mjs': { "the plan's asks cannot be read": 'what is wrong in a report: press.mjs adds the step', 'the result of ${quoted(name)} cannot be read': 'the same' },
  'run.mjs': {
    "return words === '' ? `Continue from": DEFINED, 'export const newSessionPrompt': DEFINED, '`Close ${planPath}': DEFINED,
    'as an auto run (dforge:using-dforge': "the prompt of a run's own sessions, which no press sends by itself", 'the login has run out': 'why a run stopped',
    'its plan cannot be read here': 'how the question on an older run begins: its buttons are the step',
  },
  'seat.tsx': { 'Budget not changed: it takes': 'a setting that is typed: it says what it takes' },
  'settings.mjs': { 'Until it can be, or you change a setting': NOTICE },
  'start.tsx': { 'export const NOT_ASKED_LANDING': MODEL },
  'status.mjs': { "const UNREAD_REPORT = 'its report cannot be read'": 'how a plan stands' },
  'storage.tsx': { "why = 'it cannot be read'": 'a part of what fileUnwritten says' },
  'subs.mjs': { 'has ended before the auto run of': 'news of a background session, with its step' },
  'subs.tsx': { 'if (started.isUnknown) return': MODEL, "'the move was refused'": MODEL },
  'view.mjs': { 'const prompt = /^Say: ': 'reads the sentence', "The run's work: the next session takes them up": 'what the buttons of the question do' },
  'work.tsx': { '? `Continue from ${at}/${note}`': 'the line that its owner typed, as it is heard in the worktree' },
};

test('every press asks the one function first, and no other file refuses, offers or writes a prompt', () => {
  const wrong = [];
  const buttons = [...textOf('draw.tsx').slice(textOf('draw.tsx').indexOf('export const BUTTONS')).split('\n}\n')[0].matchAll(/^ {2}(?:'([^']+)'|"([^"]+)"|(\w+)): \{ key:/gm)].map(([, a, b, c]) => a ?? b ?? c);
  assert.ok(buttons.length >= 40, `only ${buttons.length} buttons were read`);
  for (const label of buttons) if (RULED.includes(label) === (label in NO_RULES)) wrong.push(`the button ${label} has ${label in NO_RULES ? 'rules, and is listed as one without' : 'no rules, and nothing says why'}`);

  const asked = new Set([...ROWS.keys()].flatMap(name => [...textOf(name).matchAll(/\b(?:mayPress\(\$|refusedOn\(|sinceThen\()(?:, )?(?:\w+ \? )?'([^']+)'(?: : '([^']+)')?/g)].flatMap(([, one, other]) => [one, other])));
  for (const [name, [call, presses]] of Object.entries(ASKED_BY)) {
    if (!textOf(name).includes(call)) wrong.push(`${name} has no "${call}"`);
    for (const one of presses) asked.add(one);
  }
  for (const one of RULED) if (asked.has(one) === (one in NOT_ASKED)) wrong.push(`${one}: ${asked.has(one) ? 'asked, and listed as not' : 'no press asks its rules'}`);

  const used = new Set();
  const isExempt = (name, row) => Object.entries(EXEMPT[name] ?? {}).some(([part]) => row.includes(part) && used.add(`${name}: ${part}`));
  for (const [name, rows] of ROWS) {
    rows.forEach((row, at) => {
      const tell = why => void (isExempt(name, row) || wrong.push(`${name}:${at + 1}: ${why}: ${row.trim().slice(0, 160)}`));
      const calls = list => list.filter(one => new RegExp(`(?<!function |\\w)${one}\\(`).test(row));
      if (name !== 'way.tsx') for (const one of calls(PRESSERS)) if (!OWN_CALLS[name]?.includes(one)) tell(`calls ${one}`);
      for (const one of calls(PROMPTS)) if (!MADE_IN[name]?.includes(one)) tell(`makes a prompt by ${one}`);
      if (SENTENCES.some(one => one.test(row))) tell('words it itself');
    });
  }
  for (const [name, parts] of Object.entries(EXEMPT)) for (const part of Object.keys(parts)) if (!used.has(`${name}: ${part}`)) wrong.push(`${name}: nothing there needs the exemption of "${part}"`);
  assert.equal(wrong.join('\n'), '');
});
