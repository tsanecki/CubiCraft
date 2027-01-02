import { cornerOpening } from './corner-opening.mjs';

const EPS=1e-7;
const fail=error=>({error});
const overlap=(a,b,c,d)=>Math.min(b,d)-Math.max(a,c)>EPS;
const mm=cm=>cm*10;
const fullSupport=(members,body)=>members?.some(m=>!m.vertical && m.rear<=body.rear+EPS && m.front>=body.front-EPS);

// Inputs already passed the shared cornerSystem schema/root-space checks.
// This is a conservative, static planning aid, not an installation certificate.
export function magicCornerFit(model,item,context) {
  if(item.upperShelfHeight!=='auto'&&!Number.isFinite(item.upperShelfHeight))return fail('Nieprawidłowa wysokość górnej półki.');
  const {fronts,body,post,outerWidth,upperSupports,lowerSupports}=context;
  const right=model.side==='right';
  const movable=fronts.filter(f=>f.type==='front' && ['left','right','pullout'].includes(f.opening));
  const pairs=[];
  for(const door of movable){
    const left=fronts.filter(f=>f.type==='front' && f.opening==='fixed' && f.bottom<=door.bottom+EPS && f.top>=door.top-EPS && door.left-f.right>=-EPS && door.left-f.right<=1.8+EPS);
    const r=fronts.filter(f=>f.type==='front' && f.opening==='fixed' && f.bottom<=door.bottom+EPS && f.top>=door.top-EPS && f.left-door.right>=-EPS && f.left-door.right<=1.8+EPS);
    if(left.length && r.length)return fail('Front wymaga jednoznacznej strony blendy.');
    const list=left.length?left:r;
    if(!list.length)continue;
    const gap=f=>left.length?door.left-f.right:f.left-door.right;
    list.sort((a,b)=>gap(a)-gap(b));
    if(list.length>1 && Math.abs(gap(list[0])-gap(list[1]))<EPS)return fail('Niejednoznaczna blenda.');
    pairs.push({door,blind:list[0],right:Boolean(left.length)});
  }
  if(pairs.length!==1)return fail('Wymagany jeden front ruchomy z sąsiednią blendą.');
  const pair=pairs[0], {door,blind}=pair;
  if(pair.right!==right)return fail('Wariant przeznaczony do otworu po przeciwnej stronie.');
  const pullout=door.opening==='pullout';
  if((model.mount==='pullout'&&!pullout)||(model.mount==='hinged'&&pullout))return fail(model.mount==='pullout'?'Wymagany front wyciągany.':'Wymagany front na zawiasach.');
  if(!pullout && door.opening!==(right?'left':'right'))return fail('Zawias musi znajdować się po stronie blendy.');
  const opening=cornerOpening({fronts,body,post,frontId:door.id});
  if(opening.error)return opening;
  if(opening.blindFrontId!==blind.id || opening.side!==(right?'left':'right'))return fail('Nie można jednoznacznie ustalić otworu.');
  const standard=opening.mountingType==='standard';
  if(!pullout && opening.angle<(model.minAngle??90)-EPS)return fail(`Wymagany kąt otwarcia min. ${model.minAngle??90}° (kontrola poglądowa).`);
  if(door.bottom>body.bottom+.5+EPS || door.top<body.top-.5-EPS)return fail('Front musi obejmować wysokość wnętrza.');
  const w=mm(body.right-body.left), d=mm(body.front-body.rear), h=mm(body.top-body.bottom);
  if(w<model.minWidth-EPS || (model.maxWidth!==undefined && w>model.maxWidth+EPS))return fail(`Wymagana szerokość wnętrza ${model.minWidth}${model.maxWidth?`–${model.maxWidth}`:' min.'} mm.`);
  if(model.minOuterWidth && (mm(outerWidth)<model.minOuterWidth-EPS || (model.maxOuterWidth && mm(outerWidth)>model.maxOuterWidth+EPS)))return fail(`Wymagana szerokość korpusu ${model.minOuterWidth}${model.maxOuterWidth?`–${model.maxOuterWidth}`:' min.'} mm.`);
  const minDepth=standard?(model.standardDepth??model.minDepth):model.minDepth;
  if(d<minDepth-EPS)return fail(`Wymagana głębokość wnętrza min. ${minDepth} mm.`);
  if(h<model.minHeight-EPS || (model.maxHeight!==undefined&&h>model.maxHeight+EPS))return fail(`Wymagana wysokość wnętrza ${model.minHeight}${model.maxHeight?`–${model.maxHeight}`:' min.'} mm.`);
  // Nominal leaf width can differ by up to 5 mm due to cabinet reveals.
  // REJS A-only entries intentionally do not invent a nominal leaf limit.
  const leaf=mm(door.right-door.left);
  if(!model.doorLabel && (leaf<model.door-5-EPS || (model.maxDoor && leaf>model.maxDoor+EPS)))return fail(`Wymagany front nominalny ${model.door}${model.maxDoor?`–${model.maxDoor}`:' lub szerszy'} mm.`);
  if(pullout && model.pulloutDoorRange && (leaf<model.pulloutDoorRange[0]-5-EPS || leaf>model.pulloutDoorRange[1]+EPS))return fail(`Front wyciągany ${model.pulloutDoorRange.join('–')} mm, wymagany zestaw mocowania frontu.`);
  if(model.minOpening!==null && mm(opening.width)<model.minOpening-EPS)return fail(`Wymagane światło otworu min. ${model.minOpening} mm (kontrola zachowawcza).`);
  if(!fullSupport(lowerSupports,body))return fail('Wymagany pełny dolny wieniec (konserwatywna reguła montażu).');
  if(model.topSupport&&!fullSupport(upperSupports,body))return fail('Corner Front wymaga również podparcia górnego.');
  if(model.manufacturer==='REJS'&&model.standardDepth&&standard&&mm(post.front-post.rear)>70+EPS)return fail('REJS Corner Comfort: słupek maks. 70 mm głębokości.');
  // Schematic fixed-size basket envelopes. Do not stretch to fill a larger cabinet.
  // X is measured from the opening-side wall; Z uses the real front plane.
  const x=u=>right?body.right-u:body.left+u;
  const fw=model.frontBasket[0]/10, fd=model.frontBasket[1]/10;
  const rw=model.rearBasket[0]/10, rd=model.rearBasket[1]/10;
  const clearance=.8, frontOffset=1.5;
  const edge=right?opening.right:opening.left;
  const start=Math.max(clearance,Math.abs(x(0)-edge)+clearance);
  if(start+fw+clearance>Math.abs(x(0)-(right?opening.left:opening.right))+EPS)return fail('Brak miejsca na poglądowy przedni kosz w świetle otworu.');
  // Place the second basket next to the first, behind the blind zone at least
  // in part; a post forces it entirely beyond the seam.
  const seam=Math.abs(x(0)-(right?door.left:door.right));
  const postEnd=post?Math.abs(x(0)-(right?post.left:post.right)):0;
  const rearStart=Math.max(start+fw+2,model.minWidth/10-clearance-rw,post?Math.max(seam,postEnd)+clearance:0);
  if(rearStart+rw<=seam+clearance)return fail('Brak miejsca na poglądowy kosz za blendą.');
  const frameHeight=(model.topSupport?body.top-body.bottom:model.minHeight/10)-.2;
  const bottom=body.bottom+5;
  const upper=item.upperShelfHeight==='auto'?body.bottom+frameHeight*.65:body.bottom+item.upperShelfHeight;
  if(upper<bottom+12-EPS || upper+6>body.bottom+frameHeight+EPS)return fail('Poglądowa wysokość górnej półki poza mechanizmem.');
  const boxes=[];
  function box(u,y,v,wx,hy,dz,material){boxes.push({center:[x(u),y,body.front-v],size:[wx,hy,dz],material});}
  for(const [u,bw,bd] of [[start,fw,fd],[rearStart,rw,rd]]){
    const v=frontOffset;
    for(const y of [bottom,upper]){
      box(u+bw/2,y+.4,v+bd/2,bw,.8,bd,model.wire?'wireFloor':'floor');
      for(const level of model.wire?[2,4.7]:[4.7]){
        for(const z of [v+.25,v+bd-.25])box(u+bw/2,y+level,z,bw,.6,.5,'metal');
        for(const a of [u+.25,u+bw-.25])box(a,y+level,v+bd/2,.5,.6,bd,'metal');
      }
      for(const a of [u+.25,u+bw-.25])for(const z of [v+.25,v+bd-.25])box(a,y+2.7,z,.5,4.6,.5,'metal');
    }
    // Uprights on the rear edge; bottom supports are represented schematically.
    for(const a of [u+.6,u+bw-.6])box(a,body.bottom+frameHeight/2,v+bd-.6,1.2,frameHeight,1.2,'metal');
    box(u+bw/2,body.bottom+1,v+bd/2,bw,2,2,'metal');
  }
  // Schematic front fixing brackets are displayed only with a pullout front.
  if(pullout)for(const y of [bottom+2,upper+2])box(start+fw/2,y,frontOffset/2,fw,1.8,frontOffset,'metal');
  // Rail across both basket groups, behind their front edge, within the envelope.
  const railDepth=Math.max(fd,rd)+frontOffset;
  box((start+rearStart+rw)/2,body.bottom+1,railDepth-.6,rearStart+rw-start,2,1.2,'metal');
  for(const b of boxes){
    const [cx,cy,cz]=b.center,[sx,sy,sz]=b.size;
    const a={left:cx-sx/2,right:cx+sx/2,bottom:cy-sy/2,top:cy+sy/2,rear:cz-sz/2,front:cz+sz/2};
    if(a.left<body.left-EPS||a.right>body.right+EPS||a.bottom<body.bottom-EPS||a.top>body.top+EPS||a.rear<body.rear-EPS||a.front>body.front+EPS)return fail('Poglądowy obrys mechanizmu wykracza poza korpus.');
    if(post&&overlap(a.left,a.right,post.left-.2,post.right+.2)&&overlap(a.bottom,a.top,post.bottom,post.top)&&overlap(a.rear,a.front,post.rear-.2,post.front+.2))return fail('Poglądowy mechanizm koliduje ze słupkiem.');
  }
  return {model,opening,aperture:mm(opening.width),bottom,upper,body,boxes,verifiedMotion:false,verifiedGeometry:false};
}
