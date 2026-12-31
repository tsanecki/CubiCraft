import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { createCabinet, disposeCabinet } from '../src/cabinet.js';
import { collectCutList } from '../src/cut-list.mjs';
import { cabinetIssue, defaultCabinet, equipmentAt, interiorItemsError, interiorPanel, validateProject,
  withEquipment, zeroInteriorMargins } from '../src/project-data.mjs';
import { encodeProjectLengths } from '../src/project-units.mjs';
import files from '../src/project-file.js';

const bounds = { left: 10, right: 110, bottom: 20, top: 100, rear: -25, front: 25 };
const panel = { type: 'panel', grainRotated: true };
const division = (axis, child) => ({
  type: 'division', mode: 'equal', count: 2, axis, margins: zeroInteriorMargins(), cells: [[child], []]
});

test('plates in a division fill their section and derive thickness from the division axis', () => {
  const size = [100, 80, 50], center = [60, 60, 0];
  assert.deepEqual(interiorPanel(bounds, panel, 'vertical'), { axis: 'y', size, center });
  assert.deepEqual(interiorPanel(bounds, panel, 'horizontal'), { axis: 'x', size, center });
  assert.deepEqual(interiorPanel(bounds, panel, 'depth'), { axis: 'z', size, center });
  assert.match(interiorItemsError([{ ...panel, thickness: 2 }], bounds, 'depth'), /Nieprawidłowa płyta/);
  assert.deepEqual(interiorPanel(bounds, { ...panel, axis: 'z', offset: 7, thickness: 2 }),
    { axis: 'z', size: [100, 80, 2], center: [60, 60, 17] });
});

test('nested panels inherit the nearest division axis and appear in the cut list', t => {
  const data = defaultCabinet();
  data.interior.items = [division('horizontal', division('depth', panel))];
  assert.equal(cabinetIssue(data), null);
  const { bounds: space, item, divisionAxis } = equipmentAt(data, [0, 0]);
  assert.equal(divisionAxis, 'depth');
  const model = createCabinet(data);
  t.after(() => disposeCabinet(model));
  const mesh = model.group.getObjectByName('Płyta');
  assert.deepEqual(mesh.userData.board, { key: 'interior/item/cell/0/item/cell/0/item/panel', axis: 'z', grainRotated: true });
  const stock = interiorPanel(space, item, divisionAxis);
  assert.deepEqual(mesh.position.toArray(), stock.center);
  const row = collectCutList([model]).find(row => row[1] === 'Płyta');
  const mm = cm => Math.round(cm * 10000) / 1000;
  assert.deepEqual(row.slice(2, 5), [mm(stock.size[2]), mm(stock.size[0]), mm(stock.size[1])]);

  const changed = structuredClone(data);
  const depthDivision = changed.interior.items[0].cells[0][0];
  delete depthDivision.count;
  Object.assign(depthDivision, { mode: 'manual', sizes: [1.65, '*'] });
  const adjusted = createCabinet(changed);
  t.after(() => disposeCabinet(adjusted));
  const adjustedRow = collectCutList([adjusted]).find(row => row[1] === 'Płyta');
  assert.deepEqual(adjustedRow.slice(2, 5), [16.5, ...row.slice(3, 5)]);

  const deleted = withEquipment(data, [0, 0], null);
  const rebuilt = createCabinet(deleted);
  t.after(() => disposeCabinet(rebuilt));
  assert.equal(rebuilt.group.getObjectByName('Płyta'), undefined);
  assert.equal(cabinetIssue(deleted), null);
});

test('CUBI 48 stores divided plates and migrates legacy CUBI 47 dimensions', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-interior-panel-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, 'panel.cubi');
  const cabinet = defaultCabinet();
  cabinet.interior.items = [division('vertical', division('depth', panel))];
  for (const unit of ['cm', 'mm', 'm']) {
    await files.writeProject(path, [cabinet], unit);
    assert.deepEqual(await files.readProject(path), [cabinet]);
  }
  assert.throws(() => validateProject({ format: 'cubicraft', version: 46, unit: 'mm',
    objects: encodeProjectLengths([cabinet], 'mm') }), /CUBI 47/);

  const legacy = structuredClone(cabinet);
  Object.assign(legacy.interior.items[0].cells[0][0].cells[0][0], { offset: 7.25, thickness: 1.65 });
  assert.deepEqual(validateProject({ format: 'cubicraft', version: 47, unit: 'mm',
    objects: encodeProjectLengths([legacy], 'mm') }), [cabinet]);

  const standalone = defaultCabinet();
  standalone.interior.items = [{ ...panel, axis: 'y', offset: 7.25, thickness: 1.65 }];
  assert.deepEqual(validateProject({ format: 'cubicraft', version: 47, unit: 'mm',
    objects: encodeProjectLengths([standalone], 'mm') }), [standalone]);
});
