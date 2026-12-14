import type { Project } from '../project/model';

export interface RuleDef { id: string; titleKey: string; values: Record<string, number>; severity: 'warn' | 'hard';
  reasonKey: string; noteKey?: string; ignorable?: boolean }

const r = (id: string, values: Record<string, number> = {}, severity: 'warn' | 'hard' = 'warn', noteKey?: string): RuleDef =>
  ({ id, titleKey: `rule${id}Title`, reasonKey: `rule${id}Reason`, values, severity, ...(noteKey && { noteKey }) });

export const RULES: RuleDef[] = [
  r('B3', { p3Min: 130, p3Max: 230, p4Min: 280, p4Max: 430, p5Min: 450, p5Max: 560 }),
  { ...r('B3MAX', { p3MaxM: 235, p4MaxM: 435, p5MaxM: 575 }, 'hard'), ignorable: false },
  r('C1', { minM: 60, skipM: 60 }),
  r('C2', { minM: 70 }),
  r('C3', { minM: 50 }),
  r('C4', { minM: 30 }),
  r('C5', { minM: 25 }),
  r('C6', {}, 'hard'),
  r('B14', { freeM: 30 }, 'hard'),
  r('B4', { axisM: 25, mastM: 27 }, 'warn', 'ruleB4Note'),
  r('B12', { afterTeeM: 100, beforeGreenM: 30 }),
  r('C17', { minM: 8 }),
  r('C18', { extraM: 8, widthM: 2 }),
  r('C19', { extraM: 2, crownM: 4 }),
  r('C20', { minM: 2 }),
  r('C21', { minM: 10 }),
  r('SITE'),
  r('B8', { warnM: 80, hardM: 180, pathFactor: 1.5 }),
  r('RANGE', { minLengthM: 250, minWidthM: 80 }),
  r('LOOP', { minM: 2900, maxM: 3100, parMin: 35, parMax: 37 }),
  r('C10', { p3Min: 2, p3Max: 3, p4Min: 4, p4Max: 5, p5Min: 1, p5Max: 3 }),
  r('C11', { maxRun: 3, angleDeg: 30 }),
  r('B10', { per18: 6 }),
  r('B1', { minM: 5800, maxM: 6200 }),
  r('B2', { minPar: 71, maxPar: 72 }),
  r('B5', { maxM: 100 }, 'hard'),
  r('B7', { maxM: 80 }),
  r('C8', { maxM: 80 }),
  r('B6', { minM: 20 }),
  r('C7', { pathM: 40 }),
  r('B15', { radiusM: 250, minM: 50 }),
];

export function ruleValue(p: Project, ruleId: string, key: string): number {
  return p.ruleOverrides?.[`${ruleId}.${key}`] ?? RULES.find((x) => x.id === ruleId)!.values[key];
}
