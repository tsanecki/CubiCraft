import { catalogAssets, materialOpacity, resolvedTextureScale, textureRepeat } from './material-data.mjs';

function checker(ctx,w,h) {
  ctx.fillStyle='#e2e8f0'; ctx.fillRect(0,0,w,h);
  ctx.fillStyle='#9caaba'; const cell=Math.max(6,Math.round(w/20));
  for(let y=0;y<h;y+=cell) for(let x=0;x<w;x+=cell) if((x/cell+y/cell)%2===0) ctx.fillRect(x,y,cell,cell);
}
function tintColor(base,tint) {
  const channels=[1,3,5].map(i=>Math.round(parseInt(base.slice(i,i+2),16)*parseInt(tint.slice(i,i+2),16)/255));
  return '#'+channels.map(n=>n.toString(16).padStart(2,'0')).join('');
}
const tiles=new WeakMap();
function tintedTile(image,color) {
  let cache=tiles.get(image);
  if(cache?.color===color) return cache.canvas;
  const canvas=document.createElement('canvas');
  const k=Math.min(1,1024/Math.max(image.naturalWidth,image.naturalHeight));
  canvas.width=Math.max(1,Math.round(image.naturalWidth*k)); canvas.height=Math.max(1,Math.round(image.naturalHeight*k));
  const ctx=canvas.getContext('2d');
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  if(color!=='#ffffff') {
    ctx.globalCompositeOperation='multiply'; ctx.fillStyle=color; ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.globalCompositeOperation='destination-in'; ctx.drawImage(image,0,0,canvas.width,canvas.height);
  }
  tiles.set(image,{color,canvas}); return canvas;
}
// Thumbnail shows the scan; physical preview represents a 600 x 400 mm surface.
// A texture is repeated, never stretched to fit the face.
export function paintMaterial(canvas,record,image,physical=false) {
  const ctx=canvas.getContext('2d'); if(!ctx) return;
  const w=canvas.width,h=canvas.height;
  ctx.clearRect(0,0,w,h); checker(ctx,w,h);
  const color=/^#[0-9a-f]{6}$/i.test(record.color)?record.color.toLowerCase():'#ffffff';
  ctx.save();
  try {
    ctx.globalAlpha=materialOpacity(record.transparency);
    if(image && record.texture) {
      const tile=tintedTile(image,color);
      if(physical) {
        const scale=resolvedTextureScale(record.texture,image.naturalWidth,image.naturalHeight);
        const repeats=textureRepeat(600,400,scale.widthMm,scale.heightMm);
        const pattern=ctx.createPattern(tile,'repeat');
        pattern.setTransform(new DOMMatrix().scaleSelf(w/(repeats.x*tile.width),h/(repeats.y*tile.height)));
        ctx.fillStyle=pattern; ctx.fillRect(0,0,w,h);
      } else {
        const k=Math.max(w/tile.width,h/tile.height);
        ctx.drawImage(tile,(w-tile.width*k)/2,(h-tile.height*k)/2,tile.width*k,tile.height*k);
      }
    } else {
      const fallback=record.texture?.source==='egger' ? catalogAssets[record.texture.catalogId]?.fallback : null;
      ctx.fillStyle=fallback?tintColor(fallback,color):color; ctx.fillRect(0,0,w,h);
    }
  } finally { ctx.restore(); }
}
