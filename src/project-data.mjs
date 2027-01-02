import { isAutomaticDrawer } from './drawer-nominal-length.mjs';
import { cornerSystemFit, cornerSystemRemovedPartsError } from './corner-system.mjs';
import { builtInError, withOpenRear, withCabinetFronts, builtInObjects } from './built-in-object.mjs';
import { operationError, hasEdgeMachining } from './board-machining.mjs';
import { validDimension } from './dimension-data.mjs';
import { bandingFor, validEdgeBanding } from './edge-banding-data.mjs';
import { validGrainRotation } from './board-grain.mjs';
import { shelfWidth, upgradeShelfClearance } from './shelf-clearance.mjs';
import { tandemFits } from './tandem.mjs';
import { moventoFits } from './movento.mjs';
import { antaroFits } from './antaro.mjs';
import { ballBearingCutSizes } from './ball-bearing-drawer.mjs';
import { basicBoardError, validBoardBooleanOperations, basicShapeError, countertopError, externalObjectError, identityRotation, plinthError, scenePositionLimit, validFittedCuts, validObjectDisplayName, validScenePosition, validRotation } from './scene-object-data.mjs';

import { materialIdPattern } from './material-data.mjs';
import { outlineWallId, validRoomOutline } from './room-outline.mjs';
import { isLengthUnit } from './length-units.mjs';
import { decodeProjectLengths } from './project-units.mjs';
import { roomOpeningsError } from './wall-openings.mjs';
import { customFrontProfile, hasCustomFront, customFrontDepth, customFrontFits } from './custom-fronts.mjs';
import { lightError, validAmbient } from './light-data.mjs';
import { validFrontHinge, cornerOpening, automaticPostPosition } from './corner-opening.mjs';

export const frontOpeningDirections = new Map([
  ['', 'Brak oznaczenia'], ['left', 'Front lewy'], ['right', 'Front prawy'],
  ['up', 'Klapa w górę'], ['down', 'Klapa w dół'], ['fixed', 'Front stały'],
  ['pullout', 'Front wyciągany']
]);

export function hasFrontOpeningDirections(boards) {
  return Object.values(boards ?? {}).some(board => board && Object.hasOwn(board, 'opening'));
}

const wallIds = new Set(['north', 'east', 'south', 'west']);
const groupableTypes = new Set(['cabinet', 'countertop', 'plinth', 'basicBoard', 'basicShape', 'externalObject', 'light', 'group']);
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
  if ([30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68, 69].includes(project.version)) {
    if (!hasFields(project, ['format', 'version', 'unit', 'objects']) || !Array.isArray(project.objects)
      || !isLengthUnit(project.unit)) throw new Error('Nieprawidłowa jednostka długości w pliku CUBI.');
    const objects = decodeProjectLengths(project.objects, project.unit);
    if (project.version >= 40) {
      const grouped = new Set();
      objects.forEach((object, index) => {
        if (object?.type !== 'group') return;
        if (!hasFields(object, ['type', 'name', 'visible', 'members'])
          || typeof object.name !== 'string' || !object.name.trim() || object.name.length > 255
          || typeof object.visible !== 'boolean' || !Array.isArray(object.members) || !object.members.length) {
          throw new Error('Nieprawidłowa grupa obiektów w pliku CUBI.');
        }
        for (const member of object.members) {
          if (!Number.isInteger(member) || member < 0 || member >= index
            || !groupableTypes.has(objects[member]?.type) || grouped.has(member)) {
            throw new Error('Nieprawidłowa lista obiektów grupy w pliku CUBI.');
          }
          grouped.add(member);
        }
      });
      const validated = validateSceneData({ format: project.format, version: 29,
        objects: objects.filter(object => object?.type !== 'group') }, project.version);
      let next = 0;
      return objects.map(object => object?.type === 'group' ? object : validated[next++]);
    }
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
      const { materials, removedParts, fittedCuts, displayName, wallOpenings, ...rest } = object ?? {};
      const fields = {};
      if (object && Object.hasOwn(object, 'displayName')) {
        if (archiveVersion < 41 || (!groupableTypes.has(object.type) && object.type !== 'room')
          || !validObjectDisplayName(displayName)) throw new Error('Nieprawidłowa nazwa obiektu w pliku CUBI.');
        fields.displayName = displayName;
      }
      if (object && Object.hasOwn(object, 'materials')) {
        if (['dimension', 'lighting'].includes(object.type)) throw new Error('Ten wpis nie może mieć materiałów.');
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
          || !validFittedCuts(fittedCuts, archiveVersion >= 44)) throw new Error('Nieprawidłowa obróbka po osadzeniu obiektu.');
        fields.fittedCuts = fittedCuts;
      }
      if (object && Object.hasOwn(object, 'wallOpenings')) {
        if (archiveVersion < 46 || object.type !== 'room') throw new Error('Elementy ścian wymagają pomieszczenia w formacie CUBI 46.');
        fields.wallOpenings = wallOpenings;
      }
      metadata.push(fields);
      return Object.keys(fields).length ? rest : object;
    });
    const objects = validateGeometry({ ...project, objects: geometry }, archiveVersion);
    return objects.map((object, i) => {
      const fields = metadata[i];
      if (Object.hasOwn(fields, 'wallOpenings')) {
        const error = roomOpeningsError(fields.wallOpenings, object.dimensions, object.outline, fields.removedParts);
        if (error) throw new Error(error);
      }
      const cornerError = cornerSystemRemovedPartsError(object, fields.removedParts);
      if (cornerError) throw new Error(cornerError);
      return { ...object, ...fields };
    });
  }
  return validateGeometry(project);
}

function validateGeometry(project, archiveVersion = 0) {
  if (!Number.isInteger(project.version) || project.version < 1 || project.version > 29) {
    throw new Error('Ta wersja formatu CUBI nie jest obsługiwana.');
  }
  if (!hasFields(project, ['format', 'version', 'objects'])
    || !Array.isArray(project.objects)) {
    throw new Error('Projekt ma nieprawidłową listę obiektów.');
  }
  const objects = [];
  const externalIds = new Set();
  let hasRoom = false, hasLighting = false;
  for (const object of project.objects) {
    if (archiveVersion >= 55 && object?.type === 'light') {
      const error = lightError(object);
      if (error) throw new Error(error);
      objects.push(object);
      continue;
    }
    if (archiveVersion >= 55 && object?.type === 'lighting') {
      if (hasLighting || !hasFields(object, ['type', 'ambient']) || !validAmbient(object.ambient)) {
        throw new Error('Nieprawidłowe oświetlenie otoczenia w formacie CUBI.');
      }
      hasLighting = true;
      objects.push(object);
      continue;
    }
    if (archiveVersion < 52 && hasEdgeMachining(object)) throw new Error('Wiercenia czołowe wymagają formatu CUBI 52.');
    if (archiveVersion < 45 && object && Object.hasOwn(object, 'rotatedGrain')) {
      throw new Error('Obrót usłojenia wymaga formatu CUBI 45.');
    }
    if (archiveVersion >= 31 && object?.type === 'externalObject') {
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
        || (project.version < 21 && Object.hasOwn(object, 'labelOverride'))
        || (archiveVersion < 42 && Object.hasOwn(object, 'axis'))
        || (archiveVersion < 43 && Object.hasOwn(object, 'angle'))) {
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
      if (archiveVersion < 33 && Object.hasOwn(cabinet, 'bodyBoards')) {
        throw new Error('Edycja płyt korpusu wymaga formatu CUBI 33.');
      }
      if (archiveVersion < 47 && hasInteriorEquipment(cabinet.interior?.items, item => item.type === 'panel')) {
        throw new Error('Płyta we wnętrzu wymaga formatu CUBI 47.');
      }
      if (archiveVersion === 47 && hasInteriorEquipment(cabinet.interior?.items, item => item.type === 'panel', true)) {
        cabinet = { ...cabinet, interior: { ...cabinet.interior, items: upgradeDividedPanels(cabinet.interior.items) } };
      }
      if (archiveVersion < 49 && hasInteriorEquipment(cabinet.interior?.items, item => item.type === 'ballBearing')) {
        throw new Error('Szuflada na prowadnicach kulkowych wymaga formatu CUBI 49.');
      }
      if (archiveVersion < 50 && hasInteriorEquipment(cabinet.interior?.items,
        item => item.type === 'ballBearing' && Object.hasOwn(item, 'frontWall'))) {
        throw new Error('Opcja przedniej ścianki szuflady kulkowej wymaga formatu CUBI 50.');
      }
      if (archiveVersion < 54 && hasInteriorEquipment(cabinet.interior?.items,
        item => item.type === 'tandem' && Object.hasOwn(item, 'frontWall'))) {
        throw new Error('Opcja przedniej ścianki szuflady TANDEM wymaga formatu CUBI 54.');
      }
      if (archiveVersion < 53 && hasCustomFront(cabinet.front?.division)) {
        throw new Error('Front niestandardowy wymaga formatu CUBI 53.');
      }
      if (archiveVersion < 51 && hasFrontOpeningDirections(cabinet.frontBoards)) {
        throw new Error('Kierunek otwierania frontu wymaga formatu CUBI 51.');
      }
      if (archiveVersion < 34 && Object.hasOwn(cabinet, 'frontBoards')) {
        throw new Error('Edycja pojedynczych frontów wymaga formatu CUBI 34.');
      }
      if (archiveVersion < 35 && cabinet.front?.inset !== undefined) {
        throw new Error('Front wewnętrzny wymaga formatu CUBI 35.');
      }
      if (archiveVersion < 36 && cabinet.back?.type === 'grooved') {
        throw new Error('Plecy nutowane wymagają formatu CUBI 36.');
      }
      if (archiveVersion < 37 && cabinet.back?.type === 'grooved'
        && (Object.hasOwn(cabinet.back, 'rebateDepths') || Object.hasOwn(cabinet.back, 'margins'))) {
        throw new Error('Indywidualne głębokości wybrań i marginesy pleców nutowanych wymagają formatu CUBI 37.');
      }
      if (archiveVersion < 38 && ['top', 'bottom'].some(end =>
        cabinet[end]?.type === 'rail' && railEnds.some(rail => cabinet[end][rail]?.enabled === false))) {
        throw new Error('Wyłączanie trawers wymaga formatu CUBI 38.');
      }
      if (archiveVersion < 39 && cabinet.back?.type === 'grooved' && Object.hasOwn(cabinet.back, 'overlayCrowns')) {
        throw new Error('Skracanie wieńców do nuty wymaga formatu CUBI 39.');
      }
      if (archiveVersion < 68 && hasInteriorEquipment(cabinet.interior?.items, item => item.type === 'cornerSystem')) {
        throw new Error('System narożny wymaga formatu CUBI 68.');
      }
      if (archiveVersion < 69 && Object.values(cabinet.frontBoards ?? {}).some(b => b?.opening === 'pullout')) {
        throw new Error('Front wyciągany wymaga formatu CUBI 69.');
      }
      if (archiveVersion < 67 && cabinet.post?.offset === 'auto') {
        throw new Error('Automatyczne położenie słupka wymaga formatu CUBI 67.');
      }
      if (archiveVersion < 66 && Object.values(cabinet.frontBoards ?? {}).some(b => b?.opening === 'fixed' || Object.hasOwn(b ?? {}, 'hinge'))) {
        throw new Error('Front stały i parametry zawiasu wymagają formatu CUBI 66.');
      }
      if (archiveVersion < 65 && (Object.hasOwn(cabinet, 'post') || Object.hasOwn(cabinet.bodyBoards ?? {}, 'body/post'))) {
        throw new Error('Słupek montażowy wymaga formatu CUBI 65.');
      }
      if (archiveVersion < 64 && hasInteriorEquipment(cabinet.interior?.items, item => item.type === 'antaro' && Object.hasOwn(item, 'internal'))) {
        throw new Error('Wewnętrzna szuflada TANDEMBOX antaro wymaga formatu CUBI 64.');
      }
      if (archiveVersion < 63 && hasInteriorEquipment(cabinet.interior?.items, item => ['ballBearing','tandem','movento'].includes(item.type) && (item.variant==='tray' ? item.thickness===36 : Object.hasOwn(item,'innerFront')))) {
        throw new Error('Szuflada wewnętrzna lub tacka 36 mm wymaga formatu CUBI 63.');
      }
      if (archiveVersion < 62 && hasInteriorEquipment(cabinet.interior?.items, item => item.type === 'movento' && item.variant === 'drawer')) {
        throw new Error('Szuflada skrzynkowa MOVENTO wymaga formatu CUBI 62.');
      }
      if (archiveVersion < 61 && hasInteriorEquipment(cabinet.interior?.items, item => item.type === 'movento')) {
        throw new Error('Szuflada MOVENTO wymaga formatu CUBI 61.');
      }
      if (archiveVersion < 60 && hasInteriorEquipment(cabinet.interior?.items, item => item.type === 'tandem' && Object.hasOwn(item, 'innerFront'))) {
        throw new Error('Front wewnętrzny tacki wymaga formatu CUBI 60.');
      }
      if (archiveVersion < 59 && hasInteriorEquipment(cabinet.interior?.items, item => item.type === 'tandem' && Object.hasOwn(item, 'variant'))) {
        throw new Error('Wariant szuflady TANDEM wymaga formatu CUBI 59.');
      }
      if (archiveVersion < 58 && hasInteriorEquipment(cabinet.interior?.items, isAutomaticDrawer)) {
        throw new Error('Automatyczna długość prowadnicy wymaga formatu CUBI 58.');
      }
      const issue = cabinetIssue(cabinet);
      if (issue) throw new Error(issue.message);
      for (const item of builtInObjects(cabinet)) {
        if (archiveVersion < 57 && Object.hasOwn(item, 'mountingDimensions')) throw new Error('Wymiary montażowe wymagają formatu CUBI 57.');
        if (archiveVersion < 56 || Object.hasOwn(item, 'meshData')) throw new Error('Obiekt do zabudowy wymaga formatu CUBI 56 i osobnej siatki.');
        if (externalIds.has(item.assetId)) throw new Error('Projekt zawiera powtórzony identyfikator siatki.');
        externalIds.add(item.assetId);
      }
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
    back: { type: 'overlay', thickness: 0.3, margins: zeroMargins(), toFloor: false },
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

export function bodyBoardThickness(cabinet, key) {
  return cabinet.bodyBoards?.[key]?.thickness ?? (key === 'body/back' ? cabinet.back.thickness : cabinet.boardThickness);
}

export function cabinetMeasures(cabinet) {
  const { dimensions, legHeight, front, back } = cabinet;
  const leftThickness = bodyBoardThickness(cabinet, 'body/left');
  const rightThickness = bodyBoardThickness(cabinet, 'body/right');
  const backThickness = bodyBoardThickness(cabinet, 'body/back');
  const overlay = back.type === 'overlay' ? backThickness : 0;
  const rear = -dimensions.depth / 2 + overlay;
  const backRearZ = rear - overlay + (back.type === 'grooved' ? back.grooveDepth : 0);
  const backFrontZ = back.type === 'inset' || back.type === 'grooved' ? backRearZ + backThickness : rear;
  const outerFrontZ = dimensions.depth / 2;
  const frontInnerZ = outerFrontZ - front.thickness;
  const setbackZ = outerFrontZ - Math.max(insetFrontThickness(cabinet), customFrontDepth(front.division)) - front.bodyGap;
  const frontZ = front.inset ? outerFrontZ : setbackZ;
  return {
    bodyDepth: frontZ - rear,
    bodyHeight: dimensions.height - legHeight,
    innerWidth: dimensions.width - leftThickness - rightThickness,
    innerX: (leftThickness - rightThickness) / 2,
    leftThickness, rightThickness, backThickness,
    rear, backRearZ, backFrontZ,
    rearRailZ: back.type === 'inset' ? backFrontZ : rear,
    frontZ, frontInnerZ, setbackZ
  };
}

function insetFrontThickness(cabinet) {
  const { front, frontBoards } = cabinet;
  if (!front.inset || !frontBoards) return front.thickness;
  function thickness(cell) {
    if (!cell) return front.thickness;
    if (cell.type === 'front') return frontBoards['fronts/' + cell.id]?.thickness ?? front.thickness;
    if (cell.type === 'customFront') return customFrontProfile(cell.profile)?.depth ?? front.thickness;
    return cell?.cells?.reduce((max, child) => Math.max(max, thickness(child)), front.thickness) ?? front.thickness;
  }
  return thickness(frontLayout(cabinet));
}

export function cabinetLegLayout(cabinet, measures = cabinetMeasures(cabinet)) {
  const { innerWidth, rear } = measures;
  const frontZ = cabinet.front.inset?.overlayBottom ? measures.setbackZ : measures.frontZ;
  const bodyDepth = frontZ - rear;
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

export function frontOpening(cabinet) {
  const { dimensions: { width, height }, legHeight, front } = cabinet;
  const { inset } = front;
  const crownHeight = end => {
    const key = 'body/' + end;
    const panel = cabinet[end];
    if (panel.type === 'full') return bodyBoardThickness(cabinet, key);
    if (panel.front.enabled === false) return 0;
    return panel.front.orientation === 'vertical' ? panel.front.width : bodyBoardThickness(cabinet, key + '/0');
  };
  return {
    left: -width / 2 + (inset ? bodyBoardThickness(cabinet, 'body/left') : 0),
    right: width / 2 - (inset ? bodyBoardThickness(cabinet, 'body/right') : 0),
    top: height - (inset && !inset.overlayTop ? crownHeight('top') : 0),
    bottom: (front.toFloor ? 0 : legHeight) + (inset && !inset.overlayBottom ? crownHeight('bottom') : 0)
  };
}

export function frontBounds(cabinet) {
  const { front } = cabinet;
  const margins = front.division?.margins ?? front.margins;
  const opening = frontOpening(cabinet);
  return {
    bottom: opening.bottom + margins.bottom,
    top: opening.top - margins.top
  };
}

export function cabinetMembers(panel, thickness, { rear, rearRailZ, frontZ }, railThicknesses = []) {
  if (panel.type === 'full') return [{ name: '', rear, front: frontZ, height: thickness }];
  return railEnds.flatMap((end, index) => {
    if (panel[end].enabled === false) return [];
    const stock = railThicknesses[index] ?? thickness;
    const { width, orientation } = panel[end];
    const depth = orientation === 'horizontal' ? width : stock;
    return [{
      rail: end,
      name: end === 'front' ? ' — przednia trawersa' : ' — tylna trawersa',
      rear: end === 'front' ? frontZ - depth : rearRailZ,
      front: end === 'front' ? frontZ : rearRailZ + depth,
      height: orientation === 'horizontal' ? stock : width,
      vertical: orientation === 'vertical'
    }];
  });
}

function backCoversCrown(back, end) {
  return back.type === 'grooved' && back.overlayCrowns?.includes(end);
}

export function cabinetCrownMembers(cabinet, end, measures) {
  const key = 'body/' + end;
  const frontCovered = cabinet.front.inset?.[end === 'top' ? 'overlayTop' : 'overlayBottom'];
  const backCovered = backCoversCrown(cabinet.back, end);
  return cabinetMembers(cabinet[end], bodyBoardThickness(cabinet, key),
    {
      ...measures,
      frontZ: frontCovered ? measures.setbackZ : measures.frontZ,
      rear: backCovered ? measures.backFrontZ : measures.rear,
      rearRailZ: backCovered ? measures.backFrontZ : measures.rearRailZ
    },
    [bodyBoardThickness(cabinet, key + '/0'), bodyBoardThickness(cabinet, key + '/1')]);
}

export function rearCrownMember(members) {
  return members.find(member => member.rail !== 'front');
}

export function insetOpening(top, bottom, boardThickness) {
  const edgeHeight = members => {
    const rear = rearCrownMember(members);
    if (!rear) return 0;
    return rear.vertical ? Math.max(boardThickness, rear.height) : rear.height;
  };
  return { top: edgeHeight(top), bottom: edgeHeight(bottom) };
}

export function groovedBackLayout(cabinet, measures, uppers, lowers) {
  const { innerX, innerWidth, leftThickness, rightThickness, backRearZ, backFrontZ } = measures;
  const supports = {
    top: backCoversCrown(cabinet.back, 'top') ? undefined : rearCrownMember(uppers),
    bottom: backCoversCrown(cabinet.back, 'bottom') ? undefined : rearCrownMember(lowers)
  };
  const top = supports.top?.height ?? 0;
  const bottom = supports.bottom?.height ?? 0;
  const stock = { left: leftThickness, right: rightThickness, top, bottom };
  const defaultDepth = Math.min(0.5, Math.min(...Object.values(stock).filter(height => height > 0)) / 2);
  const depths = Object.fromEntries(marginEdges.map(edge => [
    edge, stock[edge] === 0 ? 0 : cabinet.back.rebateDepths?.[edge] ?? defaultDepth
  ]));
  const cut = {
    left: innerX - innerWidth / 2 - depths.left,
    right: innerX + innerWidth / 2 + depths.right,
    bottom: cabinet.legHeight + bottom - depths.bottom,
    top: cabinet.dimensions.height - top + depths.top,
    start: backRearZ,
    end: backFrontZ
  };
  const { margins } = cabinet.back;
  const panel = margins ? {
    ...cut,
    left: cut.left + margins.left,
    right: cut.right - margins.right,
    bottom: cut.bottom + margins.bottom,
    top: cut.top - margins.top
  } : cut;
  return { cut, panel, depths, defaultDepth, stock, supports };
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

// The editor and final front layout share the same cell geometry, including empty cells.
export function frontDivisionParts(bounds, division) {
  const { margins, direction, sizes, gap } = division;
  if (!bounds || !['horizontal', 'vertical'].includes(direction) || !Array.isArray(sizes)
    || !sizes.length || !sizes.every(span => span === '*' || (Number.isFinite(span) && span >= 0.001))
    || !Number.isFinite(gap) || gap < 0 || !margins || !marginEdges.every(edge => Number.isFinite(margins[edge]))) return null;
  const left = bounds.left + margins.left, right = bounds.right - margins.right;
  const top = bounds.top - margins.top, bottom = bounds.bottom + margins.bottom;
  if (![left, right, top, bottom].every(Number.isFinite) || right <= left || top <= bottom) return null;
  const horizontal = direction === 'horizontal';
  const length = horizontal ? right - left : top - bottom;
  const spans = fitSpans(sizes, length - gap * (sizes.length - 1), false);
  if (!spans) return null;
  let offset = horizontal ? left : top;
  return spans.map(span => {
    const space = horizontal ? { left: offset, right: offset + span, top, bottom }
      : { left, right, top: offset, bottom: offset - span };
    offset += (horizontal ? 1 : -1) * (span + gap);
    return space;
  });
}

export function frontLayout(cabinet) {
  const { front } = cabinet;
  const opening = frontOpening(cabinet);
  if (!Object.values(opening).every(Number.isFinite)) return null;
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
    const parts = frontDivisionParts(bounds, division);
    if (!parts) return null;
    const cells = [];
    for (const [index, space] of parts.entries()) {
      const cell = division.cells[index];
      if (cell === null) {
        cells.push(null);
      } else if ((hasFields(cell, ['type', 'id']) && cell.type === 'front')
        || (hasFields(cell, ['type', 'id', 'profile']) && cell.type === 'customFront')) {
        if (!claim(cell.id)) return null;
        if (cell.type === 'customFront') {
          const profile = customFrontProfile(cell.profile);
          if (!customFrontFits(profile, space.right - space.left, space.top - space.bottom)) return null;
        }
        const tolerance = 1e-8;
        if (front.inset && (space.left < opening.left - tolerance || space.right > opening.right + tolerance
          || space.top > opening.top + tolerance || space.bottom < opening.bottom - tolerance)) return null;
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

  return layout(frontDivision(front), opening);
}

// Match the cabinet renderer's ordinary and custom front envelopes.
// Empty front cells do not create an obstacle. Hidden fronts still exist.
export function cabinetFrontEnvelopes(cabinet, measures = cabinetMeasures(cabinet)) {
  const result = [];
  function collect(layout) {
    for (const cell of layout?.cells ?? []) {
      if (!cell) continue;
      if (cell.type === 'frontDivision') { collect(cell); continue; }
      const custom = cell.type === 'customFront';
      const thickness = custom ? customFrontProfile(cell.profile).depth
        : cabinet.frontBoards?.['fronts/' + cell.id]?.thickness ?? cabinet.front.thickness;
      const rear = custom
        ? (cabinet.front.inset ? measures.frontZ : cabinet.dimensions.depth / 2) - thickness
        : cabinet.front.inset ? measures.frontZ - thickness : measures.frontInnerZ;
      const settings = cabinet.frontBoards?.['fronts/' + cell.id];
      result.push({ id: cell.id, type: cell.type, opening: settings?.opening, hinge: settings?.hinge, left: cell.x-cell.width/2, right: cell.x+cell.width/2,
        bottom: cell.y-cell.height/2, top: cell.y+cell.height/2,
        rear, front: rear+thickness });
    }
  }
  collect(frontLayout(cabinet));
  return result;
}

// Resolve the position on every rebuild; do not persist a calculated offset.
export function cabinetPostPosition(cabinet, measures = cabinetMeasures(cabinet)) {
  if (!cabinet.post) return null;
  const thickness = bodyBoardThickness(cabinet, 'body/post');
  if (cabinet.post.offset !== 'auto') return { offset: cabinet.post.offset, resolved: true };
  return automaticPostPosition({ fronts: cabinetFrontEnvelopes(cabinet, measures),
    left: measures.innerX - measures.innerWidth / 2,
    right: measures.innerX + measures.innerWidth / 2, thickness });
}

// Short vertical mounting board, independent of interior divisions and margins.
// All coordinates and dimensions are cabinet-local centimetres.
export function cabinetPostBounds(cabinet, measures = cabinetMeasures(cabinet)) {
  const post = cabinet.post;
  if (!hasFields(post, ['offset', 'depth', 'setback'])
    || (post.offset !== 'auto' && !inRange(post.offset, 0, 2000)) || !inRange(post.depth, 0.1, 2000)
    || !inRange(post.setback, 0, 2000)) return null;
  const thickness = bodyBoardThickness(cabinet, 'body/post');
  const offset = cabinetPostPosition(cabinet, measures)?.offset;
  if (!inRange(thickness, 0.1, 200) || !inRange(offset, 0, 2000)
    || offset + thickness > measures.innerWidth + 1e-8) return null;
  const left = measures.innerX - measures.innerWidth / 2 + offset;
  const right = left + thickness;
  const front = measures.setbackZ - post.setback;
  const rear = front - post.depth;
  if (![left, right, rear, front].every(Number.isFinite)
    || rear < measures.backFrontZ - 1e-8) return null;
  const supports = end => cabinetCrownMembers(cabinet, end, measures)
    .filter(member => Math.min(member.front, front) - Math.max(member.rear, rear) > 1e-8);
  const uppers = supports('top'), lowers = supports('bottom');
  // A freestanding post with no upper or lower cabinet member is not supported.
  if (!uppers.length || !lowers.length) return null;
  const bottom = cabinet.legHeight + Math.max(...lowers.map(member => member.height));
  const top = cabinet.dimensions.height - Math.max(...uppers.map(member => member.height));
  if (!Number.isFinite(top) || !Number.isFinite(bottom) || top <= bottom) return null;
  return { left, right, bottom, top, rear, front };
}

export function cabinetCornerOpening(cabinet, frontId) {
  const measures = cabinetMeasures(cabinet);
  const body = interiorBounds({ ...cabinet, interior: { margins: zeroInteriorMargins(), items: [] } });
  return cornerOpening({ fronts: cabinetFrontEnvelopes(cabinet, measures), body,
    post: cabinetPostBounds(cabinet, measures), frontId });
}

export function interiorBounds(cabinet) {
  const { dimensions, legHeight, interior } = cabinet;
  const measures = cabinetMeasures(cabinet);
  const { margins } = interior;
  const rear = measures.backFrontZ + margins.rear;
  const front = measures.setbackZ - margins.front;
  const upperSupports = cabinetCrownMembers(cabinet, 'top', measures);
  const lowerSupports = cabinetCrownMembers(cabinet, 'bottom', measures);
  const crownHeight = (members, r = rear, f = front) => Math.max(0, ...members
    .filter(member => member.rear < f && member.front > r).map(member => member.height));
  const fronts = cabinetFrontEnvelopes(cabinet, measures);
  const body = {
    top: dimensions.height - crownHeight(upperSupports, measures.backFrontZ, measures.setbackZ),
    bottom: legHeight + crownHeight(lowerSupports, measures.backFrontZ, measures.setbackZ),
    left: measures.innerX - measures.innerWidth / 2,
    right: measures.innerX + measures.innerWidth / 2,
    rear: measures.backFrontZ, front: measures.setbackZ
  };
  const bounds = withCabinetFronts(withOpenRear({
    top: dimensions.height - crownHeight(upperSupports) - margins.top,
    bottom: legHeight + crownHeight(lowerSupports) + margins.bottom,
    left: body.left + margins.left, right: body.right - margins.right, rear, front
  }, cabinet.back.type === 'none'), fronts);
  // Only root interior bounds receive this context; divisionParts intentionally
  // propagates only front envelopes and openRear, not the mounting context.
  return Object.defineProperty(bounds, 'cornerContext', { value: { body, fronts,
    post: cabinetPostBounds(cabinet, measures), outerWidth: dimensions.width,
    bodyDepth: measures.bodyDepth, frontInset: Boolean(cabinet.front.inset),
    sideThickness: [measures.leftThickness, measures.rightThickness], upperSupports, lowerSupports } });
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

export const interiorPanelAxes = Object.freeze({ horizontal: 'x', vertical: 'y', depth: 'z' });

export function interiorPanel(bounds, item, divisionAxis) {
  const fields = ['type', 'grainRotated'];
  if (!divisionAxis) fields.push('axis', 'offset', 'thickness');
  if (!hasFields(item, fields) || item.type !== 'panel' || typeof item.grainRotated !== 'boolean') return null;

  const axis = divisionAxis ? interiorPanelAxes[divisionAxis] : item.axis;
  const index = ['x', 'y', 'z'].indexOf(axis);
  if (index < 0) return null;
  const start = [bounds.left, bounds.bottom, bounds.front];
  const end = [bounds.right, bounds.top, bounds.rear];
  const size = end.map((value, i) => Math.abs(value - start[i]));
  if (bounds.right <= bounds.left || bounds.top <= bounds.bottom || bounds.front <= bounds.rear) return null;
  const center = end.map((value, i) => (start[i] + value) / 2);
  if (divisionAxis) return { axis, size, center };
  const { thickness, offset } = item;
  if (!inRange(thickness, 0.1, 200) || !inRange(offset, 0, 2000) || offset + thickness > size[index] + 1e-8) return null;
  center[index] = start[index] + Math.sign(end[index] - start[index]) * (offset + thickness / 2);
  size[index] = thickness;
  return { axis, size, center };
}

export function hasInteriorEquipment(items, matches, nestedOnly = false) {
  return Array.isArray(items) && items.some(item => item && ((!nestedOnly && matches(item))
    || (item.type === 'division' && Array.isArray(item.cells) && item.cells.some(cell => hasInteriorEquipment(cell, matches)))));
}

function upgradeDividedPanels(items, nested = false) {
  if (!Array.isArray(items)) return items;
  return items.map(item => {
    if (item?.type === 'division' && Array.isArray(item.cells)) {
      return { ...item, cells: item.cells.map(cell => upgradeDividedPanels(cell, true)) };
    }
    if (!nested || item?.type !== 'panel') return item;
    if (!hasFields(item, ['type', 'grainRotated', 'thickness', 'offset'])
      || !inRange(item.thickness, 0.1, 200) || !inRange(item.offset, 0, 2000)) {
      throw new Error('Nieprawidłowa płyta w podziale w starszym projekcie.');
    }
    return { type: 'panel', grainRotated: item.grainRotated };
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
    return withCabinetFronts(withOpenRear(part, bounds.openRear && (item.axis !== 'depth' || index === spans.length - 1)), bounds.cabinetFronts);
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
  let divisionAxis;
  for (const index of path) {
    divisionAxis = item.axis;
    bounds = divisionParts(bounds, item)[index];
    [item] = item.cells[index];
  }
  return { item, bounds, divisionAxis };
}

export function withEquipment(cabinet, path, updated) {
  function replace(items, depth) {
    if (depth === path.length) return updated === null ? [] : [updated];
    const [item] = items;
    const index = path[depth];
    const cells = item.cells.slice();
    cells[index] = replace(cells[index], depth + 1);
    return [{ ...item, cells }];
  }
  return { ...cabinet, interior: { ...cabinet.interior, items: replace(cabinet.interior.items, 0) } };
}

export function interiorItemsError(items, space, divisionAxis) {
  if (!Array.isArray(items) || items.length > 1) return 'W każdej przestrzeni można dodać jeden element wyposażenia.';
  if (!items.length) return '';
  const [item] = items;
  if (item?.type === 'libraryObject') return builtInError(item, space);
  if (item?.type === 'cornerSystem') return cornerSystemFit(item, space).error ?? '';
  if (item?.type === 'panel') {
    if (interiorPanel(space, item, divisionAxis)) return '';
    return divisionAxis ? 'Nieprawidłowa płyta w części podziału.' : 'Płyta musi mieścić się w dostępnej przestrzeni. Sprawdź położenie i grubość.';
  }
  if (item?.type === 'movento') {
    const fields=['type','variant','nominalLength','thickness','runnerModel'];
    if(item.variant==='tray') {
      fields.push('trayLock');
      if(Object.hasOwn(item,'innerFront')) fields.push('innerFront');
    } else {
      fields.push('height');
      if(Object.hasOwn(item,'frontWall')) fields.push('frontWall');
      if(Object.hasOwn(item,'innerFront')) fields.push('innerFront');
    }
    if(!hasFields(item,fields)||!moventoFits(space,item)) return 'Szuflada MOVENTO nie mieści się w przestrzeni lub ma nieprawidłowe parametry.';
    return '';
  }
  if (item?.type === 'tandem') {
    const fields = item.variant === 'tray'
      ? ['type', 'variant', 'nominalLength', 'thickness', 'runnerModel', 'trayLock']
      : ['type', 'height', 'nominalLength', 'thickness'];
    if (Object.hasOwn(item,'innerFront')) fields.push('innerFront');
    if (item.variant === 'drawer') fields.push('variant');
    if (item.variant !== 'tray' && typeof item.frontWall === 'boolean' && Object.hasOwn(item, 'frontWall')) fields.push('frontWall');
    if (!hasFields(item, fields) || !tandemFits(space, item)) {
      return 'Szuflada TANDEM nie mieści się w przestrzeni lub ma nieprawidłowe parametry.';
    }
    return '';
  }
  if (item?.type === 'ballBearing') {
    const fields = ['type', 'mechanism', 'slideThickness', 'thickness', 'height', 'nominalLength'];
    if (Object.hasOwn(item,'innerFront')) fields.push('innerFront');
    if (typeof item.frontWall === 'boolean' && Object.hasOwn(item, 'frontWall')) fields.push('frontWall');
    if (!hasFields(item, fields) || !ballBearingCutSizes(space, item)) {
      return 'Szuflada na prowadnicach kulkowych nie mieści się w przestrzeni lub ma nieprawidłowe parametry.';
    }
    return '';
  }
  if (item?.type === 'antaro') {
    const fields = ['type', 'height', 'nominalLength'];
    if (Object.hasOwn(item, 'internal')) fields.push('internal');
    if (!hasFields(item, fields) || !antaroFits(space, item)) {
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
    const error = interiorItemsError(item.cells[index], part, item.axis);
    if (error) return 'Część ' + (index + 1) + '. ' + error;
  }
  return '';
}

// Existing closed equipment is conservatively treated as occupying its cell.
// For wooden panels and shelves use their actual stock instead of the cell.
function postEquipmentCollision(items, space, post, divisionAxis) {
  const item = items[0];
  if (!item) return false;
  // This type has already passed its own polygon/shaft collision checks.
  if (item.type === 'cornerSystem') return Boolean(cornerSystemFit(item, space).error);
  const overlaps = (a, b, c, d) => Math.min(b, d) - Math.max(a, c) > 1e-8;
  const hits = b => overlaps(b.left, b.right, post.left, post.right)
    && overlaps(b.bottom, b.top, post.bottom, post.top)
    && overlaps(b.rear, b.front, post.rear, post.front);
  const hitsBox = (size, center) => hits({
    left: center[0] - size[0] / 2, right: center[0] + size[0] / 2,
    bottom: center[1] - size[1] / 2, top: center[1] + size[1] / 2,
    rear: center[2] - size[2] / 2, front: center[2] + size[2] / 2
  });
  if (item.type === 'division') {
    return divisionParts(space, item).some((part, index) =>
      postEquipmentCollision(item.cells[index], part, post, item.axis));
  }
  if (item.type === 'panel') {
    const part = interiorPanel(space, item, divisionAxis);
    return hitsBox(part.size, part.center);
  }
  if (item.type === 'shelves') return shelfPanels(space, item).some(panel =>
    hitsBox([panel.width, item.thickness, panel.depth], [panel.x, panel.y, panel.z]));
  return hits(space);
}

function validMargins(value, min = 0) {
  return hasFields(value, marginEdges) && Object.values(value).every((margin) => inRange(margin, min, 2000));
}

function validPanel(panel) {
  if (panel?.type === 'full') return hasFields(panel, ['type']);
  return panel?.type === 'rail' && hasFields(panel, ['type', ...railEnds])
    && railEnds.every(end => {
      const rail = panel[end];
      return hasFields(rail, rail?.enabled === false ? ['width', 'orientation', 'enabled'] : ['width', 'orientation'])
        && inRange(rail.width, 0.1, 2000) && ['horizontal', 'vertical'].includes(rail.orientation);
    });
}

function validCabinetBoards(boards, keyPattern, isFront = false) {
  return boards && typeof boards === 'object' && !Array.isArray(boards)
    && Object.entries(boards).every(([key, board]) => {
      if (!keyPattern.test(key)
        || !board || typeof board !== 'object' || Array.isArray(board)) return false;
      const fields = Object.keys(board);
      return fields.length > 0 && fields.every(field => {
        if (isFront && field === 'opening') return board.opening !== '' && frontOpeningDirections.has(board.opening);
        if (isFront && field === 'hinge') return ['left', 'right'].includes(board.opening)
          && validFrontHinge(board.hinge);
        if (field === 'thickness') return inRange(board.thickness, 0.1, 200);
        if (field === 'machining') {
          return Array.isArray(board.machining) && inRange(board.machining.length, 1, 100)
            && Array.from(board.machining).every(operation => !operationError(operation, board.thickness ?? 200));
        }
        return field === 'booleanMachining' && validBoardBooleanOperations(board.booleanMachining);
      });
    });
}

export function cabinetIssue(cabinet) {
  const issue = (section, message) => ({ section, message });
  const fields = Object.keys(defaultCabinet());
  const hasLegInsets = cabinet != null && Object.hasOwn(cabinet, 'legInsets');
  if (hasLegInsets) fields.push('legInsets');
  if (cabinet != null && Object.hasOwn(cabinet, 'post')) fields.push('post');
  const hasBodyBoards = cabinet != null && Object.hasOwn(cabinet, 'bodyBoards');
  if (hasBodyBoards) fields.push('bodyBoards');
  const hasFrontBoards = cabinet != null && Object.hasOwn(cabinet, 'frontBoards');
  if (hasFrontBoards) fields.push('frontBoards');
  if (cabinet && Object.hasOwn(cabinet, 'rotatedGrain') && validGrainRotation(cabinet)) fields.push('rotatedGrain');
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
  if (front && Object.hasOwn(front, 'inset')) frontFields.push('inset');
  const layoutFields = dividedFront ? ['division'] : ['margins', 'innerGap', 'direction', 'sizes'];
  if (!hasFields(front, [...frontFields, ...layoutFields])
    || typeof front.toFloor !== 'boolean' || !inRange(front.thickness, 0.1, 200)
    || !inRange(front.bodyGap, 0, 2000)
    || (dividedFront ? !front.division
      : !validMargins(front.margins) || !Array.isArray(front.sizes)
        || !Array.from(front.sizes).every(span => span === '*' || inRange(span, 0.001, 2000)))) {
    return issue('front', 'Podaj poprawną grubość, marginesy i wymiary części frontu.');
  }
  if (frontFields.includes('inset') && (!hasFields(front.inset, ['overlayTop', 'overlayBottom'])
    || typeof front.inset.overlayTop !== 'boolean' || typeof front.inset.overlayBottom !== 'boolean')) {
    return issue('front', 'Wybierz prawidłowe ustawienia frontu wewnętrznego.');
  }
  if (front.toFloor && legHeight === 0) {
    return issue('legs', 'Front do podłogi można przedłużyć w szafce z nóżkami.');
  }
  if (front.toFloor && front.inset && !front.inset.overlayBottom) {
    return issue('legs', 'Przedłużenie frontu wewnętrznego do podłogi wymaga zakrycia dolnego wieńca.');
  }
  const backFields = {
    none: ['type'],
    overlay: ['type', 'thickness', 'margins', 'toFloor'],
    inset: ['type', 'thickness'],
    grooved: ['type', 'thickness', 'grooveDepth']
  };
  if (back?.type === 'grooved') {
    for (const field of ['rebateDepths', 'margins', 'overlayCrowns']) {
      if (Object.hasOwn(back, field)) backFields.grooved.push(field);
    }
  }
  if (!Object.hasOwn(backFields, back?.type)
    || !hasFields(back, backFields[back.type])
    || (back.type !== 'none' && !inRange(back.thickness, 0.1, 200))
    || (back.type === 'overlay' && (!validMargins(back.margins) || typeof back.toFloor !== 'boolean'))) {
    return issue('back', 'Podaj grubość i marginesy pleców.');
  }
  if (back.type === 'grooved' && !inRange(back.grooveDepth, 0, 2000)) {
    return issue('back', 'Podaj głębokość nuty. Wartość 0 oznacza wręg.');
  }
  if (back.type === 'grooved' && Object.hasOwn(back, 'overlayCrowns')) {
    const ends = back.overlayCrowns;
    if (!Array.isArray(ends) || ends.length < 1 || ends.length > 2 || new Set(ends).size !== ends.length
      || !Array.from(ends).every(end => end === 'top' || end === 'bottom')) {
      return issue('back', 'Wybierz, które wieńce mają być zakryte przez plecy.');
    }
  }
  if (back.type === 'grooved' && Object.hasOwn(back, 'rebateDepths')) {
    const depths = back.rebateDepths;
    if (!hasFields(depths, marginEdges.filter(edge => Object.hasOwn(depths ?? {}, edge)))
      || !Object.values(depths).every(depth => inRange(depth, 0, 2000))) {
      return issue('back', 'Podaj poprawne głębokości wybrań przy krawędziach pleców.');
    }
  }
  if (back.type === 'grooved' && Object.hasOwn(back, 'margins') && !validMargins(back.margins)) {
    return issue('back', 'Podaj poprawne marginesy pleców nutowanych.');
  }
  if (back.type === 'overlay' && back.toFloor && legHeight === 0) {
    return issue('legs', 'Plecy do podłogi można przedłużyć w szafce z nóżkami.');
  }
  if (!validPanel(top) || !validPanel(bottom)) return issue('crowns', 'Podaj poprawne wymiary i orientację trawers.');

  if (hasBodyBoards && !validCabinetBoards(cabinet.bodyBoards, /^body\/(left|right|back|post|(top|bottom)(\/[01])?)$/)) {
    return issue('dimensions', 'Nieprawidłowe ustawienia płyt korpusu.');
  }

  if (hasFrontBoards && !validCabinetBoards(cabinet.frontBoards, /^fronts\/[a-z0-9]{1,32}$/, true)) {
    return issue('front', 'Nieprawidłowe ustawienia płyt frontów.');
  }

  const measures = cabinetMeasures(cabinet);
  const { bodyHeight, innerWidth, bodyDepth } = measures;
  if (innerWidth <= 0) return issue('dimensions', 'Szerokość szafki musi pomieścić obie płyty boczne.');
  const baseCrownHeight = end => {
    const panel = cabinet[end];
    if (panel.type === 'full') return bodyBoardThickness(cabinet, 'body/' + end);
    return railEnds.some(rail => panel[rail].enabled !== false) ? boardThickness : 0;
  };
  if (bodyHeight <= baseCrownHeight('top') + baseCrownHeight('bottom')) {
    return issue('legs', 'Wysokość korpusu musi pomieścić wieńce i wnętrze szafki.');
  }
  if (measures.setbackZ <= -dimensions.depth / 2) {
    return issue('front', 'Grubość frontu i jego odstęp od korpusu muszą pozostawić miejsce na korpus.');
  }
  if (bodyDepth <= 0 || measures.setbackZ <= measures.backFrontZ) {
    return issue('back', 'Plecy i front muszą pozostawić miejsce wewnątrz korpusu.');
  }
  if (legHeight > 0 && hasLegInsets) {
    const legs = cabinetLegLayout(cabinet, measures);
    if (legs.frontZ - legs.rearZ < 2 * legs.radius - 1e-8) {
      return issue('legs', 'Zmniejsz odległości nóżek od przodu lub tyłu, aby oba rzędy zmieściły się pod korpusem.');
    }
  }
  if ((!dividedFront && dimensions.height - front.margins.top <= legHeight) || !frontLayout(cabinet)) {
    return issue('front', front.inset
      ? 'Sprawdź wymiary części, odstępy i marginesy. Fronty wewnętrzne muszą mieścić się w otworze.'
      : 'Części każdego podziału i odstępy muszą wypełniać obszar po uwzględnieniu marginesów.');
  }
  if (back.type === 'overlay') {
    const bounds = overlayBackBounds(dimensions.height, legHeight, back);
    if (bounds.top <= Math.max(legHeight, bounds.bottom)
      || back.margins.left + back.margins.right >= dimensions.width) {
      return issue('back', 'Po odjęciu marginesów plecy muszą mieć dodatnią wysokość i szerokość.');
    }
  }

  const uppers = cabinetCrownMembers(cabinet, 'top', measures);
  const lowers = cabinetCrownMembers(cabinet, 'bottom', measures);
  const hasInsetBack = back.type === 'inset' || back.type === 'grooved';
  for (const [end, members] of [['top', uppers], ['bottom', lowers]]) {
    if (cabinet[end].type !== 'rail') continue;
    const forward = members.find(member => member.rail === 'front');
    const rearward = rearCrownMember(members);
    const covered = front.inset?.[end === 'top' ? 'overlayTop' : 'overlayBottom'];
    const limit = front.inset && (covered || !forward) ? measures.setbackZ : measures.frontZ;
    if ((forward && forward.rear < measures.rear - 1e-8) || (rearward && rearward.front > limit + 1e-8)) {
      return issue('crowns', 'Trawersa musi mieścić się w głębokości korpusu.');
    }
    if (forward && rearward && forward.rear <= rearward.front) {
      return issue('crowns', back.type === 'inset'
        ? 'Po odsunięciu tylnej trawersy o grubość pleców musi zostać miejsce między trawersami.'
        : 'Między przednią i tylną trawersą musi zostać miejsce.');
    }
    if (hasInsetBack && forward && !rearward && forward.rear < measures.backFrontZ - 1e-8) {
      return issue('crowns', 'Przednia trawersa wchodzi w plecy. Zmniejsz jej szerokość lub grubość.');
    }
  }
  if (back.type === 'inset') {
    const opening = insetOpening(uppers, lowers, boardThickness);
    if (opening.top + opening.bottom >= bodyHeight) {
      return issue('back', 'Między wieńcami musi zostać miejsce na plecy wewnętrzne.');
    }
  }
  if (back.type === 'grooved') {
    const { depths, stock, panel, supports } = groovedBackLayout(cabinet, measures, uppers, lowers);
    if (stock.top + stock.bottom >= bodyHeight) {
      return issue('back', 'Między wieńcami musi zostać miejsce na plecy nutowane.');
    }
    if (Object.values(supports).some(member => member && measures.backFrontZ >= member.front - 1e-8)) {
      return issue('back', 'Zmniejsz głębokość nuty lub grubość pleców, aby obróbka zmieściła się w tylnych elementach wieńców.');
    }
    if (marginEdges.some(edge => stock[edge] > 0 && depths[edge] >= stock[edge] - 1e-8)) {
      return issue('back', 'Głębokość każdego wybrania musi być mniejsza niż grubość płyty w tym miejscu.');
    }
    if (back.margins && marginEdges.some(edge => stock[edge] > 0 && back.margins[edge] > depths[edge] + 1e-8)) {
      return issue('back', 'Margines pleców przy każdej krawędzi może mieć najwyżej głębokość wybrania po tej stronie.');
    }
    if (panel.top <= panel.bottom) {
      return issue('back', 'Po odjęciu marginesów plecy muszą mieć dodatnią wysokość.');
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
  const post = Object.hasOwn(cabinet, 'post') ? cabinetPostBounds(cabinet, measures) : null;
  if (Object.hasOwn(cabinet, 'post') && !post) {
    return issue('layout', 'Słupek musi mieścić się w korpusie i stykać z górnym oraz dolnym wieńcem lub trawersą.');
  }
  if (!post && Object.hasOwn(cabinet.bodyBoards ?? {}, 'body/post')) {
    return issue('layout', 'Ustawienia płyty słupka wymagają włączonego słupka.');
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
    if (post && postEquipmentCollision(interior.items, space, post)) {
      return issue('interior', 'Wyposażenie przecina słupek montażowy. Zmień podział, marginesy lub położenie słupka.');
    }
  }
  return null;
}
