import { Group } from 'three/webgpu';
import type { Player } from './game';
import { glove } from './glove';
import { Parts } from './viewmodel-parts';

const graphite = 0x263242,
  steel = 0x657889,
  ceramic = 0xe7edf0,
  rubber = 0x101720,
  orange = 0xff5b0c;

function projector(b: Parts) {
  b.add(graphite, [0, 0, 264], [106, 115, 490], 16);
  b.add(steel, [0, 0, 27], [102, 100, 54], 21);
  b.add(rubber, [0, 0, 54], [107, 109, 18], 16);
  b.add(0, [0, 0, 68], [108, 111, 8], 4, undefined, 0.01);
  b.add(graphite, [0, 0, 89], [120, 124, 34], 14);
  // A recessed blue plasma channel flanked by ceramic armour.
  b.add(rubber, [0, 56, 211], [80, 20, 236], 8);
  b.add(0, [0, 67, 219], [28, 3, 227], 0, undefined, 0.01);
  for (const side of [-1, 1]) {
    b.add(ceramic, [side * 47, 19, 195], [38, 82, 173], 10);
    b.add(steel, [side * 30, 61, 210], [13, 10, 214], 4);
    b.add(orange, [side * 48, 18, 291], [36, 82, 14], 6);
    b.add(ceramic, [side * 45, 6, 392], [38, 101, 178], 12);
    b.add(graphite, [side * 55, 4, 399], [25, 36, 161], 6);
    b.add(steel, [side * 54, -46, 370], [30, 15, 207], 5);
  }
  for (let j = 0; j < 8; j++) {
    b.add(steel, [0, 67, 112 + j * 24], [53, 8, 7], 2);
    b.add(graphite, [-66, 30, 129 + j * 19], [3, 21, 10], 1, [0.36, 0, 0]);
  }
  for (let i = 0; i < 4; i++) b.add(orange, [-68, 4, 340 + i * 12], [2, 17, 5], 0, [0.35, 0, 0]);
  b.add(rubber, [-68, 3, 425], [3, 19, 66], 1);
  for (let i = 0; i < 5; i++) b.add(0, [-70, 3, 404 + 10 * i], [1, 4, 8], 0, undefined, 0.05 + 0.21 * i);
  for (const z of [316, 465]) {
    b.add(steel, [-64, 35, z], [3, 10, 10], 1, [0.78, 0, 0]);
    b.add(rubber, [-66, 35, z], [2, 5, 5], 0, [0.78, 0, 0]);
  }
  b.add(graphite, [-64, 32, 391], [1, 2, 104]);
  b.add(orange, [-64, 38, 358], [1, 4, 36]);
  // Open hexagonal field loop and charge readout.
  b.add(graphite, [0, 57, 351], [109, 30, 101], 9);
  for (const s of [-1, 1]) {
    b.add(steel, [s * 49, 97, 346], [13, 64, 44], 5);
    b.add(graphite, [s * 49, 97, 363], [15, 63, 26], 5);
    b.add(rubber, [s * 49, 98, 376], [10, 31, 3], 1);
    b.add(0, [s * 49, 106, 378], [3, 11, 1], 0, undefined, 0.01);
    b.add(graphite, [s * 39, 133, 356], [16, 36, 38], 5, [0, 0, s * 0.78]);
  }
  b.add(graphite, [0, 144, 355], [67, 15, 42], 5);
  b.add(steel, [0, 152, 355], [38, 3, 27], 1);
  b.add(orange, [0, 144, 376], [23, 4, 1]);
  b.add(steel, [0, 67, 399], [102, 34, 56], 8);
  b.add(rubber, [0, 68, 426], [87, 23, 6], 3);
  for (let i = 0; i < 7; i++) b.add(0, [(i - 3) * 10, 68, 430], [6, 11, 2], 0, undefined, 0.04 + i * 0.15);
  b.add(graphite, [0, 49, 493], [93, 28, 116], 9);
  b.add(rubber, [0, 64, 472], [76, 5, 72], 2);
  b.add(graphite, [0, 0, 534], [99, 110, 78], 10);
  b.add(orange, [0, 26, 517], [107, 67, 13], 5);
  for (let i = 0; i < 5; i++) b.add(steel, [0, 67, 446 + 13 * i], [69, 5, 6], 2);
}

export function viewmodel() {
  const root = new Group();
  const parts = new Parts();
  projector(parts);
  glove(parts);
  const { mesh, energy } = parts.build();
  root.add(mesh);
  const emitter = root.position;
  return {
    root,
    emitter,
    update(p: Player, aspect: number) {
      const width = Math.min(1, aspect / 1.15);
      const dash = Math.sin(Math.PI * Math.max(0, (p.dash - 1.2) / 0.3));
      const stride = 0.003 * Math.sin(p.x * 2.8 + p.z * 3.4);
      const drift = Math.sin(p.time * 2.7);
      root.scale.set(0.00076 + width * 0.00024, 0.001, 0.001);
      root.position.set(
        0.029 + width * 0.021 + stride,
        -0.166 + drift * 0.003 + 0.13 * p.flash - 0.05 * dash,
        -0.79 + 0.24 * p.flash - 0.08 * (1 - width),
      );
      root.rotation.set(
        0.15 + stride + 0.11 * dash,
        -0.095 + width * 0.48,
        drift * 0.012 - 0.17 * dash - 0.3 * p.hurt,
        'YXZ',
      );
      energy.set(1 - p.heat / 100, p.shield / 100, p.jammed ? 1 : Math.max(0, (p.heat - 60) / 40));
    },
  };
}
