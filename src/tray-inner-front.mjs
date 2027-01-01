// All dimensions in mm; bounds and generated parts in cm.
export const defaultTrayInnerFront = Object.freeze({thickness:18,height:50,leftGap:2,rightGap:2,topOffset:0});
const keys = Object.keys(defaultTrayInnerFront);
export function trayInnerFrontSpec(bounds, value, trayTop, trayWidth, trayThickness) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
    || Object.keys(value).length !== keys.length || !keys.every(k => Object.hasOwn(value,k) && Number.isFinite(value[k]))) return null;
  const {thickness,height,leftGap,rightGap,topOffset} = value;
  const w=(bounds.right-bounds.left)*10, h=(bounds.top-bounds.bottom)*10;
  const width=w-leftGap-rightGap, top=trayTop+topOffset, bottom=top-height;
  // Leave 2 mm at the bottom, 3 mm overhead, and preserve full overlap with the tray edge.
  // At least 1 mm clearance per side; the mask must cover the entire tray width.
  if (![w,h,trayTop,trayWidth,trayThickness].every(Number.isFinite)
    || thickness<12 || thickness>30 || leftGap<1 || rightGap<1 || topOffset<0
    || height<=0 || bottom<2-1e-7 || top>h-3+1e-7
    || bottom>trayTop-trayThickness+1e-7
    || leftGap>(w-trayWidth)/2+1e-7 || rightGap>(w-trayWidth)/2+1e-7) return null;
  return {...value,width,top,bottom};
}
export function trayInnerFrontPart(bounds, spec) {
  return {key:'innerFront',name:'Front wewnętrzny tacki',material:'board',
    size:[spec.width/10,spec.height/10,spec.thickness/10],
    center:[bounds.left+(spec.leftGap+spec.width/2)/10,
      bounds.bottom+(spec.bottom+spec.height/2)/10,bounds.front-spec.thickness/20]};
}
