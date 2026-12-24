export const weightId = 'body-weight';

export function weightStats({ start, target, entries = {} }) {
  const days = Object.keys(entries).sort().reverse();
  const current = entries[days[0]] ?? start;
  const change = current - start;
  const distance = target - start;
  const ratio = distance === 0 ? Number(current === target) : change / distance;
  const remaining = distance === 0 ? Math.abs(target - current)
    : Math.max(0, (target - current) * Math.sign(distance));
  return { days, current, change, remaining, progress: Math.min(100, Math.max(0, Math.floor(ratio * 100 + 1e-8))) };
}
