import React, { useEffect, useState } from 'react';
import { rpc } from './cloud';

const endpoint = import.meta.env.VITE_SUPABASE_URL + '/rest/v1/rpc/send_steps';

export function usePhoneSteps(day) {
  const [result, setResult] = useState({});
  const [error, setError] = useState('');
  const [version, refresh] = useState(0);
  useEffect(() => {
    let stopped = false;
    let pending = false;
    async function read() {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const data = await rpc('read_steps', { selected_day: day });
        if (!stopped) {
          setResult({ ...data, day });
          setError('');
        }
      } catch (err) {
        if (!stopped) setError(err.code === 'PGRST202'
          ? 'iPhone sync needs the Steps database update.'
          : 'Could not refresh iPhone steps. Retrying…');
      } finally {
        pending = false;
      }
    }
    read();
    const timer = setInterval(read, 60000);
    document.addEventListener('visibilitychange', read);
    window.addEventListener('pageshow', read);
    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', read);
      window.removeEventListener('pageshow', read);
    };
  }, [day, version]);
  return { ...result, logs: result.day === day ? result.logs : null, error,
    reload: () => refresh(value => value + 1) };
}

function CopyField({ label, value }) {
  const [status, setStatus] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setStatus('Copied');
    } catch {
      setStatus('Select and copy');
    }
  }
  return <div>
    <button className="weight-line" onClick={copy}>{label} <strong>{status || 'Copy'}</strong></button>
    {status === 'Select and copy' && <code>{value}</code>}
  </div>;
}

export function PhoneSync({ phone }) {
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function configure(connect) {
    if (!connect && !window.confirm('Stop future uploads from this shortcut? Saved readings will stay available.')) return;
    setBusy(true);
    setError('');
    try {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      setToken(await rpc('set_step_device', { zone_name: connect ? zone : null }));
      phone.reload();
    } catch {
      setError('Could not change the connection. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  return <section className="phone-sync">
    <span className="eyebrow">Apple Health · iPhone</span>
    {phone.error && <p role="status">{phone.error}</p>}
    {error && <p role="alert">{error}</p>}
    {phone.paired || token ? <>
      <p>{phone.synced ? 'Last sync · ' + new Date(phone.synced).toLocaleString() : 'Waiting for the first upload'}</p>
      <a className="weight-action" href="shortcuts://run-shortcut?name=GODFORM%20Steps">Sync now</a>
      {token && <details open={!phone.synced}>
        <summary>Set up GODFORM Steps</summary>
        <ol>
          <li>In Shortcuts, create <b>GODFORM Steps</b>. Add <b>Find Health Samples</b> with Type = Steps and Start Date = Today. Choose your iPhone as the only source to avoid duplicates.</li>
          <li>Use <b>Get Details of Health Samples</b> → Value, then <b>Calculate Statistics</b> → Sum.</li>
          <li>Add <b>Get Contents of URL</b>. Paste the URL below and select POST. Add the header <b>apikey</b>. In the JSON body add <b>token</b> (Text) and <b>steps</b> (Number, select the Sum variable).</li>
        </ol>
        <CopyField label="URL" value={endpoint} />
        <CopyField label="apikey" value={import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY} />
        <CopyField label="Private token" value={token} />
        <p>Copy the token before leaving Steps. Disconnect and reconnect to replace it.</p>
        <p>Run once and allow access. Under Automation, add Time of Day → Daily → Run Immediately → GODFORM Steps for each desired time.</p>
      </details>}
      <button className="weight-line" disabled={busy} onClick={() => configure(false)}>Disconnect iPhone</button>
    </> : <button className="weight-action" disabled={busy || phone.paired == null}
      onClick={() => configure(true)}>Connect Apple Health</button>}
  </section>;
}
