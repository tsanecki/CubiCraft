import { selectNominalLength } from './drawer-nominal-length.mjs';
import { hasDrawerInnerFront, drawerInnerFrontCut, drawerInnerFrontParts } from './drawer-inner-front.mjs';

// Nominal GTV H45 lengths from the Stolmet range and the GTV runner catalogue.
// Drawer and runner dimensions are in mm. Cabinet bounds are in cm.
export const defaultRunnerThickness = 12.7;
export const runnerHeight = 45;
const pushTravel = 3.5;
const pushLengths = Object.freeze([300, 350, 400, 450, 500, 550, 600]);

export const ballBearingRunners = Object.freeze({
  standard: Object.freeze({ name: 'H45 PRO', label: 'Standard',
    lengths: Object.freeze([250, 300, 350, 400, 450, 500, 550, 600, 650, 700, 750]), travel: 0 }),
  soft: Object.freeze({ name: 'Versalite PLUS+', label: 'Cichy domyk',
    lengths: Object.freeze([250, ...pushLengths]), travel: 0 }),
  push: Object.freeze({ name: 'H45 GX', label: 'TIP-ON / Push to open', lengths: pushLengths, travel: pushTravel }),
  pushSoft: Object.freeze({ name: 'Versalite PRO', label: 'TIP-ON + cichy domyk', lengths: pushLengths, travel: pushTravel })
});

const epsilon = 1e-7;

export function ballBearingSpec(bounds, { mechanism, thickness, slideThickness, frontWall = true }) {
  if (!Object.hasOwn(ballBearingRunners, mechanism) || !Number.isFinite(thickness) || thickness < 1
    || !Number.isFinite(slideThickness) || slideThickness <= 0 || typeof frontWall !== 'boolean') return null;
  const runner = ballBearingRunners[mechanism];
  const outerWidth = (bounds.right - bounds.left) * 10 - 2 * slideThickness;
  const innerWidth = outerWidth - 2 * thickness;
  const maxHeight = (bounds.top - bounds.bottom) * 10;
  const maxLength = (bounds.front - bounds.rear) * 10 - runner.travel;
  if (![innerWidth, maxHeight, maxLength].every(Number.isFinite) || innerWidth <= epsilon) return null;
  return { runner, outerWidth, innerWidth, maxHeight, maxLength,
    lengths: runner.lengths.filter(length => length <= maxLength + epsilon
      && length > (frontWall ? 2 : 1) * thickness + epsilon) };
}

export function ballBearingCutSizes(bounds, item) {
  if (hasDrawerInnerFront(item)) return drawerInnerFrontCut(bounds,item,ballBearingCutSizes,0,0);
  const spec = ballBearingSpec(bounds, item);
  const { height, thickness } = item;
  const nominalLength = selectNominalLength(spec?.lengths ?? [], item.nominalLength);
  if (!spec || nominalLength === null || !Number.isFinite(height)
    || height < runnerHeight || height - thickness <= epsilon || height > spec.maxHeight + epsilon) return null;
  return { ...spec, length: nominalLength, height, thickness, wallHeight: height - thickness };
}

export function ballBearingParts(bounds, item) {
  const cut = ballBearingCutSizes(bounds, item);
  if (!cut) return null;
  if (hasDrawerInnerFront(item)) return drawerInnerFrontParts(bounds,item,cut,ballBearingParts);
  const { thickness, innerWidth, outerWidth, length, height, wallHeight } = cut;
  const frontWall = item.frontWall ?? true;
  const parts = [];
  const centerX = (bounds.left + bounds.right) / 2;

  function box(key, name, material, width, tall, depth, x, y, z, shape) {
    parts.push({ key, name, material, size: [width / 10, tall / 10, depth / 10],
      center: [centerX + x / 10, bounds.bottom + y / 10, bounds.front - z / 10], ...(shape && { shape }) });
  }

  box('bottom', 'Dno', 'board', innerWidth, thickness, length, 0, thickness / 2, length / 2);
  if (frontWall) {
    box('front', 'Ścianka przednia skrzynki', 'board', innerWidth, wallHeight, thickness,
      0, thickness + wallHeight / 2, thickness / 2);
  }
  box('back', 'Ścianka tylna', 'board', innerWidth, wallHeight, thickness,
    0, thickness + wallHeight / 2, length - thickness / 2);
  for (const [side, label, sign] of [['left', 'lewy', -1], ['right', 'prawy', 1]]) {
    box('side/' + side, 'Bok ' + label, 'board', thickness, height, length,
      sign * (outerWidth - thickness) / 2, height / 2, length / 2);
    box('runner/' + side, 'Prowadnica GTV ' + cut.runner.name + ' · ' + label, 'steel',
      item.slideThickness, runnerHeight, length, sign * (outerWidth + item.slideThickness) / 2, runnerHeight / 2, length / 2);
    if (!frontWall) {
      const diameter = 15;
      const cap = Math.min(0.6, innerWidth / 4);
      const camX = sign * (innerWidth - cap) / 2;
      const camZ = 34;
      for (const [index, fraction] of [0.25, 0.75].entries()) {
        box(`cam/${side}/${index}`, 'Mimośród frontu · bok ' + label, 'steel',
          cap, diameter, diameter, camX, thickness + wallHeight * fraction, camZ, 'cam');
      }
    }
  }
  return parts;
}
