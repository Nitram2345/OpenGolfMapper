import { expect, test } from 'vitest';
import { newProject } from '../project/model';
import { de } from '../i18n/de';
import { RULES, ruleValue } from './table';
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
