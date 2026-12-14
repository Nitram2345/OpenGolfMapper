import { describe, expect, test } from 'vitest';
import { destination } from '../geo/metric';
import { updateExistingGeometry } from '../existing/edit';
import { ignoreFinding, runChecks } from '../rules/findings';
import { newProject, type Project } from '../project/model';
import { buildingAt, feat, holeAt, hedgeAcross, projWith, publicPathAcross, T } from '../test/holes';
import { computeScore } from './score';

const sig = (b: number, x = 0) => ({ ...holeAt(destination(T, 90, x), b, 3), signature: true });
const hedged = (h: ReturnType<typeof sig>) => [hedgeAcross(h, 80)];
const part = (p: Project, k: string) => computeScore(p).parts.find((x) => x.key === k)!;

describe('computeScore', () => {
  test('leeres Projekt → total 0, keine NaN', () => {
    const s = computeScore(newProject('x'));
    expect(s.total).toBe(0);
    expect(s.max).toBe(100);
    for (const q of s.parts) expect(Number.isFinite(q.points)).toBe(true);
    expect(s.parts.every((q) => q.points === 0)).toBe(true);
  });
  test('zwei Signatur-Löcher gleiches Merkmal → 10 + 5', () => {
    const a = sig(0), b = sig(0, 300);
    expect(part(projWith([a, b], [...hedged(a), ...hedged(b)]), 'signature').points).toBe(15);
  });
  test('Signatur ohne Merkmal zählt keine Signatur-Punkte', () => {
    expect(part(projWith([sig(0)]), 'signature').points).toBe(0);
  });
  test('offener roter Befund kostet 10, ignorierter 2', () => {
    const h = holeAt(T, 0, 4);
    const p = projWith([h], [publicPathAcross(h, 100), buildingAt(destination(T, 0, 100), 5)]);
    const red = runChecks(p).find((f) => f.severity === 'hard')!;
    expect(red).toBeTruthy();
    const open = part(p, 'findings').points;
    const ign = part(ignoreFinding(p, red.key, 'x'), 'findings').points;
    expect(ign - open).toBe(8);
  });
  test('verlegte Wege erscheinen in relocated', () => {
    const h = holeAt(T, 0, 4);
    const path = feat('path', { type: 'LineString', coordinates: [T, destination(T, 90, 100)] }, { source: 'osm' });
    const p = updateExistingGeometry(projWith([h], [path]), path.properties.id, path.geometry);
    const r = computeScore(p).relocated;
    expect(r).toHaveLength(1);
    expect(r[0].lengthM).toBeGreaterThan(90);
  });
});
