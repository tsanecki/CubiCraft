import { Box3, Raycaster, Vector3 } from 'three';
import { visibleInScene } from './scene-nodes.js';

const epsilon = 1e-6;

export function furnitureViewTargets(roots) {
  const targets = [];
  const bounds = new Box3(), part = new Box3();
  for (const root of roots) {
    if (!visibleInScene(root)) continue;
    root.updateWorldMatrix(true, true);
    bounds.makeEmpty();
    root.traverseVisible(mesh => {
      if (!mesh.isMesh || !mesh.geometry.getAttribute('position')?.count) return;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      bounds.union(part.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrixWorld));
    });
    if (bounds.isEmpty()) continue;
    targets.push(bounds.getCenter(new Vector3()));
    // Sample the extent as well as the centre, so a partially blocked cabinet counts.
    for (const x of [bounds.min.x, bounds.max.x]) {
      for (const y of [bounds.min.y, bounds.max.y]) {
        for (const z of [bounds.min.z, bounds.max.z]) targets.push(new Vector3(x, y, z));
      }
    }
  }
  return targets;
}

function insideFootprint(walls, { x, z }) {
  let inside = false;
  for (const { innerFace: [[ax, az], [bx, bz]] } of walls) {
    if ((az > z) !== (bz > z) && x < ax + (bx - ax) * (z - az) / (bz - az)) inside = !inside;
  }
  return inside;
}

export function wallsHiddenFrom(room, camera, getTargets) {
  const hidden = new Set();
  if (!room || !visibleInScene(room.group)) return hidden;
  const eye = camera.getWorldPosition(new Vector3());
  const direction = camera.getWorldDirection(new Vector3());
  const localEye = room.group.worldToLocal(eye.clone());
  const localDirection = direction.clone().transformDirection(room.group.matrixWorld.clone().invert());
  const outside = camera.isOrthographicCamera || !insideFootprint(room.walls, localEye);
  const raycaster = new Raycaster(undefined, undefined, camera.near);
  const offset = new Vector3();
  const hits = [];
  for (const wall of room.walls) {
    if (!wall.mesh.visible) continue;
    const [[x, z]] = wall.innerFace;
    const signedDistance = (localEye.x - x) * wall.inward.x + (localEye.z - z) * wall.inward.z;
    const facesOutside = camera.isOrthographicCamera ? localDirection.dot(wall.inward) > epsilon : signedDistance < -epsilon;
    if (outside && facesOutside) {
      hidden.add(wall);
      continue;
    }
    wall.mesh.updateWorldMatrix(false, false);
    if (getTargets().some(target => {
      offset.subVectors(target, eye);
      const depth = offset.dot(direction);
      if (depth <= camera.near) return false;
      const ray = raycaster.ray;
      if (camera.isOrthographicCamera) {
        ray.origin.copy(target).addScaledVector(direction, -depth);
        ray.direction.copy(direction);
        raycaster.far = depth - epsilon;
      } else {
        ray.origin.copy(eye);
        ray.direction.copy(offset).normalize();
        raycaster.far = offset.length() - epsilon;
      }
      hits.length = 0;
      raycaster.intersectObject(wall.mesh, false, hits);
      return hits.length > 0;
    })) hidden.add(wall);
  }
  return hidden;
}
