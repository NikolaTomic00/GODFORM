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

function parseBestSet(summary) {
  const match = summary?.match(/^([\d.,]+)\s*kg\s*[×x]\s*(\d+)$/i);
  return match ? { kg: match[1], reps: match[2] } : null;
}

export function workoutEditDraft(item) {
  const summaryOnly = !item.exerciseData;
  const exercises = summaryOnly
    ? (item.exercises ?? []).flatMap(([, name, summary], index) => {
      const set = parseBestSet(summary);
      return set ? [{ id: `summary-${index}`, summaryIndex: index, name, sets: [set] }] : [];
    })
    : item.exerciseData;
  return {
    historyId: item.id,
    name: item.name,
    god: 'WORKOUT HISTORY',
    quote: [item.day, item.date, item.duration].filter(Boolean).join(' · '),
    summaryOnly,
    exercises: exercises.map((exercise, exerciseIndex) => ({
      ...exercise,
      id: exercise.id ?? `recorded-${exerciseIndex}`,
      sets: exercise.sets.map((set, index) => ({
        ...set, id: `recorded-${exerciseIndex}-${index}`, position: set.position ?? index,
        importedZero: item.source === 'Strong' && parseMetric(set.reps) === 0,
        kg: String(set.kg ?? ''), reps: String(set.reps ?? ''), type: set.type ?? 'W', done: false,
      })),
    })),
  };
}

export function canSaveWorkoutEdit(draft) {
  const sets = draft.exercises.flatMap((exercise) => exercise.sets);
  return sets.length > 0 && sets.every(set => hasSetResult(set)
    || (set.importedZero && parseMetric(set.reps) === 0 && hasSetResult({ ...set, reps: 1 })));
}

export function applyWorkoutEdit(item, draft) {
  if (!canSaveWorkoutEdit(draft)) return item;
  if (draft.summaryOnly) {
    const edited = new Map(draft.exercises.map((exercise) => [exercise.summaryIndex, exercise.sets[0]]));
    return { ...item, exercises: item.exercises.map(([count, name, summary], index) => {
      const set = edited.get(index);
      return [count, name, set ? `${set.kg} kg × ${set.reps}` : summary];
    }) };
  }

  const exerciseData = item.exerciseData.map((exercise, index) => ({
    ...exercise,
    sets: exercise.sets.map((set, setIndex) => {
      const { kg, reps, rir, type } = draft.exercises[index].sets[setIndex];
      return { ...set, kg, reps, rir, type };
    }),
  }));
  const sets = exerciseData.flatMap((exercise) => exercise.sets);
  const volume = sets.reduce((sum, set) => sum + parseMetric(set.kg) * parseMetric(set.reps), 0);
  return {
    ...item, exerciseData, volume: `${Math.round(volume).toLocaleString()} kg`,
    exercises: exerciseData.map((exercise) => {
      const best = bestSet(exercise.sets);
      return [`${exercise.sets.length}×`, exercise.name, best ? `${best.kg} kg × ${best.reps}` : '—'];
    }),
  };
}

function workoutTime(workout) {
  const timestamp = Date.parse(workout.completedAt);
  if (Number.isFinite(timestamp)) return timestamp;
  const legacy = /^h-(\d{13})$/.exec(workout.id);
  return legacy ? Number(legacy[1]) : null;
}

// History is newest first. Each position can have a different source workout.
export function indexWorkoutHistory(history, demoIds = new Set()) {
  const lifts = new Map();
  for (const workout of history) {
    if (demoIds.has(workout.id)) continue;
    const exercises = workout.exerciseData ?? (workout.exercises ?? []).flatMap(([, name, summary]) => {
      const set = parseBestSet(summary);
      return set ? [{ name, sets: [set], summaryOnly: true }] : [];
    });
    for (const exercise of exercises) {
      const recorded = exercise.sets.map((set, index) => ({ ...set, position: set.position ?? index }));
      const sets = recorded.filter(hasSetResult);
      const best = bestSet(sets);
      if (!best) continue;
      const key = liftKey(exercise);
      const lift = lifts.get(key) ?? { latest: best, baseline: best, previous: new Map(), sessions: [] };
      const session = {
        id: `${workout.id}-${exercise.id ?? key}`, name: workout.name, label: workout.date,
        timestamp: workoutTime(workout), sets, best, summaryOnly: Boolean(exercise.summaryOnly),
        recorded, note: exercise.note, sourceName: exercise.sourceName,
        volume: exercise.summaryOnly ? null : sets.reduce((sum, set) => sum + parseMetric(set.kg) * parseMetric(set.reps), 0),
        reps: exercise.summaryOnly ? null : sets.reduce((sum, set) => sum + parseMetric(set.reps), 0),
      };
      lift.sessions.push(session);
      lift.baseline = best;
      if (!exercise.summaryOnly) {
        lift.latestDetailed ??= session;
        sets.forEach((set) => {
          if (!lift.previous.has(set.position)) lift.previous.set(set.position, set);
        });
      }
      lifts.set(key, lift);
    }
  }
  return lifts;
}

export function setsForExercise(entry, lift) {
  if (!lift?.latestDetailed) {
    if (!lift) return entry.sets;
    return [lift.latest];
  }
  const count = Math.max(...lift.latestDetailed.sets.map((set) => set.position)) + 1;
  return Array.from({ length: count }, (_, position) => lift.previous.get(position));
}

export function monthlyExerciseTotals(sessions) {
  const months = new Map();
  for (const session of sessions) {
    if (session.timestamp === null) continue;
    const date = new Date(session.timestamp);
    const key = date.getFullYear() * 12 + date.getMonth();
    const month = months.get(key) ?? { key, timestamp: new Date(date.getFullYear(), date.getMonth(), 1).getTime(),
      sessions: 0, detailed: 0, volume: 0, sets: 0, best: session.best };
    month.sessions += 1;
    month.best = bestSet([month.best, session.best]);
    if (!session.summaryOnly) {
      month.detailed += 1;
      month.sets += session.sets.length;
      month.volume += session.volume;
    }
    months.set(key, month);
  }
  return [...months.values()].sort((a, b) => b.key - a.key).map((month) => ({
    ...month,
    previous: months.get(month.key - 1),
  }));
}

export function withPrevious(set, previous) {
  return {
    ...set,
    previous: previous ? `${previous.kg} kg × ${previous.reps}` : '—',
    previousRir: previous?.rir,
  };
}
