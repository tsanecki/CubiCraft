import * as THREE from 'three';

export const layouts = [1, 3, 4];
export const types = { orbit: 'Widok 3D', axon: 'Aksonometria', plan: 'Rzut 2D' };
export const finishes = {
  color: 'Kolory', texture: 'Tekstury', photo: 'Fotorealistyka',
  wire: 'Druciany', dashed: 'Druciany + ukryte'
};
export const details = type => type === 'plan'
  ? ['wire', 'dashed', 'color', 'texture'] : ['color', 'texture', 'photo'];

const corners = {
  se: ['Południowy wschód', 1, 1], sw: ['Południowy zachód', -1, 1],
  nw: ['Północny zachód', -1, -1], ne: ['Północny wschód', 1, -1]
};

function parallel(direction, up = [0, 1, 0]) {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100000);
  camera.up.fromArray(up);
  camera.position.copy(direction).normalize().multiplyScalar(30000);
  camera.lookAt(0, 0, 0);
  return camera;
}

// Template cameras live with the walls. Each panel gets its own pan and zoom.
export function wallCamera(mesh, inward) {
  const camera = parallel(inward);
  camera.name = mesh.name;
  return camera;
}

export function cameraChoices(type, room) {
  if (type === 'orbit') return [['orbit', 'Orbitalna']];
  if (type === 'axon') return Object.entries(corners).map(([id, [label]]) => [id, label]);
  return [
    ...(room?.walls.map(wall => [wall.id, wall.name]) ?? []),
    ...(!room ? [['front', 'Z przodu'], ['side', 'Z prawej']] : []),
    ['top', 'Z góry']
  ];
}

export function makeCamera(type, id, room) {
  if (type === 'orbit') return new THREE.PerspectiveCamera(42, 1, 0.1, 60000);
  if (type === 'axon') {
    const [, x, z] = corners[id];
    return parallel(new THREE.Vector3(x, 1, z));
  }
  if (id === 'top') return parallel(new THREE.Vector3(0, 1, 0), [0, 0, -1]);
  if (id === 'front') return parallel(new THREE.Vector3(0, 0, 1));
  if (id === 'side') return parallel(new THREE.Vector3(1, 0, 0));
  return room.walls.find(wall => wall.id === id).camera.clone();
}

// Limit the framing by the narrower field of view, preserving orbit and zoom
// when a full-width panel becomes a tall one (and vice versa).
function framingFactor(camera, aspect) {
  const half = THREE.MathUtils.degToRad(camera.fov / 2);
  return Math.sin(Math.atan(Math.tan(half) * Math.min(aspect, 1)));
}

export function viewZoom(camera, target) {
  if (camera.isOrthographicCamera) return camera.zoom;
  // OrbitControls zooms perspective views by changing their distance to the target.
  const distance = camera.position.distanceTo(target);
  return camera.zoom * camera.userData.framedDistance / (distance * framingFactor(camera, camera.aspect));
}

export function fitCamera(camera, target, bounds, aspect) {
  const empty = bounds.isEmpty();
  if (empty) target.set(0, 40, 0);
  else bounds.getCenter(target);
  camera.zoom = 1;
  if (camera.isPerspectiveCamera) {
    camera.aspect = aspect;
    if (empty) camera.position.set(530, 405, 620);
    else {
      const distance = bounds.getBoundingSphere(new THREE.Sphere()).radius * 1.1 / framingFactor(camera, aspect);
      camera.position.copy(target).addScaledVector(new THREE.Vector3(1, 0.85, 1.2).normalize(), distance);
    }
    camera.lookAt(target);
    // Keep the reference independent of the aspect ratio used to frame the scene.
    camera.userData.framedDistance = camera.position.distanceTo(target) * framingFactor(camera, aspect);
  } else {
    camera.position.copy(target).addScaledVector(camera.getWorldDirection(new THREE.Vector3()), -30000);
    const size = empty ? new THREE.Vector3(500, 300, 400) : bounds.getSize(new THREE.Vector3());
    // Project the bounding box onto the camera axes, including oblique views.
    const span = axis => {
      const v = axis.applyQuaternion(camera.quaternion).multiply(size);
      return Math.abs(v.x) + Math.abs(v.y) + Math.abs(v.z);
    };
    camera.userData.frameWidth = 1.12 * span(new THREE.Vector3(1, 0, 0));
    camera.userData.frameHeight = 1.12 * span(new THREE.Vector3(0, 1, 0));
  }
  resizeProjection(camera, aspect);
}

export function resizeProjection(camera, aspect, target) {
  if (camera.isPerspectiveCamera) {
    if (target) {
      const ratio = framingFactor(camera, camera.aspect) / framingFactor(camera, aspect);
      camera.position.sub(target).multiplyScalar(ratio).add(target);
    }
    camera.aspect = aspect;
  } else {
    const half = Math.max(camera.userData.frameHeight, camera.userData.frameWidth / aspect) / 2;
    camera.top = half;
    camera.bottom = -half;
    camera.right = half * aspect;
    camera.left = -camera.right;
  }
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
