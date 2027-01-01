import * as THREE from 'three';
import polygonClipping from 'polygon-clipping';
import { fixedLength } from './length-units.mjs';
import { ledHeight, maxLedLength } from './light-data.mjs';

const planeTolerance = 0.015;
const fitError = 'W tym miejscu nie mieści się listwa. Wybierz inny punkt płyty lub zmniejsz jej szerokość.';
const planarCoordinate = value => Math.round(value * 100000) / 100000;

export function ledMount(hit, root) {
  const normal = hit.face.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld));
  const y = normal.negate();
  const rotation = root.getWorldQuaternion(new THREE.Quaternion());
  const x = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1)]
    .map(axis => axis.applyQuaternion(rotation))
    .find(axis => Math.abs(axis.dot(y)) < 0.95);
  x.addScaledVector(y, -x.dot(y)).normalize();
  const z = x.clone().cross(y).normalize();
  return { mesh: hit.object, point: hit.point.clone(), x, y, z };
}

function localMesh(mesh, worldToStrip) {
  mesh.updateWorldMatrix(true, false);
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  const transform = worldToStrip.clone().multiply(mesh.matrixWorld);
  return { mesh, transform, bounds: mesh.geometry.boundingBox.clone().applyMatrix4(transform) };
}

function forTriangles({ mesh, transform }, visit) {
  const { index, attributes: { position } } = mesh.geometry;
  const vertices = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0, count = index?.count ?? position.count; i + 2 < count; i += 3) {
    vertices.forEach((v, j) => v.fromBufferAttribute(position, index ? index.getX(i + j) : i + j).applyMatrix4(transform));
    visit(vertices);
  }
}

function clip(points, axis, bound, sign) {
  const result = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i + 1) % points.length];
    const start = (a[axis] - bound) * sign, end = (b[axis] - bound) * sign;
    if (start >= 0) result.push(a);
    if ((start < 0 && end > 0) || (start > 0 && end < 0)) result.push(a.clone().lerp(b, start / (start - end)));
  }
  return result;
}

function flatFaces(board, low, high) {
  const faces = [];
  forTriangles(board, ([a, b, c]) => {
    if (Math.max(Math.abs(a.y), Math.abs(b.y), Math.abs(c.y)) > planeTolerance) return;
    if ((b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x) <= 1e-8) return;
    const clipped = clip(clip([a, b, c], 'z', low, 1), 'z', high, -1);
    if (clipped.length >= 3) faces.push([clipped.map(({ x, z }) => [planarCoordinate(x), planarCoordinate(z)])]);
  });
  return faces;
}

function stopAt(interval, left, right) {
  const [from, to] = interval;
  if (from <= 0 && to >= 0) return [0, 0];
  return from > 0 ? [left, Math.min(right, from)] : [Math.max(left, to), right];
}

function obstacleLimits(board, left, right, low, high) {
  const bottom = -ledHeight + 0.015, top = -0.015;
  const { min, max } = board.bounds;
  if (min.y >= top || max.y <= bottom || max.z <= low || min.z >= high || max.x <= left || min.x >= right) return [left, right];
  const ray = new THREE.Ray(new THREE.Vector3(0, (bottom + top) / 2, (low + high) / 2), new THREE.Vector3(1, 0, 0));
  const crossings = new Set(), contact = new THREE.Vector3();
  forTriangles(board, points => {
    if (min.x < 0 && max.x > 0 && ray.intersectTriangle(...points, false, contact)) {
      crossings.add(Math.round(contact.x * 10000));
    }
    const clipped = clip(clip(clip(clip(points, 'z', low, 1), 'z', high, -1), 'y', bottom, 1), 'y', top, -1);
    if (!clipped.length) return;
    const xs = clipped.map(v => v.x);
    [left, right] = stopAt([Math.min(...xs), Math.max(...xs)], left, right);
  });
  return crossings.size % 2 ? [0, 0] : [left, right];
}

// Work in the picked face's frame. Gaps in the full width of the profile and
// geometry protruding into its volume both terminate the run from the click.
export function planLed(mount, meshes, { width, inset, across }) {
  const { point, y } = mount;
  const x = across ? mount.z : mount.x, z = across ? mount.x.clone().negate() : mount.z;
  const frame = new THREE.Matrix4().makeBasis(x, y, z).setPosition(point);
  const inverse = frame.clone().invert();
  const boards = meshes.map(mesh => localMesh(mesh, inverse));
  const seed = boards.find(board => board.mesh === mount.mesh);
  if (!seed) return { error: 'Wybrana płyta nie jest już widoczna.' };
  const half = width / 2;
  const lowLimit = seed.bounds.min.z + half, highLimit = seed.bounds.max.z - half;
  if (lowLimit > highLimit) return { error: fitError };
  const centre = inset === null ? THREE.MathUtils.clamp(0, lowLimit, highLimit)
    : Math.abs(seed.bounds.min.z) < Math.abs(seed.bounds.max.z) ? lowLimit + inset : highLimit - inset;
  if (centre < lowLimit || centre > highLimit) return { error: fitError };
  const low = planarCoordinate(centre - half + 0.005), high = planarCoordinate(centre + half - 0.005);
  const candidates = boards.filter(({ mesh, bounds: { min, max } }) => mesh.userData.board
    && min.y < planeTolerance && max.y > -planeTolerance && max.z > low && min.z < high);
  if (!flatFaces(seed, low, high).length) return { error: fitError };
  const faces = candidates.flatMap(board => flatFaces(board, low, high));
  if (!faces.length) return { error: fitError };
  let left = planarCoordinate(Math.min(...candidates.map(board => board.bounds.min.x)));
  let right = planarCoordinate(Math.max(...candidates.map(board => board.bounds.max.x)));
  const strip = [[[left, low], [right, low], [right, high], [left, high]]];
  const gaps = polygonClipping.difference(strip, polygonClipping.union(...faces));
  for (const [outer] of gaps) {
    const xs = outer.map(([t]) => t);
    const from = Math.min(...xs), to = Math.max(...xs);
    if (to - from > 0.015) [left, right] = stopAt([from, to], left, right);
  }
  for (const board of boards) [left, right] = obstacleLimits(board, left, right, low, high);

  const length = Math.floor((right - left - 0.02) * 100) / 100;
  if (length < 1) return { error: fitError };
  if (length > maxLedLength) return { error: 'Wyznaczony odcinek przekracza maksymalną długość listwy.' };
  const [px, py, pz] = new THREE.Vector3((left + right) / 2, -ledHeight, centre).applyMatrix4(frame).toArray().map(value => fixedLength(value));
  const { x: rx, y: ry, z: rz, w } = new THREE.Quaternion().setFromRotationMatrix(frame).normalize();
  return { dimensions: { length, width }, position: { x: px, y: py, z: pz }, rotation: { x: rx, y: ry, z: rz, w } };
}
