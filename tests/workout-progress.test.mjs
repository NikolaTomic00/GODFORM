import test from 'node:test';
import assert from 'node:assert/strict';
import { previousWorkoutSets, strengthProgress, moveExercise, exerciseOrderChanged } from '../src/workout-progress.js';

const goal = (w, r, tw = 100, tr = 8) => ({ currentWeight: w, currentReps: r, goalWeight: tw, goalReps: tr });
test('strength reflects current performance, reps, unloaded lifts and missing data', () => {
  assert.equal(strengthProgress(goal(80, 8)), 80);
  assert.ok(strengthProgress(goal(80, 7)) < strengthProgress(goal(80, 8)));
  assert.equal(strengthProgress(goal(100, 8)), 100);
  assert.equal(strengthProgress(goal(120, 5)), 99);
  assert.equal(strengthProgress(goal(0, 6, 0, 12)), 50);
  assert.equal(strengthProgress(goal('', 8)), null);
  assert.equal(strengthProgress(goal(80, 8, 100, 0)), null);
});
test('new workout values match previous set positions without changing template or history', () => {
  const exercise = { name: 'Row', sets: [{ id: 'a', kg: '10', reps: '5', done: true }, { id: 'b', kg: '20', reps: '6' }] };
  const history = new Map([['row', { previous: new Map([[0, { kg: '90', reps: '8' }]]) }]]);
  const sets = previousWorkoutSets(exercise, history);
  assert.deepEqual(sets[0], { id: 'a', kg: '90', reps: '8', done: false });
  assert.equal(sets[1].kg, '20');
  assert.equal(exercise.sets[0].kg, '10');
  assert.equal(exercise.sets[0].done, true);
});
test('reordering preserves exercise data and detects order changes independently of additions', () => {
  const before = ['a', 'b', 'c'].map(id => ({ id, sets: [{ kg: id }] }));
  const after = moveExercise(before, 'c', 0);
  assert.deepEqual(after.map(e => e.id), ['c', 'a', 'b']);
  assert.equal(after[0], before[2]);
  assert.equal(exerciseOrderChanged(before, after), true);
  assert.equal(exerciseOrderChanged(before, [...before, { id: 'd' }]), false);
  assert.equal(exerciseOrderChanged(before, moveExercise(after, 'c', 2)), false);
});
