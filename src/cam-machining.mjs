import { markBlumOperations } from './automatic-machining-label.mjs';
import { ballBearingParts } from './ball-bearing-drawer.mjs';
import { tandemParts } from './tandem.mjs';
import { moventoParts } from './movento.mjs';
import { antaroFrontOperations } from './blum-machining.mjs';

// Nominal dimensions in cm. Verify against the actual hardware before drilling.
export const camSpec = Object.freeze({ diameter: 1.5, setback: 3.4,
  edgeDiameter: 0.8, pilotDiameter: 0.5, pilotDepth: 1.1 });

export function drawerCamOperations(part, parts, item) {
  const side = part.key.split('/')[1];
  const [thickness, height, length] = part.size;
  if (thickness < 1.5 || thickness > 1.9 || length < camSpec.setback + camSpec.diameter / 2) return [];
  const depth = thickness < 1.8 ? 1.2 : 1.3;
  const bottom = part.center[1] - height / 2;
  const operations = parts.filter(cam => cam.key.startsWith('cam/' + side + '/')).flatMap(cam => {
    const y = cam.center[1] - bottom;
    if (y < camSpec.diameter / 2 || y > height - camSpec.diameter / 2) return [];
    return [
      { type: 'circle', face: side === 'left' ? 'A' : 'B', depth,
        center: [length - camSpec.setback, y], diameter: camSpec.diameter },
      { type: 'circle', face: 'X1', depth: camSpec.setback,
        center: [y, thickness / 2], diameter: camSpec.edgeDiameter }
    ];
  });
  return ['tandem','movento'].includes(item?.type) ? markBlumOperations(operations) : operations;
}

// A construction front belongs to the drawer, not the cabinet front.
export function drawerInnerFrontCamOperations(part,parts,item) {
  if (part.key!=='innerFront' || item.variant==='tray' || item.frontWall!==false) return [];
  const [length,width,thickness]=part.size;
  if (thickness<=camSpec.pilotDepth) return [];
  const [x,y]=part.center;
  const points=parts.filter(p=>p.key.startsWith('side/')).flatMap(side=>
    drawerCamOperations(side,parts,item).filter(op=>op.face==='X1').map(op=>[
      side.center[0]-x+length/2,
      y-(side.center[1]-side.size[1]/2+op.center[0])+width/2
    ]));
  const r=camSpec.pilotDiameter/2;
  if(points.length!==4 || !points.every(([u,v])=>u>=r && u<=length-r && v>=r && v<=width-r)) return [];
  const ops=points.map(center=>({type:'circle',face:'B',depth:camSpec.pilotDepth,center,diameter:camSpec.pilotDiameter}));
  return ['tandem','movento'].includes(item.type)?markBlumOperations(ops):ops;
}

// Front stock has basis (+X,+Z,-Y); B is the rear face. Match only a
// front that contains all mounting points of the drawer, not an adjacent front.
export function frontCamOperations(stock, drawers) {
  const { dimensions: { length, width, thickness }, frame } = stock;
  const [x, y, z] = frame.elements.slice(12, 15);
  const result = antaroFrontOperations(stock, drawers);
  if (thickness <= camSpec.pilotDepth) return result;
  for (const { bounds, item } of drawers) {
    if (Object.hasOwn(item,'innerFront') || item.frontWall !== false || Math.abs(z - bounds.front) > 0.5) continue;
    const parts = item.type === 'tandem' ? tandemParts(bounds, item)
      : item.type === 'movento' ? moventoParts(bounds,item)
      : item.type === 'ballBearing' || !item.type ? ballBearingParts(bounds, item) : null;
    if (!parts) continue;
    const points = parts.filter(p => p.key.startsWith('side/')).flatMap(side =>
      drawerCamOperations(side, parts).filter(op => op.face === 'X1').map(op => [
        side.center[0] - x + length / 2,
        y - (side.center[1] - side.size[1] / 2 + op.center[0]) + width / 2
      ]));
    const r = camSpec.pilotDiameter / 2;
    if (points.length !== 4 || !points.every(([u,v]) => u >= r && u <= length-r && v >= r && v <= width-r)) continue;
    const ops = points.map(center => ({ type: 'circle', face: 'B', depth: camSpec.pilotDepth,
      center, diameter: camSpec.pilotDiameter }));
    result.push(...(['tandem','movento'].includes(item.type) ? markBlumOperations(ops) : ops));
  }
  return result;
}
