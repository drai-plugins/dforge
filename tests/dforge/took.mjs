// How long a reader takes, for the tests that no text freezes one. Other programs raise the clock alone, Node's own
// helpers the processor time alone, and a reader that freezes raises both: so the smaller of the two counts.
export function took(work) {
  const since = performance.now();
  const used = process.cpuUsage();
  const read = work();
  const clock = performance.now() - since;
  const { user, system } = process.cpuUsage(used);
  const cpu = (user + system) / 1000;
  return { read, ms: Math.min(clock, cpu), said: `${Math.round(clock)} ms on the clock, ${Math.round(cpu)} of processor time` };
}
