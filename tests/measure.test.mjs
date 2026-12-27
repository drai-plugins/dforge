// tools/measure/measure.mjs: what a session took, read from made-up transcripts.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { costOf, measureSession, readTranscript, summary, table } from '../tools/measure/measure.mjs';

const START = Date.parse('2026-05-02T10:00:00Z');
const said = (minute, id, usage, more = {}) => JSON.stringify({
  type: 'assistant', timestamp: new Date(START + minute * 60_000).toISOString(), effort: 'high', ...more,
  message: { id, model: 'claude-opus-5-6', content: [], ...more.message, usage: { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, ...usage } },
});
const wrote = (tokens, kind = '1h') => ({ cache_creation_input_tokens: tokens, cache_creation: { [`ephemeral_${kind}_input_tokens`]: tokens } });
const lossesOf = (...lines) => Object.fromEntries(Object.entries(summary(readTranscript(lines.join('\n'))).lost).map(([cause, one]) => [cause, one.tokens]));

test('a request counts once, by its last line, at the price of its model', () => {
  const read = readTranscript([said(0, 'a', { ...wrote(100_000), output_tokens: 10 }), said(0, 'a', { ...wrote(100_000), output_tokens: 1000 }), said(1, 'b', { cache_read_input_tokens: 100_000, output_tokens: 500 })].join('\n'));
  const sum = summary(read);
  assert.deepEqual([sum.requests, sum.output, sum.write1h, sum.read, sum.peak], [2, 1500, 100_000, 100_000, 100_000]);
  assert.equal(sum.cost.toFixed(4), (0.8 + 0.02 + 0.03).toFixed(4));
  assert.equal(costOf('claude-of-tomorrow', { input: 1, write5m: 0, write1h: 0, read: 0, output: 1 }), null, 'a model without a price costs nobody knows what');
});

test('a cache that was lost is named with its cause', () => {
  const first = said(0, 'a', wrote(100_000));
  assert.deepEqual(lossesOf(first, said(59, 'b', { cache_read_input_tokens: 100_000 })), {}, 'inside the hour it is still there');
  assert.deepEqual(lossesOf(first, said(61, 'b', wrote(101_000))), { expired: 100_000 });
  assert.deepEqual(lossesOf(said(0, 'a', wrote(100_000, '5m')), said(6, 'b', wrote(101_000, '5m'))), { expired: 100_000 }, "an agent's cache lives five minutes");
  assert.deepEqual(lossesOf(first, said(1, 'b', { ...wrote(80_000), cache_read_input_tokens: 20_000 })), { prefix: 80_000 });
  assert.deepEqual(lossesOf(first, said(1, 'b', wrote(101_000), { effort: 'xhigh' })), { model: 100_000 });
  assert.deepEqual(lossesOf(first, '{"type":"system","subtype":"compact_boundary"}', said(1, 'b', wrote(30_000))), { compacted: 30_000 });
});

test('a session has its agents in it, its slow commands, and nothing of the one it was resumed from', () => {
  const folder = mkdtempSync(join(tmpdir(), 'dforge-measure-'));
  try {
    const at = minute => new Date(START + minute * 60_000).toISOString();
    const call = said(1, 'b', { output_tokens: 20 }, { message: { content: [{ type: 'tool_use', id: 't', name: 'Bash', input: { command: 'npm test' } }] } });
    const result = JSON.stringify({ type: 'user', timestamp: at(4), message: { content: [{ type: 'tool_result', tool_use_id: 't', is_error: true }] } });
    writeFileSync(join(folder, 'one.jsonl'), `${said(0, 'a', wrote(50_000))}\n${call}\n${result}\n{"cut off`);
    mkdirSync(join(folder, 'one/subagents/workflows/w'), { recursive: true });
    writeFileSync(join(folder, 'one/subagents/workflows/w/agent-1.jsonl'), said(2, 'c', { ...wrote(10_000, '5m'), output_tokens: 7 }));
    writeFileSync(join(folder, 'one/subagents/workflows/w/agent-1.meta.json'), '{"agentType":"dforge:judge-opus"}');
    writeFileSync(join(folder, 'two.jsonl'), `${said(0, 'a', wrote(50_000))}\n${said(9, 'd', { output_tokens: 3 })}`);
    const seen = new Set();
    const [one, two] = ['one', 'two'].map(name => measureSession(join(folder, `${name}.jsonl`), seen));
    assert.deepEqual([one.minutes, one.own.output, one.total.output, one.agents.map(agent => agent.type)], [4, 20, 27, ['dforge:judge-opus']]);
    assert.deepEqual(one.slow, [{ name: 'Bash', ms: 180_000, what: 'npm test' }]);
    assert.deepEqual(one.tools.Bash, { calls: 1, ms: 180_000, failed: 1 });
    assert.deepEqual([two.total.requests, two.total.output], [1, 3]);
    assert.match(table([one, two]), /\*\*all 2\*\*/);
  } finally { rmSync(folder, { recursive: true, force: true }); }
});
