import test from 'node:test';
import assert from 'node:assert/strict';
import { runnerPoints, runnerBoardOperations, supportRunnerOperations, supportRunnerStockOperations, mergeRunnerOperations } from '../src/runner-machining.mjs';

const item = { mechanism: 'push', nominalLength: 450 };
const bounds = { left: 1.8, right: 58.2, bottom: 10, front: 50 };
const stock = { left: 0, right: 1.8, bottom: 0, top: 70, rear: 0, front: 50 };

test('pilot diameter and face in cabinet coordinates', () => {
  const ops = supportRunnerOperations(stock, [{ bounds, item }]);
  assert.ok(ops.length > 1);
  assert.equal(ops[0].face, 'A');
  assert.equal(ops[0].diameter, 0.3);
  assert.equal(ops[0].depth, 0.5);
  assert.deepEqual(ops[0].center, [46.3, 12.25]);
});
test('recompute rather than accumulate after moving or resizing drawer', () => {
  const before = supportRunnerOperations(stock, [{ bounds, item }]);
  const after = supportRunnerOperations(stock, [{ bounds: { ...bounds, bottom: 20 }, item }]);
  assert.equal(after[0].center[1] - before[0].center[1], 10);
  assert.notDeepEqual(runnerPoints(bounds, item, 'drawer'), runnerPoints(bounds, { ...item, nominalLength: 550 }, 'drawer'));
  assert.deepEqual(supportRunnerOperations(stock, []), []);
});
test('manual machining survives and unsupported lengths produce no guessed holes', () => {
  const op = runnerBoardOperations(runnerPoints(bounds, item, 'cabinet'), stock, 'A')[0];
  const manual = { machining: [op] };
  assert.deepEqual(mergeRunnerOperations(manual, [op]).machining, [op]);
  assert.deepEqual(runnerPoints(bounds, { mechanism: 'standard', nominalLength: 750 }, 'drawer'), []);
  assert.equal(manual.machining.length, 1);
});

test('the board editor and scene use the same axis-X stock coordinates', () => {
  const frame = { elements: [0,0,1,0, 1,0,0,0, 0,1,0,0, 0,35,25,1] };
  const geometry = { frame, size: { x: 1.8, y: 70, z: 50 } };
  const drawers = [{ bounds, item }];
  assert.deepEqual(supportRunnerStockOperations(geometry, drawers),
    supportRunnerOperations(stock, drawers));
  assert.deepEqual(supportRunnerStockOperations(geometry, []), []);
});
