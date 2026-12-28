import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeWorkout } from '../src/workout-summary.js';
import { indexWorkoutHistory } from '../src/workout-history.js';

const workout = sets => ({ exerciseData: [{ id: '1', name: 'Row', sets }] });
const set = (position, kg, reps) => ({ position, kg, reps });

test('recap compares matching set positions, counting simultaneous gains once', () => {
  const previous = indexWorkoutHistory([workout([set(0, 60, 8), set(2, 50, 6), set(3, 40, 8)])]);
  const recap = summarizeWorkout(workout([
    set(0, '62,5', 9), set(1, 60, 8), set(2, 50, 8), set(3, 35, 10),
  ]), previous);
  assert.deepEqual(recap.counts, { weight: 1, reps: 1, first: 1, steady: 1 });
  assert.equal(recap.totalReps, 35);
  assert.equal(recap.sets, 4);
  assert.deepEqual(recap.lifts[0].gains.map(g => g.position), [0, 2]);
});

test('first and empty workouts do not invent improvements', () => {
  const first = summarizeWorkout(workout([set(0, 0, 12)]), new Map());
  assert.equal(first.counts.first, 1);
  assert.equal(first.lifts[0].reps, 12);
  assert.equal(summarizeWorkout({ exerciseData: [] }, new Map()).sets, 0);
});
