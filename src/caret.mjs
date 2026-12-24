export function setupCaret(root) {
  let pendingClick = null;

  function moveToEnd(field) {
    const end = field.value.length;
    field.setSelectionRange(end, end);
  }

  root.addEventListener('pointerdown', () => {
    pendingClick = null;
  });

  root.addEventListener('focusin', ({ target }) => {
    if (!target.matches('input, textarea') || target.readOnly || target.selectionStart == null) return;
    moveToEnd(target);
    pendingClick = target;
  });

  // A tap can reposition the caret after focus. Leave later taps and selections alone.
  root.addEventListener('click', ({ target }) => {
    if (target === pendingClick && target.selectionStart === target.selectionEnd) {
      moveToEnd(target);
    }
    pendingClick = null;
  });
}
