import { liftKey, parseMetric, withPrevious } from './workout-history.js';

const roundLoad = (value) => Math.round(value * 100) / 100;

export function createSetAchievement(set, exerciseName) {
  const match = String(set.previous || '').match(/([\d.,]+)\s*kg\s*[×x]\s*(\d+)/i);
  const weight = parseMetric(set.kg);
  const reps = parseMetric(set.reps);
  if (![weight, reps].every(Number.isFinite)) return null;
  if (!match) return {
    isPR: false, kind: 'first', exerciseName, gain: `${weight} KG × ${reps}`, detail: 'FIRST MARK RECORDED',
    headline: 'THE FIRST MARK\nIS CARVED.', message: 'EVERY LEGEND BEGINS WITH A SINGLE RITUAL.',
  };
  const previousWeight = Number(match[1].replace(',', '.'));
  const previousReps = Number(match[2]);
  if (![previousWeight, previousReps].every(Number.isFinite)) return null;
  const weightGain = roundLoad(weight - previousWeight);
  const repGain = reps - previousReps;
  if (weightGain > 0) return {
    isPR: true, kind: 'weight', exerciseName, gain: `+${weightGain} KG${repGain > 0 ? ` · +${repGain} REP${repGain === 1 ? '' : 'S'}` : ''}`,
    detail: `${previousWeight}×${previousReps} → ${weight}×${reps}`,
    headline: 'THE WEIGHT\nBOWS TO YOU.', message: 'ONE STEP CLOSER TO ASCENSION.',
  };
  if (weight === previousWeight && repGain > 0) return {
    isPR: true, kind: 'reps', exerciseName, gain: `+${repGain} REP${repGain === 1 ? '' : 'S'}`,
    detail: `${previousWeight}×${previousReps} → ${weight}×${reps}`,
    headline: 'OLYMPUS\nHAS WITNESSED YOU.', message: 'ONE STEP CLOSER TO ASCENSION.',
  };
  return {
    isPR: false, kind: 'steady', exerciseName, gain: `${weight} KG × ${reps}`, detail: `PREVIOUS ${previousWeight}×${previousReps}`,
    headline: 'THE FORGE\nHONORS PATIENCE.', message: 'LEGENDS ARE BUILT ONE RITUAL AT A TIME. HOLD THE LINE.',
  };
}

// Compare before the new session is inserted into history.
export function summarizeWorkout(item, historyIndex) {
  const counts = { weight: 0, reps: 0, steady: 0, first: 0 };
  let totalReps = 0;
  const lifts = item.exerciseData.map(exercise => {
    const previous = historyIndex.get(liftKey(exercise))?.previous;
    let reps = 0;
    const gains = [];
    for (const set of exercise.sets) {
      const result = createSetAchievement(withPrevious(set, previous?.get(set.position)), exercise.name);
      counts[result.kind]++;
      if (result.isPR) gains.push({ position: set.position, gain: result.gain });
      reps += parseMetric(set.reps);
    }
    totalReps += reps;
    return { id: exercise.id, name: exercise.name, reps, gains };
  });
  return { name: item.name, duration: item.duration, volume: item.volume, lifts, counts, totalReps,
    sets: counts.weight + counts.reps + counts.steady + counts.first };
}
