// Wooden internal drawers: dimensions in mm, cabinet bounds and parts in cm.
// A front belongs to the drawer, not to the cabinet's front division.
export const defaultDrawerInnerFront = Object.freeze({thickness:18,leftGap:2,rightGap:2,topOffset:0,setback:5});
const required = ['thickness','height','leftGap','rightGap','topOffset'];
const allowed = [...required,'setback'];
const eps = 1e-7;

export const hasDrawerInnerFront = item => item.variant !== 'tray' && Object.hasOwn(item,'innerFront');

function validFront(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && required.every(k => Object.hasOwn(value,k) && Number.isFinite(value[k]))
    && Object.keys(value).every(k => allowed.includes(k) && Number.isFinite(value[k]))
    && value.thickness >= 12 && value.thickness <= 30 && value.height > 0
    && value.leftGap >= 1 && value.rightGap >= 1 && (value.setback ?? 0) >= 0;
}

// Reserving front thickness and optional clearance also changes the runner
// fixing coordinates. A missing front does not change the original geometry.
export function drawerFrontSetback(item) {
  return item.innerFront ? item.innerFront.thickness + (item.variant === 'tray' ? 0 : item.innerFront.setback ?? 0) : 0;
}
export function drawerInnerFrontOpening(bounds, value) {
  if (value === undefined) return bounds;
  if (!validFront(value)) return null;
  const front = bounds.front - (value.thickness + (value.setback ?? 0))/10;
  return Number.isFinite(front) && front > bounds.rear ? {...bounds,front} : null;
}

// The entire box width must be covered. The panel must cover the bottom edge
// and provide sufficient material for attachment to the wall or cam fittings.
// A negative topOffset is allowed (finger access), subject to those limits.
export function drawerInnerFrontSpec(bounds,item,cut,lift,recess) {
  const value = item.innerFront;
  if (!cut || !validFront(value)) return null;
  const w=(bounds.right-bounds.left)*10, h=(bounds.top-bounds.bottom)*10;
  const width=w-value.leftGap-value.rightGap;
  const top=lift+item.height+value.topOffset, bottom=top-value.height;
  const boxEdge=(w-cut.outerWidth)/2, wallBottom=lift+recess+item.thickness;
  if (![w,h,width,top,bottom,boxEdge,wallBottom,cut.wallHeight].every(Number.isFinite)
    || width<=0 || value.leftGap>boxEdge+eps || value.rightGap>boxEdge+eps
    || bottom< -eps || bottom>lift+recess+eps || top>h-3+eps) return null;
  if (item.frontWall === false) {
    // Existing cam mechanism requires 15–19 mm stock and adequate height.
    if (item.thickness<15 || item.thickness>19 || cut.wallHeight<32
      || top<wallBottom+0.75*cut.wallHeight+2.5-eps
      || bottom>wallBottom+0.25*cut.wallHeight-2.5+eps) return null;
  } else if (Math.min(top,wallBottom+cut.wallHeight)-Math.max(bottom,wallBottom)<15-eps) return null;
  return {...value,width,top,bottom,setback:value.setback??0};
}

// Reuse the unmodified system-specific cut/part calculations in a shorter
// opening. Removing innerFront before calling the system avoids recursion.
export function drawerInnerFrontCut(bounds,item,calculate,lift,recess) {
  const {innerFront,...box}=item;
  if (innerFront === undefined) return null;
  const opening=drawerInnerFrontOpening(bounds,innerFront);
  if (!opening) return null;
  const cut=calculate(opening,box);
  const front=drawerInnerFrontSpec(bounds,item,cut,lift,recess);
  return front ? {...cut,innerFront:front} : null;
}
export function drawerInnerFrontPart(bounds,front) {
  return {key:'innerFront',name:'Front wewnętrzny szuflady',material:'board',axis:'z',
    size:[front.width/10,front.height/10,front.thickness/10],
    center:[bounds.left+(front.leftGap+front.width/2)/10,
      bounds.bottom+(front.bottom+front.height/2)/10,
      bounds.front-(front.setback+front.thickness/2)/10]};
}
export function drawerInnerFrontParts(bounds,item,cut,calculateParts) {
  const {innerFront,...box}=item;
  const parts=calculateParts(drawerInnerFrontOpening(bounds,innerFront),box);
  return parts ? [...parts,drawerInnerFrontPart(bounds,cut.innerFront)] : null;
}
