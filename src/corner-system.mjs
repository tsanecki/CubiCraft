import { cornerSystemModel, cornerAxles } from './corner-system-catalog.mjs';
import { cornerOpening } from './corner-opening.mjs';
import { magicCornerFit } from './magic-corner.mjs';

const EPS=1e-7;
const mm=cm=>cm*10;
const cm=mm=>mm/10;
const within=(value,min,max)=>value>=min-EPS && value<=max+EPS;
const fail=error=>({error});
const overlaps=(a,b,c,d)=>Math.min(b,d)-Math.max(a,c)>EPS;

// Catalogue checks are independent of the approximate visual geometry. A result
// with no error means the checked dimensions agree, not certified installation.
// Only the entire cabinet interior is supported in this first revision.
export function cornerSystemFit(item, bounds) {
  const model=cornerSystemModel(item?.modelId);
  if (!model || item.type!=='cornerSystem' || Object.keys(item).length!==3
      || !(item.upperShelfHeight==='auto' || Number.isFinite(item.upperShelfHeight))) return fail('Nieprawidłowy system narożny.');
  const context=bounds?.cornerContext;
  if (!context) return fail('System narożny wymaga całego wnętrza szafki, bez podziałów.');
  const {fronts,post,outerWidth,bodyDepth,frontInset,body,sideThickness,upperSupports,lowerSupports}=context;
  if (['left','right','bottom','top','rear','front'].some(k=>!Number.isFinite(bounds[k]) || Math.abs(bounds[k]-body[k])>EPS))
    return fail('System narożny wymaga wnętrza bez marginesów.');
  if(model.magicCorner)return magicCornerFit(model,item,context);
  const candidates=fronts.filter(f=>f.type==='front' && ['left','right'].includes(f.opening));
  // Require adjacent fixed/movable leaves, not a remote fixed panel across a gap.
  const matches=candidates.flatMap(door=>{
    const gap=blind=>door.opening==='left'?door.left-blind.right:blind.left-door.right;
    const adjacent=fronts.filter(blind=>blind.type==='front' && blind.opening==='fixed'
      && within(gap(blind),0,1.8) && blind.bottom<=door.bottom+EPS && blind.top>=door.top-EPS);
    adjacent.sort((a,b)=>gap(a)-gap(b));
    // Only the nearest fixed leaf is the hinge mounting reference. Ties
    // remain ambiguous; more distant fixed leaves are not extra matches.
    return adjacent.filter(blind=>gap(blind)<=gap(adjacent[0])+EPS).map(blind=>({door,blind}));
  });
  if(matches.length!==1) return fail('Wymagany jeden jednoznaczny front ruchomy z sąsiednią blendą.');
  const {door,blind}=matches[0];
  const right=model.side==='right';
  if (door.opening !== (right?'left':'right')) return fail('Wariant przeznaczony do otworu po przeciwnej stronie.');
  const opening=cornerOpening({fronts,body,post,frontId:door.id});
  if(opening.error) return opening;
  if(opening.blindFrontId!==blind.id) return fail('Nie można jednoznacznie ustalić blendy.');
  const standard=opening.mountingType==='standard';
  if (door.bottom > body.bottom+.5+EPS || door.top < body.top-.5-EPS) return fail('Front ruchomy musi obejmować wysokość wnętrza.');
  const width=mm(body.right-body.left),height=mm(body.top-body.bottom),depth=mm(body.front-body.rear);
  const nominal=mm(door.right-door.left);
  // Overlay reveal may make the actual board narrower than the nominal module.
  if(!within(nominal,model.door-5,model.door)) return fail(`Wymagana nominalna szerokość frontu ${model.door} mm (tolerancja modelu 5 mm na szczeliny).`);
  if(width<model.minWidth-EPS) return fail(`Wymagane światło korpusu min. ${model.minWidth} mm.`);
  if (standard && !post) return fail('Wymagany słupek montażowy.');
  if (!standard && post) return fail('Dla wariantu z zawiasem równoległym usuń słupek; układ łączony nie jest zweryfikowany.');
  // Structural A is measured to the inner side of the cabinet, not the door
  // envelope with the hinge's measured intrusion already subtracted.
  const edge=standard?(right?post.right:post.left):(right?blind.right:blind.left);
  const aperture=mm(right?body.right-edge:edge-body.left);
  // Additional fixed leaves on the blind side are allowed. A different leaf
  // inside the structural aperture, however, must not be counted as free space.
  const apertureLeft=right?edge:body.left, apertureRight=right?body.right:edge;
  if(fronts.some(f=>f!==door && f!==blind
    && overlaps(f.left,f.right,apertureLeft,apertureRight)
    && overlaps(f.bottom,f.top,body.bottom,body.top)))
    return fail('Inny front zasłania otwór konstrukcyjny systemu narożnego.');
  let axleRange=null;
  if(model.family==='Trigon'){
    if(mm(outerWidth)<model.minOuterWidth-EPS) return fail(`Minimalna szerokość zewnętrzna ${model.minOuterWidth} mm.`);
    if(!within(mm(bodyDepth),550,580)) return fail('Trigon: głębokość boków 550–580 mm wg rysunku Ninka 2024.');
    if(!sideThickness.every(t=>within(mm(t),16,19))) return fail('Trigon: grubość boków 16–19 mm wg rysunku Ninka.');
    if(height<model.minHeight-EPS) return fail('Trigon: wysokość w świetle min. 611 mm.');
    const minDepth=standard?(frontInset?510:490):505;
    if(depth<minDepth-EPS) return fail(`Trigon: głębokość w świetle min. ${minDepth} mm.`);
    if(standard && (!within(mm(post.right-post.left),32,38)||!within(mm(post.front-post.rear),60,80))) return fail('Trigon: słupek 32–38 × 60–80 mm.');
    if(standard && Math.abs(body.front-post.front)>.2+EPS) return fail('Trigon: słupek przy przedniej krawędzi wnętrza (tolerancja modelu 2 mm).');
    if(standard && opening.angle<110-EPS) return fail('Trigon: zawias standardowy 110° lub o większym kącie otwarcia.');
    if(aperture<(standard?model.minOpeningPost:model.minOpeningParallel)-EPS) return fail('Trigon: za mały otwór konstrukcyjny A.');
  }else{
    if(mm(outerWidth)<model.referenceOuterWidth-EPS) return fail(`LeMans II: minimalna szerokość zewnętrzna z katalogu Peka ${model.referenceOuterWidth} mm.`);
    if(depth<model.minDepth-EPS || opening.angle<model.minAngle-EPS) return fail('LeMans II: min. 500 mm głębokości i 85° otwarcia.');
    if(sideThickness.some(t=>mm(t)<16-EPS)) return fail('LeMans II: boki min. 16 mm.');
    axleRange=cornerAxles.find(([min,max])=>within(height,min,max));
    if(!axleRange) return fail('LeMans II: brak pasującej osi (600–900 mm).');
    // Drawing MA 405519 specifies A for the post. For the parallel variant
    // the same nominal clear width is only a conservative lower threshold;
    // the manufacturer gives no upper A limit for this mounting arrangement.
    if(standard && !within(aperture,...model.openingRange)) return fail(`LeMans II: wymiar A ${model.openingRange.join('–')} mm (bez odejmowania zawiasu).`);
    if(!standard && aperture<model.openingRange[0]-EPS) return fail('LeMans II: za mały otwór konstrukcyjny.');
    if(standard && (mm(post.right-post.left)>65+EPS || mm(post.front-post.rear)>70+EPS)) return fail('LeMans II: słupek maks. 65 × 70 mm.');
  }
  // Approximate silhouette has fixed catalogue-reference span, not rescaled
  // to fit larger cabinets. The front notch leaves the post/hinge area open.
  const referenceWidth=cm(model.minWidth), referenceDepth=model.family==='Trigon'?49:50;
  const originX=right?body.right:body.left, direction=right?-1:1;
  const x=u=>originX+direction*u, z=v=>body.front-v;
  const seam=right?originX-edge:edge-originX;
  const notch=standard?Math.max(11,body.front-post.rear+2):11;
  const notchBlind=standard?Math.max(4,post.right-post.left+1):4;
  // x distance from the open-side inner wall, z distance from front edge.
  const w=referenceWidth-2, d=referenceDepth-2;
  if(seam<12 || seam+notchBlind+5>=w-13 || notch>=d-8) return fail('Brak miejsca na poglądowy obrys mechanizmu przy krawędzi otworu.');
  const outline=model.family==='Trigon'
    ? [[1,6],[3,15],[9,31],[17,d-3],[28,d],[w-20,d],[w-8,d-3],[w,d-13],[w,8],[w-3,4],[seam+notchBlind+4,4],[seam+notchBlind,notch],[seam-4,notch],[seam-9,3],[5,3]]
    : [[1,12],[4,25],[13,d-5],[25,d],[seam-5,d-7],[seam+6,d-9],[w-13,d],[w-3,d-7],[w,18],[w-4,7],[w-13,3],[seam+notchBlind+5,6],[seam+notchBlind,notch],[seam-5,notch],[seam-12,5],[5,5]];
  // The documented LeMans axis is X from the outer opening-side edge, 53 mm
  // from the front. Trigon shaft is an illustrative position behind the notch.
  const axisX=model.family==='LeMans II'?x(cm(model.axisX)-sideThickness[right?1:0]):x(seam);
  const axisZ=z(model.family==='LeMans II'?cm(model.axisZ):notch+2);
  if(axisX<body.left+1 || axisX>body.right-1 || axisZ<body.rear+1 || axisZ>body.front-1) return fail('Brak miejsca na oś mechanizmu.');
  const supports=(members)=>members.some(m=>axisZ>=m.rear+0.5-EPS && axisZ<=m.front-0.5+EPS);
  // The axis needs solid material above and below. Restrict a rail-mounted
  // LeMans to the documented min. 60 mm horizontal top member.
  if(model.family==='LeMans II' && (!supports(upperSupports.filter(m=>!m.vertical && m.front-m.rear>=6-EPS)) || !supports(lowerSupports.filter(m=>!m.vertical)))) return fail('LeMans II: brak podparcia osi (górny wieniec lub pozioma trawersa min. 60 mm).');
  const bottom=body.bottom+8, upper=item.upperShelfHeight==='auto'?body.bottom+(body.top-body.bottom)*0.58:body.bottom+item.upperShelfHeight;
  if(upper<bottom+12-EPS || upper+5>body.top+EPS) return fail('Poglądowa wysokość górnej półki poza wnętrzem.');
  const polygon=outline.map(([u,v])=>[x(u),z(v)]);
  if(polygon.some(([px,pz])=>!within(px,body.left,body.right)||!within(pz,body.rear,body.front))) return fail('Poglądowy obrys półki wykracza poza korpus.');
  // Polygon/rectangle intersection (including edges); no blanket exception
  // to the existing post collision rule for general library objects.
  const paddedPost=post&&{left:post.left-.25,right:post.right+.25,rear:post.rear-.25,front:post.front+.25};
  if(post && (polygonRectOverlap(polygon,paddedPost) || (overlaps(axisX-1,axisX+1,post.left,post.right)&&overlaps(axisZ-1,axisZ+1,post.rear,post.front)))) return fail('Poglądowy model koliduje ze słupkiem.');
  return {model,opening,aperture,axleRange,polygon,axisX,axisZ,bottom,upper,body,verifiedMotion:false,verifiedGeometry:false};
}

// Clip polygon to the rectangle, then test for positive intersection area.
export function polygonRectOverlap(points,rect) {
  let poly=points;
  for(const [axis,limit,sign] of [[0,rect.left,1],[0,rect.right,-1],[1,rect.rear,1],[1,rect.front,-1]]){
    const next=[];
    for(let i=0;i<poly.length;i++){
      const a=poly[i],b=poly[(i+1)%poly.length],da=(a[axis]-limit)*sign,db=(b[axis]-limit)*sign;
      if(da>=0)next.push(a);
      if((da<0)!==(db<0)){const t=da/(da-db);next.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);}
    }
    poly=next;
  }
  return Math.abs(poly.reduce((sum,p,i)=>{const q=poly[(i+1)%poly.length];return sum+p[0]*q[1]-q[0]*p[1];},0))>EPS;
}

// Removed scene parts are stored outside the cabinet geometry schema. Never
// accept a cabinet that only appears to have its mounting supports in that schema.
export function cornerSystemRemovedPartsError(cabinet, removedParts) {
  if (cabinet?.type !== 'cabinet' || cabinet.interior?.items?.[0]?.type !== 'cornerSystem') return '';
  if ((removedParts ?? []).some(key => /^(?:body|fronts|interior)(?:\/|$)/.test(key)))
    return 'Usuń system narożny przed usunięciem części korpusu lub frontów. Możesz je ukryć bez zmiany konstrukcji.';
  return '';
}
