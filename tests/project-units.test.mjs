import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync, zipSync } from 'fflate';
import { initialStyles, makeDimension } from '../src/dimension-data.mjs';
import { defaultCabinet, validateProject, zeroInteriorMargins } from '../src/project-data.mjs';
import { defaultBasicBoard, defaultBasicShape } from '../src/scene-object-data.mjs';
import files from '../src/project-file.js';
import { writeCutList } from '../src/cut-list-ods.cjs';

const decode = bytes => JSON.parse(new TextDecoder().decode(unzipSync(bytes)['project.json']));

test('CUBI uses a single length unit for geometry, machining, catalogue hardware and measurements', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-length-units-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'lengths.cubi');
  const room = {
    type: 'room', dimensions: { height: 245, wallThickness: 10, floorThickness: 8 },
    outline: [[0, 0], [400, 0], [400, 300], [0, 300]], hiddenWalls: [], hiddenParts: []
  };
  const cabinet = defaultCabinet();
  cabinet.legHeight = 10;
  cabinet.legInsets = { front: 5, rear: 6.25 };
  cabinet.interior.items = [{
    type: 'division', axis: 'horizontal', mode: 'equal', count: 2, margins: zeroInteriorMargins(),
    cells: [
      [{ type: 'tandem', thickness: 18, height: 120, nominalLength: 450 }],
      [{ type: 'antaro', height: 'M', nominalLength: 450 }]
    ]
  }];
  const tool = { type: 'basicShape', shape: 'cylinder', dimensions: { diameter: 9, height: 7 } };
  const board = {
    ...defaultBasicBoard(),
    machining: [{ type: 'groove', face: 'A', depth: 0.6, start: [5, 10], end: [20, 10], width: 0.5, count: 2, spacing: 1 }],
    booleanMachining: [{
      mode: 'subtract', label: 'Walec', position: { x: 10, y: 0, z: 8 },
      rotation: { x: 0, y: 0, z: 0, w: 1 }, tool
    }]
  };
  const dimension = { ...makeDimension([0, 0, 0], [60, 2.5, 0], initialStyles()[1], 2), offsetCm: -12 };
  const objects = [room, cabinet, board, defaultBasicShape(), dimension];
  for (const [unit, scale, thickness] of [['mm', 10, 18], ['cm', 1, 1.8], ['m', 0.01, 0.018]]) {
    await files.writeProject(file, objects, unit === 'mm' ? undefined : unit);
    const saved = decode(await readFile(file));
    assert.equal(saved.version, 30);
    assert.equal(saved.unit, unit);
    const [savedRoom, savedCabinet, savedBoard, , savedDimension] = saved.objects;
    assert.deepEqual(savedRoom.outline[2], [400 * scale, 300 * scale]);
    assert.equal(savedCabinet.legInsets.rear, 6.25 * scale);
    const division = savedCabinet.interior.items[0];
    assert.equal(division.count, 2);
    assert.deepEqual(division.cells[0][0], { type: 'tandem', thickness, height: 12 * scale, nominalLength: 45 * scale });
    assert.deepEqual(division.cells[1][0], { type: 'antaro', height: 'M', nominalLength: 45 * scale });
    assert.equal(savedBoard.machining[0].count, 2);
    assert.equal(savedBoard.machining[0].spacing, scale);
    assert.equal(savedBoard.booleanMachining[0].tool.dimensions.diameter, 9 * scale);
    assert.deepEqual(savedBoard.booleanMachining[0].rotation, board.booleanMachining[0].rotation);
    assert.equal(savedDimension.offset, -12 * scale);
    assert.equal(savedDimension.style.width, dimension.style.width);
    assert.deepEqual(await files.readProject(file), objects);
  }
});

test('legacy archives keep their original geometry and current archives reject missing or unknown units', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-legacy-units-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'legacy.cubi');
  const board = defaultBasicBoard();
  const archive = project => zipSync({ 'project.json': new TextEncoder().encode(JSON.stringify(project)) });
  await writeFile(file, archive({ format: 'cubicraft', version: 26, objects: [board] }));
  assert.deepEqual(await files.readProject(file), [board]);
  for (const unit of [undefined, 'in', [], 'CM']) {
    const project = { format: 'cubicraft', version: 30, unit, objects: [board] };
    assert.throws(() => validateProject(project), /jednostka długości/);
    await writeFile(file, archive(project));
    await assert.rejects(files.readProject(file), /jednostka długości/);
  }
});

test('cut-list dimensions use the selected unit and edge counts stay intact', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cubi-cut-list-units-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'cut-list.ods');
  await writeCutList(file, [['Szafka', 'Bok', 18, 600, 450, 2, 1, '']], 'm');
  const xml = new TextDecoder().decode(unzipSync(await readFile(file))['content.xml']);
  assert.match(xml, /Rozkrój płyt \(m\)/);
  const values = [...xml.matchAll(/office:value="([^"]+)"/g)].map(match => Number(match[1]));
  assert.deepEqual(values, [0.018, 0.6, 0.45, 2, 1]);
});
