import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Activity, ArrowLeft, CalendarDays, Check, ChevronDown, Clock3, Dumbbell,
  Flame, History, Link2, MoreHorizontal, Plus, RotateCcw, Search, Settings2,
  ShieldCheck, Sparkles, TimerReset, Trash2, Trophy, X,
} from 'lucide-react';
import { seedHistory, templates } from './data';
import './styles.css';

const deepClone = (value) => JSON.parse(JSON.stringify(value));
const pad = (n) => String(n).padStart(2, '0');
const formatElapsed = (seconds) => `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`;
const formatTimer = (seconds) => `${Math.floor(seconds / 60)}:${pad(seconds % 60)}`;

function BrandMark({ compact = false }) {
  return <div className={`brand-mark ${compact ? 'compact' : ''}`}><span className="brand-spear">Ψ</span><span>GODFORM</span></div>;
}

function App() {
  const [tab, setTab] = useState('workout');
  const [active, setActive] = useState(null);
  const [elapsed, setElapsed] = useState(0);
  const [rest, setRest] = useState(null);
  const [sheet, setSheet] = useState(null);
  const [toast, setToast] = useState('');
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

  const flash = (text) => {
    setToast(text);
    window.setTimeout(() => setToast(''), 2200);
  };

  const startWorkout = (template) => {
    const source = template || { id: 'empty', name: 'UNTITLED ODYSSEY', god: 'FREESTYLE', quote: 'Begin. The path will appear.', exercises: [] };
    setActive(deepClone(source)); setElapsed(0); setRest(null); setSheet(null);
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
      setRest({ total: exercise.rest, remaining: exercise.rest, exercise: exercise.name });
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

  const finishWorkout = () => {
    const allSets = active.exercises.flatMap((ex) => ex.sets);
    const doneSets = allSets.filter((set) => set.done);
    const volume = doneSets.reduce((sum, set) => sum + (Number(set.kg) || 0) * (Number(set.reps) || 0), 0);
    const item = {
      id: `h-${Date.now()}`, name: active.name,
      date: new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short' }).format(new Date()),
      day: new Intl.DateTimeFormat('en', { weekday: 'long' }).format(new Date()),
      duration: elapsed < 3600 ? `${Math.max(1, Math.round(elapsed / 60))}m` : `${Math.floor(elapsed / 3600)}h ${Math.round((elapsed % 3600) / 60)}m`,
      volume: `${volume.toLocaleString()} kg`, prs: Math.min(3, Math.floor(doneSets.length / 4)),
      exercises: active.exercises.filter((ex) => ex.sets.some((s) => s.done)).map((ex) => {
        const completed = ex.sets.filter((s) => s.done);
        const best = completed.sort((a, b) => (Number(b.kg) * Number(b.reps)) - (Number(a.kg) * Number(a.reps)))[0];
        return [`${completed.length}×`, ex.name, best ? `${best.kg} kg × ${best.reps}` : '—'];
      }),
    };
    setHistory((items) => [item, ...items]);
    setActive(null); setRest(null); setTab('history'); setSheet(null); flash('Workout entered the chronicles');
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
        <div className="app-screen">
          {active ? (
            <WorkoutScreen
              workout={active} elapsed={elapsed} rest={rest} setRest={setRest}
              onBack={() => setSheet('discard')} onFinish={() => setSheet('finish')}
              updateSet={updateSet} completeSet={completeSet} addSet={addSet} removeSet={removeSet}
              setActive={setActive} flash={flash}
            />
          ) : tab === 'workout' ? (
            <StartScreen startWorkout={startWorkout} flash={flash} />
          ) : (
            <HistoryScreen items={history} startWorkout={startWorkout} />
          )}
          {!active && <BottomNav tab={tab} setTab={setTab} />}
          {rest && active && <RestDock rest={rest} setRest={setRest} />}
          {toast && <div className="toast"><ShieldCheck size={16} />{toast}</div>}
        </div>
      </section>

      {sheet === 'finish' && <ConfirmSheet title="Complete the ritual?" body="Your completed sets, volume and victories will be saved to History." primary="Save workout" onPrimary={finishWorkout} onClose={() => setSheet(null)} />}
      {sheet === 'discard' && <ConfirmSheet danger title="Leave this workout?" body="The current workout will be discarded. Your legend deserves a finished chapter." primary="Discard workout" onPrimary={() => { setActive(null); setRest(null); setSheet(null); }} onClose={() => setSheet(null)} />}
    </main>
  );
}

function StartScreen({ startWorkout, flash }) {
  return <div className="screen start-screen">
    <header className="topbar"><BrandMark compact /><button className="icon-button" onClick={() => flash('Exercise search arrives in the next phase')}><Search size={20} /></button></header>
    <section className="hero-panel">
      <div className="hero-content"><span className="eyebrow">Olympus awaits</span><h2>START<br />WORKOUT</h2><p>Choose your trial. Ascend stronger.</p></div>
      <div className="hero-glyph">Ω</div>
    </section>
    <section className="content-section quick-section">
      <div className="section-heading"><div><span className="kicker">Quick start</span><h3>Begin the ritual</h3></div><Flame className="gold-icon" size={22} /></div>
      <button className="primary-button" onClick={() => startWorkout(null)}><Plus size={20} /><span>EMPTY WORKOUT</span><small>Forge your own path</small></button>
    </section>
    <section className="content-section template-section">
      <div className="section-heading"><div><span className="kicker">Your program</span><h3>Sacred templates</h3></div><button className="text-button" onClick={() => flash('Template editor arrives in the next phase')}><Plus size={15} /> New</button></div>
      <div className="template-stack">
        {templates.map((template, index) => <TemplateCard key={template.id} template={template} index={index} onStart={() => startWorkout(template)} />)}
      </div>
    </section>
    <div className="bottom-space" />
  </div>;
}

function TemplateCard({ template, index, onStart }) {
  const setCount = template.exercises.reduce((sum, ex) => sum + ex.sets.length, 0);
  return <article className={`template-card template-${index}`} onClick={onStart}>
    <div className="card-art" />
    <div className="template-top"><span className="protocol">{template.god}</span><button className="mini-more" onClick={(e) => e.stopPropagation()}><MoreHorizontal size={17} /></button></div>
    <div className="template-main"><div className="laurel">❯</div><div><h4>{template.name}</h4><p>{template.quote}</p></div></div>
    <div className="exercise-preview">{template.exercises.slice(0, 3).map((ex) => ex.name).join('  ·  ')} <span>+{template.exercises.length - 3}</span></div>
    <div className="template-meta"><span><Dumbbell size={14} />{setCount} sets</span><span><Clock3 size={14} />~55 min</span><button>BEGIN <span>→</span></button></div>
  </article>;
}

function WorkoutScreen({ workout, elapsed, rest, setRest, onBack, onFinish, updateSet, completeSet, addSet, removeSet, setActive, flash }) {
  const [expandedNote, setExpandedNote] = useState(null);
  const done = workout.exercises.flatMap((e) => e.sets).filter((s) => s.done).length;
  const total = workout.exercises.flatMap((e) => e.sets).length;

  const addExercise = () => {
    const id = `custom-${Date.now()}`;
    setActive((w) => ({ ...w, exercises: [...w.exercises, { id, name: 'New Exercise', note: '', rest: 180, sets: [{ id: `${id}-1`, type: 'W', previous: '—', kg: '', reps: '', done: false }] }] }));
    flash('Exercise added');
  };

  return <div className="screen workout-screen">
    <header className="workout-header">
      <button className="icon-button" onClick={onBack}><ArrowLeft size={21} /></button>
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
          {(exercise.note || expandedNote === exercise.id) && <div className="exercise-note"><Sparkles size={14} /><input value={exercise.note} placeholder="Add a sacred note…" onChange={(e) => setActive((w) => ({ ...w, exercises: w.exercises.map((x) => x.id === exercise.id ? { ...x, note: e.target.value } : x) }))} /></div>}
          <div className="set-table">
            <div className="set-row set-labels"><span>SET</span><span>PREVIOUS</span><span>KG</span><span>REPS</span><span><Check size={15} /></span></div>
            {exercise.sets.map((set, setIndex) => <SetRow key={set.id} set={set} setIndex={setIndex} exercise={exercise} updateSet={updateSet} completeSet={completeSet} removeSet={removeSet} />)}
          </div>
          <div className="exercise-footer"><button onClick={() => addSet(exercise.id)}><Plus size={16} /> ADD SET <span>({formatTimer(exercise.rest)})</span></button><button className="rest-config" onClick={() => setRest({ total: exercise.rest, remaining: exercise.rest, exercise: exercise.name })}><TimerReset size={16} /></button></div>
        </article>
      ))}
      <button className="add-exercise-button" onClick={addExercise}><Plus size={18} /> ADD EXERCISE</button>
      <button className="cancel-workout" onClick={onBack}>Cancel workout</button>
      <div className="workout-end-mark">Ψ</div>
    </div>
  </div>;
}

function SetRow({ set, setIndex, exercise, updateSet, completeSet, removeSet }) {
  const [menu, setMenu] = useState(false);
  return <div className={`set-row ${set.done ? 'completed' : ''}`}>
    <button className="set-number" onClick={() => setMenu(!menu)}>{set.type === 'W' ? setIndex + 1 : set.type}</button>
    <span className="previous">{set.previous}</span>
    <input inputMode="decimal" aria-label="Weight in kilograms" value={set.kg} onChange={(e) => updateSet(exercise.id, set.id, 'kg', e.target.value)} />
    <input inputMode="numeric" aria-label="Repetitions" value={set.reps} onChange={(e) => updateSet(exercise.id, set.id, 'reps', e.target.value)} />
    <button className="check-set" onClick={() => completeSet(exercise, set)}><Check size={18} /></button>
    {menu && <div className="set-menu"><button onClick={() => { updateSet(exercise.id, set.id, 'type', 'W'); setMenu(false); }}>Working</button><button onClick={() => { updateSet(exercise.id, set.id, 'type', 'WU'); setMenu(false); }}>Warm-up</button><button onClick={() => { updateSet(exercise.id, set.id, 'type', 'D'); setMenu(false); }}>Drop set</button><button className="danger" onClick={() => removeSet(exercise.id, set.id)}><Trash2 size={13} /> Delete</button></div>}
  </div>;
}

function RestDock({ rest, setRest }) {
  const progress = rest.total ? ((rest.total - rest.remaining) / rest.total) * 100 : 0;
  return <div className="rest-dock">
    <div className="rest-progress" style={{ width: `${progress}%` }} />
    <button onClick={() => setRest(null)}><X size={18} /></button>
    <div><span>RESTING AFTER</span><p>{rest.exercise}</p></div>
    <strong>{formatTimer(rest.remaining)}</strong>
    <button onClick={() => setRest((r) => ({ ...r, remaining: r.remaining + 30 }))}>+30</button>
  </div>;
}

function HistoryScreen({ items, startWorkout }) {
  const [open, setOpen] = useState(null);
  return <div className="screen history-screen">
    <header className="topbar"><BrandMark compact /><button className="icon-button"><CalendarDays size={20} /></button></header>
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

function BottomNav({ tab, setTab }) {
  return <nav className="bottom-nav">
    <button className={tab === 'workout' ? 'active' : ''} onClick={() => setTab('workout')}><span><Dumbbell size={22} /></span><small>WORKOUT</small></button>
    <div className="nav-crest">Ψ</div>
    <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}><span><History size={22} /></span><small>HISTORY</small></button>
  </nav>;
}

function ConfirmSheet({ title, body, primary, onPrimary, onClose, danger }) {
  return <div className="modal-backdrop" onClick={onClose}><div className="confirm-sheet" onClick={(e) => e.stopPropagation()}><div className="sheet-handle" /><div className="sheet-symbol">Ω</div><h2>{title}</h2><p>{body}</p><button className={danger ? 'sheet-danger' : 'sheet-primary'} onClick={onPrimary}>{primary}</button><button className="sheet-cancel" onClick={onClose}>Keep training</button></div></div>;
}

createRoot(document.getElementById('root')).render(<App />);
