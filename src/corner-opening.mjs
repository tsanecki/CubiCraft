// Cabinet-local centimetres; angles in degrees. No catalogue hinge geometry is assumed.
export function validFrontHinge(h) {
  return Boolean(h && typeof h === 'object' && !Array.isArray(h)
    && Object.keys(h).length === 3 && ['kind','angle','intrusion'].every(k => Object.hasOwn(h,k))
    && ['standard','parallel'].includes(h.kind)
    && Number.isFinite(h.angle) && h.angle > 0 && h.angle <= 180
    && Number.isFinite(h.intrusion) && h.intrusion >= 0 && h.intrusion <= 2000);
}

// Infer a short post behind the fixed front, on the hinge side of the door.
// A small reveal may separate the fronts; use its midpoint as the mounting face.
// Multiple distinct positions or missing/invalid geometry fall back to the centre.
export function automaticPostPosition({ fronts, left, right, thickness }) {
  const eps = 1e-8;
  const fallback = { offset: (right - left - thickness) / 2, resolved: false };
  if (![left, right, thickness].every(Number.isFinite) || thickness <= 0
    || right - left < thickness - eps) return fallback;
  const positions = [];
  // Reuse the existing seam/coverage calculation for both possible blind sides.
  // Do not infer a hinge or modify the original front records.
  const doors = fronts.flatMap(door => door.opening === 'pullout'
    ? ['left', 'right'].map(opening => ({ ...door, opening })) : [door]);
  for (const door of doors) {
    if (!['left', 'right'].includes(door.opening)) continue;
    const onLeft = door.opening === 'left';
    const fixed = fronts.filter(blind => blind.opening === 'fixed'
      && blind.bottom <= door.bottom + eps && blind.top >= door.top - eps);
    // Work in a coordinate running from the hinge towards the blind side.
    // The nearest fixed leaf defines the seam, even when it is narrower
    // than the post. Other adjacent fixed leaves may cover the rest of it.
    const near = blind => onLeft ? -blind.right : blind.left;
    const far = blind => onLeft ? -blind.left : blind.right;
    const hinge = onLeft ? -door.left : door.right;
    const candidates = fixed.filter(blind => near(blind) >= hinge - eps)
      .sort((a,b) => near(a) - near(b));
    const blind = candidates[0];
    if (!blind || near(blind) - hinge >= thickness - eps) continue;
    const face = (hinge + near(blind)) / 2;
    const end = face + thickness;
    let covered = far(blind);
    for (const next of candidates.slice(1)) {
      if (covered >= end - eps || near(next) - covered > Math.min(1.8, thickness) + eps) break;
      covered = Math.max(covered, far(next));
    }
    if (covered < end - eps) continue;
    const x = onLeft ? -end : face;
    if (x < left - eps || x + thickness > right + eps) continue;
    positions.push(Math.max(0, x - left));
  }
  if (!positions.length || positions.some(x => Math.abs(x - positions[0]) > eps)) return fallback;
  return { offset: positions[0], resolved: true };
}

// Inputs: actual front envelopes, clear body bounds (without interior margins),
// optional mounting post bounds. 'intrusion' is the measured total loss at
// hinge edge with door open, including hardware and door thickness/projection.
// This is an aperture estimate, not a hinge motion or swept-volume solver.
export function cornerOpening({ fronts, body, post, frontId }) {
  const fail = error => ({ error });
  const door = fronts.find(f => f.id === frontId);
  const pullout = door?.opening === 'pullout';
  if (!door || (!pullout && (!['left','right'].includes(door.opening) || !validFrontHinge(door.hinge))))
    return fail('Wybierz front wyciągany lub front lewy albo prawy z określonym zawiasem.');
  const eps = 1e-8;
  const fixed = fronts.filter(f => f.opening === 'fixed'
    && f.bottom <= door.bottom + eps && f.top >= door.top - eps);
  const leftBlinds = fixed.filter(f => f.right <= door.left + eps
    && (!pullout || door.left - f.right <= 1.8 + eps));
  const rightBlinds = fixed.filter(f => f.left >= door.right - eps
    && (!pullout || f.left - door.right <= 1.8 + eps));
  if (pullout && Boolean(leftBlinds.length) === Boolean(rightBlinds.length))
    return fail('Front wyciągany wymaga jednoznacznego położenia blendy stałej.');
  // For pullout, side denotes the blind side, not a hinge or motion direction.
  const left = pullout ? Boolean(leftBlinds.length) : door.opening === 'left';
  const candidates = left ? leftBlinds : rightBlinds;
  candidates.sort((a,b) => left ? b.right-a.right : a.left-b.left);
  const blind = candidates[0];
  if (!blind) return fail('Brak blendy stałej po stronie zawiasów.');
  let lo = Math.max(body.left, door.left), hi = Math.min(body.right, door.right);
  const bottom = Math.max(body.bottom, door.bottom), top = Math.min(body.top, door.top);
  if (!pullout && door.hinge.kind === 'standard') {
    if (!post || post.bottom > bottom + eps || post.top < top - eps)
      return fail('Zawias standardowy wymaga słupka przy otworze.');
    const edge = left ? post.right : post.left;
    // Post must be at the hinge-side edge, not elsewhere in the cabinet.
    if (left ? post.left >= door.left || edge < blind.right-eps || edge >= hi : post.right <= door.right || edge > blind.left+eps || edge <= lo)
      return fail('Słupek nie znajduje się przy krawędzi otworu.');
  }
  // Even with parallel hinges an optional post can reduce the aperture.
  if (post && post.top > bottom+eps && post.bottom < top-eps && post.right > lo+eps && post.left < hi-eps) {
    if (left && post.left <= lo+eps) lo = Math.max(lo,post.right);
    else if (!left && post.right >= hi-eps) hi = Math.min(hi,post.left);
    else return fail('Słupek dzieli światło otworu.');
  }
  if (!pullout) {
    if (left) lo += door.hinge.intrusion; else hi -= door.hinge.intrusion;
  }
  if (!(hi > lo && top > bottom)) return fail('Brak dodatniego światła otworu.');
  if (fronts.some(f => f !== door && f !== blind && Math.min(f.right,hi)-Math.max(f.left,lo)>eps && Math.min(f.top,top)-Math.max(f.bottom,bottom)>eps))
    return fail('Inny front zasłania otwór.');
  return { frontId, blindFrontId: blind.id, side: left?'left':'right', mountingType: pullout?'pullout':door.hinge.kind,
    ...(pullout ? {} : { angle: door.hinge.angle }), left:lo, right:hi, bottom, top, width:hi-lo, height:top-bottom,
    nominalDoorWidth:door.right-door.left, verifiedMotion:false };
}
