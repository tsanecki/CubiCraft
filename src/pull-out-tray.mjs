import { selectNominalLength } from './drawer-nominal-length.mjs';
import { trayInnerFrontSpec, trayInnerFrontPart } from './tray-inner-front.mjs';

// Single shelf with lock; Blum 2024/25, pp. 452–454.
// A 25 mm blank retains the original geometry; 36 mm is a custom thick
// blank, with the same underside datum and fitting interfaces. Manual fitting
// and verification against actual hardware are required for both blanks.
export function pullOutTraySpec(bounds, thickness, model, lengths, innerFront) {
  const w = (bounds.right - bounds.left) * 10;
  const h = (bounds.top - bounds.bottom) * 10;
  const d = (bounds.front - bounds.rear) * 10;
  if (![w,h,d].every(Number.isFinite) || ![25,36].includes(thickness) || !Object.hasOwn(lengths, model)) return null;
  const narrow = model !== '560F';
  const lift = model === '760H' || model === '766H' ? 28.5 : 27.5;
  const width = w - (narrow ? 22 : 29);
  const front = innerFront === undefined ? undefined : trayInnerFrontSpec(bounds,innerFront,lift+thickness,width,thickness);
  if (innerFront !== undefined && !front) return null;
  const setback = front?.thickness ?? 0;
  const available = lengths[model].filter(n => n + 3 + setback <= d + 1e-7);
  if (width < 150 || w > 1168 || h < lift + thickness + 3 || !available.length) return null;
  return { model, width, thickness, lift, lengths: available, ...(front && {innerFront:front}),
    lockPart: narrow ? '295H5700' : '295F5700',
    shaftLength: w - (narrow ? 87 : 94) };
}

export function pullOutTrayCutSizes(bounds, item, lengths) {
  if (item.variant !== 'tray' || item.trayLock !== true || Object.hasOwn(item,'height') || Object.hasOwn(item,'frontWall')) return null;
  const s = pullOutTraySpec(bounds, item.thickness, item.runnerModel, lengths, item.innerFront);
  if (!s) return null;
  const nominalLength = selectNominalLength(s.lengths, item.nominalLength);
  if (nominalLength === null) return null;
  return { ...s, nominalLength, length: nominalLength - 38,
    rebateWidth: 10, rebateDepth: 13, ...(s.thickness===36 && {customThickBlank:true}) };
}

// Simplified hardware envelopes. The board is a single stock blank;
// underside rebates and fitting bores remain manual, not CNC operations.
export function pullOutTrayParts(bounds, s) {
  const w = (bounds.right - bounds.left) * 10;
  const parts = [];
  function box(key,name,material,sx,sy,sz,x,y,z) {
    parts.push({key,name,material,size:[sx/10,sy/10,sz/10],
      center:[bounds.left+x/10,bounds.bottom+y/10,bounds.front-(z+(s.innerFront?.thickness ?? 0))/10]});
  }
  box('tray','Tacka – formatka do frezowania','board',s.width,s.thickness,s.length,w/2,s.lift+s.thickness/2,s.length/2);
  for (const [side,sign] of [['left',1],['right',-1]]) {
    const x = offset => w/2 + sign*(offset-w/2);
    box('runner/'+side,'Prowadnica '+s.model+' '+side,'steel',8,20,s.nominalLength,x(4),10,3+s.nominalLength/2);
    box('track/'+side,'Profil wysuwny '+side,'steel',15,12,s.nominalLength-8,x((w-s.width)/2+10),12,3+(s.nominalLength-8)/2);
    box('lock/'+side,'Blokada '+s.lockPart+' '+side,'steel',20,12,28,x((w-s.width)/2+15),20,s.length+14);
  }
  box('shaft','Reling synchronizacji','steel',s.shaftLength,6,6,w/2,20,s.length+14);
  if (s.innerFront) parts.push(trayInnerFrontPart(bounds,s.innerFront));
  return parts;
}
