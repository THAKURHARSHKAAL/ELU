// Round things sliding on a table: carrom and pool. The server plays a shot, and every phone plays the same shot to show it.
// Only + - * / and Math.sqrt are used, which give exactly the same numbers on every phone.
export const STEP = 1 / 240, MAX_STEPS = 240 * 9;
export const round = (n) => Math.round(n * 1000) / 1000;

/** Moves everything until it lies still. bodies: { k, x, y, r, m, vx, vy }. Returns what fell in which order, what the first body touched first, and how long it took. */
export function simulate(bodies, { w, h, holes, holeR, slow, bounce = 0.86, wall = 0.8 }, onStep) {
  const live = bodies.filter((b) => !b.in), fell = [];
  let first = null, n = 0, moving = true;
  for (; moving && n < MAX_STEPS; n++) {
    moving = false;
    for (const b of live) {
      if (b.in) continue;
      const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      if (v === 0) continue;
      const left = v - slow * STEP;
      if (left <= 0.6) { b.vx = b.vy = 0; continue; }
      moving = true; b.vx = (b.vx * left) / v; b.vy = (b.vy * left) / v; b.x += b.vx * STEP; b.y += b.vy * STEP;
    }
    for (const b of live) {
      if (b.in) continue;
      for (const [x, y] of holes) { const dx = b.x - x, dy = b.y - y; if (dx * dx + dy * dy < holeR * holeR) { b.in = true; b.vx = b.vy = 0; fell.push(b.k); break; } }
      if (b.in) continue;
      if (b.x < b.r) { b.x = b.r; if (b.vx < 0) b.vx = -b.vx * wall; } else if (b.x > w - b.r) { b.x = w - b.r; if (b.vx > 0) b.vx = -b.vx * wall; }
      if (b.y < b.r) { b.y = b.r; if (b.vy < 0) b.vy = -b.vy * wall; } else if (b.y > h - b.r) { b.y = h - b.r; if (b.vy > 0) b.vy = -b.vy * wall; }
    }
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j];
      if (a.in || b.in) continue;
      const dx = b.x - a.x, dy = b.y - a.y, r = a.r + b.r, d2 = dx * dx + dy * dy;
      if (d2 >= r * r || d2 === 0) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, all = a.m + b.m, over = r - d;
      a.x -= (nx * over * b.m) / all; a.y -= (ny * over * b.m) / all; b.x += (nx * over * a.m) / all; b.y += (ny * over * a.m) / all;
      const speed = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (speed >= 0) continue;
      const push = (-(1 + bounce) * speed) / (1 / a.m + 1 / b.m);
      a.vx -= (push * nx) / a.m; a.vy -= (push * ny) / a.m; b.vx += (push * nx) / b.m; b.vy += (push * ny) / b.m;
      if (!first) first = a === live[0] ? b.k : b === live[0] ? a.k : null;
      moving = true;
    }
    onStep?.(live, n);
  }
  return { fell, first, ms: Math.round(n * STEP * 1000) };
}
/** The nearest free place to (x, y), looking further and further away. */
export function freeSpot(bodies, x, y, r, { w, h }) {
  for (let ring = 0; ring < 30; ring++) for (const [i, j] of ring ? [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]] : [[0, 0]]) {
    const px = x + i * ring * r, py = y + j * ring * r;
    if (px < r || py < r || px > w - r || py > h - r) continue;
    if (bodies.every((b) => b.in || (b.x - px) ** 2 + (b.y - py) ** 2 >= (b.r + r) ** 2 + 0.01)) return [round(px), round(py)];
  }
  return [x, y];
}
/** The direction and strength of a shot, checked. Returns the starting speed. */
export function aimOf(a, max) {
  const x = Number(a.x), y = Number(a.y), power = Number(a.power), len = Math.sqrt(x * x + y * y);
  if (![x, y, power].every(Number.isFinite) || len < 1e-6 || len > 1e6 || power <= 0 || power > 1) return null;
  const v = max * (0.12 + 0.88 * power);
  return { x: round((x / len) * v), y: round((y / len) * v) };
}
/** Shots worth trying at one target: straight at the point that sends it into each hole. */
export function shotsAt(from, b, r, holes) {
  const out = [];
  for (const [hx, hy] of holes) {
    const dx = hx - b.x, dy = hy - b.y, d = Math.sqrt(dx * dx + dy * dy); if (d < 0.1) continue;
    const gx = b.x - (dx / d) * (b.r + r), gy = b.y - (dy / d) * (b.r + r), ax = gx - from[0], ay = gy - from[1], al = Math.sqrt(ax * ax + ay * ay); if (al < 0.1) continue;
    const straight = (ax * dx + ay * dy) / (al * d);
    if (straight > 0.25) out.push({ x: ax / al, y: ay / al, power: Math.min(1, 0.22 + (al + d / straight) / 330), good: straight - (al + d) / 400 });
  }
  return out;
}
