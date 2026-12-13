import { BackSide, DataTexture, LinearFilter, Mesh, PlaneGeometry, SphereGeometry, type Vector3 } from 'three/webgpu';
import { mix, positionLocal, smoothstep, texture, screenUV, uniform, vec2, vec3 } from 'three/tsl';
import { pixelMaterial } from './geometry';
import alps from './alps.json';
import ice from './ice.json';

function photo(data: { width: number; height: number; pixels: string; palette?: number[] }) {
  const { width, height, palette } = data;
  const rgba = new Uint8Array(width * height * 4);
  const pixels = atob(data.pixels);
  if (palette) {
    for (let i = 0; i < pixels.length; i++) {
      const c = palette[pixels.charCodeAt(i)];
      rgba[i * 4] = c >> 16;
      rgba[i * 4 + 1] = c >> 8;
      rgba[i * 4 + 2] = c;
      rgba[i * 4 + 3] = 255;
    }
  } else {
    for (let i = 0; i < pixels.length; i++) rgba[i] = pixels.charCodeAt(i);
  }
  const map = new DataTexture(rgba, width, height);
  map.minFilter = map.magFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}

const corners = screenUV.sub(0.5).length();
const falloff = smoothstep(0.24, 0.74, corners);
function runway(map: DataTexture, shadows: Vector3[]) {
  const material = pixelMaterial();
  const p = positionLocal.xz;
  const x = p.x.abs();
  // The four channels store asphalt, snow, surface relief and roughness.
  const detail = texture(map, p.mul(0.17).fract());
  const bank = texture(map, p.mul(0.043).add(0.5).fract());
  const tracks = smoothstep(0.21, 0.4, x.sub(1.12).abs());
  const verge = smoothstep(2.1, 5.2, x.add(bank.r));
  const cover = bank.g
    .mul(0.41)
    .add(detail.g.mul(0.45))
    .add(detail.r.mul(0.18))
    .add(verge.mul(0.34))
    .add(tracks.mul(0.15));
  const frost = smoothstep(0.7, 0.8, cover);
  const light = vec3(0.73, 0.83, 1).mul(detail.g.mul(0.36).add(0.68));
  const paint = smoothstep(0.06, 0.083, x.sub(3.25).abs())
    .oneMinus()
    .mul(smoothstep(0.15, 0.55, detail.a));
  const road = mix(vec3(0.032, 0.055, 0.09).mul(detail.r.add(0.55)), vec3(1, 0.55, 0.08), paint);
  const reflection = p.x.add(p.y.mul(0.39)).add(detail.b.sub(0.5).mul(1.9));
  const glare = vec3(0.94, 0.45, 0.19).div(reflection.mul(reflection).mul(0.43).add(1));
  const lamps = p.sub(vec2(-6.6, -6.25)).mul(vec2(1, 0.47));
  const spill = vec3(0.8, 0.32, 0.078).div(lamps.dot(lamps).mul(0.72).add(1));
  const wet = smoothstep(1, 12, p.length()).mul(detail.a.add(0.15));
  let color = mix(road.add(glare.add(0.32).mul(wet)), light.add(glare.mul(0.33)), frost).add(spill);
  for (const center of shadows) {
    const drone = uniform(center);
    const delta = p.sub(drone.xz);
    color = color.mul(smoothstep(0.04, 1, delta.dot(delta).mul(drone.y)).mul(0.56).add(0.44));
  }

  for (const [cx, cz, w, d] of [
    [6.8, -6.5, 1.32, 0.4],
    [-6.6, -8.5, 1.3, 2],
    [7, -11, 1.32, 0.4],
    [9, -14, 1.2, 2.85],
    [-10, -15, 1.2, 2.85],
    [3.5, -17.4, 0.46, 0.25],
    [-3.5, -17.4, 0.46, 0.25],
  ]) {
    const dist = p.sub(vec2(cx, cz)).abs().sub(vec2(w, d)).max(0);
    color = color.mul(smoothstep(0, 1.18, dist.length()).mul(0.83).add(0.17));
  }
  color = color.mul(smoothstep(-20, -16, p.y).mul(0.75).add(0.25));
  material.colorNode = mix(color, vec3(0.48, 0.58, 0.7), smoothstep(20, 54, p.length())).mul(falloff.mul(-0.58).add(1));
  return new Mesh(new PlaneGeometry(160, 160).rotateX(-Math.PI / 2).translate(0, -1.7, 0), material);
}

export function alpine(shadows: Vector3[]) {
  const sky = photo(alps);
  const snow = photo(ice);
  const material = pixelMaterial();
  material.side = BackSide;
  material.colorNode = texture(sky).rgb.pow(2.2).mul(falloff.mul(-0.64).add(1));
  const sphere = new SphereGeometry(145, 96, 48, Math.PI / 2);
  const uv = sphere.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 1 - uv.getX(i), (1.08 - (uv.getY(i) - 0.5) * Math.PI * 1.4) / 1.2);
  const backdrop = new Mesh(sphere, material);
  return {
    backdrop,
    ground: runway(snow, shadows),
    dispose() {
      sky.dispose();
      snow.dispose();
    },
  };
}
