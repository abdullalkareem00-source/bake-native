import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Mesh,
  Quaternion,
  Vector3,
} from 'three/webgpu';
import { attribute, mix, positionLocal, smoothstep, vec3 } from 'three/tsl';
import { pixelMaterial } from './geometry';

type Point = [number, number, number];
const unit = new BoxGeometry();
const up = new Vector3(0, 1, 0);

// Bake the blue skylight, sunset highlights and contact shading into one static draw.
export class Structure {
  private positions: number[] = [];
  private colors: number[] = [];
  private indices: number[] = [];

  triangle(a: Point, b: Point, c: Point, base: number, edge: number) {
    const i = this.positions.length / 3;
    const lo = new Color(base),
      hi = new Color(edge);
    this.positions.push(...a, ...b, ...c);
    this.colors.push(lo.r, lo.g, lo.b, hi.r, hi.g, hi.b, hi.r, hi.g, hi.b);
    this.indices.push(i, i + 1, i + 2);
  }

  quad(a: Point, b: Point, c: Point, d: Point, bottom: number, top = bottom) {
    const i = this.positions.length / 3;
    const lo = new Color(bottom),
      hi = new Color(top);
    this.positions.push(...a, ...b, ...c, ...d);
    this.colors.push(lo.r, lo.g, lo.b, lo.r, lo.g, lo.b, hi.r, hi.g, hi.b, hi.r, hi.g, hi.b);
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  beam(from: Point, to: Point, thickness: number, color: number) {
    const a = new Vector3(...from),
      b = new Vector3(...to);
    const delta = b.clone().sub(a);
    const mid = a.lerp(b, 0.5);
    this.box(
      mid.x,
      mid.y,
      mid.z,
      thickness,
      delta.length(),
      thickness,
      color,
      false,
      new Quaternion().setFromUnitVectors(up, delta.normalize()),
    );
  }

  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    hex: number,
    lit = false,
    rotation?: Quaternion,
  ) {
    const { position, normal } = unit.attributes;
    const v = new Vector3(),
      n = new Vector3(),
      c = new Color(hex);
    const first = this.positions.length / 3;
    for (let i = 0; i < position.count; i++) {
      v.set(position.getX(i) * w, position.getY(i) * h, position.getZ(i) * d);
      n.fromBufferAttribute(normal, i);
      if (rotation) {
        v.applyQuaternion(rotation);
        n.applyQuaternion(rotation);
      }
      this.positions.push(x + v.x, y + v.y, z + v.z);
      const sun = Math.max(0, n.x * 0.76 + n.y * 0.45 - n.z * 0.48);
      const sky = (0.49 + 0.37 * n.y) * Math.min(1, 0.44 + Math.max(0, y + v.y + 1.7) * 0.9);
      this.colors.push(
        c.r * (lit ? 1 : sky * 0.75 + sun * 0.87),
        c.g * (lit ? 1 : sky * 0.9 + sun * 0.48),
        c.b * (lit ? 1 : sky * 1.15 + sun * 0.23),
      );
    }
    for (const index of unit.index!.array) this.indices.push(first + index);
  }

  mesh() {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(this.colors), 3));
    geometry.setIndex(this.indices);
    const material = pixelMaterial();
    material.side = DoubleSide;
    const p = positionLocal;
    const grain = p
      .mul(51)
      .floor()
      .dot(vec3(0.1031, 0.653, 0.785))
      .fract();
    const seams = p.x.add(p.z).mul(3).fract().sub(0.5).abs();
    const grooves = smoothstep(0.44, 0.5, seams).mul(0.12);
    const daylight = smoothstep(-1.6, 2.6, p.y).mul(0.44).add(0.59);
    const albedo = attribute('color', 'vec3').mul(grain.mul(0.19).add(0.9).sub(grooves)).mul(daylight);
    // Light spill from the long lamp over the main door.
    const lamp = p.sub(vec3(0, 1.92, -19.3)).mul(vec3(0.48, 1, 1.5));
    const glow = vec3(0.38, 0.21, 0.08).div(lamp.dot(lamp).mul(7).add(1));
    const tower = p.sub(vec3(-7.2, 5, -19.4)).mul(vec3(0.63, 1.8, 0.75));
    const amber = vec3(0.83, 0.37, 0.078).div(tower.dot(tower).mul(1.47).add(1));
    const haze = p.sub(vec3(9, 3.4, -20));
    const sunset = vec3(0.38, 0.17, 0.06).div(haze.dot(haze).mul(0.12).add(1));
    const fog = smoothstep(12, 36, p.length()).mul(0.37);
    material.colorNode = mix(albedo.add(glow).add(amber).add(sunset), vec3(0.32, 0.45, 0.59), fog);
    return new Mesh(geometry, material);
  }
}
