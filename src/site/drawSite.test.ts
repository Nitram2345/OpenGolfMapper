import { expect, test } from 'vitest';
import { newProject } from '../project/model';
import { square } from '../test/geo';
import { addSitePolygon, removeSitePolygon, updateSitePolygon } from './drawSite';

test('add/update/remove site', () => {
  let p = newProject();
  p = addSitePolygon(p, square(0, 0, 0.01));
  expect(p.site).toHaveLength(1);
  const id = p.site[0].properties.id;
  p = updateSitePolygon(p, id, square(0, 0, 0.02));
  expect(p.site[0].geometry).toEqual(square(0, 0, 0.02));
  expect(removeSitePolygon(p, id).site).toHaveLength(0);
});
