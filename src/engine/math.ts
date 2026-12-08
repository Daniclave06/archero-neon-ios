import type { Obstacle } from '../data/types';

export interface Vec2 {
  x: number;
  y: number;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function distSq(ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy;
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

export function normalize(x: number, y: number): Vec2 {
  const len = Math.hypot(x, y);
  if (len < 1e-6) return { x: 0, y: 0 };
  return { x: x / len, y: y / len };
}

export function circleIntersectsRect(
  cx: number,
  cy: number,
  r: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): boolean {
  const closestX = clamp(cx, rx, rx + rw);
  const closestY = clamp(cy, ry, ry + rh);
  const dx = cx - closestX;
  const dy = cy - closestY;
  return dx * dx + dy * dy < r * r;
}

/**
 * Push a circle out of a solid rectangle and report whether collision occurred.
 */
export function resolveCircleRect(
  pos: Vec2,
  r: number,
  rect: { x: number; y: number; w: number; h: number }
): { hit: boolean; nx: number; ny: number } {
  const closestX = clamp(pos.x, rect.x, rect.x + rect.w);
  const closestY = clamp(pos.y, rect.y, rect.y + rect.h);
  const dx = pos.x - closestX;
  const dy = pos.y - closestY;
  const d2 = dx * dx + dy * dy;

  if (d2 >= r * r) {
    return { hit: false, nx: 0, ny: 0 };
  }

  if (d2 > 1e-6) {
    const d = Math.sqrt(d2);
    const nx = dx / d;
    const ny = dy / d;
    const overlap = r - d;
    pos.x += nx * overlap;
    pos.y += ny * overlap;
    return { hit: true, nx, ny };
  }

  // Center inside rect: push out along nearest edge
  const left = pos.x - rect.x;
  const right = rect.x + rect.w - pos.x;
  const top = pos.y - rect.y;
  const bottom = rect.y + rect.h - pos.y;
  const m = Math.min(left, right, top, bottom);

  if (m === left) {
    pos.x = rect.x - r;
    return { hit: true, nx: -1, ny: 0 };
  }
  if (m === right) {
    pos.x = rect.x + rect.w + r;
    return { hit: true, nx: 1, ny: 0 };
  }
  if (m === top) {
    pos.y = rect.y - r;
    return { hit: true, nx: 0, ny: -1 };
  }
  pos.y = rect.y + rect.h + r;
  return { hit: true, nx: 0, ny: 1 };
}

/**
 * Segment vs AABB intersection using slab method (t in [0, 1]).
 */
export function segmentIntersectsRect(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  rx: number,
  ry: number,
  rw: number,
  rh: number
): { hit: boolean; t: number; nx: number; ny: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;

  let tmin = 0;
  let tmax = 1;
  let nx = 0;
  let ny = 0;

  if (Math.abs(dx) < 1e-8) {
    if (x1 < rx || x1 > rx + rw) return { hit: false, t: 1, nx: 0, ny: 0 };
  } else {
    const invD = 1 / dx;
    let t1 = (rx - x1) * invD;
    let t2 = (rx + rw - x1) * invD;
    let sign = -1;
    if (t1 > t2) {
      [t1, t2] = [t2, t1];
      sign = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      nx = sign;
      ny = 0;
    }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return { hit: false, t: 1, nx: 0, ny: 0 };
  }

  if (Math.abs(dy) < 1e-8) {
    if (y1 < ry || y1 > ry + rh) return { hit: false, t: 1, nx: 0, ny: 0 };
  } else {
    const invD = 1 / dy;
    let t1 = (ry - y1) * invD;
    let t2 = (ry + rh - y1) * invD;
    let sign = -1;
    if (t1 > t2) {
      [t1, t2] = [t2, t1];
      sign = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      nx = 0;
      ny = sign;
    }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return { hit: false, t: 1, nx: 0, ny: 0 };
  }

  return { hit: true, t: tmin, nx, ny };
}

export function hasLineOfSight(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  obstacles: Obstacle[],
  padding = 2
): boolean {
  for (const obs of obstacles) {
    if (obs.kind === 'spikes') continue;
    const hit = segmentIntersectsRect(
      x1,
      y1,
      x2,
      y2,
      obs.x - padding,
      obs.y - padding,
      obs.w + padding * 2,
      obs.h + padding * 2
    );
    if (hit.hit) return false;
  }
  return true;
}

export function raycastObstacles(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  maxDist: number,
  obstacles: Obstacle[],
  arenaW: number,
  arenaH: number,
  wallMargin: number
): Vec2 {
  let bestT = 1;
  const ex = ox + dx * maxDist;
  const ey = oy + dy * maxDist;

  // Check arena inner walls
  const innerMinX = wallMargin;
  const innerMaxX = arenaW - wallMargin;
  const innerMinY = wallMargin;
  const innerMaxY = arenaH - wallMargin;

  if (dx < -1e-6) bestT = Math.min(bestT, (innerMinX - ox) / (dx * maxDist));
  if (dx > 1e-6) bestT = Math.min(bestT, (innerMaxX - ox) / (dx * maxDist));
  if (dy < -1e-6) bestT = Math.min(bestT, (innerMinY - oy) / (dy * maxDist));
  if (dy > 1e-6) bestT = Math.min(bestT, (innerMaxY - oy) / (dy * maxDist));

  for (const obs of obstacles) {
    if (obs.kind === 'spikes') continue;
    const res = segmentIntersectsRect(ox, oy, ex, ey, obs.x, obs.y, obs.w, obs.h);
    if (res.hit && res.t < bestT) {
      bestT = res.t;
    }
  }

  bestT = clamp(bestT, 0, 1);
  return {
    x: ox + dx * maxDist * bestT,
    y: oy + dy * maxDist * bestT,
  };
}
