import { Box3, Quaternion, Vector3 } from 'three';
import { lowestMeshProjection } from './scene-height.mjs';
import { validScenePosition } from './scene-object-data.mjs';

const epsilon = 1e-7;

export function planWallPlacement(roots, room, gap) {
  if (!Number.isFinite(gap) || gap < 0) return { error: 'Wpisz odstęp większy lub równy zero.' };
  const bounds = new Box3();
  for (const root of roots) bounds.expandByObject(root);
  if (bounds.isEmpty()) return { error: 'Obiekt nie ma geometrii do ustawienia przy ścianie.' };
  const center = bounds.getCenter(new Vector3());
  const rear = new Vector3(0, 0, -1).applyQuaternion(roots[0].getWorldQuaternion(new Quaternion()));
  rear.y = 0;
  if (rear.lengthSq() <= epsilon ** 2) return { error: 'Tył obiektu jest skierowany pionowo.' };
  rear.normalize();

  let target;
  let nearest = Infinity;
  if (bounds.min.y < room.dimensions.height && bounds.max.y > 0) {
    for (const wall of room.walls) {
      const [[ax, az], [bx, bz]] = wall.innerFace;
      const start = new Vector3(ax, 0, az);
      const span = new Vector3(bx - ax, 0, bz - az);
      const approach = -rear.dot(wall.inward);
      if (approach <= epsilon) continue;
      const plane = wall.inward.dot(start);
      const distance = (wall.inward.dot(center) - plane) / approach;
      if (distance < -epsilon || distance >= nearest) continue;
      const hit = center.clone().addScaledVector(rear, distance).sub(start);
      const along = hit.dot(span) / span.lengthSq();
      if (along < -epsilon || along > 1 + epsilon) continue;
      target = { wall, plane };
      nearest = distance;
    }
  }
  if (!target) return { error: 'Za obiektem nie ma ściany pomieszczenia.' };

  const { wall, plane } = target;
  const closest = lowestMeshProjection(roots, wall.inward);
  if (!Number.isFinite(closest)) return { error: 'Obiekt nie ma geometrii do ustawienia przy ścianie.' };
  const shift = gap - (closest - plane);
  const positions = roots.map(root => root.position.clone().addScaledVector(wall.inward, Math.abs(shift) <= epsilon ? 0 : shift));
  if (!positions.every(validScenePosition)) return { error: 'Ten odstęp wykracza poza zakres położenia w projekcie.' };
  return { positions, wall };
}
