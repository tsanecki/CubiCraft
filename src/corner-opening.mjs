// Cabinet-local centimetres; angles in degrees. No catalogue hinge geometry is assumed.
export function validFrontHinge(h) {
  return Boolean(h && typeof h === 'object' && !Array.isArray(h)
    && Object.keys(h).length === 3 && ['kind','angle','intrusion'].every(k => Object.hasOwn(h,k))
    && ['standard','parallel'].includes(h.kind)
    && Number.isFinite(h.angle) && h.angle > 0 && h.angle <= 180
    && Number.isFinite(h.intrusion) && h.intrusion >= 0 && h.intrusion <= 2000);
}

// Inputs: actual front envelopes, clear body bounds (without interior margins),
// optional mounting post bounds. 'intrusion' is the measured total loss at
// hinge edge with door open, including hardware and door thickness/projection.
// This is an aperture estimate, not a hinge motion or swept-volume solver.
export function cornerOpening({ fronts, body, post, frontId }) {
  const fail = error => ({ error });
  const door = fronts.find(f => f.id === frontId);
  if (!door || !['left','right'].includes(door.opening) || !validFrontHinge(door.hinge))
    return fail('Wybierz front lewy lub prawy z określonym zawiasem.');
  const eps = 1e-8;
  // Existing opening convention: left = hinges on left, right = hinges on right.
  const left = door.opening === 'left';
  const candidates = fronts.filter(f => f.opening === 'fixed'
    && f.bottom <= door.bottom + eps && f.top >= door.top - eps
    && (left ? f.right <= door.left + eps : f.left >= door.right - eps));
  candidates.sort((a,b) => left ? b.right-a.right : a.left-b.left);
  const blind = candidates[0];
  if (!blind) return fail('Brak blendy stałej po stronie zawiasów.');
  let lo = Math.max(body.left, door.left), hi = Math.min(body.right, door.right);
  const bottom = Math.max(body.bottom, door.bottom), top = Math.min(body.top, door.top);
  if (door.hinge.kind === 'standard') {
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
  if (left) lo += door.hinge.intrusion; else hi -= door.hinge.intrusion;
  if (!(hi > lo && top > bottom)) return fail('Brak dodatniego światła otworu.');
  if (fronts.some(f => f !== door && f !== blind && Math.min(f.right,hi)-Math.max(f.left,lo)>eps && Math.min(f.top,top)-Math.max(f.bottom,bottom)>eps))
    return fail('Inny front zasłania otwór.');
  return { frontId, blindFrontId: blind.id, side: left?'left':'right', mountingType: door.hinge.kind,
    angle: door.hinge.angle, left:lo, right:hi, bottom, top, width:hi-lo, height:top-bottom,
    nominalDoorWidth:door.right-door.left, verifiedMotion:false };
}
