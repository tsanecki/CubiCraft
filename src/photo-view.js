import { WebGLPathTracer, GradientEquirectTexture } from 'three-gpu-pathtracer';
import { MathUtils } from 'three';

function reflectionEnvironment() {
  const sky = new GradientEquirectTexture(512);
  sky.topColor.set(0xfff4e3);
  sky.bottomColor.set(0x8995ac);
  const gradient = sky.generationCallback;
  const panels = [
    { azimuth: -0.75, polar: 1.08, halfWidth: 0.17, halfHeight: 0.24, intensity: 3 },
    { azimuth: 2.15, polar: 0.88, halfWidth: 0.32, halfHeight: 0.1, intensity: 1.8 }
  ];
  // Broad sources leave readable highlights on polished surfaces without adding visible fixtures.
  sky.generationCallback = (direction, uv, size, color) => {
    gradient(direction, uv, size, color);
    for (const panel of panels) {
      const horizontal = 1 - MathUtils.smoothstep(Math.abs(direction.theta - panel.azimuth), panel.halfWidth, panel.halfWidth + 0.04);
      const vertical = 1 - MathUtils.smoothstep(Math.abs(direction.phi - panel.polar), panel.halfHeight, panel.halfHeight + 0.04);
      color.addScalar(horizontal * vertical * panel.intensity);
    }
  };
  sky.update();
  return sky;
}

export function createPhotoView(renderer) {
  if (!renderer.extensions.has('EXT_color_buffer_float')) {
    throw new Error('Brak obsługi EXT_color_buffer_float.');
  }
  const sky = reflectionEnvironment();
  const tracer = new WebGLPathTracer(renderer);
  tracer.textureSize.set(256, 256);
  tracer.bounces = 5;
  tracer.tiles.set(2, 2);
  tracer.renderDelay = 100;
  tracer.minSamples = 1;
  tracer.fadeDuration = 150;
  let previous;
  return function sample(scene, camera, cameraChanged) {
    if (previous !== scene) {
      const ambient = scene.userData.ambient ?? 1;
      scene.environment = ambient > 0 ? sky : null;
      scene.environmentIntensity = 1.6 * ambient;
      tracer.setScene(scene, camera);
      previous = scene;
    } else if (cameraChanged) tracer.updateCamera();
    tracer.renderScale = Math.min(1, 1200 / Math.max(renderer.domElement.width, renderer.domElement.height));
    tracer.renderSample();
    return Math.floor(tracer.samples);
  };
}
