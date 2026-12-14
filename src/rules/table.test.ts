import { expect, test } from 'vitest';
import { newProject } from '../project/model';
import { de, t } from '../i18n/de';
import { RULES, ruleValue, ruleVars } from './table';
import { setRuleOverride } from './rulesSettings';

test('Override setzen/zurücksetzen, ungültig ignoriert', () => {
  let p = setRuleOverride(newProject(), 'C1.minM', 50); expect(ruleValue(p, 'C1', 'minM')).toBe(50);
  p = setRuleOverride(p, 'C1.minM', -3); expect(ruleValue(p, 'C1', 'minM')).toBe(50);
  p = setRuleOverride(p, 'C1.minM', NaN); expect(ruleValue(p, 'C1', 'minM')).toBe(50);
  p = setRuleOverride(p, 'C1.minM', null); expect(ruleValue(p, 'C1', 'minM')).toBe(60);
  expect(p.ruleOverrides).toEqual({});
});

test('setRuleOverride: ohne Änderung dieselbe Referenz', () => {
  const p = newProject();
  expect(setRuleOverride(p, 'C1.minM', null)).toBe(p);
  const q = setRuleOverride(p, 'C1.minM', 50);
  expect(setRuleOverride(q, 'C1.minM', 50)).toBe(q);
  expect(setRuleOverride(q, 'C1.minM', 51)).not.toBe(q);
});
test('jedes Regelfeld hat ein deutsches Label', () => {
  for (const r of RULES) for (const k of Object.keys(r.values)) expect(`ruleField_${k}` in de, `${r.id}.${k}`).toBe(true);
});

test('Regeltexte zeigen aktuelle Werte (Override LOOP.minM)', () => {
  const p = newProject(), r = RULES.find((x) => x.id === 'LOOP')!;
  expect(t(r.reasonKey as never, ruleVars(p, 'LOOP'))).toContain('2.900–3.100 m und Par 35–37');
  const q = setRuleOverride(p, 'LOOP.minM', 2800);
  expect(t(r.reasonKey as never, ruleVars(q, 'LOOP'))).toContain('2.800–3.100 m und Par 35–37');
});
test('keine unaufgelösten Platzhalter in Regel-Begründungen', () => {
  const p = newProject();
  for (const r of RULES) expect(t(r.reasonKey as never, ruleVars(p, r.id)), r.id).not.toMatch(/\{\w+\}/);
});
