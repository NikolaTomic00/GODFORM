import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';
import { build } from 'vite';
import { JSDOM } from 'jsdom';

test('long press collapses, moves, releases and cancels without opening analytics', async t => {
  const result = await build({ logLevel: 'silent',
    plugins: [{ name: 'reorder-fixture', resolveId: id => id === 'reorder-fixture' ? '\0reorder-fixture' : null,
      load: id => id === '\0reorder-fixture' ? `
        import React, { useState } from 'react';
        import { createRoot } from 'react-dom/client';
        import { useExerciseReorder } from '/src/use-exercise-reorder.js';
        function Fixture() {
          const [workout, setWorkout] = useState({ exercises: ['a', 'b', 'c'].map(id => ({ id })) });
          const reorder = useExerciseReorder(setWorkout, true);
          return React.createElement('div', { className: 'screen' },
            React.createElement('div', { ref: reorder.listRef, 'data-dragging': reorder.dragging || '' },
              workout.exercises.map(ex => React.createElement('article', { key: ex.id, 'data-exercise-id': ex.id },
                React.createElement('button', { ...reorder.handlers(ex.id), onClick: () => { if (!reorder.suppressClick()) window.opened = true; } }, ex.id)))));
        }
        createRoot(document.getElementById('root')).render(React.createElement(Fixture));
      ` : null }],
    build: { write: false, rolldownOptions: { input: 'reorder-fixture', output: { format: 'iife', codeSplitting: false } } },
  });
  const page = new JSDOM('<div id="root"></div>', { runScripts: 'outside-only', pretendToBeVisual: true }).window;
  t.after(() => page.close());
  page.HTMLElement.prototype.setPointerCapture = function () {};
  page.HTMLElement.prototype.hasPointerCapture = function () { return false; };
  page.HTMLElement.prototype.scrollIntoView = function () {};
  page.HTMLElement.prototype.getBoundingClientRect = function () {
    if (this.className === 'screen') return { top: 0, bottom: 600 };
    const index = [...this.parentElement.children].indexOf(this);
    return { top: 150 + index * 66, height: 58, bottom: 208 + index * 66 };
  };
  page.eval(result.output.find(item => item.isEntry).code);
  await delay(40);
  const button = id => page.document.querySelector(`[data-exercise-id="${id}"] button`);
  const order = () => [...page.document.querySelectorAll('article')].map(el => el.dataset.exerciseId).join('');
  const event = (el, type, y) => el.dispatchEvent(new page.MouseEvent(type, { bubbles: true, button: 0, clientX: 30, clientY: y }));
  event(button('a'), 'pointerdown', 179);
  event(button('a'), 'pointerup', 179);
  button('a').click();
  assert.equal(page.opened, true);
  page.opened = false;
  event(button('a'), 'pointerdown', 179);
  await delay(450);
  assert.equal(page.document.querySelector('[data-dragging]').dataset.dragging, 'a');
  event(button('a'), 'pointermove', 330);
  await delay(60);
  assert.equal(order(), 'bca');
  event(button('a'), 'pointerup', 330);
  button('a').click();
  await delay(25);
  assert.equal(page.opened, false);
  assert.equal(page.document.querySelector('[data-dragging]').dataset.dragging, '');
  event(button('a'), 'pointerdown', 311);
  await delay(450);
  event(button('a'), 'pointermove', 160);
  await delay(60);
  assert.equal(order(), 'abc');
  event(button('a'), 'pointercancel', 160);
  await delay(25);
  assert.equal(order(), 'bca');
  event(button('a'), 'pointerdown', 311);
  event(button('a'), 'pointermove', 280);
  await delay(450);
  assert.equal(page.document.querySelector('[data-dragging]').dataset.dragging, '');
  event(button('a'), 'pointerup', 280);
});

