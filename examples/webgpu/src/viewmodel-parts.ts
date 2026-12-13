import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  Euler,
  Mesh,
  Quaternion,
  SphereGeometry,
  Vector3,
} from 'three/webgpu';
import { attribute, mix, positionLocal, smoothstep, step, uniform, vec3 } from 'three/tsl';
import { pixelMaterial } from './geometry';

export type XYZ = [number, number, number];
const box = new BoxGeometry();
const rounded = new BoxGeometry(1, 1, 1, 3, 3, 3);
const oval = new SphereGeometry(0.5, 12, 8);

const side = (v: number) => (Math.abs(v) > 0.4 ? Math.sign(v) : 0);

// Assemble in millimetres, baking the dusk light and bevel normals once per part.
export class Parts {
  private indices: number[] = [];
  private positions: number[] = [];
  private colors: number[] = [];
  private surface: number[] = [];

  add(hex: number, center: XYZ, size: XYZ, bevel: number | 'oval' = 0, angles: XYZ = [0, 0, 0], signal = 0) {
    const shape = bevel === 'oval' ? oval : bevel ? rounded : box;
    const { position, normal } = shape.attributes;
    const first = this.surface.length;
    for (const index of shape.index!.array) this.indices.push(first + index);
    const rotation = new Quaternion().setFromEuler(new Euler(...angles, 'YXZ'));
    const color = new Color(hex);
    if (typeof bevel === 'number') bevel = Math.min(bevel, size[0] / 2, size[1] / 2, size[2] / 2);
    const point = new Vector3(),
      n = new Vector3();
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i);
      n.fromBufferAttribute(normal, i);
      if (typeof bevel === 'number' && bevel) {
        // The outside vertex of each edge sits on the rounded corner.
        n.set(side(point.x), side(point.y), side(point.z)).normalize();
        for (let axis = 0; axis < 3; axis++) {
          point.setComponent(
            axis,
            Math.sign(point.getComponent(axis)) * (size[axis] / 2 - bevel) + n.getComponent(axis) * bevel,
          );
        }
      } else {
        point.set(point.x * size[0], point.y * size[1], point.z * size[2]);
        if (shape === oval) n.set(n.x / size[0], n.y / size[1], n.z / size[2]).normalize();
      }
      point.applyQuaternion(rotation);
      n.applyQuaternion(rotation);
      const sky = Math.max(0.06, 0.34 + 0.42 * n.y - 0.12 * n.x + 0.09 * n.z);
      const edge = Math.max(0, 0.78 * n.y - 0.62 * n.x) ** 14;
      const sun = Math.max(0, 0.78 * n.y + 0.54 * n.x - 0.31 * n.z) ** 8;
      const sheen = shape === oval ? 0.12 : 1;
      const tint = signal ? 0 : sheen * (edge * 0.3 + 0.018 * Math.max(0, n.y));
      this.positions.push(point.x + center[0], point.y + center[1], point.z + center[2]);
      this.colors.push(
        color.r * sky + tint * 0.78 + sun * 0.55 * sheen,
        color.g * sky * 1.06 + tint + sun * 0.28 * sheen,
        color.b * sky * 1.15 + tint * 1.22 + sun * 0.12 * sheen,
      );
      this.surface.push(signal);
    }
  }

  // Sweep elliptical cross sections along the arm. A shared frame keeps the seams continuous.
  loft(hex: number, rings: [number, number, number, number, number][]) {
    const c = new Color(hex);
    const centers = rings.map(([x, y, z]) => new Vector3(x, y, z));
    const up = new Vector3(0, 1, 0);
    const sides = 16;
    for (let i = 0; i < rings.length; i++) {
      const axis = new Vector3()
        .subVectors(centers[Math.min(i + 1, rings.length - 1)], centers[Math.max(0, i - 1)])
        .normalize();
      const across = new Vector3().crossVectors(up, axis).normalize();
      up.crossVectors(axis, across);
      const first = this.surface.length;
      for (let j = 0; j < sides; j++) {
        const a = (j * Math.PI * 2) / sides;
        const x = Math.cos(a),
          y = Math.sin(a);
        const point = centers[i]
          .clone()
          .addScaledVector(across, x * rings[i][3])
          .addScaledVector(up, y * rings[i][4]);
        this.positions.push(point.x, point.y, point.z);
        const normal = across.clone().multiplyScalar(x).addScaledVector(up, y);
        const sky = Math.max(0.08, 0.46 + 0.47 * normal.y - 0.25 * normal.x);
        const rim = Math.max(0, normal.y * 0.79 + normal.x * 0.56 - normal.z * 0.25) ** 8;
        this.colors.push(c.r * sky + 0.14 * rim, c.g * sky + 0.08 * rim, c.b * sky + 0.05 * rim);
        this.surface.push(0);
        if (i) {
          const u = first + j,
            v = first + ((j + 1) % sides);
          this.indices.push(u - sides, v - sides, u, u, v - sides, v);
        }
      }
    }
  }

  build() {
    const geometry = new BufferGeometry();
    geometry.setIndex(this.indices);
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute('coat', new BufferAttribute(new Float32Array(this.colors), 3));
    geometry.setAttribute('status', new BufferAttribute(new Float32Array(this.surface), 1));
    const material = pixelMaterial();
    const p = positionLocal;
    const grain = p
      .dot(vec3(1.2, 1.6, 0.52))
      .sin()
      .mul(p.dot(vec3(0.3, 0.57, 1.7)).sin());
    const scratches = p
      .dot(vec3(0.64, 1.32, 0.026))
      .sin()
      .mul(grain);
    const scuff = smoothstep(0.71, 1, scratches).mul(0.032);
    const body = attribute('coat', 'vec3').mul(grain.mul(0.14).add(1)).add(scuff);
    // Signed thresholds share the channel between the shield (-) and charge (+) meters.
    const gauge = attribute('status', 'float');
    const energy = uniform(new Vector3());
    const level = mix(energy.x, energy.y, step(gauge, 0));
    const lit = smoothstep(gauge.abs().sub(0.05), gauge.abs(), level);
    const glow = mix(vec3(0.15, 0.96, 1), vec3(1, 0.16, 0.025), energy.z.mul(step(0, gauge)));
    material.colorNode = mix(body, glow.mul(lit.mul(0.97).add(0.03)), step(0.001, gauge.abs()));
    return { mesh: new Mesh(geometry, material), energy: energy.value };
  }
}
