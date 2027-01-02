import { magicCornerModels } from './magic-corner-catalog.mjs';

// Catalogue dimensions in mm; stable IDs include the source revision.
// Side in CubiCraft refers to the opening's location when facing the cabinet,
// NOT the hinge side. Verify the supplier's handed article before ordering.
export const cornerAxles = Object.freeze([[600,750],[650,800],[720,900]].map(Object.freeze));
const entries = [];
for (const [door, outer, inner, articleR, articleL] of [[450,900,862,'541.59.445','541.59.446'],[500,1000,962,'541.59.450','541.59.451'],[600,1000,962,'541.59.460','541.59.461']]) {
  for (const side of ['left','right']) entries.push({
    id: `trigon-2024-${door}-${side}`, manufacturer: 'Häfele', family: 'Trigon',
    name: `Trigon ${door} · otwór ${side === 'left' ? 'L' : 'P'} (poglądowy)`, side, door,
    minOuterWidth:outer, minWidth:inner, minHeight:611,
    minOpeningPost:door-38, minOpeningParallel:door-17,
    article:side==='right'?articleR:articleL, revision:'05/2024', loadPerShelf:25
  });
}
for (const [door, inner, outer] of [[400,764,800],[450,800,900],[500,910,1000],[600,960,1000]]) {
  for (const side of ['left','right']) entries.push({
    id:`lemans2-2022-${door}-${side}`, manufacturer:'Peka', family:'LeMans II',
    name:`LeMans II ${door} · otwór ${side === 'left' ? 'L' : 'P'} (poglądowy)`, side, door,
    minWidth:inner, referenceOuterWidth:outer, minDepth:500, minAngle:85,
    openingRange:Object.freeze([door-39,door-32]), axisX:door+26, axisZ:53,
    revision:'MA 405519 0000 / 2022', loadPerShelf:25
  });
}
entries.push(...magicCornerModels);
export const cornerSystemCatalog = Object.freeze(Object.fromEntries(entries.map(e=>[e.id,Object.freeze(e)])));
export const cornerSystemModel = id => typeof id==='string' && Object.hasOwn(cornerSystemCatalog,id) ? cornerSystemCatalog[id] : undefined;
