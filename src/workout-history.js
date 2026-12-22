export const parseMetric = (value) => String(value ?? '').trim() === ''
  ? NaN
  : Number(String(value).replace(',', '.'));

export const hasSetResult = (set) => parseMetric(set?.kg) >= 0
  && Number.isFinite(parseMetric(set?.kg))
  && Number.isInteger(parseMetric(set?.reps)) && parseMetric(set?.reps) > 0;

export const liftKey = (exercise) => exercise.name.trim().toLowerCase();

export function bestSet(sets) {
  return sets.reduce((best, set) => {
    if (!hasSetResult(set)) return best;
    if (!best) return set;
    const weightDifference = parseMetric(set.kg) - parseMetric(best.kg);
    return weightDifference > 0 || (weightDifference === 0 && parseMetric(set.reps) > parseMetric(best.reps))
      ? set : best;
  }, undefined);
}

// History is newest first. Each position can have a different source workout.
export function indexWorkoutHistory(history, demoIds = new Set()) {
  const lifts = new Map();
  for (const workout of history) {
    if (demoIds.has(workout.id)) continue;
    const exercises = workout.exerciseData ?? (workout.exercises ?? []).flatMap(([, name, summary]) => {
      const match = summary.match(/^([\d.,]+)\s*kg\s*[×x]\s*(\d+)$/i);
      return match ? [{ name, sets: [{ kg: match[1], reps: match[2] }], summaryOnly: true }] : [];
    });
    for (const exercise of exercises) {
      const best = bestSet(exercise.sets);
      if (!best) continue;
      const key = liftKey(exercise);
      const lift = lifts.get(key) ?? { latest: best, baseline: best, previous: new Map() };
      lift.baseline = best;
      if (!exercise.summaryOnly) {
        exercise.sets.forEach((set, index) => {
          const position = set.position ?? index;
          if (hasSetResult(set) && !lift.previous.has(position)) lift.previous.set(position, set);
        });
      }
      lifts.set(key, lift);
    }
  }
  return lifts;
}

export function withPrevious(set, previous) {
  return {
    ...set,
    previous: previous ? `${previous.kg} kg × ${previous.reps}` : '—',
    previousRir: previous?.rir,
  };
}
