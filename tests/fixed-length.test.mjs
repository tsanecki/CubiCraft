import test from 'node:test';
import assert from 'node:assert/strict';
import { addLengths, fixedLength, fixedSegments, lengthTicks } from '../src/length-units.mjs';
import { displayLength, formatLength, readLength, readLengthList } from '../src/display-units.js';
import { dimensionLabel } from '../src/dimension-data.mjs';
import { defaultCabinet } from '../src/project-data.mjs';
import { decodeProjectLengths, encodeProjectLengths } from '../src/project-units.mjs';
import { boardDimensions } from '../src/cut-list.mjs';

test('lengths use integer tenths of a millimetre including signed ties, very small values and repeated additions', () => {
  assert.equal(lengthTicks(349.9999998807908, 'mm'), 3500);
  assert.equal(fixedLength(349.9999998807908, 'mm'), 350);
  assert.equal(fixedLength(1.005), 1.01);
  assert.equal(fixedLength(-1.005), -1.01);
  assert.equal(fixedLength(-0.00499), 0);
  let length = 0;
  for (let i = 0; i < 1000; i++) length = addLengths(length, 0.01);
  assert.equal(length, 10);
  assert.deepEqual(fixedSegments([10 / 3, 10 / 3, 10 / 3]), [3.33, 3.34, 3.33]);
});

test('inspector, inputs, measurements and cutting list agree on 0.1 mm resolution', () => {
  assert.equal(displayLength(34.99999998807908), 350);
  assert.equal(formatLength(34.99999998807908), '350 mm');
  assert.equal(readLength({ valueAsNumber: 349.9999998807908 }), 35);
  assert.equal(readLength({ valueAsNumber: 350.16 }, 'mm'), 350.2);
  assert.deepEqual(readLengthList('350.123,*,17.987'), [35.01, '*', 1.8]);
  const measurement = { a: [0, 0, 0], b: [35.0132, 0, 0] };
  assert.equal(dimensionLabel(measurement, 'mm'), '350,1 mm');
  assert.equal(dimensionLabel(measurement, 'cm'), '35,01 cm');
  assert.equal(dimensionLabel(measurement, 'm'), '0,3501 m');
  const row = boardDimensions({ x: 34.99999998807908, y: 1.799999, z: 60.016 }, { axis: 'y' },
    { front: true, rear: false, left: true, right: true });
  assert.deepEqual(row.slice(0, 3).sort((a, b) => a - b), [18, 350, 600.2]);
});

test('project dimensions stay on the same grid in mm, cm and m without rounding rotations', () => {
  const cabinet = defaultCabinet();
  cabinet.dimensions.depth = 34.99999998807908;
  cabinet.dimensions.width = 60.0137;
  cabinet.position.x = -12.345;
  cabinet.rotation = { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 };
  for (const [unit, width] of [['mm', 600.1], ['cm', 60.01], ['m', 0.6001]]) {
    const records = encodeProjectLengths([cabinet], unit);
    assert.equal(records[0].dimensions.width, width);
    const [copy] = decodeProjectLengths(records, unit);
    assert.deepEqual(copy.dimensions, { width: 60.01, depth: 35, height: 82 });
    assert.equal(copy.position.x, -12.35);
    assert.deepEqual(copy.rotation, cabinet.rotation);
    assert.deepEqual(encodeProjectLengths([copy], unit), records);
  }
});
