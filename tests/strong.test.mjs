import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseStrong, strongTotals, verifyImport } from '../src/strong.js';
import { canSaveWorkoutEdit, indexWorkoutHistory, workoutEditDraft } from '../src/workout-history.js';

const csv = `Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE
2025-02-14 12:30:00,"A, B",1h 5m,"T Bar Row",1,80.5,8,0,0,"Pause, then pull","First",10
2025-02-14 12:30:00,"A, B",1h 5m,"T Bar Row",Rest Timer,0,0,0,180,,,
2025-02-14 12:30:00,"A, B",1h 5m,"T Bar Row",D,75,0,0,0,,,
2025-02-14 13:20:00,"B",14s,"T Bar Row",1,90,6,0,0,,,`;

test('Strong preserves distinct same-day sessions, notes, blank RIR, drop sets and rest timers', () => {
  const history = parseStrong(csv);
  assert.deepEqual(strongTotals(history), { workouts: 2, sets: 3, reps: 14, timers: 1, drops: 1, rpe: 1, notes: 2, volume: 1184 });
  assert.equal(history[0].durationSeconds, 14);
  assert.equal(history[1].durationSeconds, 3900);
  assert.equal(history[1].exerciseData[0].note, 'Pause, then pull');
  const row = indexWorkoutHistory(history).get('t-bar row');
  assert.equal(row.sessions.length, 2);
  assert.equal(row.sessions[0].best.rir, null);
  assert.equal(row.sessions[1].best.rir, 0);
  assert.equal(row.sessions[1].recorded[1].reps, '0');
  assert.equal(row.previous.has(1), false);
  assert.ok(canSaveWorkoutEdit(workoutEditDraft(history[1])));
  assert.ok(verifyImport(history, parseStrong(csv).reverse()));
  assert.equal(verifyImport(history, parseStrong(csv.replace('80.5', '85'))), false);
  assert.throws(() => parseStrong(csv.replace('80.5', 'unknown')));
});
