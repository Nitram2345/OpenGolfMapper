import { describe, expect, test } from 'vitest';
import { destination } from '../geo/metric';
import { updateExistingGeometry } from '../existing/edit';
import { ignoreFinding, runChecks } from '../rules/findings';
import { newProject, type Project } from '../project/model';
import { buildingAt, feat, holeAt, hedgeAcross, projWith, publicPathAcross, T, treeAt } from '../test/holes';
import { natureHoles } from '../features/detect';
import type { Target } from '../project/model';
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
  const tgt = (p: Project, holes: number, profile: Target['profile'] = 'standard'): Project => ({ ...p, target: { holes, profile } as Target });
  test('natureHoles: Baum innerhalb 47,5 m ja, außerhalb nein', () => {
    const h = holeAt(T, 0, 4), mid = destination(T, 0, 100);
    expect(natureHoles(projWith([h], [treeAt(destination(mid, 90, 44))])).has(h.id)).toBe(true);
    expect(natureHoles(projWith([h], [treeAt(destination(mid, 90, 52))])).has(h.id)).toBe(false);
  });
  test('Runde: unvollständiger Platz → 0 Punkte mit Hinweis', () => {
    const q = part(tgt(projWith([holeAt(T, 0, 4)]), 9), 'round');
    expect(q.points).toBe(0);
    expect(q.details.join(' ')).toContain('noch nicht vollständig');
    expect(part(projWith([holeAt(T, 0, 4)]), 'round').points).toBe(0);
  });
  test('Runde: jeder fehlgeschlagene Slot kostet 3, par3-Profil max 6', () => {
    const a = holeAt(T, 0, 4), near = holeAt(destination(a.green, 0, 20), 0, 4), far = holeAt(destination(a.green, 90, 900), 0, 4);
    const ok = part(tgt(projWith([a, near]), 2), 'round'), bad = part(tgt(projWith([a, far]), 2), 'round');
    expect(bad.details.join(' ')).toContain('B8');
    expect(ok.points - bad.points).toBe(3);
    const p3 = part(tgt(projWith([a, near]), 2, 'par3'), 'round');
    expect(p3.max).toBe(6);
    expect(computeScore(tgt(projWith([a, near]), 2, 'par3')).max).toBe(91);
  });
  test('fünf Signatur-Löcher gleiches Merkmal → 19,4 (≤ 40)', () => {
    const hs = [0, 1, 2, 3, 4].map((i) => sig(0, i * 300));
    expect(part(projWith(hs, hs.flatMap(hedged)), 'signature').points).toBe(19.4);
  });
  test('Hinweise-Teil fällt nie unter 0', () => {
    const hs = [0, 1, 2, 3, 4, 5].map((i) => holeAt(destination(T, 90, i * 300), 0, 4));
    const p = projWith(hs, hs.map((h) => publicPathAcross(h, 100)));
    const { open } = { open: runChecks(p) };
    expect(open.length).toBeGreaterThanOrEqual(5);
    expect(part(p, 'findings').points).toBe(0);
  });
});
