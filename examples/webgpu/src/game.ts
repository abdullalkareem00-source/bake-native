export type Phase = 'ready' | 'playing' | 'paused' | 'lost' | 'won';
export const waves = 3;
const formations = [
  [
    [0, 0, -9],
    [-2.35, 1.4, -11],
    [2.4, 0.7, -12],
  ],
  [
    [-1.6, 0, -9],
    [2.7, 1.7, -12],
    [-3.2, 2.5, -14],
    [1, 0.8, -10],
  ],
  [
    [0, 1.1, -13],
    [-2.7, 0, -10],
    [2.7, 0, -10],
  ],
];

function spawn(wave: number) {
  return formations[wave - 1].map(([x, y, z], i) => {
    const boss = wave === waves && i === 0;
    const hp = boss ? 12 : wave === 1 ? 1 : 2;
    return { x, y, z, boss, hp, max: hp, radius: boss ? 2.1 : 0.87, attack: 2.6 + i * 1.15, lockX: 0, lockZ: 0 };
  });
}
export function player() {
  return {
    phase: 'ready' as Phase,
    wave: 1,
    time: 0,
    score: 0,
    combo: 0,
    chain: 0,
    x: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    shield: 100,
    dash: 0,
    heat: 0,
    jammed: false,
    cooldown: 0,
    flash: 0,
    hurt: 0,
    hit: 0,
    transition: 0,
    enemies: spawn(1),
    bursts: [] as { x: number; y: number; z: number; life: number }[],
  };
}
export type Player = ReturnType<typeof player>;
export type Drone = Player['enemies'][number];
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(x, max));
export const active = (p: Player) => p.phase === 'ready' || p.phase === 'playing';

export function look(p: Player, dx: number, dy: number) {
  if (!active(p)) return;
  p.yaw = clamp(p.yaw - dx * 0.004, -1.48, 1.48);
  p.pitch = clamp(p.pitch - dy * 0.004, -0.72, 0.85);
}

function move(p: Player, right: number, forward: number, distance: number) {
  const step = distance / Math.max(1, Math.hypot(right, forward));
  p.x = clamp(p.x + step * (right * Math.cos(p.yaw) - forward * Math.sin(p.yaw)), -5, 5);
  p.z = clamp(p.z - step * (forward * Math.cos(p.yaw) + right * Math.sin(p.yaw)), -3, 4);
}

export function dodge(p: Player, right: number, forward: number) {
  if (!active(p) || p.dash > 0) return;
  p.phase = 'playing';
  if (!right && !forward) right = p.x > 0 ? -1 : 1;
  move(p, right, forward, 2.8);
  p.dash = 1.5;
  return true;
}

export function target(p: Player) {
  let nearest: Drone | undefined;
  let depth = Infinity;
  for (const e of p.enemies) {
    if (!e.hp) continue;
    const dx = e.x - p.x,
      dz = e.z - p.z;
    const along = -(dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) * Math.cos(p.pitch) + e.y * Math.sin(p.pitch);
    const square = e.radius ** 2 - (dx * dx + e.y * e.y + dz * dz - along * along);
    if (square < 0 || along <= 0) continue;
    const front = along - Math.sqrt(square);
    if (front < depth) {
      nearest = e;
      depth = front;
    }
  }
  return nearest;
}

export type Shot = 'shot' | 'hit' | 'kill' | 'clear' | 'won' | 'overheat';

export function fire(p: Player): Shot | undefined {
  if (!active(p) || p.jammed || p.cooldown > 0 || p.transition > 0) return;
  p.phase = 'playing';
  p.cooldown = 0.16;
  p.flash = 0.1;
  p.heat = Math.min(100, p.heat + 17);
  if (p.heat >= 100) p.jammed = true;
  const e = target(p);
  if (!e) {
    p.combo = 0;
    return p.jammed ? 'overheat' : 'shot';
  }
  p.hit = 0.16;
  if (--e.hp > 0) {
    p.score += 25;
    return 'hit';
  }
  p.bursts.push({ x: e.x, y: e.y, z: e.z, life: 0.5 });
  p.combo = Math.min(5, p.combo + 1);
  p.chain = 3;
  p.score += (e.boss ? 1000 : 100) * p.combo;
  if (!p.enemies.some((d) => d.hp)) {
    if (p.wave === waves) p.phase = 'won';
    else p.transition = 1.6;
    return p.phase === 'won' ? 'won' : 'clear';
  }
  return 'kill';
}

export function advance(p: Player, seconds: number, right: number, forward: number) {
  if (p.phase === 'ready' && (right || forward)) p.phase = 'playing';
  if (p.phase !== 'playing') return;
  const dt = Math.min(0.05, Math.max(0, seconds));
  p.time += dt;
  move(p, right, forward, dt * 4.5);
  for (const key of ['flash', 'hit', 'hurt', 'cooldown', 'dash', 'chain'] as const) p[key] = Math.max(0, p[key] - dt);
  if (!p.chain) p.combo = 0;
  p.heat = Math.max(0, p.heat - dt * (p.jammed ? 55 : 32));
  if (p.heat < 20) p.jammed = false;
  for (const b of p.bursts) b.life -= dt;
  while (p.bursts.length && p.bursts[0].life <= 0) p.bursts.shift();
  if (p.transition > 0) {
    p.transition = Math.max(0, p.transition - dt);
    if (!p.transition) {
      p.enemies = spawn(++p.wave);
      p.time = 0;
      p.shield = Math.min(100, p.shield + 30);
      p.heat = 0;
      p.jammed = false;
    }
    return;
  }
  for (const [i, e] of p.enemies.entries()) {
    if (!e.hp) continue;
    const [x, y, z] = formations[p.wave - 1][i];
    const t = p.time * (e.boss ? 0.72 : 1.05 + i * 0.13);
    e.x = x + Math.sin(t) * (i % 2 ? -1 : 1) * (e.boss ? 2.5 : 1.15);
    e.y = y + 0.55 * Math.sin(t * 1.6);
    e.z = z + 1.2 * Math.sin(t * 0.8);
    // Lock the impact point before firing. Moving out of the warning zone avoids the pulse.
    if (e.attack > 0.85) {
      e.lockX = p.x;
      e.lockZ = p.z;
    }
    e.attack -= dt;
    if (e.attack > 0) continue;
    e.attack = e.boss ? 2.1 : 4.4 - i * 0.15;
    if (p.dash > 1.2 || Math.hypot(p.x - e.lockX, p.z - e.lockZ) > 1.3) continue;
    p.hurt = 0.35;
    p.combo = 0;
    p.shield = Math.max(0, p.shield - (e.boss ? 35 : 20));
    if (!p.shield) {
      p.phase = 'lost';
      return;
    }
  }
}
