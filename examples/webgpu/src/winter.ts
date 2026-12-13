import { positionLocal, uniform, vec3 } from 'three/tsl';
import { Color } from 'three/webgpu';
import { Batch } from './geometry';

function randomSource() {
  let seed = 427;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

export function forest() {
  const b = new Batch(),
    random = randomSource();
  const shade = new Color(0x192f41),
    snow = new Color(0xe0f3ff),
    ice = new Color(0x69849f);
  function spruce(x: number, z: number, h: number) {
    b.box(x, h * 0.37 - 1.7, z, 0.16, h * 0.74, 0.16, 0x433738);
    const count = z < -20 ? 90 : 215;
    for (let i = 0; i < count; i++) {
      const layer = i / count;
      const y = h * (1 - layer * 0.8) - 1.7;
      const a = i * 2.4 + random() * 0.25;
      const r = (0.03 + 0.21 * layer) * h * (0.62 + random() * 0.55);
      const dx = Math.cos(a) * r,
        dz = Math.sin(a) * r;
      const lit = (0.47 + 0.39 * Math.cos(a - 0.2)) * (0.65 + 0.35 * random());
      const drop = h * (0.025 + 0.036 * random());
      for (const side of [-1, 1]) {
        const fork = 0.27 * side;
        b.point([x, y, z], ice, 0.38);
        b.point([x + dx, y - drop, z + dz], snow, lit);
        b.point([x + dx * 0.72 - dz * fork, y - drop * 1.4, z + dz * 0.72 + dx * fork], shade, 0.94);
        b.point([x + dx * 0.28, y - drop * 0.48, z + dz * 0.28], shade);
        b.point([x + dx * 0.85, y - drop * 0.95, z + dz * 0.85], ice, lit);
        b.point([x + dx * 0.6 - dz * fork, y - drop * 1.89, z + dz * 0.6 + dx * fork], shade);
      }
    }
  }
  for (const side of [-1, 1]) {
    spruce(side * 9, -9.4, side === 1 ? 6.9 : 5.3);
    spruce(side * 11.7, -10.4, 4.8);
    for (let i = 0; i < 11; i++) {
      spruce(side * (13 + random() * 8), 7 - i * 3.1, 4 + random() * 6);
      spruce(side * (3.2 + i * 1.7), -27 - random() * 4, 4.6 + random() * 4);
    }
  }
  return b.mesh();
}

export function snowfall() {
  const b = new Batch(),
    random = randomSource();
  for (let i = 0; i < 720; i++) {
    const x = random() * 36 - 18,
      y = random() * 14 - 3,
      z = random() * 23 - 19;
    const r = 0.003 + random() * 0.011;
    b.quad([x, y, z], [x + r, y, z], [x + 2 * r, y + r * 2, z], [x + r, y + r * 2, z], 0x92aac1, 0xe2f6ff);
  }
  const time = uniform(0);
  const height = positionLocal.y.add(3).sub(time.mul(1.4)).div(14).fract().mul(14).sub(3);
  const mesh = b.mesh(vec3(positionLocal.x.add(time.mul(0.42).sin().mul(1.6)), height, positionLocal.z));
  return { mesh, time };
}
