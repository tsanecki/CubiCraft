import assert from 'node:assert/strict';
import test from 'node:test';
import { automaticNominalLength, selectNominalLength } from '../src/drawer-nominal-length.mjs';
import { effectiveDrawerLength } from '../src/drawer-length.mjs';
import { tandemCutSizes, tandemParts, tandemFits } from '../src/tandem.mjs';
import { antaroParts, antaroFits } from '../src/antaro.mjs';
import { ballBearingCutSizes, ballBearingParts, ballBearingRunners } from '../src/ball-bearing-drawer.mjs';
import { runnerPoints, supportRunnerOperations, collectRunnerDrawers } from '../src/runner-machining.mjs';
import { frontCamOperations } from '../src/cam-machining.mjs';
import { setDrawerLengthOptions, readDrawerLength } from '../src/drawer-length-dialog.js';

const auto = automaticNominalLength;
const bounds = (depth, width = 56.4, height = 35) => ({ left: 1.8, right: 1.8+width,
  bottom: 10, top: 10+height, rear: 0, front: depth });
const gtv = { type: 'ballBearing', mechanism: 'standard', thickness: 18, slideThickness: 12.7,
  height: 120, nominalLength: auto };
const tandem = { type: 'tandem', thickness: 18, height: 150, nominalLength: auto };
const antaro = { type: 'antaro', height: 'M', nominalLength: auto };

function equalToFixed(space, drawer, length, parts) {
  const manual = { ...drawer, nominalLength: length };
  assert.equal(effectiveDrawerLength(space, drawer), length);
  assert.deepEqual(parts(space, drawer), parts(space, manual));
  for (const member of ['cabinet', 'drawer']) {
    assert.deepEqual(runnerPoints(space, drawer, member), runnerPoints(space, manual, member));
  }
  assert.equal(drawer.nominalLength, auto);
}

test('auto is a persistent mode; explicit catalogue values remain fixed and invalid strings fail', () => {
  assert.equal(selectNominalLength([250, 300, 450], auto), 450);
  assert.equal(selectNominalLength([250, 300, 450], 300), 300);
  assert.equal(selectNominalLength([250, 300, 450], '300'), null);
  assert.equal(selectNominalLength([], auto), null);
  assert.equal(effectiveDrawerLength(bounds(60), { ...gtv, nominalLength: 300 }), 300);
  assert.equal(effectiveDrawerLength(bounds(29), { ...gtv, nominalLength: 300 }), null);
});

test('all four GTV mechanisms choose their longest fitting length, including push travel', () => {
  for (const mechanism of Object.keys(ballBearingRunners)) {
    const drawer = { ...gtv, mechanism };
    const push = ballBearingRunners[mechanism].travel > 0;
    equalToFixed(bounds(50), drawer, push ? 450 : 500, ballBearingParts);
    equalToFixed(bounds(50.35), drawer, 500, ballBearingParts);
    equalToFixed(bounds(60.35), drawer, 600, ballBearingParts);
    equalToFixed(bounds(80), drawer, mechanism === 'standard' ? 750 : 600, ballBearingParts);
    assert.equal(ballBearingCutSizes(bounds(50), drawer).length, push ? 450 : 500);
  }
  assert.equal(ballBearingCutSizes(bounds(50.349), { ...gtv, mechanism:'pushSoft' }).length, 450);
  assert.equal(ballBearingCutSizes(bounds(24), gtv), null);
  assert.equal(ballBearingParts({ ...bounds(24), openRear:true }, gtv), null);
  assert.equal(ballBearingCutSizes(bounds(55), { ...gtv, height:40 }), null);
  assert.equal(ballBearingCutSizes(bounds(55, 5), gtv), null);
});

test('TANDEM 560H and 560F keep distinct catalogue lengths and 3 mm depth clearance', () => {
  const thin = { ...tandem, thickness: 16 };
  equalToFixed(bounds(52.3), thin, 520, tandemParts);
  equalToFixed(bounds(52.299), thin, 500, tandemParts);
  equalToFixed(bounds(52.3), tandem, 500, tandemParts);
  equalToFixed(bounds(60.3), tandem, 600, tandemParts);
  equalToFixed(bounds(45.3), { ...tandem, frontWall:false }, 450, tandemParts);
  assert.equal(tandemCutSizes(bounds(52.3), thin).length, 510);
  assert.equal(tandemCutSizes(bounds(52.3), tandem).length, 490);
  assert.equal(tandemFits(bounds(25.299), tandem), false);
  assert.equal(tandemFits(bounds(55), { ...tandem, thickness:12, frontWall:false }), false);
});

test('all TANDEMBOX antaro system heights retain their individual length ranges', () => {
  for (const height of ['N','M','K','C','D']) {
    const drawer = { ...antaro, height };
    equalToFixed(bounds(50.3), drawer, 500, antaroParts);
    equalToFixed(bounds(50.299), drawer, 450, antaroParts);
    equalToFixed(bounds(70), drawer, height === 'N' ? 550 : 650, antaroParts);
    const base = antaroParts(bounds(70), drawer).find(part => part.key === 'base');
    assert.equal(base.size[2], ((height === 'N' ? 550 : 650) - 24)/10);
  }
  assert.equal(antaroFits(bounds(40.299), { ...antaro, height:'N' }), false);
  assert.equal(antaroFits(bounds(65, 56.4, 10), { ...antaro, height:'D' }), false);
});

test('machining follows the resolved length and is regenerated after a resize', () => {
  for (const drawer of [gtv, tandem, antaro]) {
    const before = bounds(45.3), after = bounds(55.3);
    const stock = space => ({ left:0, right:1.8, bottom:0, top:60, rear:0, front:space.front });
    const operations = space => supportRunnerOperations(stock(space), [{ bounds:space, item:drawer }]);
    for (const space of [before, after]) {
      const manual = { ...drawer, nominalLength:effectiveDrawerLength(space, drawer) };
      assert.deepEqual(operations(space), supportRunnerOperations(stock(space), [{ bounds:space, item:manual }]));
      assert.ok(operations(space).length > 0);
      const frontStock = { dimensions:{length:60,width:35,thickness:1.8},
        frame:{elements:[0,0,0,0,0,0,0,0,0,0,0,0,30,27.5,space.front,1]} };
      const noFront = drawer.type === 'antaro' ? drawer : { ...drawer, frontWall:false };
      assert.deepEqual(frontCamOperations(frontStock,[{ bounds:space,item:noFront }]),
        frontCamOperations(frontStock,[{ bounds:space,item:{...noFront,nominalLength:manual.nominalLength} }]));
    }
    assert.notDeepEqual(operations(before), operations(after));
    const items = [{ type:'division', cells:[[drawer]] }];
    assert.equal(collectRunnerDrawers(items, after, () => [after])[0].item.nominalLength, auto);
  }
  // Existing H45 PRO 700/750 hole patterns are intentionally unspecified.
  assert.deepEqual(runnerPoints(bounds(80), gtv, 'cabinet'), []);
  assert.deepEqual(runnerPoints(bounds(20), gtv, 'cabinet'), []);
});

test('length selector retains automatic mode on mechanism changes and temporary lack of sizes', () => {
  const original = globalThis.Option;
  globalThis.Option = class { constructor(text, value) { this.text = text; this.value = String(value); } };
  try {
    const select = { value:'', replaceChildren(...options) { this.options = options; this.value = options[0]?.value ?? ''; } };
    setDrawerLengthOptions(select, [300,450,500], auto);
    assert.equal(readDrawerLength(select), auto);
    assert.match(select.options[0].text, /500/);
    setDrawerLengthOptions(select, [], select.value);
    assert.equal(select.disabled, true);
    assert.equal(readDrawerLength(select), auto);
    setDrawerLengthOptions(select, [250,300], select.value);
    assert.equal(select.disabled, false);
    assert.match(select.options[0].text, /300/);
    assert.equal(readDrawerLength(select), auto);
    setDrawerLengthOptions(select, [250,300], 250);
    assert.equal(readDrawerLength(select), 250);
    setDrawerLengthOptions(select, [250,300], undefined);
    assert.equal(readDrawerLength(select), 300);
    setDrawerLengthOptions(select, [250,300], undefined, true);
    assert.equal(readDrawerLength(select), 250);
  } finally {
    if (original === undefined) delete globalThis.Option;
    else globalThis.Option = original;
  }
});
