import type { WorldConfig } from '../data/types';
import { clamp } from './math';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  DOOR_WIDTH,
  WALL_THICKNESS,
  type EnemyEntity,
  type FloatingTextEntity,
  type ParticleEntity,
  type PickupEntity,
  type PlayerEntity,
  type ProjectileEntity,
  type RoomPlan,
} from '../entities/types';

export interface RenderState {
  world: WorldConfig;
  room: RoomPlan;
  doorOpen: boolean;
  player: PlayerEntity;
  enemies: EnemyEntity[];
  projectiles: ProjectileEntity[];
  pickups: PickupEntity[];
  particles: ParticleEntity[];
  floatingTexts: FloatingTextEntity[];
  orbitalCount: number;
  orbitalRadius: number;
  shakeOffsetX: number;
  shakeOffsetY: number;
  time: number;
  joystick: {
    active: boolean;
    originX: number;
    originY: number;
    currentX: number;
    currentY: number;
    maxRadius: number;
  };
  waveBannerTimer: number;
  waveBannerText: string;
}

export class GameRenderer {
  private ctx: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private scale = 1;
  private offsetX = 0;
  private offsetY = 0;

  constructor(private canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Canvas 2D context unavailable');
    }
    this.ctx = context;
  }

  public resize(viewW: number, viewH: number, dpr: number): void {
    this.width = viewW;
    this.height = viewH;
    this.canvas.width = Math.max(1, Math.floor(viewW * dpr));
    this.canvas.height = Math.max(1, Math.floor(viewH * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Reserve minimal top/bottom margin inside viewport if needed; fit 9:16 arena cleanly
    const scaleX = viewW / ARENA_WIDTH;
    const scaleY = viewH / ARENA_HEIGHT;
    this.scale = Math.min(scaleX, scaleY);
    this.offsetX = (viewW - ARENA_WIDTH * this.scale) * 0.5;
    this.offsetY = (viewH - ARENA_HEIGHT * this.scale) * 0.5;
  }

  public screenToArena(sx: number, sy: number): { x: number; y: number } {
    return {
      x: (sx - this.offsetX) / this.scale,
      y: (sy - this.offsetY) / this.scale,
    };
  }

  public render(state: RenderState): void {
    const ctx = this.ctx;
    const { world, room, time } = state;
    const pal = world.palette;

    // Clear full viewport
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.save();
    ctx.translate(
      this.offsetX + state.shakeOffsetX * this.scale,
      this.offsetY + state.shakeOffsetY * this.scale
    );
    ctx.scale(this.scale, this.scale);

    // Arena floor
    ctx.fillStyle = pal.floor;
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

    // Subtle neon grid
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    const step = 45;
    ctx.beginPath();
    for (let x = step; x < ARENA_WIDTH; x += step) {
      ctx.moveTo(x, WALL_THICKNESS);
      ctx.lineTo(x, ARENA_HEIGHT - WALL_THICKNESS);
    }
    for (let y = step; y < ARENA_HEIGHT; y += step) {
      ctx.moveTo(WALL_THICKNESS, y);
      ctx.lineTo(ARENA_WIDTH - WALL_THICKNESS, y);
    }
    ctx.stroke();

    // Arena perimeter neon walls
    this.drawPerimeterWalls(ctx, state);

    // Obstacles (spikes first, then solid pillars/walls)
    for (const obs of room.obstacles) {
      if (obs.kind === 'spikes') {
        const pulse = 0.7 + 0.3 * Math.sin(time * 5);
        ctx.fillStyle = pal.spikeFill;
        ctx.fillRect(obs.x, obs.y, obs.w, obs.h);
        ctx.strokeStyle = pal.spikeStroke;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(obs.x + 0.5, obs.y + 0.5, obs.w - 1, obs.h - 1);

        // Draw hazard chevrons / spikes inside
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.strokeStyle = pal.spikeStroke;
        ctx.lineWidth = 1.5;
        const cell = 16;
        for (let sx = obs.x + 8; sx < obs.x + obs.w - 4; sx += cell) {
          for (let sy = obs.y + 8; sy < obs.y + obs.h - 4; sy += cell) {
            ctx.beginPath();
            ctx.moveTo(sx - 4, sy - 4);
            ctx.lineTo(sx + 4, sy + 4);
            ctx.moveTo(sx + 4, sy - 4);
            ctx.lineTo(sx - 4, sy + 4);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }

    for (const obs of room.obstacles) {
      if (obs.kind === 'spikes') continue;
      const isPillar = obs.kind === 'pillar';
      ctx.fillStyle = isPillar ? pal.pillarFill : pal.wallFill;
      ctx.fillRect(obs.x, obs.y, obs.w, obs.h);

      ctx.strokeStyle = isPillar ? pal.pillarStroke : pal.wallStroke;
      ctx.lineWidth = 2;
      ctx.strokeRect(obs.x + 1, obs.y + 1, obs.w - 2, obs.h - 2);

      // Inner bevel highlight
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.strokeRect(obs.x + 5, obs.y + 5, Math.max(2, obs.w - 10), Math.max(2, obs.h - 10));
    }

    // Pickups (coins & XP gems)
    this.drawPickups(ctx, state.pickups, time);

    // Sniper warning lasers & boss dash telegraphs
    this.drawTelegraphs(ctx, state.enemies, time);

    // Enemies
    for (const enemy of state.enemies) {
      this.drawEnemy(ctx, enemy, time);
    }

    // Player & orbital shields
    this.drawPlayer(ctx, state);

    // Projectiles
    for (const proj of state.projectiles) {
      this.drawProjectile(ctx, proj, time);
    }

    // Particles
    for (const p of state.particles) {
      ctx.save();
      ctx.globalAlpha = clamp(p.alpha, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Floating damage numbers
    for (const ft of state.floatingTexts) {
      const alpha = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${Math.round(14 * ft.scale)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000000';
      ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // Wave / Room status banner
    if (state.waveBannerTimer > 0) {
      const alpha = clamp(state.waveBannerTimer * 1.4, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(5, 7, 14, 0.72)';
      ctx.fillRect(ARENA_WIDTH / 2 - 125, 118, 250, 36);
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(ARENA_WIDTH / 2 - 125, 118, 250, 36);
      ctx.fillStyle = '#f8fafc';
      ctx.font = '700 14px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.waveBannerText, ARENA_WIDTH / 2, 136);
      ctx.restore();
    }

    ctx.restore();

    // Floating virtual joystick rendered in screen coordinates so touch aligns 1:1
    if (state.joystick.active) {
      const j = state.joystick;
      ctx.save();
      ctx.strokeStyle = pal.accent;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(j.originX, j.originY, j.maxRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = pal.accent;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(j.currentX, j.currentY, 20, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawPerimeterWalls(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const pal = state.world.palette;
    const t = WALL_THICKNESS;
    const doorLeft = (ARENA_WIDTH - DOOR_WIDTH) / 2;
    const doorRight = doorLeft + DOOR_WIDTH;

    ctx.fillStyle = pal.wallFill;
    ctx.strokeStyle = pal.wallStroke;
    ctx.lineWidth = 2;

    // Left wall
    ctx.fillRect(0, 0, t, ARENA_HEIGHT);
    ctx.strokeRect(0.5, 0.5, t - 1, ARENA_HEIGHT - 1);

    // Right wall
    ctx.fillRect(ARENA_WIDTH - t, 0, t, ARENA_HEIGHT);
    ctx.strokeRect(ARENA_WIDTH - t + 0.5, 0.5, t - 1, ARENA_HEIGHT - 1);

    // Bottom wall
    ctx.fillRect(0, ARENA_HEIGHT - t, ARENA_WIDTH, t);
    ctx.strokeRect(0.5, ARENA_HEIGHT - t + 0.5, ARENA_WIDTH - 1, t - 1);

    // Top left & top right segments leaving center door gap
    ctx.fillRect(0, 0, doorLeft, t);
    ctx.strokeRect(0.5, 0.5, doorLeft - 1, t - 1);

    ctx.fillRect(doorRight, 0, ARENA_WIDTH - doorRight, t);
    ctx.strokeRect(doorRight + 0.5, 0.5, ARENA_WIDTH - doorRight - 1, t - 1);

    // Door frame / portal
    if (state.doorOpen) {
      const pulse = 0.55 + 0.45 * Math.sin(state.time * 6);
      const grad = ctx.createLinearGradient(0, 0, 0, 56);
      grad.addColorStop(0, pal.doorOpen);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.globalAlpha = 0.35 + pulse * 0.3;
      ctx.fillStyle = grad;
      ctx.fillRect(doorLeft, t, DOOR_WIDTH, 44);
      ctx.restore();

      ctx.strokeStyle = pal.doorOpen;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(doorLeft, t);
      ctx.lineTo(doorRight, t);
      ctx.stroke();

      // Up arrow indicator
      ctx.save();
      ctx.globalAlpha = 0.7 + pulse * 0.3;
      ctx.fillStyle = pal.doorOpen;
      ctx.font = '700 13px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      const bob = Math.sin(state.time * 5) * 3;
      ctx.fillText('▲ SIGUIENTE SALA ▲', ARENA_WIDTH / 2, t + 24 + bob);
      ctx.restore();
    } else {
      ctx.fillStyle = pal.doorClosed;
      ctx.fillRect(doorLeft, 2, DOOR_WIDTH, t - 4);
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2;
      ctx.strokeRect(doorLeft, 2, DOOR_WIDTH, t - 4);
    }
  }

  private drawPickups(ctx: CanvasRenderingContext2D, pickups: PickupEntity[], time: number): void {
    for (const p of pickups) {
      if (p.kind === 'coin') {
        const spin = 0.65 + 0.35 * Math.abs(Math.sin(time * 6 + p.id));
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(spin, 1);
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      } else {
        // XP crystal diamond
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = '#22d3ee';
        ctx.strokeStyle = '#a5f3fc';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, -7);
        ctx.lineTo(5.5, 0);
        ctx.lineTo(0, 7);
        ctx.lineTo(-5.5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawTelegraphs(ctx: CanvasRenderingContext2D, enemies: EnemyEntity[], time: number): void {
    for (const e of enemies) {
      if (e.type === 'sniper' && (e.sniperPhase === 'aiming' || e.sniperPhase === 'locked')) {
        const isLocked = e.sniperPhase === 'locked';
        ctx.save();
        ctx.strokeStyle = isLocked ? '#ff1e56' : 'rgba(255, 45, 85, 0.65)';
        ctx.lineWidth = isLocked ? 2.8 : 1.5;
        if (!isLocked) {
          ctx.setLineDash([8, 6]);
        }
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.sniperTargetX, e.sniperTargetY);
        ctx.stroke();
        ctx.restore();
      }

      if ((e.type === 'boss' || e.type === 'miniboss') && e.bossPattern === 'dash_charge') {
        const flash = 0.45 + 0.45 * Math.sin(time * 24);
        ctx.save();
        ctx.globalAlpha = flash;
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = e.radius * 1.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + e.dashDirX * 260, e.y + e.dashDirY * 260);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: EnemyEntity, time: number): void {
    ctx.save();
    ctx.translate(e.x, e.y);

    const flash = e.hitFlash > 0;
    let bodyColor = '#f43f5e';
    let strokeColor = '#fda4af';

    switch (e.type) {
      case 'chaser':
        bodyColor = '#fb7185';
        strokeColor = '#ffe4e6';
        break;
      case 'shooter':
        bodyColor = '#a855f7';
        strokeColor = '#e9d5ff';
        break;
      case 'shotgunner':
        bodyColor = '#f97316';
        strokeColor = '#fed7aa';
        break;
      case 'sniper':
        bodyColor = '#ef4444';
        strokeColor = '#fecaca';
        break;
      case 'kamikaze': {
        const blink = e.fusing && Math.sin(time * 28) > 0;
        bodyColor = blink ? '#ffffff' : '#facc15';
        strokeColor = '#ef4444';
        break;
      }
      case 'miniboss':
        bodyColor = '#c026d3';
        strokeColor = '#f5d0fe';
        break;
      case 'boss':
        bodyColor = '#dc2626';
        strokeColor = '#fef08a';
        break;
    }

    if (flash) {
      bodyColor = '#ffffff';
      strokeColor = '#ffffff';
    }

    // Distinct silhouette per enemy type
    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = e.type === 'boss' || e.type === 'miniboss' ? 3 : 2;

    if (e.type === 'chaser') {
      // Aggressive diamond
      ctx.beginPath();
      ctx.moveTo(0, -e.radius);
      ctx.lineTo(e.radius, 0);
      ctx.lineTo(0, e.radius);
      ctx.lineTo(-e.radius, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (e.type === 'shotgunner') {
      // Heavy hexagon
      this.drawPolygon(ctx, 6, e.radius, Math.PI / 6);
      ctx.fill();
      ctx.stroke();
    } else if (e.type === 'sniper') {
      // Sharp triangle
      this.drawPolygon(ctx, 3, e.radius + 2, -Math.PI / 2);
      ctx.fill();
      ctx.stroke();
    } else if (e.type === 'kamikaze') {
      // Pulsing danger star / circle
      const r = e.fusing ? e.radius * (1 + 0.16 * Math.sin(time * 30)) : e.radius;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.type === 'boss' || e.type === 'miniboss') {
      // Octagon boss core + rotating outer ring
      this.drawPolygon(ctx, 8, e.radius, time * 0.8);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = e.type === 'boss' ? '#facc15' : '#e879f9';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, e.radius * 0.55, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      // Shooter circle
      ctx.beginPath();
      ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();

    // Small HP bar above non-boss enemies (bosses also get top HUD bar)
    if (e.type !== 'boss' && e.hp < e.maxHp) {
      const bw = Math.max(26, e.radius * 2);
      const bh = 4;
      const bx = e.x - bw / 2;
      const by = e.y - e.radius - 11;
      const ratio = clamp(e.hp / e.maxHp, 0, 1);

      ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
      ctx.fillStyle = e.type === 'miniboss' ? '#e879f9' : '#fb7185';
      ctx.fillRect(bx, by, bw * ratio, bh);
    }
  }

  private drawPolygon(
    ctx: CanvasRenderingContext2D,
    sides: number,
    radius: number,
    rotation: number
  ): void {
    ctx.beginPath();
    for (let i = 0; i < sides; i++) {
      const a = rotation + (i / sides) * Math.PI * 2;
      const px = Math.cos(a) * radius;
      const py = Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const p = state.player;
    const accent = state.world.palette.accent;

    // Orbital Shields
    if (state.orbitalCount > 0) {
      for (let i = 0; i < state.orbitalCount; i++) {
        const a = p.orbitAngle + (i / state.orbitalCount) * Math.PI * 2;
        const ox = p.x + Math.cos(a) * state.orbitalRadius;
        const oy = p.y + Math.sin(a) * state.orbitalRadius;

        ctx.save();
        ctx.fillStyle = '#60a5fa';
        ctx.strokeStyle = '#dbeafe';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ox, oy, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // Invulnerability blink
    if (p.invulnTimer > 0 && Math.floor(p.invulnTimer * 18) % 2 === 0) {
      return;
    }

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.aimAngle);

    // Subtle neon aura
    ctx.fillStyle = 'rgba(0, 240, 255, 0.14)';
    ctx.beginPath();
    ctx.arc(0, 0, p.radius + 7, 0, Math.PI * 2);
    ctx.fill();

    // Cyber archer hull
    ctx.fillStyle = '#0ea5e9';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(p.radius + 3, 0);
    ctx.lineTo(-p.radius * 0.75, -p.radius * 0.85);
    ctx.lineTo(-p.radius * 0.35, 0);
    ctx.lineTo(-p.radius * 0.75, p.radius * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Visor / core
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(2, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, proj: ProjectileEntity, time: number): void {
    // Trail
    if (proj.trail.length > 1) {
      ctx.save();
      ctx.strokeStyle = proj.color;
      ctx.lineWidth = Math.max(1.5, proj.radius * 0.7);
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      for (let i = 0; i < proj.trail.length; i++) {
        const pt = proj.trail[i];
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.lineTo(proj.x, proj.y);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(proj.x, proj.y);

    if (proj.boomerang) {
      // Spinning plasma disc
      ctx.rotate(time * 18);
      ctx.fillStyle = proj.color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, proj.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#052e16';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-proj.radius * 0.7, 0);
      ctx.lineTo(proj.radius * 0.7, 0);
      ctx.moveTo(0, -proj.radius * 0.7);
      ctx.lineTo(0, proj.radius * 0.7);
      ctx.stroke();
    } else {
      ctx.fillStyle = proj.isCrit ? '#facc15' : proj.color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, proj.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }
}
