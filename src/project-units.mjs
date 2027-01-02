import { fixedLength, fixedSegments, convertLength } from './length-units.mjs';
import { openingLengths } from './wall-openings.mjs';

const isRecord = value => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const arrayOf = convert => value => Array.isArray(value) ? value.map(convert) : value;

function mapFields(value, fields) {
  if (!isRecord(value)) return value;
  const copy = { ...value };
  for (const [key, convert] of Object.entries(fields)) {
    if (Object.hasOwn(value, key)) copy[key] = convert(value[key]);
  }
  return copy;
}

function convertObjects(objects, unit, reading) {
  const convert = (value, native) => reading ? fixedLength(value, unit, native) : fixedLength(value, native, unit);
  const cm = value => convert(value, 'cm');
  const mm = value => convert(value, 'mm');
  const vector = arrayOf(cm);
  const records = value => isRecord(value)
    ? Object.fromEntries(Object.entries(value).map(([key, number]) => [key, cm(number)])) : value;
  const points = arrayOf(vector);
  const segments = values => Array.isArray(values) && values.every(Number.isFinite)
    ? fixedSegments(values, reading ? unit : 'cm', reading ? 'cm' : unit) : values;
  const frontDivision = item => mapFields(item, { sizes: vector, gap: cm, margins: records, cells: arrayOf(frontDivision) });
  const interiorItem = item => {
    switch (item?.type) {
      case 'division': return mapFields(item, { sizes: vector, margins: records, cells: arrayOf(arrayOf(interiorItem)) });
      case 'libraryObject': return mapFields(item, { size: cm, dimensions: vector, mountingDimensions: vector });
      case 'shelves': return mapFields(item, { thickness: cm, sideClearance: cm, gaps: vector });
      case 'panel': return mapFields(item, { thickness: cm, offset: cm });
      case 'movento':
      case 'tandem': return mapFields(item, { thickness: mm, height: mm, nominalLength: mm,
        innerFront: front => mapFields(front, { thickness:mm,height:mm,leftGap:mm,rightGap:mm,topOffset:mm,setback:mm }) });
      case 'ballBearing': return mapFields(item, { thickness: mm, height: mm, nominalLength: mm, slideThickness: mm,
        innerFront: front => mapFields(front, { thickness:mm,height:mm,leftGap:mm,rightGap:mm,topOffset:mm,setback:mm }) });
      case 'antaro': return mapFields(item, { nominalLength: mm });
      case 'cornerSystem': return mapFields(item, { upperShelfHeight: cm });
      default: return item;
    }
  };
  const machining = arrayOf(item => mapFields(item, {
    depth: cm, diameter: cm, width: cm, height: cm, spacing: cm,
    center: vector, corner: vector, start: vector, end: vector, points
  }));
  const booleanMachining = arrayOf(item => mapFields(item, { position: records, tool: object }));
  const boardSettings = value => isRecord(value)
    ? Object.fromEntries(Object.entries(value).map(([key, board]) =>
      [key, mapFields(board, { thickness: cm, machining, booleanMachining, hinge: h => mapFields(h, { intrusion: cm }) })])) : value;
  const fittedCuts = arrayOf(item => mapFields(item, { position: records, tool: object }));
  const rail = item => mapFields(item, { width: cm });
  const crown = item => mapFields(item, { front: rail, rear: rail });
  const wallOpeningFields = Object.fromEntries(openingLengths.map(name => [name, cm]));

  function object(item) {
    const common = { dimensions: records, position: records, fittedCuts };
    switch (item?.type) {
      case 'room': return mapFields(item, { dimensions: records, outline: points,
        wallOpenings: arrayOf(opening => mapFields(opening, wallOpeningFields)) });
      case 'cabinet':
        return mapFields(item, {
          ...common, bodyBoards: boardSettings, frontBoards: boardSettings, boardThickness: cm, legHeight: cm, legInsets: records, top: crown, bottom: crown,
          post: post => mapFields(post, { offset: cm, depth: cm, setback: cm }),
          front: front => mapFields(front, { thickness: cm, bodyGap: cm, innerGap: cm, margins: records, sizes: vector, division: frontDivision }),
          back: back => mapFields(back, { thickness: cm, margins: records, grooveDepth: cm, rebateDepths: records }),
          interior: interior => mapFields(interior, { margins: records, items: arrayOf(interiorItem) })
        });
      case 'basicBoard': return mapFields(item, { ...common, machining, booleanMachining });
      case 'basicShape':
      case 'light':
      case 'countertop': return mapFields(item, common);
      case 'externalObject': return mapFields(item, { position: records, size: cm });
      case 'plinth': return mapFields(item, { ...common, segments });
      case 'dimension': {
        // Snapped endpoints describe the exact measured geometry. Rounding them
        // independently would change oblique distances and angles on reload.
        const anchor = arrayOf(value => reading ? convertLength(value, unit, 'cm') : convertLength(value, 'cm', unit));
        const copy = mapFields(item, { a: anchor, b: anchor, angle: angle => mapFields(angle, { vertex: anchor }) });
        const from = reading ? 'offset' : 'offsetCm';
        const to = reading ? 'offsetCm' : 'offset';
        if (reading && Object.hasOwn(copy, 'offsetCm')) throw new Error('Zapisz odsunięcie wymiaru w jednostce pliku CUBI.');
        if (Object.hasOwn(copy, from)) {
          copy[to] = cm(copy[from]);
          delete copy[from];
        }
        return copy;
      }
      default: return item;
    }
  }

  return objects.map(object);
}

export const encodeProjectLengths = (objects, unit) => convertObjects(objects, unit, false);
export const decodeProjectLengths = (objects, unit) => convertObjects(objects, unit, true);
