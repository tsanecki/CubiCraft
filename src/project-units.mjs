import { convertLength } from './length-units.mjs';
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
  const convert = (value, native) => reading ? convertLength(value, unit, native) : convertLength(value, native, unit);
  const cm = value => convert(value, 'cm');
  const mm = value => convert(value, 'mm');
  const vector = arrayOf(cm);
  const records = value => isRecord(value)
    ? Object.fromEntries(Object.entries(value).map(([key, number]) => [key, cm(number)])) : value;
  const points = arrayOf(vector);
  const frontDivision = item => mapFields(item, { sizes: vector, gap: cm, margins: records, cells: arrayOf(frontDivision) });
  const interiorItem = item => {
    switch (item?.type) {
      case 'division': return mapFields(item, { sizes: vector, margins: records, cells: arrayOf(arrayOf(interiorItem)) });
      case 'shelves': return mapFields(item, { thickness: cm, sideClearance: cm, gaps: vector });
      case 'tandem': return mapFields(item, { thickness: mm, height: mm, nominalLength: mm });
      case 'antaro': return mapFields(item, { nominalLength: mm });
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
      [key, mapFields(board, { thickness: cm, machining, booleanMachining })])) : value;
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
          front: front => mapFields(front, { thickness: cm, bodyGap: cm, innerGap: cm, margins: records, sizes: vector, division: frontDivision }),
          back: back => mapFields(back, { thickness: cm, margins: records, grooveDepth: cm, rebateDepths: records }),
          interior: interior => mapFields(interior, { margins: records, items: arrayOf(interiorItem) })
        });
      case 'basicBoard': return mapFields(item, { ...common, machining, booleanMachining });
      case 'basicShape':
      case 'countertop': return mapFields(item, common);
      case 'externalObject': return mapFields(item, { position: records, size: cm });
      case 'plinth': return mapFields(item, { ...common, segments: vector });
      case 'dimension': {
        const copy = mapFields(item, { a: vector, b: vector, angle: angle => mapFields(angle, { vertex: vector }) });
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
