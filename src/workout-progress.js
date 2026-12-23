import { hasSetResult, liftKey, parseMetric } from './workout-history.js';

export function previousWorkoutSets(exercise, historyIndex) {
  const previous = historyIndex.get(liftKey(exercise))?.previous;
  return exercise.sets.map((set, index) => {
    const prior = previous?.get(set.position ?? index);
    return { ...set, kg: prior?.kg ?? set.kg, reps: prior?.reps ?? set.reps, done: false };
  });
}

export function strengthProgress(goal) {
  if (!hasSetResult({ kg: goal.currentWeight, reps: goal.currentReps })
    || !hasSetResult({ kg: goal.goalWeight, reps: goal.goalReps })) return null;
  const weight = parseMetric(goal.currentWeight), reps = parseMetric(goal.currentReps);
  const targetWeight = parseMetric(goal.goalWeight), targetReps = parseMetric(goal.goalReps);
  if (weight >= targetWeight && reps >= targetReps) return 100;
  // Epley performance ratio; unloaded exercises use reps because body mass is unknown.
  const ratio = targetWeight === 0 ? reps / targetReps
    : weight * (1 + reps / 30) / (targetWeight * (1 + targetReps / 30));
  return Math.max(0, Math.min(99, Math.round(ratio * 100)));
}

export function moveExercise(exercises, id, targetIndex) {
  const from = exercises.findIndex(exercise => exercise.id === id);
  if (from < 0 || from === targetIndex) return exercises;
  const result = [...exercises];
  const [exercise] = result.splice(from, 1);
  result.splice(Math.max(0, Math.min(result.length, targetIndex)), 0, exercise);
  return result;
}

export function exerciseOrderChanged(before, after) {
  const oldIds = new Set(before.map(exercise => exercise.id));
  const newIds = new Set(after.map(exercise => exercise.id));
  return before.filter(exercise => newIds.has(exercise.id)).map(exercise => exercise.id).join('\n')
    !== after.filter(exercise => oldIds.has(exercise.id)).map(exercise => exercise.id).join('\n');
}
