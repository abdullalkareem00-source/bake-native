import { BufferAttribute, BufferGeometry, Color, Mesh, SRGBColorSpace } from 'three/webgpu';
import { attribute, mix, normalViewGeometry, positionLocal, positionViewDirection, smoothstep, vec3 } from 'three/tsl';
import data from './drone.json';
import { pixelMaterial } from './geometry';

function airframe() {
  // Each 12-byte vertex packs XYZ i16, normal i8 and the sampled sRGB paint u8.
  // The remaining bytes are triangle indices, shared by every instance of this hull.
  const binary = atob(data.mesh);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const positions = new Float32Array(data.vertices * 3);
  const normals = new Float32Array(data.vertices * 3);
  const colors = new Float32Array(data.vertices * 3);
  const color = new Color();
  for (let i = 0; i < data.vertices; i++) {
    const base = i * 12;
    for (let k = 0; k < 3; k++) {
      positions[i * 3 + k] = view.getInt16(base + 2 * k, true) * (0.87 / 32000);
      normals[i * 3 + k] = view.getInt8(base + 6 + k) / 127;
    }
    color.setRGB(bytes[base + 9] / 255, bytes[base + 10] / 255, bytes[base + 11] / 255, SRGBColorSpace);
    color.toArray(colors, i * 3);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new BufferAttribute(normals, 3));
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  geometry.setIndex(new BufferAttribute(new Uint16Array(bytes.buffer, data.vertices * 12), 1));
  return geometry;
}

export function droneModel(boss = false) {
  const material = pixelMaterial();
  const p = positionLocal;
  const n = normalViewGeometry;
  const rim = n.dot(positionViewDirection).abs().oneMinus().pow(3);
  const gleam = n
    .dot(vec3(0.58, 0.37, 0.72))
    .max(0)
    .pow(30);
  const sun = n.dot(vec3(0.76, 0.45, -0.48)).max(0);
  const light = n.y.mul(0.39).add(0.72).add(sun.mul(1.45));
  const paint = attribute('color', 'vec3').mul(boss ? vec3(0.58, 0.32, 0.34) : vec3(0.74, 0.89, 1));
  const stripe = p.x
    .abs()
    .sub(boss ? 0.37 : 0.59)
    .abs();
  const trim = smoothstep(boss ? 0.061 : 0.026, boss ? 0.068 : 0.033, stripe).oneMinus();
  const hull = mix(paint, boss ? vec3(1, 0.46, 0.025) : vec3(1, 0.15, 0.012), trim)
    .mul(light)
    .add(vec3(0.24, 0.45, 0.68).mul(rim))
    .add(vec3(1, 0.79, 0.52).mul(gleam));

  const radius = p.xy.length();
  const front = smoothstep(0.43, 0.5, p.z);
  const lens = smoothstep(0.164, 0.177, radius).oneMinus().mul(front);
  const core = smoothstep(0.01, 0.15, radius).oneMinus();
  const halo = smoothstep(0, 0.13, radius.sub(0.165).abs()).oneMinus().pow(3).mul(front);
  const glow = vec3(1, 0.063, 0.009).mul(halo);
  material.colorNode = mix(hull, vec3(1, core.mul(0.17).add(0.015), 0.006), lens).add(glow);
  return new Mesh(airframe(), material);
}
