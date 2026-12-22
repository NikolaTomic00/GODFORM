import React, { useState } from 'react';
import { importHistory } from './cloud';
import { parseStrong, strongTotals, verifyImport } from './strong';

export default function StrongImport({ items, email, revision, reload, Sheet, onClose }) {
  const [preview, setPreview] = useState(null);
  const [status, setStatus] = useState('ready');
  const [error, setError] = useState('');
  const busy = status === 'saving';
  const done = status === 'verified';
  const [expectedRevision] = useState(revision);

  async function choose(event) {
    const file = event.target.files[0];
    setError('');
    setPreview(null);
    if (!file) return;
    try {
      const workouts = parseStrong(await file.text());
      const existing = new Map(items.map(item => [item.id, item]));
      const added = workouts.filter(item => !existing.has(item.id));
      setPreview({ added, totals: strongTotals(workouts), expected: workouts.map(item => existing.get(item.id) ?? item) });
    } catch (err) {
      setError(err.message);
    }
  }

  async function submit() {
    setStatus('saving');
    try {
      const stored = await importHistory(email, expectedRevision, preview.added);
      if (!verifyImport(preview.expected, stored)) throw new Error('Verification failed. Check your history before retrying.');
      setStatus('verified');
    } catch (err) {
      setStatus('failed');
      setError(err.message === 'tracker_conflict' ? 'Your history changed. Reload and select the file again.'
        : 'Could not confirm the import. Reload and check History. ' + err.message);
    }
  }

  const close = () => {
    if (busy) return;
    if (done || status === 'failed') reload();
    else onClose();
  };
  const totals = preview?.totals;
  return <Sheet title="Import Strong CSV" onClose={close} className="strong-import">
    <p>{email}</p>
    {status === 'ready' && <label className="template-name-field"><span>Strong export · kg</span>
      <input type="file" accept=".csv,text/csv" onChange={choose} /></label>}
    {preview && <>
      <h3>{done ? 'Verified in Supabase' : preview.added.length + ' new workouts'}</h3>
      <p>{totals.workouts} workouts · {totals.sets} sets · {totals.reps} reps<br />
        {totals.timers} rest timers · {totals.drops} drop sets · {totals.notes} notes<br />
        {totals.volume} kg total volume · {totals.workouts - preview.added.length} already imported</p>
      <p>{preview.expected.at(-1).date} – {preview.expected[0].date}</p>
    </>}
    {error && <p role="alert">{error}</p>}
    {done || status === 'failed' ? <button className="sheet-primary" onClick={close}>Reload workouts</button>
      : <button disabled={!preview || busy} className="sheet-primary" onClick={submit}>
        {busy ? 'Saving and verifying…' : preview?.added.length === 0 ? 'Verify existing workouts' : 'Import workouts'}
      </button>}
  </Sheet>;
}
