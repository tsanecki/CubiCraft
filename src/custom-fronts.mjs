// Catalog dimensions are in internal CubiCraft centimetres.
// Source: https://queneco.pl/ramki-aluminiowe/ (Q1–Q5 technical images).
// Q4+ is a handle profile; the rear envelope is an approximation.
// This catalog is for visualization, not manufacturing or ordering.
export const customFrontCatalog = Object.freeze([
  ['q1', 'Q1', 1.85, 1.85],
  ['q2', 'Q2', 0.92, 1.85],
  ['q3', 'Q3', 1.85, 4.5],
  ['q4', 'Q4', 0.12, 4.5],
  ['q4plus', 'Q4+', 0.5, 8.0],
  ['q5', 'Q5', 4.5, 5.3]
].map(([id, name, face, rear]) => Object.freeze({ id: 'queneco-' + id,
  name: 'Queneco ' + name, face, rear, depth: 2.07 })));

export const customFrontProfile = id => customFrontCatalog.find(profile => profile.id === id);

export function hasCustomFront(cell) {
  return cell?.type === 'customFront' || (Array.isArray(cell?.cells) && cell.cells.some(hasCustomFront));
}

export function customFrontDepth(cell) {
  if (cell?.type === 'customFront') return customFrontProfile(cell.profile)?.depth ?? 0;
  return Array.isArray(cell?.cells) ? Math.max(0, ...cell.cells.map(customFrontDepth)) : 0;
}
