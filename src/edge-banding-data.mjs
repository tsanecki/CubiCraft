export const edgeNames = ['left', 'right', 'front', 'rear'];
export const emptyBanding = () => ({ left: false, right: false, front: false, rear: false });

export function validEdgeBanding(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.entries(value).every(([key, flags]) => /^(?:[a-z0-9]+(?:\/[a-z0-9]+)*|interior(?:\/[a-z0-9]+)*\/innerFront)$/.test(key)
      && flags !== null && typeof flags === 'object' && !Array.isArray(flags)
      && Object.keys(flags).length === 4 && edgeNames.every(edge => Object.hasOwn(flags, edge)
        && typeof flags[edge] === 'boolean'));
}

// Side boards use local Y for left (bottom) / right (top). The edges
// along local +Z and -Z keep their usual front and rear meanings.
function exposedSideEnd(data, end, side) {
  if (data.joints?.[end + side] === 'side') return true;
  if (end === 'bottom' && data.legHeight > 0 && data.floorSides?.[side.toLowerCase()]) return true;
  const crown = data[end];
  if (crown?.type !== 'rail') return false;

  // A pair of rails does not cover the side end if it leaves an opening
  // along its depth. Match the body/rail dimensions in cabinetMeasures.
  const depth = data.dimensions?.depth - data.front?.thickness - data.front?.bodyGap
    - (data.back?.type === 'overlay' ? data.back.thickness : 0);
  const inset = data.back?.type === 'inset' ? data.back.thickness : 0;
  const railDepth = rail => rail?.orientation === 'vertical' ? data.boardThickness : rail?.width;
  const front = railDepth(crown.front), rear = railDepth(crown.rear);
  if (![depth, inset, front, rear].every(Number.isFinite)) return false;
  return front < depth - 1e-8 && (inset > 1e-8 || inset + rear < depth - front - 1e-8);
}

export function lockedBanding(data, key, edge) {
  return data?.type === 'countertop' && key === 'board' && (edge === 'front' || edge === 'rear');
}

export function defaultBanding(data, key) {
  const flags = emptyBanding();
  if (data.type === 'countertop' && key === 'board') {
    return { ...flags, front: true, rear: true };
  }
  if (data.type !== 'cabinet') return flags;
  if (/^fronts\/[a-z0-9]+$/.test(key)) return { left: true, right: true, front: true, rear: true };

  if (key === 'body/post') return { ...flags, front: true, rear: true };

  const side = /^body\/(left|right)$/.exec(key);
  if (side) {
    const name = side[1] === 'left' ? 'Left' : 'Right';
    return { ...flags, front: true, left: exposedSideEnd(data, 'bottom', name),
      right: exposedSideEnd(data, 'top', name) };
  }

  const crown = /^body\/(top|bottom)\/(\d+)$/.exec(key);
  if (crown) {
    const [, end, index] = crown;
    const rail = index === '0' ? 'front' : 'rear';
    const vertical = data[end]?.type === 'rail' && data[end][rail]?.orientation === 'vertical';
    // Horizontal plates: front is +Z. Vertical rails: front is the upper
    // edge and rear the lower one, not the physical rear face of the cabinet.
    if (!vertical) flags.front = true;
    else if (rail === 'front') flags.front = flags.rear = true;
    // A crown covering a side exposes its own end at that side.
    flags.left = data.joints?.[end + 'Left'] === 'panel';
    flags.right = data.joints?.[end + 'Right'] === 'panel';
    return flags;
  }

  // Equipment keys may be nested inside any number of divisions.
  if (key.startsWith('interior/')) {
    if (/\/innerFront$/.test(key)) return { left: true, right: true, front: true, rear: true };
    if (/\/shelf\/\d+$/.test(key)) flags.front = true;
    else if (/\/side\/(left|right)$/.test(key)) {
      // Wooden TANDEM sides: top and both ends, but not the underside.
      flags.right = flags.front = flags.rear = true;
    } else if (/\/(front|back)$/.test(key)) {
      // Vertical drawer walls (axis Z): front = upper narrow edge.
      flags.front = true;
    } else if (/\/(bottom|base)$/.test(key)) {
      // Bottom ends; the long sides are covered by the walls/profiles.
      flags.front = flags.rear = true;
    }
  }
  return flags;
}

export function bandingFor(data, key) {
  const flags = Object.hasOwn(data.edgeBanding ?? {}, key)
    ? { ...data.edgeBanding[key] } : defaultBanding(data, key);
  for (const edge of edgeNames) if (lockedBanding(data, key, edge)) flags[edge] = true;
  return flags;
}

// Four edges in a board's own plane. For vertical boards, see inspector labels.
export function edgeForNormal(normal, thicknessAxis) {
  const axes = thicknessAxis === 'x' ? ['y', 'z'] : thicknessAxis === 'z' ? ['x', 'y'] : ['x', 'z'];
  const [a, b] = axes;
  if (Math.max(Math.abs(normal[a]), Math.abs(normal[b])) < 1e-5) return null;
  return Math.abs(normal[a]) >= Math.abs(normal[b])
    ? (normal[a] < 0 ? 'left' : 'right') : (normal[b] > 0 ? 'front' : 'rear');
}

// Subtract a convex polygon from another convex polygon. The result is a list
// of disjoint convex polygons. Coordinates are in the plane of the edge face.
const EPS = 1e-9;
const cross = (a, b, p) => (b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
export function signedArea(poly) {
  return poly.reduce((sum, p, i) => { const q = poly[(i+1)%poly.length]; return sum+p[0]*q[1]-p[1]*q[0]; },0)/2;
}
function half(poly, a, b, sign) {
  const out=[];
  for(let i=0;i<poly.length;i++) {
    const p=poly[i], q=poly[(i+1)%poly.length];
    const dp=sign*cross(a,b,p), dq=sign*cross(a,b,q);
    if(dp>=-EPS) out.push(p);
    if((dp>EPS&&dq< -EPS)||(dp< -EPS&&dq>EPS)) {
      const t=dp/(dp-dq); out.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])]);
    }
  }
  return out;
}
export function subtractConvex(poly, clip) {
  if(Math.abs(signedArea(clip))<=EPS) return [poly];
  const sign=signedArea(clip)>0?1:-1;
  let inside=poly; const result=[];
  for(let i=0;i<clip.length;i++) {
    const a=clip[i], b=clip[(i+1)%clip.length];
    const outside=half(inside,a,b,-sign);
    if(outside.length>=3&&Math.abs(signedArea(outside))>EPS) result.push(outside);
    inside=half(inside,a,b,sign);
    if(inside.length<3||Math.abs(signedArea(inside))<=EPS) break;
  }
  return result;
}
