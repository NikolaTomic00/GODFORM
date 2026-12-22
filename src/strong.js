import Papa from 'papaparse';
import { bestSet, hasSetResult, liftKey } from './workout-history.js';

// Keep machine variants and different grips separate. Match known template aliases only.
export const strongNames = {
  'tricep extension sa': 'Single-Arm Triceps Extension',
  'tricep overhead extension': 'Overhead Triceps Extension',
  't bar row': 'T-Bar Row',
  'shoulder press seated smith': 'Seated Smith Shoulder Press',
  'incline bench press (smith machine)': 'Smith Incline Bench Press',
  'shrug (smith machine)': 'Smith Shrug',
  'lateral raise (cable)': 'Cable Lateral Raise',
  'lat pulldown (machine)': 'Machine Lat Pulldown',
  'chest press nautilus': 'Nautilus Chest Press',
  'crunch (machine)': 'Machine Crunch',
  'preacher curl (barbell)': 'Barbell Preacher Curl',
  'split squat smith titan': 'Smith Split Squat',
  'leg extension 1 leg': 'Single-Leg Extension',
  'romanian deadlift (barbell)': 'Barbell Romanian Deadlift',
  'lying leg curl (machine)': 'Lying Leg Curl',
  'calf press on leg press': 'Calf Press — Leg Press',
};

const fields = 'Date,Workout Name,Duration,Exercise Name,Set Order,Weight,Reps,Distance,Seconds,Notes,Workout Notes,RPE';
const dateFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

function newWorkout(row) {
  const local = row.Date.replace(' ', 'T');
  const time = new Date(local);
  const duration = /^(?:(\d+)h\s*)?(?:(\d+)m\s*)?(?:(\d+)s)?$/.exec(row.Duration);
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/.test(local) || !Number.isFinite(+time)
    || !duration || !row.Duration || !row['Workout Name']) throw new Error('Invalid workout date, name or duration.');
  return {
    id: 'strong-' + local, source: 'Strong', sourceDate: row.Date, completedAt: time.toISOString(),
    name: row['Workout Name'], date: dateFmt.format(time), day: time.toLocaleDateString('en', { weekday: 'long' }),
    duration: row.Duration, durationSeconds: (Number(duration[1]) || 0) * 3600 +
      (Number(duration[2]) || 0) * 60 + (Number(duration[3]) || 0),
    exerciseData: [], claimedSets: 0, prs: 0,
  };
}

export function parseStrong(csv) {
  const { data, errors, meta } = Papa.parse(csv, { header: true, skipEmptyLines: true });
  if (errors.length || !data.length || meta.fields.join(',') !== fields)
    throw new Error('Choose an unmodified Strong CSV export with Date, Weight and Reps.');
  const workouts = new Map();
  for (const row of data) {
    if (!workouts.has(row.Date)) workouts.set(row.Date, newWorkout(row));
    const workout = workouts.get(row.Date);
    if (row['Workout Name'] !== workout.name || row.Duration !== workout.duration)
      throw new Error('Conflicting workout details at ' + row.Date);
    if (row['Workout Notes']) workout.note = row['Workout Notes'];
    const original = row['Exercise Name'];
    if (!original.trim()) throw new Error('Missing exercise at ' + row.Date);
    const key = original.trim().toLowerCase();
    const name = Object.hasOwn(strongNames, key) ? strongNames[key] : original.trim();
    let exercise = workout.exerciseData.find(e => e.sourceName === original);
    if (!exercise) {
      exercise = { name, sourceName: original, id: 'strong-ex-' + workout.exerciseData.length, sets: [] };
      workout.exerciseData.push(exercise);
    }
    const order = row['Set Order'];
    if (order === 'Rest Timer') {
      const prior = exercise.sets.at(-1);
      if (!prior || prior.restSeconds != null || !(+row.Seconds >= 0)) throw new Error('Invalid timer at ' + row.Date);
      prior.restSeconds = Number(row.Seconds);
      exercise.rest = prior.restSeconds;
      continue;
    }
    if (!/^(\d+|D|W|F)$/.test(order) || !row.Weight || !row.Reps || !(+row.Weight >= 0)
      || !Number.isInteger(+row.Reps) || +row.Reps < 0) throw new Error('Invalid set at ' + row.Date);
    const set = {
      position: exercise.sets.length, sourceOrder: order, kg: String(+row.Weight), reps: String(+row.Reps),
      type: ({ D: 'D', W: 'WU', F: 'F' })[order] ?? 'W', claimed: true, rir: null,
    };
    if (row.RPE) {
      set.rpe = Number(row.RPE);
      if (set.rpe >= 0 && set.rpe <= 10) set.rir = 10 - set.rpe;
    }
    if (row.Notes) {
      set.note = row.Notes;
      exercise.note = [exercise.note, row.Notes].filter(Boolean).join('\n');
    }
    if (+row.Seconds) set.seconds = Number(row.Seconds);
    if (+row.Distance) set.distance = Number(row.Distance);
    exercise.sets.push(set);
    workout.claimedSets++;
  }

  const previous = new Map();
  const history = [...workouts.values()].sort((a, b) => a.completedAt.localeCompare(b.completedAt));
  for (const workout of history) {
    let volume = 0;
    workout.exercises = workout.exerciseData.map(exercise => {
      for (const set of exercise.sets) {
        if (!hasSetResult(set)) continue;
        volume += set.kg * set.reps;
        const key = liftKey(exercise) + ':' + set.position;
        const prior = previous.get(key);
        if (prior && (+set.kg > +prior.kg || (set.kg === prior.kg && +set.reps > +prior.reps))) workout.prs++;
        previous.set(key, set);
      }
      const best = bestSet(exercise.sets);
      return [exercise.sets.length + '×', exercise.name, best ? best.kg + ' kg × ' + best.reps : '—'];
    });
    workout.volume = volume.toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' kg';
  }
  return history.reverse();
}

export function strongTotals(items) {
  const totals = { workouts: items.length, sets: 0, reps: 0, timers: 0, drops: 0, rpe: 0, notes: 0, volume: 0 };
  for (const item of items) {
    if (item.note) totals.notes++;
    for (const exercise of item.exerciseData) {
      for (const set of exercise.sets) {
        totals.sets++;
        totals.reps += Number(set.reps);
        totals.volume += set.kg * set.reps;
        if (set.restSeconds != null) totals.timers++;
        if (set.type === 'D') totals.drops++;
        if (set.rpe != null) totals.rpe++;
        if (set.note) totals.notes++;
      }
    }
  }
  totals.volume = Math.round(totals.volume * 1000) / 1000;
  return totals;
}

// PostgreSQL jsonb may reorder object keys.
export function verifyImport(expected, stored) {
  const byId = new Map(stored.map(item => [item.id, item]));
  function matches(a, b) {
    if (a === b) return true;
    return a != null && b != null && typeof a === 'object' && typeof b === 'object'
      && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => matches(a[k], b[k]));
  }
  return expected.every(item => matches(item, byId.get(item.id)));
}
