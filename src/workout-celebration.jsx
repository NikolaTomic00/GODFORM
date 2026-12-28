import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Trophy, X } from 'lucide-react';

export default function WorkoutCelebration({ recap, onClose }) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  const { name, duration, volume, sets, counts, lifts, totalReps } = recap;
  const improved = counts.weight + counts.reps;
  const compared = sets - counts.first;
  const peak = Math.max(1, ...lifts.map(lift => lift.reps));
  const message = !sets ? 'No sets recorded. Come back ready for the first one.'
    : improved ? 'You raised the bar. Take that momentum into your next session.'
    : !compared ? 'Your first marks are in. Now you have a target to beat.'
    : 'You showed up and put in the work. That’s how strength is built.';

  return createPortal(<dialog className="recap" ref={dialog} aria-labelledby="recap-title" onCancel={onClose}>
    <div className="recap-body">
      <header>
        <img src="/zeus-pr-mascot.png" alt="" />
        <button aria-label="Close workout summary" onClick={onClose}><X size={19} /></button>
        <div><small><Trophy size={14} /> Ritual complete</small>
          <h2 id="recap-title">{name}</h2>
        </div>
      </header>
      <p>{message}</p>
      <div className="recap-stats">
        {[[duration, 'Time'], [volume, 'Volume'], [sets, 'Sets'], [totalReps, 'Reps']].map(([value, label]) =>
          <div key={label}><strong>{value}</strong><small>{label}</small></div>)}
      </div>
      {compared > 0 && <section>
        <h3>Set progress <span>{improved} of {compared} improved</span></h3>
        <div className="recap-gains">
          <div><b>{counts.weight}</b> Heavier {counts.weight === 1 ? 'set' : 'sets'}</div>
          <div><b>{counts.reps}</b> {counts.reps === 1 ? 'Set' : 'Sets'} with more reps</div>
        </div>
        <p>Compared with the last result for each set. Rep gains count at the same weight.</p>
      </section>}
      {counts.first > 0 && <p>{counts.first} {counts.first === 1 ? 'set has' : 'sets have'} no previous result yet.</p>}
      {sets > 0 && <section>
        <h3>Reps by exercise <span>{totalReps} total</span></h3>
        {lifts.map(lift => <div className="recap-lift" key={lift.id}>
          <div>{lift.name}<strong>{lift.reps}</strong></div>
          <div className="recap-track"><i style={{ width: (100 * lift.reps / peak) + '%' }} /></div>
          {lift.gains.map(({ position, gain }) => <span key={position}>Set {position + 1} · {gain}</span>)}
        </div>)}
      </section>}
    </div>
    <footer><button className="sheet-primary" onClick={onClose}>View history</button></footer>
  </dialog>, document.body);
}
