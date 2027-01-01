import { milledFrontCatalog } from './milled-fronts.mjs';

// Catalog dimensions are in internal CubiCraft centimetres.
// Source: https://queneco.pl/ramki-aluminiowe/ (Q1–Q5 technical images).
// Q4+ is a handle profile; the rear envelope is an approximation.
// This catalog is for visualization, not manufacturing or ordering.
const queneco = [
  ['q1', 'Q1', 1.85, 1.85],
  ['q2', 'Q2', 0.92, 1.85],
  ['q3', 'Q3', 1.85, 4.5],
  ['q4', 'Q4', 0.12, 4.5],
  ['q4plus', 'Q4+', 0.5, 8.0],
  ['q5', 'Q5', 4.5, 5.3]
].map(([id, name, face, rear]) => Object.freeze({ id: 'queneco-' + id,
  name: 'Queneco ' + name, manufacturer: 'Queneco', kind: 'alu', face, rear, depth: 2.07 }));

// Optifront MDF: https://opti-front.pl/fronty-typ/mdf/
// Nominal visual approximations, not measured CNC profiles. Dimensions in cm.
// code, pitch, groove depth, shape, optional smooth border
const optifront = [
  [504, 1.0, .35, 'round'], [505, 1.5, .45, 'round'],
  [506, 2.0, .5, 'v'], [507, 2.5, .5, 'v'],
  [511, 1.2, .4, 'round'], [512, 1.6, .5, 'round'],
  [513, 2.0, .6, 'round'], [514, 1.5, .4, 'square'],
  [515, 2.0, .5, 'v'], [516, 1.2, .4, 'square'],
  [517, 2.4, .5, 'square'], [518, 1.8, .45, 'round'],
  [519, 1.2, .6, 'square'], [521, 2.0, .6, 'square'],
  [522, 1.6, .6, 'square', 7], [523, 2.9, .3, 'square', 7],
  [524, 2.0, .6, 'v'], [525, 1.5, .3, 'round'],
  [529, 3.0, .3, 'round'], [531, 2.0, .7, 'round', 7],
  [532, 1.2, .6, 'round', 7], [536, 1.0, .36, 'round'],
  [537, 2.5, .6, 'square', 7], [538, 2.5, .6, 'square', 5],
  [539, 2.5, .6, 'square', 5], [541, 2.0, .7, 'round', 7],
  [542, 1.2, .6, 'round', 7], [543, 1.0, .3, 'square'],
  [544, 1.4, .5, 'square', 7], [545, 1.5, .2, 'v'],
  [546, 2.0, .45, 'round'], [547, 2.5, .45, 'v']
].map(([code, pitch, relief, shape, border = 0]) => Object.freeze({
  id: 'optifront-f' + code, name: 'Optifront F' + code, manufacturer: 'Optifront',
  kind: 'fluted', depth: 2.2, pitch, relief, shape, border,
  arch: [539, 541, 542].includes(code)
}));

// Visual approximation: semicircular head on tall doors, elliptical on
// short/wide fronts. Keep at least one third of the opening straight.
export function fluteArchTop(profile, width, height, x) {
  const b = profile.border;
  const span = width - 2*b;
  const opening = height - 2*b;
  if (!profile.arch || span <= 0 || opening <= 0) return height-b;
  const radius = span/2;
  const rise = Math.min(radius, opening*2/3);
  const u = Math.min(1, Math.abs(x-width/2)/radius);
  return height-b-rise + rise*Math.sqrt(Math.max(0, 1-u*u));
}

export const customFrontCatalog = Object.freeze([...queneco, ...optifront, ...milledFrontCatalog]);
export const customFrontManufacturers = Object.freeze([...new Set(customFrontCatalog.map(p => p.manufacturer))]);

export function customFrontFits(profile, width, height) {
  if (!profile || !(width > 0 && height > 0)) return false;
  // Milled profiles adapt the visual frame to small fronts.
  if (profile.kind === 'milled') return Number.isFinite(width) && Number.isFinite(height);
  return profile.kind === 'alu' ? Math.min(width, height) > 2 * profile.rear
    : Math.min(width, height) > 2 * profile.border;
}

// Fit whole periods across the opening; preserve the nominal depth of relief.
export function fluteSamples(profile, width) {
  const span = width - 2 * profile.border;
  const count = Math.max(1, Math.min(2000, Math.round(span / profile.pitch)));
  const samples = [];
  const pattern = profile.shape === 'square'
    ? [[0,0],[.28,0],[.32,1],[.68,1],[.72,0],[1,0]]
    : profile.shape === 'v' ? [[0,0],[.5,1],[1,0]]
    : Array.from({length: 13}, (_, i) => [i/12, (1-Math.cos(i*Math.PI/6))/2]);
  for (let i=0; i<count; i++) {
    for (const [t, depth] of pattern.slice(i ? 1 : 0)) {
      samples.push([profile.border + (i+t)*span/count, depth*profile.relief]);
    }
  }
  return samples;
}

export const customFrontProfile = id => customFrontCatalog.find(profile => profile.id === id);

export function hasCustomFront(cell) {
  return cell?.type === 'customFront' || (Array.isArray(cell?.cells) && cell.cells.some(hasCustomFront));
}

export function customFrontDepth(cell) {
  if (cell?.type === 'customFront') return customFrontProfile(cell.profile)?.depth ?? 0;
  return Array.isArray(cell?.cells) ? Math.max(0, ...cell.cells.map(customFrontDepth)) : 0;
}
