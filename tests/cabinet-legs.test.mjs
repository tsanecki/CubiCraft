import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCabinet, disposeCabinet } from '../src/cabinet.js';
import { cabinetIssue, cabinetLegLayout, cabinetMeasures, defaultCabinet, validateProject } from '../src/project-data.mjs';
import files from '../src/project-file.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, a + ' != ' + b);

test('insets reference the body faces and the outer edges of both leg rows', t => {
  const data = defaultCabinet();
  assert.deepEqual(cabinetLegLayout(data).insets, { front: 5, rear: 5 });
  data.legHeight = 10;
  data.front.bodyGap = 2;
  data.back.thickness = 2.4;
  data.legInsets = { front: 5, rear: 8 };
  assert.equal(cabinetIssue(data), null);

  const cabinet = createCabinet(data);
  t.after(() => disposeCabinet(cabinet));
  const { frontZ, rear } = cabinetMeasures(data);
  const legs = cabinet.group.getObjectByName('Nóżki').children;
  assert.equal(legs.length, 4);
  for (const [index, leg] of legs.entries()) {
    const radius = leg.geometry.parameters.radiusBottom;
    const z = leg.position.z;
    if (index % 2 === 0) near(z - radius - rear, 8);
    else near(frontZ - z - radius, 5);
  }
});

test('legacy placement is preserved and invalid insets are rejected', () => {
  const data = defaultCabinet();
  data.legHeight = 10;
  const { frontZ, rear } = cabinetMeasures(data);
  const legs = cabinetLegLayout(data);
  near(legs.frontZ, frontZ - 2 * legs.radius);
  near(legs.rearZ, rear + 2 * legs.radius);
  for (const legInsets of [{ front: -1, rear: 5 }, { front: 30, rear: 30 }, { front: 5 }, null]) {
    assert.equal(cabinetIssue({ ...data, legInsets }).section, 'legs');
  }
});

test('CUBI 24 preserves adjustable insets alongside legacy cabinets', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-legs-'));
  t.after(() => rm(dir, {recursive:true, force:true}));
  const file = join(dir, 'legs.cubi');
  const legacy = { ...defaultCabinet(), legHeight: 10 };
  const custom = { ...legacy, legInsets: { front: 5.4, rear: 6.5 } };
  const objects = [legacy, custom];
  await files.writeProject(file, objects);
  assert.deepEqual(await files.readProject(file), objects);
  assert.throws(() => validateProject({ format: 'cubicraft', version: 23, objects }), /CUBI 24/);
});
