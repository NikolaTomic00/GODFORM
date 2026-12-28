import test from 'node:test';
import assert from 'node:assert/strict';
import { exerciseNotes, storeNote } from '../src/exercise-notes.js';

const lift = { name: 'Single-Arm Triceps Extension' };
const key = lift.name.toLowerCase();
const templates = [{ exercises: [{ ...lift, note: 'Controlled negative. Earn the next rep.' }] }];
const history = [{ exerciseData: [{ ...lift, note: 'Cable 5' }] }];

test('legacy defaults allow recovery from another split or history', () => {
  assert.equal(exerciseNotes([], templates, []).size, 0);
  assert.equal(exerciseNotes([], templates, history).get(key), 'Cable 5');
  const split = { exercises: [{ name: key, note: 'Cable 6' }] };
  assert.equal(exerciseNotes([], [...templates, split], history).get(key), 'Cable 6');
});

test('sticky notes survive reload and explicit removal across splits', () => {
  const saved = JSON.parse(JSON.stringify(storeNote([], lift, 'Cable 7')));
  assert.equal(exerciseNotes(saved, [], []).get(key), 'Cable 7');
  const cleared = storeNote(saved, { name: key }, '');
  assert.equal(cleared.length, 1);
  assert.equal(exerciseNotes(cleared, templates, history).get(key), '');
});
