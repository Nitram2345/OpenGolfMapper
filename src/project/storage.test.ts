import { expect, test } from 'vitest';
import { newProject } from './model';
import { createStore } from '../state/store';
import { createAutosave, loadLastProject } from './storage';
test('Backend wirft → status unavailable, kein Absturz', async () => {
  const bad = { get: () => Promise.reject(new Error('x')), set: () => Promise.reject(new Error('x')) };
  expect(await loadLastProject(bad)).toBeNull();
  const a = createAutosave(createStore(newProject()), bad);
  await new Promise(r => setTimeout(r, 0));
  expect(a.status).toBe('unavailable');
});
