import type { Mesh } from 'three/webgpu';
import { snowcat } from './snowcat';
import { Structure } from './structure';

const iron = 0x303b49,
  steel = 0x69798a,
  frost = 0xd8e9f6,
  orange = 0xed5326;
const sides = [-1, 1];

function hangars(b: Structure) {
  for (const s of sides) {
    const x = 8 * s;
    b.box(x, 0, -23.1, 10, 3.4, 6.2, 0x82909a);
    b.box(x, -1.34, -19.95, 10, 0.72, 0.2, iron);
    b.box(x, -0.94, -19.82, 10, 0.1, 0.1, orange);
    b.box(x, 1.7, -23.1, 10.2, 0.21, 6.7, iron);
    b.box(x, 1.85, -23.1, 10.27, 0.14, 6.74, frost);
    for (let i = 0; i <= 5; i++) b.box((3 + i * 2) * s, 0, -19.89, 0.12, 3.4, 0.19, steel);
    const facade = x + s * 0.82;
    b.box(facade, 0.68, -19.8, 4.85, 1.05, 0.26, iron);
    for (let i = 0; i < 8; i++) {
      const left = facade - 2.33 + i * 0.59;
      b.quad(
        [left, 0.26, -19.66],
        [left + 0.54, 0.26, -19.66],
        [left + 0.54, 1.11, -19.66],
        [left, 1.11, -19.66],
        i % 3 === 0 ? 0x38444f : 0x775348,
        i % 3 === 0 ? 0x8994ac : 0xffd99e,
      );
    }
    b.box(facade, 0.86, -19.61, 4.9, 0.05, 0.08, iron);
    b.box(facade, 0.16, -19.61, 5.03, 0.09, 0.3, frost);
    b.box(5.63 * s, -0.58, -19.83, 1.08, 2.24, 0.28, iron);
    b.box(5.63 * s, -0.6, -19.655, 0.9, 2.14, 0.1, 0xb2c1ca);
    b.box(5.63 * s, -0.02, -19.59, 0.62, 0.42, 0.05, iron);
    b.box(5.63 * s, -0.02, -19.55, 0.53, 0.33, 0.04, 0xefaf62, true);
    b.box(5.91 * s, -0.58, -19.56, 0.16, 0.043, 0.1, iron);
    b.box(5.63 * s, 0.72, -19.63, 0.68, 0.09, 0.26, 0xffeac2, true);
    // Side sheds face the runway.
    b.box(s * 14, 0, -16.2, 3.8, 3.4, 9.6, steel);
    b.box(s * 14, 1.75, -16.2, 4.2, 0.23, 9.9, frost);
    for (let i = 0; i < 6; i++) {
      b.box(s * 12.05, 0, -12 - i * 1.43, 0.16, 3.4, 0.13, iron);
      b.box(s * 12.06, 0.81, -12.65 - i * 1.43, 0.12, 0.59, 1.06, i % 2 ? 0x243646 : 0xffca86, i % 2 === 0);
    }
  }
  b.box(0, 0.36, -21.65, 6.2, 4.12, 3.1, iron);
  for (let i = 0; i < 14; i++) b.box(0, -1.55 + i * 0.235, -20, 5.85, 0.211, 0.16, 0x586775);
  b.box(0, 0, -19.87, 0.07, 3.4, 0.16, iron);
  b.box(0, 2.1, -19.94, 6.5, 0.74, 0.9, steel);
  b.box(0, 2.55, -20.99, 6.7, 0.16, 3.17, frost);
  b.box(0, 1.92, -19.415, 3.7, 0.18, 0.19, iron);
  b.box(0, 1.92, -19.301, 3.46, 0.073, 0.05, 0xffebbb, true);
  for (const s of sides) {
    b.box(s * 3, 0.12, -19.7, 0.33, 3.65, 0.64, iron);
    b.box(s * 3, 1.35, -19.36, 0.13, 0.6, 0.06, 0xff962e, true);
    for (let i = 0; i < 3; i++) {
      const x = (1.93 + 0.32 * i) * s;
      b.quad(
        [x, -1.48, -19.9],
        [x + 0.16 * s, -1.48, -19.9],
        [x + 0.29 * s, -1.18, -19.9],
        [x + 0.13 * s, -1.18, -19.9],
        0x875327,
        0xe6a360,
      );
    }
    b.box(s * 4.09, 0.62, -19.66, 1.8, 1.42, 0.18, 0xd63816, true);
    b.box(s * 4.09, 1.36, -19.63, 1.86, 0.071, 0.27, frost);
    for (let i = 0; i < 2; i++) {
      const x = s * (3.28 + i * 0.57);
      b.box(x, -1.05, -17.4, 0.19, 1.3, 0.19, orange);
      b.box(x, -0.65, -17.4, 0.2, 0.15, 0.2, frost);
      b.box(x, -0.4, -17.4, 0.21, 0.07, 0.21, 0xffca69, true);
    }
  }
  b.box(-4.09, 0.62, -19.54, 1, 0.32, 0.09, 0xfff5dd, true);
  b.box(-4.09, 0.62, -19.53, 0.32, 1, 0.09, 0xfff5dd, true);
  b.box(3.74, 0.62, -19.54, 0.58, 0.94, 0.08, 0xfff5dd, true);
  b.box(3.74, 0.62, -19.51, 0.24, 0.62, 0.04, 0xd63816, true);
  b.box(4.45, 1, -19.54, 0.6, 0.18, 0.08, 0xfff5dd, true);
  b.quad([4.24, 0.16, -19.49], [4.44, 0.16, -19.49], [4.75, 0.94, -19.49], [4.55, 0.94, -19.49], 0xfff5dd);
}

function tower(b: Structure) {
  const x = -7.2,
    z = -21;
  for (const s of sides) {
    b.box(x + s * 1.15, 2.84, z, 0.22, 2.0, 2.0, steel);
    b.beam([x + s * 1.15, 1.85, z + 1], [x - s * 1.15, 3.66, z + 1], 0.13, iron);
  }
  b.box(x, 3.73, z, 4.3, 0.31, 3.9, iron);
  b.box(x, 3.91, z, 4.42, 0.1, 4.02, frost);
  b.box(x, 4.22, z, 3.64, 0.65, 3.18, orange);
  b.box(x, 5.03, z, 3.68, 1.06, 3.2, 0xffd896, true);
  for (let i = 0; i <= 6; i++) {
    const left = x - 1.85 + i * 0.62;
    if (i < 6)
      b.quad(
        [left, 4.52, z + 1.61],
        [left + 0.62, 4.52, z + 1.61],
        [left + 0.62, 5.51, z + 1.61],
        [left, 5.51, z + 1.61],
        0xd1834e,
        0xfff9cf,
      );
    b.box(left, 5, z + 1.63, 0.078, 1.13, 0.12, iron);
    b.box(x + 1.84, 5, z - 1.62 + i * 0.54, 0.1, 1.12, 0.075, iron);
  }
  b.box(x, 5.6, z, 4.02, 0.18, 3.54, iron);
  b.box(x, 5.74, z, 4.1, 0.14, 3.59, frost);
  const antenna = x + 0.76;
  for (const s of sides) {
    b.beam([antenna + s * 0.36, 5.76, z], [antenna + s * 0.12, 8.33, z], 0.068, steel);
    for (let i = 0; i < 4; i++) {
      const h = 5.77 + 0.64 * i,
        w = 0.36 - i * 0.06;
      b.beam([antenna + s * w, h, z], [antenna - s * (w - 0.06), h + 0.64, z], 0.037, steel);
    }
  }
  b.box(antenna, 8.29, z, 0.32, 0.23, 0.23, iron);
  b.box(antenna, 8.73, z, 0.059, 0.92, 0.059, iron);
  b.box(antenna, 9.23, z, 0.12, 0.15, 0.12, 0xff3424, true);
  b.box(x - 1.2, 6.4, z, 0.052, 1.31, 0.052, iron);
  for (let i = 0; i < 7; i++) b.box(x - 2 + i * 0.67, 4.27, z + 1.89, 0.045, 0.66, 0.045, steel);
  b.box(x, 4.59, z + 1.89, 4.12, 0.051, 0.051, steel);
}

// A shallow curved reflector, tilted up and towards the pass.
function dish(b: Structure) {
  const x = -3.5,
    z = -22.6;
  b.box(x, 3.12, z, 0.21, 2.43, 0.21, steel);
  function rim(i: number): [number, number, number] {
    const a = (i * Math.PI) / 12,
      r = Math.cos(a) * 1.56;
    const depth = Math.sin(a) * 1.56;
    return [x - r * 0.64 + depth * 0.46 + 0.28, 4.35 + r * 0.71 + 0.28, z - depth * 0.89 - r * 0.33];
  }
  const center: [number, number, number] = [x, 4.35, z];
  for (let i = 0; i < 24; i++) {
    const a = rim(i),
      c = rim(i + 1);
    b.triangle(center, a, c, 0x66788a, 0xcbd4dd);
    b.beam(a, c, 0.049, frost);
    if (i % 6 === 0) b.beam(a, [x + 1, 4.5, z + 0.52], 0.035, iron);
  }
  b.box(x + 1, 4.5, z + 0.52, 0.24, 0.22, 0.23, steel);
}

function barrier(b: Structure, x: number, z: number) {
  b.box(x, -1.47, z, 2.68, 0.46, 0.73, 0x8b9399);
  b.box(x, -0.94, z, 2.61, 0.68, 0.4, 0xb0bbc5);
  b.box(x, -0.6, z, 2.64, 0.09, 0.43, frost);
  for (const s of sides) {
    const front = z + s * 0.205;
    for (const edge of [x - 1.3, x + 1.3]) {
      b.triangle([edge, -1.24, z + s * 0.365], [edge, -1.24, z + s * 0.2], [edge, -0.98, front], 0x536076, 0x8494a3);
    }
    b.quad(
      [x - 1.3, -1.24, z + s * 0.365],
      [x + 1.3, -1.24, z + s * 0.365],
      [x + 1.3, -0.98, front],
      [x - 1.3, -0.98, front],
      0x626e7c,
      0x98b1c7,
    );
    b.box(x + s * 0.84, -1.61, z, 0.28, 0.18, 0.74, iron);
    b.box(x + s * 1.18, -0.77, z, 0.13, 0.15, 0.43, 0xffbc55, true);
    b.box(x + s * 1.04, -1.31, z, 0.09, 0.045, 0.746, steel);
  }
  b.box(x, -0.815, z + 0.21, 2.08, 0.31, 0.03, orange);
  for (let i = 0; i < 5; i++) {
    const a = x - 1.01 + i * 0.413,
      f = z + 0.231;
    b.quad([a, -0.97, f], [a + 0.16, -0.97, f], [a + 0.37, -0.66, f], [a + 0.21, -0.66, f], 0x8a9baa, 0xc6d4dc);
  }
}

function container(b: Structure, x: number, z: number, color: number) {
  b.box(x, -0.47, z, 2.38, 2.46, 5.68, color);
  b.box(x, 0.81, z, 2.51, 0.14, 5.8, frost);
  for (const s of sides) {
    for (let i = 0; i < 17; i++) b.box(x + s * 1.19, -0.47, z - 2.68 + i * 0.334, 0.09, 2.34, 0.135, color);
    for (const h of [-1.59, 0.66]) b.box(x + s * 1.19, h, z, 0.12, 0.18, 5.76, iron);
    b.box(x + s * 0.58, -0.47, z + 2.86, 1.145, 2.26, 0.065, iron);
    b.box(x + s * 0.58, -0.47, z + 2.91, 1.065, 2.16, 0.063, color);
    for (const offset of [0.22, 0.91]) {
      b.box(x + s * offset, -0.47, z + 2.97, 0.047, 2.31, 0.053, 0xb9c2c5);
      b.box(x + s * (offset + 0.09), -0.91, z + 3, 0.24, 0.06, 0.063, steel);
    }
    for (const h of [0.42, -0.48, -1.28]) b.box(x + s * 1.1, h, z + 2.961, 0.2, 0.076, 0.06, steel);
  }
  b.box(x + 0.57, 0.22, z + 2.95, 0.43, 0.21, 0.04, frost);
  b.box(x + 0.57, 0.22, z + 2.98, 0.31, 0.065, 0.04, iron);
}

function powerLine(b: Structure, s: number) {
  const x = 11 * s;
  for (const z of [-8, -18]) {
    b.box(x, 1.65, z, 0.19, 6.7, 0.19, steel);
    b.box(x, 4.57, z, 1.91, 0.11, 0.15, iron);
    b.box(x, 4.66, z, 1.95, 0.07, 0.18, frost);
    b.beam([x, 3.38, z], [x - s * 1.49, 4.07, z], 0.1, iron);
    b.box(x - s * 1.49, 4.07, z, 0.82, 0.21, 0.45, iron);
    b.box(x - s * 1.49, 4.01, z + 0.09, 0.71, 0.16, 0.36, 0xffe2aa, true);
    for (const k of sides) b.box(x + k * 0.74, 4.79, z, 0.1, 0.31, 0.1, steel);
  }
  for (const k of sides) {
    const point = (i: number): [number, number, number] => [x + k * 0.74, 4.91 - 0.045 * i * (8 - i), -8 - 1.25 * i];
    for (let i = 0; i < 8; i++) b.beam(point(i), point(i + 1), 0.031, iron);
    // The return line drops behind the hangar to the relay on the roof.
    const line = (i: number): [number, number, number] => [
      x + k * 0.74 - s * i,
      4.91 - 0.04 * i * (7 - i) - 0.08 * i,
      -18 - i,
    ];
    for (let i = 0; i < 7; i++) b.beam(line(i), line(i + 1), 0.029, iron);
  }
  b.box(4 * s, 3.17, -25, 0.105, 2.56, 0.105, steel);
  b.box(4 * s, 4.34, -25, 1.65, 0.079, 0.08, steel);
}

export function outpost(): Mesh[] {
  const b = new Structure();
  hangars(b);
  tower(b);
  dish(b);
  snowcat(b);
  barrier(b, 6.8, -6.5);
  barrier(b, 7, -11);
  for (const s of sides) {
    powerLine(b, s);
  }
  container(b, 9, -14, 0xba4826);
  container(b, -10, -15, 0x526878);
  return [b.mesh()];
}
