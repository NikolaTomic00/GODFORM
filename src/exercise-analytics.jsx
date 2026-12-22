import React, { useState } from 'react';
import { ArrowLeft, Clock3, Dumbbell, TrendingUp, Trophy } from 'lucide-react';
import { bestSet, monthlyExerciseTotals, parseMetric } from './workout-history';

const formatNumber = new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format;
const fullDate = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short', year: 'numeric' });
const shortDate = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short' });
const monthDate = new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' });
const setText = (set) => `${set.kg} kg × ${set.reps}`;
const countLabel = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;
const sessionDate = (session, formatter) => session.timestamp === null
  ? session.label || 'Undated workout' : formatter.format(session.timestamp);
const SET_TYPES = { W: 'Working', WU: 'Warm-up', D: 'Drop set' };

const METRICS = [
  { id: 'load', label: 'Top weight', unit: 'kg', value: (session) => parseMetric(session.best.kg) },
  { id: 'volume', label: 'Volume', unit: 'kg', value: (session) => session.volume },
  { id: 'reps', label: 'Total reps', unit: 'reps', value: (session) => session.reps },
];

export function ExerciseAnalytics({ sessions, onBack, backLabel = 'All Exercises' }) {
  const latest = sessions[0];
  const record = bestSet(sessions.map((session) => session.best));
  const months = monthlyExerciseTotals(sessions);
  return <div className="exercise-analysis">
    <button className="analysis-back" onClick={onBack}><ArrowLeft size={15} /> {backLabel}</button>
    {!latest ? <div className="analysis-panel analysis-empty">
      <Dumbbell size={28} /><h3>No workout history yet</h3><p>Save a workout with this exercise to see its sets and progression here.</p>
    </div> : <>
      <div className="analysis-stats">
        <div><Dumbbell size={15} /><span>Latest top set</span><strong>{setText(latest.best)}</strong></div>
        <div><Trophy size={15} /><span>All-time top set</span><strong>{setText(record)}</strong></div>
        <div><Clock3 size={15} /><span>Sessions</span><strong>{sessions.length}</strong></div>
      </div>
      <ProgressionChart sessions={sessions} />
      <MonthlyProgress months={months} />
      <section className="analysis-panel">
        <div className="analysis-panel-title"><h3>Workout history</h3><span>{countLabel(sessions.length, 'session')}</span></div>
        {sessions.map((session, index) => <SessionDetails key={session.id} session={session} initiallyOpen={index === 0} />)}
      </section>
    </>}
  </div>;
}

function ProgressionChart({ sessions }) {
  const [metricId, setMetricId] = useState('load');
  const [showAll, setShowAll] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const metric = METRICS.find(({ id }) => id === metricId);
  const available = sessions.filter((session) => Number.isFinite(metric.value(session)));
  const plotted = (showAll ? available : available.slice(0, 12)).reverse();
  const selected = plotted.find((session) => session.id === selectedId) ?? plotted.at(-1);
  const maxValue = plotted.reduce((highest, session) => Math.max(highest, metric.value(session)), 0);
  const step = Math.max(1, Math.ceil(maxValue / 3));
  return <section className="analysis-panel">
    <div className="analysis-panel-title"><h3><TrendingUp size={17} /> Progression</h3>
      {available.length > 12 && <button className="analysis-range" onClick={() => setShowAll(!showAll)}>{showAll ? 'Last 12' : 'Show all'}</button>}
    </div>
    <div className="analysis-metrics" aria-label="Progression metric">
      {METRICS.map((item) => <button key={item.id} aria-pressed={metricId === item.id} onClick={() => setMetricId(item.id)}>{item.label}</button>)}
    </div>
    {selected ? <>
      <div className="analysis-chart-detail" aria-live="polite"><strong>{formatNumber(metric.value(selected))} {metric.unit}</strong>
        <span>{sessionDate(selected, fullDate)} · {setText(selected.best)}</span>
      </div>
      <div className="analysis-chart">
        <div className="analysis-chart-scale" aria-hidden="true">{[3, 2, 1, 0].map((tick) => <span key={tick}>{formatNumber(tick * step)}</span>)}</div>
        <div className="analysis-chart-scroll">
          <div className="analysis-chart-bars" style={{ gridTemplateColumns: `repeat(${plotted.length}, minmax(44px, 1fr))` }}>
            {plotted.map((session) => {
              const value = metric.value(session);
              const label = sessionDate(session, shortDate);
              return <button key={session.id} aria-pressed={selected.id === session.id}
                aria-label={`${label}, ${metric.label}: ${formatNumber(value)} ${metric.unit}`}
                onClick={() => setSelectedId(session.id)}>
                <span className="analysis-bar-slot"><i style={{ height: `${value / (3 * step) * 100}%` }} /></span>
                <small>{label}</small>
              </button>;
            })}
          </div>
        </div>
      </div>
    </> : <p>This metric needs a workout with individual sets.</p>}
  </section>;
}

function MonthlyProgress({ months }) {
  const maxLoad = months.reduce((max, month) => Math.max(max, parseMetric(month.best.kg)), 0);
  return <section className="analysis-panel">
    <div className="analysis-panel-title"><h3>Month by month</h3></div>
    {months.length ? <div className="analysis-months">{months.map((month) => {
      const prior = month.previous;
      const weight = parseMetric(month.best.kg);
      const delta = prior ? weight - parseMetric(prior.best.kg) : null;
      const repDelta = delta === 0 ? parseMetric(month.best.reps) - parseMetric(prior.best.reps) : 0;
      const change = delta === null ? 'No prior month logged' : delta === 0
        ? repDelta ? `${repDelta > 0 ? '+' : '−'}${Math.abs(repDelta)} reps at same weight` : 'Same top set'
        : `${delta > 0 ? '+' : '−'}${formatNumber(Math.abs(delta))} kg vs prior month`;
      const completeVolume = month.detailed === month.sessions;
      const volumeDelta = prior && completeVolume && prior.detailed === prior.sessions && prior.volume > 0
        ? (month.volume / prior.volume - 1) * 100 : null;
      return <article className="analysis-month" key={month.key}>
        <div><h4>{monthDate.format(month.timestamp)}</h4><strong>{setText(month.best)}</strong></div>
        <div className="analysis-month-track" aria-hidden="true"><i style={{ width: `${maxLoad ? weight / maxLoad * 100 : 0}%` }} /></div>
        <div className="analysis-month-meta"><span>{change}</span><span>{countLabel(month.sessions, 'session')}</span></div>
        {month.detailed > 0 && <div className="analysis-month-meta">
          <span>{countLabel(month.sets, 'set')} · {formatNumber(month.volume)} kg {completeVolume ? 'volume' : 'known volume'}</span>
          {volumeDelta !== null && <span>{volumeDelta > 0 ? '+' : ''}{formatNumber(volumeDelta)}% volume</span>}
        </div>}
      </article>;
    })}</div> : <p>Monthly progress needs dated workouts.</p>}
  </section>;
}

function SessionDetails({ session, initiallyOpen }) {
  return <details className="analysis-session" open={initiallyOpen}>
    <summary>
      <span><strong>{sessionDate(session, fullDate)}</strong><small>{session.name}</small></span>
      <span><b>{setText(session.best)}</b><small>{session.summaryOnly ? 'Best set only' : `${countLabel(session.sets.length, 'set')} · ${formatNumber(session.volume)} kg`}</small></span>
    </summary>
    {session.sourceName && <small>Strong · {session.sourceName}</small>}
    {session.note && <p>{session.note}</p>}
    {session.summaryOnly ? <p>This workout only saved the best set.</p> : <table className="analysis-sets">
      <thead><tr><th>Set</th><th>Type</th><th>Weight × reps</th><th>RIR</th></tr></thead>
      <tbody>{session.recorded.map((set, index) => <tr key={`${set.position}-${index}`}>
        <td>{set.position + 1}</td><td>{SET_TYPES[set.type] ?? (set.type || '—')}
          {set.restSeconds != null && <small>{set.restSeconds}s rest</small>}</td>
        <td>{setText(set)}</td><td>{set.rir ?? '—'}{set.rpe != null && <small>RPE {set.rpe}</small>}</td>
      </tr>)}</tbody>
    </table>}
  </details>;
}
