export interface Vec2 {
  x: number;
  y: number;
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function dist(ax: number, ay: number, bx: number, by: number): number {
  return Math.hypot(bx - ax, by - ay);
}

export function normalize(x: number, y: number): Vec2 {
  const len = Math.hypot(x, y);
  if (len < 1e-6) return { x: 0, y: 0 };
  return { x: x / len, y: y / len };
}

export function resolveCircleRect(
  pos: Vec2,
  r: number,
  rect: { x: number; y: number; w: number; h: number }
): { hit: boolean; nx: number; ny: number } {
  const cx = clamp(pos.x, rect.x, rect.x + rect.w);
  const cy = clamp(pos.y, rect.y, rect.y + rect.h);
  const dx = pos.x - cx;
  const dy = pos.y - cy;
  const d2 = dx * dx + dy * dy;

  if (d2 >= r * r) return { hit: false, nx: 0, ny: 0 };

  if (d2 > 1e-6) {
    const d = Math.sqrt(d2);
    const nx = dx / d;
    const ny = dy / d;
    const overlap = r - d;
    pos.x += nx * overlap;
    pos.y += ny * overlap;
    return { hit: true, nx, ny };
  }

  const left = pos.x - rect.x;
  const right = rect.x + rect.w - pos.x;
  const top = pos.y - rect.y;
  const bottom = rect.y + rect.h - pos.y;
  const minEdge = Math.min(left, right, top, bottom);

  if (minEdge === left) {
    pos.x = rect.x - r;
    return { hit: true, nx: -1, ny: 0 };
  }
  if (minEdge === right) {
    pos.x = rect.x + rect.w + r;
    return { hit: true, nx: 1, ny: 0 };
  }
  if (minEdge === top) {
    pos.y = rect.y - r;
    return { hit: true, nx: 0, ny: -1 };
  }
  pos.y = rect.y + rect.h + r;
  return { hit: true, nx: 0, ny: 1 };
}
