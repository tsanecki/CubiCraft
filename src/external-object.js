import * as THREE from 'three';
import { ColladaLoader } from 'three/addons/loaders/ColladaLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { externalMeshFloats, maxImportedTriangles, meshChannels } from './external-mesh-data.mjs';
import { disposeSceneObject, sceneNode } from './scene-nodes.js';

function readCollada(text) {
  const xml = new DOMParser().parseFromString(text, 'application/xml');
  if (xml.doctype || xml.querySelector('parsererror') || xml.documentElement.localName !== 'COLLADA') {
    throw new Error('Plik nie zawiera poprawnego modelu DAE.');
  }
  const asset = [...xml.documentElement.children].find(node => node.localName === 'asset');
  const unit = asset?.querySelector('unit');
  const metersPerUnit = Number(unit?.getAttribute('meter') ?? 1);
  if (!(metersPerUnit > 0) || !Number.isFinite(metersPerUnit)) {
    throw new Error('Plik DAE zawiera nieprawidłową jednostkę długości.');
  }
  const axis = asset?.querySelector('up_axis');
  if (axis) axis.textContent = axis.textContent.trim();
  // Keep the source coordinates for the unit picker, and import plain geometry
  // and colors without resolving references to external resources.
  unit?.setAttribute('meter', '1');
  xml.querySelectorAll('library_images, texture').forEach(node => node.remove());
  const { scene } = new ColladaLoader().parse(new XMLSerializer().serializeToString(xml), '');
  if (axis?.textContent === 'X_UP') scene.rotateZ(Math.PI / 2);
  return { scene, metersPerUnit };
}

function meshParts(scene) {
  const parts = [];
  let count = 0;
  scene.updateMatrixWorld(true);
  scene.traverseVisible(mesh => {
    if (!mesh.isMesh) return;
    const position = mesh.geometry.getAttribute('position');
    if (!position) return;
    const index = mesh.geometry.getIndex();
    const length = index?.count ?? position.count;
    if (length % 3) throw new Error('Siatka modelu nie składa się z pełnych trójkątów.');
    count += length;
    if (count > maxImportedTriangles * 3) {
      throw new Error('Model może mieć najwyżej ' + maxImportedTriangles.toLocaleString('pl-PL') + ' trójkątów.');
    }
    parts.push({ mesh, position, index, length });
  });
  if (!count) throw new Error('Model nie zawiera powierzchni do wstawienia.');
  return { parts, count };
}

export function packMesh(scene) {
  const { parts, count } = meshParts(scene);
  const bounds = new THREE.Box3();
  const point = new THREE.Vector3();
  for (const { mesh, position, index, length } of parts) {
    for (let i = 0; i < length; i++) {
      point.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || !Number.isFinite(point.z)) {
        throw new Error('Model zawiera nieprawidłowe współrzędne.');
      }
      bounds.expandByPoint(point);
    }
  }
  const extent = bounds.getSize(new THREE.Vector3());
  const span = Math.max(extent.x, extent.y, extent.z);
  if (!(span > 0) || !Number.isFinite(span)) throw new Error('Model nie ma prawidłowych wymiarów.');
  const origin = bounds.getCenter(new THREE.Vector3());
  origin.y = bounds.min.y;
  const buffer = new Float32Array(count * 3 * meshChannels);
  const normalStart = count * 3, colorStart = count * 6;
  const vertices = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const normal = new THREE.Vector3(), faceNormal = new THREE.Vector3(), edge = new THREE.Vector3();
  const color = new THREE.Color(), vertexColor = new THREE.Color();
  let offset = 0, hasSurface = false;
  for (const { mesh, position, index, length } of parts) {
    const normals = mesh.geometry.getAttribute('normal'), colors = mesh.geometry.getAttribute('color');
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    const mirrored = mesh.matrixWorld.determinant() < 0;
    const order = mirrored ? [0, 2, 1] : [0, 1, 2];
    const groups = mesh.geometry.groups;
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    let group = 0;
    for (let i = 0; i < length; i += 3) {
      while (groups[group] && i >= groups[group].start + groups[group].count) group++;
      const base = materials[groups[group]?.materialIndex ?? 0]?.color;
      const ids = order.map(step => index ? index.getX(i + step) : i + step);
      for (let j = 0; j < 3; j++) {
        vertices[j].fromBufferAttribute(position, ids[j]).applyMatrix4(mesh.matrixWorld).sub(origin).divideScalar(span);
      }
      faceNormal.subVectors(vertices[1], vertices[0]).cross(edge.subVectors(vertices[2], vertices[0])).normalize();
      if (faceNormal.lengthSq() > 0) hasSurface = true;
      for (let j = 0; j < 3; j++) {
        const id = ids[j];
        const { x, y, z } = vertices[j];
        buffer[offset] = THREE.MathUtils.clamp(x, -0.5, 0.5);
        buffer[offset + 1] = THREE.MathUtils.clamp(y, 0, 1);
        buffer[offset + 2] = THREE.MathUtils.clamp(z, -0.5, 0.5);
        if (normals) normal.fromBufferAttribute(normals, id).applyNormalMatrix(normalMatrix);
        else normal.copy(faceNormal);
        if (Number.isFinite(normal.lengthSq()) && normal.lengthSq() > 0) normal.toArray(buffer, normalStart + offset);
        else faceNormal.toArray(buffer, normalStart + offset);
        color.setRGB(1, 1, 1);
        if (base) color.copy(base);
        if (colors) color.multiply(vertexColor.fromBufferAttribute(colors, id));
        for (const [channel, value] of [color.r, color.g, color.b].entries()) {
          buffer[colorStart + offset + channel] = Number.isFinite(value) ? THREE.MathUtils.clamp(value, 0, 1) : 1;
        }
        offset += 3;
      }
    }
  }
  if (!hasSurface) throw new Error('Model nie zawiera trójkątów o dodatniej powierzchni.');
  return { bytes: new Uint8Array(buffer.buffer), span, ratio: extent.divideScalar(span), origin };
}

export function parseExternalObject({ format, text }) {
  const { scene, metersPerUnit } = format === 'dae' ? readCollada(text)
    : { scene: new OBJLoader().parse(text), metersPerUnit: null };
  try { return { ...packMesh(scene), metersPerUnit }; }
  finally { disposeSceneObject({ group: scene }); }
}

export function externalMesh(bytes, size = 1) {
  const floats = externalMeshFloats(bytes), length = floats.length / meshChannels;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(floats.subarray(0, length), value => value * size), 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(floats.subarray(length, 2 * length), 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(floats.subarray(2 * length), 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(length / 3 * 2), 2));
  geometry.computeBoundingBox();
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, side: THREE.DoubleSide }));
}

export function createExternalObject(data, bytes) {
  const group = sceneNode(new THREE.Group(), 'root');
  const mesh = sceneNode(externalMesh(bytes, data.size), 'mesh');
  mesh.name = 'Siatka';
  group.add(mesh);
  group.position.set(data.position.x, data.position.y, data.position.z);
  group.quaternion.set(data.rotation.x, data.rotation.y, data.rotation.z, data.rotation.w);
  const { x: length, y: height, z: width } = mesh.geometry.boundingBox.getSize(new THREE.Vector3());
  return { data, group, bytes, dimensions: { length, height, width } };
}
