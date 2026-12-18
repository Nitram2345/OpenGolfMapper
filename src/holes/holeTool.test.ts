import { expect, test } from 'vitest';
import { newProject } from '../project/model';
import { createStore } from '../state/store';
import { addBend, newHole, setPar } from './model';
import { applyDrag, commitDrag } from './holeTool';

test('applyDrag green verschiebt nur Grün', () => {
  const h = setPar(newHole(newProject(), [13.1, 52.37], 0), 4);
  const g = applyDrag(h, 'green', 0, [13.105, 52.373]);
  expect(g.green).toEqual([13.105, 52.373]);
  expect(g.tee).toEqual(h.tee);
  expect(g.bends).toEqual(h.bends);
});
test('applyDrag bend index und tee', () => {
  const h = addBend(setPar(newHole(newProject(), [13.1, 52.37], 0), 5));
  expect(applyDrag(h, 'bend', 1, [1, 2]).bends[1]).toEqual([1, 2]);
  expect(applyDrag(h, 'bend', 1, [1, 2]).bends[0]).toEqual(h.bends[0]);
  expect(applyDrag(h, 'tee', 0, [1, 2]).tee).toEqual([1, 2]);
});
test('Ziehen = ein Undo-Schritt', () => {
  const s = createStore({ ...newProject(), holes: [setPar(newHole(newProject(), [13.1, 52.37], 0), 4)] });
  const before = s.get();
  for (const x of [13.101, 13.102, 13.103])
    s.set((p) => ({ ...p, holes: [applyDrag(p.holes![0], 'green', 0, [x, 52.373])] }), { history: false });
  const after = s.get();
  commitDrag(s, before, after);
  expect(s.get()).toEqual(after);
  s.undo();
  expect(s.get()).toEqual(before);
  expect(s.canUndo()).toBe(false);
});
test('Ziehen ohne Änderung erzeugt keinen Undo-Schritt', () => {
  const s = createStore({ ...newProject(), holes: [newHole(newProject(), [13.1, 52.37], 0)] });
  const before = s.get();
  commitDrag(s, before, structuredClone(before));
  expect(s.canUndo()).toBe(false);
  expect(s.get()).toEqual(before);
});

test('Par-Wechsel: frisches Loch formt um, bearbeitetes bleibt stabil', () => {
  const fresh = newHole(newProject(), [13.1, 52.37], 0);
  expect(setPar(fresh, 4).bends.length).toBe(1);
  const edited = applyDrag(setPar(fresh, 4), 'green', 0, [13.105, 52.373]);
  const r = setPar(edited, 5);
  expect(r.par).toBe(5);
  expect({ ...r, par: 4 }).toEqual(edited);
});
test('addBend/removeBend setzen shaped', () => {
  const h = newHole(newProject(), [13.1, 52.37], 0);
  expect(h.shaped).toBeUndefined();
  expect(addBend(h).shaped).toBe(true);
});
