import { hasDrawerInnerFront, drawerInnerFrontCut, drawerInnerFrontParts } from './drawer-inner-front.mjs';
import { selectNominalLength } from './drawer-nominal-length.mjs';
import { pullOutTraySpec, pullOutTrayCutSizes, pullOutTrayParts } from './pull-out-tray.mjs';
export const tandemTraySpec = (bounds, thickness, model, innerFront) => pullOutTraySpec(bounds, thickness, model, tandemLengths, innerFront);

// Blum catalogue 2024/25, pp. 434-435 and 442-443.
// All catalogue and stored drawer dimensions are mm; scene bounds are cm.
export const tandemLengths = Object.freeze({
  '560H': [250,270,300,320,350,380,400,420,450,480,500,520,550,600],
  '560F': [250,270,300,350,400,450,500,550,600]
});
export const tandemRecess = 13;
// Minimum underside of bottom: 27.5 mm; recess measured from side lower edge.
export const tandemLift = 27.5 - tandemRecess;
export const tandemTopGap = 7;
const eps = 1e-7;
export function tandemSpec(bounds, thickness, frontWall = true) {
  const w = (bounds.right - bounds.left)*10;
  const h = (bounds.top - bounds.bottom)*10;
  const d = (bounds.front - bounds.rear)*10;
  if (![w,h,d,thickness].every(Number.isFinite) || !Number.isInteger(thickness) || thickness < 11 || thickness > 19 || (!frontWall && thickness < 15)) return null;
  const model = thickness <= 16 ? '560H' : '560F';
  const innerWidth = w - (model === '560H' ? 42 : 49);
  const outerWidth = innerWidth + 2*thickness;
  // 150 mm inside width is a conservative modelling limit for two couplings.
  const minHeight = Math.max(50, tandemRecess + thickness + (frontWall ? 1 : 32));
  const maxHeight = Math.floor((h - tandemLift - tandemTopGap + eps)*10)/10;
  const lengths = tandemLengths[model].filter(n => n+3 <= d+eps && n-10-2*thickness > 0);
  if (innerWidth < 150-eps || w > 1168+eps || maxHeight < minHeight || !lengths.length) return null;
  return { model, innerWidth, outerWidth, minHeight, maxHeight, lengths };
}
export function tandemFits(bounds, item) {
  if (item.variant === 'tray') return !!pullOutTrayCutSizes(bounds,item,tandemLengths);
  if (item.variant !== undefined && item.variant !== 'drawer') return false;
  if (hasDrawerInnerFront(item)) return !!tandemCutSizes(bounds,item);
  const s = tandemSpec(bounds, item.thickness, item.frontWall ?? true);
  return !!s && (!Object.hasOwn(item, 'frontWall') || typeof item.frontWall === 'boolean')
    && (item.frontWall !== false || item.thickness >= 15) && Number.isFinite(item.height) && item.height >= s.minHeight && item.height <= s.maxHeight+eps && selectNominalLength(s.lengths, item.nominalLength) !== null;
}
export function tandemCutSizes(bounds, item) {
  if (item.variant === 'tray') return pullOutTrayCutSizes(bounds,item,tandemLengths);
  if (hasDrawerInnerFront(item)) return drawerInnerFrontCut(bounds,item,tandemCutSizes,tandemLift,tandemRecess);
  if (!tandemFits(bounds,item)) return null;
  const s = tandemSpec(bounds,item.thickness,item.frontWall ?? true);
  const n = selectNominalLength(s.lengths, item.nominalLength);
  const t = item.thickness, h = item.height, l = n-10;
  return { ...s, length:l, sideHeight:h, wallHeight:h-tandemRecess-t, bottomWidth:s.innerWidth, bottomLength:l, thickness:t };
}
export function tandemParts(bounds,item) {
  const s = tandemCutSizes(bounds,item);
  if (!s) return null;
  if (item.variant === 'tray') return pullOutTrayParts(bounds,s);
  if (hasDrawerInnerFront(item)) return drawerInnerFrontParts(bounds,item,s,tandemParts);
  const w = (bounds.right-bounds.left)*10, t=s.thickness, h=s.sideHeight, l=s.length;
  const n=l+10, y=tandemLift, wallY=y+tandemRecess+t;
  const parts=[];
  function box(key,name,material,sx,sy,sz,x,cy,z) {
    parts.push({key,name,material,size:[sx/10,sy/10,sz/10],center:[bounds.left+x/10,bounds.bottom+cy/10,bounds.front-z/10]});
  }
  box('bottom','Dno','board',s.bottomWidth,t,l,w/2,y+tandemRecess+t/2,l/2);
  if (item.frontWall !== false) box('front','Ścianka przednia skrzynki','board',s.innerWidth,s.wallHeight,t,w/2,wallY+s.wallHeight/2,t/2);
  box('back','Ścianka tylna','board',s.innerWidth,s.wallHeight,t,w/2,wallY+s.wallHeight/2,l-t/2);
  for (const [side,label,sign] of [['left','lewy',1],['right','prawy',-1]]) {
    const x = offset => w/2 + sign*(offset-w/2);
    const edge=(w-s.outerWidth)/2;
    box('side/'+side,'Bok '+label,'board',t,h,l,x(edge+t/2),y+h/2,l/2);
    if (item.frontWall === false) {
      const cap = 0.6;
      for (const [index, fraction] of [0.25, 0.75].entries()) {
        box(`cam/${side}/${index}`, 'Mimośród frontu · bok '+label, 'steel',
          cap,15,15,x(edge+t+cap/2),wallY+s.wallHeight*fraction,34);
        parts.at(-1).shape = 'cam';
      }
    }
    // Simplified concealed runner assembly; catalogue mounting holes are computed separately.
    box('runner/'+side,'Prowadnica '+s.model+' '+label,'steel',8,20,n,x(4),10,3+n/2);
    box('track/'+side,'Profil wysuwny '+label,'steel',15,12,n-8,x(edge+t+7.5),12,3+(n-8)/2);
    box('support/'+side,'Podparcie dna '+label,'steel',15,9,n-10,x(edge+t+7.5),23,3+(n-10)/2);
    box('lock/'+side,'Sprzęgło T51.1700.04 '+label,'orange',35,12,48,x(edge+t+17.5),20,26);
    box('hook/'+side,'Hak tylny '+label,'steel',6,18,8,x(edge+t+7),38.5,l+4);
  }
  return parts;
}
