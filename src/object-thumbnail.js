import * as THREE from 'three';
import { externalMesh } from './external-object.js';
import { objectThumbnailSize } from './object-library-data.mjs';
import { fitCamera } from './view-cameras.mjs';

function createThumbnailRenderer() {
  const { width, height } = objectThumbnailSize;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setSize(width, height, false);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x263244);
  scene.add(new THREE.HemisphereLight(0xe4efff, 0x796f65, 2));
  const key = new THREE.DirectionalLight(0xfff4e3, 2);
  key.position.set(1, 3, 2);
  scene.add(key);
  const camera = new THREE.PerspectiveCamera(42, width / height, 0.001, 50);
  const target = new THREE.Vector3();
  return bytes => {
    const mesh = externalMesh(bytes);
    scene.add(mesh);
    try {
      fitCamera(camera, target, mesh.geometry.boundingBox, width / height);
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/png');
    } finally {
      scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  };
}

export function setupObjectThumbnails(api) {
  const recent = new Map();
  const pending = new Map();
  let draw, queue = Promise.resolve();

  function remember(id, image) {
    recent.delete(id);
    recent.set(id, image);
    if (recent.size > 64) recent.delete(recent.keys().next().value);
    return image;
  }

  async function load(entry) {
    const cached = await api.readObjectThumbnail(entry.id).catch(() => null);
    if (cached) return cached;

    // Keep a single offscreen renderer and spread cache misses over successive frames.
    const job = queue.then(async () => {
      const { bytes } = entry.bytes ? entry : await api.readLibraryObject(entry.id);
      await new Promise(resolve => requestAnimationFrame(resolve));
      draw ??= createThumbnailRenderer();
      const image = draw(bytes);
      if (!image.startsWith('data:image/png;base64,')) throw new Error('Nie udało się utworzyć miniatury.');
      return image;
    });
    queue = job.catch(() => {});
    const image = await job;
    await api.saveObjectThumbnail(entry.id, image).catch(() => false);
    return image;
  }

  return function thumbnail(entry) {
    const image = recent.get(entry.id);
    if (image) return Promise.resolve(remember(entry.id, image));
    if (!pending.has(entry.id)) {
      pending.set(entry.id, load(entry)
        .then(result => remember(entry.id, result))
        .finally(() => pending.delete(entry.id)));
    }
    return pending.get(entry.id);
  };
}
