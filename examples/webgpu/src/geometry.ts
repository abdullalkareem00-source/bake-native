import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicNodeMaterial,
  type Node,
} from 'three/webgpu';
import { attribute, cameraProjectionMatrix, modelViewMatrix, positionLocal, screenSize, vec4 } from 'three/tsl';

// Place edges between sample centers, including on low-precision rasterizers.
export function pixelMaterial(position: Node<'vec3'> = positionLocal) {
  const material = new MeshBasicNodeMaterial();
  const clip = cameraProjectionMatrix.mul(modelViewMatrix).mul(vec4(position, 1));
  const grid = screenSize.mul(2);
  const w = clip.w.abs().max(0.001);
  const aligned = clip.xy.div(w).mul(grid).floor().add(0.5).div(grid).mul(w);
  material.vertexNode = vec4(aligned, clip.zw);
  return material;
}

const unit = new BoxGeometry().toNonIndexed().getAttribute('position');
type Point = [number, number, number];

// Bake the lighting and combine static surfaces into one draw per moving object.
export class Batch {
  private positions: number[] = [];
  private colors: number[] = [];
  point(p: Point, c: Color, brightness = 1) {
    this.positions.push(...p);
    this.colors.push(c.r * brightness, c.g * brightness, c.b * brightness);
  }
  quad(a: Point, b: Point, c: Point, d: Point, lo: number, hi = lo) {
    const bottom = new Color(lo),
      top = new Color(hi);
    this.point(a, bottom);
    this.point(b, bottom);
    this.point(c, top);
    this.point(c, top);
    this.point(d, top);
    this.point(a, bottom);
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, hex: number, glow = false) {
    const color = new Color(hex);
    for (let i = 0; i < unit.count; i++) {
      const k = Math.floor(i / 6);
      const value = glow ? 1 : [0.68, 0.32, 0.93, 0.17, 0.62, 0.38][k];
      this.point([x + unit.getX(i) * w, y + unit.getY(i) * h, z + unit.getZ(i) * d], color, value);
    }
  }
  mesh(position: Node<'vec3'> = positionLocal) {
    const material = pixelMaterial(position);
    material.side = DoubleSide;
    material.colorNode = attribute('color', 'vec3');
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(this.colors), 3));
    return new Mesh(geometry, material);
  }
}
