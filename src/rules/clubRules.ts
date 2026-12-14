import { distM, distToPolygonM, localFrame, type LngLat } from '../geo/metric';
import type { Hole } from '../holes/model';
import type { Facility, FacilityKind, Project } from '../project/model';
import { findingKey, type Finding } from './findings';
import { RULES, ruleValue } from './table';

type P = [number, number];
const GREEN_R = 15; // same green circle as holeRules
const ring = (f: Facility) => (f.geometry as GeoJSON.Polygon).coordinates[0] as LngLat[];
const polys = (p: Project, kind: FacilityKind) => (p.facilities ?? []).filter((f) => f.properties.kind === kind && f.geometry.type === 'Polygon');

/** Midpoint of the short side of the minimum-area rectangle that lies nearer to the clubhouse (first short side without clubhouse). */
export function rangeTee(range: Facility, clubhouse?: Facility): LngLat {
  const r = ring(range), f = localFrame(r[0]), pts = r.map(f.toM);
  let area = Infinity, best: P[] = [f.toM(r[0]), f.toM(r[0])];
  for (let i = 0; i + 1 < pts.length; i++) {
    const ex = pts[i + 1][0] - pts[i][0], ey = pts[i + 1][1] - pts[i][1], n = Math.hypot(ex, ey);
    if (n < 1e-6) continue;
    const c = ex / n, s = ey / n, u = pts.map(([x, y]) => x * c + y * s), v = pts.map(([x, y]) => -x * s + y * c);
    const [u0, u1, v0, v1] = [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)];
    if ((u1 - u0) * (v1 - v0) >= area) continue;
    area = (u1 - u0) * (v1 - v0);
    const at = (a: number, b: number): P => [a * c - b * s, a * s + b * c];
    best = u1 - u0 >= v1 - v0 ? [at(u0, (v0 + v1) / 2), at(u1, (v0 + v1) / 2)] : [at((u0 + u1) / 2, v0), at((u0 + u1) / 2, v1)];
  }
  const ends = best.map(f.toLngLat);
  if (!clubhouse) return ends[0];
  const d = ends.map((e) => distToPolygonM(e, ring(clubhouse)));
  return d[1] < d[0] ? ends[1] : ends[0];
}

/** Closest approach of polyline a to polyline b (all metres); 0 on crossing. p lies on a. */
function gapLines(a: P[], b: P[]): { d: number; p: P } {
  const sub = (u: P, v: P): P => [u[0] - v[0], u[1] - v[1]], x2 = (u: P, v: P) => u[0] * v[1] - u[1] * v[0];
  const pt = (q: P, s: P, e: P) => {
    const d = sub(e, s), l = d[0] * d[0] + d[1] * d[1], t = l ? Math.max(0, Math.min(1, ((q[0] - s[0]) * d[0] + (q[1] - s[1]) * d[1]) / l)) : 0;
    const c: P = [s[0] + d[0] * t, s[1] + d[1] * t];
    return { d: Math.hypot(q[0] - c[0], q[1] - c[1]), c };
  };
  let best = { d: Infinity, p: a[0] };
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) {
    const [p1, p2] = [a[i], a[Math.min(i + 1, a.length - 1)]], [q1, q2] = [b[j], b[Math.min(j + 1, b.length - 1)]];
    const r = sub(p2, p1), s = sub(q2, q1), den = x2(r, s), w = sub(q1, p1);
    if (den) {
      const t = x2(w, s) / den, u = x2(w, r) / den;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return { d: 0, p: [p1[0] + r[0] * t, p1[1] + r[1] * t] };
    }
    for (const c of [{ q: p1, s: q1, e: q2, on: p1 }, { q: p2, s: q1, e: q2, on: p2 }]) { const x = pt(c.q, c.s, c.e); if (x.d < best.d) best = { d: x.d, p: c.on }; }
    for (const q of [q1, q2]) { const x = pt(q, p1, p2); if (x.d < best.d) best = { d: x.d, p: x.c }; }
  }
  return best;
}

const inRing = (q: P, r: P[]) => {
  let in_ = false;
  for (let i = 1; i < r.length; i++) {
    const [x1, y1] = r[i - 1], [x2, y2] = r[i];
    if ((y1 > q[1]) !== (y2 > q[1]) && q[0] < x1 + ((q[1] - y1) / (y2 - y1)) * (x2 - x1)) in_ = !in_;
  }
  return in_;
};

export function checkClub(p: Project): Finding[] {
  const clubs = polys(p, 'clubhouse'), ranges = polys(p, 'range');
  if (!clubs.length && !ranges.length) return [];
  const holes = [...(p.holes ?? [])].sort((a, b) => a.number - b.number);
  const h1 = holes.find((h) => h.number === 1);
  const ref: LngLat = (h1 ?? holes[0])?.tee ?? ring(clubs[0] ?? ranges[0])[0];
  const nearest = (fs: Facility[]) => fs.reduce<Facility | undefined>((m, f) => (!m || distToPolygonM(ref, ring(f)) < distToPolygonM(ref, ring(m)) ? f : m), undefined);
  const club = nearest(clubs), range = nearest(ranges);
  const out: Finding[] = [];
  const add = (ruleId: string, ids: string[], hs: Hole[], at: LngLat, ist: number, soll: number, msg = '', extra: Record<string, string | number> = {}) =>
    out.push({ key: findingKey(ruleId, ids), ruleId, severity: RULES.find((r) => r.id === ruleId)!.severity, at, holeIds: hs.map((h) => h.id),
      messageKey: `rule${ruleId}${msg}Msg`, vars: { n: hs[0]?.number ?? '', ist: Math.round(ist), soll, ...extra } });

  // B5 / B7: distances between clubhouse, range tee and tee 1; B5 (too far) replaces B7 for the same pair
  const rt = range && rangeTee(range, club), b5 = ruleValue(p, 'B5', 'maxM'), b7 = ruleValue(p, 'B7', 'maxM');
  const pair = (b5Msg: string, b7Msg: string | null, ids: string[], hs: Hole[], at: LngLat, d: number) => {
    if (d > b5) add('B5', ids, hs, at, d, b5, b5Msg);
    else if (b7Msg !== null && d > b7) add('B7', ids, hs, at, d, b7, b7Msg);
  };
  if (club && h1) pair('', '', [h1.id, club.properties.id], [h1], h1.tee, distToPolygonM(h1.tee, ring(club)));
  if (range && rt && h1) pair('RangeTee', 'Range', [h1.id, range.properties.id], [h1], h1.tee, distM(rt, h1.tee));
  if (club && range && rt) pair('ClubRange', null, [range.properties.id, club.properties.id], [], rt, distToPolygonM(rt, ring(club)));

  // C8: start and end of each complete 9-loop (hole 1 tee is covered by B7)
  if (club) {
    const c8 = ruleValue(p, 'C8', 'maxM'), byNr = (n: number) => holes.find((h) => h.number === n);
    for (let k = 0; k < Math.floor(holes.length / 9); k++) {
      const a = byNr(9 * k + 1), z = byNr(9 * k + 9);
      if (a && k > 0) { const d = distToPolygonM(a.tee, ring(club)); if (d > c8) add('C8', [a.id, club.properties.id], [a], a.tee, d, c8, '', { m: a.number }); }
      if (z) { const d = Math.max(0, distToPolygonM(z.green, ring(club)) - GREEN_R); if (d > c8) add('C8', [z.id, club.properties.id], [z], z.green, d, c8, 'End', { m: z.number }); }
    }
  }

  // B6 / C7: range area vs play lines and public paths
  if (range) {
    const f = localFrame(ring(range)[0]), rm = ring(range).map(f.toM), id = range.properties.id;
    const gap = (line: LngLat[]) => { const l = line.map(f.toM); return l.some((q) => inRing(q, rm)) ? { d: 0, p: l[0] } : gapLines(l, rm); };
    const b6 = ruleValue(p, 'B6', 'minM');
    for (const h of holes) {
      const g = gap([h.tee, ...h.bends, h.green]);
      if (g.d < b6) add('B6', [h.id, id], [h], f.toLngLat(g.p), g.d, b6);
    }
    const c7 = ruleValue(p, 'C7', 'pathM');
    for (const e of p.existing) {
      const pr = e.properties, geo = e.geometry;
      if (pr.kind !== 'path' || !pr.public || pr.deleted) continue;
      const lines = geo.type === 'LineString' ? [geo.coordinates] : geo.type === 'MultiLineString' ? geo.coordinates : [];
      const g = lines.map((l) => gap(l as LngLat[])).sort((u, v) => u.d - v.d)[0];
      if (g && g.d < c7) add('C7', [pr.id, id], [], f.toLngLat(g.p), g.d, c7);
    }
  }
  return out;
}
