import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ArrowLeft, CalendarDays, Check, ChevronDown, Clock3, Dumbbell,
  History, Link2, MoreHorizontal, Plus, RotateCcw, Search,
  ShieldCheck, Sparkles, Target, TimerReset, TrendingUp, Trophy, Volume2, VolumeX, X,
} from 'lucide-react';
import { seedHistory, templates } from './data';
import { olympusAudio } from './audio';
import './styles.css';

const deepClone = (value) => JSON.parse(JSON.stringify(value));
const pad = (n) => String(n).padStart(2, '0');
const formatElapsed = (seconds) => `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
const formatTimer = (seconds) => `${Math.floor(seconds / 60)}:${pad(seconds % 60)}`;
const roundLoad = (value) => Math.round(value * 100) / 100;
const parseMetric = (value) => Number(String(value).replace(',', '.'));

function createSetAchievement(set, exerciseName) {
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

const templateSnapshot = (template) => ({
  id: template.id,
  name: template.name,
  exercises: template.exercises.map((exercise) => ({ id: exercise.id, name: exercise.name, setCount: exercise.sets.length })),
});

function prepareWorkout(template) {
  const workout = deepClone(template);
  workout._templateSnapshot = template.id === 'empty' ? null : templateSnapshot(template);
  workout._sourceTemplateId = template.sourceTemplateId || template.id;
  workout.exercises = workout.exercises.map((exercise) => ({
    ...exercise,
    sets: exercise.sets.map((set) => ({ ...set, done: false })),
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
  return changes;
}

const hasSetResult = (set) => String(set?.kg ?? '').trim() !== '' && String(set?.reps ?? '').trim() !== ''
  && Number.isFinite(parseMetric(set.kg)) && Number.isFinite(parseMetric(set.reps));

const bestSet = (sets) => [...sets].sort((a, b) => {
  const weightDifference = parseMetric(b.kg) - parseMetric(a.kg);
  return weightDifference || parseMetric(b.reps) - parseMetric(a.reps);
})[0];

function updateTemplateFromWorkout(template, workout, adoptStructure = false) {
  const sourceExercises = adoptStructure ? workout.exercises : template.exercises;
  const exercises = sourceExercises.map((sourceExercise) => {
    const performedExercise = workout.exercises.find((exercise) => exercise.id === sourceExercise.id)
      || workout.exercises.find((exercise) => exercise.name === sourceExercise.name);
    return {
      ...deepClone(sourceExercise),
      sets: sourceExercise.sets.map((sourceSet, setIndex) => {
        const result = performedExercise?.sets[setIndex];
        if (!hasSetResult(result)) return { ...sourceSet, done: false };
        return {
          ...sourceSet,
          kg: String(result.kg), reps: String(result.reps), rir: Number(result.rir) || 0,
          previous: `${result.kg} kg × ${result.reps}`, previousRir: Number(result.rir) || 0, done: false,
        };
      }),
    };
  });
  const setCount = exercises.reduce((total, exercise) => total + exercise.sets.length, 0);
  return { ...template, exercises, subtitle: `${adoptStructure ? 'Updated' : (template.subtitle?.split('·')[0]?.trim() || 'Workout')} · ${setCount} sets` };
}

function calculateRepPath(goal) {
  let weight = parseMetric(goal.currentWeight);
  let reps = parseMetric(goal.currentReps);
  const goalWeight = parseMetric(goal.goalWeight);
  const goalReps = parseMetric(goal.goalReps);
  const load = Math.max(.25, parseMetric(goal.load) || 2.5);
  if (![weight, reps, goalWeight, goalReps].every(Number.isFinite) || weight <= 0 || reps <= 0 || goalWeight < weight) return [];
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

function App() {
  const [tab, setTab] = useState('workout');
  const [active, setActive] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [rest, setRest] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [toast, setToast] = useState('');
  const [prCelebration, setPrCelebration] = useState(null);
  const [soundMuted, setSoundMuted] = useState(() => olympusAudio.isMuted());
  const [programTemplates, setProgramTemplates] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('godform-program-templates'));
      if (Array.isArray(saved) && saved.length) return saved;
      const legacyCustom = JSON.parse(localStorage.getItem('godform-custom-templates')) || [];
      return [...deepClone(templates), ...legacyCustom];
    } catch { return deepClone(templates); }
  });
  const [strengthGoals, setStrengthGoals] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('godform-strength-goals')) || [{
        id: 'goal-tbar-row', exerciseId: 'T-Bar Row-2', name: 'T-Bar Row', program: 'MYTHICAL BEAST SLAYER',
        currentWeight: '90', currentReps: '6', goalWeight: '100', goalReps: '6', load: '2.5',
      }];
    } catch { return []; }
  });
  const [history, setHistory] = useState(() => {
    try { return JSON.parse(localStorage.getItem('godform-history')) || seedHistory; }
    catch { return seedHistory; }
  });

  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setElapsed((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, [active]);

  useEffect(() => {
    if (!rest || rest.remaining <= 0) return;
    const id = setInterval(() => setRest((r) => r ? { ...r, remaining: Math.max(0, r.remaining - 1) } : null), 1000);
    return () => clearInterval(id);
  }, [rest?.remaining]);

  useEffect(() => {
    localStorage.setItem('godform-history', JSON.stringify(history));
  }, [history]);

  useEffect(() => {
    localStorage.setItem('godform-strength-goals', JSON.stringify(strengthGoals));
  }, [strengthGoals]);

  useEffect(() => {
    localStorage.setItem('godform-program-templates', JSON.stringify(programTemplates));
  }, [programTemplates]);

  const availableTemplates = programTemplates;

  const flash = (text) => {
    setToast(text);
    window.setTimeout(() => setToast(''), 2200);
  };

  const startWorkout = (template) => {
    const source = template || { id: 'empty', name: 'UNTITLED ODYSSEY', god: 'FREESTYLE', quote: 'Begin. The path will appear.', exercises: [] };
    olympusAudio.playStart();
    setActive(prepareWorkout(source)); setElapsed(0); setRest(null); setSheet(null);
  };

  const toggleSound = () => setSoundMuted((current) => {
    const next = !current;
    olympusAudio.setMuted(next);
    if (!next) olympusAudio.playToggle();
    return next;
  });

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
      setRest({ total: exercise.rest, remaining: exercise.rest, exercise: exercise.name });
      const achievement = createSetAchievement(set, exercise.name);
      if (achievement) {
        olympusAudio.playClaim(achievement.isPR);
        setPrCelebration({ ...achievement, id: Date.now() });
        navigator.vibrate?.(achievement.isPR ? [70, 45, 130] : [60, 35, 80]);
      }
      flash('Set conquered · Rest timer started');
    }
  };

  const addSet = (exerciseId) => setActive((workout) => ({
    ...workout,
    exercises: workout.exercises.map((ex) => {
      if (ex.id !== exerciseId) return ex;
      const last = ex.sets[ex.sets.length - 1] || { kg: '', reps: '', previous: '—' };
      return { ...ex, sets: [...ex.sets, { ...last, id: `${ex.id}-${Date.now()}`, done: false }] };
    }),
  }));

  const removeSet = (exerciseId, setId) => setActive((workout) => ({
    ...workout,
    exercises: workout.exercises.map((ex) => ex.id !== exerciseId ? ex : { ...ex, sets: ex.sets.filter((s) => s.id !== setId) }),
  }));

  const finishWorkout = (updateStructure = false) => {
    const allSets = active.exercises.flatMap((ex) => ex.sets);
    const doneSets = allSets.filter((set) => set.done);
    const recordedSets = allSets.filter(hasSetResult);
    const volume = recordedSets.reduce((sum, set) => sum + parseMetric(set.kg) * parseMetric(set.reps), 0);
    const exerciseData = active.exercises.map((exercise) => {
      const sets = exercise.sets.filter(hasSetResult);
      return { id: exercise.id, name: exercise.name, sets: sets.map((set) => ({
        kg: String(set.kg), reps: String(set.reps), rir: Number(set.rir) || 0, claimed: Boolean(set.done), type: set.type,
      })) };
    }).filter((exercise) => exercise.sets.length);
    const item = {
      id: `h-${Date.now()}`, name: active.name,
      date: new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short' }).format(new Date()),
      day: new Intl.DateTimeFormat('en', { weekday: 'long' }).format(new Date()),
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
    if (templateId) setProgramTemplates((items) => items.map((template) => template.id === templateId
      ? updateTemplateFromWorkout(template, active, updateStructure)
      : template));
    setStrengthGoals((items) => {
      const next = [...items];
      exerciseData.forEach((performedExercise) => {
        const best = bestSet(performedExercise.sets);
        if (!best) return;
        const existingIndex = next.findIndex((goal) => goal.exerciseId === performedExercise.id || goal.name === performedExercise.name);
        if (existingIndex >= 0) {
          const goal = next[existingIndex];
          next[existingIndex] = {
            ...goal,
            initialWeight: goal.initialWeight ?? goal.currentWeight,
            initialReps: goal.initialReps ?? goal.currentReps,
            currentWeight: String(best.kg), currentReps: String(best.reps),
          };
          return;
        }
        const sourceExercise = active.exercises.find((exercise) => exercise.id === performedExercise.id);
        const previousMatch = String(sourceExercise?.sets?.[0]?.previous || '').match(/([\d.,]+)\s*kg\s*[×x]\s*(\d+)/i);
        const initialWeight = previousMatch ? Number(previousMatch[1].replace(',', '.')) : parseMetric(best.kg);
        const initialReps = previousMatch ? Number(previousMatch[2]) : parseMetric(best.reps);
        next.push({
          id: `goal-${performedExercise.id}`, exerciseId: performedExercise.id, name: performedExercise.name, program: active.name,
          initialWeight: String(initialWeight), initialReps: String(initialReps),
          currentWeight: String(best.kg), currentReps: String(best.reps),
          goalWeight: String(roundLoad(initialWeight + 10)), goalReps: String(initialReps), load: '2.5',
        });
      });
      return next;
    });
    olympusAudio.playFinish();
    setHistory((items) => [item, ...items]);
    setActive(null); setRest(null); setTab('history'); setSheet(null); flash('Workout entered the chronicles');
  };

  const requestFinish = () => {
    setRest(null);
    setSheet(getTemplateChanges(active).length ? 'template-changes' : 'finish');
  };

  return (
    <main className="site-shell">
      <div className="ambient ambient-one" /><div className="ambient ambient-two" />
      <aside className="desktop-story">
        <BrandMark />
        <div className="story-copy">
          <span className="eyebrow"><Sparkles size={14} /> The divine training log</span>
          <h1>FORGE<br /><em>YOUR</em><br />LEGEND.</h1>
          <p>Every rep is a vote for the god you are becoming.</p>
          <div className="story-stats"><span><b>2</b> Sacred splits</span><i /><span><b>25</b> Total sets</span></div>
        </div>
        <p className="desktop-note">Designed for the ritual. Built for the result.</p>
      </aside>

      <section className="phone-frame">
        <div className="phone-speaker" />
        <div className={`app-screen ${active ? 'workout-active' : ''}`}>
          {active ? (
            <WorkoutScreen
              workout={active} elapsed={elapsed} rest={rest} setRest={setRest}
              onBack={() => setSheet('discard')} onFinish={requestFinish}
              updateSet={updateSet} completeSet={completeSet} addSet={addSet} removeSet={removeSet}
              setActive={setActive} flash={flash} soundMuted={soundMuted} onToggleSound={toggleSound}
            />
          ) : tab === 'workout' ? (
            <StartScreen templates={availableTemplates} startWorkout={startWorkout} flash={flash} soundMuted={soundMuted} onToggleSound={toggleSound} />
          ) : tab === 'history' ? (
            <HistoryScreen items={history} templates={availableTemplates} startWorkout={startWorkout} soundMuted={soundMuted} onToggleSound={toggleSound} />
          ) : (
            <StrengthScreen templates={availableTemplates} goals={strengthGoals} setGoals={setStrengthGoals} flash={flash} soundMuted={soundMuted} onToggleSound={toggleSound} />
          )}
          {!active && <BottomNav tab={tab} setTab={setTab} />}
          {rest && active && <RestDock rest={rest} setRest={setRest} />}
          {toast && <div className="toast"><ShieldCheck size={16} />{toast}</div>}
          {prCelebration && <PRCelebration key={prCelebration.id} achievement={prCelebration} onClose={() => setPrCelebration(null)} />}
        </div>
      </section>

      {sheet === 'finish' && <ConfirmSheet title="Complete the ritual?" body="Every recorded set will enter History, even if it was not claimed." primary="Save workout" onPrimary={() => finishWorkout(false)} onClose={() => setSheet(null)} />}
      {sheet === 'template-changes' && <TemplateChangesSheet changes={getTemplateChanges(active)} onUpdate={() => finishWorkout(true)} onFinish={() => finishWorkout(false)} onClose={() => setSheet(null)} />}
      {sheet === 'discard' && <ConfirmSheet danger title="Leave this workout?" body="The current workout will be discarded. Your legend deserves a finished chapter." primary="Discard workout" onPrimary={() => { setActive(null); setRest(null); setSheet(null); }} onClose={() => setSheet(null)} />}
    </main>
  );
}

function StartScreen({ templates, startWorkout, flash, soundMuted, onToggleSound }) {
  const [expanded, setExpanded] = useState(null);
  return <div className="screen start-screen">
    <header className="topbar"><BrandMark compact /><div className="topbar-actions"><SoundToggle muted={soundMuted} onToggle={onToggleSound} /><button className="icon-button" onClick={() => flash('Exercise search arrives in the next phase')}><Search size={20} /></button></div></header>
    <section className="hero-panel" aria-label="Gods of Olympus" />
    <section className="content-section template-section">
      <div className="section-heading"><div><span className="kicker">Your program</span><h3>Sacred templates</h3></div><button className="text-button" onClick={() => flash('Template editor arrives in the next phase')}><Plus size={15} /> New</button></div>
      <div className="template-stack">
        {templates.map((template, index) => <TemplateCard key={template.id} template={template} index={index} expanded={expanded === template.id} onToggle={() => setExpanded(expanded === template.id ? null : template.id)} onStart={() => startWorkout(template)} />)}
      </div>
    </section>
    <section className="content-section quick-section">
      <div className="section-heading"><div><span className="kicker">Quick start</span><h3>Begin the ritual</h3></div></div>
      <button className="primary-button" onClick={() => startWorkout(null)}><Plus size={20} /><span>EMPTY WORKOUT</span><small>Forge your own path</small></button>
    </section>
    <div className="bottom-space" />
  </div>;
}

function TemplateCard({ template, index, expanded, onToggle, onStart }) {
  const setCount = template.exercises.reduce((sum, ex) => sum + ex.sets.length, 0);
  const artIndex = template.sourceTemplateId === 'lower' || template.id === 'lower' ? 1 : 0;
  return <article className={`template-card template-${artIndex} ${expanded ? 'expanded' : ''}`} onClick={onToggle}>
    <div className="card-art" />
    <div className="template-top"><span className="protocol">{template.god}</span><button className="mini-more" onClick={(e) => e.stopPropagation()}><MoreHorizontal size={17} /></button></div>
    <div className="template-main"><div><h4>{template.name}</h4><p>{template.quote}</p></div></div>
    {!expanded && <div className="exercise-preview">{template.exercises.slice(0, 3).map((ex) => ex.name).join('  ·  ')} {template.exercises.length > 3 && <span>+{template.exercises.length - 3}</span>}</div>}
    {expanded && <div className="template-exercise-list" onClick={(event) => event.stopPropagation()}>{template.exercises.map((exercise, exerciseIndex) => <div key={exercise.id}><b>{String(exerciseIndex + 1).padStart(2, '0')}</b><span>{exercise.name}</span><small>{exercise.sets.length}×</small></div>)}</div>}
    <div className="template-meta"><span><Dumbbell size={14} />{setCount} sets</span><span><Clock3 size={14} />~55 min</span><button onClick={(event) => { event.stopPropagation(); onStart(); }}>BEGIN <span>→</span></button></div>
    {expanded && <button className="template-start-expanded" onClick={(event) => { event.stopPropagation(); onStart(); }}><Dumbbell size={16} /><span>ENTER THE ARENA</span><small>Start this workout</small></button>}
  </article>;
}

function WorkoutScreen({ workout, elapsed, rest, setRest, onBack, onFinish, updateSet, completeSet, addSet, removeSet, setActive, flash, soundMuted, onToggleSound }) {
  const [expandedNote, setExpandedNote] = useState(null);
  const done = workout.exercises.flatMap((e) => e.sets).filter((s) => s.done).length;
  const total = workout.exercises.flatMap((e) => e.sets).length;

  const addExercise = () => {
    const id = `custom-${Date.now()}`;
    setActive((w) => ({ ...w, exercises: [...w.exercises, { id, name: 'New Exercise', note: '', rest: 180, sets: [{ id: `${id}-1`, type: 'W', previous: '—', kg: '', reps: '', rir: 0, done: false }] }] }));
    flash('Exercise added');
  };

  const removeExercise = (exerciseId) => {
    setActive((workout) => ({ ...workout, exercises: workout.exercises.filter((exercise) => exercise.id !== exerciseId) }));
    setExpandedNote(null);
    flash('Exercise removed from this ritual');
  };

  return <div className="screen workout-screen">
    <header className="workout-header">
      <div className="workout-header-actions"><button className="icon-button" onClick={onBack}><ArrowLeft size={21} /></button><SoundToggle muted={soundMuted} onToggle={onToggleSound} /></div>
      <div className="live-time"><span className="live-dot" />{formatElapsed(elapsed)}<small>{done}/{total} sets</small></div>
      <button className="finish-button" onClick={onFinish}>FINISH</button>
    </header>
    <section className="workout-title-band"><span>{workout.god}</span><h2>{workout.name}</h2><p>{workout.quote}</p></section>
    <div className="exercise-list">
      {workout.exercises.length === 0 && <div className="empty-state"><span>Ω</span><h3>Your odyssey is empty</h3><p>Add the first exercise and begin the ascent.</p></div>}
      {workout.exercises.map((exercise, exerciseIndex) => (
        <article className="exercise-card" key={exercise.id}>
          <div className="exercise-heading">
            <div className="exercise-index">{String(exerciseIndex + 1).padStart(2, '0')}</div>
            <div><span>EXERCISE</span><h3>{exercise.name}</h3></div>
            <div className="exercise-actions"><button title="Superset"><Link2 size={17} /></button><button onClick={() => setExpandedNote(expandedNote === exercise.id ? null : exercise.id)}><MoreHorizontal size={18} /></button></div>
          </div>
          {(exercise.note || expandedNote === exercise.id) && <div className="exercise-note"><Sparkles size={14} /><input value={exercise.note} placeholder="Add a sacred note…" onChange={(e) => setActive((w) => ({ ...w, exercises: w.exercises.map((x) => x.id === exercise.id ? { ...x, note: e.target.value } : x) }))} />{expandedNote === exercise.id && <button className="remove-exercise" onClick={() => removeExercise(exercise.id)}><X size={13} /> REMOVE</button>}</div>}
          <div className="set-table">
            <div className="set-row set-labels"><span>SET</span><span>PREVIOUS</span><span>KG</span><span>REPS</span><span aria-hidden="true" /></div>
            {exercise.sets.map((set, setIndex) => <SetRow key={set.id} set={set} setIndex={setIndex} exercise={exercise} updateSet={updateSet} completeSet={completeSet} removeSet={removeSet} />)}
          </div>
          <div className="exercise-footer"><button onClick={() => addSet(exercise.id)}><Plus size={16} /> ADD SET <span>({formatTimer(exercise.rest)})</span></button><button className="rest-config" onClick={() => setRest({ total: exercise.rest, remaining: exercise.rest, exercise: exercise.name })}><TimerReset size={16} /></button></div>
        </article>
      ))}
      <button className="add-exercise-button" onClick={addExercise}><Plus size={18} /> ADD EXERCISE</button>
      <button className="cancel-workout" onClick={onBack}><X size={14} /> Cancel workout</button>
      <div className="workout-end-mark">Ψ</div>
    </div>
  </div>;
}

function SetRow({ set, setIndex, exercise, updateSet, completeSet, removeSet }) {
  const [menu, setMenu] = useState(false);
  const rir = Number(set.rir) || 0;
  const weight = parseMetric(set.kg) || 0;
  const reps = parseMetric(set.reps) || 0;
  return <div className={`set-entry ${set.done ? 'completed' : ''}`}>
    <div className="set-entry-content">
      <div className="set-row">
        <button className="set-number" onClick={() => setMenu(!menu)}>{set.type === 'W' ? setIndex + 1 : set.type}</button>
        <span className="previous"><span>{set.previous}</span><small>RIR: {set.previousRir ?? '—'}</small></span>
        <div className="stepper-control kg-stepper"><button aria-label="Decrease weight" onClick={() => updateSet(exercise.id, set.id, 'kg', String(Math.max(0, roundLoad(weight - 2.5))))}>−</button><input inputMode="decimal" aria-label="Weight in kilograms" value={set.kg} onChange={(e) => updateSet(exercise.id, set.id, 'kg', e.target.value)} /><button aria-label="Increase weight" onClick={() => updateSet(exercise.id, set.id, 'kg', String(roundLoad(weight + 2.5)))}>+</button></div>
        <div className="stepper-control"><button aria-label="Decrease repetitions" onClick={() => updateSet(exercise.id, set.id, 'reps', String(Math.max(0, reps - 1)))}>−</button><input inputMode="numeric" aria-label="Repetitions" value={set.reps} onChange={(e) => updateSet(exercise.id, set.id, 'reps', e.target.value)} /><button aria-label="Increase repetitions" onClick={() => updateSet(exercise.id, set.id, 'reps', String(reps + 1))}>+</button></div>
        <button className="set-delete" aria-label={`Delete set ${setIndex + 1}`} title="Delete set" onClick={() => removeSet(exercise.id, set.id)}><X size={12} /></button>
        {menu && <div className="set-menu"><button onClick={() => { updateSet(exercise.id, set.id, 'type', 'W'); setMenu(false); }}>Working</button><button onClick={() => { updateSet(exercise.id, set.id, 'type', 'WU'); setMenu(false); }}>Warm-up</button><button onClick={() => { updateSet(exercise.id, set.id, 'type', 'D'); setMenu(false); }}>Drop set</button></div>}
      </div>
      <div className="set-actions-row">
        <div className="rir-inline"><span>RIR</span><div className="stepper-control"><button aria-label="Decrease reps in reserve" onClick={() => updateSet(exercise.id, set.id, 'rir', Math.max(0, rir - 1))}>−</button><strong>{rir}</strong><button aria-label="Increase reps in reserve" onClick={() => updateSet(exercise.id, set.id, 'rir', Math.min(10, rir + 1))}>+</button></div></div>
        <button className="conquer-set" onClick={() => completeSet(exercise, set)}><Check size={16} />{set.done ? 'SET CONQUERED' : 'CLAIM THE SET'}</button>
      </div>
    </div>
  </div>;
}

function RestDock({ rest, setRest }) {
  const progress = rest.total ? ((rest.total - rest.remaining) / rest.total) * 100 : 0;
  return <div className="rest-dock">
    <div className="rest-progress" style={{ width: `${progress}%` }} />
    <button onClick={() => setRest(null)}><X size={18} /></button>
    <div><span>RESTING AFTER</span><p>{rest.exercise}</p></div>
    <strong>{formatTimer(rest.remaining)}</strong>
    <button className="rest-adjust" onClick={() => setRest((r) => ({ ...r, remaining: Math.max(0, r.remaining - 30) }))}>−30</button>
    <button className="rest-adjust" onClick={() => setRest((r) => ({ ...r, remaining: r.remaining + 30 }))}>+30</button>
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

function HistoryScreen({ items, templates, startWorkout, soundMuted, onToggleSound }) {
  const [open, setOpen] = useState(null);
  return <div className="screen history-screen">
    <header className="topbar"><BrandMark compact /><div className="topbar-actions"><SoundToggle muted={soundMuted} onToggle={onToggleSound} /><button className="icon-button"><CalendarDays size={20} /></button></div></header>
    <section className="history-hero"><span className="eyebrow">The chronicles</span><h2>HISTORY</h2><p>Proof that legends are built, not born.</p><div className="history-summary"><span><b>{items.length}</b> rituals</span><i /><span><b>{items.reduce((a, i) => a + i.prs, 0)}</b> victories</span></div></section>
    <section className="history-content">
      <div className="month-title"><span>DECEMBER · 2026</span><div /></div>
      {items.length === 0 && <div className="empty-state"><span>Ω</span><h3>No chronicles yet</h3><p>Complete a workout to write your first chapter.</p></div>}
      {items.map((item, index) => <HistoryCard key={item.id} item={item} index={index} open={open === item.id} onToggle={() => setOpen(open === item.id ? null : item.id)} onRepeat={() => {
        const template = templates.find((x) => item.name.includes(x.name.split(' ')[0])) || templates[0]; startWorkout(template);
      }} />)}
      <div className="bottom-space" />
    </section>
  </div>;
}

function HistoryCard({ item, index, open, onToggle, onRepeat }) {
  return <article className={`history-card ${open ? 'open' : ''}`}>
    <div className="history-card-art" />
    <div className="history-head"><div><span>{item.day} · {item.date}</span><h3>{item.name}</h3></div><button onClick={onToggle}>{open ? <ChevronDown size={18} /> : <MoreHorizontal size={18} />}</button></div>
    <div className="history-stats"><span><Clock3 size={15} /><b>{item.duration}</b><small>Duration</small></span><span><Dumbbell size={15} /><b>{item.volume}</b><small>Volume</small></span><span><Trophy size={15} /><b>{item.prs}</b><small>PRs</small></span></div>
    <div className="history-table"><div className="history-table-head"><span>EXERCISE</span><span>BEST SET</span></div>{item.exercises.slice(0, open ? 99 : 4).map((ex, i) => <div className="history-line" key={`${ex[1]}-${i}`}><span><b>{ex[0]}</b> {ex[1]}</span><span>{ex[2]}</span></div>)}</div>
    {open && <button className="repeat-button" onClick={onRepeat}><RotateCcw size={15} /> PERFORM AGAIN</button>}
    {!open && item.exercises.length > 4 && <button className="show-all" onClick={onToggle}>+{item.exercises.length - 4} more exercises</button>}
  </article>;
}

function StrengthScreen({ templates, goals, setGoals, flash, soundMuted, onToggleSound }) {
  const [selectedTemplateId, setSelectedTemplateId] = useState('upper');
  const selectedTemplate = templates.find((template) => template.id === selectedTemplateId) || templates[0];

  const makeGoal = (exercise) => {
    const base = exercise.sets[0] || { kg: '0', reps: '5' };
    const baseWeight = parseMetric(base.kg) || 0;
    const baseReps = parseMetric(base.reps) || 5;
    return {
      id: `goal-${exercise.id}`, exerciseId: exercise.id, name: exercise.name, program: selectedTemplate.name,
      currentWeight: String(base.kg || 0), currentReps: String(base.reps || 5),
      initialWeight: String(baseWeight), initialReps: String(baseReps),
      goalWeight: String(roundLoad(baseWeight + 10)), goalReps: String(baseReps), load: '2.5',
    };
  };
  const displayedGoals = selectedTemplate.exercises.map((exercise) => goals.find((goal) => goal.exerciseId === exercise.id) || makeGoal(exercise));

  const updateGoal = (id, key, value) => setGoals((items) => {
    const displayedGoal = displayedGoals.find((goal) => goal.id === id);
    return items.some((goal) => goal.id === id)
      ? items.map((goal) => goal.id === id ? { ...goal, [key]: value } : goal)
      : [...items, { ...displayedGoal, [key]: value }];
  });

  return <div className="screen strength-screen">
    <header className="topbar"><BrandMark compact /><div className="topbar-actions"><SoundToggle muted={soundMuted} onToggle={onToggleSound} /><div className="strength-header-icon"><TrendingUp size={19} /></div></div></header>
    <section className="strength-hero">
      <span className="eyebrow">Progressive overload</span><h2>STRENGTH<br />GOALS</h2>
      <p>One more rep. One step closer to godhood.</p>
      <div className="strength-rule"><span>5</span><i />6<i />7<i />8<i className="load-jump" /><span>+ LOAD</span></div>
    </section>
    <section className="strength-content">
      <div className="program-selector-label"><span>CHOOSE YOUR SPLIT</span><p>Every lift. One path to ascension.</p></div>
      <div className="program-selector">
        {templates.map((template) => <button key={template.id} className={selectedTemplateId === template.id ? 'active' : ''} onClick={() => setSelectedTemplateId(template.id)}>
          <span>{template.id === 'upper' ? 'I' : 'II'}</span><div><b>{template.name}</b><small>{template.exercises.length} lifts · {template.subtitle}</small></div><Check size={16} />
        </button>)}
      </div>
      <div className="strength-section-title"><div><span>LIFTS IN THIS SPLIT</span><h3>{selectedTemplate.id === 'upper' ? 'Upper ritual' : 'Lower ritual'}</h3></div><b>{displayedGoals.length}</b></div>
      <div className="goal-stack">
        {displayedGoals.map((goal, index) => <StrengthGoalCard key={goal.id} goal={goal} index={index} updateGoal={updateGoal} />)}
      </div>
      <div className="bottom-space" />
    </section>
  </div>;
}

function StrengthGoalCard({ goal, index, updateGoal }) {
  const path = calculateRepPath(goal);
  const preview = path.length > 7 ? [...path.slice(0, 6), null, path[path.length - 1]] : path;
  const reached = parseMetric(goal.currentWeight) >= parseMetric(goal.goalWeight) && parseMetric(goal.currentReps) >= parseMetric(goal.goalReps);
  const initialWeight = parseMetric(goal.initialWeight ?? (parseMetric(goal.goalWeight) - 10));
  const initialReps = parseMetric(goal.initialReps ?? goal.goalReps ?? 5);
  const totalPath = calculateRepPath({ ...goal, currentWeight: initialWeight, currentReps: initialReps });
  const progress = reached ? 100 : Math.max(0, Math.min(99, Math.round((1 - (path.length / Math.max(1, totalPath.length))) * 100)));
  return <article className="strength-goal-card">
    <div className="goal-card-glow" />
    <div className="goal-head"><div className="exercise-index">{String(index + 1).padStart(2, '0')}</div><div><span>{goal.program}</span><h3>{goal.name}</h3></div><div className="goal-status-icon"><Target size={15} /></div></div>
    <div className="goal-values">
      <div className="goal-value-group"><span>CURRENT</span><div><label><input inputMode="decimal" value={goal.currentWeight} onChange={(e) => updateGoal(goal.id, 'currentWeight', e.target.value)} /><small>KG</small></label><b>×</b><label><input inputMode="numeric" value={goal.currentReps} onChange={(e) => updateGoal(goal.id, 'currentReps', e.target.value)} /><small>REPS</small></label></div></div>
      <div className="goal-arrow">→</div>
      <div className="goal-value-group target"><span>GOAL</span><div><label><input inputMode="decimal" value={goal.goalWeight} onChange={(e) => updateGoal(goal.id, 'goalWeight', e.target.value)} /><small>KG</small></label><b>×</b><label><input inputMode="numeric" value={goal.goalReps} onChange={(e) => updateGoal(goal.id, 'goalReps', e.target.value)} /><small>REPS</small></label></div></div>
    </div>
    <div className="strength-progress"><div><span>ASCENSION PROGRESS</span><b>{progress}%</b></div><div className="strength-progress-track"><i style={{ width: `${progress}%` }} /><em style={{ left: `${progress}%` }}>Ψ</em></div><small>{goal.currentWeight} KG · THE PATH TO {goal.goalWeight} KG</small></div>
    <div className="load-row"><span><Dumbbell size={15} /> LOAD INCREMENT</span><div>{['1.25', '2.5', '5'].map((load) => <button className={goal.load === load ? 'active' : ''} key={load} onClick={() => updateGoal(goal.id, 'load', load)}>+{load}</button>)}</div></div>
    <div className="rep-result"><div className="target-orbit"><Target size={22} /></div><div><span>REMAINING PROGRESSION</span><strong>{reached ? 'GOAL CONQUERED' : `${path.length} +1 REP STEPS`}</strong></div></div>
    {!reached && <div className="rep-path"><span className="path-start">{goal.currentWeight}×{goal.currentReps}</span>{preview.map((step, i) => step ? <React.Fragment key={`${step.weight}-${step.reps}-${i}`}><i>›</i><span className={i === preview.length - 1 ? 'path-goal' : ''}>{step.weight}×{step.reps}</span></React.Fragment> : <b key={`dots-${i}`}>•••</b>)}</div>}
    <p className="goal-formula">Build to 8 reps, add {goal.load} kg, reset to 5 — repeat until the target falls.</p>
  </article>;
}

function BottomNav({ tab, setTab }) {
  return <nav className="bottom-nav">
    <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}><span><History size={22} /></span><small>HISTORY</small></button>
    <button className={`workout-nav ${tab === 'workout' ? 'active' : ''}`} onClick={() => setTab('workout')}><span><Dumbbell size={23} /></span><small>WORKOUT</small></button>
    <button className={tab === 'strength' ? 'active' : ''} onClick={() => setTab('strength')}><span><TrendingUp size={22} /></span><small>STRENGTH</small></button>
  </nav>;
}

function ConfirmSheet({ title, body, primary, onPrimary, onClose, danger }) {
  return <div className="modal-backdrop" onClick={onClose}><div className="confirm-sheet" onClick={(e) => e.stopPropagation()}><div className="sheet-handle" /><div className="sheet-symbol">Ω</div><h2>{title}</h2><p>{body}</p><button className={danger ? 'sheet-danger' : 'sheet-primary'} onClick={onPrimary}>{primary}</button><button className="sheet-cancel" onClick={onClose}>Keep training</button></div></div>;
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

createRoot(document.getElementById('root')).render(<App />);
