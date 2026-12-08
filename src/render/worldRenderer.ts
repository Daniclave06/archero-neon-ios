import type { Obstacle, WorldConfig } from '../data/types';
import { ARENA_HEIGHT, ARENA_WIDTH, DOOR_WIDTH, WALL_THICKNESS } from '../entities/types';

const OUTLINE = '#1a1c2c';
const EXTRUDE_H = 11;

const floorCache = new Map<number, HTMLCanvasElement>();

export function getCachedWorldFloor(world: WorldConfig): HTMLCanvasElement {
  const cached = floorCache.get(world.id);
  if (cached) return cached;

  const off = document.createElement('canvas');
  off.width = ARENA_WIDTH;
  off.height = ARENA_HEIGHT;
  const ctx = off.getContext('2d')!;
  const pal = world.palette;

  // Base floor fill
  ctx.fillStyle = pal.floor;
  ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

  const tileSize = 45;
  const cols = Math.ceil(ARENA_WIDTH / tileSize);
  const rows = Math.ceil(ARENA_HEIGHT / tileSize);

  // Checkerboard subtle variation + world-specific textures
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tx = c * tileSize;
      const ty = r * tileSize;
      const hash = (r * 31 + c * 17 + world.id * 13) % 11;

      if ((r + c) % 2 === 0) {
        ctx.fillStyle = pal.floorAlt;
        ctx.fillRect(tx, ty, tileSize, tileSize);
      }

      if (world.id === 1) {
        // World 1: Meadow & Stone Ruins flagstones
        if (hash < 3) {
          ctx.fillStyle = '#8b99ab';
          ctx.strokeStyle = '#5a697d';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(tx + 5, ty + 6, tileSize - 10, tileSize - 12, 6);
          ctx.fill();
          ctx.stroke();
        } else if (hash === 5 || hash === 8) {
          // Grass blades
          ctx.strokeStyle = '#3f8a36';
          ctx.lineWidth = 2;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(tx + 14, ty + 28);
          ctx.lineTo(tx + 11, ty + 20);
          ctx.moveTo(tx + 18, ty + 28);
          ctx.lineTo(tx + 19, ty + 19);
          ctx.moveTo(tx + 22, ty + 28);
          ctx.lineTo(tx + 26, ty + 21);
          ctx.stroke();
        }
      } else if (world.id === 2) {
        // World 2: Desert / Sandstone temple bricks
        ctx.strokeStyle = 'rgba(138, 86, 37, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(tx + 1, ty + 1, tileSize - 2, tileSize - 2);
        if (hash < 3) {
          ctx.fillStyle = 'rgba(255, 232, 179, 0.25)';
          ctx.beginPath();
          ctx.roundRect(tx + 6, ty + 10, 26, 12, 3);
          ctx.fill();
        }
      } else if (world.id === 3) {
        // World 3: Catacombs / Dark blue stone dungeon
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.5)';
        ctx.lineWidth = 2;
        ctx.strokeRect(tx + 1, ty + 1, tileSize - 2, tileSize - 2);
        if (hash < 3) {
          ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(tx + 10, ty + 10);
          ctx.lineTo(tx + 22, ty + 18);
          ctx.lineTo(tx + 18, ty + 32);
          ctx.stroke();
        }
      } else if (world.id === 4) {
        // World 4: Volcano / Dark basalt rock & orange magma cracks
        ctx.strokeStyle = 'rgba(20, 10, 12, 0.55)';
        ctx.lineWidth = 2;
        ctx.strokeRect(tx + 1, ty + 1, tileSize - 2, tileSize - 2);
        if (hash < 3) {
          ctx.strokeStyle = '#ff6b1a';
          ctx.lineWidth = 2.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(tx + 6, ty + 12);
          ctx.lineTo(tx + 20, ty + 24);
          ctx.lineTo(tx + 36, ty + 18);
          ctx.stroke();
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      } else {
        // World 5: Ice Temple / Snow & icy blue crystal tiles
        ctx.strokeStyle = 'rgba(120, 185, 224, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(tx + 1, ty + 1, tileSize - 2, tileSize - 2);
        if (hash < 4) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(tx + 10, ty + 22);
          ctx.lineTo(tx + 22, ty + 10);
          ctx.moveTo(tx + 18, ty + 28);
          ctx.lineTo(tx + 30, ty + 16);
          ctx.stroke();
        }
      }
    }
  }

  floorCache.set(world.id, off);
  return off;
}

export function drawArenaPerimeter(
  ctx: CanvasRenderingContext2D,
  world: WorldConfig,
  doorOpen: boolean,
  time: number
): void {
  const pal = world.palette;
  const t = WALL_THICKNESS;
  const doorLeft = (ARENA_WIDTH - DOOR_WIDTH) / 2;
  const doorRight = doorLeft + DOOR_WIDTH;

  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.6;

  // Left & Right solid walls
  draw25DBox(ctx, 0, 0, t, ARENA_HEIGHT, pal.wallTop, pal.wallFront, false);
  draw25DBox(ctx, ARENA_WIDTH - t, 0, t, ARENA_HEIGHT, pal.wallTop, pal.wallFront, false);

  // Top segments leaving center doorway
  draw25DBox(ctx, 0, 0, doorLeft, t + 6, pal.wallTop, pal.wallFront, true);
  draw25DBox(ctx, doorRight, 0, ARENA_WIDTH - doorRight, t + 6, pal.wallTop, pal.wallFront, true);

  // Bottom wall
  draw25DBox(ctx, 0, ARENA_HEIGHT - t, ARENA_WIDTH, t, pal.wallTop, pal.wallFront, false);

  // Doorway frame & portal
  if (doorOpen) {
    const bounce = Math.sin(time * 5.5) * 3;
    const grad = ctx.createLinearGradient(0, 0, 0, 56);
    grad.addColorStop(0, pal.doorOpen);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.save();
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = grad;
    ctx.fillRect(doorLeft, t, DOOR_WIDTH, 44);
    ctx.restore();

    // Glowing gold/green archway stone posts
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(doorLeft - 6, 4, 12, t + 10, 4);
    ctx.roundRect(doorRight - 6, 4, 12, t + 10, 4);
    ctx.fill();
    ctx.stroke();

    // Cartoon floating arrow sign
    ctx.save();
    ctx.translate(ARENA_WIDTH / 2, t + 26 + bounce);
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(12, 2);
    ctx.lineTo(5, 2);
    ctx.lineTo(5, 11);
    ctx.lineTo(-5, 11);
    ctx.lineTo(-5, 2);
    ctx.lineTo(-12, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else {
    // Closed wooden/iron gate bars
    ctx.fillStyle = pal.doorClosed;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(doorLeft, 2, DOOR_WIDTH, t + 2, 3);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.2;
    for (let bx = doorLeft + 14; bx < doorRight - 8; bx += 16) {
      ctx.beginPath();
      ctx.moveTo(bx, 4);
      ctx.lineTo(bx, t + 2);
      ctx.stroke();
    }
  }
}

export function draw25DObstacle(
  ctx: CanvasRenderingContext2D,
  obs: Obstacle,
  world: WorldConfig,
  time: number
): void {
  const pal = world.palette;

  if (obs.kind === 'spikes') {
    // Recessed spike pit with cartoon metal spikes
    ctx.fillStyle = pal.spikeFill;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(obs.x, obs.y, obs.w, obs.h, 6);
    ctx.fill();
    ctx.stroke();

    const pulse = Math.sin(time * 4) * 1.2;
    const step = 18;
    ctx.fillStyle = pal.spikeStroke;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.8;

    for (let sx = obs.x + 11; sx < obs.x + obs.w - 6; sx += step) {
      for (let sy = obs.y + 13; sy < obs.y + obs.h - 4; sy += step) {
        ctx.beginPath();
        ctx.moveTo(sx, sy - 7 - pulse);
        ctx.lineTo(sx + 5, sy + 4);
        ctx.lineTo(sx - 5, sy + 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }
    return;
  }

  const isPillar = obs.kind === 'pillar';
  const topColor = isPillar ? pal.pillarTop : pal.wallTop;
  const frontColor = isPillar ? pal.pillarFront : pal.wallFront;

  // Cast shadow on ground
  ctx.fillStyle = 'rgba(15, 18, 30, 0.25)';
  ctx.beginPath();
  ctx.roundRect(obs.x + 4, obs.y + 7, obs.w, obs.h, 7);
  ctx.fill();

  draw25DBox(ctx, obs.x, obs.y, obs.w, obs.h, topColor, frontColor, true);

  // Decorative brick/crate highlight on top face
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(obs.x + 6, obs.y + 5);
  ctx.lineTo(obs.x + obs.w - 6, obs.y + 5);
  ctx.stroke();
}

function draw25DBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  topColor: string,
  frontColor: string,
  withFrontFace: boolean
): void {
  const faceH = withFrontFace ? Math.min(EXTRUDE_H, Math.max(6, h * 0.32)) : 0;
  const topH = Math.max(6, h - faceH);

  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';

  if (withFrontFace) {
    // Darker front vertical face
    ctx.fillStyle = frontColor;
    ctx.beginPath();
    ctx.roundRect(x, y + topH - 3, w, faceH + 3, [0, 0, 6, 6]);
    ctx.fill();
    ctx.stroke();
  }

  // Lighter top face
  ctx.fillStyle = topColor;
  ctx.beginPath();
  ctx.roundRect(x, y, w, topH, withFrontFace ? [6, 6, 3, 3] : 4);
  ctx.fill();
  ctx.stroke();
}
