import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calorieEstimate, displayDate, weightStats } from '../src/weight.js';

test('estimated dates and logged days use the same local date format', () => {
  assert.equal(displayDate(new Date(2027, 0, 5)), '5 Jan 2027');
  assert.equal(displayDate('2027-01-05'), '5 Jan 2027');
  assert.equal(displayDate(new Date(NaN)), '—');
});

test('backdated weight does not change the latest result', () => {
  const entries = { '2026-12-21': 82.5, '2026-12-02': 84 };
  const stats = weightStats({ start: 85, target: 80, entries });
  assert.equal(stats.current, 82.5);
  assert.equal(stats.progress, 50);
  assert.equal(stats.remaining, 2.5);
  assert.equal(stats.change, -2.5);
});

test('gain, overshoot, regression and maintenance', () => {
  const stats = (value, target = 80) => weightStats({ start: 70, target, entries: { '2026-12-21': value } });
  assert.equal(stats(74).progress, 40);
  assert.equal(stats(82).progress, 100);
  assert.equal(stats(82).remaining, 0);
  assert.equal(stats(68).progress, 0);
  assert.equal(stats(70, 70).progress, 100);
  assert.equal(stats(69, 70).remaining, 1);
});

test('calories follow the latest weight and only project weight loss', () => {
  const { current, remaining } = weightStats({ start: 100.4, target: 90,
    entries: { '2026-12-24': 96.8, '2026-11-10': 100.4 } });
  const plan = calorieEstimate(current, 90, remaining);
  assert.equal(plan.maintenance, 3194);
  assert.equal(plan.intake, 2694);
  assert.equal(plan.days, 105);
  assert.equal(plan.weekly.toFixed(2), '0.45');
  assert.equal(calorieEstimate(current).days, null);
  assert.equal(calorieEstimate(current, 100, 3.2).days, null);
  assert.equal(calorieEstimate(current, 97, 0).days, 0);
  assert.equal(calorieEstimate(undefined), null);
});
