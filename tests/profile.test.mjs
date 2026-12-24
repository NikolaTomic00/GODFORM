import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { JSDOM } from 'jsdom';
import { IDBFactory } from 'fake-indexeddb';
import { build } from 'vite';

test('profile, remembered session, calendar filters, imported exercise analytics and sign-out', async t => {
  const result = await build({
    logLevel: 'silent',
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify('https://example.supabase.co'),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify('sb_publishable_test'),
    },
    build: { write: false, modulePreload: false, rolldownOptions: { output: { format: 'iife', codeSplitting: false } } },
  });
  const app = result.output.find(file => file.isEntry).code;
  const indexedDB = new IDBFactory();
  let user = { id: 'tester', email: 'test@example.test', user_metadata: {} };
  let logins = 0;
  let draft = null;
  const requests = [];
  async function mockApi(request, options) {
    const path = new URL(request.url ?? request).pathname;
    requests.push(path);
    if (path.endsWith('/token')) {
      logins++;
      return Response.json({ user, expires_in: 3600, access_token: 'test', refresh_token: 'test', token_type: 'bearer' });
    }
    if (path.endsWith('/user')) {
      if (options.method === 'PUT') user = { ...user, user_metadata: JSON.parse(options.body).data };
      return Response.json(user);
    }
    if (path.endsWith('/logout')) return new Response(null, { status: 204 });
    if (path.endsWith('/load_tracker')) return Response.json({
      revision: 1, templates: [], goals: [], draft, history: ['2026-12-17 17:30:00', '2025-02-14 13:20:11', '2025-02-14 12:30:41'].map(sourceDate => ({
        id: 'strong-' + sourceDate, name: 'Test', sourceDate, completedAt: sourceDate.replace(' ', 'T') + 'Z',
        prs: 0, exercises: [['1×', 'Test lift', '92.5 kg × 4']],
        exerciseData: [{ id: 'test', name: 'Test lift', sets: [{ kg: '92.5', reps: '4', rir: null, restSeconds: 180 }] }],
      })),
    });
    throw new Error('Unexpected request ' + path);
  }

  let page;
  function openPage(clock, installed = false, online = true) {
    page?.close();
    page = new JSDOM('<div id="root"></div>', {
      url: 'https://example.test/', runScripts: 'outside-only',
    }).window;
    Object.assign(page, { indexedDB, fetch: mockApi, Request, Response, Headers, TextEncoder, TextDecoder });
    Object.defineProperties(page.navigator, {
      standalone: { value: installed },
      onLine: { value: online },
    });
    if (clock) page.Date.now = clock;
    page.eval(app);
  }
  t.after(() => page?.close());
  const find = selector => page.document.querySelector(selector);
  async function waitFor(selector) {
    for (let i = 0; i < 100; i++) {
      if (find(selector)) return find(selector);
      await delay(20);
    }
    assert.fail('Missing ' + selector + ' after ' + requests.join(', '));
  }

  openPage();
  (await waitFor('[name=email]')).value = user.email;
  find('[name=password]').value = 'testing123';
  find('form').requestSubmit();
  (await waitFor('.profile-button')).click();
  const input = await waitFor('input[autocomplete=nickname]');
  const setter = Object.getOwnPropertyDescriptor(page.HTMLInputElement.prototype, 'value').set;
  setter.call(input, '  Atlas  ');
  input.dispatchEvent(new page.Event('input', { bubbles: true }));
  await delay(10);
  find('.profile-sheet form').requestSubmit();
  for (let i = 0; i < 100 && find('.profile-sheet'); i++) await delay(10);
  assert.equal(user.user_metadata.nickname, 'Atlas');
  assert.equal(find('.profile-button').textContent, 'Atlas');
  for (const tab of ['HISTORY', 'STRENGTH']) {
    [...page.document.querySelectorAll('nav button')].find(button => button.textContent === tab).click();
    await waitFor('.' + tab.toLowerCase() + '-screen');
    assert.equal(find('.profile-button').textContent, 'Atlas');
    if (tab === 'HISTORY') {
      find('.history-tools button').click();
      await waitFor('.calendar-days');
      for (const [label, value] of [['Year', '2025'], ['Month', '2']]) {
        const select = find('select[aria-label="' + label + '"]');
        select.value = value;
        select.dispatchEvent(new page.Event('change', { bubbles: true }));
        await delay(10);
      }
      (await waitFor('button[aria-label="2025-02-14, 2 workouts"]')).click();
      await waitFor('.month-title button');
      assert.equal(page.document.querySelectorAll('.history-card').length, 2);
      find('.show-all').click();
      (await waitFor('.history-set-details h4 button')).click();
      assert.match((await waitFor('.exercise-analysis')).textContent, /92.5 kg × 4/);
      assert.equal(page.document.querySelectorAll('.analysis-session').length, 3);
      find('.analysis-back').click();
      await delay(10);
    }
    if (tab === 'STRENGTH') {
      find('.all-exercises-card').click();
      assert.match((await waitFor('.exercise-picker-list')).textContent, /Test lift/);
    }
  }
  assert.equal(page.localStorage.length, 0);
  await t.test('rest uses the saved deadline across screen locks and page restoration', async () => {
    let time = Date.now();
    draft = {
      active: { startedAt: time, name: 'Test', exercises: [] },
      editingTemplate: false, rest: { total: 180, endsAt: time + 180000, exercise: 'Test lift' },
    };
    openPage(() => time);
    const timer = await waitFor('[role=timer]');
    assert.equal(timer.textContent, '3:00');
    function visibility(value) {
      Object.defineProperty(page.document, 'visibilityState', { configurable: true, value });
      page.document.dispatchEvent(new page.Event('visibilitychange'));
    }
    visibility('hidden');
    time += 75000;
    visibility('visible');
    await delay(30);
    assert.equal(timer.textContent, '1:45');
    assert.match(find('.live-time').textContent, /01:15/);
    time += 30000;
    page.dispatchEvent(new page.Event('pageshow'));
    await delay(30);
    assert.equal(timer.textContent, '1:15');
    visibility('hidden');
    time += 90000;
    visibility('visible');
    await delay(30);
    assert.equal(timer.textContent, '0:00');
    assert.equal(find('.rest-dock [role=status]').textContent, 'REST COMPLETE');
    openPage(() => time);
    assert.equal((await waitFor('[role=timer]')).textContent, '0:00');
    draft = null;
  });
  await t.test('installed app restores the last account offline without a tracker request', async () => {
    openPage(null, true);
    await waitFor('.profile-button');
    const loads = () => requests.filter(path => path.endsWith('/load_tracker')).length;
    const before = loads();
    openPage(null, true, false);
    assert.equal((await waitFor('.profile-button')).textContent, 'Atlas');
    assert.equal(loads(), before);
  });
  openPage(null, true);
  assert.equal((await waitFor('.profile-button')).textContent, 'Atlas');
  assert.equal(logins, 1);
  find('.profile-button').click();
  (await waitFor('.profile-sheet .sheet-cancel')).click();
  await waitFor('[name=email]');
  openPage();
  await waitFor('[name=email]');
  assert.equal(logins, 1);
  assert.equal(requests.some(path => path.endsWith('/save_tracker')), false);
});
