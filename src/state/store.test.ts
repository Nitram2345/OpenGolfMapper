import { expect, test } from 'vitest';
import { createStore } from './store';
test('undo/redo', () => {
  const s = createStore({ n: 0 });
  s.set(d => ({ n: d.n + 1 })); s.set(d => ({ n: d.n + 1 }));
  s.undo(); expect(s.get().n).toBe(1);
  s.redo(); expect(s.get().n).toBe(2);
});
test('neue Änderung verwirft Redo', () => {
  const s = createStore({ n: 0 }); s.set(() => ({ n: 1 })); s.undo(); s.set(() => ({ n: 5 }));
  expect(s.canRedo()).toBe(false);
});
test('history:false landet nicht im Undo', () => {
  const s = createStore({ n: 0 }); s.set(() => ({ n: 1 }), { history: false });
  expect(s.canUndo()).toBe(false);
});
test('werfender Subscriber stoppt die anderen nicht', () => {
  const s = createStore(0);
  const seen: number[] = [];
  s.subscribe(() => { throw new Error('x'); });
  s.subscribe((v) => seen.push(v));
  s.set(() => 1);
  expect(seen).toEqual([1]);
});
