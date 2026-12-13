import { test, expect } from 'vitest';
import { createStore } from '../state/store';
import { destination } from '../geo/metric';
import type { Project } from '../project/model';
import { T, holeAt, projWithHoles } from '../test/holes';
import { ignoreFinding, runChecks, splitFindings, unignoreFinding } from './findings';

test('ignorieren ist undo-fähig und stabil', () => {
  const s = createStore<Project>(projWithHoles([holeAt(T, 0, 4), holeAt(destination(T, 90, 40), 0, 4)]));
  const f = runChecks(s.get()).find((x) => x.ruleId === 'C1')!;
  s.set((p) => ignoreFinding(p, f.key));
  expect(splitFindings(runChecks(s.get()), s.get().ignored ?? []).ignored.map((x) => x.key)).toContain(f.key);
  s.set((p) => ({ ...p, holes: p.holes!.map((h) => ({ ...h, green: destination(h.green, 0, 5) })) })); // Ursache bleibt
  expect(splitFindings(runChecks(s.get()), s.get().ignored!).open.some((x) => x.key === f.key)).toBe(false);
  s.undo(); s.undo(); expect(s.get().ignored ?? []).not.toContain(f.key);
});
test('ignore ist idempotent, unignore entfernt, verwaiste Schlüssel stören nicht', () => {
  const p = projWithHoles([]) as Project;
  expect(ignoreFinding(ignoreFinding(p, 'X:a'), 'X:a').ignored).toEqual(['X:a']);
  expect(unignoreFinding(ignoreFinding(p, 'X:a'), 'X:a').ignored).toEqual([]);
  expect(splitFindings([], ['verwaist'])).toEqual({ open: [], ignored: [] });
});
