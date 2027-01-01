import { markBlumOperations } from './automatic-machining-label.mjs';
import { tandemLengths } from './tandem.mjs';
import { antaroHeights, antaroFits } from './antaro.mjs';
import { moventoRunnerMountingPoints } from './movento.mjs';

// Catalogue 2024/25, pp. 435, 443, 461; MD-031/2 (03.22), p. 3.
// Selected cabinet mounting holes (not every slot). All offsets in mm
// from the front edge of the opening, heights from the runner underside.
// 560F: TD-131/3, p. 21. Check the actual hardware revision.
function tandemOffsets(item) {
  const t = item.thickness, n = item.nominalLength;
  if (item.variant !== 'tray' && (!Number.isInteger(t) || t < 11 || t > 19)) return [];
  const model = item.variant === 'tray' ? item.runnerModel : t <= 16 ? '560H' : '560F';
  if (!Object.hasOwn(tandemLengths, model)) return [];
  if (!tandemLengths[model].includes(n)) return [];
  if (model === '560F' && n <= 270) return [37, 69, 133, 197];
  if (n <= 270) return [37, 69, 133];
  if (n <= 380) return [37, 69, 165, 261];
  if (n <= 420) return [37, 69, 165, 229];
  if (n <= 480) return [37, 69, 165, 261];
  if (n <= 550) return model === '560H' ? [37, 69, 243, 261, 284] : [37, 69, 261, 284];
  return model === '560H' ? [37, 69, 243, 261, 325] : [37, 69, 261, 325];
}

// TANDEMBOX antaro, catalogue 2024/25 p. 334. Select the 578 profile
// for NL <= 600 and the 576 profile for NL 650. Common reference holes
// only; do not infer further slots from the schematic model.
function antaroOffsets(item) {
  if (!antaroHeights[item.height]?.lengths?.includes(item.nominalLength)) return [];
  const n = item.nominalLength;
  if (n === 270) return [37, 115, 133];
  if (n <= 350) return [37, 133, 165];
  if (n === 400) return [37, 165, 229];
  if (n === 450) return [37, 165, 261];
  if (n <= 600) return [37, 261, 293];
  return [37, 115, 261, 293, 549];
}

export function blumRunnerMountingPoints(item, member) {
  // The moving members are under the drawer or integrated into metal sides;
  // the GTV side-wall mounting holes do not apply to either Blum system.
  if (member !== 'cabinet') return [];
  if (item.type === 'tandem') return tandemOffsets(item).map(offset => ({ offset, height: 37 }));
  if (item.type === 'movento') return moventoRunnerMountingPoints(item, member);
  if (item.type === 'antaro') return antaroOffsets(item).map(offset => ({ offset, height: 33 }));
  return [];
}

// antaro standard cabinet, INSERTA / knock-in front fixing (catalogue
// 2024/25 pp. 295, 297, 301, 305, 309). Choose this fitting rather than
// mixing its bores with the alternative screw-on mounting pattern.
const frontHeights = { N: [32.5, 64.5], M: [47.5, 79.5], K: [47.5, 79.5, 111.5],
  C: [47.5, 79.5, 175.5], D: [47.5, 79.5, 207.5] };

export function antaroFrontOperations(stock, drawers) {
  const { dimensions: { length, width, thickness }, frame } = stock;
  const [x, y, z] = frame.elements.slice(12, 15);
  const result = [];
  const depth = 1.2, diameter = 1, r = diameter / 2;
  if (thickness <= depth) return result;
  for (const { bounds, item } of drawers) {
    if (item.type !== 'antaro' || item.internal || !antaroFits(bounds, item)
      || Math.abs(z - bounds.front) > 0.5) continue;
    const points = [bounds.left + 1.55, bounds.right - 1.55].flatMap(cx =>
      frontHeights[item.height].map(h => [cx - x + length / 2, y - bounds.bottom - h / 10 + width / 2]));
    // Do not partially drill the wrong leaf of a divided front.
    if (!points.every(([u,v]) => u >= r && u <= length-r && v >= r && v <= width-r)) continue;
    result.push(...points.map(center => ({ type: 'circle', face: 'B', depth, center, diameter })));
  }
  return markBlumOperations(result);
}

// Rear hook enters the rear edge of the wooden bottom. For thin stock the
// existing bottom/back joint cannot safely contain the complete bore.
export function tandemRearHookOperations(part) {
  if (part.key !== 'bottom' || part.size[1] < 1.5) return [];
  return markBlumOperations([0.7, part.size[0]-0.7].map(x => ({ type: 'circle', face: 'Z0',
    depth: 1, center: [x, 1.1], diameter: 0.6 })));
}

// MOVENTO planning brochure p. 20: Ø6 x 10, 7 mm from the inside side,
// 11 mm above the lower face of the bottom. The shortened back is above
// the bottom in our model. A thinner bottom cannot contain the whole bore.
export function moventoRearHookOperations(item, part) {
  if (item.type !== 'movento' || item.variant !== 'drawer' || part.key !== 'bottom'
    || part.size[1] < 1.5 || part.size[1] > 1.6+1e-7) return [];
  return markBlumOperations([0.7, part.size[0]-0.7].map(x => ({ type: 'circle', face: 'Z0',
    depth: 1, center: [x, 1.1], diameter: 0.6 })));
}

// Screw-on wooden rear panel, measured down from its top. N is omitted
// until its separate drilling template can be verified.
const backHeights = { M: [20,52], K: [22,54,86], C: [39,71,103,135], D: [8,40,104,136,168] };
export function antaroBackOperations(item, part) {
  if (part.key !== 'back' || !Object.hasOwn(backHeights, item.height)) return [];
  return markBlumOperations([0.9, part.size[0]-0.9].flatMap(x => backHeights[item.height].map(h => ({
    type: 'circle', face: 'B', depth: 0.5, center: [x, h/10], diameter: 0.3 }))));
}
