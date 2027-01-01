import { pullOutTraySpec, pullOutTrayCutSizes, pullOutTrayParts } from './pull-out-tray.mjs';
import { selectNominalLength } from './drawer-nominal-length.mjs';
import { hasDrawerInnerFront, drawerInnerFrontCut, drawerInnerFrontParts } from './drawer-inner-front.mjs';
// Blum 2024/25, pp. 412–413, 420–421. Side-mounted BLUMOTION S only.
export const moventoLengths = Object.freeze({
  '760H': [250,270,300,320,350,380,400,420,450,480,500,520,550,600],
  '766H': [450,500,520,550,580,600,650,700,750]
});
export const moventoRecess = 13;
export const moventoLift = 28.5 - moventoRecess;
export const moventoTopGap = 7;
const eps=1e-7;
export const moventoTraySpec = (bounds, thickness, model, innerFront) => pullOutTraySpec(bounds, thickness, model, moventoLengths, innerFront);
export function moventoSpec(bounds, thickness, model, frontWall=true) {
  const w=(bounds.right-bounds.left)*10, h=(bounds.top-bounds.bottom)*10, d=(bounds.front-bounds.rear)*10;
  if (![w,h,d].every(Number.isFinite) || !Object.hasOwn(moventoLengths,model)
    || !Number.isInteger(thickness) || thickness<12 || thickness>16 || typeof frontWall!=='boolean'
    || (!frontWall && thickness<15)) return null;
  const innerWidth=w-42, outerWidth=innerWidth+2*thickness;
  // Match the conservative CubiCraft width, cam and wall constraints of TANDEM.
  const minHeight=Math.max(50,moventoRecess+thickness+(frontWall?1:32));
  const maxHeight=Math.floor((h-moventoLift-moventoTopGap+eps)*10)/10;
  const lengths=moventoLengths[model].filter(n=>n+3<=d+eps && n-10-2*thickness>0);
  if(innerWidth<150-eps || w>1168+eps || maxHeight<minHeight || !lengths.length) return null;
  return {model,innerWidth,outerWidth,minHeight,maxHeight,lengths};
}
export function moventoCutSizes(bounds,item) {
  if(item.variant==='tray') return pullOutTrayCutSizes(bounds,item,moventoLengths);
  if(item.variant==='drawer' && hasDrawerInnerFront(item)) return drawerInnerFrontCut(bounds,item,moventoCutSizes,moventoLift,moventoRecess);
  if(item.variant!=='drawer' || Object.hasOwn(item,'trayLock')
    || (Object.hasOwn(item,'frontWall') && typeof item.frontWall!=='boolean')) return null;
  const s=moventoSpec(bounds,item.thickness,item.runnerModel,item.frontWall??true);
  if(!s || !Number.isFinite(item.height) || item.height<s.minHeight || item.height>s.maxHeight+eps) return null;
  const nominalLength=selectNominalLength(s.lengths,item.nominalLength);
  if(nominalLength===null) return null;
  const t=item.thickness,l=nominalLength-10,h=item.height;
  return {...s,nominalLength,length:l,sideHeight:h,wallHeight:h-moventoRecess-t,bottomWidth:s.innerWidth,bottomLength:l,thickness:t};
}
export const moventoFits = (bounds,item) => !!moventoCutSizes(bounds,item);
export function moventoParts(bounds,item) {
  const s=moventoCutSizes(bounds,item);
  if(!s) return null;
  if(item.variant==='tray') return pullOutTrayParts(bounds,s);
  if(hasDrawerInnerFront(item)) return drawerInnerFrontParts(bounds,item,s,moventoParts);
  const w=(bounds.right-bounds.left)*10,t=s.thickness,h=s.sideHeight,l=s.length,n=s.nominalLength;
  const y=moventoLift,wallY=y+moventoRecess+t,parts=[];
  function box(key,name,material,sx,sy,sz,x,cy,z) {
    parts.push({key,name,material,size:[sx/10,sy/10,sz/10],center:[bounds.left+x/10,bounds.bottom+cy/10,bounds.front-z/10]});
  }
  box('bottom','Dno','board',s.bottomWidth,t,l,w/2,y+moventoRecess+t/2,l/2);
  if(item.frontWall!==false) box('front','Ścianka przednia skrzynki','board',s.innerWidth,s.wallHeight,t,w/2,wallY+s.wallHeight/2,t/2);
  box('back','Ścianka tylna','board',s.innerWidth,s.wallHeight,t,w/2,wallY+s.wallHeight/2,l-t/2);
  for(const [side,label,sign] of [['left','lewy',1],['right','prawy',-1]]) {
    const x=offset=>w/2+sign*(offset-w/2),edge=(w-s.outerWidth)/2;
    box('side/'+side,'Bok '+label,'board',t,h,l,x(edge+t/2),y+h/2,l/2);
    if(item.frontWall===false) {
      for(const [index,fraction] of [0.25,0.75].entries()) {
        box(`cam/${side}/${index}`,'Mimośród frontu · bok '+label,'steel',0.6,15,15,x(edge+t+0.3),wallY+s.wallHeight*fraction,34);
        parts.at(-1).shape='cam';
      }
    }
    // Simplified fitting envelopes, not manufacturing geometry.
    box('runner/'+side,'Prowadnica '+s.model+n+'0S '+label,'steel',8,20,n,x(4),10,3+n/2);
    box('track/'+side,'Profil wysuwny '+label,'steel',15,12,n-8,x(edge+t+7.5),12,3+(n-8)/2);
    box('support/'+side,'Podparcie dna '+label,'steel',15,9,n-10,x(edge+t+7.5),24,3+(n-10)/2);
    box('lock/'+side,'Sprzęgło T51.7601 '+label,'orange',35,12,48,x(edge+t+17.5),21,26);
    box('hook/'+side,'Hak tylny '+label,'steel',6,18,8,x(edge+t+7),39.5,l+4);
  }
  return parts;
}
// Selected dimensioned fixing points from Blum 2024/25 pp. 428–429
// and the MOVENTO planning brochure p. 26. The undimensioned optional rear
// screw and lower/alternative holes are not inferred. Pilot holes for wood
// screws, not the Euro-screw drilling pattern. Mount after cabinet assembly.
const moventoMountingOffsets = Object.freeze({
  '760H': {
    250:[37,69,197],270:[37,69,197],
    300:[37,69,261],320:[37,69,261],350:[37,69,261],
    380:[37,69,243,261,293],400:[37,69,243,261,293],420:[37,69,243,261,293],
    450:[37,69,243,261,293],480:[37,69,243,261,293],500:[37,69,243,261,293],
    520:[37,69,243,261,293],550:[37,69,243,261,293],600:[37,69,243,261,293]
  },
  '766H': {
    450:[37,69,243,261,293],
    500:[37,69,243,261,293,357],520:[37,69,243,261,293,357],
    550:[37,69,243,261,293,357],580:[37,69,243,261,293,357],600:[37,69,243,261,293,357],
    650:[37,69,243,261,293,357,453],700:[37,69,243,261,293,357,453],750:[37,69,243,261,293,357,453]
  }
});
export function moventoRunnerMountingPoints(item, member) {
  if(member!=='cabinet' || !Object.hasOwn(moventoLengths,item.runnerModel)
    || !moventoLengths[item.runnerModel].includes(item.nominalLength)) return [];
  return moventoMountingOffsets[item.runnerModel][item.nominalLength].map(offset=>({offset,height:38}));
}
