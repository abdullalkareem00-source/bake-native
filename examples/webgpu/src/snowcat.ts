import type { Structure } from './structure';

// A rescue crawler parked on the west shoulder.
export function snowcat(b: Structure) {
  const red = 0xdd3216,
    frame = 0x202835,
    x = -6.6,
    z = -8.5;
  b.box(x, -0.72, z, 2.49, 0.7, 3.88, red);
  b.box(x, -0.48, z, 2.5, 0.14, 3.92, 0xffb664);
  b.box(x, 0.04, z + 0.85, 2.15, 1.45, 1.89, red);
  b.box(x, 0.8, z + 0.85, 2.24, 0.1, 1.97, frame);
  b.box(x, 0.88, z + 0.85, 2.19, 0.09, 1.94, 0xc6d7e1);
  b.box(x, -0.95, z + 2, 2.59, 0.19, 0.24, frame);
  b.box(x, -0.69, z + 1.97, 1.37, 0.33, 0.08, frame);
  b.box(x, -0.13, z - 1, 2, 0.55, 1.52, 0x7a281c);
  for (let i = 0; i < 4; i++) b.box(x, -0.8 + i * 0.079, z + 2.02, 1.24, 0.029, 0.05, 0x6a727a);
  for (const s of [-1, 1]) {
    const left = x + s * 0.504;
    b.quad(
      [left - 0.47, -0.093, z + 1.81],
      [left + 0.47, -0.093, z + 1.81],
      [left + 0.47, 0.64, z + 1.81],
      [left - 0.47, 0.64, z + 1.81],
      0x142432,
      0x56677c,
    );
    b.box(x + s * 1.08, 0.28, z + 0.86, 0.04, 0.72, 1.55, 0x223446);
    b.box(x + s * 1.11, 0.28, z + 0.8, 0.04, 0.73, 0.07, frame);
    b.box(x + s * 1.12, -0.24, z + 1.24, 0.1, 0.05, 0.24, frame);
    b.box(x + s * 0.82, 0.99, z + 1.48, 0.38, 0.15, 0.17, frame);
    b.box(x + s * 0.82, 1, z + 1.58, 0.29, 0.109, 0.04, 0xffc55f, true);
    b.box(x + s * 0.99, -0.67, z + 1.98, 0.42, 0.28, 0.1, frame);
    b.box(x + s * 0.99, -0.67, z + 2.04, 0.34, 0.17, 0.04, 0xffefb0, true);
    b.box(x + s * 0.93, -1.34, z, 0.58, 0.72, 3.83, 0x161b22);
    for (let i = 0; i < 6; i++) b.box(x + s * 0.93, -1.62 + 0.107 * i, z + 1.94, 0.6, 0.048, 0.083, 0x383c45);
    for (let i = 0; i < 6; i++) b.box(x + s * 1.22, -1.36, z - 1.53 + 0.6 * i, 0.05, 0.38, 0.39, 0x555961);
  }
}
