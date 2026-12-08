import type { WeaponId, WorldConfig } from '../data/types';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  type EnemyEntity,
  type FloatingTextEntity,
  type ParticleEntity,
  type PickupEntity,
  type PlayerEntity,
  type ProjectileEntity,
  type RoomPlan,
} from '../entities/types';
import { drawPlayerCharacter } from '../render/characterRenderer';
import { drawEnemyCharacter, drawEnemyTelegraphs } from '../render/enemyRenderer';
import {
  draw25DObstacle,
  drawArenaPerimeter,
  getCachedWorldFloor,
} from '../render/worldRenderer';
import { clamp } from './math';

const OUTLINE = '#1a1c2c';

export interface RenderState {
  world: WorldConfig;
  room: RoomPlan;
  doorOpen: boolean;
  player: PlayerEntity;
  weaponId: WeaponId;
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

    const scaleX = viewW / ARENA_WIDTH;
    const scaleY = viewH / ARENA_HEIGHT;
    this.scale = Math.min(scaleX, scaleY);
    this.offsetX = (viewW - ARENA_WIDTH * this.scale) * 0.5;
    this.offsetY = (viewH - ARENA_HEIGHT * this.scale) * 0.5;
  }

  public render(state: RenderState): void {
    const ctx = this.ctx;
    const { world, room, time } = state;
    const pal = world.palette;

    // Warm dark/themed letterbox background
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.save();
    ctx.translate(
      this.offsetX + state.shakeOffsetX * this.scale,
      this.offsetY + state.shakeOffsetY * this.scale
    );
    ctx.scale(this.scale, this.scale);

    // 1. Pre-rendered offscreen procedural floor texture (60fps)
    const floorCanvas = getCachedWorldFloor(world);
    ctx.drawImage(floorCanvas, 0, 0);

    // 2. Arena 2.5D perimeter walls & top gate
    drawArenaPerimeter(ctx, world, state.doorOpen, time);

    // 3. Spike traps on ground
    for (const obs of room.obstacles) {
      if (obs.kind === 'spikes') {
        draw25DObstacle(ctx, obs, world, time);
      }
    }

    // 4. Ground danger telegraphs (sniper laser, boss dash corridor, kamikaze blast zone)
    drawEnemyTelegraphs(ctx, state.enemies, time);

    // 5. Pickups (cartoon gold coins & crystal XP gems)
    this.drawPickups(ctx, state.pickups, time);

    // 6. Solid 2.5D obstacles
    for (const obs of room.obstacles) {
      if (obs.kind !== 'spikes') {
        draw25DObstacle(ctx, obs, world, time);
      }
    }

    // 7. Enemies
    for (const enemy of state.enemies) {
      drawEnemyCharacter(ctx, enemy, state.player.x, state.player.y, time);
    }

    // 8. Orbital shields & Player chibi character + clean HP bar above player
    this.drawOrbitals(ctx, state);
    const invulnFlash =
      state.player.invulnTimer > 0 && Math.floor(state.player.invulnTimer * 18) % 2 === 0;
    drawPlayerCharacter(ctx, {
      x: state.player.x,
      y: state.player.y,
      aimAngle: state.player.aimAngle,
      walkPhase: state.player.walkPhase,
      isMoving: state.player.isMoving,
      weaponId: state.weaponId,
      recoil: clamp(state.player.recoilTimer / 0.14, 0, 1),
      muzzleFlash: clamp(state.player.muzzleFlashTimer / 0.08, 0, 1),
      invulnFlash,
      time,
    });
    this.drawPlayerWorldHpBar(ctx, state.player);

    // 9. Projectiles
    for (const proj of state.projectiles) {
      this.drawProjectile(ctx, proj, time);
    }

    // 10. Cartoon particles
    for (const p of state.particles) {
      ctx.save();
      ctx.globalAlpha = clamp(p.alpha, 0, 1);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 11. Floating damage numbers (chunky rounded bold + dark outline)
    for (const ft of state.floatingTexts) {
      const alpha = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${Math.round(15 * ft.scale)}px 'Arial Rounded MT Bold', ui-rounded, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 4;
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // 12. Chunky wave/room status banner
    if (state.waveBannerTimer > 0) {
      const alpha = clamp(state.waveBannerTimer * 1.4, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      const bw = 270;
      const bh = 42;
      const bx = ARENA_WIDTH / 2 - bw / 2;
      const by = 112;

      ctx.fillStyle = '#fef3c7';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 14);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#1e293b';
      ctx.font = "900 15px 'Arial Rounded MT Bold', ui-rounded, system-ui, sans-serif";
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(state.waveBannerText, ARENA_WIDTH / 2, by + bh / 2);
      ctx.restore();
    }

    ctx.restore();

    // Floating virtual joystick in screen coordinates
    if (state.joystick.active) {
      const j = state.joystick;
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(j.originX, j.originY, j.maxRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(j.currentX, j.currentY, 21, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawPlayerWorldHpBar(ctx: CanvasRenderingContext2D, p: PlayerEntity): void {
    const bw = 46;
    const bh = 8;
    const bx = p.x - bw / 2;
    const by = p.y - 34;
    const ratio = clamp(p.hp / Math.max(1, p.maxHp), 0, 1);

    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.roundRect(bx - 2, by - 2, bw + 4, bh + 4, 5);
    ctx.fill();

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 3.5);
    ctx.fill();

    if (bw * ratio > 1) {
      ctx.fillStyle = ratio > 0.35 ? '#22c55e' : '#ef4444';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw * ratio, bh, 3.5);
      ctx.fill();

      // Top shine
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillRect(bx + 1, by + 1, Math.max(0, bw * ratio - 2), 2);
    }

    // Crisp HP number tiny label
    ctx.font = "800 9.5px 'Arial Rounded MT Bold', ui-rounded, system-ui, sans-serif";
    ctx.textAlign = 'center';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3;
    ctx.strokeText(`${Math.ceil(p.hp)}`, p.x, by - 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${Math.ceil(p.hp)}`, p.x, by - 3);
  }

  private drawOrbitals(ctx: CanvasRenderingContext2D, state: RenderState): void {
    if (state.orbitalCount === 0) return;
    const p = state.player;
    for (let i = 0; i < state.orbitalCount; i++) {
      const a = p.orbitAngle + (i / state.orbitalCount) * Math.PI * 2;
      const ox = p.x + Math.cos(a) * state.orbitalRadius;
      const oy = p.y + Math.sin(a) * state.orbitalRadius;

      ctx.fillStyle = '#38bdf8';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(ox, oy, 8.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.arc(ox - 2.5, oy - 2.5, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawPickups(ctx: CanvasRenderingContext2D, pickups: PickupEntity[], time: number): void {
    for (const p of pickups) {
      if (p.kind === 'coin') {
        const spin = 0.72 + 0.28 * Math.abs(Math.sin(time * 5.5 + p.id));
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.scale(spin, 1);
        ctx.fillStyle = '#facc15';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(-1.5, -1.5, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = '#38bdf8';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -8);
        ctx.lineTo(6, 0);
        ctx.lineTo(0, 8);
        ctx.lineTo(-6, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawProjectile(ctx: CanvasRenderingContext2D, proj: ProjectileEntity, time: number): void {
    // Solid cartoon motion trail
    if (proj.trail.length > 1) {
      ctx.save();
      ctx.strokeStyle = proj.fromPlayer ? proj.color : '#f87171';
      ctx.lineWidth = Math.max(2, proj.radius * 0.75);
      ctx.lineCap = 'round';
      ctx.globalAlpha = 0.4;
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
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.2;

    if (proj.boomerang) {
      ctx.rotate(time * 18);
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.arc(0, 0, proj.radius + 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = proj.isCrit ? '#facc15' : proj.color;
      ctx.beginPath();
      ctx.arc(0, 0, proj.radius + 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }
}
