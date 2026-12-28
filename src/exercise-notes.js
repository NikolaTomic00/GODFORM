import { liftKey } from './workout-history.js';

export function exerciseNotes(saved, templates, history) {
  const notes = new Map();
  for (const exercise of saved) {
    if (exercise.stickyNote != null) notes.set(liftKey(exercise), exercise.stickyNote);
  }
  function recover(exercise) {
    const key = liftKey(exercise);
    if (!notes.has(key) && exercise.note?.trim() && exercise.note !== 'Controlled negative. Earn the next rep.') {
      notes.set(key, exercise.note);
    }
  }
  for (const template of templates) template.exercises.forEach(recover);
  for (const workout of history) workout.exerciseData?.forEach(recover);
  return notes;
}

export function storeNote(entries, { name }, stickyNote) {
  const key = liftKey({ name });
  if (entries.some(entry => liftKey(entry) === key)) {
    return entries.map(entry => liftKey(entry) === key ? { ...entry, stickyNote } : entry);
  }
  return [...entries, { id: 'lift-' + key, name, stickyNote, rest: 180, sets: [] }];
}
