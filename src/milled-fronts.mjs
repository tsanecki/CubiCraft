// Visual approximations of the Opti-Front milled MDF catalog, not CNC data.
// Source: https://opti-front.pl/fronty-typ/fronty-frezowane/
// Dimensions in cm. Each entry: code, stock thickness, frame, recess depth,
// contour, radius, bevel width. Some decorative sections are approximated.
const rows = [
  [201,1.8,7,.4,'rect',0,.4], [202,1.8,7,.4,'rails',0,.4],
  [203,1.8,7,.4,'rect',0,.12], [204,1.8,7,.4,'rails',0,.12],
  [301,1.8,7,.9,'rect',0,1.2], [302,1.8,7,.6,'rect',0,.6],
  [303,1.8,7,.6,'rect',0,.35], [304,1.8,7,.6,'rect',0,.9],
  [305,1.8,7,.6,'rect',0,1.4], [401,1.8,8,.7,'rect',0,1.5],
  [402,1.8,8,.7,'rect',0,1], [403,1.8,8,.7,'arch',0,1.5],
  [404,1.8,8,.7,'arch',0,1], [405,1.8,5.5,.4,'vertical',0,.3],
  [406,1.8,8.9,.9,'rect',0,2], [407,1.8,7,.7,'rect',0,1.1],
  [501,1.8,7,.7,'horizontal',0,.7], [502,2.2,2,.4,'rect',0,.4],
  [503,1.8,2,.4,'rect',0,.15], [508,1.8,6.5,.8,'rect',0,1.5],
  [509,1.8,2,.6,'rect',0,.3], [526,1.8,5,.4,'rect',0,.4],
  [527,2.2,5,.4,'rect',0,.8], [528,1.8,3.5,.6,'diamond',0,.6],
  [601,1.8,5,.4,'round',5,.4], [602,1.8,5,.6,'round',5,.6],
  [603,1.8,5,.4,'round',5,.15], [604,1.8,5,.6,'round',4.5,.9],
  [605,1.8,10,.5,'round',10,.5], [606,1.8,5,.4,'round',10,.4],
  [607,1.8,5,.4,'circle',0,.4], [608,2.2,5,.6,'circle',0,.7],
  [609,1.8,5,.4,'arch',0,.4], [610,1.8,5,.4,'arch',0,.15],
  [611,1.8,5,.4,'roundTop',5,.4], [612,1.8,5,.4,'arch',0,.8],
  [613,1.8,5,.4,'roundTop',5,.15], [614,1.8,5,.4,'round',5,.8],
  [615,2.2,2,.4,'round',5,.4], [616,2.2,2,.4,'round',4.5,.8],
  [617,1.8,5.5,.6,'vertical',0,.5], [618,1.8,5,.7,'oval',0,1.5],
  [619,2.2,2,.4,'arch',0,.4], [620,2.2,2,.4,'capsule',0,.4],
  [621,2.2,5,.4,'capsule',0,.4], [622,1.8,7,.4,'rect',0,.8],
  [623,1.8,7,.4,'rect',0,1.2], [624,1.8,7,.9,'rect',0,1.5],
  [625,1.8,7,.9,'rect',0,1.1], [626,1.8,7,.6,'rect',0,.6],
  [627,1.8,7,.6,'rect',0,1.2], [628,1.8,2,.4,'rect',0,.3],
  [629,1.8,2,.4,'rect',0,.7], [631,1.8,2,.4,'rect',0,.28],
  [632,2.2,2,.4,'rect',0,.28], [633,1.8,7,.6,'horizontal',0,1.1]
];
export const milledFrontCatalog = Object.freeze(rows.map(([code,depth,border,relief,contour,radius,bevel]) =>
  Object.freeze({id:'optifront-f'+code,name:'Optifront F'+code,manufacturer:'Optifront',
    kind:'milled',depth,border,relief,contour,radius,bevel,code})));

// Counterclockwise contours in front-local XY (origin at lower left).
function arc(points,cx,cy,rX,rY,a,b,steps=12) {
  for(let i=0;i<=steps;i++) {
    const t=a+(b-a)*i/steps;
    const p=[cx+rX*Math.cos(t),cy+rY*Math.sin(t)];
    const last=points.at(-1);
    if(!last || Math.hypot(p[0]-last[0],p[1]-last[1])>1e-8) points.push(p);
  }
}
function contour(kind,x,y,w,h,r) {
  const p=[];
  if(kind==='oval'||kind==='circle') {
    const rx=kind==='circle'?Math.min(w,h)/2:w/2, ry=kind==='circle'?rx:h/2;
    arc(p,x+w/2,y+h/2,rx,ry,0,Math.PI*2,64);
    p.pop(); return p;
  }
  if(kind==='diamond') return [[x+w/2,y],[x+w,y+h/2],[x+w/2,y+h],[x,y+h/2]];
  if(kind==='arch') {
    const rise=Math.min(w/2,h*.75);
    p.push([x,y],[x+w,y]);
    arc(p,x+w/2,y+h-rise,w/2,rise,0,Math.PI,32);
    return p;
  }
  if(kind==='capsule') r=Math.min(w,h)/2;
  if(kind==='round'||kind==='roundTop'||kind==='capsule') {
    r=Math.min(r,w/2,h/2);
    if(kind==='roundTop') p.push([x,y],[x+w,y]);
    else arc(p,x+w-r,y+r,r,r,-Math.PI/2,0);
    arc(p,x+w-r,y+h-r,r,r,0,Math.PI/2);
    arc(p,x+r,y+h-r,r,r,Math.PI/2,Math.PI);
    if(kind!=='roundTop') arc(p,x+r,y+r,r,r,Math.PI,Math.PI*1.5);
    if(p.length>2 && Math.hypot(p[0][0]-p.at(-1)[0],p[0][1]-p.at(-1)[1])<1e-8) p.pop();
    return p;
  }
  return [[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
}

// The same contours drive SVG previews and the triangulated solid.
export function milledRecesses(profile,width,height) {
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0) return [];
  if(profile.code<400 && height<12) return [];
  const bx=Math.min(profile.border,width*.34), by=Math.min(profile.border,height*.34);
  const w=width-2*bx,h=height-2*by, result=[];
  function add(kind,x,y,ww,hh) {
    if(ww<=.01||hh<=.01) return;
    const outer=contour(kind,x,y,ww,hh,profile.radius);
    const bevel=Math.min(profile.bevel,ww*.2,hh*.2);
    const cx=x+ww/2,cy=y+hh/2;
    const inner=outer.map(([px,py])=>[cx+(px-cx)*(1-2*bevel/ww),cy+(py-cy)*(1-2*bevel/hh)]);
    result.push({outer,inner,depth:Math.min(profile.relief,profile.depth*.8)});
  }
  const k=profile.contour;
  if(k==='vertical'||k==='horizontal'||k==='diamond') {
    const nx=k==='horizontal'?1:Math.max(1,Math.min(24,Math.round(w/(k==='diamond'?7:4))));
    const ny=k==='vertical'?1:Math.max(1,Math.min(24,Math.round(h/(k==='diamond'?7:3))));
    const dx=w/nx,dy=h/ny,gap=Math.min(.45,dx*.12,dy*.12);
    for(let i=0;i<nx;i++) for(let j=0;j<ny;j++) add(k==='diamond'?'diamond':'rect',bx+i*dx+gap,by+j*dy+gap,dx-2*gap,dy-2*gap);
  } else if(k==='rails') add('rect',bx,Math.min(by*1.35,height*.4),w,height-2*Math.min(by*1.35,height*.4));
  else add(k,bx,by,w,h);
  return result;
}
