// References are stable for unchanged collections. Send only edited workouts.
export function changesSince(previous, next) {
  const changes = {};
  for (const key of ['templates', 'goals', 'draft', 'muted', 'exercises']) {
    if (key === 'exercises' && previous[key] === undefined && next[key]?.length === 0) continue;
    if (next[key] !== previous[key]) changes[key] = next[key];
  }
  if (previous.history !== next.history) {
    const saved = new Map(previous.history.map(item => [item.id, item]));
    changes.history = next.history.filter(item => saved.get(item.id) !== item);
  }
  return changes;
}

export function requestId() {
  return crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
}

// One in-flight request. On network failure retry the same id before later edits.
export function createWriter(initial, save, notify, { persist, recovery } = {}) {
  let saved = recovery?.saved ?? initial;
  let revision = initial.revision;
  let latest = initial;
  let pending = recovery?.pending;
  let busy = false;
  let status = 'saved';
  let durable = false;

  // Keep shared references in a single IndexedDB structured clone, including
  // the exact request id in case Postgres committed before the connection died.
  async function checkpoint() {
    const snapshot = latest;
    durable = false;
    try {
      await persist({ saved, latest: snapshot, revision, pending });
      if (snapshot === latest) durable = true;
    } catch {
      // Storage quota failures must not block online saves.
    }
  }

  function report(value) {
    status = value;
    notify(value);
  }

  async function flush() {
    if (busy || status === 'conflict') return;
    busy = true;
    let committed = false;
    try {
      while (true) {
        if (!pending) {
          const changes = changesSince(saved, latest);
          if (!Object.keys(changes).length) break;
          pending = { snapshot: latest, args: { expected_revision: revision, request_id: requestId(), changes } };
        }
        report('saving');
        if (persist) await checkpoint();
        const result = await save(pending.args);
        if (result !== revision + 1) throw new Error('Unexpected revision');
        revision = result;
        saved = pending.snapshot;
        pending = null;
        committed = true;
      }
      if (persist && committed) void checkpoint();
      report('saved');
    } catch (error) {
      report(error.message === 'tracker_conflict' ? 'conflict' : durable ? 'queued' : 'error');
    } finally {
      busy = false;
    }
  }

  return {
    write(snapshot) {
      latest = snapshot;
      if (persist && (busy || status === 'conflict')) return checkpoint();
      return flush();
    },
    retry: flush,
    isDirty: () => status !== 'saved',
    revision: () => revision,
  };
}
