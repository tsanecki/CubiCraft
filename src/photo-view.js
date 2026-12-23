import { WebGLPathTracer, GradientEquirectTexture } from 'three-gpu-pathtracer';

export function createPhotoView(renderer) {
  if (!renderer.extensions.has('EXT_color_buffer_float')) {
    throw new Error('Brak obsługi EXT_color_buffer_float.');
  }
  const sky = new GradientEquirectTexture(128);
  sky.topColor.set(0xfff4e3);
  sky.bottomColor.set(0x8995ac);
  sky.update();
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
      scene.environment = sky;
      scene.environmentIntensity = 1.6;
      tracer.setScene(scene, camera);
      previous = scene;
    } else if (cameraChanged) tracer.updateCamera();
    tracer.renderScale = Math.min(1, 1200 / Math.max(renderer.domElement.width, renderer.domElement.height));
    tracer.renderSample();
    return Math.floor(tracer.samples);
  };
}
