import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { ledHeight } from './light-data.mjs';
import { sceneNode } from './scene-nodes.js';

// Approximate the RGB colour of a black-body illuminant in the UI's temperature range.
export function lightColor(kelvin) {
  const t = kelvin / 100;
  const clamp = value => THREE.MathUtils.clamp(value, 0, 255) / 255;
  return new THREE.Color().setRGB(
    clamp(t <= 66 ? 255 : 329.698727446 * (t - 60) ** -0.1332047592),
    clamp(t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * (t - 60) ** -0.0755148492),
    clamp(t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307),
    THREE.SRGBColorSpace
  );
}

let areaUniformsReady = false;
// Match the existing scene exposure, where a few hundred lux lights a white surface.
const luxPerRenderUnit = 250;

export function createSceneLight(data) {
  const { position, rotation, kind, power, kelvin } = data;
  const group = sceneNode(new THREE.Group(), 'root');
  group.position.set(position.x, position.y, position.z);
  group.quaternion.set(rotation.x, rotation.y, rotation.z, rotation.w);
  const color = lightColor(kelvin);
  let light, dimensions;
  if (kind === 'led') {
    if (!areaUniformsReady) {
      RectAreaLightUniformsLib.init();
      areaUniformsReady = true;
    }
    const { length, width } = data.dimensions;
    dimensions = { length, width, height: ledHeight };
    const tilt = THREE.MathUtils.degToRad(data.tilt);
    light = new THREE.RectAreaLight(color, power / (Math.PI * width / 100 * luxPerRenderUnit), length, width);
    light.position.y = -0.02 - width / 2 * Math.abs(Math.sin(tilt));
    light.rotation.x = -Math.PI / 2 + tilt;
    const profile = new THREE.Mesh(new THREE.BoxGeometry(length, ledHeight, width),
      new THREE.MeshStandardMaterial({ color: 0xe9edf0, roughness: 0.4 }));
    profile.position.y = ledHeight / 2;
    group.add(profile);
  } else {
    dimensions = { length: 5, width: 5, height: 5 };
    const halfAngle = THREE.MathUtils.degToRad((data.beam ?? 0) / 2);
    // Inverse-square attenuation uses centimetres in the scene.
    const solidAngle = kind === 'spot' ? 2 * Math.PI * (1 - Math.cos(halfAngle)) : 4 * Math.PI;
    const intensity = power * 10000 / (solidAngle * luxPerRenderUnit);
    if (kind === 'point') light = new THREE.PointLight(color, intensity);
    if (kind === 'spot') light = new THREE.SpotLight(color, intensity, 0, halfAngle, data.softness / 100);
    if (kind === 'directional') light = new THREE.DirectionalLight(color, power / luxPerRenderUnit);
    light.position.set(0, 0, 0);
    if (light.target) {
      light.target.position.set(0, -100, 0);
      group.add(light.target);
    }
    const symbol = new THREE.Mesh(new THREE.SphereGeometry(2.5, 12, 8),
      new THREE.MeshBasicMaterial({ color: data.enabled ? color : 0x87909c }));
    symbol.position.y = 2.5;
    symbol.userData.lightMarker = true;
    group.add(symbol);
    if (light.target) {
      const arrow = new THREE.ArrowHelper(new THREE.Vector3(0, -1, 0), new THREE.Vector3(), 22, color.getHex(), 5, 4);
      for (const part of arrow.children) {
        part.geometry = part.geometry.clone();
        part.userData.lightMarker = true;
      }
      group.add(arrow);
    }
  }
  light.visible = data.enabled && power > 0;
  group.add(light);
  return { data, dimensions, group, light };
}
