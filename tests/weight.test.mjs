import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weightStats } from '../src/weight.js';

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
