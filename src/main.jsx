import WorkoutCelebration from './workout-celebration';
import { createSetAchievement, summarizeWorkout } from './workout-summary';
import { exerciseNotes, storeNote } from './exercise-notes.js';
import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createPortal } from 'react-dom';
import {
  Archive, ArrowLeft, CalendarDays, ChevronDown, CircleUserRound, Check, Clock3, Dumbbell,
  History, LogOut, MoreHorizontal, Plus, RotateCcw, Search,
  ShieldCheck, Sparkles, Target, TimerReset, Trash2, TrendingUp, Trophy, Volume2, VolumeX, X, Zap,
} from 'lucide-react';
import { Utensils, Footprints } from 'lucide-react';
import StepsScreen from './steps-screen';
import Nutrition from './nutrition';
import { weightId } from './weight';
import { templates } from './data';
import { CloudApp, useCloudSave } from './cloud';
import { olympusAudio } from './audio';
import { applyWorkoutEdit, bestSet, canSaveWorkoutEdit, hasSetResult, indexWorkoutHistory, liftKey, parseMetric,
  setsForExercise, withPrevious, workoutEditDraft } from './workout-history';
import { ExerciseAnalytics } from './exercise-analytics';
import { HistoryCalendar, workoutDay } from './history-calendar';
import { previousWorkoutSets, strengthProgress, exerciseOrderChanged, moveExercise } from './workout-progress';
import './styles.css';
import { setupCaret } from './caret.mjs';

const deepClone = (value) => JSON.parse(JSON.stringify(value));
const pad = (n) => String(n).padStart(2, '0');
const formatElapsed = (seconds) => `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
const formatTimer = (seconds) => `${Math.floor(seconds / 60)}:${pad(seconds % 60)}`;
const roundLoad = (value) => Math.round(value * 100) / 100;
const makeId = () => globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const emptySet = () => ({ id: makeId(), type: 'W', kg: '', reps: '', rir: 0, done: false });
function buildLibrary(program, history, customExercises) {
  const entries = new Map();
  for (const template of [...program, ...templates]) {
    for (const ex of template.exercises) {
      if (!entries.has(liftKey(ex))) entries.set(liftKey(ex), ex);
    }
  }
  for (const item of history) {
    for (const ex of item.exerciseData ?? []) {
      const key = liftKey(ex);
      const entry = entries.get(key) ?? { ...ex, id: 'lift-' + key, rest: ex.rest ?? 180 };
      if (!entries.has(key) || (ex.sourceName && !entry.sourceName)) {
        entries.set(key, { ...entry, sourceName: ex.sourceName });
      }
    }
  }
  for (const exercise of customExercises) {
    if (!entries.has(liftKey(exercise))) entries.set(liftKey(exercise), exercise);
  }
  return [...entries.values()].sort((a, b) => a.name.localeCompare(b.name));
}


const templateSnapshot = (template) => ({
  id: template.id,
  name: template.name,
  exercises: template.exercises.map((exercise) => ({ id: exercise.id, name: exercise.name, setCount: exercise.sets.length })),
});

function prepareWorkout(template, historyIndex) {
  const workout = deepClone(template);
  workout._templateSnapshot = template.id === 'empty' ? null : templateSnapshot(template);
  workout._sourceTemplateId = template.sourceTemplateId || template.id;
  workout.exercises = workout.exercises.map((exercise) => ({
    ...exercise,
    sets: previousWorkoutSets(exercise, historyIndex),
  }));
  return workout;
}

function getTemplateChanges(workout) {
  const original = workout?._templateSnapshot;
  if (!original) return [];
  const currentById = new Map(workout.exercises.map((exercise) => [exercise.id, exercise]));
  const originalById = new Map(original.exercises.map((exercise) => [exercise.id, exercise]));
  const changes = [];
  workout.exercises.forEach((exercise) => {
    const before = originalById.get(exercise.id);
    if (!before) changes.push({ type: 'added', title: 'EXERCISE ADDED', detail: exercise.name });
    else if (exercise.sets.length !== before.setCount) {
      const difference = exercise.sets.length - before.setCount;
      changes.push({ type: difference > 0 ? 'added' : 'removed', title: `${difference > 0 ? '+' : '−'}${Math.abs(difference)} SET${Math.abs(difference) === 1 ? '' : 'S'}`, detail: exercise.name });
    }
  });
  original.exercises.forEach((exercise) => {
    if (!currentById.has(exercise.id)) changes.push({ type: 'removed', title: 'EXERCISE REMOVED', detail: exercise.name });
  });
  if (exerciseOrderChanged(original.exercises, workout.exercises)) {
    changes.push({ type: 'reordered', title: 'EXERCISE ORDER CHANGED', detail: workout.exercises.map(exercise => exercise.name).join(' → ') });
  }
  return changes;
}

function saveTemplate(template, sourceExercises) {
  const exercises = sourceExercises.map((exercise) => ({
    ...exercise,
    sets: exercise.sets.map(({ id, kg, reps, rir, type }) => ({ id, kg, reps, rir, type, done: false })),
  }));
  const setCount = exercises.reduce((total, exercise) => total + exercise.sets.length, 0);
  const label = template.subtitle?.split('·')[0]?.trim() || 'Custom ritual';
  return { ...template, exercises, subtitle: `${label} · ${setCount} sets` };
}

function calculateRepPath(goal) {
  let weight = parseMetric(goal.currentWeight);
  let reps = parseMetric(goal.currentReps);
  const goalWeight = parseMetric(goal.goalWeight);
  const goalReps = parseMetric(goal.goalReps);
  const load = Math.max(.25, parseMetric(goal.load) || 2.5);
  if (![weight, reps, goalWeight, goalReps].every(Number.isFinite) || weight < 0 || reps <= 0 || goalWeight < 0 || goalReps <= 0) return [];
  if (weight > goalWeight) {
    return Array.from({ length: Math.min(200, Math.max(0, Math.ceil(goalReps - reps))) }, (_, index) =>
      ({ weight, reps: Math.min(goalReps, reps + index + 1) }));
  }
  if (weight === goalWeight && reps >= goalReps) return [];
  const path = [];
  let guard = 0;
  while ((weight < goalWeight || (weight === goalWeight && reps < goalReps)) && guard < 200) {
    if (weight === goalWeight) reps = Math.min(reps + 1, goalReps);
    else if (reps < 8) reps += 1;
    else { weight = Math.min(roundLoad(weight + load), goalWeight); reps = 5; }
    path.push({ weight, reps });
    guard += 1;
  }
  return path;
}

function BrandMark({ compact = false }) {
  return <div className={`brand-mark ${compact ? 'compact' : ''}`}><span className="brand-spear">Ψ</span><span>ASCENSION</span></div>;
}

function SoundToggle({ muted, onToggle }) {
  return <button className={`icon-button sound-toggle ${muted ? 'muted' : ''}`} onClick={onToggle} aria-label={muted ? 'Enable Olympus audio' : 'Mute Olympus audio'} title={muted ? 'Unmute Olympus audio' : 'Mute Olympus audio'}>
    {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
  </button>;
}

function ProfileSheet({ email, nickname, saveNickname, onClose, logout, canLogout }) {
  const [value, setValue] = useState(nickname);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const name = value.trim();
  const canSave = name && name !== nickname && !saving;

  async function submit(event) {
    event.preventDefault();
    if (!canSave) return;
    setSaving(true);
    setError('');
    try {
      await saveNickname(name);
      onClose();
    } catch {
      setSaving(false);
      setError('Could not save your nickname. Please try again.');
    }
  }

  return <WorkflowSheet className="profile-sheet" title="Profile" onClose={() => { if (!saving) onClose(); }}>
    <div className="profile-identity"><CircleUserRound size={34} />
      <div><strong>{nickname || 'Choose a nickname'}</strong><small>{email}</small></div>
    </div>
    <form onSubmit={submit}>
      <label className="template-name-field"><span>Nickname</span>
        <input autoFocus autoComplete="nickname" maxLength={24} required disabled={saving}
          placeholder="Your nickname" value={value} onChange={event => setValue(event.target.value)} />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="sheet-primary" disabled={!canSave}>{saving ? 'Saving…' : 'Save nickname'}</button>
    </form>
    <button className="sheet-cancel" disabled={!canLogout || saving} onClick={logout}>
      <LogOut size={15} /> {canLogout ? 'Sign out' : 'Waiting for save'}
    </button>
  </WorkflowSheet>;
}

function App({ initial, email, nickname, saveNickname, logout, reload }) {
  const [tab, setTab] = useState(initial.draft?.active.historyId ? 'history' : 'workout');
  const [active, setActive] = useState(initial.draft?.active ?? null);
  const [editingTemplate, setEditingTemplate] = useState(initial.draft?.editingTemplate ?? false);
  const [templateAction, setTemplateAction] = useState(null);
  const [now, setNow] = useState(Date.now);
  const [rest, setRest] = useState(initial.draft?.rest ?? null);
  const [sheet, setSheet] = useState(null);
  const [toast, setToast] = useState('');
  const [recap, setRecap] = useState(null);
  const [prCelebration, setPrCelebration] = useState(null);
  const [soundMuted, setSoundMuted] = useState(initial.muted);
  const [programTemplates, setProgramTemplates] = useState(initial.templates);
  const [customExercises, setCustomExercises] = useState(initial.exercises ?? []);
  const [goals, setGoals] = useState(initial.goals);
  const weight = goals.find(goal => goal.id === weightId) ?? { id: weightId };
  const strengthGoals = goals.filter(goal => goal.id !== weightId);
  function saveWeight(update) {
    setGoals([...strengthGoals, { ...weight, ...update }]);
  }
  const [history, setHistory] = useState(initial.history);
  const historyIndex = useMemo(() => indexWorkoutHistory(history), [history]);
  const notes = useMemo(() => exerciseNotes(customExercises, programTemplates, history),
    [customExercises, programTemplates, history]);
  const withNotes = template => ({
    ...template,
    exercises: template.exercises.map(ex => ({ ...ex, note: notes.get(liftKey(ex)) ?? '' })),
  });
  const library = useMemo(() => buildLibrary(programTemplates, history, customExercises), [programTemplates, history, customExercises]);
  const historyEditId = active?.historyId;
  const previousWorkouts = useMemo(() => {
    if (!historyEditId) return historyIndex;
    const position = history.findIndex((item) => item.id === historyEditId);
    return indexWorkoutHistory(position < 0 ? [] : history.slice(position + 1));
  }, [history, historyEditId, historyIndex]);

  const elapsed = active?.startedAt ? Math.max(0, Math.floor((now - active.startedAt) / 1000)) : 0;
  useEffect(() => {
    if (!active?.startedAt && !rest?.endsAt) return;
    // Mobile browsers can freeze timers while locked. Re-read the wall clock
    // on wake instead of waiting for the suspended interval to fire.
    let interval;
    const tick = () => setNow(Date.now());
    function syncClock() {
      clearInterval(interval);
      tick();
      if (document.visibilityState !== 'hidden') interval = setInterval(tick, 1000);
    }
    syncClock();
    document.addEventListener('visibilitychange', syncClock);
    document.addEventListener('resume', syncClock);
    window.addEventListener('pageshow', syncClock);
    window.addEventListener('focus', syncClock);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', syncClock);
      document.removeEventListener('resume', syncClock);
      window.removeEventListener('pageshow', syncClock);
      window.removeEventListener('focus', syncClock);
    };
  }, [active?.startedAt, rest?.endsAt]);
  useEffect(() => { olympusAudio.setMuted(soundMuted); }, [soundMuted]);

  // Store deadlines once. Ticking clocks never trigger database writes.
  const snapshot = useMemo(() => ({
    exercises: customExercises, templates: programTemplates, goals, history, muted: soundMuted,
    draft: active === initial.draft?.active && rest === initial.draft?.rest
      ? initial.draft : active ? { active, editingTemplate, rest } : null,
  }), [customExercises, programTemplates, goals, history, soundMuted, active, editingTemplate, rest, initial]);
  const { status, retry } = useCloudSave(initial, snapshot, reload);
  const startRest = exercise => {
    const time = Date.now();
    setNow(time);
    setRest({ total: exercise.rest, endsAt: time + exercise.rest * 1000, exercise: exercise.name });
  };

  const availableTemplates = programTemplates.filter(item => !item.archived);
  const selectedIndex = availableTemplates.findIndex(item => item.id === templateAction?.template.id);

  function moveTemplate(direction) {
    const neighbor = availableTemplates[selectedIndex + direction];
    if (!neighbor || selectedIndex < 0) return;
    const selected = availableTemplates[selectedIndex];
    setProgramTemplates(items => items.map(item => {
      if (item.id === selected.id) return neighbor;
      if (item.id === neighbor.id) return selected;
      return item;
    }));
    setTemplateAction(null);
  }

  function duplicateTemplate() {
    const original = availableTemplates[selectedIndex];
    const copy = deepClone(original);
    copy.id = makeId();
    copy.name = original.name + ' (Copy)';
    setProgramTemplates(items => items.flatMap(item => item.id === original.id ? [item, copy] : [item]));
    setTemplateAction(null);
    flash('Template duplicated');
  }

  function setArchived(id, archived) {
    setProgramTemplates(items => items.map(item => item.id === id ? { ...item, archived } : item));
    setTemplateAction(null);
  }

  const flash = (text) => {
    setToast(text);
    window.setTimeout(() => setToast(''), 2200);
  };

  const createExercise = (name) => {
    const entry = { id: makeId(), name: name.trim(), rest: 180, sets: [emptySet()] };
    setCustomExercises(items => [...items, entry]);
    return entry;
  };

  const startWorkout = (template) => {
    const source = template || { id: 'empty', name: 'UNTITLED ODYSSEY', god: 'FREESTYLE', quote: 'Begin. The path will appear.', exercises: [] };
    olympusAudio.playStart();
    const startedAt = Date.now();
    setNow(startedAt);
    setActive({ ...prepareWorkout(withNotes(source), historyIndex), startedAt }); setRest(null); setSheet(null);
  };

  const editTemplate = (template) => {
    setEditingTemplate(true);
    setActive(deepClone(template ? withNotes(template) : {
      id: makeId(), name: 'NEW TEMPLATE', god: 'FORGED RITUAL', quote: '', exercises: [],
    }));
  };

  const finishTemplateEdit = () => {
    const { pendingNotes = [], ...template } = active;
    const updated = saveTemplate(template, active.exercises);
    setCustomExercises(entries => pendingNotes.reduce((items, ex) =>
      updated.exercises.some(item => liftKey(item) === liftKey(ex))
        ? storeNote(items, ex, ex.stickyNote) : items, entries));
    setProgramTemplates((items) => items.some((item) => item.id === updated.id)
      ? items.map((item) => item.id === updated.id ? updated : item)
      : [...items, updated]);
    setActive(null);
    setEditingTemplate(false);
    flash('Template saved');
  };

  const saveHistoryEdit = () => {
    if (!historyEditId || !canSaveWorkoutEdit(active)) return;
    setHistory((items) => items.map((item) => {
      if (item.id !== historyEditId) return item;
      const updated = applyWorkoutEdit(item, active);
      if (!updated.exerciseData) return updated;
      const prs = updated.exerciseData.reduce((total, exercise) => {
        const lift = previousWorkouts.get(liftKey(exercise));
        return total + exercise.sets.filter((set, index) =>
          createSetAchievement(withPrevious(set, lift?.previous.get(set.position ?? index)), exercise.name)?.isPR
        ).length;
      }, 0);
      return { ...updated, prs: Math.min(9, prs) };
    }));
    setActive(null);
    setSheet(null);
  };

  const toggleSound = () => {
    olympusAudio.setMuted(!soundMuted);
    if (soundMuted) olympusAudio.playToggle();
    setSoundMuted(!soundMuted);
  };

  const updateSet = (exerciseId, setId, key, value) => setActive((workout) => ({
    ...workout,
    exercises: workout.exercises.map((ex) => ex.id !== exerciseId ? ex : {
      ...ex, sets: ex.sets.map((set) => set.id !== setId ? set : { ...set, [key]: value }),
    }),
  }));

  const completeSet = (exercise, set) => {
    const nextDone = !set.done;
    updateSet(exercise.id, set.id, 'done', nextDone);
    if (nextDone) {
      startRest(exercise);
      const achievement = createSetAchievement(set, exercise.name);
      if (achievement) {
        olympusAudio.playClaim(achievement.isPR);
        setPrCelebration({ ...achievement, id: Date.now() });
        navigator.vibrate?.(achievement.isPR ? [70, 45, 130] : [60, 35, 80]);
      }
    }
  };

  const addSet = (exerciseId) => setActive((workout) => ({
    ...workout,
    exercises: workout.exercises.map((ex) => {
      if (ex.id !== exerciseId) return ex;
      const previous = editingTemplate ? null : historyIndex.get(liftKey(ex))?.previous.get(ex.sets.length);
      const set = emptySet();
      if (previous) { set.kg = previous.kg; set.reps = previous.reps; }
      return { ...ex, sets: [...ex.sets, set] };
    }),
  }));

  const removeSet = (exerciseId, setId) => setActive((workout) => ({
    ...workout,
    exercises: workout.exercises.map((ex) => ex.id !== exerciseId ? ex : { ...ex, sets: ex.sets.filter((s) => s.id !== setId) }),
  }));

  const saveExerciseNote = (exerciseId, note) => {
    const target = active.exercises.find(ex => ex.id === exerciseId);
    setActive(workout => ({
      ...workout,
      ...(editingTemplate && { pendingNotes: storeNote(workout.pendingNotes ?? [], target, note) }),
      exercises: workout.exercises.map(ex => liftKey(ex) === liftKey(target) ? { ...ex, note } : ex),
    }));
    if (!editingTemplate && !historyEditId) {
      setCustomExercises(entries => storeNote(entries, target, note));
    }
  };

  const finishWorkout = (updateStructure = false) => {
    const completedAt = new Date();
    const allSets = active.exercises.flatMap((exercise) => exercise.sets.map((set, position) =>
      withPrevious(set, historyIndex.get(liftKey(exercise))?.previous.get(position))));
    const doneSets = allSets.filter((set) => set.done);
    const recordedSets = allSets.filter(hasSetResult);
    const volume = recordedSets.reduce((sum, set) => sum + parseMetric(set.kg) * parseMetric(set.reps), 0);
    const exerciseData = active.exercises.map((exercise) => {
      const sets = exercise.sets.flatMap((set, position) => hasSetResult(set) ? [{
        position, kg: String(set.kg), reps: String(set.reps), rir: Number(set.rir) || 0,
        claimed: Boolean(set.done), type: set.type,
      }] : []);
      return { id: exercise.id, name: exercise.name, note: exercise.note, rest: exercise.rest, sets };
    }).filter((exercise) => exercise.sets.length);
    const item = {
      id: `h-${completedAt.getTime()}`, name: active.name, templateId: active._templateSnapshot?.id,
      completedAt: completedAt.toISOString(), startedAt: active.startedAt, durationSeconds: elapsed,
      god: active.god, quote: active.quote,
      date: new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short' }).format(completedAt),
      day: new Intl.DateTimeFormat('en', { weekday: 'long' }).format(completedAt),
      duration: elapsed < 3600 ? `${Math.max(1, Math.round(elapsed / 60))}m` : `${Math.floor(elapsed / 3600)}h ${Math.round((elapsed % 3600) / 60)}m`,
      volume: `${Math.round(volume).toLocaleString()} kg`,
      prs: Math.min(9, recordedSets.filter((set) => createSetAchievement(set, '')?.isPR).length),
      claimedSets: doneSets.length, exerciseData,
      exercises: exerciseData.map((exercise) => {
        const best = bestSet(exercise.sets);
        return [`${exercise.sets.length}×`, exercise.name, best ? `${best.kg} kg × ${best.reps}` : '—'];
      }),
    };
    const templateId = active._templateSnapshot?.id;
    if (templateId && updateStructure) {
      setProgramTemplates((items) => items.map((template) => template.id === templateId
        ? saveTemplate(template, active.exercises) : template));
    }
    setPrCelebration(null);
    setRecap(summarizeWorkout(item, historyIndex));
    olympusAudio.playFinish();
    setHistory((items) => [item, ...items]);
    setActive(null); setRest(null); setTab('history'); setSheet(null);
  };

  const requestFinish = () => {
    setRest(null);
    setSheet(getTemplateChanges(active).length ? 'template-changes' : 'finish');
  };

  const topbar = <header className="topbar"><BrandMark compact />
    <div className="topbar-actions">
      <SoundToggle muted={soundMuted} onToggle={toggleSound} />
      <button className="profile-button" aria-haspopup="dialog" title="Profile" onClick={() => setSheet('account')}>
        <CircleUserRound size={20} /><span>{nickname || 'Profile'}</span>
      </button>
    </div>
  </header>;

  return (
    <main className="site-shell">
      <div className="ambient ambient-one" /><div className="ambient ambient-two" />
      <aside className="desktop-story">
        <BrandMark />
        <div className="story-copy">
          <span className="eyebrow"><Sparkles size={14} /> The divine training log</span>
          <h1>FORGE<br /><em>YOUR</em><br />LEGEND.</h1>
          <p>Every rep is a vote for the god you are becoming.</p>
          <div className="story-stats"><span><b>{availableTemplates.length}</b> Sacred splits</span><i /><span><b>{availableTemplates.reduce((sum, template) => sum + templateSetCount(template), 0)}</b> Total sets</span></div>
        </div>
        <p className="desktop-note">Designed for the ritual. Built for the result.</p>
      </aside>

      <section className="phone-frame">
        <div className="phone-speaker" />
        <div className={`app-screen ${active ? 'workout-active' : ''}`}>
          {active ? (
            <WorkoutScreen
              workout={active} notes={notes} library={library} createExercise={createExercise} editing={editingTemplate || Boolean(historyEditId)} historyIndex={previousWorkouts}
              programTemplates={programTemplates} elapsed={elapsed} startRest={startRest}
              onBack={() => setSheet(historyEditId ? 'discard-history' : editingTemplate ? 'discard-template' : 'discard')}
              onFinish={historyEditId ? saveHistoryEdit : editingTemplate ? finishTemplateEdit : requestFinish}
              updateSet={updateSet} completeSet={completeSet} addSet={addSet} removeSet={removeSet} saveNote={saveExerciseNote}
              setActive={setActive} soundMuted={soundMuted} onToggleSound={toggleSound}
            />
          ) : tab === 'workout' ? (
            <StartScreen topbar={topbar} templates={availableTemplates} startWorkout={startWorkout} editTemplate={editTemplate}
              archived={programTemplates.filter(item => item.archived)} onRestore={id => setArchived(id, false)}
              onDelete={template => setTemplateAction({ type: 'delete', template })}
              onTemplateAction={(template) => setTemplateAction({ type: 'menu', template })} />
          ) : tab === 'steps' ? (
            <StepsScreen topbar={topbar} data={weight} save={saveWeight} />
          ) : tab === 'weight' ? (
            <Nutrition topbar={topbar} data={weight} save={saveWeight} Sheet={WorkflowSheet} />
          ) : tab === 'history' ? (
            <HistoryScreen topbar={topbar}
              historyIndex={historyIndex} items={history} archived={programTemplates.filter(item => item.archived)} templates={availableTemplates} startWorkout={startWorkout}
              editWorkout={(item) => setActive(workoutEditDraft(item))} />
          ) : (
            <StrengthScreen library={library} createExercise={createExercise} topbar={topbar} templates={availableTemplates} goals={strengthGoals} setGoals={setGoals}
              historyIndex={historyIndex} />
          )}
          {!active && <BottomNav tab={tab} setTab={setTab} />}
          {rest && active && <RestDock rest={rest} now={now} setRest={setRest} />}
          {status === 'saving' && <div className="save-indicator" role="status">Saving…</div>}
          {status === 'queued' && <div className="save-indicator" role="status">Saved on device · Sync pending</div>}
          {toast && <div className="toast"><ShieldCheck size={16} />{toast}</div>}
          {prCelebration && <PRCelebration key={prCelebration.id} achievement={prCelebration} onClose={() => setPrCelebration(null)} />}
        </div>
      </section>

      {sheet === 'account' && <ProfileSheet email={email} nickname={nickname} saveNickname={saveNickname}
        logout={logout} canLogout={status === 'saved'} onClose={() => setSheet(null)} />}
      {status === 'error' && <div className="save-warning" role="alert">Changes not saved. Keep this tab open.
        <button onClick={retry}>Retry</button></div>}
      {status === 'conflict' && <div className="save-warning" role="alert">Another device saved changes. Reloading discards unsaved edits here.
        <button onClick={reload}>Load saved version</button></div>}
      {recap && <WorkoutCelebration recap={recap} onClose={() => setRecap(null)} />}
      {sheet === 'finish' && <ConfirmSheet title="Complete the ritual?" body="Every recorded set will enter History, even if it was not claimed." primary="Save workout" onPrimary={() => finishWorkout(false)} onClose={() => setSheet(null)} />}
      {sheet === 'template-changes' && <TemplateChangesSheet changes={getTemplateChanges(active)} onUpdate={() => finishWorkout(true)} onFinish={() => finishWorkout(false)} onClose={() => setSheet(null)} />}
      {sheet === 'discard' && <ConfirmSheet danger title="Leave this workout?" body="The current workout will be discarded. Your legend deserves a finished chapter." primary="Discard workout" onPrimary={() => { setActive(null); setRest(null); setSheet(null); }} onClose={() => setSheet(null)} />}
      {sheet === 'discard-template' && <ConfirmSheet danger title="Discard template edits?" primary="Discard changes" cancel="Keep editing"
        onPrimary={() => { setActive(null); setEditingTemplate(false); setSheet(null); }} onClose={() => setSheet(null)} />}
      {sheet === 'discard-history' && <ConfirmSheet danger title="Discard workout edits?" primary="Discard changes" cancel="Keep editing"
        onPrimary={() => { setActive(null); setSheet(null); }} onClose={() => setSheet(null)} />}
      {templateAction?.type === 'menu' && <OptionsSheet title={templateAction.template.name} onClose={() => setTemplateAction(null)} options={[
        { label: 'Edit Template', onClick: () => { editTemplate(templateAction.template); setTemplateAction(null); } },
        { label: 'Rename', onClick: () => setTemplateAction({ ...templateAction, type: 'rename' }) },
        { label: 'Move Template Up', disabled: selectedIndex <= 0, onClick: () => moveTemplate(-1) },
        { label: 'Move Template Down', disabled: selectedIndex >= availableTemplates.length - 1, onClick: () => moveTemplate(1) },
        { label: 'Duplicate Template', onClick: duplicateTemplate },
        { label: 'Archive', onClick: () => setArchived(templateAction.template.id, true) },
        { label: 'Delete', danger: true, onClick: () => setTemplateAction({ ...templateAction, type: 'delete' }) },
      ]} />}
      {templateAction?.type === 'rename' && <RenameTemplateSheet template={templateAction.template}
        onClose={() => setTemplateAction(null)} onSave={({ name, god }) => {
          setProgramTemplates((items) => items.map((item) => item.id === templateAction.template.id ? { ...item, name, god } : item));
          setTemplateAction(null);
        }} />}
      {templateAction?.type === 'delete' && <ConfirmSheet danger title="Permanently delete template?" body={templateAction.template.name}
        primary="Delete template" cancel="Cancel" onClose={() => setTemplateAction(null)} onPrimary={() => {
          setProgramTemplates((items) => items.filter((item) => item.id !== templateAction.template.id));
          setTemplateAction(null);
        }} />}
    </main>
  );
}

function StartScreen({ templates, archived, onRestore, onDelete, startWorkout, editTemplate, onTemplateAction, topbar }) {
  const [expanded, setExpanded] = useState(null);
  return <div className="screen start-screen">
    {topbar}
    <section className="hero-panel" aria-label="Gods of Olympus" />
    <section className="content-section template-section">
      <div className="section-heading"><div><span className="kicker">Your program</span><h3>Sacred templates</h3></div><button className="text-button" onClick={() => editTemplate()}><Plus size={15} /> New</button></div>
      <div className="template-stack">
        {templates.map((template, index) => <TemplateCard key={template.id} template={template} artIndex={index}
          expanded={expanded === template.id} onToggle={() => setExpanded(expanded === template.id ? null : template.id)}
          onStart={() => startWorkout(template)} onOptions={() => onTemplateAction(template)} />)}
      </div>
      {archived.length > 0 && <details className="template-archive">
        <summary><Archive size={16} /> Archive ({archived.length})<ChevronDown size={16} /></summary>
        <div className="template-stack">
          {archived.map((template, index) => <div key={template.id}>
            <TemplateCard template={template} artIndex={index}
              expanded={expanded === template.id} onToggle={() => setExpanded(expanded === template.id ? null : template.id)} />
            <div className="archive-actions">
              <button className="restore-template" aria-label={`Restore ${template.name}`} onClick={() => onRestore(template.id)}>
                <RotateCcw size={16} /> Restore
              </button>
              <button className="restore-template delete-template" aria-label={`Delete ${template.name}`} onClick={() => onDelete(template)}>
                <Trash2 size={16} /> Delete
              </button>
            </div>
          </div>)}
        </div>
      </details>}
    </section>
    <section className="content-section quick-section">
      <div className="section-heading"><div><span className="kicker">Quick start</span><h3>Begin the ritual</h3></div></div>
      <button className="primary-button" onClick={() => startWorkout(null)}><Plus size={20} /><span>EMPTY WORKOUT</span><small>Forge your own path</small></button>
    </section>
    <div className="bottom-space" />
  </div>;
}

function templateSetCount(template) {
  return template.exercises.reduce((sum, ex) => sum + ex.sets.length, 0);
}

function TemplateCard({ template, artIndex, expanded, onToggle, onStart, onOptions }) {
  const setCount = templateSetCount(template);
  return <article className={`template-card template-${artIndex % 4} ${expanded ? 'expanded' : ''}`} onClick={onToggle}>
    <div className="card-art" />
    <div className="template-top"><span className="protocol">{template.god}</span>
      {onOptions && <button className="mini-more" aria-label={`Options for ${template.name}`} onClick={(e) => { e.stopPropagation(); onOptions(); }}><MoreHorizontal size={17} /></button>}</div>
    <div className="template-main"><div><h4>{template.name}</h4><p>{template.quote}</p></div></div>
    {!expanded && <div className="exercise-preview">{template.exercises.slice(0, 3).map((ex) => ex.name).join('  ·  ')} {template.exercises.length > 3 && <span>+{template.exercises.length - 3}</span>}</div>}
    {expanded && <div className="template-exercise-list" onClick={(event) => event.stopPropagation()}>{template.exercises.map((exercise, exerciseIndex) => <div key={exercise.id}><b>{String(exerciseIndex + 1).padStart(2, '0')}</b><span>{exercise.name}</span><small>{exercise.sets.length}×</small></div>)}</div>}
    <div className="template-meta"><span><Dumbbell size={14} />{setCount} sets</span><span><Clock3 size={14} />~55 min</span>{onStart && <button onClick={(event) => { event.stopPropagation(); onStart(); }}>BEGIN <span>→</span></button>}</div>
    {expanded && onStart && <button className="template-start-expanded" onClick={(event) => { event.stopPropagation(); onStart(); }}><Dumbbell size={16} /><span>ENTER THE ARENA</span><small>Start this workout</small></button>}
  </article>;
}

function WorkoutScreen({ workout, notes, library, createExercise, editing, historyIndex, programTemplates, elapsed, startRest, onBack, onFinish, updateSet, completeSet, addSet, removeSet, saveNote, setActive, soundMuted, onToggleSound }) {
  const [action, setAction] = useState(null);
  const editingHistory = Boolean(workout.historyId);
  const invalidHistoryEdit = editingHistory && !canSaveWorkoutEdit(workout);
  const selectedExercise = workout.exercises.find((exercise) => exercise.id === action?.id);
  const closeAction = () => setAction(null);
  const done = workout.exercises.flatMap((e) => e.sets).filter((s) => s.done).length;
  const total = workout.exercises.flatMap((e) => e.sets).length;

  const pickExercise = (entry) => {
    const key = liftKey(entry);
    const programExercise = programTemplates.flatMap((template) => template.exercises)
      .find((exercise) => liftKey(exercise) === key) ?? entry;
    const plan = setsForExercise(programExercise, historyIndex.get(key));
    const sets = (plan.length ? plan : [undefined]).map((set) => ({
      ...emptySet(), kg: set?.kg ?? '', reps: set?.reps ?? '', type: set?.type ?? 'W', rir: set?.rir ?? 0,
    }));
    const exercise = { id: makeId(), name: entry.name, note: workout.pendingNotes?.find(ex => liftKey(ex) === key)?.stickyNote ?? notes.get(key) ?? '', rest: programExercise.rest, sets };
    setActive((current) => ({
      ...current,
      exercises: selectedExercise
        ? current.exercises.map((item) => item.id === selectedExercise.id ? exercise : item)
        : [...current.exercises, exercise],
    }));
    closeAction();
  };

  const moveSelectedExercise = (direction) => {
    setActive(current => ({ ...current, exercises: moveExercise(current.exercises, selectedExercise.id,
      current.exercises.findIndex(exercise => exercise.id === selectedExercise.id) + direction) }));
    closeAction();
  };

  const removeExercise = (exerciseId) => {
    setActive((workout) => ({ ...workout, exercises: workout.exercises.filter((exercise) => exercise.id !== exerciseId) }));
    closeAction();
  };

  return <div className="screen workout-screen">
    <header className="workout-header">
      <div className="workout-header-actions"><button className="icon-button" aria-label="Back" onClick={onBack}><ArrowLeft size={21} /></button>
        {!editing && <SoundToggle muted={soundMuted} onToggle={onToggleSound} />}</div>
      <div className="live-time">{editing ? (editingHistory ? 'EDIT WORKOUT' : 'EDIT TEMPLATE') : <><span className="live-dot" />{formatElapsed(elapsed)}<small>{done}/{total} sets</small></>}</div>
      <button className="finish-button" disabled={invalidHistoryEdit} onClick={onFinish}>{editing ? 'SAVE' : 'FINISH'}</button>
    </header>
    <section className="workout-title-band"><span>{workout.god}</span><h2>{workout.name}</h2>{workout.quote && <p>{workout.quote}</p>}</section>
    <div className="exercise-list">
      {workout.summaryOnly && <p className="history-edit-hint">This older entry only saved the best set for each exercise. You can correct those sets.</p>}
      {invalidHistoryEdit && <p className="history-edit-hint" role="status">Enter a weight of 0 kg or more and at least one rep for every set.</p>}
      {workout.exercises.length === 0 && <div className="empty-state"><span>Ω</span><h3>Your odyssey is empty</h3><p>Add the first exercise and begin the ascent.</p></div>}
      {workout.exercises.map((exercise, exerciseIndex) => (
        <article className="exercise-card" key={exercise.id}>
          <div className="exercise-heading">
            <div className="exercise-index">{String(exerciseIndex + 1).padStart(2, '0')}</div>
            <button className="exercise-title-button" onClick={() => setAction({ type: 'analysis', id: exercise.id })}>
              <span>EXERCISE</span><h3>{exercise.name}</h3>
            </button>
            {!editingHistory && <div className="exercise-actions"><button aria-label={`Options for ${exercise.name}`} onClick={() => setAction({ type: 'menu', id: exercise.id })}><MoreHorizontal size={18} /></button></div>}
          </div>
          {exercise.note && <button className="exercise-note" onClick={() => setAction({ type: 'note', id: exercise.id })}>
            <Zap size={14} /><span>{exercise.note}</span>
          </button>}
          <div className="set-table">
            <div className="set-row set-labels"><span>SET</span><span>{workout.summaryOnly ? '' : 'PREVIOUS'}</span><span>KG</span><span>REPS</span><span aria-hidden="true" /></div>
            {exercise.sets.map((set, setIndex) => <SetRow key={set.id}
              set={withPrevious(set, historyIndex.get(liftKey(exercise))?.previous.get(set.position ?? setIndex))}
              setIndex={set.position ?? setIndex} exercise={exercise} editing={editing}
              editingHistory={editingHistory} summaryOnly={workout.summaryOnly}
              updateSet={updateSet} completeSet={completeSet} removeSet={removeSet} />)}
          </div>
          {!editingHistory && <div className="exercise-footer"><button onClick={() => addSet(exercise.id)}><Plus size={16} /> ADD SET {!editing && <span>({formatTimer(exercise.rest)})</span>}</button>
            {!editing && <button className="rest-config" onClick={() => startRest(exercise)}><TimerReset size={16} /></button>}</div>}
        </article>
      ))}
      {!editingHistory && <button className="add-exercise-button" onClick={() => setAction({ type: 'add' })}><Plus size={18} /> ADD EXERCISE</button>}
      <button className="cancel-workout" onClick={onBack}><X size={14} /> {editing ? 'Cancel editing' : 'Cancel workout'}</button>
      <div className="workout-end-mark">Ψ</div>
    </div>
    {action?.type === 'menu' && selectedExercise && <OptionsSheet title={selectedExercise.name} onClose={closeAction} options={[
      { label: 'View history', onClick: () => setAction({ ...action, type: 'analysis' }) },
      { label: 'Move exercise up', disabled: workout.exercises[0]?.id === selectedExercise.id,
        onClick: () => moveSelectedExercise(-1) },
      { label: 'Move exercise down', disabled: workout.exercises.at(-1)?.id === selectedExercise.id,
        onClick: () => moveSelectedExercise(1) },
      { label: selectedExercise.note ? 'Edit sticky note' : 'Add note', onClick: () => setAction({ ...action, type: 'note' }) },
      { label: 'Replace exercise', onClick: () => setAction({ ...action, type: 'replace' }) },
      { label: 'Remove exercise', danger: true, onClick: () => setAction({ ...action, type: 'remove' }) },
    ]} />}
    {action?.type === 'analysis' && selectedExercise && <WorkflowSheet className="exercise-analysis-sheet" title={selectedExercise.name}
      onClose={closeAction}>
      <ExerciseAnalytics sessions={historyIndex.get(liftKey(selectedExercise))?.sessions ?? []}
        onBack={closeAction} backLabel="Back to workout" />
    </WorkflowSheet>}
    {action?.type === 'note' && selectedExercise && <StickyNoteSheet exercise={selectedExercise} onClose={closeAction} onSave={(note) => {
      saveNote(selectedExercise.id, note);
      closeAction();
    }} />}
    {action?.type === 'remove' && selectedExercise && <ConfirmSheet danger title="Remove exercise?" body={selectedExercise.name}
      primary="Remove exercise" cancel="Cancel" onClose={closeAction} onPrimary={() => removeExercise(selectedExercise.id)} />}
    {(action?.type === 'replace' || action?.type === 'add') && <ExercisePicker library={library} createExercise={createExercise}
      usedLifts={new Set(workout.exercises.map(liftKey))}
      replacing={selectedExercise} onClose={closeAction} onPick={pickExercise} />}
  </div>;
}

function SetRow({ set, setIndex, exercise, editing, editingHistory, summaryOnly, updateSet, completeSet, removeSet }) {
  const [menu, setMenu] = useState(false);
  const rir = Number(set.rir) || 0;
  const weight = parseMetric(set.kg) || 0;
  const reps = parseMetric(set.reps) || 0;
  return <div className={`set-entry ${set.done ? 'completed' : ''}`}>
    <div className="set-entry-content">
      <div className="set-row">
        <button className="set-number" disabled={summaryOnly} onClick={() => setMenu(!menu)}>{set.type === 'W' ? setIndex + 1 : set.type}</button>
        <span className="previous">{!summaryOnly && <><span>{set.previous}</span><small>RIR: {set.previousRir ?? '—'}</small></>}</span>
        <div className="stepper-control kg-stepper"><button aria-label="Decrease weight" onClick={() => updateSet(exercise.id, set.id, 'kg', String(Math.max(0, roundLoad(weight - 2.5))))}>−</button><input inputMode="decimal" aria-label="Weight in kilograms" value={set.kg} onChange={(e) => updateSet(exercise.id, set.id, 'kg', e.target.value)} /><button aria-label="Increase weight" onClick={() => updateSet(exercise.id, set.id, 'kg', String(roundLoad(weight + 2.5)))}>+</button></div>
        <div className="stepper-control"><button aria-label="Decrease repetitions" onClick={() => updateSet(exercise.id, set.id, 'reps', String(Math.max(0, reps - 1)))}>−</button><input inputMode="numeric" aria-label="Repetitions" value={set.reps} onChange={(e) => updateSet(exercise.id, set.id, 'reps', e.target.value)} /><button aria-label="Increase repetitions" onClick={() => updateSet(exercise.id, set.id, 'reps', String(reps + 1))}>+</button></div>
        {!editingHistory && <button className="set-delete" aria-label={`Delete set ${setIndex + 1}`} title="Delete set" onClick={() => removeSet(exercise.id, set.id)}><X size={12} /></button>}
        {menu && <div className="set-menu"><button onClick={() => { updateSet(exercise.id, set.id, 'type', 'W'); setMenu(false); }}>Working</button><button onClick={() => { updateSet(exercise.id, set.id, 'type', 'WU'); setMenu(false); }}>Warm-up</button><button onClick={() => { updateSet(exercise.id, set.id, 'type', 'D'); setMenu(false); }}>Drop set</button></div>}
      </div>
      {!summaryOnly && <div className="set-actions-row">
        <div className="rir-inline"><span>RIR</span><div className="stepper-control"><button aria-label="Decrease reps in reserve" onClick={() => updateSet(exercise.id, set.id, 'rir', Math.max(0, rir - 1))}>−</button><strong>{editingHistory ? (set.rir ?? '—') : rir}</strong><button aria-label="Increase reps in reserve" onClick={() => updateSet(exercise.id, set.id, 'rir', Math.min(10, rir + 1))}>+</button></div></div>
        {!editing && <button className="conquer-set" onClick={() => completeSet(exercise, set)}><Check size={16} />{set.done ? 'SET CONQUERED' : 'CLAIM THE SET'}</button>}
      </div>}
    </div>
  </div>;
}

function RestDock({ rest, now, setRest }) {
  const remaining = Math.max(0, Math.ceil((rest.endsAt - now) / 1000));
  const progress = rest.total ? Math.max(0, 1 - remaining / rest.total) * 100 : 0;
  const adjust = seconds => setRest(r => {
    const time = Date.now();
    return { ...r, endsAt: Math.max(time, Math.max(time, r.endsAt) + seconds * 1000) };
  });
  return <div className="rest-dock">
    <div className="rest-progress" style={{ width: `${progress}%` }} />
    <button onClick={() => setRest(null)}><X size={18} /></button>
    <div><span role="status">{remaining ? 'RESTING AFTER' : 'REST COMPLETE'}</span><p>{rest.exercise}</p></div>
    <strong role="timer">{formatTimer(remaining)}</strong>
    <button className="rest-adjust" onClick={() => adjust(-30)}>−30</button>
    <button className="rest-adjust" onClick={() => adjust(30)}>+30</button>
  </div>;
}

function PRCelebration({ achievement, onClose }) {
  const visuals = {
    reps: { image: '/zeus-pr-mascot.png', alt: 'Zeus celebrating your new repetition record' },
    weight: { image: '/ares-weight-pr.png', alt: 'Zeus raising a monumental marble weight' },
    steady: { image: '/stoic-warrior-steady.png', alt: 'A stoic Greek warrior honoring patient progress' },
    first: { image: '/stoic-warrior-steady.png', alt: 'A Greek warrior witnessing the beginning of your ascent' },
  };
  const visual = visuals[achievement.kind] || visuals.reps;
  return <div className={`pr-celebration pr-${achievement.kind || 'reps'}`} role="dialog" aria-label={achievement.isPR ? 'Personal record achieved' : 'Set conquered'} onClick={onClose}>
    <div className="pr-lightning pr-lightning-one" /><div className="pr-lightning pr-lightning-two" />
    <div className="pr-rings"><i /><i /><i /></div>
    <div className="pr-sparks">{Array.from({ length: 16 }, (_, index) => <i key={index} style={{ '--spark': index }} />)}</div>
    <button className="pr-close" onClick={onClose} aria-label="Close personal record celebration"><X size={18} /></button>
    <div className="pr-stage">
      <div className={`pr-crown ${achievement.isPR ? 'is-pr' : ''}`}><Trophy size={15} />{achievement.isPR ? 'PERSONAL RECORD' : 'SET CONQUERED'}</div>
      <img src={visual.image} alt={visual.alt} />
      <div className="pr-copy">
        <span>{achievement.exerciseName}</span>
        <strong>{achievement.gain}</strong>
        <small>{achievement.detail}</small>
        <h2>{achievement.headline || 'OLYMPUS\nHAS WITNESSED YOU.'}</h2>
        <p>{achievement.message}</p>
      </div>
    </div>
  </div>;
}

function HistoryScreen({ items, templates, archived, startWorkout, editWorkout, topbar, historyIndex }) {
  const [calendar, setCalendar] = useState(false);
  const [selected, setSelected] = useState('');
  const [limit, setLimit] = useState(20);
  const [analysis, setAnalysis] = useState(null);
  const filtered = selected ? items.filter(item => workoutDay(item).startsWith(selected)) : items;
  function selectPeriod(key) {
    setSelected(key);
    setLimit(20);
    setOpen(null);
  }
  const [open, setOpen] = useState(null);
  const [optionsFor, setOptionsFor] = useState(null);
  const toggleWorkout = (item) => setOpen(open === item.id ? null : item.id);
  return <div className="screen history-screen">
    {topbar}
    <section className="history-hero"><span className="eyebrow">The chronicles</span><h2>HISTORY</h2><p>Proof that legends are built, not born.</p><div className="history-summary"><span><b>{items.length}</b> rituals</span><i /><span><b>{items.reduce((a, i) => a + i.prs, 0)}</b> victories</span></div></section>
    <section className="history-content">
      <div className="history-tools">
        <button onClick={() => setCalendar(!calendar)} aria-expanded={calendar}><CalendarDays size={17} /> Calendar</button>
      </div>
      {calendar && <HistoryCalendar items={items} selected={selected} onSelect={selectPeriod} />}
      <div className="month-title"><span>{selected || 'ALL WORKOUTS'} · {filtered.length}</span><div />
        {selected && <button onClick={() => selectPeriod('')}>Show all</button>}
      </div>
      {items.length === 0 && <div className="empty-state"><span>Ω</span><h3>No chronicles yet</h3><p>Complete a workout to write your first chapter.</p></div>}
      {filtered.slice(0, limit).map((item) => {
        const matches = entry => item.templateId ? entry.id === item.templateId : entry.name === item.name;
        const index = templates.findIndex(matches);
        const template = templates[index];
        const artIndex = template ? index : archived.findIndex(matches);
        return <HistoryCard artIndex={artIndex} key={item.id} item={item} onAnalyze={setAnalysis} open={open === item.id}
          onToggle={() => toggleWorkout(item)} onOptions={() => setOptionsFor(item)}
          onRepeat={template ? () => startWorkout(template) : undefined} />;
      })}
      {filtered.length > limit && <button className="load-history" onClick={() => setLimit(limit + 20)}>Show more workouts</button>}
      <div className="bottom-space" />
    </section>
    {analysis && <WorkflowSheet className="exercise-analysis-sheet" title={analysis.name} onClose={() => setAnalysis(null)}>
      <ExerciseAnalytics sessions={historyIndex.get(liftKey(analysis))?.sessions ?? []}
        onBack={() => setAnalysis(null)} backLabel="Back to history" />
    </WorkflowSheet>}
    {optionsFor && <OptionsSheet title={optionsFor.name} onClose={() => setOptionsFor(null)} options={[
      { label: 'Edit Workout', disabled: !workoutEditDraft(optionsFor).exercises.some((exercise) => exercise.sets.length),
        onClick: () => { editWorkout(optionsFor); setOptionsFor(null); } },
      { label: open === optionsFor.id ? 'Hide workout details' : 'View workout details',
        onClick: () => { toggleWorkout(optionsFor); setOptionsFor(null); } },
    ]} />}
  </div>;
}

function HistoryCard({ artIndex, item, onAnalyze, open, onToggle, onOptions, onRepeat }) {
  return <article className={`history-card ${open ? 'open' : ''}`}>
    {artIndex >= 0
      ? <div className={`history-template-art template-${artIndex % 4} ${open ? 'expanded' : ''}`} aria-hidden="true"><div className="card-art" /></div>
      : <div className="history-card-art" />}
    <div className="history-head"><div><span>{item.day} · {item.date}{item.sourceDate && ' · ' + item.sourceDate.slice(11, 16)}</span><h3>{item.name}</h3></div><button
      aria-label={`Workout options for ${item.name}`} onClick={onOptions}><MoreHorizontal size={18} /></button></div>
    <div className="history-stats"><span><Clock3 size={15} /><b>{item.duration}</b><small>Duration</small></span><span><Dumbbell size={15} /><b>{item.volume}</b><small>Volume</small></span><span><Trophy size={15} /><b>{item.prs}</b><small>PRs</small></span></div>
    <div className="history-table"><div className="history-table-head"><span>EXERCISE</span><span>BEST SET</span></div>{item.exercises.slice(0, open ? 99 : 4).map((ex, i) => <div className="history-line" key={`${ex[1]}-${i}`}><span><b>{ex[0]}</b> {ex[1]}</span><span>{ex[2]}</span></div>)}</div>
    {open && item.exerciseData?.length > 0 && <div className="history-set-details">
      {item.note && <p>{item.note}</p>}
      {item.exerciseData.map((exercise) => <section key={exercise.id}>
        <h4><button onClick={() => onAnalyze(exercise)}>{exercise.name} ↗</button></h4>
        {exercise.note && <p>{exercise.note}</p>}
        {exercise.sets.map((set, index) => <div key={set.position ?? index}>
          <span>{set.type === 'D' ? 'Drop' : 'Set'} {(set.position ?? index) + 1}</span>
          <b>{set.kg} kg × {set.reps}{set.restSeconds != null && <small> · {formatTimer(set.restSeconds)} rest</small>}</b>
          <small>{set.rpe != null && 'RPE ' + set.rpe + ' · '}RIR {set.rir ?? '—'}</small>
        </div>)}
      </section>)}
    </div>}
    {open && onRepeat && <button className="repeat-button" onClick={onRepeat}><RotateCcw size={15} /> PERFORM AGAIN</button>}
    <button className="show-all" onClick={onToggle} aria-expanded={open}>
      {open ? 'Hide details' : item.exercises.length > 4 ? '+' + (item.exercises.length - 4) + ' more exercises · View sets' : 'View sets'}
    </button>
  </article>;
}

function StrengthScreen({ library, createExercise, templates, goals, setGoals, historyIndex, topbar }) {
  const [selectedTemplateId, setSelectedTemplateId] = useState('upper');
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [analysisExercise, setAnalysisExercise] = useState(null);
  const selectedTemplate = templates.find((template) => template.id === selectedTemplateId) || templates[0];

  const makeGoal = (exercise) => {
    const lift = historyIndex.get(liftKey(exercise));
    const base = lift?.baseline ?? exercise.sets[0];
    const baseWeight = parseMetric(base?.kg) || 0;
    const baseReps = parseMetric(base?.reps) || 5;
    const saved = goals.find((goal) => goal.exerciseId === exercise.id)
      ?? goals.find((goal) => liftKey(goal) === liftKey(exercise));
    return {
      id: `goal-${exercise.id}`, exerciseId: exercise.id,
      initialWeight: String(baseWeight), initialReps: String(baseReps),
      goalWeight: String(roundLoad(baseWeight + 10)), goalReps: String(baseReps), load: '2.5',
      ...saved,
      name: exercise.name, program: selectedTemplate.name,
      currentWeight: lift?.latest.kg ?? '', currentReps: lift?.latest.reps ?? '',
    };
  };
  const displayedGoals = selectedTemplate?.exercises.map(makeGoal) ?? [];

  const updateGoal = (id, key, value) => setGoals((items) => {
    const displayedGoal = displayedGoals.find((goal) => goal.id === id);
    return items.some((goal) => goal.id === id)
      ? items.map((goal) => goal.id === id ? { ...goal, [key]: value } : goal)
      : [...items, { ...displayedGoal, [key]: value }];
  });

  return <div className="screen strength-screen">
    {topbar}
    <section className="strength-hero">
      <span className="eyebrow">Progressive overload</span><h2>STRENGTH<br />GOALS</h2>
      <p>One more rep. One step closer to godhood.</p>
      <div className="strength-rule"><span>5</span><i />6<i />7<i />8<i className="load-jump" /><span>+ LOAD</span></div>
    </section>
    <section className="strength-content">
      <button className="all-exercises-card" onClick={() => setLibraryOpen(true)}>
        <TrendingUp size={22} /><span><strong>All Exercises</strong><small>History and progress for every lift</small></span><Search size={18} />
      </button>
      <div className="program-selector-label"><span>CHOOSE YOUR SPLIT</span><p>Every lift. One path to ascension.</p></div>
      <div className="program-selector">
        {templates.map((template) => <button key={template.id} className={selectedTemplate.id === template.id ? 'active' : ''} onClick={() => setSelectedTemplateId(template.id)}>
          <span>{template.id === 'upper' ? 'I' : 'II'}</span><div><b>{template.name}</b><small>{template.exercises.length} lifts · {template.subtitle}</small></div><Check size={16} />
        </button>)}
      </div>
      {selectedTemplate ? <div className="strength-section-title"><div><span>LIFTS IN THIS SPLIT</span><h3>{selectedTemplate.god}</h3></div><b>{displayedGoals.length}</b></div>
        : <div className="empty-state"><h3>No templates</h3><p>Create a template in Workout to set goals for its lifts.</p></div>}
      <div className="goal-stack">
        {displayedGoals.map((goal, index) => <StrengthGoalCard key={goal.id} goal={goal} index={index} updateGoal={updateGoal} />)}
      </div>
      <div className="bottom-space" />
    </section>
    {libraryOpen && !analysisExercise && <ExercisePicker library={library} createExercise={createExercise} analytics onPick={setAnalysisExercise} onClose={() => setLibraryOpen(false)} />}
    {analysisExercise && <WorkflowSheet className="exercise-analysis-sheet" title={analysisExercise.name}
      onClose={() => { setAnalysisExercise(null); setLibraryOpen(false); }}>
      <ExerciseAnalytics sessions={historyIndex.get(liftKey(analysisExercise))?.sessions ?? []}
        onBack={() => setAnalysisExercise(null)} />
    </WorkflowSheet>}
  </div>;
}

function StrengthGoalCard({ goal, index, updateGoal }) {
  const hasCurrent = hasSetResult({ kg: goal.currentWeight, reps: goal.currentReps });
  const hasTarget = hasSetResult({ kg: goal.goalWeight, reps: goal.goalReps });
  const path = calculateRepPath(goal);
  const preview = path.length > 7 ? [...path.slice(0, 6), null, path[path.length - 1]] : path;
  const reached = parseMetric(goal.currentWeight) >= parseMetric(goal.goalWeight) && parseMetric(goal.currentReps) >= parseMetric(goal.goalReps);
  const progress = strengthProgress(goal);
  return <article className="strength-goal-card">
    <div className="goal-card-glow" />
    <div className="goal-head"><div className="exercise-index">{String(index + 1).padStart(2, '0')}</div><div><span>{goal.program}</span><h3>{goal.name}</h3></div><div className="goal-status-icon"><Target size={15} /></div></div>
    <div className="goal-values">
      <div className="goal-value-group"><span>CURRENT · LAST WORKOUT</span><div>
        <label><input aria-label="Current weight from history" value={goal.currentWeight || '—'} readOnly /><small>KG</small></label><b>×</b>
        <label><input aria-label="Current reps from history" value={goal.currentReps || '—'} readOnly /><small>REPS</small></label>
      </div></div>
      <div className="goal-arrow">→</div>
      <div className="goal-value-group target"><span>GOAL</span><div><label><input inputMode="decimal" value={goal.goalWeight} onChange={(e) => updateGoal(goal.id, 'goalWeight', e.target.value)} /><small>KG</small></label><b>×</b><label><input inputMode="numeric" value={goal.goalReps} onChange={(e) => updateGoal(goal.id, 'goalReps', e.target.value)} /><small>REPS</small></label></div></div>
    </div>
    <div className="strength-progress" title="Current kg × (1 + reps / 30), divided by target kg × (1 + target reps / 30). For 0 kg targets, compare reps. Both targets must be met for 100%."><div><span>ASCENSION PROGRESS</span><b>{progress === null ? '—' : `${progress}%`}</b></div><div className="strength-progress-track" role="progressbar" aria-label="Strength goal progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress ?? undefined}><i style={{ width: `${progress ?? 0}%` }} /><em style={{ left: `${progress ?? 0}%` }}>Ψ</em></div>
      <small>{hasCurrent ? 'ESTIMATED STRENGTH / TARGET · 100% WHEN BOTH TARGETS ARE MET' : 'LOG A SET TO START TRACKING PROGRESS'}</small></div>
    <div className="load-row"><span><Dumbbell size={15} /> LOAD INCREMENT</span><div>{['1.25', '2.5', '5'].map((load) => <button className={goal.load === load ? 'active' : ''} key={load} onClick={() => updateGoal(goal.id, 'load', load)}>+{load}</button>)}</div></div>
    {hasCurrent && hasTarget && <div className="rep-result"><div className="target-orbit"><Target size={22} /></div><div><span>REMAINING PROGRESSION</span><strong>{reached ? 'GOAL CONQUERED' : `${path.length} +1 REP STEPS`}</strong></div></div>}
    {hasCurrent && hasTarget && !reached && <div className="rep-path"><span className="path-start">{goal.currentWeight}×{goal.currentReps}</span>{preview.map((step, i) => step ? <React.Fragment key={`${step.weight}-${step.reps}-${i}`}><i>›</i><span className={i === preview.length - 1 ? 'path-goal' : ''}>{step.weight}×{step.reps}</span></React.Fragment> : <b key={`dots-${i}`}>•••</b>)}</div>}
    <p className="goal-formula">Build to 8 reps, add {goal.load} kg, reset to 5 — repeat until the target falls.</p>
  </article>;
}

function BottomNav({ tab, setTab }) {
  return <nav className="bottom-nav">
    <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}><span><History size={22} /></span><small>HISTORY</small></button>
    <button className={tab === 'strength' ? 'active' : ''} onClick={() => setTab('strength')}><span><TrendingUp size={22} /></span><small>STRENGTH</small></button>
    <button className={`workout-nav ${tab === 'workout' ? 'active' : ''}`} onClick={() => setTab('workout')}><span><Dumbbell size={23} /></span><small>WORKOUT</small></button>
    <button className={tab === 'weight' ? 'active' : ''} onClick={() => setTab('weight')}><span><Utensils size={22} /></span><small>NUTRITION</small></button>
    <button className={tab === 'steps' ? 'active' : ''} onClick={() => setTab('steps')}><span><Footprints size={22} /></span><small>STEPS</small></button>
  </nav>;
}

function ConfirmSheet({ title, body, primary, onPrimary, onClose, danger, cancel = 'Keep training' }) {
  return createPortal(<div className="modal-backdrop" onClick={onClose}><div className="confirm-sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}><div className="sheet-handle" /><div className="sheet-symbol">Ω</div><h2>{title}</h2>{body && <p>{body}</p>}<button className={danger ? 'sheet-danger' : 'sheet-primary'} onClick={onPrimary}>{primary}</button><button className="sheet-cancel" onClick={onClose}>{cancel}</button></div></div>, document.body);
}

function WorkflowSheet({ title, onClose, children, className = '' }) {
  return createPortal(<div className="modal-backdrop" onClick={onClose}>
    <section className={`confirm-sheet workflow-sheet ${className}`} role="dialog" aria-modal="true" aria-label={title}
      onClick={(event) => event.stopPropagation()} onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }}>
      <div className="sheet-handle" />
      <div className="workflow-heading"><h2>{title}</h2><button className="mini-more" aria-label="Close" onClick={onClose}><X size={16} /></button></div>
      {children}
    </section>
  </div>, document.body);
}

function OptionsSheet({ title, options, onClose }) {
  return <WorkflowSheet title={title} onClose={onClose}>
    <div className="workflow-options">
      {options.map(({ label, danger, disabled, onClick }, index) => <button key={label} className={danger ? 'danger' : undefined}
        disabled={disabled} autoFocus={index === 0 && !disabled} onClick={onClick}>{label}</button>)}
    </div>
  </WorkflowSheet>;
}

function RenameTemplateSheet({ template, onSave, onClose }) {
  const [name, setName] = useState(template.name);
  const [god, setGod] = useState(template.god ?? '');
  return <WorkflowSheet title="Rename template" onClose={onClose}>
    <form onSubmit={(event) => { event.preventDefault(); if (name.trim() && god.trim()) onSave({ name: name.trim(), god: god.trim() }); }}>
      <label className="template-name-field"><span>TEMPLATE NAME</span>
        <input autoFocus value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <label className="template-name-field"><span>RITUAL NAME</span>
        <input value={god} placeholder="UPPER RITUAL" onChange={(event) => setGod(event.target.value)} />
      </label>
      <button className="sheet-primary" disabled={!name.trim() || !god.trim()}>Save names</button>
    </form>
  </WorkflowSheet>;
}

function StickyNoteSheet({ exercise, onSave, onClose }) {
  const [note, setNote] = useState(exercise.note ?? '');
  return <WorkflowSheet className="sticky-editor" title="Sticky note" onClose={onClose}>
    <form onSubmit={(event) => { event.preventDefault(); onSave(note.trim()); }}>
      <label className="template-name-field"><span>{exercise.name}</span>
        <textarea autoFocus value={note} placeholder="Add a reminder for next time" onChange={(event) => setNote(event.target.value)} />
      </label>
      <button className="sheet-primary">Save note</button>
      {exercise.note && <button type="button" className="sheet-cancel" onClick={() => onSave('')}>Remove note</button>}
    </form>
  </WorkflowSheet>;
}

function ExercisePicker({ library, createExercise, usedLifts, replacing, analytics = false, onPick, onClose }) {
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [selected, setSelected] = useState(null);
  const terms = query.toLowerCase().trim().split(/\s+/);
  const results = library.filter(exercise => {
    const search = (exercise.name + ' ' + (exercise.sourceName ?? '')).toLowerCase();
    return terms.every(term => search.includes(term));
  });
  const title = replacing ? 'Replace exercise' : 'Add exercise';
  const cleanName = name.trim().replace(/\s+/g, ' ');
  const duplicate = library.some(exercise => liftKey(exercise) === cleanName.toLowerCase());
  if (creating) return <WorkflowSheet title="New exercise" onClose={() => setCreating(false)}>
    <form onSubmit={event => {
      event.preventDefault();
      if (!cleanName || duplicate) return;
      const exercise = createExercise(cleanName);
      setCreating(false);
      if (analytics) { setQuery(cleanName); setSelected(exercise); }
      else onPick(exercise);
    }}>
      <label className="template-name-field"><span>EXERCISE NAME</span>
        <input autoFocus required maxLength={100} value={name} placeholder="Exercise name"
          onChange={event => setName(event.target.value)} />
      </label>
      {duplicate && <p role="alert">An exercise with this name already exists.</p>}
      <button className="sheet-primary" disabled={!cleanName || duplicate}>{analytics ? 'Create exercise' : replacing ? 'Create and replace' : 'Create and add'}</button>
      <button type="button" className="sheet-cancel" onClick={() => setCreating(false)}>Back to exercises</button>
    </form>
  </WorkflowSheet>;
  return <WorkflowSheet className="exercise-picker" title={analytics ? 'All Exercises' : title} onClose={onClose}>
    <button className="text-button" onClick={() => { setName(query); setCreating(true); }}><Plus size={15} /> New</button>
    {replacing && <p>{replacing.name}{replacing.sets.some((set) => set.done) && ' · Replacing will remove its logged sets.'}</p>}
    <label className="exercise-search"><Search size={16} /><input type="search" aria-label="Search exercises"
      placeholder="Search exercises" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
    <div className="exercise-picker-list" key={query}>
      {results.map((exercise) => {
        const used = usedLifts?.has(liftKey(exercise));
        return <button key={exercise.id} aria-pressed={selected === exercise} disabled={used}
          onClick={() => setSelected(exercise)}>
          <Dumbbell size={17} /><span>{exercise.name}</span>
          {used ? <small>In this session</small> : selected === exercise && <Check size={16} />}
        </button>;
      })}
      {!results.length && <p>No matching exercises</p>}
    </div>
    <button className="sheet-primary" disabled={!selected} onClick={() => onPick(selected)}>
      {analytics ? 'View progress' : title}
    </button>
  </WorkflowSheet>;
}

function TemplateChangesSheet({ changes, onUpdate, onFinish, onClose }) {
  return <div className="modal-backdrop" onClick={onClose}><div className="confirm-sheet template-change-sheet" onClick={(event) => event.stopPropagation()}>
    <div className="sheet-handle" /><div className="sheet-symbol">Δ</div><span className="kicker">THE RITUAL EVOLVED</span><h2>You changed the template</h2>
    <p>Ascension detected a difference between the current template and what you forged today.</p>
    <div className="template-change-list">{changes.map((change, index) => <div className={change.type} key={`${change.title}-${change.detail}-${index}`}><b>{change.title}</b><span>{change.detail}</span></div>)}</div>
    <button className="sheet-primary" onClick={onUpdate}>UPDATE CURRENT TEMPLATE</button>
    <button className="sheet-secondary" onClick={onFinish}>KEEP TEMPLATE · FINISH WORKOUT</button>
    <button className="sheet-cancel" onClick={onClose}>Return to workout</button>
  </div></div>;
}

const root = document.getElementById('root');
setupCaret(root);
// iOS pans the visual viewport independently of the fixed layout when typing.
const viewport = window.visualViewport;
if (viewport) {
  const style = document.documentElement.style;
  let frame;
  function updateViewport() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      style.setProperty('--visible-top', viewport.offsetTop + 'px');
      style.setProperty('--visible-height', viewport.height + 'px');
      style.setProperty('--keyboard-space', Math.max(0, window.innerHeight - viewport.height) + 'px');
    });
  }
  viewport.addEventListener('resize', updateViewport);
  viewport.addEventListener('scroll', updateViewport);
  window.addEventListener('resize', updateViewport);
  updateViewport();
}

createRoot(root).render(<CloudApp App={App} />);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(error => console.warn('Offline mode unavailable', error));
}
