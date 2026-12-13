// Indexed seeds keep every existing ball unchanged when the count changes.
const colors = ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#a66cff', '#f15bb5'];
export const steps = [-100, -10, 10, 100];

export function makeBall(id) {
  let seed = Math.imul(id + 1, 2654435761) >>> 0;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const angle = next() * 2 * Math.PI;
  const speed = 80 + next() * 160;
  return {
    id,
    size: 12 + Math.floor(next() * 25),
    color: colors[Math.floor(next() * colors.length)],
    startX: next(),
    startY: next(),
    vx: speed * Math.cos(angle),
    vy: speed * Math.sin(angle),
  };
}

function reflect(start, velocity, seconds, span) {
  if (span <= 0) return 0;
  const period = 2 * span;
  const phase = (((start * span + seconds * velocity) % period) + period) % period;
  return Math.min(phase, period - phase);
}

export function move(balls, width, height, seconds, translate) {
  for (const ball of balls) {
    translate(
      ball,
      reflect(ball.startX, ball.vx, seconds, width - ball.size),
      reflect(ball.startY, ball.vy, seconds, height - ball.size),
    );
  }
}

export function animate(frame, reportRate) {
  let first,
    previous,
    frames = 0;
  let handle = requestAnimationFrame(function tick(now) {
    first ??= now;
    previous ??= now;
    frame((now - first) / 1000);
    if (now > first) frames++;
    if (now - previous >= 1000) {
      reportRate(Math.round((1000 * frames) / (now - previous)));
      frames = 0;
      previous = now;
    }
    handle = requestAnimationFrame(tick);
  });
  return () => cancelAnimationFrame(handle);
}
