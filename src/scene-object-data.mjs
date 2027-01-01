import { defaultBanding, validEdgeBanding } from './edge-banding-data.mjs';
import { validGrainRotation } from './board-grain.mjs';
import { boardMachining } from './board-machining.mjs';
import { externalAssetId } from './external-mesh-data.mjs';

// Scene units are centimetres; rotations are unit quaternions.
export const scenePositionLimit = 10000;
export const minExternalObjectSize = 0.01;
export const maxPlinthSegment = 280;
export const identityRotation = () => ({ x: 0, y: 0, z: 0, w: 1 });

export function validObjectDisplayName(name) {
  return typeof name === 'string' && Boolean(name.trim()) && name.length <= 255 && !/[\x00-\x1f\x7f]/.test(name);
}

function hasFields(value, fields) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === fields.length
    && fields.every(field => Object.hasOwn(value, field));
}

const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;

export function validScenePosition(position) {
  return hasFields(position, ['x', 'y', 'z'])
    && ['x', 'z'].every(axis => inRange(position[axis], -scenePositionLimit, scenePositionLimit))
    && inRange(position.y, 0, scenePositionLimit);
}

export function validRotation(rotation) {
  return hasFields(rotation, ['x', 'y', 'z', 'w'])
    && Object.values(rotation).every(Number.isFinite)
    && Math.abs(Math.hypot(rotation.x, rotation.y, rotation.z, rotation.w) - 1) <= 1e-6;
}

export function defaultCountertop() {
  return {
    type: 'countertop',
    dimensions: { length: 60, depth: 60, thickness: 3.8, topRadius: 0, bottomRadius: 0 },
    position: { x: 0, y: 0, z: 0 },
    rotation: identityRotation(),
    hiddenParts: [],
    edgeBanding: { board: defaultBanding({ type: 'countertop' }, 'board') }
  };
}

export function defaultBasicBoard() {
  return {
    type: 'basicBoard',
    dimensions: { length: 60, width: 60, thickness: 1.8 },
    position: { x: 0, y: 0, z: 0 },
    rotation: identityRotation(),
    hiddenParts: [],
    edgeBanding: {}
  };
}

export const basicShapeNames = {
  box: 'Prostopadłościan', sphere: 'Kula', cylinder: 'Walec', cone: 'Stożek'
};

export const basicShapeDimensions = {
  box: { length: 30, width: 30, height: 30 },
  sphere: { diameter: 30 },
  cylinder: { diameter: 30, height: 30 },
  cone: { diameter: 30, height: 30 }
};

export function defaultBasicShape() {
  return {
    type: 'basicShape', shape: 'box', dimensions: { ...basicShapeDimensions.box },
    position: { x: 0, y: 0, z: 0 }, rotation: identityRotation(), hiddenParts: []
  };
}

function validShapeDimensions(shape, dimensions) {
  return Object.hasOwn(basicShapeDimensions, shape)
    && hasFields(dimensions, Object.keys(basicShapeDimensions[shape]))
    && Object.values(dimensions).every(value => inRange(value, 0.1, 2000));
}

export function basicShapeError(data) {
  if (!hasFields(data, Object.keys(defaultBasicShape())) || data.type !== 'basicShape'
    || !validShapeDimensions(data.shape, data.dimensions)
    || !validScenePosition(data.position) || !validRotation(data.rotation) || !validHiddenParts(data.hiddenParts)) {
    return 'Nieprawidłowe wymiary, położenie lub obrót kształtu podstawowego.';
  }
  return '';
}

export function externalObjectError(data) {
  if (!hasFields(data, ['type', 'assetId', 'name', 'size', 'position', 'rotation', 'hiddenParts'])
    || data.type !== 'externalObject' || typeof data.assetId !== 'string' || !externalAssetId.test(data.assetId)
    || typeof data.name !== 'string' || !data.name.trim() || data.name.length > 255 || /[\x00-\x1f\x7f]/.test(data.name)
    || !inRange(data.size, minExternalObjectSize, scenePositionLimit)
    || !validScenePosition(data.position) || !validRotation(data.rotation) || !validHiddenParts(data.hiddenParts)) {
    return 'Nieprawidłowa nazwa, skala lub położenie importowanego obiektu.';
  }
  return '';
}

export function validFittedCuts(operations, targeted = false) {
  return Array.isArray(operations) && Array.from(operations).every(operation => {
    const fields = ['label', 'position', 'rotation', 'tool'];
    if (targeted && Object.hasOwn(operation ?? {}, 'boardKeys')) {
      if (!validHiddenParts(operation.boardKeys) || !operation.boardKeys.length) return false;
      fields.push('boardKeys');
      if (Object.hasOwn(operation, 'removeLooseFragments')) {
        if (typeof operation.removeLooseFragments !== 'boolean') return false;
        fields.push('removeLooseFragments');
      }
    }
    if (!hasFields(operation, fields)
      || typeof operation.label !== 'string' || !operation.label.trim() || operation.label.length > 255
      || !hasFields(operation.position, ['x', 'y', 'z'])
      || !Object.values(operation.position).every(value => inRange(value, -3 * scenePositionLimit, 3 * scenePositionLimit))
      || !validRotation(operation.rotation)) return false;
    const { tool } = operation;
    if (tool?.type === 'basicShape') {
      return hasFields(tool, ['type', 'shape', 'dimensions']) && validShapeDimensions(tool.shape, tool.dimensions);
    }
    return tool?.type === 'externalObject' && hasFields(tool, ['type', 'assetId', 'size'])
      && typeof tool.assetId === 'string' && externalAssetId.test(tool.assetId)
      && inRange(tool.size, minExternalObjectSize, scenePositionLimit);
  });
}

function validBasicBoardDimensions(d) {
  return hasFields(d, ['length', 'width', 'thickness']) && inRange(d.length, 1, 2000)
    && inRange(d.width, 1, 2000) && inRange(d.thickness, 0.1, 200);
}

function machiningError(dimensions, machining) {
  try { return boardMachining(dimensions, machining).error ?? ''; }
  catch { return 'Nie udało się obliczyć obróbek. Sprawdź kształt i położenie wycięć.'; }
}

function validBooleanMachining(operations, budget) {
  return Array.isArray(operations) && Array.from(operations).every(operation => {
    if (--budget.remaining < 0 || !hasFields(operation, ['mode', 'label', 'position', 'rotation', 'tool'])
      || !['subtract', 'intersect'].includes(operation.mode)
      || typeof operation.label !== 'string' || !operation.label.trim() || operation.label.length > 100
      || !hasFields(operation.position, ['x', 'y', 'z'])
      || !Object.values(operation.position).every(value => inRange(value, -3 * scenePositionLimit, 3 * scenePositionLimit))
      || !validRotation(operation.rotation)) return false;
    const { tool } = operation;
    if (tool?.type === 'basicShape') {
      return hasFields(tool, ['type', 'shape', 'dimensions']) && validShapeDimensions(tool.shape, tool.dimensions);
    }
    if (tool?.type !== 'basicBoard' || !validBasicBoardDimensions(tool.dimensions)) return false;
    const fields = ['type', 'dimensions'];
    if (Object.hasOwn(tool, 'machining')) fields.push('machining');
    if (Object.hasOwn(tool, 'booleanMachining')) fields.push('booleanMachining');
    return hasFields(tool, fields)
      && (!Object.hasOwn(tool, 'machining') || !machiningError(tool.dimensions, tool.machining))
      && (!Object.hasOwn(tool, 'booleanMachining') || validBooleanMachining(tool.booleanMachining, budget));
  });
}

export function validBoardBooleanOperations(operations) {
  return validBooleanMachining(operations, { remaining: 100 });
}

export function boardOperationsError(data) {
  if (Object.hasOwn(data, 'machining')) {
    const error = machiningError(data.dimensions, data.machining);
    if (error) return error;
  }
  if (Object.hasOwn(data, 'booleanMachining') && !validBoardBooleanOperations(data.booleanMachining)) {
    return 'Nieprawidłowe dane obróbki boolowskiej lub przekroczony limit 100 operacji wraz z obróbkami narzędzi.';
  }
  return '';
}

export function basicBoardError(data) {
  const fields = Object.keys(defaultBasicBoard());
  if (data && Object.hasOwn(data, 'rotatedGrain') && validGrainRotation(data)) fields.push('rotatedGrain');
  const machined = data && Object.hasOwn(data, 'machining');
  if (machined) fields.push('machining');
  const boolean = data && Object.hasOwn(data, 'booleanMachining');
  if (boolean) fields.push('booleanMachining');
  if (!hasFields(data, fields) || data.type !== 'basicBoard') {
    return 'Nieprawidłowe dane płyty podstawowej.';
  }
  const { dimensions: d } = data;
  if (!validBasicBoardDimensions(d)) {
    return 'Podaj poprawne wymiary płyty.';
  }
  if (!validScenePosition(data.position) || !validRotation(data.rotation)) return 'Nieprawidłowe położenie lub obrót płyty.';
  if (!validEdgeBanding(data.edgeBanding) || !validHiddenParts(data.hiddenParts)) return 'Nieprawidłowe dane części płyty.';
  return boardOperationsError(data);
}

export function radiusError({ depth, thickness, topRadius, bottomRadius }) {
  if (![topRadius, bottomRadius].every(r => inRange(r, 0, depth))) {
    return 'Każdy promień musi mieścić się między zerem a głębokością blatu.';
  }
  // Accept touching arcs even when conversion from mm introduces roundoff.
  if (topRadius + bottomRadius > thickness + Number.EPSILON * thickness * 2) {
    return 'Suma promieni nie może przekraczać grubości blatu.';
  }
  return '';
}

export function countertopError(data) {
  const fields = Object.keys(defaultCountertop());
  if (data && Object.hasOwn(data, 'rotatedGrain') && validGrainRotation(data)) fields.push('rotatedGrain');
  if (!hasFields(data, fields) || data.type !== 'countertop') {
    return 'Nieprawidłowe dane blatu.';
  }
  const d = data.dimensions;
  if (!hasFields(d, ['length', 'depth', 'thickness', 'topRadius', 'bottomRadius'])
    || !inRange(d.length, 1, 2000) || !inRange(d.depth, 1, 2000)
    || !inRange(d.thickness, 0.1, 200)) return 'Podaj poprawne wymiary blatu.';
  const error = radiusError(d);
  if (error) return error;
  if (!validEdgeBanding(data.edgeBanding)) return 'Nieprawidłowe oklejanie blatu.';
  if (!validScenePosition(data.position) || !validRotation(data.rotation)) {
    return 'Nieprawidłowe położenie lub obrót blatu.';
  }
  if (!validHiddenParts(data.hiddenParts)) return 'Nieprawidłowe ukryte części blatu.';
  return '';
}

export function validHiddenParts(parts) {
  return Array.isArray(parts) && Array.from(parts).every(key =>
    typeof key === 'string' && /^[a-z0-9]+(?:\/[a-z0-9]+)*$/.test(key))
    && new Set(parts).size === parts.length;
}

export function plinthError(data) {
  const fields = ['type', 'dimensions', 'segments', 'position', 'rotation', 'hiddenParts', 'edgeBanding'];
  if (data && Object.hasOwn(data, 'rotatedGrain') && validGrainRotation(data)) fields.push('rotatedGrain');
  if (!hasFields(data, fields) || data.type !== 'plinth') return 'Nieprawidłowe dane cokołu.';
  const { dimensions, segments } = data;
  if (!hasFields(dimensions, ['length', 'height', 'depth']) || !inRange(dimensions.height, 0.1, 2000)
    || !inRange(dimensions.depth, 0.1, 200) || !Number.isFinite(dimensions.length) || dimensions.length <= 0
    || !Array.isArray(segments) || !segments.length
    || !Array.from(segments).every(length => Number.isFinite(length) && length > 0 && length <= maxPlinthSegment)
    || Math.abs(dimensions.length - segments.reduce((sum, length) => sum + length, 0)) > 1e-7) {
    return 'Nieprawidłowe wymiary lub długości odcinków cokołu.';
  }
  if (!validScenePosition(data.position) || !validRotation(data.rotation)) return 'Nieprawidłowe położenie lub obrót cokołu.';
  if (!validEdgeBanding(data.edgeBanding) || !validHiddenParts(data.hiddenParts)) return 'Nieprawidłowe dane części cokołu.';
  return '';
}
