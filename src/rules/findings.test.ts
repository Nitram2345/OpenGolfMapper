import { test, expect } from 'vitest';
import { createStore } from '../state/store';
import { destination } from '../geo/metric';
import type { Project } from '../project/model';
import { T, holeAt, withLength, projWithHoles } from '../test/holes';
import { ignoreFinding, runChecks, splitFindings, unignoreFinding } from './findings';

test('ignorieren ist undo-fähig und stabil', () => {
  const s = createStore<Project>(projWithHoles([holeAt(T, 0, 4), holeAt(destination(T, 90, 40), 0, 4)]));
  const f = runChecks(s.get()).find((x) => x.ruleId === 'C1')!;
  s.set((p) => ignoreFinding(p, f.key, 'Grund'));
  expect(splitFindings(runChecks(s.get()), s.get().ignored ?? []).ignored.map((x) => x.key)).toContain(f.key);
  s.set((p) => ({ ...p, holes: p.holes!.map((h) => ({ ...h, green: destination(h.green, 0, 5) })) })); // Ursache bleibt
  expect(splitFindings(runChecks(s.get()), s.get().ignored!).open.some((x) => x.key === f.key)).toBe(false);
  s.undo(); s.undo(); expect(s.get().ignored ?? []).not.toContain(f.key);
});
test('ignore ist idempotent, unignore entfernt, verwaiste Schlüssel stören nicht', () => {
  const p = projWithHoles([]) as Project;
  expect(ignoreFinding(ignoreFinding(p, 'X:a', 'r'), 'X:a', 'r').ignored).toEqual(['X:a']);
  expect(unignoreFinding(ignoreFinding(p, 'X:a', 'r'), 'X:a').ignored).toEqual([]);
  expect(splitFindings([], ['verwaist'])).toEqual({ open: [], ignored: [] });
});
test('Grund wird gespeichert, gekürzt, entfernt; Undo in einem Schritt', () => {
  const s = createStore<Project>(projWithHoles([]));
  s.set((p) => ignoreFinding(p, 'X:a', 'y'.repeat(300)));
  expect(s.get().ignoreReasons!['X:a']).toHaveLength(200);
  s.set((p) => unignoreFinding(p, 'X:a'));
  expect(s.get().ignoreReasons).toEqual({}); expect(s.get().ignored).toEqual([]);
  s.undo(); expect(s.get().ignored).toEqual(['X:a']); expect(s.get().ignoreReasons!['X:a']).toHaveLength(200);
  s.undo(); expect(s.get().ignored).toBeUndefined(); expect(s.get().ignoreReasons).toBeUndefined();
});
test('B3MAX ist nicht ignorierbar', () => {
  const p = projWithHoles([withLength(holeAt(T, 0, 4), 450)]);
  const f = runChecks(p).find((x) => x.ruleId === 'B3MAX')!;
  expect(ignoreFinding(p, f.key, 'r')).toBe(p);
  expect(splitFindings([f], [f.key]).open).toEqual([f]);
  expect(splitFindings([f], [f.key]).ignored).toEqual([]);
});
test('leerer Grund wird abgelehnt', () => {
  const p = projWithHoles([]) as Project;
  expect(ignoreFinding(p, 'X:a', '  ')).toBe(p);
});
