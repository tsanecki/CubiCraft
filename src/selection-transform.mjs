import { fixedLength } from './length-units.mjs';
import { Group, Vector3 } from 'three';
import { scenePositionLimit } from './scene-object-data.mjs';

const axes = ['x', 'y', 'z'];
const lowerLimit = axis => axis === 'y' ? 0 : -scenePositionLimit;

export function writeItemPose(item) {
  // The selection pivot is a calculated centroid, not a physical object.
  const position = item.group.position;
  if (!item.members) position.set(fixedLength(position.x), fixedLength(position.y), fixedLength(position.z));
  const { x, y, z } = position;
  const { x: qx, y: qy, z: qz, w } = item.group.quaternion;
  item.data.position = { x, y, z };
  item.data.rotation = { x: qx, y: qy, z: qz, w };
  item.group.updateMatrixWorld(true);
}

export function createSelectionTransform(members) {
  const group = new Group();
  for (const item of members) group.position.add(item.group.position);
  group.position.divideScalar(members.length);
  const poses = members.map(({ group: object }) => ({
    offset: object.position.clone().sub(group.position),
    rotation: object.quaternion.clone()
  }));
  const data = { type: 'selection' };
  const selection = { group, data, members, apply };
  writeItemPose(selection);

  function apply() {
    const offsets = poses.map(({ offset }) => offset.clone().applyQuaternion(group.quaternion));
    const min = new Vector3();
    const max = new Vector3();
    for (const offset of offsets) {
      min.min(offset);
      max.max(offset);
    }
    // Keep every origin in the project's position range using one common translation.
    for (const axis of axes) {
      min[axis] = lowerLimit(axis) - min[axis];
      max[axis] = scenePositionLimit - max[axis];
    }
    if (axes.some(axis => min[axis] > max[axis])) return false;
    group.position.clamp(min, max);
    members.forEach((item, index) => {
      item.group.position.copy(group.position).add(offsets[index]);
      item.group.quaternion.multiplyQuaternions(group.quaternion, poses[index].rotation).normalize();
      writeItemPose(item);
    });
    writeItemPose(selection);
    return true;
  }

  return selection;
}
