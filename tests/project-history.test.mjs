import assert from 'node:assert/strict';
import test from 'node:test';
import { createProjectHistory } from '../src/project-history.mjs';

const state = key => ({ key });
const record = (history, key) => history.record(key, () => state(key));

test('history retains 20 undo steps by default and discards redo only after a new change', () => {
  const history = createProjectHistory(state(0));
  for (let i = 1; i <= 25; i++) record(history, i);
  const restored = [];
  while (history.step(-1, snapshot => restored.push(snapshot.key))) {}
  assert.deepEqual(restored, Array.from({ length: 20 }, (_, i) => 24 - i));
  assert.equal(history.canUndo, false);
  history.record(5, () => assert.fail('Identical states do not take a new snapshot'));
  assert.equal(history.canRedo, true);
  record(history, 99);
  assert.equal(history.canRedo, false);
  assert.equal(history.canUndo, true);
});

test('shrinking or resetting history leaves the active state and handles failed restoration', () => {
  const history = createProjectHistory(state(0), 4);
  for (let i = 1; i <= 4; i++) record(history, i);
  assert.throws(() => history.step(-1, () => { throw new Error('restore failed'); }), /restore failed/);
  assert.equal(history.canRedo, false);
  assert.ok(history.step(-1, snapshot => assert.equal(snapshot.key, 3)));
  history.setDepth(2);
  assert.equal(history.canRedo, false);
  for (const key of [2, 1]) assert.ok(history.step(-1, snapshot => assert.equal(snapshot.key, key)));
  assert.equal(history.canUndo, false);
  history.setDepth(0);
  assert.equal(history.canRedo, false);
  record(history, 8);
  assert.equal(history.canUndo, false);
  history.setDepth(20);
  record(history, 9);
  assert.ok(history.step(-1, snapshot => assert.equal(snapshot.key, 8)));
  history.reset(state(10));
  assert.equal(history.canUndo, false);
  assert.equal(history.canRedo, false);
});
