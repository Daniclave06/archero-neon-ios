import { TALENTS } from '../data/talents';
import { rollRogueliteChoices } from '../data/skills';
import type {
  ActiveRunState,
  MetaProgress,
  RogueliteSkillConfig,
  RogueliteSkillId,
  WeaponId,
} from '../data/types';
import {
  getWeaponDamage,
  getWeaponFireRate,
  WEAPONS,
} from '../data/weapons';
import { getWorldById } from '../data/worlds';
import { createEnemyFromSpec, generateRoomPlan } from '../entities/roomGenerator';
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
import { audio } from './audio';
import {
  clamp,
  dist,
  distSq,
  hasLineOfSight,
  normalize,
  raycastObstacles,
  resolveCircleRect,
} from './math';
import {
  hapticBossKill,
  hapticDamage,
  hapticLevelUp,
  hapticLightTap,
} from './native';
import { GameRenderer } from './Renderer';

export interface HudSnapshot {
  worldId: number;
  worldName: string;
  roomIndex: number;
  waveCurrent: number;
  waveTotal: number;
  hp: number;
  maxHp: number;
  level: number;
  xp: number;
  xpToNext: number;
  runCoins: number;
  kills: number;
  bossName: string | null;
  bossHp: number;
  bossMaxHp: number;
  doorOpen: boolean;
}

export interface RunSummary {
  victory: boolean;
  worldId: number;
  roomReached: number;
  coinsEarned: number;
  kills: number;
  levelReached: number;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onLevelUp: (choices: RogueliteSkillConfig[]) => void;
  onRunEnd: (summary: RunSummary) => void;
  onAutoSave: (state: ActiveRunState) => void;
}

export class GameEngine {
  private renderer: GameRenderer;
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private elapsedTime = 0;
  private running = false;
  private paused = false;

  private meta!: MetaProgress;
  private worldId = 1;
  private roomIndex = 1;
  private weaponId: WeaponId = 'pulse_rifle';
  private skills: Partial<Record<RogueliteSkillId, number>> = {};

  private level = 1;
  private xp = 0;
  private xpToNext = 30;
  private runCoins = 0;
  private kills = 0;

  private room!: RoomPlan;
  private currentWaveIndex = 0;
  private waveDelayTimer = 0;
  private pendingNextWave = false;
  private doorOpen = false;
  private victoryDelayTimer = -1;

  private player!: PlayerEntity;
  private enemies: EnemyEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private pickups: PickupEntity[] = [];
  private particles: ParticleEntity[] = [];
  private floatingTexts: FloatingTextEntity[] = [];

  private nextProjId = 1;
  private nextPickupId = 1;

  private shakeTimer = 0;
  private shakeIntensity = 0;
  private waveBannerTimer = 0;
  private waveBannerText = '';
  private hudThrottle = 0;

  // Input state
  private keys = new Set<string>();
  private activePointerId: number | null = null;
  private joystick = {
    active: false,
    originX: 0,
    originY: 0,
    currentX: 0,
    currentY: 0,
    maxRadius: 48,
    dx: 0,
    dy: 0,
  };

  private boundResize: () => void;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundPointerDown: (e: PointerEvent) => void;
  private boundPointerMove: (e: PointerEvent) => void;
  private boundPointerUp: (e: PointerEvent) => void;

  constructor(
    private canvas: HTMLCanvasElement,
    private callbacks: EngineCallbacks
  ) {
    this.renderer = new GameRenderer(canvas);

    this.boundResize = () => this.handleResize();
    this.boundKeyDown = (e) => {
      this.keys.add(e.code);
      audio.unlock();
    };
    this.boundKeyUp = (e) => {
      this.keys.delete(e.code);
    };
    this.boundPointerDown = (e) => this.onPointerDown(e);
    this.boundPointerMove = (e) => this.onPointerMove(e);
    this.boundPointerUp = (e) => this.onPointerUp(e);
  }

  public startNewRun(meta: MetaProgress): void {
    this.meta = meta;
    this.worldId = meta.selectedWorld;
    this.roomIndex = 1;
    this.weaponId = meta.selectedWeapon;
    this.skills = {};
    this.level = 1;
    this.xp = 0;
    this.xpToNext = 30;
    this.runCoins = 0;
    this.kills = 0;

    const maxHp = this.computeMaxHp();
    this.initPlayer(maxHp, maxHp);
    this.loadRoom(1);
    this.beginLoop();
    this.emitAutoSave();
  }

  public resumeRun(meta: MetaProgress, saved: ActiveRunState): void {
    this.meta = meta;
    this.worldId = saved.worldId;
    this.roomIndex = saved.roomIndex;
    this.weaponId = saved.weaponId;
    this.skills = { ...saved.skills };
    this.level = saved.level;
    this.xp = saved.xp;
    this.xpToNext = saved.xpToNext;
    this.runCoins = saved.runCoins;
    this.kills = saved.kills;

    const maxHp = Math.max(saved.playerMaxHp, this.computeMaxHp());
    const hp = clamp(saved.playerHp, 1, maxHp);
    this.initPlayer(hp, maxHp);
    this.loadRoom(this.roomIndex);
    this.beginLoop();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused) {
      this.lastTimestamp = performance.now();
    }
  }

  public saveStateNow(): void {
    this.emitAutoSave();
  }

  public applyRogueliteSkill(skillId: RogueliteSkillId): void {
    if (skillId === 'instant_heal') {
      const heal = Math.round(this.player.maxHp * 0.35);
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
      this.spawnFloatingText(this.player.x, this.player.y - 24, `+${heal} HP`, '#4ade80', 1.2);
    } else {
      this.skills[skillId] = (this.skills[skillId] ?? 0) + 1;
    }
    this.paused = false;
    this.lastTimestamp = performance.now();
    this.emitHud();
    this.emitAutoSave();
  }

  public destroy(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('resize', this.boundResize);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    this.canvas.removeEventListener('pointerdown', this.boundPointerDown);
    window.removeEventListener('pointermove', this.boundPointerMove);
    window.removeEventListener('pointerup', this.boundPointerUp);
    window.removeEventListener('pointercancel', this.boundPointerUp);
  }

  private computeMaxHp(): number {
    const hpTalent = this.meta.talentLevels.max_hp ?? 0;
    return 120 + hpTalent * TALENTS.max_hp.effectPerLevel;
  }

  private initPlayer(hp: number, maxHp: number): void {
    this.player = {
      x: ARENA_WIDTH / 2,
      y: ARENA_HEIGHT - 84,
      vx: 0,
      vy: 0,
      radius: 14,
      hp,
      maxHp,
      speed: 205,
      aimAngle: -Math.PI / 2,
      fireCooldown: 0,
      invulnTimer: 0.6,
      spikeCooldown: 0,
      orbitAngle: 0,
      orbitHitTimers: new Map(),
      walkPhase: 0,
      isMoving: false,
      recoilTimer: 0,
      muzzleFlashTimer: 0,
    };
  }

  private beginLoop(): void {
    this.running = true;
    this.paused = false;
    this.handleResize();

    window.addEventListener('resize', this.boundResize);
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    this.canvas.addEventListener('pointerdown', this.boundPointerDown);
    window.addEventListener('pointermove', this.boundPointerMove);
    window.addEventListener('pointerup', this.boundPointerUp);
    window.addEventListener('pointercancel', this.boundPointerUp);

    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      if (!this.running) return;
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(rawDt, 0.05);

      if (!this.paused) {
        this.update(dt);
      }
      this.renderFrame();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private handleResize(): void {
    const parent = this.canvas.parentElement;
    const w = parent ? parent.clientWidth : window.innerWidth;
    const h = parent ? parent.clientHeight : window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.renderer.resize(w, h, dpr);
  }

  private loadRoom(roomIdx: number): void {
    this.roomIndex = roomIdx;
    this.room = generateRoomPlan(this.worldId, roomIdx);
    this.currentWaveIndex = 0;
    this.pendingNextWave = false;
    this.waveDelayTimer = 0;
    this.doorOpen = false;
    this.victoryDelayTimer = -1;

    this.enemies = [];
    this.projectiles = [];
    this.pickups = [];
    this.particles = [];
    this.floatingTexts = [];

    this.player.x = ARENA_WIDTH / 2;
    this.player.y = ARENA_HEIGHT - 84;
    this.player.invulnTimer = 0.6;
    this.player.fireCooldown = 0.25;

    this.spawnWave(0);

    if (this.room.isBoss) {
      const world = getWorldById(this.worldId);
      this.showBanner(`JEFE: ${world.bossName.toUpperCase()}`, 2.2);
    } else if (this.room.isMiniBoss) {
      const world = getWorldById(this.worldId);
      this.showBanner(`MINI-JEFE: ${world.miniBossName.toUpperCase()}`, 2.0);
    } else if (this.room.isWaveRoom) {
      this.showBanner(`OLEADA 1 / ${this.room.waves.length}`, 1.6);
    } else {
      this.showBanner(`SALA ${roomIdx} / 10`, 1.3);
    }

    this.emitHud();
  }

  private spawnWave(waveIdx: number): void {
    const specs = this.room.waves[waveIdx] ?? [];
    for (const spec of specs) {
      const enemy = createEnemyFromSpec(spec, this.worldId, this.roomIndex);
      this.enemies.push(enemy);
      this.spawnBurst(enemy.x, enemy.y, '#38bdf8', 10, 90);
    }
  }

  private showBanner(text: string, duration = 1.6): void {
    this.waveBannerText = text;
    this.waveBannerTimer = duration;
  }

  // --- Input Handling ---
  private onPointerDown(e: PointerEvent): void {
    if (this.paused) return;
    audio.unlock();
    if (this.activePointerId !== null) return;
    this.activePointerId = e.pointerId;
    const rect = this.canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    this.joystick.active = true;
    this.joystick.originX = px;
    this.joystick.originY = py;
    this.joystick.currentX = px;
    this.joystick.currentY = py;
    this.joystick.dx = 0;
    this.joystick.dy = 0;
  }

  private onPointerMove(e: PointerEvent): void {
    if (e.pointerId !== this.activePointerId || !this.joystick.active) return;
    const rect = this.canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const vx = px - this.joystick.originX;
    const vy = py - this.joystick.originY;
    const len = Math.hypot(vx, vy);
    const maxR = this.joystick.maxRadius;

    if (len > maxR) {
      this.joystick.currentX = this.joystick.originX + (vx / len) * maxR;
      this.joystick.currentY = this.joystick.originY + (vy / len) * maxR;
    } else {
      this.joystick.currentX = px;
      this.joystick.currentY = py;
    }

    if (len > 6) {
      const strength = Math.min(1, len / maxR);
      this.joystick.dx = (vx / len) * strength;
      this.joystick.dy = (vy / len) * strength;
    } else {
      this.joystick.dx = 0;
      this.joystick.dy = 0;
    }
  }

  private onPointerUp(e: PointerEvent): void {
    if (e.pointerId !== this.activePointerId) return;
    this.activePointerId = null;
    this.joystick.active = false;
    this.joystick.dx = 0;
    this.joystick.dy = 0;
  }

  private getMovementInput(): { x: number; y: number } {
    if (this.joystick.active && (Math.abs(this.joystick.dx) > 0.05 || Math.abs(this.joystick.dy) > 0.05)) {
      return { x: this.joystick.dx, y: this.joystick.dy };
    }

    let kx = 0;
    let ky = 0;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) kx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) kx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) ky -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) ky += 1;

    if (kx !== 0 || ky !== 0) {
      return normalize(kx, ky);
    }
    return { x: 0, y: 0 };
  }

  // --- Main Update ---
  private update(dt: number): void {
    this.elapsedTime += dt;

    if (this.waveBannerTimer > 0) {
      this.waveBannerTimer = Math.max(0, this.waveBannerTimer - dt);
    }

    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }

    // Handle Victory delay after Boss defeat so coins fly in
    if (this.victoryDelayTimer > 0) {
      this.victoryDelayTimer -= dt;
      if (this.victoryDelayTimer <= 0) {
        this.finishRun(true);
        return;
      }
    }

    this.updatePlayer(dt);
    this.updateOrbitals(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updatePickups(dt);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.checkWavesAndDoor(dt);

    this.hudThrottle -= dt;
    if (this.hudThrottle <= 0) {
      this.hudThrottle = 0.08;
      this.emitHud();
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.spikeCooldown > 0) p.spikeCooldown = Math.max(0, p.spikeCooldown - dt);
    if (p.fireCooldown > 0) p.fireCooldown = Math.max(0, p.fireCooldown - dt);
    if (p.recoilTimer > 0) p.recoilTimer = Math.max(0, p.recoilTimer - dt);
    if (p.muzzleFlashTimer > 0) p.muzzleFlashTimer = Math.max(0, p.muzzleFlashTimer - dt);

    const input = this.getMovementInput();
    const isMoving = Math.hypot(input.x, input.y) > 0.08;
    p.isMoving = isMoving;
    if (isMoving) {
      p.walkPhase += dt * 15;
    }

    p.vx = input.x * p.speed;
    p.vy = input.y * p.speed;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Clamp to inner arena walls (allow walking into open top door!)
    const doorLeft = (ARENA_WIDTH - DOOR_WIDTH) / 2;
    const doorRight = doorLeft + DOOR_WIDTH;
    const inDoorX = p.x >= doorLeft + p.radius * 0.4 && p.x <= doorRight - p.radius * 0.4;

    p.x = clamp(p.x, WALL_THICKNESS + p.radius, ARENA_WIDTH - WALL_THICKNESS - p.radius);
    const minY = this.doorOpen && inDoorX ? 6 : WALL_THICKNESS + p.radius;
    p.y = clamp(p.y, minY, ARENA_HEIGHT - WALL_THICKNESS - p.radius);

    // Resolve collisions against solid obstacles & check spikes
    for (const obs of this.room.obstacles) {
      if (obs.kind === 'spikes') {
        if (
          p.spikeCooldown <= 0 &&
          p.x + p.radius * 0.7 > obs.x &&
          p.x - p.radius * 0.7 < obs.x + obs.w &&
          p.y + p.radius * 0.7 > obs.y &&
          p.y - p.radius * 0.7 < obs.y + obs.h
        ) {
          p.spikeCooldown = 0.75;
          const world = getWorldById(this.worldId);
          this.damagePlayer(Math.round(12 * world.difficultyScale));
        }
        continue;
      }
      resolveCircleRect(p, p.radius, obs);
    }

    if (isMoving) {
      p.aimAngle = Math.atan2(input.y, input.x);
    } else {
      // Stationary: Auto-aim and auto-fire at nearest enemy with clear Line of Sight
      const target = this.findNearestVisibleEnemy();
      if (target) {
        p.aimAngle = Math.atan2(target.y - p.y, target.x - p.x);
        if (p.fireCooldown <= 0) {
          this.fireWeapon(p.aimAngle);
        }
      }
    }
  }

  private findNearestVisibleEnemy(): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestD2 = Infinity;

    for (const e of this.enemies) {
      const d2 = distSq(this.player.x, this.player.y, e.x, e.y);
      if (d2 < bestD2 && hasLineOfSight(this.player.x, this.player.y, e.x, e.y, this.room.obstacles, 2)) {
        bestD2 = d2;
        best = e;
      }
    }
    return best;
  }

  private fireWeapon(angle: number): void {
    const weapon = WEAPONS[this.weaponId];
    const weaponLevel = this.meta.weaponLevels[this.weaponId] ?? 1;

    // Attack speed multipliers
    const atkTalentBonus = (this.meta.talentLevels.attack_speed ?? 0) * (TALENTS.attack_speed.effectPerLevel / 100);
    const atkSkillStacks = this.skills.attack_speed ?? 0;
    const baseRate = getWeaponFireRate(this.weaponId, weaponLevel);
    const totalRate = baseRate * (1 + atkTalentBonus + atkSkillStacks * 0.25);
    this.player.fireCooldown = 1 / totalRate;

    // Damage multipliers
    const dmgTalentBonus = (this.meta.talentLevels.base_damage ?? 0) * (TALENTS.base_damage.effectPerLevel / 100);
    const dmgSkillStacks = this.skills.damage_boost ?? 0;
    const rawDamage = getWeaponDamage(this.weaponId, weaponLevel) * (1 + dmgTalentBonus + dmgSkillStacks * 0.25);

    // Crit chance
    const critTalent = (this.meta.talentLevels.crit_chance ?? 0) * (TALENTS.crit_chance.effectPerLevel / 100);
    const critSkill = (this.skills.crit_boost ?? 0) * 0.2;
    const critChance = clamp(0.05 + weapon.critChanceBonus + critTalent + critSkill, 0, 0.9);

    const frontCount = 1 + (this.skills.front_arrow ?? 0);
    const diagStacks = this.skills.diagonal_arrows ?? 0;
    const extraWallBounce = this.skills.wall_bounce ?? 0;
    const extraPierce = (this.skills.piercing_shot ?? 0) * 3;
    const ricochetCount = (this.skills.ricochet ?? 0) * 2;

    const spawnBullet = (ang: number, offsetPerp: number, dmgScale = 1) => {
      const isCrit = Math.random() < critChance;
      const damage = Math.max(1, Math.round(rawDamage * dmgScale * (isCrit ? 2.0 : 1.0)));
      const dirX = Math.cos(ang);
      const dirY = Math.sin(ang);
      const perpX = -dirY;
      const perpY = dirX;

      this.projectiles.push({
        id: this.nextProjId++,
        fromPlayer: true,
        x: this.player.x + dirX * (this.player.radius + 4) + perpX * offsetPerp,
        y: this.player.y + dirY * (this.player.radius + 4) + perpY * offsetPerp,
        vx: dirX * weapon.projectileSpeed,
        vy: dirY * weapon.projectileSpeed,
        radius: weapon.projectileRadius,
        damage,
        isCrit,
        color: weapon.color,
        distanceTraveled: 0,
        maxRange: weapon.range,
        pierceLeft: weapon.pierce + extraPierce,
        wallBounceLeft: weapon.wallBounce + extraWallBounce,
        ricochetLeft: ricochetCount,
        hitEnemyIds: new Set(),
        boomerang: weapon.boomerang,
        returning: false,
        trail: [],
      });
    };

    // Weapon pellets + front parallel arrows
    if (weapon.pellets > 1) {
      const totalPellets = weapon.pellets + (frontCount - 1) * 2;
      for (let i = 0; i < totalPellets; i++) {
        const t = totalPellets === 1 ? 0 : i / (totalPellets - 1) - 0.5;
        spawnBullet(angle + t * weapon.spreadAngle, 0, 1);
      }
    } else {
      const spacing = 11;
      for (let i = 0; i < frontCount; i++) {
        const offset = (i - (frontCount - 1) / 2) * spacing;
        spawnBullet(angle, offset, frontCount > 1 ? 0.88 : 1);
      }
    }

    // Diagonal arrows
    for (let s = 1; s <= diagStacks; s++) {
      const diagOffset = 0.36 + (s - 1) * 0.24;
      spawnBullet(angle - diagOffset, 0, 0.85);
      spawnBullet(angle + diagOffset, 0, 0.85);
    }

    this.player.recoilTimer = 0.14;
    this.player.muzzleFlashTimer = 0.08;
    audio.playShoot(this.weaponId);
  }

  private getOrbitalCount(): number {
    const stacks = this.skills.orbital_shield ?? 0;
    return stacks > 0 ? stacks + 1 : 0; // 1 stack = 2 spheres, 2 = 3, 3 = 4
  }

  private updateOrbitals(dt: number): void {
    const count = this.getOrbitalCount();
    if (count === 0) return;

    const p = this.player;
    p.orbitAngle += dt * 3.4;
    const orbitR = 46;

    for (const [eid, timer] of p.orbitHitTimers.entries()) {
      if (timer <= dt) p.orbitHitTimers.delete(eid);
      else p.orbitHitTimers.set(eid, timer - dt);
    }

    const weaponLevel = this.meta.weaponLevels[this.weaponId] ?? 1;
    const dmg = Math.round(getWeaponDamage(this.weaponId, weaponLevel) * 0.75);

    for (let i = 0; i < count; i++) {
      const a = p.orbitAngle + (i / count) * Math.PI * 2;
      const ox = p.x + Math.cos(a) * orbitR;
      const oy = p.y + Math.sin(a) * orbitR;

      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        if (p.orbitHitTimers.has(e.id)) continue;
        if (dist(ox, oy, e.x, e.y) <= e.radius + 9) {
          p.orbitHitTimers.set(e.id, 0.42);
          this.damageEnemy(e, dmg, false);
        }
      }
    }
  }

  private updateEnemies(dt: number): void {
    const p = this.player;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);

      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const dirX = dx / d;
      const dirY = dy / d;

      if (e.type === 'chaser') {
        e.vx = dirX * e.speed;
        e.vy = dirY * e.speed;
      } else if (e.type === 'shooter') {
        if (d > 240) {
          e.vx = dirX * e.speed;
          e.vy = dirY * e.speed;
        } else if (d < 145) {
          e.vx = -dirX * e.speed * 0.8;
          e.vy = -dirY * e.speed * 0.8;
        } else {
          // Strafe
          const strafe = (e.id % 2 === 0 ? 1 : -1) * 0.7;
          e.vx = -dirY * e.speed * strafe;
          e.vy = dirX * e.speed * strafe;
        }

        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.attackTimer = 1.65;
          if (hasLineOfSight(e.x, e.y, p.x, p.y, this.room.obstacles, 1)) {
            this.spawnEnemyBullet(e.x, e.y, Math.atan2(dy, dx), 255, e.bulletDamage, '#c084fc');
          }
        }
      } else if (e.type === 'shotgunner') {
        if (d > 190) {
          e.vx = dirX * e.speed;
          e.vy = dirY * e.speed;
        } else {
          e.vx = dirX * e.speed * 0.25;
          e.vy = dirY * e.speed * 0.25;
        }
        e.attackTimer -= dt;
        if (e.attackTimer <= 0) {
          e.attackTimer = 2.05;
          const baseAng = Math.atan2(dy, dx);
          const pellets = 4;
          for (let k = 0; k < pellets; k++) {
            const ang = baseAng + (k / (pellets - 1) - 0.5) * 0.62;
            this.spawnEnemyBullet(e.x, e.y, ang, 235, e.bulletDamage, '#fb923c');
          }
        }
      } else if (e.type === 'sniper') {
        this.updateSniper(e, dt, dirX, dirY, d);
      } else if (e.type === 'kamikaze') {
        e.vx = dirX * e.speed;
        e.vy = dirY * e.speed;
        if (!e.fusing && d < 64) {
          e.fusing = true;
          e.fuseTimer = 0.42;
        }
        if (e.fusing) {
          e.fuseTimer -= dt;
          if (e.fuseTimer <= 0) {
            this.triggerKamikazeExplosion(e);
            this.enemies.splice(i, 1);
            continue;
          }
        }
      } else if (e.type === 'miniboss' || e.type === 'boss') {
        this.updateBoss(e, dt, dirX, dirY, d);
      }

      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (Math.hypot(e.vx, e.vy) > 4) {
        e.walkPhase += dt * 11;
      }

      // Keep inside arena & resolve obstacles
      e.x = clamp(e.x, WALL_THICKNESS + e.radius, ARENA_WIDTH - WALL_THICKNESS - e.radius);
      e.y = clamp(e.y, WALL_THICKNESS + e.radius, ARENA_HEIGHT - WALL_THICKNESS - e.radius);
      for (const obs of this.room.obstacles) {
        if (obs.kind === 'spikes') continue;
        resolveCircleRect(e, e.radius, obs);
      }

      // Contact damage with player
      if (dist(e.x, e.y, p.x, p.y) <= e.radius + p.radius - 2) {
        if (e.type === 'kamikaze') {
          this.triggerKamikazeExplosion(e);
          this.enemies.splice(i, 1);
          continue;
        } else {
          this.damagePlayer(e.contactDamage);
        }
      }
    }
  }

  private updateSniper(
    e: EnemyEntity,
    dt: number,
    dirX: number,
    dirY: number,
    d: number
  ): void {
    const p = this.player;
    e.sniperTimer -= dt;

    if (e.sniperPhase === 'idle') {
      // Reposition away from player if too close
      if (d < 220) {
        e.vx = -dirX * e.speed;
        e.vy = -dirY * e.speed;
      } else {
        e.vx = 0;
        e.vy = 0;
      }
      if (e.sniperTimer <= 0 && hasLineOfSight(e.x, e.y, p.x, p.y, this.room.obstacles, 1)) {
        e.sniperPhase = 'aiming';
        e.sniperTimer = 0.85;
      }
    } else if (e.sniperPhase === 'aiming') {
      e.vx = 0;
      e.vy = 0;
      const end = raycastObstacles(
        e.x,
        e.y,
        dirX,
        dirY,
        900,
        this.room.obstacles,
        ARENA_WIDTH,
        ARENA_HEIGHT,
        WALL_THICKNESS
      );
      e.sniperTargetX = end.x;
      e.sniperTargetY = end.y;
      if (e.sniperTimer <= 0) {
        e.sniperPhase = 'locked';
        e.sniperTimer = 0.34;
      }
    } else if (e.sniperPhase === 'locked') {
      e.vx = 0;
      e.vy = 0;
      if (e.sniperTimer <= 0) {
        const ang = Math.atan2(e.sniperTargetY - e.y, e.sniperTargetX - e.x);
        this.spawnEnemyBullet(e.x, e.y, ang, 540, e.bulletDamage, '#ff1e56', 5.5);
        e.sniperPhase = 'cooldown';
        e.sniperTimer = 1.45;
      }
    } else {
      e.vx = 0;
      e.vy = 0;
      if (e.sniperTimer <= 0) {
        e.sniperPhase = 'idle';
        e.sniperTimer = 0.6;
      }
    }
  }

  private updateBoss(
    e: EnemyEntity,
    dt: number,
    dirX: number,
    dirY: number,
    d: number
  ): void {
    const isFinalBoss = e.type === 'boss';
    e.patternTimer -= dt;

    if (e.bossPattern === 'idle') {
      // Slow stalk
      if (d > 140) {
        e.vx = dirX * e.speed;
        e.vy = dirY * e.speed;
      } else {
        e.vx = -dirY * e.speed * 0.5;
        e.vy = dirX * e.speed * 0.5;
      }

      if (e.patternTimer <= 0) {
        const step = e.patternCycle % 3;
        e.patternCycle++;
        if (step === 0) {
          // Fan burst
          e.bossPattern = 'fan';
          e.patternTimer = 0.35;
          const base = Math.atan2(dirY, dirX);
          const count = isFinalBoss ? 7 : 5;
          for (let k = 0; k < count; k++) {
            const ang = base + (k / (count - 1) - 0.5) * 1.05;
            this.spawnEnemyBullet(e.x, e.y, ang, 270, e.bulletDamage, '#fb7185', 6);
          }
        } else if (step === 1) {
          // Dash telegraph
          e.bossPattern = 'dash_charge';
          e.patternTimer = 0.65;
          e.dashDirX = dirX;
          e.dashDirY = dirY;
          e.vx = 0;
          e.vy = 0;
        } else {
          // Projectile ring
          e.bossPattern = 'ring';
          e.patternTimer = 0.45;
          const count = isFinalBoss ? 14 : 10;
          const offset = e.patternCycle * 0.25;
          for (let k = 0; k < count; k++) {
            const ang = offset + (k / count) * Math.PI * 2;
            this.spawnEnemyBullet(e.x, e.y, ang, 225, e.bulletDamage, '#facc15', 5.5);
          }
        }
      }
    } else if (e.bossPattern === 'dash_charge') {
      e.vx = 0;
      e.vy = 0;
      if (e.patternTimer <= 0) {
        e.bossPattern = 'dashing';
        e.patternTimer = 0.5;
      }
    } else if (e.bossPattern === 'dashing') {
      const dashSpeed = isFinalBoss ? 410 : 340;
      e.vx = e.dashDirX * dashSpeed;
      e.vy = e.dashDirY * dashSpeed;
      if (e.patternTimer <= 0) {
        e.bossPattern = 'idle';
        e.patternTimer = isFinalBoss ? 0.95 : 1.25;
      }
    } else {
      e.vx = 0;
      e.vy = 0;
      if (e.patternTimer <= 0) {
        e.bossPattern = 'idle';
        e.patternTimer = isFinalBoss ? 0.95 : 1.2;
      }
    }
  }

  private triggerKamikazeExplosion(e: EnemyEntity): void {
    audio.playExplosion();
    this.addShake(0.22, 6);
    this.spawnBurst(e.x, e.y, '#facc15', 22, 190);
    this.spawnBurst(e.x, e.y, '#ef4444', 16, 140);

    if (dist(e.x, e.y, this.player.x, this.player.y) <= 78 + this.player.radius) {
      this.damagePlayer(e.bulletDamage);
    }
  }

  private spawnEnemyBullet(
    x: number,
    y: number,
    angle: number,
    speed: number,
    damage: number,
    color: string,
    radius = 5
  ): void {
    this.projectiles.push({
      id: this.nextProjId++,
      fromPlayer: false,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius,
      damage,
      isCrit: false,
      color,
      distanceTraveled: 0,
      maxRange: 950,
      pierceLeft: 0,
      wallBounceLeft: 0,
      ricochetLeft: 0,
      hitEnemyIds: new Set(),
      boomerang: false,
      returning: false,
      trail: [],
    });
  }

  private updateProjectiles(dt: number): void {
    const p = this.player;

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const proj = this.projectiles[i];

      proj.trail.push({ x: proj.x, y: proj.y });
      if (proj.trail.length > 6) proj.trail.shift();

      if (proj.boomerang && !proj.returning && proj.distanceTraveled >= proj.maxRange * 0.55) {
        proj.returning = true;
        proj.hitEnemyIds.clear();
      }

      if (proj.boomerang && proj.returning) {
        const toPlayer = normalize(p.x - proj.x, p.y - proj.y);
        const speed = Math.hypot(proj.vx, proj.vy) || 520;
        proj.vx = toPlayer.x * speed * 1.08;
        proj.vy = toPlayer.y * speed * 1.08;
        if (dist(proj.x, proj.y, p.x, p.y) <= p.radius + proj.radius + 6) {
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      const stepX = proj.vx * dt;
      const stepY = proj.vy * dt;
      proj.x += stepX;
      proj.y += stepY;
      proj.distanceTraveled += Math.hypot(stepX, stepY);

      if (!proj.boomerang && proj.distanceTraveled >= proj.maxRange) {
        this.projectiles.splice(i, 1);
        continue;
      }

      // Check arena perimeter bounce or removal
      let bounced = false;
      let hitWall = false;

      if (proj.x - proj.radius < WALL_THICKNESS) {
        proj.x = WALL_THICKNESS + proj.radius;
        if (proj.wallBounceLeft > 0) {
          proj.vx = Math.abs(proj.vx);
          bounced = true;
        } else {
          hitWall = true;
        }
      } else if (proj.x + proj.radius > ARENA_WIDTH - WALL_THICKNESS) {
        proj.x = ARENA_WIDTH - WALL_THICKNESS - proj.radius;
        if (proj.wallBounceLeft > 0) {
          proj.vx = -Math.abs(proj.vx);
          bounced = true;
        } else {
          hitWall = true;
        }
      }

      if (proj.y - proj.radius < WALL_THICKNESS) {
        proj.y = WALL_THICKNESS + proj.radius;
        if (proj.wallBounceLeft > 0) {
          proj.vy = Math.abs(proj.vy);
          bounced = true;
        } else {
          hitWall = true;
        }
      } else if (proj.y + proj.radius > ARENA_HEIGHT - WALL_THICKNESS) {
        proj.y = ARENA_HEIGHT - WALL_THICKNESS - proj.radius;
        if (proj.wallBounceLeft > 0) {
          proj.vy = -Math.abs(proj.vy);
          bounced = true;
        } else {
          hitWall = true;
        }
      }

      // Check solid obstacle collisions
      if (!hitWall && !proj.returning) {
        const pos = { x: proj.x, y: proj.y };
        for (const obs of this.room.obstacles) {
          if (obs.kind === 'spikes') continue;
          const res = resolveCircleRect(pos, proj.radius, obs);
          if (res.hit) {
            proj.x = pos.x;
            proj.y = pos.y;
            if (proj.wallBounceLeft > 0) {
              if (Math.abs(res.nx) > 0.5) proj.vx = -proj.vx;
              if (Math.abs(res.ny) > 0.5) proj.vy = -proj.vy;
              bounced = true;
            } else {
              hitWall = true;
            }
            break;
          }
        }
      }

      if (bounced) {
        proj.wallBounceLeft--;
        this.spawnBurst(proj.x, proj.y, proj.color, 4, 70);
        if (proj.boomerang && proj.wallBounceLeft <= 0 && !proj.returning) {
          proj.returning = true;
          proj.hitEnemyIds.clear();
        }
      } else if (hitWall) {
        if (proj.boomerang && !proj.returning) {
          proj.returning = true;
          proj.hitEnemyIds.clear();
        } else {
          this.spawnBurst(proj.x, proj.y, proj.color, 4, 65);
          this.projectiles.splice(i, 1);
          continue;
        }
      }

      // Hit checks
      if (proj.fromPlayer) {
        let removeProj = false;
        for (let j = this.enemies.length - 1; j >= 0; j--) {
          const e = this.enemies[j];
          if (proj.hitEnemyIds.has(e.id)) continue;
          if (dist(proj.x, proj.y, e.x, e.y) <= e.radius + proj.radius) {
            proj.hitEnemyIds.add(e.id);
            this.damageEnemy(e, proj.damage, proj.isCrit);

            if (proj.ricochetLeft > 0 && !proj.boomerang) {
              const nextTarget = this.findRicochetTarget(e.x, e.y, proj.hitEnemyIds);
              if (nextTarget) {
                proj.ricochetLeft--;
                const speed = Math.hypot(proj.vx, proj.vy);
                const dir = normalize(nextTarget.x - proj.x, nextTarget.y - proj.y);
                proj.vx = dir.x * speed;
                proj.vy = dir.y * speed;
                continue;
              }
            }

            if (proj.pierceLeft > 0) {
              proj.pierceLeft--;
            } else if (!proj.boomerang) {
              removeProj = true;
              break;
            }
          }
        }
        if (removeProj) {
          this.projectiles.splice(i, 1);
        }
      } else {
        // Enemy projectile hitting player
        if (dist(proj.x, proj.y, p.x, p.y) <= p.radius + proj.radius - 2) {
          this.damagePlayer(proj.damage);
          this.spawnBurst(proj.x, proj.y, proj.color, 5, 80);
          this.projectiles.splice(i, 1);
        }
      }
    }
  }

  private findRicochetTarget(
    fromX: number,
    fromY: number,
    alreadyHit: Set<number>
  ): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestDist = 220;
    for (const e of this.enemies) {
      if (alreadyHit.has(e.id)) continue;
      const d = dist(fromX, fromY, e.x, e.y);
      if (d < bestDist) {
        bestDist = d;
        best = e;
      }
    }
    return best;
  }

  private damageEnemy(e: EnemyEntity, amount: number, isCrit: boolean): void {
    e.hp -= amount;
    e.hitFlash = 0.08;
    audio.playHit(isCrit);

    this.spawnFloatingText(
      e.x + (Math.random() - 0.5) * 14,
      e.y - e.radius - 6,
      isCrit ? `${amount}!` : `${amount}`,
      isCrit ? '#facc15' : '#f8fafc',
      isCrit ? 1.25 : 0.95
    );
    this.spawnBurst(e.x, e.y, isCrit ? '#facc15' : '#38bdf8', isCrit ? 8 : 5, 110);

    if (e.hp <= 0) {
      const idx = this.enemies.indexOf(e);
      if (idx !== -1) this.enemies.splice(idx, 1);
      this.onEnemyKilled(e);
    }
  }

  private onEnemyKilled(e: EnemyEntity): void {
    this.kills++;
    const isBoss = e.type === 'boss' || e.type === 'miniboss';

    if (isBoss) {
      audio.playBossDeath();
      hapticBossKill();
      this.addShake(0.35, 9);
      this.spawnBurst(e.x, e.y, '#facc15', 32, 220);
    } else {
      audio.playEnemyDeath();
      this.spawnBurst(e.x, e.y, '#fb7185', 14, 150);
    }

    // Lifesteal skill
    const lifestealStacks = this.skills.lifesteal ?? 0;
    if (lifestealStacks > 0) {
      const heal = 3 + lifestealStacks * 2;
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + heal);
    }

    // Drop Coins & XP Gems
    const world = getWorldById(this.worldId);
    const goldTalent = 1 + (this.meta.talentLevels.extra_gold ?? 0) * (TALENTS.extra_gold.effectPerLevel / 100);
    const coinBase = isBoss ? (e.type === 'boss' ? 45 : 22) : 4;
    const coinCount = isBoss ? 8 : 2;
    const totalCoins = Math.max(1, Math.round(coinBase * world.goldMultiplier * goldTalent));
    const perCoin = Math.max(1, Math.round(totalCoins / coinCount));

    for (let c = 0; c < coinCount; c++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 55;
      this.pickups.push({
        id: this.nextPickupId++,
        kind: 'coin',
        x: e.x,
        y: e.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        value: perCoin,
        magnetized: false,
      });
    }

    const xpCount = isBoss ? 6 : 2;
    const xpVal = Math.round((isBoss ? 22 : 9) * world.xpMultiplier);
    for (let x = 0; x < xpCount; x++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 60;
      this.pickups.push({
        id: this.nextPickupId++,
        kind: 'xp',
        x: e.x,
        y: e.y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        value: xpVal,
        magnetized: false,
      });
    }

    if (e.type === 'kamikaze') {
      // Kamikaze also flashes small burst on bullet kill
      this.spawnBurst(e.x, e.y, '#facc15', 10, 130);
    }
  }

  private damagePlayer(amount: number): void {
    const p = this.player;
    if (p.invulnTimer > 0 || amount <= 0) return;

    p.hp = Math.max(0, p.hp - amount);
    p.invulnTimer = 0.72;
    audio.playPlayerHurt();
    hapticDamage();
    this.addShake(0.24, 7);
    this.spawnFloatingText(p.x, p.y - 22, `-${amount}`, '#f43f5e', 1.15);
    this.spawnBurst(p.x, p.y, '#f43f5e', 14, 150);
    this.emitHud();

    if (p.hp <= 0) {
      this.finishRun(false);
    }
  }

  private updatePickups(dt: number): void {
    const p = this.player;

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      if (pk.magnetized) {
        const dir = normalize(p.x - pk.x, p.y - pk.y);
        pk.x += dir.x * 540 * dt;
        pk.y += dir.y * 540 * dt;
      } else {
        pk.x += pk.vx * dt;
        pk.y += pk.vy * dt;
        pk.vx *= 0.88;
        pk.vy *= 0.88;
        pk.x = clamp(pk.x, WALL_THICKNESS + 10, ARENA_WIDTH - WALL_THICKNESS - 10);
        pk.y = clamp(pk.y, WALL_THICKNESS + 10, ARENA_HEIGHT - WALL_THICKNESS - 10);

        if (dist(pk.x, pk.y, p.x, p.y) < 52) {
          pk.magnetized = true;
        }
      }

      if (dist(pk.x, pk.y, p.x, p.y) <= p.radius + 10) {
        this.collectPickup(pk);
        this.pickups.splice(i, 1);
      }
    }
  }

  private collectPickup(pk: PickupEntity): void {
    if (pk.kind === 'coin') {
      this.runCoins += pk.value;
      audio.playPickup(true);
    } else {
      this.xp += pk.value;
      audio.playPickup(false);
      if (this.xp >= this.xpToNext && !this.paused && this.player.hp > 0) {
        this.xp -= this.xpToNext;
        this.level++;
        this.xpToNext = Math.round(this.xpToNext * 1.28 + 16);
        audio.playLevelUp();
        hapticLevelUp();
        this.paused = true;
        const choices = rollRogueliteChoices(this.skills, this.player.hp / this.player.maxHp);
        this.emitHud();
        this.callbacks.onLevelUp(choices);
      }
    }
  }

  private checkWavesAndDoor(dt: number): void {
    if (this.enemies.length === 0) {
      if (this.currentWaveIndex + 1 < this.room.waves.length) {
        if (!this.pendingNextWave) {
          this.pendingNextWave = true;
          this.waveDelayTimer = 0.75;
          this.showBanner(`OLEADA ${this.currentWaveIndex + 2} / ${this.room.waves.length}`, 1.3);
        } else {
          this.waveDelayTimer -= dt;
          if (this.waveDelayTimer <= 0) {
            this.pendingNextWave = false;
            this.currentWaveIndex++;
            this.spawnWave(this.currentWaveIndex);
            this.emitHud();
          }
        }
        return;
      }

      // All waves cleared!
      if (!this.doorOpen) {
        this.doorOpen = true;
        for (const pk of this.pickups) {
          pk.magnetized = true;
        }
        if (this.roomIndex === 10) {
          this.showBanner('¡MUNDO COMPLETADO!', 2.5);
          this.victoryDelayTimer = 1.1;
        } else {
          audio.playDoorOpen();
          hapticLightTap();
          this.showBanner('¡SALA DESPEJADA! PUERTA ABIERTA', 1.8);
          this.emitAutoSave();
        }
        this.emitHud();
      }

      // Check player stepping through open top door (rooms 1..9)
      if (this.doorOpen && this.roomIndex < 10) {
        const doorLeft = (ARENA_WIDTH - DOOR_WIDTH) / 2;
        const doorRight = doorLeft + DOOR_WIDTH;
        if (
          this.player.y <= WALL_THICKNESS + this.player.radius + 8 &&
          this.player.x >= doorLeft &&
          this.player.x <= doorRight
        ) {
          // Auto-collect any remaining drops before transitioning
          while (this.pickups.length > 0) {
            const pk = this.pickups.pop()!;
            this.collectPickup(pk);
          }
          if (!this.paused) {
            this.loadRoom(this.roomIndex + 1);
            this.emitAutoSave();
          }
        }
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.92;
      pt.vy *= 0.92;
      pt.life -= dt;
      pt.alpha = Math.max(0, pt.life / pt.maxLife);
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y += ft.vy * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }

  private spawnBurst(x: number, y: number, color: string, count: number, maxSpeed: number): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 25 + Math.random() * maxSpeed;
      const life = 0.22 + Math.random() * 0.28;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        radius: 1.8 + Math.random() * 2.5,
        color,
        alpha: 1,
        life,
        maxLife: life,
      });
    }
  }

  private spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    scale = 1
  ): void {
    this.floatingTexts.push({
      x,
      y,
      vy: -36,
      text,
      color,
      scale,
      life: 0.65,
      maxLife: 0.65,
    });
  }

  private addShake(duration: number, intensity: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
  }

  private finishRun(victory: boolean): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.callbacks.onRunEnd({
      victory,
      worldId: this.worldId,
      roomReached: this.roomIndex,
      coinsEarned: this.runCoins,
      kills: this.kills,
      levelReached: this.level,
    });
  }

  private emitAutoSave(): void {
    if (!this.running || this.player.hp <= 0) return;
    this.callbacks.onAutoSave({
      worldId: this.worldId,
      roomIndex: this.roomIndex,
      playerHp: this.player.hp,
      playerMaxHp: this.player.maxHp,
      level: this.level,
      xp: this.xp,
      xpToNext: this.xpToNext,
      runCoins: this.runCoins,
      kills: this.kills,
      weaponId: this.weaponId,
      skills: { ...this.skills },
      savedAt: Date.now(),
    });
  }

  private emitHud(): void {
    const world = getWorldById(this.worldId);
    const boss = this.enemies.find((e) => e.type === 'boss' || e.type === 'miniboss');
    this.callbacks.onHudUpdate({
      worldId: this.worldId,
      worldName: world.name,
      roomIndex: this.roomIndex,
      waveCurrent: this.currentWaveIndex + 1,
      waveTotal: this.room.waves.length,
      hp: Math.ceil(this.player.hp),
      maxHp: Math.ceil(this.player.maxHp),
      level: this.level,
      xp: this.xp,
      xpToNext: this.xpToNext,
      runCoins: this.runCoins,
      kills: this.kills,
      bossName: boss ? (boss.name ?? 'JEFE') : null,
      bossHp: boss ? Math.max(0, Math.ceil(boss.hp)) : 0,
      bossMaxHp: boss ? boss.maxHp : 0,
      doorOpen: this.doorOpen,
    });
  }

  private renderFrame(): void {
    const world = getWorldById(this.worldId);
    const shakeX = this.shakeTimer > 0 ? (Math.random() - 0.5) * 2 * this.shakeIntensity : 0;
    const shakeY = this.shakeTimer > 0 ? (Math.random() - 0.5) * 2 * this.shakeIntensity : 0;

    this.renderer.render({
      world,
      room: this.room,
      doorOpen: this.doorOpen,
      player: this.player,
      weaponId: this.weaponId,
      enemies: this.enemies,
      projectiles: this.projectiles,
      pickups: this.pickups,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      orbitalCount: this.getOrbitalCount(),
      orbitalRadius: 46,
      shakeOffsetX: shakeX,
      shakeOffsetY: shakeY,
      time: this.elapsedTime,
      joystick: this.joystick,
      waveBannerTimer: this.waveBannerTimer,
      waveBannerText: this.waveBannerText,
    });
  }
}
