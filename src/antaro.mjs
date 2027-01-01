import { selectNominalLength } from './drawer-nominal-length.mjs';

// Blum TANDEMBOX antaro, standard front, BLUMOTION, wooden back 16 mm.
// Catalogue 2024/25, pages 294-309 (printed page numbers).
// Catalog dimensions are mm; CubiCraft bounds and returned geometry are cm.
const standardLengths = [270, 300, 350, 400, 450, 500, 550, 600, 650];
export const antaroHeights = Object.freeze({
  N: { back: 69, side: 68.5, clearance: 82.5, lengths: [400, 450, 500, 550] },
  M: { back: 84, side: 83.6, clearance: 98.5, lengths: standardLengths },
  K: { back: 116, side: 115.6, clearance: 130.5, lengths: standardLengths },
  C: { back: 167, side: 83.6, clearance: 192, lengths: standardLengths, gallery: true },
  D: { back: 199, side: 83.6, clearance: 224, lengths: standardLengths, gallery: true }
});
// Catalogue 2024/25, pp. 298-311. Internal front is a system profile,
// not a wooden panel. M uses the low handle configuration.
export const antaroInnerClearance = Object.freeze({ M:106, K:136.5, C:192, D:224});
export function antaroOptions(bounds, internal = false) {
  const w = (bounds.right - bounds.left) * 10;
  const h = (bounds.top - bounds.bottom) * 10;
  const d = (bounds.front - bounds.rear) * 10;
  // Conservative minimum clear width for the standard (not SPACE TWIN) layout.
  if (![w,h,d].every(Number.isFinite) || w < 275 - 1e-7 || w > 1168 + 1e-7) return [];
  return Object.entries(antaroHeights).flatMap(([height, spec]) =>
    h + 1e-7 >= (internal ? antaroInnerClearance[height] ?? Infinity : spec.clearance)
      ? spec.lengths.filter(n => n + 3 <= d + 1e-7)
        .map(nominalLength => ({ height, nominalLength })) : []);
}
export function antaroNominalLength(bounds, item) {
  if (Object.hasOwn(item, 'internal') && item.internal !== true) return null;
  const lengths = antaroOptions(bounds, item.internal === true).filter(o => o.height === item.height).map(o => o.nominalLength);
  return selectNominalLength(lengths, item.nominalLength);
}
export function antaroFits(bounds, item) {
  return antaroNominalLength(bounds, item) !== null;
}
export function antaroParts(bounds, item) {
  const n = antaroNominalLength(bounds, item);
  if (n === null) return null;
  const s = antaroHeights[item.height];
  const w = (bounds.right - bounds.left) * 10;
  const parts = [];
  // Local coordinates in mm: x from left, y from bottom, z from front towards rear.
  function box(key, name, material, sx, sy, sz, x, y, z) {
    parts.push({ key, name, material, size: [sx/10, sy/10, sz/10],
      center: [bounds.left + x/10, bounds.bottom + y/10, bounds.front - z/10] });
  }
  const baseDepth = n - 24;
  // Cut sizes are exact catalogue formulas. Hardware shapes and offsets are schematic.
  box('base', 'Dno 16 mm', 'board', w-75, 16, baseDepth, w/2, 20, 8+baseDepth/2);
  box('back', 'Scianka tylna 16 mm', 'board', w-87, s.back, 16, w/2, 12+s.back/2, n-8);
  for (const [suffix, label, sign] of [['left','L',1],['right','P',-1]]) {
    const edge = sign === 1 ? 0 : w;
    const x = offset => edge + sign*offset;
    box('runner/'+suffix, 'Prowadnica '+label, 'steel', 12, 24, n, x(6), 12, 3+n/2);
    box('runner-track/'+suffix, 'Profil ruchomy '+label, 'steel', 15, 12, n-10, x(19.5), 14, 5+(n-10)/2);
    box('side/'+suffix, 'Bok '+label, 'white', 24, s.side, n-4, x(25.5), 10+s.side/2, n/2);
    box('lip/'+suffix, 'Dolny profil boku '+label, 'white', 12, 6, n-4, x(40), 15, n/2);
    box('rear-fixing/'+suffix, 'Uchwyt tylu '+label, 'steel', 12, s.back, 12, x(37.5), 12+s.back/2, n-6);
    if (item.internal) {
      box('front-fixing/'+suffix, 'Mocowanie frontu wewnętrznego '+label, 'white', 52.5, s.side, 12, x(39.75), 10+s.side/2, 6);
    } else box('front-fixing/'+suffix, 'Mocowanie frontu '+label, 'steel', 12, 36, 12, x(30), 38, 6);
    box('cap/'+suffix, 'Zaslepka '+label, 'cap', 1, 15, 35, x(38), 10+s.side-15, 48);
    if (item.height === 'K' && !item.internal) box('dowel/'+suffix, 'Kolek pozycjonujacy '+label, 'steel', 6, 8, 6, x(30), 100, 8);
    if (s.gallery) {
      const length = n-63;
      const y = s.clearance-16;
      box('gallery/'+suffix, 'Reling '+label, 'white', 12, 12, length, x(30), y, n/2);
      box('gallery-front/'+suffix, 'Mocowanie relingu '+label, 'white', 12, 18, 30, x(30), y, 16);
      box('gallery-back/'+suffix, 'Mocowanie relingu tyl '+label, 'white', 12, 18, 30, x(30), y, n-16);
    }
  }
  if (item.internal) {
    // Profile and cross gallery cutting lengths are exact; sections schematic.
    box('inner-profile', 'Profil aluminiowy frontu wewnętrznego', 'white', w-132, s.side, 12, w/2, 10+s.side/2, 6);
    if (s.gallery) box('cross-gallery', 'Reling poprzeczny frontu', 'white', w-122, 12, 12, w/2, s.clearance-16, 16);
    else box('inner-handle', 'Uchwyt frontu wewnętrznego', 'white', 60, 12, 12, w/2, 10+s.side+6, 6);
  }
  return parts;
}
