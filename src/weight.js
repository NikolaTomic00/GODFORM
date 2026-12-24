export const weightId = 'body-weight';

export function displayDate(day) {
  const date = day instanceof Date ? day : new Date(day + 'T12:00:00');
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function calorieEstimate(current, target, remaining) {
  if (!Number.isFinite(current)) return null;
  const maintenance = Math.round(current * 33);
  const deficit = 500;
  const kcalPerKg = 7700;
  const intake = maintenance - deficit;
  const days = remaining === 0 ? 0 : current > target && intake > 0
    ? Math.ceil(Math.round((current - target) * 100) * kcalPerKg / (100 * deficit))
    : null;
  return { maintenance, intake, days, weekly: deficit * 7 / kcalPerKg };
}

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
