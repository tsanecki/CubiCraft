import test from 'node:test';
import assert from 'node:assert/strict';
import { customFrontCatalog, customFrontProfile, customFrontDepth, hasCustomFront } from '../src/custom-fronts.mjs';
import { defaultCabinet, frontLayout, cabinetMeasures } from '../src/project-data.mjs';

const leaf = { type: 'customFront', id: 'alu1', profile: 'queneco-q2' };
const division = { type: 'frontDivision', id: 'root', direction: 'horizontal', sizes: ['*'], gap: 0,
  margins: { top: 0, bottom: 0, left: 0, right: 0 }, cells: [leaf] };

test('catalog retains Queneco and both Optifront categories', () => {
  assert.equal(customFrontCatalog.filter(p => p.manufacturer === 'Queneco').length, 6);
  assert.equal(customFrontCatalog.filter(p => p.kind === 'fluted').length, 32);
  assert.equal(customFrontCatalog.filter(p => p.kind === 'milled').length, 56);
  assert.equal(new Set(customFrontCatalog.map(p => p.id)).size, 94);
  assert.equal(customFrontProfile('optifront-f504').depth, 2.2);
  assert.equal(customFrontProfile('queneco-q2').face, 0.92);
  assert.equal(customFrontDepth(division), 2.07);
  assert.equal(hasCustomFront(division), true);
});

test('custom front fits its cell and reserves depth', () => {
  const data = defaultCabinet();
  data.front = { thickness: 1.8, bodyGap: 0, toFloor: false, division };
  assert.equal(frontLayout(data).cells[0].profile, leaf.profile);
  assert.equal(cabinetMeasures(data).setbackZ, data.dimensions.depth / 2 - 2.07);
  assert.equal(frontLayout({ ...data, front: { ...data.front, division: { ...division,
    cells: [{ ...leaf, profile: 'unknown' }] } } }), null);
});
