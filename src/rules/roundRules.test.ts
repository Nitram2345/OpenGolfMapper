import { test, expect, describe } from 'vitest';
import { checkRound } from './roundRules';
import { runChecks } from './findings';
import { destination } from '../geo/metric';
import { T, holeAt, withLength, projWithHoles, feat } from '../test/holes';
import type { Hole, Par } from '../holes/model';
import type { ExistingFeature, Facility, Project } from '../project/model';

const find = (p: Project, id: string) => checkRound(p).filter((x) => x.ruleId === id);
/** n holes, spaced out, each a short walk apart, alternating directions to avoid C11 runs */
const course = (pars: Par[], lenOf?: (par: Par) => number): Hole[] => pars.map((par, i) => {
  const h = holeAt(destination(T, 90, i * 40), i % 2 ? 180 : 0, par);
  return lenOf ? withLength(h, lenOf(par)) : h;
});
const nine: Par[] = [4, 4, 3, 4, 5, 4, 3, 4, 5]; // par 36

test('B8: 120 m Weg → gelb, 200 m → rot', () => {
  const a = holeAt(T, 0, 4);
  for (const [d, sev] of [[120, 'warn'], [200, 'hard']] as const) {
    const b = holeAt(destination(a.green, 90, d), 0, 4);
    const f = find(projWithHoles([a, b]), 'B8');
    expect(f).toHaveLength(1); expect(f[0].severity).toBe(sev);
    expect(f[0].key).toMatch(/^B8:/);
  }
  expect(find(projWithHoles([a, holeAt(destination(a.green, 90, 50), 0, 4)]), 'B8')).toHaveLength(0);
});
test('C11: zwei Par 3 hintereinander → Hinweis', () => {
  const p = projWithHoles([holeAt(T, 0, 3), holeAt(destination(T, 90, 40), 180, 3)]);
  expect(find(p, 'C11')).toHaveLength(1);
  expect(find({ ...p, target: { holes: 18, profile: 'par3' } }, 'C11')).toHaveLength(0);
});
test('C11: 4 Bahnen in ähnlicher Richtung → ein Hinweis, 3 nicht', () => {
  const mk = (n: number) => projWithHoles(Array.from({ length: n }, (_, i) => holeAt(destination(T, 90, i * 40), i * 9, 4)));
  expect(find(mk(3), 'C11')).toHaveLength(0);
  const f = find(mk(4), 'C11');
  expect(f).toHaveLength(1); expect(f[0].holeIds).toHaveLength(4); expect(f[0].messageKey).toBe('ruleC11DirMsg');
});
test('LOOP: 9 Löcher Par 33 → Hinweis mit ist 33, soll 35–37', () => {
  const p = projWithHoles(course([4, 4, 3, 4, 4, 3, 4, 4, 3]));
  const f = find(p, 'LOOP');
  expect(f).toHaveLength(1); expect(f[0].vars.par).toBe(33); expect(f[0].vars.soll).toContain('35–37');
  expect(f[0].key).toBe('LOOP:loop1');
  expect(f[0].messageKey).toBe(f[0].vars.ist as number >= 2900 && f[0].vars.ist as number <= 3100 ? 'ruleLOOPParMsg' : 'ruleLOOPMsg');
});
test('LOOP: Par 35 passt, Länge nicht → nur Längen-Meldung', () => {
  const f = find(projWithHoles(course([4, 4, 3, 4, 5, 3, 4, 4, 4], (q) => (q === 3 ? 150 : q === 4 ? 300 : 450))), 'LOOP');
  expect(f[0].vars.par).toBe(35);
  expect(f[0].messageKey).toBe('ruleLOOPLenMsg');
});
test('unvollständige Schleife → keine LOOP/C10-Meldung', () => {
  const p = projWithHoles(course([4, 4, 3, 4, 4, 3, 4, 4]));
  expect(find(p, 'LOOP')).toHaveLength(0); expect(find(p, 'C10')).toHaveLength(0);
});
test('C10: 5 Par 3 in der Schleife → Hinweis', () => {
  expect(find(projWithHoles(course([3, 4, 3, 4, 3, 4, 3, 4, 3])), 'C10')).toHaveLength(1);
  expect(find(projWithHoles(course(nine)), 'C10')).toHaveLength(0);
});
test('B10: Ziel 18, 18 Löcher, 4 Signatur → Hinweis; unbenannt zählt nicht', () => {
  const hs = course([...nine, ...nine]).map((h, i) => ({ ...h, signature: i < 5, name: i < 4 ? `L${i}` : ' ' }));
  const p = { ...projWithHoles(hs), target: { holes: 18 as const, profile: 'standard' as const } };
  const f = find(p, 'B10');
  expect(f).toHaveLength(1); expect(f[0].vars).toMatchObject({ ist: 4, soll: 6 });
  expect(find({ ...p, holes: p.holes!.slice(0, 17) }, 'B10')).toHaveLength(0);
  expect(find({ ...p, target: undefined }, 'B10')).toHaveLength(0);
});
test('B1/B2: nur bei Ziel 18 mit 18 Löchern; par3-Profil überspringt', () => {
  const t18 = { holes: 18 as const, profile: 'standard' as const };
  const base = projWithHoles(course([...nine, ...nine], () => 300)); // 5400 m, par 72
  const p = { ...base, target: t18 };
  expect(find(p, 'B1')).toHaveLength(1); expect(find(p, 'B2')).toHaveLength(0);
  expect(find({ ...p, target: { ...t18, profile: 'par3' as const } }, 'B1')).toHaveLength(0);
  expect(find({ ...p, holes: p.holes!.slice(0, 17) }, 'B1')).toHaveLength(0);
  expect(find({ ...p, target: undefined }, 'B1')).toHaveLength(0);
  const low = { ...p, holes: p.holes!.map((h, i) => (i === 0 ? { ...h, par: 3 as const } : h)).map((h, i) => (i === 1 ? { ...h, par: 3 as const } : h)) };
  expect(find(low, 'B2')).toHaveLength(1); // par 70
  expect(runChecks(p).some((x) => x.ruleId === 'B1')).toBe(true);
});
test('holeIds sind echte Loch-IDs: Schleife → ihre Löcher, Runde → []', () => {
  const hs = course([...nine, ...nine]);
  const ids = new Set(hs.map((h) => h.id));
  const p = { ...projWithHoles(hs), target: { holes: 18 as const, profile: 'standard' as const } };
  const f = checkRound(p);
  expect(f.find((x) => x.ruleId === 'B10')).toMatchObject({ key: 'B10:course', holeIds: [] });
  for (const x of f) for (const i of x.holeIds) expect(ids.has(i)).toBe(true);
  const l = find(projWithHoles(course([4, 4, 3, 4, 4, 3, 4, 4, 3])), 'LOOP')[0];
  expect(l.holeIds).toHaveLength(9);
});
test('Reihenfolge im Array egal; Schleife 2 → LOOP:loop2', () => {
  const hs = course([...nine, 4, 4, 3, 4, 4, 3, 4, 4, 3]);
  const p = projWithHoles(hs);
  const a = checkRound(p), b = checkRound({ ...p, holes: [...p.holes!].reverse() });
  expect(b).toEqual(a);
  expect(a.map((x) => x.key)).toContain('LOOP:loop2');
});
test('Nummernlücke 1→3: kein B8 über die Lücke, kein C11-Lauf', () => {
  const a = holeAt(T, 0, 4), c = holeAt(destination(a.green, 90, 500), 0, 4);
  const p = { ...projWithHoles([a, c]), holes: [{ ...a, number: 1 }, { ...c, number: 3 }] };
  expect(find(p, 'B8')).toHaveLength(0);
  const q = projWithHoles(Array.from({ length: 5 }, (_, i) => holeAt(destination(T, 90, i * 40), 0, 4)));
  expect(find({ ...q, holes: q.holes!.map((h, i) => ({ ...h, number: i < 2 ? i + 1 : i + 2 })) }, 'C11')).toHaveLength(0);
});

describe('B8: nächster der drei Abschläge, Weg-Zuschlag', () => {
  const a = holeAt(T, 0, 4);
  const at = (d: number, bearing = 0) => holeAt(destination(a.green, 90, d), bearing, 4);
  const path = (d: number): ExistingFeature => feat('path', { type: 'LineString', coordinates: [a.green, destination(a.green, 90, d)] }, { public: true });
  const golfpath = (d: number): Facility => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: [a.green, destination(a.green, 90, d)] },
    properties: { id: 'f1', kind: 'golfpath' } });
  const proj = (b: Hole, extra: Partial<Project> = {}): Project => ({ ...projWithHoles([a, b]), ...extra });

  test('vorderer Abschlag (70 m) zählt, nicht der hintere (130 m)', () => {
    expect(find(proj(holeAt(destination(a.green, 90, 130), 270, 4)), 'B8')).toHaveLength(0);
  });
  test('100 m: ohne Weg gelb, mit Golfweg oder Bestandsweg nichts, gelöschter Weg zählt nicht', () => {
    const b = at(100);
    expect(find(proj(b), 'B8')).toHaveLength(1);
    expect(find(proj(b, { facilities: [golfpath(100)] }), 'B8')).toHaveLength(0);
    expect(find(proj(b, { existing: [path(100)] }), 'B8')).toHaveLength(0);
    expect(find(proj(b, { existing: [{ ...path(100), properties: { ...path(100).properties, deleted: true } }] }), 'B8')).toHaveLength(1);
  });
  test('Weg nur am Grün oder nur am Abschlag, Hecke: kein Bonus', () => {
    const b = at(100), seg = (from: number, to: number): Facility => ({ type: 'Feature', properties: { id: 'f2', kind: 'golfpath' },
      geometry: { type: 'LineString', coordinates: [destination(a.green, 90, from), destination(a.green, 90, to)] } });
    expect(find(proj(b, { facilities: [seg(0, 40)] }), 'B8')).toHaveLength(1); // green end only
    expect(find(proj(b, { facilities: [seg(60, 100)] }), 'B8')).toHaveLength(1); // tee end only
    expect(find(proj(b, { existing: [feat('hedge', golfpath(100).geometry)] }), 'B8')).toHaveLength(1);
  });
  test('200 m mit Weg: gelb (soll 120), nicht rot', () => {
    const f = find(proj(at(200), { facilities: [golfpath(200)] }), 'B8');
    expect(f).toHaveLength(1); expect(f[0].severity).toBe('warn'); expect(f[0].messageKey).toBe('ruleB8PathMsg'); expect(f[0].vars.soll).toBe(120);
  });
});
