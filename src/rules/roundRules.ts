import { bearingDeg, distM, distToLineM, type LngLat } from '../geo/metric';
import { lengthM, teePoints } from '../holes/geometry';
import type { Hole } from '../holes/model';
import type { Project } from '../project/model';
import { findingKey, type Finding } from './findings';
import { RULES, ruleValue } from './table';

const dAng = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

export function checkRound(p: Project): Finding[] {
  const hs = [...(p.holes ?? [])].sort((a, b) => a.number - b.number);
  if (!hs.length) return [];
  const par3 = p.target?.profile === 'par3', v = (r: string, k: string) => ruleValue(p, r, k);
  const out: Finding[] = [];
  // keyIds build the stable key (may be pseudo ids like loop1/course); holeIds are real hole ids only
  const add = (ruleId: string, keyIds: string[], at: LngLat, vars: Record<string, string | number>, hard = false, msg = `rule${ruleId}Msg`, holeIds: string[] = keyIds) =>
    out.push({ key: findingKey(ruleId, keyIds), ruleId, severity: hard ? 'hard' : RULES.find((r) => r.id === ruleId)!.severity, at,
      holeIds, messageKey: msg, vars });
  const ids = (l: Hole[]) => l.map((h) => h.id);

  // B8/C9: green n -> tee n+1 (nearest of the tee points); a path between them allows pathFactor × longer
  const lines: LngLat[][] = [
    ...(p.facilities ?? []).flatMap((f) => (f.properties.kind === 'golfpath' && f.geometry.type === 'LineString' ? [f.geometry.coordinates as LngLat[]] : [])),
    ...p.existing.flatMap((f) => f.properties.kind !== 'path' || f.properties.deleted ? []
      : f.geometry.type === 'LineString' ? [f.geometry.coordinates as LngLat[]] : f.geometry.type === 'MultiLineString' ? f.geometry.coordinates as LngLat[][] : []),
  ];
  const SNAP_M = 15, GREEN_R_M = 15; // ponytail: fixed constants; green radius ≈ GREEN_M.rx, make rule values if users need to tune
  for (const a of hs) {
    const b = hs.find((h) => h.number === a.number + 1);
    if (!b) continue;
    const tees = teePoints(b), d = Math.round(Math.min(...tees.map((q) => distM(a.green, q))));
    const withPath = lines.some((l) => distToLineM(a.green, l) <= GREEN_R_M + SNAP_M && tees.some((q) => distToLineM(q, l) <= SNAP_M));
    const k = withPath ? v('B8', 'pathFactor') : 1, w = v('B8', 'warnM') * k, r = v('B8', 'hardM') * k;
    if (d > w) add('B8', [a.id, b.id], a.green, { n: a.number, m: b.number, ist: d, soll: Math.round(d > r ? r : w) }, d > r, withPath ? 'ruleB8PathMsg' : undefined);
  }

  // C11 a: two par 3 in a row
  if (!par3) for (let i = 1; i < hs.length; i++) // ponytail: par3 profile would flag every pair
    if (hs[i - 1].par === 3 && hs[i].par === 3 && hs[i].number === hs[i - 1].number + 1)
      add('C11', [hs[i - 1].id, hs[i].id], hs[i - 1].tee, { n: hs[i - 1].number, m: hs[i].number });
  // C11 b: run of > maxRun holes within ±angle of the run's first hole
  const dir = hs.map((h) => bearingDeg(h.tee, h.green)), max = v('C11', 'maxRun'), ang = v('C11', 'angleDeg');
  for (let i = 0; i < hs.length;) {
    let j = i + 1;
    while (j < hs.length && hs[j].number === hs[j - 1].number + 1 && dAng(dir[j], dir[i]) <= ang) j++;
    if (j - i > max) {
      add('C11', ids(hs.slice(i, j)), hs[i].tee, { n: hs[i].number, m: hs[j - 1].number, ist: j - i, soll: max }, false, 'ruleC11DirMsg');
      i = j;
    } else i++;
  }

  // loops (complete 9er blocks by number)
  if (!par3) for (let k = 0; hs.some((h) => h.number > 9 * k); k++) {
    const l = hs.filter((h) => h.number > 9 * k && h.number <= 9 * k + 9);
    if (l.length < 9) continue;
    const id = `loop${k + 1}`, at = l[0].tee, n = l[0].number;
    const len = Math.round(l.reduce((s, h) => s + lengthM(h), 0)), par = l.reduce((s, h) => s + h.par, 0);
    const lo = v('LOOP', 'minM'), hi = v('LOOP', 'maxM'), pl = v('LOOP', 'parMin'), ph = v('LOOP', 'parMax');
    const badLen = len < lo || len > hi, badPar = par < pl || par > ph;
    if (badLen || badPar) add('LOOP', [id], at, { n, ist: len, par, soll: `${lo}–${hi} m, Par ${pl}–${ph}`, lo, hi, pl, ph }, false,
      badLen && badPar ? 'ruleLOOPMsg' : badLen ? 'ruleLOOPLenMsg' : 'ruleLOOPParMsg', ids(l));
    const c = ([3, 4, 5] as const).map((q) => l.filter((h) => h.par === q).length);
    if (([3, 4, 5] as const).some((q, i) => c[i] < v('C10', `p${q}Min`) || c[i] > v('C10', `p${q}Max`)))
      add('C10', [id], at, { n, ist: `${c[0]}×Par 3, ${c[1]}×Par 4, ${c[2]}×Par 5`, soll: '2–3 / 4–5 / 1–3' }, false, undefined, ids(l));
  }

  const tg = p.target;
  if (tg && hs.length === tg.holes) {
    const need = Math.ceil((v('B10', 'per18') * tg.holes) / 18), got = hs.filter((h) => h.signature === true && h.name?.trim()).length;
    if (got < need) add('B10', ['course'], hs[0].tee, { ist: got, soll: need }, false, undefined, []);
    if (tg.holes === 18 && !par3) {
      const len = Math.round(hs.reduce((s, h) => s + lengthM(h), 0)), par = hs.reduce((s, h) => s + h.par, 0);
      const lo = v('B1', 'minM'), hi = v('B1', 'maxM'), pl = v('B2', 'minPar'), ph = v('B2', 'maxPar');
      if (len < lo || len > hi) add('B1', ['course'], hs[0].tee, { ist: len, soll: `${lo}–${hi}` }, false, undefined, []);
      if (par < pl || par > ph) add('B2', ['course'], hs[0].tee, { ist: par, soll: `${pl}–${ph}` }, false, undefined, []);
    }
  }
  return out;
}
