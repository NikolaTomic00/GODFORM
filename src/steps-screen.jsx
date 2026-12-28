import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Flame, Footprints, Pencil, Zap } from 'lucide-react';
import { weightStats } from './weight';
import { PhoneSync, usePhoneSteps } from './iphone-steps';

const dayKey = date => date.toLocaleDateString('sv-SE');
const format = value => value.toLocaleString('en-US');

function StepGoal({ total, goal, onSave }) {
  const [editing, setEditing] = useState(false);
  const reached = total >= goal;
  const percent = Math.min(100, (total ?? 0) / goal * 100);
  return <section className={`step-goal ${reached ? 'conquered' : ''}`}>
    {reached && <img src="/zeus-pr-mascot.png" alt="Zeus celebrating your step goal" />}
    <button className="goal-edit" onClick={() => setEditing(true)}>
      Daily goal · {format(goal)} <Pencil size={13} />
    </button>
    {editing && <form className="goal-form" onSubmit={event => {
      event.preventDefault();
      onSave(event.currentTarget.elements.goal.valueAsNumber);
      setEditing(false);
    }}>
      <input autoFocus aria-label="Daily step goal" name="goal" type="number" inputMode="numeric"
        required min="1" max="999999" defaultValue={goal} />
      <button>Save</button>
      <button type="button" onClick={() => setEditing(false)}>Cancel</button>
    </form>}
    <strong aria-live="polite">{reached ? 'Olympus conquered' : `${format(goal - (total ?? 0))} steps left`}</strong>
    {reached && <p>Even Zeus stands in awe.</p>}
    <div className="bolt-track" role="progressbar" aria-label="Daily steps" aria-valuemin={0}
      aria-valuemax={goal} aria-valuenow={Math.min(total ?? 0, goal)}>
      <div style={{ width: percent + '%' }}><Zap size={25} fill="currentColor" /></div>
    </div>
    <div className="goal-caption">
      <span>{reached ? (total > goal ? '+' + format(total - goal) + ' beyond goal' : 'Goal reached') :
        percent >= 75 ? 'The summit is close' : percent >= 50 ? 'Halfway to Olympus' : 'Ascend Olympus'}</span>
      <b>{Math.floor(percent)}%</b>
    </div>
  </section>;
}

function StepChart({ readings }) {
  const total = readings.at(-1)?.[1] ?? 0;
  const interval = Math.max(250, Math.ceil(total / 1000) * 250);
  const points = [[44, 176], ...readings.map(([time, count]) => {
    const [hour, minute] = time.split(':').map(Number);
    return [44 + (hour + minute / 60) * 12, 176 - count / interval * 40];
  })];
  const line = points.map(point => point.join(',')).join(' ');
  return <svg className="step-chart" viewBox="0 0 344 202" role="img" aria-label="Cumulative steps by time of day">
    <defs><linearGradient id="step-fill" x2="0" y2="1">
      <stop stopColor="currentColor" stopOpacity=".35" />
      <stop offset="1" stopColor="currentColor" stopOpacity=".02" />
    </linearGradient></defs>
    {[0, 1, 2, 3, 4].map(i => <g key={i} transform={`translate(0 ${176 - i * 40})`}>
      <text x="38" y="3" textAnchor="end">{format(interval * i)}</text>
      <path d="M44 0H332" stroke="var(--line)" />
    </g>)}
    {[0, 4, 8, 12, 16, 20, 24].map(hour =>
      <text key={hour} x={44 + hour * 12} y="195" textAnchor="middle">{hour}h</text>)}
    {readings.length ? <>
      <polygon points={line + ' ' + points.at(-1)[0] + ',176'} fill="url(#step-fill)" />
      <polyline points={line} fill="none" stroke="currentColor" strokeWidth="2" />
      {readings.map(([time, count], i) =>
        <circle key={time} cx={points[i + 1][0]} cy={points[i + 1][1]} r="3.5" fill="currentColor">
          <title>{time} · {format(count)} steps</title>
        </circle>)}
    </> : <text x="188" y="80" textAnchor="middle">No steps logged</text>}
  </svg>;
}

function StepForm({ latest, logs, onSave }) {
  const [time, setTime] = useState(latest);
  const [value, setValue] = useState(logs[latest] ?? '');
  const count = Number(value);
  const invalid = Object.entries(logs).some(([key, steps]) =>
    (key < time && steps > count) || (key > time && steps < count));
  return <form onSubmit={event => {
    event.preventDefault();
    onSave({ ...logs, [time]: count });
  }}>
    <div className="weight-fields">
      <label>Steps so far<input required type="number" min="0" max="999999" inputMode="numeric"
        placeholder="Daily total" value={value} onChange={event => setValue(event.target.value)} /></label>
      <label>Time<input required type="time" max={latest} value={time} onChange={event => {
        setTime(event.target.value);
        setValue(logs[event.target.value] ?? '');
      }} /></label>
    </div>
    {value !== '' && invalid && <small role="alert">The daily total must increase or stay the same over time.</small>}
    <button className="weight-action" disabled={invalid || logs[time] === count && value !== ''}>
      {time in logs ? 'Update steps' : 'Log steps'}
    </button>
  </form>;
}

export default function StepsScreen({ topbar, data, save }) {
  const [now, setNow] = useState(() => new Date());
  const [selected, setSelected] = useState(null);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);
  const today = dayKey(now);
  const day = selected ?? today;
  const date = new Date(day + 'T12:00:00');
  const latest = day === today ? now.toTimeString().slice(0, 5) : '23:59';
  const phone = usePhoneSteps(day);
  const logs = phone.logs ?? data.steps?.[day] ?? {};
  const readings = Object.entries(logs).sort(([a], [b]) => a.localeCompare(b));
  const total = readings.at(-1)?.[1];
  const { current } = weightStats(data);
  const goalDay = Object.keys(data.stepGoals ?? {}).filter(key => key <= day).sort().at(-1);
  const goal = data.stepGoals?.[goalDay] ?? 10000;
  // Estimate 2.7 kcal per pound for 10,000 steps, independent of the chosen goal.
  const calories = Math.round(current * 2.2 * 2.7 * total / 10000);
  function move(days) {
    const next = new Date(date);
    next.setDate(next.getDate() + days);
    setSelected(dayKey(next) === today ? null : dayKey(next));
  }
  return <div className="screen strength-screen weight-screen steps-screen">
    {topbar}
    <section className="strength-hero">
      <div className="step-date">
        <button aria-label="Previous day" onClick={() => move(-1)}><ChevronLeft /></button>
        {date.toLocaleDateString('en-GB', { weekday:'short', day:'numeric', month:'short', year:'numeric' })}
        <button aria-label="Next day" disabled={day >= today} onClick={() => move(1)}><ChevronRight /></button>
      </div>
      <span className="eyebrow"><Footprints size={18} /> Steps</span>
      <h2>{total == null ? '—' : format(total)}</h2>
      <p><Flame size={17} color="var(--gold-bright)" />
        {Number.isFinite(current) ? `${Number.isFinite(calories) ? '≈ ' + format(calories) : '—'} active kcal · ${current} kg` : 'Log your weight in Nutrition to estimate kcal'}
      </p>
    </section>
    <div className="weight-content">
      <StepGoal key={'goal-' + day} total={total} goal={goal}
        onSave={value => save({ stepGoals: { ...data.stepGoals, [day]: value } })} />
      <section>
        <span className="eyebrow">Daily progress</span>
        <StepChart readings={readings} />
      </section>
      {day === today && <PhoneSync phone={phone} />}
      {!phone.logs && <StepForm key={day} latest={latest} logs={logs}
        onSave={entries => save({ steps: { ...data.steps, [day]: entries } })} />}
    </div>
  </div>;
}
