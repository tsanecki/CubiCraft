import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ralColors, ncsColors } from '../src/standard-colors.mjs';

test('standard palettes contain unique codes and valid RGB previews', () => {
  assert.equal(Object.keys(ralColors).length, 216);
  assert.equal(Object.keys(ncsColors).length, 2050);
  for (const [code, rgb] of Object.entries(ralColors)) {
    assert.match(code, /^\d{4}$/);
    assert.match(rgb, /^#[0-9a-f]{6}$/i);
  }
  for (const [code, rgb] of Object.entries(ncsColors)) {
    assert.match(code, /^\d{4}-(?:N|[YRGB](?:\d{2}[YRGB])?)$/);
    assert.match(rgb, /^#[0-9a-f]{6}$/i);
  }
  assert.ok(ralColors['6039']);
  assert.ok(ncsColors['9000-N']);
  assert.ok(ncsColors['0502-Y']);
  assert.ok(!ncsColors['4055-R95B']);
});

test('standard palettes are integrated into the material library', async () => {
  const { defaultMaterials, filterMaterials, materialGroups, validMaterial, wallMaterial } = await import('../src/material-data.mjs');
  const all = defaultMaterials();
  assert.equal(materialGroups.ral, 'Kolory RAL');
  assert.equal(materialGroups.ncs, 'Kolory NCS');
  assert.equal(all.filter(m => m.category === 'ral').length, 216);
  assert.equal(all.filter(m => m.category === 'ncs').length, 2050);
  assert.equal(new Set(all.map(m => m.id)).size, all.length);
  assert.ok(all.every(validMaterial));
  for (const m of all.filter(m => ['ral', 'ncs'].includes(m.category))) {
    assert.equal(m.transparency, 0);
    assert.ok(!m.texture);
    assert.ok(wallMaterial(m.category));
  }
  for (const [query, id] of [['RAL 7016', 'ral-7016'], ['RAL7016', 'ral-7016'], ['NCS S 0502-Y', 'ncs-s-0502-y'], ['S0502Y', 'ncs-s-0502-y']]) {
    assert.ok(filterMaterials(all, query).some(group => group.items.some(m => m.id === id)), query);
  }
});
