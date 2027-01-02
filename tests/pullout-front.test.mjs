import test from 'node:test';
import assert from 'node:assert/strict';
import { cornerOpening, automaticPostPosition } from '../src/corner-opening.mjs';

const body = { left: 0, right: 96.4, bottom: 0, top: 72 };
const blind = { id: 'b', opening: 'fixed', left: -1.8, right: 50, bottom: 0, top: 72 };
const door = { id: 'd', opening: 'pullout', left: 50.2, right: 98.2, bottom: 0, top: 72 };
const fit = (fronts = [blind, door], post) => cornerOpening({ fronts, body, post, frontId: 'd' });
const near = (a, b) => assert.ok(Math.abs(a-b) < 1e-8);

test('pullout aperture requires no hinge and does not claim motion validation', () => {
  const result = fit();
  assert.equal(result.error, undefined);
  assert.equal(result.mountingType, 'pullout');
  assert.equal(result.side, 'left');
  assert.equal(result.verifiedMotion, false);
  assert.equal(Object.hasOwn(result, 'angle'), false);
  near(result.width, 46.2);
});
test('mirrored pullout and post yield identical aperture', () => {
  const mirror = f => ({ ...f, left: 96.4-f.right, right: 96.4-f.left });
  const post = { left: 49, right: 51, bottom: 0, top: 72 };
  near(fit([blind, door], post).width, 45.4);
  const result = fit([mirror(blind), mirror(door)], mirror(post));
  assert.equal(result.side, 'right');
  near(result.width, 45.4);
  assert.ok(fit([blind, door], { ...post, left: 60, right: 62 }).error);
});
test('ambiguous or missing blind is not a corner opening', () => {
  assert.ok(fit([door]).error);
  assert.ok(fit([blind, door, { ...blind, id: 'other', left: 98.4, right: 110 }]).error);
});
test('automatic post can follow a pullout front', () => {
  const result = automaticPostPosition({ fronts: [blind, door], left: 0, right: 96.4, thickness: 1.8 });
  assert.equal(result.resolved, true);
  near(result.offset, 48.3);
});
