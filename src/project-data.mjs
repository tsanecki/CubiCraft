import { validDimension } from './dimension-data.mjs';
import { bandingFor, validEdgeBanding } from './edge-banding-data.mjs';
import { shelfWidth, upgradeShelfClearance } from './shelf-clearance.mjs';
import { tandemFits } from './tandem.mjs';
import { antaroFits } from './antaro.mjs';
import { basicBoardError, basicShapeError, countertopError, externalObjectError, identityRotation, plinthError, scenePositionLimit, validFittedCuts, validScenePosition, validRotation } from './scene-object-data.mjs';

import { materialIdPattern } from './material-data.mjs';
import { outlineWallId, validRoomOutline } from './room-outline.mjs';
import { isLengthUnit } from './length-units.mjs';
import { decodeProjectLengths } from './project-units.mjs';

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
  if ([30, 31, 32].includes(project.version)) {
    if (!hasFields(project, ['format', 'version', 'unit', 'objects']) || !Array.isArray(project.objects)
      || !isLengthUnit(project.unit)) throw new Error('Nieprawidłowa jednostka długości w pliku CUBI.');
    const objects = decodeProjectLengths(project.objects, project.unit);
    return validateSceneData({ format: project.format, version: 29, objects }, project.version);
  }
  return validateSceneData(project);
}

function validateSceneData(project, archiveVersion = 0) {
  if (Number.isInteger(project.version) && project.version >= 15 && project.version <= 29) {
    if (!Array.isArray(project.objects)) throw new Error('Nieprawidłowa lista obiektów.');
    // Validate scene metadata separately from the geometry schemas.
    const metadata = [];
    const geometry = project.objects.map(object => {
      const { materials, removedParts, fittedCuts, ...rest } = object ?? {};
      const fields = {};
      if (object && Object.hasOwn(object, 'materials')) {
        if (object.type === 'dimension') throw new Error('Wymiar nie może mieć materiałów.');
        if (!materials || typeof materials !== 'object' || Array.isArray(materials)
          || !validHiddenParts(Object.keys(materials))
          || !Object.values(materials).every(id => typeof id === 'string' && materialIdPattern.test(id))) {
          throw new Error('Nieprawidłowe przypisania materiałów.');
        }
        fields.materials = materials;
      }
      if (object && Object.hasOwn(object, 'removedParts')) {
        if (project.version < 29 || !['room', 'cabinet', 'plinth'].includes(object.type)
          || !validHiddenParts(removedParts) || removedParts.includes('root')) {
          throw new Error('Nieprawidłowa lista usuniętych części w formacie CUBI.');
        }
        fields.removedParts = removedParts;
      }
      if (object && Object.hasOwn(object, 'fittedCuts')) {
        if (archiveVersion < 32 || !['cabinet', 'countertop', 'basicBoard', 'plinth'].includes(object.type)
          || !validFittedCuts(fittedCuts)) throw new Error('Nieprawidłowa obróbka po osadzeniu obiektu.');
        fields.fittedCuts = fittedCuts;
      }
      metadata.push(fields);
      return Object.keys(fields).length ? rest : object;
    });
    const objects = validateGeometry({ ...project, objects: geometry }, archiveVersion >= 31);
    return objects.map((object, i) => ({ ...object, ...metadata[i] }));
  }
  return validateGeometry(project);
}

function validateGeometry(project, allowExternalObjects) {
  if (!Number.isInteger(project.version) || project.version < 1 || project.version > 29) {
    throw new Error('Ta wersja formatu CUBI nie jest obsługiwana.');
  }
  if (!hasFields(project, ['format', 'version', 'objects'])
    || !Array.isArray(project.objects)) {
    throw new Error('Projekt ma nieprawidłową listę obiektów.');
  }
  const objects = [];
  const externalIds = new Set();
  let hasRoom = false;
  for (const object of project.objects) {
    if (allowExternalObjects && object?.type === 'externalObject') {
      const error = externalObjectError(object);
      if (error) throw new Error(error);
      if (externalIds.has(object.assetId)) throw new Error('Projekt zawiera powtórzony identyfikator siatki.');
      externalIds.add(object.assetId);
      objects.push(object);
      continue;
    }
    if (project.version >= 28 && object?.type === 'basicShape') {
      const error = basicShapeError(object);
      if (error) throw new Error(error);
      objects.push(object);
      continue;
    }
    if (project.version >= 26 && object?.type === 'basicBoard') {
      if (project.version < 27 && Object.hasOwn(object, 'machining')) throw new Error('Obróbka płyty wymaga formatu CUBI 27.');
      if (project.version < 28 && Object.hasOwn(object, 'booleanMachining')) throw new Error('Obróbka boolowska wymaga formatu CUBI 28.');
      const error = basicBoardError(object);
      if (error) throw new Error(error);
      objects.push(object);
      continue;
    }
    if (project.version >= 23 && object?.type === 'plinth') {
      const error = plinthError(object);
      if (error) throw new Error(error);
      objects.push(object);
      continue;
    }
    if (project.version >= 17 && object?.type === 'dimension') {
      if (!validDimension(object) || (project.version < 18 && Object.hasOwn(object, 'style'))
        || (project.version < 19 && (Object.hasOwn(object, 'offsetCm') || object.style?.extension))
        || (project.version < 20 && object.style && Object.hasOwn(object.style, 'showUnit'))
        || (project.version < 21 && Object.hasOwn(object, 'labelOverride'))) {
        throw new Error('Nieprawidłowe dane wymiaru.');
      }
      objects.push(object);
      continue;
    }
    if (project.version >= 2 && object?.type === 'cabinet') {
      if (project.version < 24 && Object.hasOwn(object, 'legInsets')) {
        throw new Error('Odsunięcia nóżek wymagają formatu CUBI 24.');
      }
      if (project.version < 22 && object.front && Object.hasOwn(object.front, 'division')) {
        throw new Error('Podział frontu wymaga formatu CUBI 22.');
      }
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
      let countertop = project.version < 13 ? { ...object, edgeBanding: {} } : object;
      if (project.version < 16) {
        if (!hasFields(countertop.dimensions, ['length', 'depth', 'thickness', 'frontRadius'])) {
          throw new Error('Nieprawidłowe wymiary blatu w starszym projekcie.');
        }
        const { frontRadius, ...dimensions } = countertop.dimensions;
        countertop = { ...countertop, dimensions: { ...dimensions, topRadius: frontRadius, bottomRadius: frontRadius } };
      }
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
    const polygon = object && Object.hasOwn(object, 'outline');
    if (polygon && project.version >= 25) roomFields.push('outline');
    if (!hasFields(object, roomFields) || object.type !== 'room') {
      throw new Error('Projekt zawiera nieobsługiwany obiekt.');
    }
    const { dimensions, hiddenWalls, outline } = object;
    if (polygon && !validRoomOutline(outline)) {
      throw new Error('Nieprawidłowy obrys pomieszczenia.');
    }
    const dimensionNames = polygon ? ['height', 'wallThickness', 'floorThickness'] : Object.keys(dimensionRanges);
    if (!hasFields(dimensions, dimensionNames)) {
      throw new Error('Brakuje wymaganych wymiarów pomieszczenia lub podano nieznane pola.');
    }
    for (const name of dimensionNames) {
      const [min, max] = dimensionRanges[name];
      if (!Number.isFinite(dimensions[name]) || dimensions[name] < min || dimensions[name] > max) {
        throw new Error('Wymiar pomieszczenia jest poza dozwolonym zakresem.');
      }
    }
    const allowedWalls = polygon ? new Set(outline.map((_, index) => outlineWallId(index))) : wallIds;
    if (!Array.isArray(hiddenWalls) || hiddenWalls.length > allowedWalls.size
      || !Array.from(hiddenWalls).every((id) => allowedWalls.has(id))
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

// Model lengths are stored in centimetres (0.2 cm = 2 mm).
export const defaultFrontGap = 0.2;

export function defaultCabinet() {
  return {
    type: 'cabinet',
    dimensions: { width: 60, height: 82, depth: 60 },
    boardThickness: 1.8,
    legHeight: 0,
    floorSides: { left: false, right: false },
    joints: { topLeft: 'side', topRight: 'side', bottomLeft: 'side', bottomRight: 'side' },
    front: {
      thickness: 1.8, margins: zeroMargins(), innerGap: defaultFrontGap, bodyGap: 0,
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

export function cabinetLegLayout(cabinet, measures = cabinetMeasures(cabinet)) {
  const { bodyDepth, innerWidth, rear, frontZ } = measures;
  const radius = Math.min(2.5, innerWidth / 10, bodyDepth / 10);
  // Earlier projects placed the center two radii from either edge.
  const edgeInset = cabinet.legHeight > 0 ? radius : 5;
  const insets = cabinet.legInsets ?? { front: edgeInset, rear: edgeInset };
  return {
    radius, insets, bodyDepth, sideX: innerWidth / 2 - 2 * radius,
    rearZ: rear + insets.rear + radius,
    frontZ: frontZ - insets.front - radius
  };
}

export function overlayBackBounds(height, legHeight, back) {
  return {
    bottom: back.toFloor ? 0 : legHeight + back.margins.bottom,
    top: height - back.margins.top
  };
}

export function frontBounds(height, legHeight, front) {
  const margins = front.division?.margins ?? front.margins;
  return {
    bottom: (front.toFloor ? 0 : legHeight) + margins.bottom,
    top: height - margins.top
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

export function frontDivision(front) {
  return front.division ?? {
    type: 'frontDivision', id: 'root', direction: front.direction,
    sizes: front.sizes, gap: front.innerGap, margins: front.margins,
    cells: front.sizes.map((_, index) => ({ type: 'front', id: String(index) }))
  };
}

export function frontLayout({ dimensions, legHeight, front }) {
  const ids = new Set();
  function claim(id) {
    if (typeof id !== 'string' || !/^[a-z0-9]{1,32}$/.test(id) || ids.has(id)) return false;
    ids.add(id);
    return true;
  }

  function layout(division, bounds) {
    if (!hasFields(division, ['type', 'id', 'direction', 'sizes', 'gap', 'margins', 'cells'])
      || division.type !== 'frontDivision' || !claim(division.id)
      || !['horizontal', 'vertical'].includes(division.direction)
      || !inRange(division.gap, 0, 2000) || !validMargins(division.margins, -2000)
      || !Array.isArray(division.sizes) || !division.sizes.length
      || !Array.from(division.sizes).every(span => span === '*' || (Number.isFinite(span) && span >= 0.001))
      || !Array.isArray(division.cells) || division.cells.length !== division.sizes.length) return null;
    const left = bounds.left + division.margins.left;
    const right = bounds.right - division.margins.right;
    const top = bounds.top - division.margins.top;
    const bottom = bounds.bottom + division.margins.bottom;
    if (right <= left || top <= bottom) return null;
    const horizontal = division.direction === 'horizontal';
    const length = horizontal ? right - left : top - bottom;
    const spans = fitSpans(division.sizes, length - division.gap * (division.sizes.length - 1), false);
    if (!spans) return null;
    let offset = horizontal ? left : top;
    const cells = [];
    for (const [index, span] of spans.entries()) {
      const cell = division.cells[index];
      const space = horizontal ? { left: offset, right: offset + span, top, bottom }
        : { left, right, top: offset, bottom: offset - span };
      offset += (horizontal ? 1 : -1) * (span + division.gap);
      if (cell === null) {
        cells.push(null);
      } else if (hasFields(cell, ['type', 'id']) && cell.type === 'front') {
        if (!claim(cell.id)) return null;
        cells.push({ ...cell, width: space.right - space.left, height: space.top - space.bottom,
          x: (space.left + space.right) / 2, y: (space.top + space.bottom) / 2 });
      } else {
        const nested = layout(cell, space);
        if (!nested) return null;
        cells.push(nested);
      }
    }
    return { type: division.type, id: division.id, cells };
  }

  return layout(frontDivision(front), {
    left: -dimensions.width / 2, right: dimensions.width / 2,
    top: dimensions.height, bottom: front.toFloor ? 0 : legHeight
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

function validMargins(value, min = 0) {
  return hasFields(value, marginEdges) && Object.values(value).every((margin) => inRange(margin, min, 2000));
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
  const fields = Object.keys(defaultCabinet());
  const hasLegInsets = cabinet != null && Object.hasOwn(cabinet, 'legInsets');
  if (hasLegInsets) fields.push('legInsets');
  if (!hasFields(cabinet, fields) || cabinet.type !== 'cabinet') {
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
  if (hasLegInsets && (!hasFields(cabinet.legInsets, ['front', 'rear'])
    || !Object.values(cabinet.legInsets).every(inset => inRange(inset, 0, 2000)))) {
    return issue('legs', 'Podaj poprawne odległości nóżek od krawędzi korpusu.');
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
  const dividedFront = front && Object.hasOwn(front, 'division');
  const frontFields = ['thickness', 'bodyGap', 'toFloor'];
  const layoutFields = dividedFront ? ['division'] : ['margins', 'innerGap', 'direction', 'sizes'];
  if (!hasFields(front, [...frontFields, ...layoutFields])
    || typeof front.toFloor !== 'boolean' || !inRange(front.thickness, 0.1, 200)
    || !inRange(front.bodyGap, 0, 2000)
    || (dividedFront ? !front.division
      : !validMargins(front.margins) || !Array.isArray(front.sizes)
        || !Array.from(front.sizes).every(span => span === '*' || inRange(span, 0.001, 2000)))) {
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
  if (legHeight > 0 && hasLegInsets) {
    const legs = cabinetLegLayout(cabinet, measures);
    if (legs.frontZ - legs.rearZ < 2 * legs.radius - 1e-8) {
      return issue('legs', 'Zmniejsz odległości nóżek od przodu lub tyłu, aby oba rzędy zmieściły się pod korpusem.');
    }
  }
  if ((!dividedFront && dimensions.height - front.margins.top <= legHeight) || !frontLayout(cabinet)) {
    return issue('front', 'Części każdego podziału i odstępy muszą wypełniać obszar po uwzględnieniu marginesów.');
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
