#!/usr/bin/env node
// What Claude Code sessions took: time, tokens, cost at list price, and what was written to the cache twice.
// README.md says how to use it. It only reads transcripts; `--ledger` appends one line a session to a file.
import { appendFileSync, existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Dollars a million tokens: input, 5-minute write, 1-hour write, read, output. From platform.claude.com, 2026-12-25. */
export const PRICES = {
  'fable-5-2': [8, 10, 16, 0.2, 40], 'fable-5-1': [10, 12.5, 20, 0.25, 50], 'fable-5': [10, 12.5, 20, 1, 50],
  'opus-5-6': [4, 5, 8, 0.2, 20], 'opus-5-5': [4, 5, 8, 0.2, 20], 'opus-5': [5, 6.25, 10, 0.5, 25],
  'sonnet-5-6': [2, 2.5, 4, 0.1, 10], 'sonnet-5-5': [2, 2.5, 4, 0.1, 10], 'sonnet-5': [2, 2.5, 4, 0.2, 10],
  'haiku-4-5': [1, 1.25, 2, 0.1, 5],
};
const HAIKU = { short: [0.1, 0.125, 0.2, 0.01, 0.5], long: [0.5, 0.625, 1, 0.05, 2.5] };

const bare = model => String(model ?? '').replace(/^claude-/, '').replace(/\[.*?\]$/, '').replace(/-\d{8}$/, '');

/** The prices of one request; null for a model that the table does not know, whose cost is then said to be unknown. */
export function pricesOf(model, promptTokens) {
  const name = bare(model);
  return name === 'haiku-5-5' ? (promptTokens > 100_000 ? HAIKU.long : HAIKU.short) : PRICES[name] ?? null;
}

/** One request's tokens out of its `usage`. */
export function tokensOf(usage) {
  const split = usage.cache_creation ?? {};
  const write = usage.cache_creation_input_tokens ?? 0;
  const hour = split.ephemeral_1h_input_tokens ?? 0;
  return { input: usage.input_tokens ?? 0, write5m: split.ephemeral_5m_input_tokens ?? write - hour, write1h: hour, read: usage.cache_read_input_tokens ?? 0, output: usage.output_tokens ?? 0, thinking: usage.output_tokens_details?.thinking_tokens ?? 0 };
}

export function costOf(model, one) {
  const price = pricesOf(model, one.input + one.write5m + one.write1h + one.read);
  if (price === null) return null;
  return (one.input * price[0] + one.write5m * price[1] + one.write1h * price[2] + one.read * price[3] + one.output * price[4]) / 1e6;
}

const MINUTE = 60_000;
/** A drop this small is a changed tail and no lost cache. */
const LOST = 5_000;

/**
 * Why a request read less from the cache than the one before it had there:
 * 'compacted' and 'model' (or effort) are the session's own doing, 'expired' is a pause longer than the cache lives,
 * 'prefix' is everything else, such as a changed list of tools.
 */
export function lossOf(before, now, isCompacted) {
  const lost = before.context - now.tokens.read;
  if (lost < LOST) return null;
  const cause = isCompacted ? 'compacted' : before.model !== now.model || before.effort !== now.effort ? 'model' : now.at - before.at > (before.isHour ? 60 : 5) * MINUTE ? 'expired' : 'prefix';
  return { cause, tokens: Math.min(lost, now.tokens.write5m + now.tokens.write1h + now.tokens.input), pause: now.at - before.at };
}

/** Everything one transcript holds; `seen` has the ids of requests already counted, for a resumed session copies them. */
export function readTranscript(text, seen = new Set()) {
  const requests = new Map(), calls = new Map(), tools = new Map(), slow = [];
  const found = { first: null, last: null, prompts: 0, busy: 0, compactions: 0, title: null, branch: null, cwd: null, version: null };
  let isCompacted = false;
  for (const line of text.split('\n')) {
    if (line === '') continue;
    let one;
    try { one = JSON.parse(line); } catch { continue; }
    const at = Date.parse(one.timestamp ?? '');
    const isTurn = one.type === 'user' || one.type === 'assistant';
    if (isTurn && Number.isFinite(at)) { found.first ??= at; found.last = Math.max(found.last ?? at, at); }
    if (one.type === 'system' && one.subtype === 'turn_duration') found.busy += one.durationMs ?? 0;
    if (one.type === 'system' && one.subtype === 'compact_boundary') { found.compactions += 1; isCompacted = true; }
    if (one.type === 'custom-title') found.title = one.customTitle ?? found.title;
    if (one.type === 'ai-title') found.title ??= one.aiTitle ?? null;
    if (!isTurn) continue;
    found.branch = one.gitBranch ?? found.branch;
    found.cwd ??= one.cwd ?? null;
    found.version = one.version ?? found.version;
    const message = one.message ?? {};
    const parts = Array.isArray(message.content) ? message.content : [];
    if (one.type === 'user') {
      if (typeof message.content === 'string' || parts.some(part => part.type === 'text')) found.prompts += one.isMeta ? 0 : 1;
      for (const part of parts) {
        const call = part.type === 'tool_result' ? calls.get(part.tool_use_id) : undefined;
        if (call === undefined) continue;
        calls.delete(part.tool_use_id);
        const took = at - call.at;
        const sum = tools.get(call.name) ?? { calls: 0, ms: 0, failed: 0 };
        tools.set(call.name, { calls: sum.calls + 1, ms: sum.ms + took, failed: sum.failed + (part.is_error ? 1 : 0) });
        if (took >= MINUTE) slow.push({ name: call.name, ms: took, what: call.what });
      }
      continue;
    }
    for (const part of parts) if (part.type === 'tool_use') calls.set(part.id, { name: part.name, at, what: String(part.input?.command ?? part.input?.description ?? part.input?.skill ?? '').replace(/\s+/g, ' ').slice(0, 160) });
    if (!message.usage || message.model === '<synthetic>' || !message.id) continue;
    const known = requests.get(message.id);
    if (known === undefined && seen.has(message.id)) continue;
    seen.add(message.id);
    // A request stands in one line a block, and only the last one has the whole output.
    const tokens = tokensOf(message.usage);
    if (known !== undefined) { if (tokens.output >= known.tokens.output) known.tokens = tokens; known.at = at; continue; }
    requests.set(message.id, { at, model: message.model, effort: one.effort ?? null, tokens, isCompacted });
    isCompacted = false;
  }
  return { ...found, requests: [...requests.values()], tools, slow };
}

const NOTHING = () => ({ requests: 0, input: 0, write5m: 0, write1h: 0, read: 0, output: 0, thinking: 0, cost: 0, unpriced: 0 });

/** One transcript in numbers. */
export function summary(read) {
  const sum = { ...NOTHING(), peak: 0, models: {}, efforts: {}, lost: {} };
  let before = null;
  for (const one of read.requests) {
    const { tokens } = one;
    sum.requests += 1;
    for (const kind of ['input', 'write5m', 'write1h', 'read', 'output', 'thinking']) sum[kind] += tokens[kind];
    const cost = costOf(one.model, tokens);
    if (cost === null) sum.unpriced += 1; else sum.cost += cost;
    const context = tokens.input + tokens.write5m + tokens.write1h + tokens.read;
    sum.peak = Math.max(sum.peak, context);
    sum.models[bare(one.model)] = (sum.models[bare(one.model)] ?? 0) + 1;
    if (one.effort !== null) sum.efforts[one.effort] = (sum.efforts[one.effort] ?? 0) + 1;
    const loss = before === null ? null : lossOf(before, one, one.isCompacted);
    if (loss !== null) {
      const price = pricesOf(one.model, context);
      const kept = sum.lost[loss.cause] ?? { times: 0, tokens: 0, cost: 0 };
      // What it cost more than a read of the same tokens would have.
      const more = price === null ? 0 : loss.tokens * ((tokens.write1h > 0 ? price[2] : price[1]) - price[3]) / 1e6;
      sum.lost[loss.cause] = { times: kept.times + 1, tokens: kept.tokens + loss.tokens, cost: kept.cost + more };
    }
    before = { at: one.at, model: one.model, effort: one.effort, isHour: tokens.write1h > 0 || (tokens.write5m === 0 && (before?.isHour ?? true)), context };
  }
  return sum;
}

function agentFiles(folder) {
  if (!existsSync(folder)) return [];
  return readdirSync(folder, { recursive: true }).map(name => join(folder, String(name))).filter(path => /agent-[^\\/]*\.jsonl$/.test(path)).sort();
}

const most = counts => Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([name]) => name).join('+') || '-';

/** One session with its agents, as the ledger keeps it. */
export function measureSession(path, seen = new Set()) {
  const main = readTranscript(readFileSync(path, 'utf8'), seen);
  const own = summary(main);
  const total = NOTHING();
  const add = one => { for (const kind of Object.keys(total)) total[kind] += one[kind]; };
  add(own);
  const agents = [], lost = structuredClone(own.lost), tools = Object.fromEntries(main.tools);
  for (const file of agentFiles(join(dirname(path), basename(path, '.jsonl'), 'subagents'))) {
    const read = readTranscript(readFileSync(file, 'utf8'), seen);
    const sum = summary(read);
    if (sum.requests === 0) continue;
    add(sum);
    let type = null;
    try { const meta = JSON.parse(readFileSync(file.replace(/\.jsonl$/, '.meta.json'), 'utf8')); type = meta.agentType ?? meta.label ?? null; } catch { /* an old transcript has no such file */ }
    for (const [cause, one] of Object.entries(sum.lost)) { const kept = lost[cause] ?? { times: 0, tokens: 0, cost: 0 }; lost[cause] = { times: kept.times + one.times, tokens: kept.tokens + one.tokens, cost: kept.cost + one.cost }; }
    agents.push({ type, model: most(sum.models), effort: most(sum.efforts), minutes: Math.round((read.last - read.first) / MINUTE), requests: sum.requests, output: sum.output, peak: sum.peak, cost: sum.cost });
  }
  return {
    session: basename(path, '.jsonl'), title: main.title, branch: main.branch, cwd: main.cwd, version: main.version,
    from: main.first === null ? null : new Date(main.first).toISOString(), to: main.last === null ? null : new Date(main.last).toISOString(),
    minutes: main.first === null ? 0 : Math.round((main.last - main.first) / MINUTE), busyMinutes: Math.round(main.busy / MINUTE),
    model: most(own.models), effort: most(own.efforts), prompts: main.prompts, compactions: main.compactions, peak: own.peak, own, total, agents, lost, tools, slow: main.slow.sort((a, b) => b.ms - a.ms).slice(0, 10),
  };
}

const k = n => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : `${Math.round(n / 1000)}k`);
const usd = n => `$${n.toFixed(2)}`;

export function table(rows) {
  const lines = ['| Session | What | Model, effort | Began | Min (busy) | Requests | Agents | Output | Written | Read | Peak | Lost cache | Cost |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|'];
  const sums = { cost: 0, output: 0, written: 0, read: 0, lost: 0, minutes: 0, requests: 0, agents: 0 };
  for (const one of rows) {
    const written = one.total.write5m + one.total.write1h;
    const lost = Object.entries(one.lost).filter(([cause]) => cause !== 'compacted');
    const cells = [one.session.slice(0, 8), one.label ?? one.title ?? '-', `${one.model}, ${one.effort}`, (one.from ?? '').slice(5, 16).replace('T', ' '), `${one.minutes} (${one.busyMinutes})`, one.total.requests, one.agents.length, k(one.total.output), k(written), k(one.total.read), k(one.peak),
      lost.map(([cause, it]) => `${cause} ${it.times}x ${k(it.tokens)}`).join(', ') || '-', usd(one.total.cost) + (one.total.unpriced > 0 ? ' +?' : '')];
    lines.push(`| ${cells.map(cell => String(cell).replaceAll('|', '/')).join(' | ')} |`);
    sums.cost += one.total.cost; sums.output += one.total.output; sums.written += written; sums.read += one.total.read; sums.minutes += one.minutes; sums.requests += one.total.requests; sums.agents += one.agents.length;
    sums.lost += lost.reduce((sum, [, it]) => sum + it.cost, 0);
  }
  lines.push(`| **all ${rows.length}** | | | | ${sums.minutes} | ${sums.requests} | ${sums.agents} | ${k(sums.output)} | ${k(sums.written)} | ${k(sums.read)} | | ${usd(sums.lost)} | **${usd(sums.cost)}** |`);
  return lines.join('\n');
}

/** Conversations of a folder of transcripts that were written to since a moment. */
function transcriptsIn(place, since) {
  const all = statSync(place).isDirectory() ? readdirSync(place).filter(name => name.endsWith('.jsonl')).map(name => join(place, name)) : [place];
  return all.filter(path => statSync(path).mtimeMs >= since).sort((a, b) => statSync(a).birthtimeMs - statSync(b).birthtimeMs);
}

const HELP = `node tools/measure/measure.mjs <transcript.jsonl | folder of transcripts>… [--since <date>] [--label <text>] [--ledger <file.jsonl>] [--json]
node tools/measure/measure.mjs --from-ledger <file.jsonl>`;

function main(argv) {
  const places = [], options = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--json') options.json = true;
    else if (argv[i].startsWith('--')) options[argv[i].slice(2)] = argv[++i];
    else places.push(argv[i]);
  }
  if (options['from-ledger']) {
    // A session that was measured again counts as it stood last.
    const last = new Map(readFileSync(options['from-ledger'], 'utf8').split('\n').filter(Boolean).map(line => JSON.parse(line)).map(one => [one.session, one]));
    return console.log(table([...last.values()].sort((a, b) => String(a.from).localeCompare(String(b.from)))));
  }
  if (places.length === 0) { console.error(HELP); process.exitCode = 2; return; }
  const since = options.since ? Date.parse(options.since) : 0;
  if (Number.isNaN(since)) { console.error(`--since is no date: ${options.since}`); process.exitCode = 2; return; }
  const seen = new Set();
  const rows = places.flatMap(place => transcriptsIn(resolve(place), since)).map(path => measureSession(path, seen)).filter(one => one.total.requests > 0);
  if (options.label) for (const one of rows) one.label = options.label;
  if (options.ledger) for (const one of rows) appendFileSync(options.ledger, `${JSON.stringify({ measured: new Date().toISOString(), ...one })}\n`);
  console.log(options.json ? JSON.stringify(rows, null, 1) : table(rows));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2));
