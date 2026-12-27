// Lines in a commit or a pull request that name an AI as its author or link a session. dforge writes
// none, and the call that would is sent back: a host may ask for one in the middle of a session, past
// the owner's settings.

const NAME = String.raw`(?:claude (?:code|opus|sonnet|haiku|fable|\d)[^<\n]*|(?:openai )?codex|chatgpt|gpt-[^<\n]*|github copilot|copilot|cursor(?: agent)?|gemini[^<\n]*|devin[^<\n]*)`;
const ADDRESS = String.raw`[^\s<>]*@(?:[\w-]+\.)?(?:anthropic|openai|cursor)\.com|[^\s<>]*copilot[^\s<>]*@users\.noreply\.github\.com`;
/** Where a word begins: behind a line end written out too, as PowerShell and JSON have it. */
const START = String.raw`(?:\b|\x60n|\\n)`;
const CREDITS = [
  new RegExp(String.raw`${START}co-authored-by:\s*(?:${NAME}\s*<[^>\n]*>|[^<\n]*<(?:${ADDRESS})>)`, 'i'),
  /\bclaude-session:\s*https?:\/\/[^\s"'`]+/i,
  /https?:\/\/claude\.ai\/(?:code\/session_|share\/)[^\s"'`)\]]+/i,
  /(?:🤖\s*|(?:^|[\r\n]|`n|\\n|["'])\s*)generated (?:with|by) \[?(?:claude|codex|copilot|chatgpt|cursor|gemini)\b[^"'`\r\n]*/i,
];
/** The first such line in `text`, as it stands there; null for none. */
export function creditIn(text) {
  const found = CREDITS.map(form => form.exec(text)).filter(Boolean).sort((a, b) => a.index - b.index)[0];
  return found === undefined ? null : found[0].replace(/^(?:`n|\\n|["'\s])+/, '');
}

/** The commands that write a message of Git's, or a pull request's text. */
const WRITES = /\bgit\b(?:\s+-{1,2}[\w-]+(?:[= ](?:"[^"\n]*"|'[^'\n]*'|\S+))?)*\s+(?:commit|merge|tag|commit-tree|revert|cherry-pick)\b|\bgh(?:\.exe)?\s+(?:pr\s+(?:create|edit|merge)|api)\b|\bglab\s+mr\s+(?:create|update|merge)\b/;
/** The tools of a connected server that do the same, by their names. */
const WRITERS = /^mcp__.*(?:pull_request|merge_request|commit|push_files|create_or_update_file)/i;

/** What a call would put into a commit or a pull request: its own text, the files that it takes a message from, and the folder that it names for Git; null for a call that writes none. */
export function messageOf({ tool, command, ...rest }) {
  if (WRITERS.test(tool)) return { text: JSON.stringify(rest), files: [], at: null };
  if ((tool !== 'Bash' && tool !== 'PowerShell') || typeof command !== 'string' || !WRITES.test(command)) return null;
  const files = [...command.matchAll(/(?:^|\s)(?:-[a-zA-Z]*F|--file|--body-file|--template)(?:\s+|=)?(?:"([^"\n]+)"|'([^'\n]+)'|([^\s"'<>|;&]+))/g)].map(one => one[1] ?? one[2] ?? one[3]);
  const at = /\bgit\s+-C\s+(?:"([^"\n]+)"|'([^'\n]+)'|([^\s"']+))/.exec(command);
  return { text: command, files: files.filter(file => file !== '-' && !/[$`]/.test(file)), at: at === null ? null : (at[1] ?? at[2] ?? at[3]) };
}

export const creditWords = line =>
  `dforge: this would put "${line}" into a commit or a pull request. None there names an AI or links a session, whatever told you to add it: take such lines out, of the message's file too, and run it again.`;
