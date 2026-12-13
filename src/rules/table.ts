import type { Project } from '../project/model';

export interface RuleDef { id: string; titleKey: string; values: Record<string, number>; severity: 'warn' | 'hard';
  reasonKey: string; noteKey?: string }

const r = (id: string, values: Record<string, number> = {}, severity: 'warn' | 'hard' = 'warn', noteKey?: string): RuleDef =>
  ({ id, titleKey: `rule${id}Title`, reasonKey: `rule${id}Reason`, values, severity, ...(noteKey && { noteKey }) });

export const RULES: RuleDef[] = [
  r('B3', { p3Min: 130, p3Max: 230, p4Min: 280, p4Max: 430, p5Min: 450, p5Max: 560 }),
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
];

export function ruleValue(p: Project, ruleId: string, key: string): number {
  return p.ruleOverrides?.[`${ruleId}.${key}`] ?? RULES.find((x) => x.id === ruleId)!.values[key];
}
