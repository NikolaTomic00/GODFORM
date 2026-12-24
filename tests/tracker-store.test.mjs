import test from 'node:test';
import assert from 'node:assert/strict';
import { createWriter, changesSince } from '../src/tracker-store.js';
import { indexWorkoutHistory, withPrevious } from '../src/workout-history.js';

const initial = { revision: 2, templates: [], goals: [], muted: false, draft: null, history: [] };

test('rapid edits serialize saves without resending all workouts', async () => {
  const calls = [];
  const writer = createWriter(initial, async args => {
    calls.push(args);
    return args.expected_revision + 1;
  }, () => {});
  const first = writer.write({ ...initial, draft: { reps: 1 } });
  writer.write({ ...initial, draft: { reps: 10 } });
  writer.write({ ...initial, draft: { reps: 12 } });
  await first;
  assert.deepEqual(calls.map(c => c.expected_revision), [2, 3]);
  assert.deepEqual(calls[1].changes, { draft: { reps: 12 } });
  const old = { id: 'w1' }, added = { id: 'w2' };
  assert.deepEqual(changesSince({ ...initial, history: [old] },
    { ...initial, history: [added, old] }), { history: [added] });
});

test('lost responses retry with the same request id and conflicts stop writes', async () => {
  const calls = [];
  const states = [];
  const writer = createWriter(initial, async args => {
    calls.push(args);
    if (calls.length === 1) throw new Error('offline');
    if (calls.length === 2) return 3;
    throw new Error('tracker_conflict');
  }, status => states.push(status));
  await writer.write({ ...initial, muted: true });
  assert.equal(states.at(-1), 'error');
  await writer.retry();
  assert.equal(calls[0].request_id, calls[1].request_id);
  assert.equal(writer.isDirty(), false);
  await writer.write({ ...initial, muted: false });
  await writer.retry();
  assert.equal(calls.length, 3);
  assert.equal(states.at(-1), 'conflict');
});

test('previous reps and RIR follow the latest result for each position', () => {
  const workout = sets => ({ exerciseData: [{ name: 'Bench', sets }] });
  const history = [workout([{ position: 0, kg: '50', reps: '8', rir: 1 }]),
    workout([{ position: 1, kg: '45', reps: '10', rir: 2 }])];
  const lift = indexWorkoutHistory(history).get('bench');
  assert.deepEqual(withPrevious({}, lift.previous.get(1)), { previous: '45 kg × 10', previousRir: 2 });
  assert.equal(lift.latest.reps, '8');
});

test('standalone restart retries the original request before newer offline edits', async () => {
  let record;
  const persist = async state => { record = structuredClone(state); };
  const statuses = [];
  const writer = createWriter(initial, async () => { throw Error('offline'); },
    status => statuses.push(status), { persist });
  await writer.write({ ...initial, goals: [{ id: 'body-weight', start: 94 }] });
  const id = record.pending.args.request_id;
  await writer.write({ ...initial, goals: [{ id: 'body-weight', start: 93 }] });
  assert.equal(statuses.at(-1), 'queued');
  const sent = [];
  const restored = createWriter({ ...record.latest, revision: record.revision }, async args => {
    sent.push(args);
    return args.expected_revision + 1;
  }, status => statuses.push(status), { persist, recovery: record });
  await restored.write(record.latest);
  assert.equal(sent[0].request_id, id);
  assert.deepEqual(sent[1].changes, { goals: [{ id: 'body-weight', start: 93 }] });
  assert.equal(record.revision, 4);
  assert.equal(record.pending, null);
  assert.equal(statuses.at(-1), 'saved');
});
