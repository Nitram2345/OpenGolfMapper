import { GREEN_R, PREFILTER_MIN_M, STEP_M } from '../config';
import { distToPolygonM, inRing, localFrame, type LngLat } from '../geo/metric';
import { landingZone, lengthM, teePoints } from '../holes/geometry';
import type { Hole } from '../holes/model';
import type { ExistingFeature, ExistingKind, Project } from '../project/model';
import { findingKey, type Finding } from './findings';
import { HOLE } from '../config';
import { t } from '../i18n/de';
import { RULES, ruleValue } from './table';

export type P = [number, number];
export type Seg = [P, P];
interface Zone { segs: Seg[]; r: number }
export interface Obj { id: string; kind: ExistingKind; pub: boolean; widthM?: number; segs: Seg[]; rings: P[][]; box: number[] }
type ZoneName = 'tee' | 'green' | 'landing' | 'line';
interface H { h: Hole; segs: Seg[]; len: number; box: number[]; z: Record<ZoneName, Zone> }

export { GREEN_R, STEP_M };
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]];
const x2 = (a: P, b: P) => a[0] * b[1] - a[1] * b[0];
export const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export const segLen = ([a, b]: Seg) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const segsOf = (pts: P[]): Seg[] => (pts.length < 2 ? [[pts[0], pts[0]]] : pts.slice(1).map((q, i) => [pts[i], q] as Seg));

export function ptSeg(p: P, a: P, b: P) {
  const d = sub(b, a), l = d[0] * d[0] + d[1] * d[1];
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / l)) : 0;
  const q = lerp(a, b, t);
  return { d: Math.hypot(p[0] - q[0], p[1] - q[1]), q };
}
/** Parameter t on a-b where it meets c-d, else null. */
export function hit(a: P, b: P, c: P, d: P): number | null {
  const r = sub(b, a), s = sub(d, c), den = x2(r, s);
  if (!den) return null;
  const q = sub(c, a), t = x2(q, s) / den, u = x2(q, r) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}
/** Closest approach of two segments; p lies on the first. */
function close([a, b]: Seg, [c, d]: Seg) {
  const t = hit(a, b, c, d);
  if (t !== null) { const x = lerp(a, b, t); return { d: 0, p: x, q: x }; }
  const o = [{ d: ptSeg(a, c, d).d, p: a, q: ptSeg(a, c, d).q }, { d: ptSeg(b, c, d).d, p: b, q: ptSeg(b, c, d).q }];
  for (const q of [c, d]) { const r = ptSeg(q, a, b); o.push({ d: r.d, p: r.q, q }); }
  return o.reduce((m, x) => (x.d < m.d ? x : m));
}
export const inside = (p: P, rings: P[][]) => rings.reduce((a, r) => a !== inRing(p, r), false);
export function min2(A: Seg[], B: Seg[]) {
  let best = { d: Infinity, p: A[0][0], q: A[0][0] };
  for (const s of A) for (const t of B) { const c = close(s, t); if (c.d < best.d) best = c; }
  return best;
}
function gap(segs: Seg[], o: Obj) {
  for (const s of segs) if (o.rings.length && inside(s[0], o.rings)) return { d: 0, p: s[0], q: s[0] };
  return min2(segs, o.segs);
}
function trim(segs: Seg[], from: number, to: number): Seg[] {
  let acc = 0;
  const out: Seg[] = [];
  for (const s of segs) {
    const l = segLen(s), a = Math.max(from, acc), e = Math.min(to, acc + l);
    if (l && e > a) out.push([lerp(s[0], s[1], (a - acc) / l), lerp(s[0], s[1], (e - acc) / l)]);
    acc += l;
  }
  return out;
}
const samples = (segs: Seg[]): P[] => segs.flatMap(([a, b]) => {
  const n = Math.max(1, Math.ceil(segLen([a, b]) / STEP_M));
  return Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));
});
export const boxOf = (pts: P[]) => [Math.min(...pts.map((q) => q[0])), Math.min(...pts.map((q) => q[1])),
  Math.max(...pts.map((q) => q[0])), Math.max(...pts.map((q) => q[1]))];
export const near = (a: number[], b: number[], m: number) => a[0] - m <= b[2] && b[0] - m <= a[2] && a[1] - m <= b[3] && b[1] - m <= a[3];

export function toObj(f: ExistingFeature, toM: (p: LngLat) => P): Obj | null {
  const g = f.geometry, m = (c: number[]) => toM(c as LngLat);
  let lines: P[][] = [], rings: P[][] = [];
  if (g.type === 'Point') lines = [[m(g.coordinates)]];
  else if (g.type === 'LineString') lines = [g.coordinates.map(m)];
  else if (g.type === 'MultiLineString') lines = g.coordinates.map((l) => l.map(m));
  else if (g.type === 'Polygon') rings = g.coordinates.map((r) => r.map(m));
  else if (g.type === 'MultiPolygon') rings = g.coordinates.flat().map((r) => r.map(m));
  else return null;
  const segs = [...lines, ...rings].flatMap(segsOf);
  if (!segs.length) return null;
  const { kind, id, widthM } = f.properties;
  return { id, kind, pub: !!f.properties.public, widthM, segs, rings, box: boxOf(segs.flat()) };
}

type Near = [string, (o: Obj) => boolean, ZoneName[], (p: Project, o: Obj) => number];
const is = (...k: ExistingKind[]) => (o: Obj) => k.includes(o.kind);
const NEAR: Near[] = [
  ['C3', (o) => o.kind === 'building' || (o.kind === 'path' && o.pub), ['landing', 'green'], (p) => ruleValue(p, 'C3', 'minM')],
  ['C4', is('building'), ['line'], (p) => ruleValue(p, 'C4', 'minM')],
  ['C5', is('building'), ['tee'], (p) => ruleValue(p, 'C5', 'minM')],
  ['B4', is('power_line'), ['tee'], (p) => ruleValue(p, 'B4', 'axisM')],
  ['B4', is('power_mast'), ['line'], (p) => ruleValue(p, 'B4', 'mastM')],
  ['PWRGREEN', is('power_line', 'power_mast'), ['green'], (p) => ruleValue(p, 'PWRGREEN', 'minM')],
  ['PWRLZ', is('power_line'), ['landing'], (p) => ruleValue(p, 'PWRLZ', 'minM')], // fairway may run under a line, landing zone not
  ['C17', is('forest', 'tree_row'), ['tee', 'green'], (p) => ruleValue(p, 'C17', 'minM')],
  ['C18', is('hedge'), ['tee', 'green'], (p, o) => (o.widthM ?? ruleValue(p, 'C18', 'widthM')) / 2 + ruleValue(p, 'C18', 'extraM')],
  ['C19', is('tree'), ['tee', 'green'], (p) => ruleValue(p, 'C19', 'crownM') + ruleValue(p, 'C19', 'extraM')],
  ['C20', is('sand'), ['tee', 'green'], (p) => ruleValue(p, 'C20', 'minM')],
  ['C21', is('ditch'), ['tee', 'green'], (p) => ruleValue(p, 'C21', 'minM')],
];

export function checkHoles(p: Project): Finding[] {
  const holes = p.holes ?? [];
  if (!holes.length) return [];
  const { toM, toLngLat } = localFrame(holes[0].tee);
  const out: Finding[] = [];
  const clubs = (p.facilities ?? []).filter((f) => f.properties.kind === 'clubhouse' && f.geometry.type === 'Polygon')
    .map((f) => (f.geometry as GeoJSON.Polygon).coordinates[0] as LngLat[]);
  const nearClub = (q: P) => Math.min(...clubs.map((r) => distToPolygonM(toLngLat(q), r)));
  // prefilter margin: largest active distance limit (incl. overrides), at least 100 m, plus green radius
  const hedgeW = Math.max(ruleValue(p, 'C18', 'widthM'), ...p.existing.map((f) => f.properties.widthM ?? 0));
  const preM = GREEN_R + Math.max(PREFILTER_MIN_M, ...['C1.minM', 'C2.minM', 'C3.minM', 'C4.minM', 'C5.minM', 'B4.axisM', 'B4.mastM', 'PWRGREEN.minM', 'PWRLZ.minM', 'C17.minM', 'C20.minM', 'C21.minM']
    .map((k) => ruleValue(p, k.split('.')[0], k.split('.')[1])),
    hedgeW / 2 + ruleValue(p, 'C18', 'extraM'), ruleValue(p, 'C19', 'crownM') + ruleValue(p, 'C19', 'extraM'));
  const add = (ruleId: string, ids: string[], hs: Hole[], at: P, vars: Record<string, string | number>) =>
    out.push({ key: findingKey(ruleId, ids), ruleId, severity: RULES.find((r) => r.id === ruleId)!.severity, at: toLngLat(at),
      holeIds: hs.map((h) => h.id), messageKey: `rule${ruleId}Msg`, vars: { n: hs[0].number, m: hs[1]?.number ?? '', ...vars } });

  const hs: H[] = holes.map((h) => {
    const line = [h.tee, ...h.bends, h.green].map(toM), segs = segsOf(line);
    const land = landingZone(h);
    return { h, segs, len: lengthM(h), box: boxOf(line), z: {
      line: { segs, r: 0 }, tee: { segs: teePoints(h).map(toM).map((q) => [q, q] as Seg), r: 0 },
      green: { segs: [[line[line.length - 1], line[line.length - 1]]], r: GREEN_R },
      landing: { segs: land ? segsOf(land.coordinates.map((c) => toM(c as LngLat))) : [], r: 0 } } };
  });
  const objs = p.existing.filter((f) => !f.properties.deleted).map((f) => toObj(f, toM)).filter((o): o is Obj => !!o);

  // B3
  for (const { h, len } of hs) {
    const lo = ruleValue(p, 'B3', `p${h.par}Min`), hi = ruleValue(p, 'B3', `p${h.par}Max`);
    const mx = ruleValue(p, 'B3MAX', `p${h.par}MaxM`);
    if (len > mx) add('B3MAX', [h.id], [h], toM(h.tee), { par: h.par, ist: Math.ceil(Math.round(len * 100) / 100), soll: mx, usual: `${lo}–${hi}` });
    else if (len < lo || len > hi) add('B3', [h.id], [h], toM(h.tee), { ist: Math.round(len), soll: `${lo}–${hi}` });
  }

  // BEND: segment distances (hints) and bend count for old/loaded holes
  for (const { h, segs } of hs) {
    segs.forEach((s, i) => {
      if (i === 0) return; // tee → first bend is not limited
      const last = i === segs.length - 1, soll = ruleValue(p, 'BEND', last ? 'lastToGreenMaxM' : 'betweenMaxM'), d = segLen(s);
      if (d > soll) add('BEND', [h.id, last ? 'g' : `b${i}`], [h], lerp(s[0], s[1], 0.5),
        { seg: t(last ? 'ruleBENDSegGreen' : 'ruleBENDSegBend'), ist: Math.round(d), soll });
    });
    if (h.bends.length > HOLE.maxBends[h.par]) add('BENDCOUNT', [h.id], [h], segs[0][1], { par: h.par, ist: h.bends.length, soll: HOLE.maxBends[h.par] });
    // BENDANG: direction change per bend; above BENDANGMAX the red error replaces the hint
    const warnDeg = ruleValue(p, 'BENDANG', 'maxDeg'), errDeg = ruleValue(p, 'BENDANGMAX', 'maxDeg');
    for (let i = 1; i < segs.length; i++) {
      const [a, b] = [segs[i - 1], segs[i]];
      const d = Math.abs(Math.atan2(b[1][1] - b[0][1], b[1][0] - b[0][0]) - Math.atan2(a[1][1] - a[0][1], a[1][0] - a[0][0])) * 180 / Math.PI;
      const deg = Math.round(d > 180 ? 360 - d : d);
      if (deg > errDeg) add('BENDANGMAX', [h.id, `b${i}`], [h], b[0], { ist: deg, soll: errDeg });
      else if (deg > warnDeg) add('BENDANG', [h.id, `b${i}`], [h], b[0], { ist: deg, soll: warnDeg });
    }
  }

  // per hole × object
  const sitePolys = p.site.map((f) => f.geometry.coordinates.map((r) => r.map((c) => toM(c as LngLat))));
  for (const H of hs) {
    const { h } = H;
    const cand = objs.filter((o) => near(o.box, H.box, preM));
    for (const [rule, match, zones, soll] of NEAR) for (const o of cand) {
      if (!match(o)) continue;
      const lim = soll(p, o);
      let best = { d: Infinity, p: H.segs[0][0] };
      for (const zn of zones) {
        const z = H.z[zn];
        if (!z.segs.length) continue;
        const g = gap(z.segs, o);
        if (g.d - z.r < best.d) best = { d: Math.max(0, g.d - z.r), p: g.p };
      }
      if (best.d < lim) add(rule, [h.id, o.id], [h], best.p, { ist: Math.round(best.d), soll: lim });
    }
    for (const o of cand) {
      if (o.kind !== 'path' && o.kind !== 'hedge') continue;
      let acc = 0;
      const xs: { s: number; p: P }[] = [];
      for (const [a, b] of H.segs) {
        const l = segLen([a, b]);
        for (const [c, d] of o.segs) { const t = hit(a, b, c, d); if (t !== null) xs.push({ s: acc + t * l, p: lerp(a, b, t) }); }
        acc += l;
      }
      xs.sort((u, v) => u.s - v.s);
      if (o.kind === 'path' && o.pub) {
        const free = ruleValue(p, 'B14', 'freeM'), x = xs.find((q) => q.s > free);
        if (x) add('B14', [h.id, o.id], [h], x.p, { ist: Math.round(x.s), soll: free });
      } else if (o.kind === 'hedge') {
        const a = ruleValue(p, 'B12', 'afterTeeM'), g = ruleValue(p, 'B12', 'beforeGreenM');
        const x = xs.find((q) => q.s < a || H.len - q.s < g);
        if (x) add('B12', [h.id, o.id], [h], x.p, x.s < a ? { ist: Math.round(x.s), soll: a } : { ist: Math.round(H.len - x.s), soll: g });
      }
    }
    if (p.site.length) { // ponytail: sampled every 10 m, not exact polygon clipping
      const pts = samples(H.segs);
      const out_ = pts.find((q) => !sitePolys.some((s) => inside(q, s)));
      if (out_) add('SITE', [h.id], [h], out_, {});
      for (const o of cand) {
        const q = o.kind === 'blocked' && o.rings.length ? pts.find((s) => inside(s, o.rings)) : undefined;
        if (q) add('SITE', [h.id, o.id], [h], q, {});
      }
    }
  }

  // hole pairs
  for (let i = 0; i < hs.length; i++) for (let j = i + 1; j < hs.length; j++) {
    const a = hs[i], b = hs[j], pair = [a.h.id, b.h.id];
    if (!near(a.box, b.box, preM)) continue;
    const c6 = min2(a.segs, b.segs);
    if (c6.d === 0) add('C6', pair, [a.h, b.h], c6.p, {});
    const skip = ruleValue(p, 'C1', 'skipM'), ta = trim(a.segs, skip, a.len - skip), tb = trim(b.segs, skip, b.len - skip);
    if (ta.length && tb.length) {
      const c1 = min2(ta, tb);
      let lim = ruleValue(p, 'C1', 'minM');
      // B15: near the clubhouse parallel holes may be closer
      const rad = ruleValue(p, 'B15', 'radiusM');
      if (clubs.length && c1.d < lim && nearClub(c1.p) <= rad && nearClub(c1.q) <= rad) lim = Math.min(lim, ruleValue(p, 'B15', 'minM'));
      if (c1.d < lim) add('C1', pair, [a.h, b.h], c1.p, { ist: Math.round(c1.d), soll: lim });
    }
    const l2 = ruleValue(p, 'C2', 'minM');
    const c2 = [a.z.landing.segs.length && min2(a.z.landing.segs, b.segs), b.z.landing.segs.length && min2(b.z.landing.segs, a.segs)]
      .filter((x): x is { d: number; p: P; q: P } => !!x).sort((u, v) => u.d - v.d)[0];
    if (c2 && c2.d < l2) add('C2', pair, [a.h, b.h], c2.p, { ist: Math.round(c2.d), soll: l2 });
  }
  return out;
}
