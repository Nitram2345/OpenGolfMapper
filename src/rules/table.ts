import { COURSE_CLASS_RULES, RULE_DEFAULTS } from '../config';
import type { Project } from '../project/model';

export interface RuleDef { id: string; titleKey: string; values: Record<string, number>; severity: 'warn' | 'hard';
  reasonKey: string; noteKey?: string; ignorable?: boolean }

const r = (id: string, severity: 'warn' | 'hard' = 'warn', noteKey?: string): RuleDef =>
  ({ id, titleKey: `rule${id}Title`, reasonKey: `rule${id}Reason`, values: RULE_DEFAULTS[id] ?? {}, severity, ...(noteKey && { noteKey }) });

export const RULES: RuleDef[] = [
  r('BEND'),
  r('BENDCOUNT'),
  r('BENDANG'),
  r('BENDANGMAX', 'hard'),
  r('B3'),
  { ...r('B3MAX', 'hard'), ignorable: false },
  r('C1'),
  r('C2'),
  r('C3'),
  r('C4'),
  r('C5'),
  r('C6', 'hard'),
  r('B14', 'hard'),
  r('B4', 'warn', 'ruleB4Note'),
  r('PWRGREEN', 'warn', 'ruleB4Note'),
  r('PWRLZ', 'warn', 'ruleB4Note'),
  r('B12'),
  r('C17'),
  r('C18'),
  r('C19'),
  r('C20'),
  r('C21'),
  r('SITE'),
  r('B8'),
  r('RANGE'),
  r('LOOP'),
  r('C10'),
  r('C11'),
  r('B10'),
  r('B1'),
  r('B2'),
  r('B5', 'hard'),
  r('B7'),
  r('C8'),
  r('B6'),
  r('C7'),
  r('B15'),
];

/** Default for the project's course class (class table over RULE_DEFAULTS), before per-project overrides. */
export function classDefault(p: Project, ruleId: string, key: string): number {
  return COURSE_CLASS_RULES[p.courseClass ?? 'intl'][`${ruleId}.${key}`] ?? RULES.find((x) => x.id === ruleId)!.values[key];
}
export function ruleValue(p: Project, ruleId: string, key: string): number {
  return p.ruleOverrides?.[`${ruleId}.${key}`] ?? classDefault(p, ruleId, key);
}

const num = (n: number): string | number => (n >= 1000 ? n.toLocaleString('de-DE') : n);
/** All value keys of a rule with the project's current values, for {placeholders} in rule texts (lengths >= 1000 German-formatted). */
export function ruleVars(p: Project, ruleId: string): Record<string, string | number> {
  const v = Object.fromEntries(Object.keys(RULES.find((x) => x.id === ruleId)!.values).map((k) => [k, num(ruleValue(p, ruleId, k))]));
  if (ruleId === 'B15') v.c1MinM = num(ruleValue(p, 'C1', 'minM')); // B15 text compares with C1
  return v;
}
