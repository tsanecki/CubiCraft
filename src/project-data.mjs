import { bandingFor, validEdgeBanding } from './edge-banding-data.mjs';
import { shelfWidth, upgradeShelfClearance } from './shelf-clearance.mjs';
import { tandemFits } from './tandem.mjs';
import { antaroFits } from './antaro.mjs';
import { countertopError, identityRotation, scenePositionLimit, validScenePosition, validRotation } from './scene-object-data.mjs';

const wallIds = new Set(['north', 'east', 'south', 'west']);
const dimensionRanges = {
  length: [1, 2000],
  width: [1, 2000],
  height: [1, 2000],
  wallThickness: [0.1, 200],
  floorThickness: [0.1, 200]
};

function hasFields(value, fields) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === fields.length
    && fields.every((field) => Object.hasOwn(value, field));
}

export function validateProject(project) {
  if (project?.format !== 'cubicraft') {
    throw new Error('Plik nie jest projektem CubiCraft.');
  }
  if (![1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].includes(project.version)) {
    throw new Error('Ta wersja formatu CUBI nie jest obsługiwana.');
  }
  if (!hasFields(project, ['format', 'version', 'objects'])
    || !Array.isArray(project.objects)) {
    throw new Error('Projekt ma nieprawidłową listę obiektów.');
  }
  const objects = [];
  let hasRoom = false;
  for (const object of project.objects) {
    if (project.version >= 2 && object?.type === 'cabinet') {
      let cabinet = object;
      if (project.version === 2) cabinet = upgradeCabinet(object);
      if (project.version >= 3 && project.version <= 5) {
        const fields = ['thickness', 'margins', 'gap', 'widths'];
        if (project.version === 5) fields.push('toFloor');
        if (!hasFields(object.front, fields)) {
          throw new Error('Nieprawidłowy front w starszym projekcie.');
        }
        const { gap, toFloor = false, ...front } = object.front;
        cabinet = { ...object, front: { ...front, toFloor, innerGap: gap, bodyGap: 0 } };
      }
      if (project.version === 6 && !hasFields(object.front, ['thickness', 'margins', 'innerGap', 'bodyGap', 'widths', 'toFloor'])) {
        throw new Error('Nieprawidłowy front w starszym projekcie.');
      }
      if (project.version >= 3 && project.version <= 6) {
        const { widths, ...front } = cabinet.front;
        cabinet = { ...cabinet, front: { ...front, direction: 'horizontal', sizes: widths } };
      }
      if (project.version === 3 && object.back?.type === 'overlay') {
        if (!hasFields(object.back, ['type', 'thickness', 'margins'])) {
          throw new Error('Nieprawidłowe plecy nakładane w projekcie w wersji 3.');
        }
        cabinet = { ...cabinet, back: { ...object.back, toFloor: false } };
      }
      if (project.version >= 3 && project.version <= 7 && !Object.hasOwn(object, 'interior')) {
        cabinet = { ...cabinet, interior: emptyInterior() };
      }
      if (project.version === 8 && Array.isArray(object.interior?.items)) {
        const items = object.interior.items.map((item) => {
          if (hasFields(item, ['type', 'mode', 'count']) && item.type === 'shelves' && item.mode === 'equal'
            || hasFields(item, ['type', 'mode', 'gaps']) && item.type === 'shelves' && item.mode === 'manual') {
            return { ...item, thickness: object.boardThickness };
          }
          throw new Error('Nieprawidłowe wyposażenie wnętrza w projekcie w wersji 8.');
        });
        cabinet = { ...cabinet, interior: { ...cabinet.interior, items } };
      }
      if (project.version < 10 && !Object.hasOwn(cabinet, 'hiddenParts')) {
        cabinet = { ...cabinet, hiddenParts: [] };
      }
      if (project.version < 11) {
        if (!hasFields(cabinet.position, ['x', 'z'])) {
          throw new Error('Nieprawidłowe położenie szafki w starszym projekcie.');
        }
        cabinet = { ...cabinet, position: { x: cabinet.position.x, y: 0, z: cabinet.position.z } };
      }
      if (project.version < 12) cabinet = { ...cabinet, rotation: identityRotation() };
      if (project.version < 13) cabinet = { ...cabinet, edgeBanding: {} };
      if (project.version < 14 && Array.isArray(cabinet.interior?.items)) {
        cabinet = { ...cabinet, interior: { ...cabinet.interior,
          items: upgradeShelfClearance(cabinet.interior.items) } };
      }
      const issue = cabinetIssue(cabinet);
      if (issue) throw new Error(issue.message);
      objects.push(cabinet);
      continue;
    }
    if (project.version >= 12 && object?.type === 'countertop') {
      const countertop = project.version < 13 ? { ...object, edgeBanding: {} } : object;
      const error = countertopError(countertop);
      if (error) throw new Error(error);
      objects.push({ ...countertop, edgeBanding: { ...countertop.edgeBanding,
        board: bandingFor(countertop, 'board') } });
      continue;
    }
    if (hasRoom) throw new Error('Projekt może zawierać tylko jedno pomieszczenie.');
    hasRoom = true;
    const roomFields = ['type', 'dimensions', 'hiddenWalls'];
    if (project.version >= 10) roomFields.push('hiddenParts');
    if (!hasFields(object, roomFields) || object.type !== 'room') {
      throw new Error('Projekt zawiera nieobsługiwany obiekt.');
    }
    const { dimensions, hiddenWalls } = object;
    if (!hasFields(dimensions, Object.keys(dimensionRanges))) {
      throw new Error('Brakuje wymaganych wymiarów pomieszczenia lub podano nieznane pola.');
    }
    for (const [name, [min, max]] of Object.entries(dimensionRanges)) {
      if (!Number.isFinite(dimensions[name]) || dimensions[name] < min || dimensions[name] > max) {
        throw new Error('Wymiar pomieszczenia jest poza dozwolonym zakresem.');
      }
    }
    if (!Array.isArray(hiddenWalls) || hiddenWalls.length > wallIds.size
      || !Array.from(hiddenWalls).every((id) => wallIds.has(id))
      || new Set(hiddenWalls).size !== hiddenWalls.length) {
      throw new Error('Projekt ma nieprawidłową listę ukrytych ścian.');
    }
    if (project.version >= 10 && !validHiddenParts(object.hiddenParts)) {
      throw new Error('Projekt ma nieprawidłową listę ukrytych części pomieszczenia.');
    }
    objects.push({ ...object, hiddenParts: object.hiddenParts ?? [] });
  }
  return objects;
}

export const cabinetPositionLimit = scenePositionLimit;

function inRange(value, min, max) {
  return Number.isFinite(value) && value >= min && value <= max;
}

export const marginEdges = ['top', 'bottom', 'left', 'right'];
export const interiorEdges = [...marginEdges, 'front', 'rear'];
export const cornerNames = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'];
export const jointTypes = ['side', 'panel', 'miter'];
export const railEnds = ['front', 'rear'];

function zeroMargins() {
  return { top: 0, bottom: 0, left: 0, right: 0 };
}

function emptyInterior() {
  return { margins: zeroInteriorMargins(), items: [] };
}

export function zeroInteriorMargins() {
  return { ...zeroMargins(), front: 0, rear: 0 };
}

export function defaultCabinet() {
  return {
    type: 'cabinet',
    dimensions: { width: 60, height: 82, depth: 60 },
    boardThickness: 1.8,
    legHeight: 0,
    floorSides: { left: false, right: false },
    joints: { topLeft: 'side', topRight: 'side', bottomLeft: 'side', bottomRight: 'side' },
    front: {
      thickness: 1.8, margins: zeroMargins(), innerGap: 0, bodyGap: 0,
      direction: 'horizontal', sizes: ['*'], toFloor: false
    },
    top: { type: 'full' },
    bottom: { type: 'full' },
    back: { type: 'overlay', thickness: 1.8, margins: zeroMargins(), toFloor: false },
    interior: emptyInterior(),
    hiddenParts: [],
    position: { x: 0, y: 0, z: 0 },
    rotation: identityRotation(),
    edgeBanding: {}
  };
}

function upgradeCabinet(legacy) {
  function upgradePanel(panel) {
    if (hasFields(panel, ['type']) && panel.type === 'full') return panel;
    if (hasFields(panel, ['type', 'width']) && panel.type === 'rail') {
      return {
        type: 'rail',
        front: { width: panel.width, orientation: 'horizontal' },
        rear: { width: panel.width, orientation: 'horizontal' }
      };
    }
    throw new Error('Nieprawidłowy wieniec w projekcie w wersji 2.');
  }

  if (!hasFields(legacy, ['type', 'dimensions', 'legHeight', 'frontThickness', 'boardThickness', 'top', 'bottom', 'back', 'position'])
    || !['none', 'full', 'hdf'].includes(legacy.back)) {
    throw new Error('Nieprawidłowa szafka w projekcie w wersji 2.');
  }
  const cabinet = defaultCabinet();
  cabinet.dimensions = legacy.dimensions;
  cabinet.boardThickness = legacy.boardThickness;
  cabinet.legHeight = legacy.legHeight;
  cabinet.front.thickness = legacy.frontThickness;
  cabinet.top = upgradePanel(legacy.top);
  cabinet.bottom = upgradePanel(legacy.bottom);
  cabinet.back = legacy.back === 'none' ? { type: 'none' } : {
    type: 'overlay',
    thickness: legacy.back === 'hdf' ? 0.3 : legacy.boardThickness,
    margins: zeroMargins(),
    toFloor: false
  };
  cabinet.position = legacy.position;
  return cabinet;
}

export function cabinetMeasures({ dimensions, legHeight, front, boardThickness, back }) {
  const bodyDepth = dimensions.depth - front.thickness - front.bodyGap;
  const overlay = back.type === 'overlay' ? back.thickness : 0;
  const rear = -dimensions.depth / 2 + overlay;
  const frontInnerZ = dimensions.depth / 2 - front.thickness;
  return {
    bodyDepth: bodyDepth - overlay,
    bodyHeight: dimensions.height - legHeight,
    innerWidth: dimensions.width - 2 * boardThickness,
    rear,
    rearRailZ: rear + (back.type === 'inset' ? back.thickness : 0),
    frontZ: frontInnerZ - front.bodyGap,
    frontInnerZ
  };
}

export function overlayBackBounds(height, legHeight, back) {
  return {
    bottom: back.toFloor ? 0 : legHeight + back.margins.bottom,
    top: height - back.margins.top
  };
}

export function frontBounds(height, legHeight, front) {
  return {
    bottom: (front.toFloor ? 0 : legHeight) + front.margins.bottom,
    top: height - front.margins.top
  };
}

export function cabinetMembers(panel, thickness, { rear, rearRailZ, frontZ }) {
  if (panel.type === 'full') return [{ name: '', rear, front: frontZ, height: thickness }];
  return railEnds.map((end) => {
    const { width, orientation } = panel[end];
    const depth = orientation === 'horizontal' ? width : thickness;
    return {
      name: end === 'front' ? ' — przednia trawersa' : ' — tylna trawersa',
      rear: end === 'front' ? frontZ - depth : rearRailZ,
      front: end === 'front' ? frontZ : rearRailZ + depth,
      height: orientation === 'horizontal' ? thickness : width
    };
  });
}

export function insetOpening(top, bottom, boardThickness) {
  const edgeHeight = (members) => Math.max(boardThickness, members.at(-1).height);
  return { top: edgeHeight(top), bottom: edgeHeight(bottom) };
}

function fitSpans(sizes, available, allowEmpty) {
  let flexible = 0;
  let fixed = 0;
  for (const size of sizes) {
    if (size === '*') flexible++;
    else fixed += size;
  }
  const remaining = available - fixed;
  if (!flexible) return Math.abs(remaining) <= 1e-8 ? sizes : null;
  const share = remaining / flexible;
  if (allowEmpty ? remaining < -1e-8 : share <= 1e-8) return null;
  return sizes.map((size) => size === '*' ? Math.max(0, share) : size);
}

export function parseMillimeterList(value, previous = []) {
  return value.split(',').map((part, index) => {
    const token = part.trim();
    if (token === '*') return token;
    if (!/^\d+(?:\.\d+)?$/.test(token)) return NaN;
    const millimeters = Number(token);
    const stored = previous[index];
    return millimeters === stored * 10 ? stored : millimeters / 10;
  });
}

export function frontPanels({ dimensions, legHeight, front }) {
  const { top, bottom } = frontBounds(dimensions.height, legHeight, front);
  const width = dimensions.width - front.margins.left - front.margins.right;
  const height = top - bottom;
  if (width <= 0 || top <= Math.max(legHeight, bottom)) return null;

  const { direction, sizes, innerGap } = front;
  const horizontal = direction === 'horizontal';
  const available = (horizontal ? width : height) - innerGap * (sizes.length - 1);
  const spans = fitSpans(sizes, available, false);
  if (!spans) return null;

  const left = -dimensions.width / 2 + front.margins.left;
  let offset = 0;
  return spans.map((size) => {
    const center = offset + size / 2;
    offset += size + innerGap;
    return {
      width: horizontal ? size : width,
      height: horizontal ? height : size,
      x: left + (horizontal ? center : width / 2),
      y: horizontal ? bottom + height / 2 : top - center
    };
  });
}

export function interiorBounds(cabinet) {
  const { dimensions, legHeight, boardThickness, top, bottom, interior } = cabinet;
  const measures = cabinetMeasures(cabinet);
  const { margins } = interior;
  const rear = measures.rearRailZ + margins.rear;
  const front = measures.frontZ - margins.front;
  const crownHeight = (crown) => Math.max(0, ...cabinetMembers(crown, boardThickness, measures)
    .filter((member) => member.rear < front && member.front > rear)
    .map((member) => member.height));
  return {
    top: dimensions.height - crownHeight(top) - margins.top,
    bottom: legHeight + crownHeight(bottom) + margins.bottom,
    left: -measures.innerWidth / 2 + margins.left,
    right: measures.innerWidth / 2 - margins.right,
    rear,
    front
  };
}

export function shelfPanels(bounds, item) {
  const { thickness } = item;
  const count = item.mode === 'equal' ? item.count : item.gaps.length - 1;
  const clearance = bounds.top - bounds.bottom - count * thickness;
  const width = shelfWidth(bounds, item.sideClearance);
  if (clearance < -1e-8 || width === null || bounds.front <= bounds.rear) return null;
  const spaces = item.mode === 'equal' ? null : fitSpans(item.gaps, clearance, true);
  if (item.mode === 'manual' && !spaces) return null;

  const gap = Math.max(0, clearance) / (count + 1);
  let y = bounds.bottom;
  return Array.from({ length: count }, (_unused, index) => {
    y += (spaces?.[index] ?? gap) + thickness;
    return {
      width,
      depth: bounds.front - bounds.rear,
      x: (bounds.left + bounds.right) / 2,
      y: y - thickness / 2,
      z: (bounds.rear + bounds.front) / 2
    };
  });
}

function validShelves(item) {
  if (item?.type !== 'shelves' || !inRange(item.thickness, 0.1, 200)
    || !inRange(item.sideClearance, 0, 2000)) return false;
  if (item.mode === 'equal') {
    return hasFields(item, ['type', 'mode', 'count', 'thickness', 'sideClearance'])
      && Number.isInteger(item.count) && inRange(item.count, 1, 20000);
  }
  return item.mode === 'manual' && hasFields(item, ['type', 'mode', 'gaps', 'thickness', 'sideClearance'])
    && Array.isArray(item.gaps) && item.gaps.length >= 2 && item.gaps.length <= 20001
    && Array.from(item.gaps).every((gap) => gap === '*' || inRange(gap, 0, 2000));
}

export function divisionCount(item) {
  if (item.mode === 'equal') return Number.isInteger(item.count) && inRange(item.count, 2, 20000) ? item.count : 0;
  if (item.mode !== 'manual' || !Array.isArray(item.sizes) || !inRange(item.sizes.length, 2, 20000)) return 0;
  return item.sizes.length;
}

export function divisionParts(bounds, item) {
  const count = divisionCount(item);
  if (!count || !validInteriorMargins(item.margins)) return null;
  const { margins } = item;
  const space = {
    left: bounds.left + margins.left, right: bounds.right - margins.right,
    bottom: bounds.bottom + margins.bottom, top: bounds.top - margins.top,
    rear: bounds.rear + margins.rear, front: bounds.front - margins.front
  };
  if (space.right <= space.left || space.top <= space.bottom || space.front <= space.rear) return null;
  const axis = {
    horizontal: { start: 'left', end: 'right', sign: 1 },
    vertical: { start: 'top', end: 'bottom', sign: -1 },
    depth: { start: 'front', end: 'rear', sign: -1 }
  }[item.axis];
  if (!axis || !['horizontal', 'vertical', 'depth'].includes(item.axis)) return null;
  const { start, end, sign } = axis;
  const length = Math.abs(space[end] - space[start]);
  const spans = item.mode === 'equal' ? Array(count).fill(length / count) : fitSpans(item.sizes, length, false);
  if (!spans?.every((span) => span > 1e-8)) return null;
  let offset = space[start];
  return spans.map((span, index) => {
    const next = index === spans.length - 1 ? space[end] : offset + span * sign;
    const part = { ...space, [start]: offset, [end]: next };
    offset = next;
    return part;
  });
}

function validInteriorMargins(margins) {
  return hasFields(margins, interiorEdges) && Object.values(margins).every((value) => inRange(value, 0, 2000));
}

function validHiddenParts(parts) {
  return Array.isArray(parts) && Array.from(parts).every((key) =>
    typeof key === 'string' && /^[a-z0-9]+(?:\/[a-z0-9]+)*$/.test(key))
    && new Set(parts).size === parts.length;
}

export function equipmentAt(cabinet, path) {
  let bounds = interiorBounds(cabinet);
  let [item] = cabinet.interior.items;
  for (const index of path) {
    bounds = divisionParts(bounds, item)[index];
    [item] = item.cells[index];
  }
  return { item, bounds };
}

export function withEquipment(cabinet, path, updated) {
  function replace(items, depth) {
    if (depth === path.length) return [updated];
    const [item] = items;
    const index = path[depth];
    const cells = item.cells.slice();
    cells[index] = replace(cells[index], depth + 1);
    return [{ ...item, cells }];
  }
  return { ...cabinet, interior: { ...cabinet.interior, items: replace(cabinet.interior.items, 0) } };
}

export function interiorItemsError(items, space) {
  if (!Array.isArray(items) || items.length > 1) return 'W każdej przestrzeni można dodać jeden element wyposażenia.';
  if (!items.length) return '';
  const [item] = items;
  if (item?.type === 'tandem') {
    if (!hasFields(item, ['type', 'height', 'nominalLength', 'thickness']) || !tandemFits(space, item)) {
      return 'Szuflada TANDEM nie mieści się w przestrzeni lub ma nieprawidłowe parametry.';
    }
    return '';
  }
  if (item?.type === 'antaro') {
    if (!hasFields(item, ['type', 'height', 'nominalLength']) || !antaroFits(space, item)) {
      return 'Szuflada TANDEMBOX antaro nie mieści się w przestrzeni lub ma nieprawidłowy wariant.';
    }
    return '';
  }
  if (item?.type === 'shelves') {
    if (!validShelves(item)) return 'Podaj poprawną grubość, luz boczny, liczbę półek albo co najmniej dwa poprawne odstępy.';
    if (shelfWidth(space, item.sideClearance) === null) {
      return 'Dwukrotny luz boczny musi być mniejszy niż dostępna szerokość półki.';
    }
    if (!shelfPanels(space, item)) {
      return 'Półki i odstępy muszą zmieścić się w dostępnej wysokości. Przy podziale ręcznym odstępy muszą ją wypełnić.';
    }
    return '';
  }
  if (item?.type !== 'division' || !hasFields(item, ['type', 'axis', 'mode', 'margins', 'cells',
    item.mode === 'equal' ? 'count' : 'sizes']) || !Array.isArray(item.cells)
    || (item.mode === 'manual' && (!Array.isArray(item.sizes)
      || !Array.from(item.sizes).every((size) => size === '*' || inRange(size, 0.001, 2000))))) {
    return 'Podaj poprawny podział wyposażenia.';
  }
  const parts = divisionParts(space, item);
  if (!parts || parts.length !== item.cells.length) {
    return 'Po odjęciu marginesów części muszą mieć dodatnie wymiary, a ich rozmiary muszą wypełnić przestrzeń podziału.';
  }
  for (const [index, part] of parts.entries()) {
    const error = interiorItemsError(item.cells[index], part);
    if (error) return 'Część ' + (index + 1) + '. ' + error;
  }
  return '';
}

function validMargins(value) {
  return hasFields(value, marginEdges) && Object.values(value).every((margin) => inRange(margin, 0, 2000));
}

function validPanel(panel) {
  if (panel?.type === 'full') return hasFields(panel, ['type']);
  return panel?.type === 'rail' && hasFields(panel, ['type', ...railEnds])
    && railEnds.every((end) => hasFields(panel[end], ['width', 'orientation'])
      && inRange(panel[end].width, 0.1, 2000)
      && ['horizontal', 'vertical'].includes(panel[end].orientation));
}

export function cabinetIssue(cabinet) {
  const issue = (section, message) => ({ section, message });
  if (!hasFields(cabinet, Object.keys(defaultCabinet())) || cabinet.type !== 'cabinet') {
    return issue('dimensions', 'Szafka zawiera nieprawidłowe dane.');
  }

  const { dimensions, legHeight, front, boardThickness, top, bottom, back, position, joints, floorSides, interior } = cabinet;
  if (!validHiddenParts(cabinet.hiddenParts)) return issue('dimensions', 'Szafka ma nieprawidłową listę ukrytych części.');
  if (!hasFields(dimensions, ['width', 'height', 'depth'])
    || !Object.values(dimensions).every((value) => inRange(value, 1, 2000))
    || !inRange(boardThickness, 0.1, 200)) {
    return issue('dimensions', 'Podaj poprawne wymiary szafki i grubość płyty.');
  }
  if (!inRange(legHeight, 0, 2000) || (legHeight > 0 && legHeight < 0.1)) {
    return issue('legs', 'Podaj poprawną wysokość nóżek.');
  }
  if (!validEdgeBanding(cabinet.edgeBanding)) return issue('dimensions', 'Nieprawidłowe oklejanie płyt.');
  if (!validScenePosition(position) || !validRotation(cabinet.rotation)) {
    return issue('dimensions', 'Położenie szafki jest poza zakresem sceny.');
  }
  if (!hasFields(joints, cornerNames) || !Object.values(joints).every((joint) => jointTypes.includes(joint))) {
    return issue('layout', 'Wybierz prawidłowe połączenia narożników.');
  }
  if (!hasFields(floorSides, ['left', 'right']) || ['left', 'right'].some((side) =>
    typeof floorSides[side] !== 'boolean'
    || (floorSides[side] && (legHeight === 0 || joints[side === 'left' ? 'bottomLeft' : 'bottomRight'] !== 'side')))) {
    return issue('legs', 'Bok może sięgać podłogi, gdy są nóżki i bok zasłania dolny wieniec.');
  }
  if (!hasFields(front, ['thickness', 'margins', 'innerGap', 'bodyGap', 'direction', 'sizes', 'toFloor'])
    || typeof front.toFloor !== 'boolean' || !inRange(front.thickness, 0.1, 200)
    || !validMargins(front.margins) || !inRange(front.innerGap, 0, 2000)
    || !inRange(front.bodyGap, 0, 2000) || !['horizontal', 'vertical'].includes(front.direction)
    || !Array.isArray(front.sizes) || !front.sizes.length
    || !Array.from(front.sizes).every((span) => span === '*' || inRange(span, 0.001, 2000))) {
    return issue('front', 'Podaj poprawną grubość, marginesy i wymiary części frontu.');
  }
  if (front.toFloor && legHeight === 0) {
    return issue('legs', 'Front do podłogi można przedłużyć w szafce z nóżkami.');
  }
  if (!['none', 'overlay', 'inset'].includes(back?.type)
    || !hasFields(back, back.type === 'overlay' ? ['type', 'thickness', 'margins', 'toFloor']
      : back.type === 'inset' ? ['type', 'thickness'] : ['type'])
    || (back.type !== 'none' && !inRange(back.thickness, 0.1, 200))
    || (back.type === 'overlay' && (!validMargins(back.margins) || typeof back.toFloor !== 'boolean'))) {
    return issue('back', 'Podaj grubość i marginesy pleców.');
  }
  if (back.type === 'overlay' && back.toFloor && legHeight === 0) {
    return issue('legs', 'Plecy do podłogi można przedłużyć w szafce z nóżkami.');
  }
  if (!validPanel(top) || !validPanel(bottom)) return issue('crowns', 'Podaj szerokość i orientację obu trawers.');

  const measures = cabinetMeasures(cabinet);
  const { bodyHeight, innerWidth, bodyDepth } = measures;
  if (innerWidth <= 0) return issue('dimensions', 'Szerokość szafki musi pomieścić obie płyty boczne.');
  if (bodyHeight <= 2 * boardThickness) return issue('legs', 'Wysokość korpusu musi pomieścić wieńce i wnętrze szafki.');
  if (dimensions.depth <= front.thickness + front.bodyGap) {
    return issue('front', 'Grubość frontu i jego odstęp od korpusu muszą pozostawić miejsce na korpus.');
  }
  if (bodyDepth <= 0 || (back.type === 'inset' && back.thickness >= bodyDepth)) {
    return issue('back', 'Plecy i front muszą pozostawić miejsce wewnątrz korpusu.');
  }
  if (!frontPanels(cabinet)) {
    const spans = front.direction === 'horizontal' ? 'Szerokości' : 'Wysokości';
    return issue('front', spans + ' części i odstępy muszą wypełniać dostępne miejsce po odjęciu marginesów.');
  }
  if (back.type === 'overlay') {
    const bounds = overlayBackBounds(dimensions.height, legHeight, back);
    if (bounds.top <= Math.max(legHeight, bounds.bottom)
      || back.margins.left + back.margins.right >= dimensions.width) {
      return issue('back', 'Po odjęciu marginesów plecy muszą mieć dodatnią wysokość i szerokość.');
    }
  }

  const uppers = cabinetMembers(top, boardThickness, measures);
  const lowers = cabinetMembers(bottom, boardThickness, measures);
  if (back.type === 'inset') {
    const opening = insetOpening(uppers, lowers, boardThickness);
    if (opening.top + opening.bottom >= bodyHeight) {
      return issue('back', 'Między wieńcami musi zostać miejsce na plecy wewnętrzne.');
    }
  }
  for (const members of [uppers, lowers]) {
    const [forward, rearward] = members;
    if (rearward && forward.rear <= rearward.front) {
      return issue('crowns', back.type === 'inset'
        ? 'Po odsunięciu tylnej trawersy o grubość pleców musi zostać miejsce między trawersami.'
        : 'Między przednią i tylną trawersą musi zostać miejsce.');
    }
  }
  for (const upper of uppers) {
    for (const lower of lowers) {
      if (Math.max(upper.rear, lower.rear) >= Math.min(upper.front, lower.front)) continue;
      if (upper.height + lower.height >= bodyHeight) {
        return issue('crowns', 'Górny i dolny wieniec muszą pozostawić miejsce wewnątrz korpusu.');
      }
    }
  }
  if (!hasFields(interior, ['margins', 'items']) || !validInteriorMargins(interior.margins)
    || !Array.isArray(interior.items)) {
    return issue('interior', 'Podaj poprawne marginesy i wyposażenie wnętrza.');
  }
  if (interior.items.length || Object.values(interior.margins).some((value) => value > 0)) {
    const space = interiorBounds(cabinet);
    if (space.right <= space.left || space.top <= space.bottom || space.front <= space.rear) {
      return issue('interior', 'Po odjęciu marginesów musi zostać miejsce na wyposażenie wnętrza.');
    }
    const error = interiorItemsError(interior.items, space);
    if (error) return issue('interior', error);
  }
  return null;
}
