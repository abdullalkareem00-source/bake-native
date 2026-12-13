import { PerspectiveCamera, Vector3 } from 'three';
import { expect, test } from 'vitest';
import { advance, dodge, fire, look, player, target, type Drone, type Player } from './src/game';

function aim(p: Player, e: Drone) {
  const camera = new PerspectiveCamera(68, 1, 0.045, 165);
  camera.rotation.order = 'YXZ';
  camera.position.set(p.x, 0, p.z);
  camera.lookAt(new Vector3(e.x, e.y, e.z));
  look(p, (p.yaw - camera.rotation.y) / 0.004, (p.pitch - camera.rotation.x) / 0.004);
}

test('the camera sees the nearest drone, then the next one after the first hit', () => {
  const p = player();
  const [front, back] = p.enemies;
  Object.assign(back, { x: 0, y: 0, z: -14 });
  expect(target(p)).toBe(front);
  fire(p);
  expect(p.score).toBe(100);
  expect(target(p)).toBe(back);
  fire(p);
  expect(back.hp).toBe(1);
  advance(p, 0.04, 1, 1);
  look(p, 150, 0);
  expect(target(p)).toBeUndefined();
  aim(p, back);
  expect(target(p)).toBe(back);
});

test('a telegraphed impact can be escaped by moving or dashing after lock', () => {
  for (const escape of ['stay', 'strafe', 'dash']) {
    const p = player();
    fire(p);
    p.enemies[1].attack = 0.9;
    for (let step = 0; step < 21; step++) {
      if (escape === 'dash' && step === 6) {
        dodge(p, -1, 0);
        dodge(p, 1, 0);
      }
      advance(p, 0.05, escape === 'strafe' ? 1 : 0, 0);
    }
    if (escape === 'dash') expect(p.x).toBe(-2.8);
    expect(p.shield).toBe(escape === 'stay' ? 80 : 100);
  }
});

test('sustained fire overheats, blocks shots and recovers while stationary play ends in defeat', () => {
  const p = player();
  look(p, 300, 0);
  for (let i = 0; i < 80 && !p.jammed; i++) {
    fire(p);
    advance(p, 0.05, 0, 0);
  }
  expect(p.jammed).toBe(true);
  for (let i = 0; i < 6; i++) advance(p, 0.05, 0, 0);
  fire(p);
  expect(p.cooldown).toBe(0);
  for (let i = 0; i < 30; i++) advance(p, 0.05, 0, 0);
  expect(p.jammed).toBe(false);
  for (let i = 0; i < 420; i++) advance(p, 0.05, 0, 0);
  expect(p.phase).toBe('lost');
  expect(p.shield).toBe(0);
});

test('a full run can clear three waves with moving targets, including the Warden', () => {
  const p = player();
  const hits = [0, 0, 0];
  for (let step = 0; step < 800; step++) {
    const e = p.enemies.find((d) => d.hp > 0);
    if (e && !p.cooldown && !p.jammed) {
      aim(p, e);
      const before = p.enemies.reduce((s, d) => s + d.hp, 0);
      fire(p);
      hits[p.wave - 1] += before - p.enemies.reduce((s, d) => s + d.hp, 0);
    }
    if (p.phase === 'won' || p.phase === 'lost') break;
    if (p.enemies.some((d) => d.hp && d.attack < 0.35)) dodge(p, 0, 0);
    advance(p, 0.05, 0, 0);
  }
  expect(hits).toEqual([3, 8, 16]);
  expect(p.phase).toBe('won');
  const end = JSON.stringify(p);
  advance(p, 0.05, 1, 0);
  fire(p);
  dodge(p, 1, 0);
  expect(JSON.stringify(p)).toBe(end);
});
