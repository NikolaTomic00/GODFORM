import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { moveExercise } from './workout-progress';

export function useExerciseReorder(setWorkout, enabled) {
  const listRef = useRef(null);
  const gesture = useRef(null);
  const blockedClick = useRef(false);
  const [dragging, setDragging] = useState(null);
  const move = (id, index) => setWorkout(workout => ({
    ...workout, exercises: moveExercise(workout.exercises, id, index),
  }));

  useLayoutEffect(() => {
    if (!dragging || !gesture.current) return;
    const card = [...listRef.current.querySelectorAll('[data-exercise-id]')]
      .find(element => element.dataset.exerciseId === dragging);
    card.scrollIntoView?.({ block: 'center', behavior: 'instant' });
    const rect = card.getBoundingClientRect();
    gesture.current.offset = gesture.current.y - (rect.top + rect.height / 2);
  }, [dragging]);

  useEffect(() => {
    let frame;
    function tick() {
      const current = gesture.current;
      if (current?.active && listRef.current) {
        const screen = listRef.current.closest('.screen');
        const bounds = screen.getBoundingClientRect();
        const y = current.y - current.offset;
        if (y < bounds.top + 110) screen.scrollTop -= 7;
        else if (y > bounds.bottom - 90) screen.scrollTop += 7;
        const cards = [...listRef.current.querySelectorAll('[data-exercise-id]')];
        const from = cards.findIndex(card => card.dataset.exerciseId === current.id);
        let target = from;
        cards.forEach((card, index) => {
          const rect = card.getBoundingClientRect();
          const center = rect.top + rect.height / 2;
          if (index < from && y < center) target = Math.min(target, index);
          if (index > from && y > center) target = Math.max(target, index);
        });
        if (target !== from) move(current.id, target);
      }
      frame = requestAnimationFrame(tick);
    }
    if (dragging) frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [dragging]);

  useEffect(() => () => clearTimeout(gesture.current?.timer), []);

  function finish(event, cancelled = false) {
    const current = gesture.current;
    if (!current || current.pointerId !== event.pointerId) return;
    clearTimeout(current.timer);
    gesture.current = null;
    if (current.active) {
      blockedClick.current = true;
      if (cancelled) setWorkout(workout => ({ ...workout,
        exercises: [...workout.exercises].sort((a, b) => current.order.indexOf(a.id) - current.order.indexOf(b.id)),
      }));
      setDragging(null);
      requestAnimationFrame(() => current.element.scrollIntoView?.({ block: 'nearest', behavior: 'instant' }));
    }
    if (current.element.hasPointerCapture?.(event.pointerId)) current.element.releasePointerCapture(event.pointerId);
  }

  return { listRef, dragging,
    suppressClick: () => blockedClick.current,
    handlers: id => !enabled ? {} : {
      onContextMenu: event => event.preventDefault(),
      onPointerDown: event => {
        if (event.button !== 0 || event.isPrimary === false || gesture.current) return;
        blockedClick.current = false;
        const element = event.currentTarget;
        element.setPointerCapture?.(event.pointerId);
        const current = { id, element, pointerId: event.pointerId, x: event.clientX, y: event.clientY, startY: event.clientY, offset: 0,
          order: [...listRef.current.querySelectorAll('[data-exercise-id]')].map(card => card.dataset.exerciseId) };
        current.timer = setTimeout(() => {
          current.active = true;
          blockedClick.current = true;
          setDragging(id);
          navigator.vibrate?.(30);
        }, 400);
        gesture.current = current;
      },
      onPointerMove: event => {
        const current = gesture.current;
        if (!current || current.pointerId !== event.pointerId) return;
        if (!current.active && Math.hypot(event.clientX - current.x, event.clientY - current.startY) > 10) {
          clearTimeout(current.timer);
          blockedClick.current = true;
        }
        current.y = event.clientY;
      },
      onPointerUp: event => finish(event),
      onPointerCancel: event => finish(event, true),
      onLostPointerCapture: event => finish(event, true),
      onKeyDown: event => {
        blockedClick.current = false;
        if (!event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
        event.preventDefault();
        setWorkout(workout => ({ ...workout, exercises: moveExercise(workout.exercises, id,
          workout.exercises.findIndex(exercise => exercise.id === id) + (event.key === 'ArrowUp' ? -1 : 1)) }));
      },
    },
  };
}
