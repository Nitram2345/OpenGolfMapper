import { test, expect } from 'vitest';
import { t, de } from './de';
test('ersetzt Platzhalter', () => {
  expect(t('statusHoles', { n: 7, target: 18 })).toBe('Löcher 7/18');
});
test('alle Texte nicht leer', () => {
  for (const k of Object.keys(de)) expect(t(k as any).length).toBeGreaterThan(0);
});
