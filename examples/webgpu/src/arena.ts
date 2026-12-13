import { forest, snowfall } from './winter';
import { Color, Mesh, PerspectiveCamera, Scene, Vector3, WebGPURenderer } from 'three/webgpu';
import { droneModel } from './drone';
import { Batch } from './geometry';
import { alpine } from './alpine';
import { outpost } from './outpost';
import { viewmodel } from './viewmodel';
import type { Player } from './game';

function burst() {
  const b = new Batch();
  for (let i = 0; i < 28; i++) {
    const a = i * 2.4,
      r = 0.35 + (i % 6) * 0.12;
    b.box(
      Math.cos(a) * r,
      Math.sin(a) * r,
      Math.sin(i * 0.6) * 0.45,
      0.09,
      0.08,
      0.16,
      i % 2 ? 0xff652f : 0xffed90,
      true,
    );
  }
  return b.mesh();
}

export async function arena(canvas: HTMLCanvasElement) {
  const adapter = await navigator.gpu?.requestAdapter();
  const device = await adapter?.requestDevice();
  const renderer = new WebGPURenderer({ canvas, device });
  await renderer.init();
  const scene = new Scene();
  const camera = new PerspectiveCamera(68, 1, 0.045, 165);
  const rig = viewmodel();
  const shadows = Array.from({ length: 4 }, () => new Vector3());
  const landscape = alpine(shadows);
  camera.add(rig.root);
  const flakes = snowfall();
  scene.add(camera, flakes.mesh, forest(), landscape.backdrop, landscape.ground, ...outpost());
  scene.background = new Color(0x9aabbc);
  const scout = droneModel(),
    boss = droneModel(true),
    sparks = burst();
  const streaks = new Batch();
  streaks.quad([-0.01, 0, 0], [0.01, 0, 0], [0.012, 0, -7], [-0.012, 0, -7], 0xafffff, 0x39d9ff);
  const pulse = streaks.mesh();
  camera.add(pulse);
  const slots = shadows.map((shadow) => {
    const drone: Mesh = scout.clone(),
      explosion = sparks.clone();
    const lamp = new Batch();
    lamp.box(0, 0, 0, 1, 1, 1, 0xff4736, true);
    const charge = lamp.mesh();
    scene.add(drone, explosion, charge);
    return { drone, explosion, charge, shadow };
  });
  function resize() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const scale = Math.min(1, Math.sqrt(1048576 / (width * height)));
    renderer.setSize(Math.round(width * scale), Math.round(height * scale), false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  resize();
  return {
    resize,
    draw(p: Player) {
      camera.position.set(p.x, 0, p.z);
      camera.rotation.set(p.pitch, p.yaw, 0, 'YXZ');
      landscape.backdrop.position.copy(camera.position);
      flakes.time.value = p.time;
      pulse.visible = p.flash > 0.055;
      rig.update(p, camera.aspect);
      pulse.position.copy(rig.emitter);
      pulse.rotation.set(-rig.emitter.y / 7, rig.emitter.x / 7, 0);
      slots.forEach(({ drone, explosion, charge, shadow }, i) => {
        const e = p.enemies[i],
          b = p.bursts[i];
        explosion.visible = !!b;
        if (b) {
          explosion.position.set(b.x, b.y, b.z);
          explosion.scale.setScalar(0.8 + (0.5 - b.life) * 3);
          explosion.rotation.z = b.life;
        }
        drone.visible = !!e?.hp;
        charge.visible = drone.visible && e.attack <= 0.85;
        if (!drone.visible) {
          shadow.set(99, 1, 99);
          return;
        }
        shadow.set(e.x - 0.34, e.boss ? 0.2 : 0.65, e.z + 0.24);
        const hull = e.boss ? boss : scout;
        drone.geometry = hull.geometry;
        drone.material = hull.material;
        drone.position.set(e.x, e.y, e.z);
        drone.rotation.set(
          Math.atan2(e.y, p.z - e.z),
          Math.atan2(p.x - e.x, p.z - e.z),
          Math.sin(p.time * 2 + i) * 0.15,
          'YXZ',
        );
        drone.scale.setScalar(e.boss ? 1.86 : 1);
        if (charge.visible) {
          charge.position.copy(drone.position);
          charge.position.y += e.radius * 0.78;
          charge.scale.set(0.25 + 1.8 * (0.85 - e.attack), 0.09, 0.1);
        }
      });
      renderer.render(scene, camera);
    },
    dispose() {
      const meshes = new Set<Mesh>([scout, boss, sparks]);
      scene.traverse((obj) => {
        if (obj instanceof Mesh) meshes.add(obj);
      });
      for (const geo of new Set(Array.from(meshes, (m) => m.geometry))) geo.dispose();
      for (const mat of new Set(Array.from(meshes, (m) => m.material))) if (!Array.isArray(mat)) mat.dispose();
      landscape.dispose();
      renderer.dispose();
    },
  };
}
