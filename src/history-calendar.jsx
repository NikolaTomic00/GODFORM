import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const pad = n => String(n).padStart(2, '0');
const months = Array.from({ length: 12 }, (_, i) =>
  new Date(2020, i, 1).toLocaleDateString('en', { month: 'long' }));

function dayKey(date) {
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
}

export function workoutDay(item) {
  if (item.sourceDate) return item.sourceDate.slice(0, 10);
  return dayKey(new Date(item.completedAt));
}

export function HistoryCalendar({ items, selected, onSelect }) {
  const today = dayKey(new Date());
  const counts = new Map();
  for (const item of items) {
    const key = workoutDay(item);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const [month, setMonth] = useState(() => (selected || (items.length ? workoutDay(items[0]) : today)).slice(0, 7));
  const [year, number] = month.split('-').map(Number);
  const first = new Date(year, number - 1, 1);
  const days = new Date(year, number, 0).getDate();
  const years = [...new Set([today, month, ...counts.keys()].map(k => k.slice(0, 4)))].sort().reverse();
  const move = step => setMonth(dayKey(new Date(year, number - 1 + step, 1)).slice(0, 7));
  const total = [...counts].reduce((n, [key, count]) => key.startsWith(month) ? n + count : n, 0);
  return <section className="history-calendar" aria-label="Workout calendar">
    <div className="calendar-controls">
      <button aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft size={18} /></button>
      <select aria-label="Month" value={number} onChange={e => setMonth(year + '-' + pad(e.target.value))}>
        {months.map((label, i) => <option key={label} value={i + 1}>{label}</option>)}
      </select>
      <select aria-label="Year" value={year} onChange={e => setMonth(e.target.value + '-' + pad(number))}>
        {years.map(y => <option key={y}>{y}</option>)}
      </select>
      <button aria-label="Next month" onClick={() => move(1)}><ChevronRight size={18} /></button>
    </div>
    <div className="calendar-days">
      {['Mo','Tu','We','Th','Fr','Sa','Su'].map(day => <small key={day}>{day}</small>)}
      {Array.from({ length: days }, (_, index) => {
        const key = month + '-' + pad(index + 1);
        const count = counts.get(key) ?? 0;
        return <button key={key} style={index ? undefined : { gridColumnStart: (first.getDay() + 6) % 7 + 1 }}
          disabled={!count} aria-label={key + ', ' + count + (count === 1 ? ' workout' : ' workouts')}
          aria-pressed={selected === key} aria-current={today === key ? 'date' : undefined}
          onClick={() => onSelect(key === selected ? '' : key)}>{index + 1}
          {count > 0 && <i>{count > 1 ? '••' : '•'}</i>}</button>;
      })}
    </div>
    <button className="calendar-month" disabled={!total} onClick={() => onSelect(month)}>
      View {total} {total === 1 ? 'workout' : 'workouts'} in {months[number - 1]}
    </button>
  </section>;
}
