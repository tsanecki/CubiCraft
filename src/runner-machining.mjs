import { isAutomaticDrawer } from './drawer-nominal-length.mjs';
import { effectiveDrawerLength } from './drawer-length.mjs';
import { drawerFrontSetback } from './drawer-inner-front.mjs';
import { markBlumOperations } from './automatic-machining-label.mjs';
import { blumRunnerMountingPoints } from './blum-machining.mjs';

// Selected mounting positions, not every adjustment slot. Units: mm.
// GTV H45 PRO product card 2021 p.72; Versalite PLUS+ technical card p.3;
// H45 GX technical catalogue 2020 p.141; Versalite PRO mounting brochure.
// Check the actual hardware revision before drilling. The existing model
// places both runner members at the drawer front and bottom.
const patterns = {
  standard: {
    250: [[37, 101, 197], [36, 196]],
    300: [[37, 101, 229], [36, 132, 260]],
    350: [[37, 101, 261], [36, 132, 292]],
    400: [[37, 101, 261], [36, 164, 356]],
    450: [[37, 101, 261, 325], [36, 196, 388]],
    500: [[37, 101, 261, 389], [36, 228, 452]],
    550: [[37, 101, 261, 389], [36, 228, 484]],
    600: [[37, 101, 261, 389], [36, 260, 548]],
    650: [[37, 101, 261, 389, 581], [36, 260, 580]]
  },
  soft: {
    250: [[37, 101, 210], [35, 163]],
    300: [[37, 101, 260], [35, 131, 213]],
    350: [[37, 101, 197, 310], [35, 131, 263]],
    400: [[37, 101, 197, 340], [35, 195, 292]],
    450: [[37, 101, 197, 261, 390], [35, 195, 339]],
    500: [[37, 101, 261, 325, 440], [35, 227, 365]],
    550: [[37, 101, 261, 325, 490], [35, 227, 387]],
    600: [[37, 101, 261, 389, 540], [35, 259, 451]]
  },
  push: {
    300: [[37, 101], [35, 131, 227]],
    350: [[37, 101, 197], [35, 131, 259]],
    400: [[37, 101, 197, 261], [35, 163, 323]],
    450: [[37, 101, 197, 261], [35, 195, 355]],
    500: [[37, 101, 197, 261, 325], [35, 227, 419]],
    550: [[37, 101, 197, 261, 325, 389], [35, 227, 451]],
    600: [[37, 101, 197, 261, 325, 389], [35, 259, 515]]
  },
  pushSoft: {
    300: [[37, 133], [49, 113, 222]],
    350: [[37, 101, 165], [49, 145, 272]],
    400: [[37, 165, 229], [49, 177, 295]],
    450: [[37, 165, 261], [49, 209, 345]],
    500: [[37, 165, 261, 325], [49, 241, 397]],
    550: [[37, 165, 261, 357], [49, 241, 445]],
    600: [[37, 165, 261, 389], [49, 273, 465]]
  }
};

// Keep only clearly identifiable reference holes from the drawing; the
// additional slots vary between revisions. No extrapolation to 700/750.
export function runnerMountingPoints(item, member, bounds) {
  if (isAutomaticDrawer(item)) {
    const nominalLength = effectiveDrawerLength(bounds, item);
    if (nominalLength === null) return [];
    item = { ...item, nominalLength };
  }
  if (item.type === 'tandem' || item.type === 'movento' || item.type === 'antaro') return blumRunnerMountingPoints(item, member);
  const row = patterns[item.mechanism]?.[item.nominalLength];
  if (!row) return [];
  const offsets = row[member === 'cabinet' ? 0 : 1];
  return offsets.map(offset => ({ offset, height: 22.5 }));
}

// Cabinet-local coordinates in cm. A is +X, B is -X for axis-x stock.
export function runnerBoardOperations(points, stock, face) {
  const { left, right, bottom, top, rear, front } = stock;
  const thickness = right - left;
  const depth = Math.min(0.5, thickness / 2);
  return points.filter(({ y, z }) => y >= bottom + 0.15 && y <= top - 0.15
    && z >= rear + 0.15 && z <= front - 0.15)
    .map(({ y, z }) => ({ type: 'circle', face, depth,
      center: [z - rear, y - bottom], diameter: 0.3 }));
}

export function runnerPoints(bounds, item, member) {
  if ((Object.hasOwn(item,'innerFront') || item.variant==='tray' && item.thickness===36) && effectiveDrawerLength(bounds,item)===null) return [];
  const setback = drawerFrontSetback(item);
  return runnerMountingPoints(item, member, bounds).map(({ offset, height }) => ({
    y: bounds.bottom + height / 10, z: bounds.front - (offset + setback) / 10
  }));
}

export function collectRunnerDrawers(items, bounds, divisionParts, result = []) {
  const item = items?.[0];
  if (!item) return result;
  if (['ballBearing', 'tandem', 'movento', 'antaro'].includes(item.type)) result.push({ bounds, item });
  else if (item.type === 'division') {
    (divisionParts(bounds, item) ?? []).forEach((part, i) =>
      collectRunnerDrawers(item.cells[i], part, divisionParts, result));
  }
  return result;
}

export function sideStock(part) {
  const [w, h, d] = part.size;
  const [x, y, z] = part.center;
  return { left: x-w/2, right: x+w/2, bottom: y-h/2, top: y+h/2,
    rear: z-d/2, front: z+d/2 };
}

export function supportRunnerOperations(stock, drawers) {
  const operations = [];
  for (const { bounds, item } of drawers) {
    const points = runnerPoints(bounds, item, 'cabinet');
    const append = face => {
      const ops = runnerBoardOperations(points, stock, face);
      operations.push(...(['tandem', 'movento', 'antaro'].includes(item.type) ? markBlumOperations(ops) : ops));
    };
    if (Math.abs(bounds.left - stock.right) < 1e-6)
      append('A');
    if (Math.abs(bounds.right - stock.left) < 1e-6)
      append('B');
  }
  return operations;
}

// The same axis-X stock coordinates are used by the scene and the editor.
export function supportRunnerStockOperations({ frame, size }, drawers) {
  const [x, y, z] = frame.elements.slice(12, 15);
  return supportRunnerOperations({ left: x, right: x + size.x,
    bottom: y - size.y / 2, top: y + size.y / 2,
    rear: z - size.z / 2, front: z + size.z / 2 }, drawers);
}

export function mergeRunnerOperations(manual, automatic) {
  const machining = [...(manual?.machining ?? [])];
  for (const op of automatic ?? []) {
    if (!machining.some(other => other.type === 'circle' && other.face === op.face
      && Math.abs(other.center[0] - op.center[0]) < 1e-7
      && Math.abs(other.center[1] - op.center[1]) < 1e-7
      && other.diameter >= op.diameter && (other.depth === null || other.depth >= op.depth))) machining.push(op);
  }
  return { ...manual, machining };
}

export function runnerBoardDimensions(size, axis = 'x') {
  if (axis === 'y') return { length: size.x, width: size.z, thickness: size.y };
  if (axis === 'z') return { length: size.x, width: size.y, thickness: size.z };
  return { length: size.z, width: size.y, thickness: size.x };
}

export function runnerBoardOperationCenter({length, width, thickness}, axis, op) {
  const [a,b] = op.center;
  let u,v,w;
  if (op.face === 'X0' || op.face === 'X1') {
    u = (op.face === 'X1' ? 1 : -1)*length/2; v = b-thickness/2; w = a-width/2;
  } else if (op.face === 'Z0' || op.face === 'Z1') {
    u = a-length/2; v = b-thickness/2; w = (op.face === 'Z1' ? 1 : -1)*width/2;
  } else {
    u = a-length/2; v = (op.face === 'A' ? 1 : -1)*thickness/2; w = b-width/2;
  }
  return axis === 'x' ? [v,w,u] : axis === 'z' ? [u,-w,v] : [u,v,w];
}
