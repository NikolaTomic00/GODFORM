import React, { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { createStore, del, get, set } from 'idb-keyval';
import { templates } from './data';
import { createWriter, requestId } from './tracker-store';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
// Only Supabase Auth uses this store. Workout data always comes from Postgres.
const sessions = createStore('ascension-auth', 'sessions');
const standalone = navigator.standalone || window.matchMedia?.('(display-mode: standalone)').matches;
const offlineStore = standalone && createStore('ascension-workouts', 'accounts');
const offlineKey = id => url + '/' + id;
const authStorage = {
  getItem: async name => (await get(name, sessions)) ?? null,
  setItem: (name, value) => set(name, value, sessions),
  removeItem: name => del(name, sessions),
};
const client = url && key?.startsWith('sb_publishable_') ? createClient(url, key, {
  auth: { persistSession: true, storage: authStorage, autoRefreshToken: true },
}) : null;

export async function rpc(name, args) {
  const { data, error } = await client.rpc(name, args).abortSignal(AbortSignal.timeout(20000));
  if (error) throw error;
  return data;
}

async function loadAccount() {
  const data = await rpc('load_tracker');
  if (data) return data;
  // Only initialize a new account after a successful read, never on a failed request.
  try {
    await rpc('save_tracker', { expected_revision: 0, request_id: requestId(), changes: { templates } });
  } catch (error) {
    if (error.message !== 'tracker_conflict') throw error;
  }
  const initial = await rpc('load_tracker');
  if (!initial) throw new Error('Account initialization failed');
  return initial;
}

async function openAccount(id, forceCloud) {
  if (!standalone) return loadAccount();
  const key = offlineKey(id);
  const cached = await get(key, offlineStore).catch(() => null);
  const persist = record => set(key, record, offlineStore);
  const restore = () => ({
    ...cached.latest, revision: cached.revision, offline: { persist, recovery: cached },
  });
  if (!forceCloud && cached && (cached.pending || !navigator.onLine)) return restore();
  try {
    const state = await loadAccount();
    await persist({ latest: state, saved: state, revision: state.revision }).catch(() => {});
    return { ...state, offline: { persist, recovery: { saved: state } } };
  } catch (error) {
    if (!forceCloud && cached && (!navigator.onLine || /fetch|network|timeout/i.test(error.message))) return restore();
    throw error;
  }
}

export function useCloudSave(initial, snapshot, reload) {
  const [status, setStatus] = useState('saved');
  const [writer] = useState(() => createWriter(initial, args => {
    if (standalone && !navigator.onLine) throw new Error('offline');
    return rpc('save_tracker', args);
  }, setStatus, initial.offline));
  useEffect(() => { writer.write(snapshot); }, [writer, snapshot]);
  useEffect(() => {
    if (status !== 'queued') return;
    const timer = setInterval(() => { if (navigator.onLine) writer.retry(); }, 30000);
    return () => clearInterval(timer);
  }, [status, writer]);
  useEffect(() => {
    function warn(event) {
      if (!writer.isDirty()) return;
      event.preventDefault();
      event.returnValue = '';
    }
    async function resume() {
      if (writer.isDirty()) return writer.retry();
      const before = writer.revision();
      const { data } = await client.from('tracker_settings').select('revision').single();
      if (data?.revision > before && !writer.isDirty() && before === writer.revision()) reload();
    }
    window.addEventListener('beforeunload', warn);
    window.addEventListener('online', resume);
    window.addEventListener('focus', resume);
    return () => {
      window.removeEventListener('beforeunload', warn);
      window.removeEventListener('online', resume);
      window.removeEventListener('focus', resume);
    };
  }, [writer, reload]);
  return { status, retry: writer.retry, revision: writer.revision() };
}

// Import only from the read-only History screen and use the same optimistic
// lock as regular saves. A stale preview can never overwrite newer edits.
export async function importHistory(email, revision, history) {
  const { data, error } = await client.auth.getUser();
  if (error || data.user?.email !== email) throw new Error('Check the signed-in account and try again.');
  if (history.length) {
    await rpc('save_tracker', { expected_revision: revision, request_id: requestId(), changes: { history } });
  }
  return (await rpc('load_tracker')).history;
}

function Login() {
  const [signup, setSignup] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const credentials = { email: form.get('email').trim(), password: form.get('password') };
    setBusy(true);
    setMessage('');
    try {
      const { data, error } = signup
        ? await client.auth.signUp({ ...credentials, options: { emailRedirectTo: location.origin } })
        : await client.auth.signInWithPassword(credentials);
      if (error) throw error;
      if (!data.session) {
        setSignup(false);
        setMessage('Check your email to confirm your account, then sign in here.');
      }
    } catch (error) {
      setMessage(error.message || 'Could not connect. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  return <form onSubmit={submit}>
    <h1>{signup ? 'Create account' : 'Sign in'}</h1>
    <label className="template-name-field"><span>Email</span>
      <input name="email" type="email" autoComplete="username" required />
    </label>
    <label className="template-name-field"><span>Password</span>
      <input type="password" name="password" minLength={signup ? 8 : 1} required
        autoComplete={signup ? 'new-password' : 'current-password'} />
    </label>
    {message && <p role="status">{message}</p>}
    <button className="sheet-primary" disabled={busy}>{busy ? 'Connecting…' : signup ? 'Create account' : 'Sign in'}</button>
    <button type="button" className="sheet-cancel" disabled={busy}
      onClick={() => { setMessage(''); setSignup(!signup); }}>
      {signup ? 'Back to sign in' : 'Create account'}
    </button>
  </form>;
}

function Gate({ children }) {
  return <main className="login-page"><section>
    <div className="brand-mark"><span className="brand-spear">Ψ</span> ASCENSION</div>
    {children}
  </section></main>;
}

function Account({ user, App }) {
  const [initial, setInitial] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const reload = React.useCallback(() => {
    setInitial(null);
    setFailed(false);
    setAttempt(value => value + 1);
  }, []);
  useEffect(() => {
    let cancelled = false;
    openAccount(user.id, attempt > 0).then(state => { if (!cancelled) setInitial(state); })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [attempt, user.id]);
  const logout = async () => {
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) window.alert('Could not sign out. Please try again.');
    else if (standalone) await del(offlineKey(user.id), offlineStore);
  };
  if (!initial) return <Gate>{failed ? <>
    <p role="alert">Could not load your workouts. Check your connection.</p>
    <button className="sheet-primary" onClick={reload}>Retry</button>
    <button className="sheet-cancel" onClick={logout}>Sign out</button>
  </> : <p role="status">Loading your workouts…</p>}</Gate>;
  const nickname = user.user_metadata?.nickname;
  async function saveNickname(value) {
    const { error } = await client.auth.updateUser({ data: { nickname: value } });
    if (error) throw error;
  }
  return <App initial={initial} email={user.email} logout={logout} reload={reload}
    nickname={typeof nickname === 'string' ? nickname.trim() : ''} saveNickname={saveNickname} />;
}

export function CloudApp({ App }) {
  const [user, setUser] = useState(undefined);
  useEffect(() => {
    if (!client) return;
    const { data } = client.auth.onAuthStateChange((event, session) => setUser(session?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  if (!client) return <Gate><p>Supabase configuration missing. Check the project URL and publishable key.</p></Gate>;
  if (user === undefined) return <Gate><p>Connecting…</p></Gate>;
  if (!user) return <Gate><Login /></Gate>;
  return <Account key={user.id} user={user} App={App} />;
}
