import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { setupCaret } from '../src/caret.mjs';

test('first tap ends after the value and subsequent taps allow editing inside it', () => {
  const { window } = new JSDOM('<input inputmode="decimal" value="100">');
  const field = window.document.querySelector('input');
  setupCaret(window.document.body);
  function tap() {
    field.dispatchEvent(new window.Event('pointerdown', { bubbles: true }));
    field.focus();
    field.setSelectionRange(1, 1);
    field.click();
  }
  tap();
  assert.equal(field.selectionStart, 3);
  tap();
  assert.equal(field.selectionStart, 1);
  field.blur();
  tap();
  assert.equal(field.selectionStart, 3);
});
