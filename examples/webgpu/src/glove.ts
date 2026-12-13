import { Euler, Vector3 } from 'three/webgpu';
import { type Parts, type XYZ } from './viewmodel-parts';

export function glove(b: Parts) {
  const fabric = 0x29353f,
    leather = 0x18212b,
    seam = 0x111a23;
  // Taper the sleeve through the cuff and into the heel of the palm.
  b.loft(0x52626b, [
    [-447, -165, 414, 72, 71],
    [-346, -118, 359, 85, 76],
    [-321, -107, 341, 70, 69],
    [-310, -100, 335, 75, 74],
    [-263, -82, 307, 69, 66],
    [-247, -76, 297, 56, 53],
  ]);
  b.loft(leather, [
    [-276, -85, 312, 60, 58],
    [-226, -69, 282, 52, 47],
    [-200, -60, 263, 47, 41],
    [-178, -54, 249, 45, 39],
    [-151, -47, 230, 49, 40],
    [-116, -46, 208, 55, 44],
    [-88, -49, 193, 61, 49],
    [-65, -61, 184, 61, 44],
    [-31, -76, 180, 53, 26],
    [2, -78, 178, 42, 18],
  ]);
  // The thumb curves out of the palm towards the ceramic side panel.
  b.loft(fabric, [
    [-135, -46, 223, 31, 28],
    [-113, -35, 201, 31, 29],
    [-96, -21, 185, 27, 26],
    [-90, -6, 165, 22, 21],
    [-88, -1, 154, 19, 19],
    [-86, 5, 136, 19, 20],
    [-83, 10, 120, 18, 18],
    [-81, 10, 113, 16, 16],
    [-79, 9, 107, 11, 12],
    [-77, 7, 103, 0, 0],
  ]);
  b.add(seam, [-88, -1, 154], [41, 41, 5], 'oval', [0.34, -0.14, 0]);
  b.add(0x384652, [-93, 19, 132], [21, 9, 31], 5, [0.26, -0.23, 0.48]);
  for (let i = 0; i < 4; i++) {
    const z = 134 + i * 28,
      curl = i * 3;
    b.loft(i % 2 ? leather : 0x29353e, [
      [-87, -59, z, 17, 22],
      [-44, -79, z, 16, 19],
      [28, -76, z, 15, 17],
      [60, -61, z, 14, 16],
      [74, -30 - curl, z, 14, 15],
      [73, -8 - curl, z, 9, 10],
      [69, -5 - curl, z, 0, 0],
    ]);
  }
  const wrist: XYZ = [0.34, -0.96, 0];
  const pad = new Euler(...wrist, 'YXZ');
  b.add(fabric, [-150, -12, 236], [65, 23, 66], 10, wrist);
  for (let i = -1; i <= 1; i++) {
    const offset = new Vector3(0, 12, i * 13).applyEuler(pad);
    b.add(seam, [-150 + offset.x, -12 + offset.y, 236 + offset.z], [41, 4, 5], 2, wrist);
  }
  b.loft(seam, [
    [-259, -80, 304, 63, 58],
    [-251, -77, 299, 64, 60],
    [-210, -64, 271, 59, 54],
    [-202, -61, 266, 51, 46],
  ]);
  b.loft(0x39434a, [
    [-248, -76, 297, 65, 61],
    [-215, -65, 274, 61, 56],
  ]);
  const dial: XYZ = [-1.04, -0.52, -0.07];
  const rotation = new Euler(...dial, 'YXZ');
  function panel(x: number, z: number, w: number, h: number, d: number, color: number, level = 0) {
    const local = new Vector3(x, 0, z).applyEuler(rotation);
    b.add(color, [-222 + local.x, -17 + local.y, 307 + local.z], [w, h, d], Math.min(6, d / 2), dial, level);
  }
  panel(0, 0, 69, 52, 24, leather);
  panel(-35, 0, 4, 18, 12, 0xff5b0c);
  panel(0, 12, 61, 45, 6, 0x71808a);
  panel(0, 15, 55, 39, 6, seam);
  for (let i = 0; i < 4; i++) panel((i - 1.5) * 10, 19, 6, 17, 2, 0, -(0.1 + i * 0.25));
}
