import { GADGETS } from '../data/gadgets';
import type {
  GameMode,
  GadgetId,
  PoliceType,
  RandomEventType,
  RunResult,
  TimeOfDay,
  UpgradeKey,
  VehicleId,
  VehicleTuning,
} from '../data/types';
import { getVehicleComputedStats, VEHICLES } from '../data/vehicles';
import {
  WORLD_SIZE,
  type Barricade,
  type CityMap,
  type CivilianCar,
  type ExtractionZone,
  type FloatingPopup,
  type Helicopter,
  type LootBag,
  type OilPuddle,
  type Particle,
  type PlayerCar,
  type PoliceCar,
  type SkidMark,
} from '../entities/types';
import {
  draw25DBuildings,
  drawAtmosphereAndLighting,
  drawBarricadesAndProps,
  drawCityBase,
  drawRampsAndGasStations,
} from '../render/cityRenderer';
import {
  drawCivilianCar,
  drawHelicopter,
  drawPlayerVehicle,
  drawPoliceVehicle,
} from '../render/vehicleRenderer';
import { generateCityMap } from '../world/cityGenerator';
import { audio } from './audio';
import { clamp, dist, lerp, resolveCircleRect, wrapAngle } from './math';
import { hapticCrash, hapticSuccess, hapticTap } from './native';
import { createSeededRng } from './prng';

const OUTLINE = '#1a1c2c';

export interface ActiveContract {
  id: 'wreck_2' | 'smash_barricade' | 'collect_package' | 'drift_3s';
  label: string;
  progress: number;
  target: number;
  reward: number;
}

export interface ChaseHudSnapshot {
  hp: number;
  maxHp: number;
  rawLoot: number;
  multiplier: number;
  stars: number;
  policeWrecked: number;
  gadgetId: GadgetId;
  gadgetCooldownRatio: number; // 0 = ready, 1 = cooling down
  gadgetActive: boolean;
  arrestProgress: number; // 0..1
  extractProgress: number; // 0..1
  extractActive: boolean;
  extractTimeLeft: number;
  contract: ActiveContract;
  radioText: string;
  radioTimer: number;
  activeEvent: RandomEventType | null;
  eventTimeLeft: number;
  timeOfDay: TimeOfDay;
  isRain: boolean;
}

export interface ChaseStartConfig {
  mode: GameMode;
  playerName: string;
  vehicleId: VehicleId;
  gadgetId: GadgetId;
  upgrades: Record<UpgradeKey, number>;
  tuning: VehicleTuning;
  seed: string;
}

export interface ChaseCallbacks {
  onHudUpdate: (hud: ChaseHudSnapshot) => void;
  onRunEnd: (result: RunResult) => void;
}

const EVENT_NAMES: Record<RandomEventType, string> = {
  rush_hour: 'HORA PUNTA (Tráfico x2)',
  gold_rush: 'FIEBRE DEL ORO (Botín x3)',
  furious_cops: 'POLICÍA FURIOSA',
  infinite_turbo: 'TURBO INFINITO',
};

export function getEventLabel(ev: RandomEventType): string {
  return EVENT_NAMES[ev];
}

export class ChaseEngine {
  private ctx: CanvasRenderingContext2D;
  private viewW = 450;
  private viewH = 800;
  private rafId: number | null = null;
  private lastTs = 0;
  private elapsed = 0;
  private running = false;
  private paused = false;

  private config!: ChaseStartConfig;
  private rng!: () => number;
  private city!: CityMap;
  private player!: PlayerCar;
  private police: PoliceCar[] = [];
  private civilians: CivilianCar[] = [];
  private barricades: Barricade[] = [];
  private oils: OilPuddle[] = [];
  private loots: LootBag[] = [];
  private skids: SkidMark[] = [];
  private particles: Particle[] = [];
  private popups: FloatingPopup[] = [];
  private heli: Helicopter = {
    active: false,
    x: 0,
    y: 0,
    spotX: 0,
    spotY: 0,
    spotRadius: 64,
    illuminateTimer: 0,
    rotorAngle: 0,
  };
  private extraction: ExtractionZone = {
    active: false,
    x: 0,
    y: 0,
    radius: 56,
    timeRemaining: 0,
    holdProgress: 0,
  };

  private camX = 1400;
  private camY = 1400;
  private shakeTimer = 0;
  private shakeMag = 0;

  private rawLoot = 0;
  private multiplier = 1;
  private multiplierTimer = 0;
  private maxMultiplier = 1;
  private stars = 1;
  private policeWrecked = 0;
  private contractsDone = 0;
  private arrestTimer = 0;

  private timeOfDay: TimeOfDay = 'day';
  private isRain = false;
  private weatherTimer = 26;

  private activeEvent: RandomEventType | null = null;
  private eventTimer = 0;
  private nextEventCountdown = 28;

  private nextExtractTimer = 24;
  private roadblockTimer = 10;
  private spawnPoliceTimer = 2.0;
  private spawnCivTimer = 1.2;

  private contract!: ActiveContract;
  private contractIndex = 0;
  private radioText = '';
  private radioTimer = 0;
  private driftRadioCooldown = 0;
  private hudThrottle = 0;
  private nextId = 1;

  // Controls
  private keys = new Set<string>();
  private touchLeft = false;
  private touchRight = false;
  private activeTouches = new Map<number, 'left' | 'right'>();

  private boundResize: () => void;
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundPtrDown: (e: PointerEvent) => void;
  private boundPtrMove: (e: PointerEvent) => void;
  private boundPtrUp: (e: PointerEvent) => void;

  constructor(
    private canvas: HTMLCanvasElement,
    private callbacks: ChaseCallbacks
  ) {
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Canvas 2D unavailable');
    this.ctx = context;

    this.boundResize = () => this.resize();
    this.boundKeyDown = (e) => {
      this.keys.add(e.code);
      audio.unlock();
      if (e.code === 'Space') {
        e.preventDefault();
        this.activateGadget();
      }
    };
    this.boundKeyUp = (e) => this.keys.delete(e.code);
    this.boundPtrDown = (e) => this.onPointerDown(e);
    this.boundPtrMove = (e) => this.onPointerMove(e);
    this.boundPtrUp = (e) => this.onPointerUp(e);
  }

  public start(config: ChaseStartConfig): void {
    this.config = config;
    this.rng = createSeededRng(config.seed);
    this.city = generateCityMap(config.seed);

    const stats = getVehicleComputedStats(config.vehicleId, config.upgrades);
    const gadget = GADGETS[config.gadgetId];

    this.player = {
      x: this.city.spawnX,
      y: this.city.spawnY,
      vx: 0,
      vy: -stats.maxSpeed * 0.4,
      angle: -Math.PI / 2,
      speed: stats.maxSpeed * 0.4,
      hp: stats.maxHp,
      maxHp: stats.maxHp,
      vehicleId: config.vehicleId,
      airTimer: 0,
      spikeSlipTimer: 0,
      nitroTimer: 0,
      gadgetCooldown: 0,
      gadgetMaxCooldown: gadget.cooldown * stats.cooldownFactor,
      invulnTimer: 0.6,
      driftTimeAccum: 0,
      isDrifting: false,
    };

    this.camX = this.player.x;
    this.camY = this.player.y;
    this.police = [];
    this.civilians = [];
    this.barricades = [];
    this.oils = [];
    this.loots = [];
    this.skids = [];
    this.particles = [];
    this.popups = [];

    this.rawLoot = 0;
    this.multiplier = 1;
    this.multiplierTimer = 0;
    this.maxMultiplier = 1;
    this.stars = 1;
    this.policeWrecked = 0;
    this.contractsDone = 0;
    this.arrestTimer = 0;
    this.elapsed = 0;

    // Seeded initial weather & day/night cycle
    const todRoll = this.rng();
    this.timeOfDay = todRoll < 0.45 ? 'day' : todRoll < 0.72 ? 'sunset' : 'night';
    this.isRain = this.rng() < 0.28;
    this.weatherTimer = 26;

    this.activeEvent = null;
    this.eventTimer = 0;
    this.nextEventCountdown = 25;
    this.nextExtractTimer = 24;
    this.extraction.active = false;
    this.heli.active = false;

    this.contractIndex = 0;
    this.rollNextContract();
    this.seedInitialWorldEntities();
    this.sayRadio(`Central: sospechoso ${config.playerName} localizado en el centro. ¡A por él!`);

    this.running = true;
    this.paused = false;
    this.resize();
    this.bindEvents();
    this.emitHud();

    this.lastTs = performance.now();
    const tick = (now: number) => {
      if (!this.running) return;
      const dt = Math.min((now - this.lastTs) / 1000, 0.05);
      this.lastTs = now;
      if (!this.paused) {
        this.update(dt);
      }
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public activateGadget(): void {
    if (!this.running || this.paused) return;
    const p = this.player;
    if (p.gadgetCooldown > 0) return;

    audio.unlock();
    const gadget = GADGETS[this.config.gadgetId];
    const cooldownScale = this.activeEvent === 'infinite_turbo' ? 0.3 : 1;
    p.gadgetCooldown = p.gadgetMaxCooldown * cooldownScale;

    if (this.config.gadgetId === 'nitro') {
      p.nitroTimer = gadget.duration;
      audio.playNitro();
      hapticTap();
      this.spawnPopup(p.x, p.y - 26, 'NITRO!', '#f97316', 1.1);
    } else if (this.config.gadgetId === 'oil_slick') {
      const bx = p.x - Math.cos(p.angle) * 32;
      const by = p.y - Math.sin(p.angle) * 32;
      this.oils.push({ x: bx, y: by, radius: 34, life: gadget.duration });
      audio.playJump();
      hapticTap();
      this.spawnPopup(p.x, p.y - 24, '¡ACEITE!', '#cbd5e1', 1.0);
    } else {
      // EMP Pulse disables nearby police for 3 seconds
      audio.playEmp();
      hapticCrash(false);
      this.spawnBurst(p.x, p.y, '#38bdf8', 22, 260, true);
      let hitCount = 0;
      for (const cop of this.police) {
        if (dist(p.x, p.y, cop.x, cop.y) < 240) {
          cop.empTimer = gadget.duration;
          hitCount++;
        }
      }
      this.spawnPopup(
        p.x,
        p.y - 28,
        hitCount > 0 ? `EMP x${hitCount}` : 'PULSO EMP',
        '#38bdf8',
        1.15
      );
    }
    this.emitHud();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (!paused) this.lastTs = performance.now();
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
    this.canvas.removeEventListener('pointerdown', this.boundPtrDown);
    window.removeEventListener('pointermove', this.boundPtrMove);
    window.removeEventListener('pointerup', this.boundPtrUp);
    window.removeEventListener('pointercancel', this.boundPtrUp);
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.boundResize);
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    this.canvas.addEventListener('pointerdown', this.boundPtrDown);
    window.addEventListener('pointermove', this.boundPtrMove);
    window.addEventListener('pointerup', this.boundPtrUp);
    window.addEventListener('pointercancel', this.boundPtrUp);
  }

  private resize(): void {
    const parent = this.canvas.parentElement;
    this.viewW = parent ? parent.clientWidth : window.innerWidth;
    this.viewH = parent ? parent.clientHeight : window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.floor(this.viewW * dpr));
    this.canvas.height = Math.max(1, Math.floor(this.viewH * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private onPointerDown(e: PointerEvent): void {
    if (this.paused) return;
    audio.unlock();
    const rect = this.canvas.getBoundingClientRect();
    const side: 'left' | 'right' = e.clientX - rect.left < rect.width / 2 ? 'left' : 'right';
    this.activeTouches.set(e.pointerId, side);
    this.syncTouchSteer();
  }

  private onPointerMove(e: PointerEvent): void {
    if (!this.activeTouches.has(e.pointerId)) return;
    const rect = this.canvas.getBoundingClientRect();
    const side: 'left' | 'right' = e.clientX - rect.left < rect.width / 2 ? 'left' : 'right';
    this.activeTouches.set(e.pointerId, side);
    this.syncTouchSteer();
  }

  private onPointerUp(e: PointerEvent): void {
    this.activeTouches.delete(e.pointerId);
    this.syncTouchSteer();
  }

  private syncTouchSteer(): void {
    let l = false;
    let r = false;
    for (const s of this.activeTouches.values()) {
      if (s === 'left') l = true;
      else r = true;
    }
    this.touchLeft = l;
    this.touchRight = r;
  }

  private getSteerInput(): number {
    let s = 0;
    if (this.touchLeft || this.keys.has('KeyA') || this.keys.has('ArrowLeft')) s -= 1;
    if (this.touchRight || this.keys.has('KeyD') || this.keys.has('ArrowRight')) s += 1;
    return clamp(s, -1, 1);
  }

  private seedInitialWorldEntities(): void {
    for (let i = 0; i < 18; i++) {
      this.spawnLootBag(false);
    }
    for (let i = 0; i < 10; i++) {
      this.spawnCivilianCar();
    }
    this.spawnPoliceCar('patrol');
  }

  private rollNextContract(): void {
    const order: ActiveContract['id'][] = [
      'wreck_2',
      'collect_package',
      'drift_3s',
      'smash_barricade',
    ];
    const pick = order[this.contractIndex % order.length];
    this.contractIndex++;

    if (pick === 'wreck_2') {
      this.contract = { id: pick, label: 'Destroza 2 patrullas', progress: 0, target: 2, reward: 450 };
    } else if (pick === 'collect_package') {
      this.contract = { id: pick, label: 'Recoge el paquete azul', progress: 0, target: 1, reward: 500 };
      this.spawnLootBag(true);
    } else if (pick === 'drift_3s') {
      this.contract = { id: pick, label: 'Derrapa 3 segundos', progress: 0, target: 3, reward: 380 };
    } else {
      this.contract = {
        id: pick,
        label: 'Atraviesa una barricada',
        progress: 0,
        target: 1,
        reward: 420,
      };
      this.spawnRoadblockAhead();
    }
  }

  private advanceContract(id: ActiveContract['id'], amount: number): void {
    if (this.contract.id !== id) return;
    this.contract.progress += amount;
    if (this.contract.progress >= this.contract.target) {
      this.contractsDone++;
      const bonus = this.contract.reward;
      this.addLoot(bonus, true);
      audio.playExtractSuccess();
      hapticSuccess();
      this.spawnPopup(this.player.x, this.player.y - 36, `CONTRATO +$${bonus}`, '#38bdf8', 1.2);
      this.sayRadio(
        `¡Atención! ${this.config.playerName} completó un objetivo ilícito (+$${bonus}).`
      );
      this.rollNextContract();
    }
  }

  private sayRadio(msg: string): void {
    this.radioText = msg;
    this.radioTimer = 4.6;
  }

  // --- Main Simulation Update ---
  private update(dt: number): void {
    this.elapsed += dt;
    audio.tickCooldowns(dt);

    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    if (this.radioTimer > 0) this.radioTimer = Math.max(0, this.radioTimer - dt);
    if (this.driftRadioCooldown > 0) this.driftRadioCooldown = Math.max(0, this.driftRadioCooldown - dt);

    if (this.multiplierTimer > 0) {
      this.multiplierTimer -= dt;
      if (this.multiplierTimer <= 0 && this.multiplier > 1) {
        this.multiplier = 1;
      }
    }

    this.updateWeatherAndEvents(dt);
    this.updatePlayer(dt);
    this.updatePolice(dt);
    this.updateHelicopter(dt);
    this.updateCivilians(dt);
    this.updatePropsAndExtraction(dt);
    this.updateStars();
    this.updateParticles(dt);

    // Smooth camera lead slightly ahead of car nose
    const leadX = this.player.x + Math.cos(this.player.angle) * 48;
    const leadY = this.player.y + Math.sin(this.player.angle) * 48;
    this.camX = lerp(this.camX, leadX, clamp(dt * 6.5, 0, 1));
    this.camY = lerp(this.camY, leadY, clamp(dt * 6.5, 0, 1));

    audio.playSirenPulse(this.stars);

    this.hudThrottle -= dt;
    if (this.hudThrottle <= 0) {
      this.hudThrottle = 0.08;
      this.emitHud();
    }
  }

  private updateWeatherAndEvents(dt: number): void {
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.weatherTimer = 28;
      const cycle: TimeOfDay[] = ['day', 'sunset', 'night'];
      const nextTod = cycle[(cycle.indexOf(this.timeOfDay) + 1) % cycle.length];
      this.timeOfDay = nextTod;
      this.isRain = this.rng() < 0.35;
      if (this.timeOfDay === 'night') {
        this.sayRadio(`Cae la noche... ¡Encended los focos tras ${this.config.playerName}!`);
      } else if (this.isRain) {
        this.sayRadio(`Tormenta sobre la ciudad. Asfalto resbaladizo para ${this.config.playerName}.`);
      }
    }

    if (this.activeEvent) {
      this.eventTimer -= dt;
      if (this.eventTimer <= 0) {
        this.activeEvent = null;
        this.nextEventCountdown = 26;
      }
    } else {
      this.nextEventCountdown -= dt;
      if (this.nextEventCountdown <= 0) {
        const events: RandomEventType[] = [
          'rush_hour',
          'gold_rush',
          'furious_cops',
          'infinite_turbo',
        ];
        this.activeEvent = events[Math.floor(this.rng() * events.length)];
        this.eventTimer = 30;
        this.sayRadio(`¡EVENTO ACTIVO: ${EVENT_NAMES[this.activeEvent]}!`);
        this.spawnPopup(this.player.x, this.player.y - 42, EVENT_NAMES[this.activeEvent], '#facc15', 1.15);
      }
    }
  }

  private updatePlayer(dt: number): void {
    const p = this.player;
    const spec = VEHICLES[p.vehicleId];
    const stats = getVehicleComputedStats(p.vehicleId, this.config.upgrades);

    if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
    if (p.airTimer > 0) p.airTimer = Math.max(0, p.airTimer - dt);
    if (p.spikeSlipTimer > 0) p.spikeSlipTimer = Math.max(0, p.spikeSlipTimer - dt);
    if (p.nitroTimer > 0) p.nitroTimer = Math.max(0, p.nitroTimer - dt);
    if (p.gadgetCooldown > 0) {
      const rate = this.activeEvent === 'infinite_turbo' ? 3 : 1;
      p.gadgetCooldown = Math.max(0, p.gadgetCooldown - dt * rate);
    }

    const steer = this.getSteerInput();
    const isBraking = this.keys.has('KeyS') || this.keys.has('ArrowDown');
    const speedFactor = p.nitroTimer > 0 ? 1.48 : isBraking ? 0.55 : 1.0;
    const targetSpeed = stats.maxSpeed * speedFactor * (p.spikeSlipTimer > 0 ? 0.72 : 1);

    // Steering responsiveness scales cleanly with speed
    const turnMult = p.spikeSlipTimer > 0 ? 1.35 : 1.0;
    p.angle = wrapAngle(p.angle + steer * stats.turnRate * turnMult * dt);

    const fwdX = Math.cos(p.angle);
    const fwdY = Math.sin(p.angle);

    // Accelerate along nose direction
    const accel = p.nitroTimer > 0 ? 780 : 440;
    p.vx += fwdX * accel * dt;
    p.vy += fwdY * accel * dt;

    // Lateral velocity vs forward velocity -> Drift physics!
    const currentFwd = p.vx * fwdX + p.vy * fwdY;
    const rightX = -fwdY;
    const rightY = fwdX;
    const currentLat = p.vx * rightX + p.vy * rightY;

    const weatherGripMult = this.isRain ? 0.58 : 1.0;
    const spikeGripMult = p.spikeSlipTimer > 0 ? 0.35 : 1.0;
    const effectiveGrip = stats.driftGrip * weatherGripMult * spikeGripMult;
    const dampedLat = currentLat * Math.exp(-effectiveGrip * dt);
    const clampedFwd = clamp(currentFwd, -100, targetSpeed);

    p.vx = fwdX * clampedFwd + rightX * dampedLat;
    p.vy = fwdY * clampedFwd + rightY * dampedLat;
    p.speed = Math.hypot(p.vx, p.vy);

    const prevX = p.x;
    const prevY = p.y;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Drift detection & skid marks
    p.isDrifting = Math.abs(currentLat) > 68 && p.speed > 130 && p.airTimer <= 0;
    if (p.isDrifting) {
      audio.playDriftScreech();
      p.driftTimeAccum += dt;
      this.advanceContract('drift_3s', dt);

      if (p.driftTimeAccum >= 1.1) {
        p.driftTimeAccum -= 1.1;
        this.addLoot(35, true);
        if (this.driftRadioCooldown <= 0 && this.rng() < 0.3) {
          this.driftRadioCooldown = 14;
          this.sayRadio(`¡Refuerzos, ${this.config.playerName} va derrapando a tope!`);
        }
      }

      // Leave twin tire skid marks & smoke
      const rx = -Math.sin(p.angle) * (spec.width * 0.36);
      const ry = Math.cos(p.angle) * (spec.width * 0.36);
      const backX = -Math.cos(p.angle) * (spec.length * 0.32);
      const backY = -Math.sin(p.angle) * (spec.length * 0.32);

      this.skids.push({
        x1: prevX + backX + rx,
        y1: prevY + backY + ry,
        x2: p.x + backX + rx,
        y2: p.y + backY + ry,
        alpha: 0.55,
      });
      if (!spec.isMoto) {
        this.skids.push({
          x1: prevX + backX - rx,
          y1: prevY + backY - ry,
          x2: p.x + backX - rx,
          y2: p.y + backY - ry,
          alpha: 0.55,
        });
      }
      if (this.skids.length > 260) this.skids.splice(0, 2);

      if (Math.random() < 0.45) {
        this.particles.push({
          x: p.x + backX,
          y: p.y + backY,
          vx: (Math.random() - 0.5) * 30,
          vy: (Math.random() - 0.5) * 30,
          radius: 4 + Math.random() * 3,
          color: '#e2e8f0',
          life: 0.35,
          maxLife: 0.35,
          outlined: false,
        });
      }
    }

    // Clamp inside city walls
    const radius = spec.width * 0.52;
    p.x = clamp(p.x, 28 + radius, WORLD_SIZE - 28 - radius);
    p.y = clamp(p.y, 28 + radius, WORLD_SIZE - 28 - radius);

    // Building collisions (even airborne jumps stay clear of tall buildings)
    for (const b of this.city.buildings) {
      const res = resolveCircleRect(p, radius, b);
      if (res.hit) {
        // Reflect/damp velocity along normal on hard wall impact
        const vn = p.vx * res.nx + p.vy * res.ny;
        if (vn < -140) {
          this.damagePlayer(Math.round(Math.abs(vn) * 0.04));
          audio.playCrash(false);
          this.spawnBurst(p.x, p.y, '#facc15', 5, 110, true);
        }
        p.vx -= res.nx * vn * 1.15;
        p.vy -= res.ny * vn * 1.15;
      }
    }

    // Check Ramps
    if (p.airTimer <= 0) {
      for (const r of this.city.ramps) {
        if (p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h) {
          p.airTimer = 0.68;
          p.vx *= 1.18;
          p.vy *= 1.18;
          audio.playJump();
          hapticTap();
          this.spawnPopup(p.x, p.y - 26, '¡SALTO!', '#facc15', 1.1);
          break;
        }
      }
    }

    // Check Gas Stations (explode on contact!)
    for (const g of this.city.gasStations) {
      if (g.exploded) {
        g.respawnTimer -= dt;
        if (g.respawnTimer <= 0) g.exploded = false;
        continue;
      }
      if (
        p.x + radius > g.x - 6 &&
        p.x - radius < g.x + g.w + 6 &&
        p.y + radius > g.y - 6 &&
        p.y - radius < g.y + g.h + 6
      ) {
        this.explodeGasStation(g);
      }
    }
  }

  private explodeGasStation(g: { x: number; y: number; w: number; h: number; exploded: boolean; respawnTimer: number }): void {
    g.exploded = true;
    g.respawnTimer = 45;
    const gx = g.x + g.w / 2;
    const gy = g.y + g.h / 2;

    audio.playExplosion();
    hapticCrash(true);
    this.addShake(0.42, 11);
    this.spawnBurst(gx, gy, '#f97316', 28, 280, true);
    this.spawnBurst(gx, gy, '#facc15', 18, 210, true);
    this.player.invulnTimer = Math.max(this.player.invulnTimer, 0.75);

    let killed = 0;
    for (let i = this.police.length - 1; i >= 0; i--) {
      const cop = this.police[i];
      if (dist(gx, gy, cop.x, cop.y) <= 210) {
        this.wreckPolice(cop, i);
        killed++;
      }
    }

    this.sayRadio(
      `Central, el sospechoso ${this.config.playerName} acaba de reventar una gasolinera${
        killed > 0 ? ` (${killed} unidades fuera)` : '!'
      }`
    );
  }

  private updatePolice(dt: number): void {
    const p = this.player;
    const spec = VEHICLES[p.vehicleId];
    const pRadius = spec.width * 0.52;

    // Maintain wanted police count by star level
    const desiredCount = Math.min(14, 2 + this.stars * 2);
    this.spawnPoliceTimer -= dt;
    if (this.police.length < desiredCount && this.spawnPoliceTimer <= 0) {
      this.spawnPoliceTimer = Math.max(1.1, 3.0 - this.stars * 0.35);
      this.spawnPoliceCar(this.pickPoliceTypeForStars());
    }

    // Roadblocks at 2★+
    if (this.stars >= 2) {
      this.roadblockTimer -= dt;
      if (this.roadblockTimer <= 0) {
        this.roadblockTimer = Math.max(7, 15 - this.stars * 1.4);
        this.spawnRoadblockAhead();
      }
    }

    let nearbyCops = 0;

    for (let i = this.police.length - 1; i >= 0; i--) {
      const cop = this.police[i];
      if (cop.pitCooldown > 0) cop.pitCooldown = Math.max(0, cop.pitCooldown - dt);

      if (cop.empTimer > 0) {
        cop.empTimer -= dt;
        cop.vx *= 0.92;
        cop.vy *= 0.92;
      } else if (cop.oilTimer > 0) {
        cop.oilTimer -= dt;
        cop.angle += dt * 11;
        cop.vx *= 0.95;
        cop.vy *= 0.95;
      } else {
        // AI Steering: Interceptors lead ahead of player nose for PIT maneuver!
        const leadDist = cop.type === 'interceptor' ? 95 : 15;
        const tx = p.x + Math.cos(p.angle) * leadDist;
        const ty = p.y + Math.sin(p.angle) * leadDist;
        const desiredAngle = Math.atan2(ty - cop.y, tx - cop.x);
        const diff = wrapAngle(desiredAngle - cop.angle);
        const turnRate = cop.type === 'swat' || cop.type === 'military' ? 2.4 : 3.4;
        cop.angle = wrapAngle(cop.angle + clamp(diff, -turnRate * dt, turnRate * dt));

        const furiousMult = this.activeEvent === 'furious_cops' ? 1.24 : 1.0;
        const spd = cop.speed * furiousMult;
        cop.vx = lerp(cop.vx, Math.cos(cop.angle) * spd, clamp(dt * 4.5, 0, 1));
        cop.vy = lerp(cop.vy, Math.sin(cop.angle) * spd, clamp(dt * 4.5, 0, 1));
      }

      cop.x += cop.vx * dt;
      cop.y += cop.vy * dt;
      cop.x = clamp(cop.x, 28 + cop.radius, WORLD_SIZE - 28 - cop.radius);
      cop.y = clamp(cop.y, 28 + cop.radius, WORLD_SIZE - 28 - cop.radius);

      // Building collision (SWAT/Military cannot enter 42px narrow alleys!)
      for (const b of this.city.buildings) {
        const res = resolveCircleRect(cop, cop.radius, b);
        if (res.hit) {
          const vn = cop.vx * res.nx + cop.vy * res.ny;
          if (vn < -180) {
            cop.hp -= Math.round(Math.abs(vn) * 0.14);
          }
          cop.vx -= res.nx * vn * 1.1;
          cop.vy -= res.ny * vn * 1.1;
          // Slide nudge around corner
          cop.angle += (cop.id % 2 === 0 ? 1 : -1) * 0.45 * dt;
        }
      }

      // Oil puddles spin out police
      for (const oil of this.oils) {
        if (cop.oilTimer <= 0 && dist(cop.x, cop.y, oil.x, oil.y) <= oil.radius + cop.radius * 0.5) {
          cop.oilTimer = 1.6;
          this.spawnPopup(cop.x, cop.y - 20, '¡PATINAZO!', '#cbd5e1', 0.9);
          this.addLoot(45, true);
        }
      }

      // Police-vs-Police crash (players can bait them into smashing each other!)
      for (let j = i - 1; j >= 0; j--) {
        const other = this.police[j];
        const d = dist(cop.x, cop.y, other.x, other.y);
        const minD = cop.radius + other.radius;
        if (d > 0 && d < minD) {
          const nx = (cop.x - other.x) / d;
          const ny = (cop.y - other.y) / d;
          const overlap = (minD - d) * 0.5;
          cop.x += nx * overlap;
          cop.y += ny * overlap;
          other.x -= nx * overlap;
          other.y -= ny * overlap;

          const relSpeed = Math.hypot(cop.vx - other.vx, cop.vy - other.vy);
          if (relSpeed > 150) {
            cop.hp -= 28;
            other.hp -= 28;
            this.addLoot(40, true);
            this.spawnBurst((cop.x + other.x) / 2, (cop.y + other.y) / 2, '#facc15', 6, 120, true);
          }
        }
      }

      const dToPlayer = dist(cop.x, cop.y, p.x, p.y);
      if (dToPlayer < 96) nearbyCops++;

      // Near-miss bonus when passing very close without colliding
      if (
        dToPlayer < pRadius + cop.radius + 26 &&
        dToPlayer > pRadius + cop.radius + 4 &&
        cop.pitCooldown <= 0 &&
        p.speed > 180
      ) {
        cop.pitCooldown = 2.5;
        this.addLoot(30, true);
        audio.playNearMiss();
        this.spawnPopup(p.x, p.y - 22, 'ESQUIVE +$30', '#4ade80', 0.9);
      }

      // Collision with Player (skipped if player is jumping in the air!)
      if (p.airTimer <= 0 && dToPlayer < pRadius + cop.radius - 1) {
        const nx = (p.x - cop.x) / (dToPlayer || 1);
        const ny = (p.y - cop.y) / (dToPlayer || 1);
        const overlap = pRadius + cop.radius - dToPlayer;

        if (spec.canSmashBarricades) {
          // Armored SUV rams police away!
          cop.x -= nx * overlap;
          cop.y -= ny * overlap;
          cop.vx -= nx * 240;
          cop.vy -= ny * 240;
          cop.hp -= 46;
          this.damagePlayer(6);
        } else {
          p.x += nx * overlap * 0.55;
          p.y += ny * overlap * 0.55;
          cop.x -= nx * overlap * 0.45;
          cop.y -= ny * overlap * 0.45;
          p.vx += nx * 135;
          p.vy += ny * 135;
          cop.vx -= nx * 145;
          cop.vy -= ny * 145;

          const impactDmg = cop.type === 'swat' || cop.type === 'military' ? 20 : 12;
          this.damagePlayer(impactDmg);
          cop.hp -= p.nitroTimer > 0 ? 55 : 22;
        }
        audio.playCrash(true);
        hapticCrash(false);
        this.addShake(0.22, 6);
        this.spawnBurst((p.x + cop.x) / 2, (p.y + cop.y) / 2, '#facc15', 8, 130, true);
      }

      if (cop.hp <= 0) {
        this.wreckPolice(cop, i);
      }
    }

    // Arrest check: boxed in / nearly stopped with police right next to you for 3 seconds
    if (nearbyCops >= 1 && p.speed < 55 && p.airTimer <= 0) {
      this.arrestTimer += dt;
      if (this.arrestTimer >= 3.0) {
        this.finishRun(false, 'arrested');
      }
    } else {
      this.arrestTimer = Math.max(0, this.arrestTimer - dt * 1.8);
    }
  }

  private wreckPolice(cop: PoliceCar, idx: number): void {
    this.police.splice(idx, 1);
    this.policeWrecked++;
    this.addLoot(120, true);
    this.advanceContract('wreck_2', 1);
    audio.playExplosion();
    this.addShake(0.26, 7);
    this.spawnBurst(cop.x, cop.y, '#ef4444', 14, 180, true);
    this.spawnBurst(cop.x, cop.y, '#facc15', 10, 140, true);
    this.spawnPopup(cop.x, cop.y - 18, '+$120', '#facc15', 1.1);
  }

  private pickPoliceTypeForStars(): PoliceType {
    const r = this.rng();
    if (this.stars >= 5) {
      if (r < 0.28) return 'military';
      if (r < 0.55) return 'swat';
      if (r < 0.8) return 'interceptor';
      return 'patrol';
    }
    if (this.stars >= 4) {
      if (r < 0.35) return 'swat';
      if (r < 0.7) return 'interceptor';
      return 'patrol';
    }
    if (this.stars >= 3) {
      return r < 0.5 ? 'interceptor' : 'patrol';
    }
    return 'patrol';
  }

  private spawnPoliceCar(type: PoliceType): void {
    const ang = this.rng() * Math.PI * 2;
    const spawnDist = 420 + this.rng() * 140;
    const x = clamp(this.player.x + Math.cos(ang) * spawnDist, 60, WORLD_SIZE - 60);
    const y = clamp(this.player.y + Math.sin(ang) * spawnDist, 60, WORLD_SIZE - 60);

    const cfg: Record<PoliceType, { hp: number; spd: number; r: number; w: number; l: number; m: number }> = {
      patrol: { hp: 55, spd: 255, r: 14.5, w: 23, l: 43, m: 1.0 },
      interceptor: { hp: 65, spd: 315, r: 14.5, w: 23, l: 44, m: 1.0 },
      swat: { hp: 145, spd: 225, r: 22.5, w: 34, l: 56, m: 2.4 },
      military: { hp: 200, spd: 240, r: 23.5, w: 36, l: 60, m: 2.8 },
    };
    const c = cfg[type];
    this.police.push({
      id: this.nextId++,
      type,
      x,
      y,
      vx: 0,
      vy: 0,
      angle: Math.atan2(this.player.y - y, this.player.x - x),
      hp: c.hp,
      maxHp: c.hp,
      speed: c.spd,
      radius: c.r,
      width: c.w,
      length: c.l,
      mass: c.m,
      empTimer: 0,
      oilTimer: 0,
      pitCooldown: 0,
      stuckTimer: 0,
    });
  }

  private spawnRoadblockAhead(): void {
    if (this.barricades.length > 10) return;
    const px = this.player.x + Math.cos(this.player.angle) * 340;
    const py = this.player.y + Math.sin(this.player.angle) * 340;
    const bx = clamp(px, 120, WORLD_SIZE - 120);
    const by = clamp(py, 120, WORLD_SIZE - 120);

    const horiz = Math.abs(Math.sin(this.player.angle)) > Math.abs(Math.cos(this.player.angle));
    const isSpike = this.stars >= 2 && this.rng() < 0.45;
    this.barricades.push({
      id: this.nextId++,
      x: bx - (horiz ? 46 : 9),
      y: by - (horiz ? 9 : 46),
      w: horiz ? 92 : 18,
      h: horiz ? 18 : 92,
      isSpikeStrip: isSpike,
      hp: 40,
      life: 24,
    });
  }

  private updateHelicopter(dt: number): void {
    if (this.stars < 5) {
      this.heli.active = false;
      return;
    }

    if (!this.heli.active) {
      this.heli.active = true;
      this.heli.x = this.player.x - 320;
      this.heli.y = this.player.y - 320;
      this.heli.spotX = this.player.x;
      this.heli.spotY = this.player.y;
      this.heli.illuminateTimer = 0;
      this.sayRadio(`¡5 ESTRELLAS! Helicóptero y blindados desplegados contra ${this.config.playerName}!`);
    }

    this.heli.rotorAngle += dt * 18;
    // Helicopter tracks slightly lazily behind player so player can outmaneuver it!
    this.heli.spotX = lerp(this.heli.spotX, this.player.x, clamp(dt * 1.75, 0, 1));
    this.heli.spotY = lerp(this.heli.spotY, this.player.y, clamp(dt * 1.75, 0, 1));
    this.heli.x = lerp(this.heli.x, this.heli.spotX - 95, clamp(dt * 1.4, 0, 1));
    this.heli.y = lerp(this.heli.y, this.heli.spotY - 125, clamp(dt * 1.4, 0, 1));

    if (dist(this.player.x, this.player.y, this.heli.spotX, this.heli.spotY) <= this.heli.spotRadius) {
      this.heli.illuminateTimer += dt;
      if (this.heli.illuminateTimer >= 2.6) {
        this.heli.illuminateTimer = 0;
        this.spawnPoliceCar('interceptor');
        this.spawnPoliceCar('patrol');
        this.sayRadio(`Helicóptero: ¡${this.config.playerName} iluminado! Refuerzos en camino.`);
      }
    } else {
      this.heli.illuminateTimer = Math.max(0, this.heli.illuminateTimer - dt * 0.8);
    }
  }

  private updateCivilians(dt: number): void {
    const desiredCivs = this.activeEvent === 'rush_hour' ? 22 : 10;
    this.spawnCivTimer -= dt;
    if (this.civilians.length < desiredCivs && this.spawnCivTimer <= 0) {
      this.spawnCivTimer = 0.8;
      this.spawnCivilianCar();
    }

    const p = this.player;
    const pRadius = VEHICLES[p.vehicleId].width * 0.52;
    const colors = ['#f8fafc', '#38bdf8', '#facc15', '#a855f7', '#22c55e', '#fb923c'];

    for (let i = this.civilians.length - 1; i >= 0; i--) {
      const c = this.civilians[i];
      c.x += Math.cos(c.angle) * c.speed * dt;
      c.y += Math.sin(c.angle) * c.speed * dt;

      if (c.x < 40 || c.x > WORLD_SIZE - 40 || c.y < 40 || c.y > WORLD_SIZE - 40) {
        c.angle = wrapAngle(c.angle + Math.PI);
        c.x = clamp(c.x, 45, WORLD_SIZE - 45);
        c.y = clamp(c.y, 45, WORLD_SIZE - 45);
      }

      for (const b of this.city.buildings) {
        const res = resolveCircleRect(c, c.radius, b);
        if (res.hit) {
          c.angle = wrapAngle(c.angle + Math.PI * 0.5);
        }
      }

      if (p.airTimer <= 0 && dist(c.x, c.y, p.x, p.y) < c.radius + pRadius) {
        this.damagePlayer(8);
        audio.playCrash(false);
        this.spawnBurst(c.x, c.y, colors[c.id % colors.length], 7, 120, true);
        this.civilians.splice(i, 1);
      }
    }
  }

  private spawnCivilianCar(): void {
    const horiz = this.rng() > 0.5;
    const roadX = this.city.roadVerticalX[Math.floor(this.rng() * this.city.roadVerticalX.length)];
    const roadY = this.city.roadHorizontalY[Math.floor(this.rng() * this.city.roadHorizontalY.length)];
    const x = horiz ? 100 + this.rng() * (WORLD_SIZE - 200) : roadX + (this.rng() > 0.5 ? 20 : -20);
    const y = horiz ? roadY + (this.rng() > 0.5 ? 20 : -20) : 100 + this.rng() * (WORLD_SIZE - 200);
    const angle = horiz ? (this.rng() > 0.5 ? 0 : Math.PI) : this.rng() > 0.5 ? Math.PI / 2 : -Math.PI / 2;

    if (dist(x, y, this.player.x, this.player.y) < 220) return;

    const colors = ['#e2e8f0', '#38bdf8', '#fbbf24', '#34d399', '#fb7185'];
    this.civilians.push({
      id: this.nextId++,
      x,
      y,
      vx: 0,
      vy: 0,
      angle,
      speed: 115 + this.rng() * 45,
      color: colors[Math.floor(this.rng() * colors.length)],
      radius: 13.5,
      hp: 30,
    });
  }

  private updatePropsAndExtraction(dt: number): void {
    const p = this.player;
    const spec = VEHICLES[p.vehicleId];
    const pRadius = spec.width * 0.52;

    // Barricades & spike strips
    for (let i = this.barricades.length - 1; i >= 0; i--) {
      const b = this.barricades[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.barricades.splice(i, 1);
        continue;
      }

      if (p.airTimer > 0) continue; // Jump cleanly over barricades & spikes!

      const hit =
        p.x + pRadius > b.x &&
        p.x - pRadius < b.x + b.w &&
        p.y + pRadius > b.y &&
        p.y - pRadius < b.y + b.h;

      if (hit) {
        if (b.isSpikeStrip) {
          p.spikeSlipTimer = 2.2;
          this.barricades.splice(i, 1);
          audio.playDriftScreech();
          this.spawnPopup(p.x, p.y - 24, '¡PINCHAZO!', '#ef4444', 1.0);
        } else {
          this.advanceContract('smash_barricade', 1);
          if (!spec.canSmashBarricades) {
            p.vx *= 0.45;
            p.vy *= 0.45;
            this.damagePlayer(14);
          } else {
            this.addLoot(50, true);
          }
          audio.playCrash(false);
          this.spawnBurst(b.x + b.w / 2, b.y + b.h / 2, '#ef4444', 10, 140, true);
          this.barricades.splice(i, 1);
        }
      }
    }

    // Oil puddles decay
    for (let i = this.oils.length - 1; i >= 0; i--) {
      this.oils[i].life -= dt;
      if (this.oils[i].life <= 0) this.oils.splice(i, 1);
    }

    // Loot bags
    while (this.loots.length < 18) {
      this.spawnLootBag(false);
    }
    for (let i = this.loots.length - 1; i >= 0; i--) {
      const bag = this.loots[i];
      if (dist(p.x, p.y, bag.x, bag.y) <= pRadius + 20) {
        this.addLoot(bag.value, true);
        if (bag.isPackage) {
          this.advanceContract('collect_package', 1);
        }
        audio.playLoot();
        hapticTap();
        this.spawnPopup(bag.x, bag.y - 16, `+$${bag.value * this.multiplier}`, '#4ade80', 1.0);
        this.loots.splice(i, 1);
      }
    }

    // Extraction Safe House Zone
    if (!this.extraction.active) {
      this.nextExtractTimer -= dt;
      if (this.nextExtractTimer <= 0) {
        this.spawnExtractionZone();
      }
    } else {
      this.extraction.timeRemaining -= dt;
      if (dist(p.x, p.y, this.extraction.x, this.extraction.y) <= this.extraction.radius) {
        this.extraction.holdProgress += dt;
        if (this.extraction.holdProgress >= 3.0) {
          audio.playExtractSuccess();
          hapticSuccess();
          this.finishRun(true, 'escaped');
          return;
        }
      } else {
        this.extraction.holdProgress = Math.max(0, this.extraction.holdProgress - dt * 1.4);
      }

      if (this.extraction.timeRemaining <= 0) {
        this.extraction.active = false;
        this.nextExtractTimer = 22;
        this.sayRadio(`Piso franco cerrado. ¡${this.config.playerName} sigue huyendo!`);
      }
    }
  }

  private spawnExtractionZone(): void {
    const roadX = this.city.roadVerticalX[Math.floor(this.rng() * this.city.roadVerticalX.length)];
    const roadY = this.city.roadHorizontalY[Math.floor(this.rng() * this.city.roadHorizontalY.length)];
    // Prefer an intersection not on top of the player
    let ex = roadX;
    let ey = roadY;
    if (dist(ex, ey, this.player.x, this.player.y) < 300) {
      ex = roadX < 1400 ? 2100 : 700;
      ey = roadY < 1400 ? 2100 : 700;
    }

    this.extraction = {
      active: true,
      x: ex,
      y: ey,
      radius: 58,
      timeRemaining: 20,
      holdProgress: 0,
    };
    this.sayRadio(`¡Piso franco verde abierto! Aguanta 3s dentro para asegurar el botín.`);
  }

  private spawnLootBag(isPackage: boolean): void {
    const horiz = this.rng() > 0.5;
    const roadX = this.city.roadVerticalX[Math.floor(this.rng() * this.city.roadVerticalX.length)];
    const roadY = this.city.roadHorizontalY[Math.floor(this.rng() * this.city.roadHorizontalY.length)];
    const x = horiz ? 120 + this.rng() * (WORLD_SIZE - 240) : roadX;
    const y = horiz ? roadY : 120 + this.rng() * (WORLD_SIZE - 240);

    this.loots.push({
      id: this.nextId++,
      x,
      y,
      value: isPackage ? 180 : 65,
      isPackage,
      bobPhase: this.rng() * Math.PI * 2,
    });
  }

  private addLoot(baseAmount: number, boostMultiplier: boolean): void {
    const eventMult = this.activeEvent === 'gold_rush' ? 3 : 1;
    const gain = Math.round(baseAmount * this.multiplier * eventMult);
    this.rawLoot += gain;

    if (boostMultiplier) {
      this.multiplierTimer = 5.5;
      if (this.multiplier === 1) this.multiplier = 2;
      else if (this.multiplier === 2) this.multiplier = 3;
      else if (this.multiplier === 3) this.multiplier = 5;
      this.maxMultiplier = Math.max(this.maxMultiplier, this.multiplier);
    }
  }

  private updateStars(): void {
    const score = this.rawLoot + this.policeWrecked * 160 + this.elapsed * 16;
    let newStars = 1;
    if (score > 4500) newStars = 5;
    else if (score > 2600) newStars = 4;
    else if (score > 1300) newStars = 3;
    else if (score > 450) newStars = 2;

    if (newStars > this.stars) {
      this.stars = newStars;
      this.sayRadio(`¡Nivel de búsqueda subido a ${newStars} ESTRELLAS tras ${this.config.playerName}!`);
      this.spawnPopup(this.player.x, this.player.y - 34, `★ ${newStars} ESTRELLAS ★`, '#facc15', 1.25);
    }
  }

  private damagePlayer(amount: number): void {
    const p = this.player;
    if (p.invulnTimer > 0 || amount <= 0) return;

    p.hp = Math.max(0, p.hp - amount);
    p.invulnTimer = 0.45;
    this.spawnPopup(p.x, p.y - 20, `-${amount}`, '#ef4444', 1.0);
    this.emitHud();

    if (p.hp <= 0) {
      audio.playExplosion();
      hapticCrash(true);
      this.finishRun(false, 'wrecked');
    }
  }

  private finishRun(escaped: boolean, bustReason: 'wrecked' | 'arrested' | 'escaped'): void {
    if (!this.running) return;
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    const finalLoot = escaped ? this.rawLoot : Math.round(this.rawLoot * 0.25);
    this.callbacks.onRunEnd({
      mode: this.config.mode,
      playerName: this.config.playerName,
      vehicleId: this.config.vehicleId,
      vehicleName: VEHICLES[this.config.vehicleId].name,
      escaped,
      bustReason,
      rawLoot: this.rawLoot,
      finalLoot,
      maxMultiplier: this.maxMultiplier,
      starsReached: this.stars,
      policeWrecked: this.policeWrecked,
      contractsDone: this.contractsDone,
      durationSec: Math.round(this.elapsed),
      seed: this.config.seed,
    });
  }

  private updateParticles(dt: number): void {
    for (let i = this.skids.length - 1; i >= 0; i--) {
      this.skids[i].alpha -= dt * 0.08;
      if (this.skids[i].alpha <= 0) this.skids.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.92;
      pt.vy *= 0.92;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pp = this.popups[i];
      pp.y += pp.vy * dt;
      pp.life -= dt;
      if (pp.life <= 0) this.popups.splice(i, 1);
    }
  }

  private spawnBurst(
    x: number,
    y: number,
    color: string,
    count: number,
    maxSpeed: number,
    outlined: boolean
  ): void {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 30 + Math.random() * maxSpeed;
      const life = 0.25 + Math.random() * 0.35;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        radius: 3 + Math.random() * 4,
        color,
        life,
        maxLife: life,
        outlined,
      });
    }
  }

  private spawnPopup(x: number, y: number, text: string, color: string, scale: number): void {
    this.popups.push({
      x,
      y,
      vy: -38,
      text,
      color,
      scale,
      life: 0.85,
      maxLife: 0.85,
    });
  }

  private addShake(duration: number, mag: number): void {
    this.shakeTimer = Math.max(this.shakeTimer, duration);
    this.shakeMag = Math.max(this.shakeMag, mag);
  }

  private emitHud(): void {
    const p = this.player;
    this.callbacks.onHudUpdate({
      hp: Math.ceil(p.hp),
      maxHp: Math.ceil(p.maxHp),
      rawLoot: this.rawLoot,
      multiplier: this.multiplier,
      stars: this.stars,
      policeWrecked: this.policeWrecked,
      gadgetId: this.config.gadgetId,
      gadgetCooldownRatio: clamp(p.gadgetCooldown / Math.max(0.1, p.gadgetMaxCooldown), 0, 1),
      gadgetActive: p.nitroTimer > 0,
      arrestProgress: clamp(this.arrestTimer / 3.0, 0, 1),
      extractProgress: clamp(this.extraction.holdProgress / 3.0, 0, 1),
      extractActive: this.extraction.active,
      extractTimeLeft: Math.max(0, Math.ceil(this.extraction.timeRemaining)),
      contract: { ...this.contract },
      radioText: this.radioText,
      radioTimer: this.radioTimer,
      activeEvent: this.activeEvent,
      eventTimeLeft: Math.max(0, Math.ceil(this.eventTimer)),
      timeOfDay: this.timeOfDay,
      isRain: this.isRain,
    });
  }

  // --- Main Render ---
  private render(): void {
    const ctx = this.ctx;
    const shakeX = this.shakeTimer > 0 ? (Math.random() - 0.5) * 2 * this.shakeMag : 0;
    const shakeY = this.shakeTimer > 0 ? (Math.random() - 0.5) * 2 * this.shakeMag : 0;
    const cx = this.camX + shakeX;
    const cy = this.camY + shakeY;

    ctx.fillStyle = '#334155';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    ctx.save();
    ctx.translate(this.viewW / 2 - cx, this.viewH / 2 - cy);

    // 1. Road floor
    drawCityBase(ctx, this.city, cx, cy, this.viewW, this.viewH, this.isRain);

    // 2. Tire skid marks
    ctx.strokeStyle = 'rgba(15, 18, 30, 0.7)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (const sk of this.skids) {
      ctx.globalAlpha = clamp(sk.alpha, 0, 0.65);
      ctx.beginPath();
      ctx.moveTo(sk.x1, sk.y1);
      ctx.lineTo(sk.x2, sk.y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    // 3. Ramps, gas stations, barricades, oil puddles, extraction & loot bags
    drawRampsAndGasStations(ctx, this.city.ramps, this.city.gasStations, cx, cy, this.viewW, this.viewH);
    drawBarricadesAndProps(ctx, this.barricades, this.oils, this.loots, this.extraction, this.elapsed);

    // 4. Civilians & Police
    for (const c of this.civilians) drawCivilianCar(ctx, c);
    for (const cop of this.police) drawPoliceVehicle(ctx, cop, this.elapsed);

    // 5. Player Car (airborne arc scale)
    const airNorm = this.player.airTimer > 0 ? Math.sin((this.player.airTimer / 0.68) * Math.PI) : 0;
    const invulnFlash =
      this.player.invulnTimer > 0 && Math.floor(this.player.invulnTimer * 18) % 2 === 0;
    drawPlayerVehicle(ctx, {
      x: this.player.x,
      y: this.player.y,
      angle: this.player.angle,
      vehicleId: this.player.vehicleId,
      tuning: this.config.tuning,
      steerInput: this.getSteerInput(),
      airFactor: airNorm,
      nitroActive: this.player.nitroTimer > 0,
      invulnFlash,
      time: this.elapsed,
    });

    // 6. 2.5D Buildings (roofs overlap ground vehicles realistically!)
    draw25DBuildings(ctx, this.city.buildings, cx, cy, this.viewW, this.viewH);

    // 7. Particles & Helicopter
    for (const pt of this.particles) {
      ctx.save();
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
      ctx.fill();
      if (pt.outlined) {
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
      ctx.restore();
    }
    drawHelicopter(ctx, this.heli);

    // 8. Floating popups
    for (const pp of this.popups) {
      ctx.save();
      ctx.globalAlpha = clamp(pp.life / pp.maxLife, 0, 1);
      ctx.font = `900 ${Math.round(15 * pp.scale)}px 'Arial Rounded MT Bold', ui-rounded, system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 4;
      ctx.strokeText(pp.text, pp.x, pp.y);
      ctx.fillStyle = pp.color;
      ctx.fillText(pp.text, pp.x, pp.y);
      ctx.restore();
    }

    ctx.restore();

    // 9. Night lighting, siren washes, helicopter spotlight, & rain
    drawAtmosphereAndLighting(
      ctx,
      this.viewW,
      this.viewH,
      cx,
      cy,
      this.timeOfDay,
      this.isRain,
      this.city,
      this.player,
      this.police,
      this.heli,
      this.elapsed
    );

    // 10. Extraction edge directional arrow indicator when active & off-screen
    if (this.extraction.active) {
      const sx = this.extraction.x - cx + this.viewW / 2;
      const sy = this.extraction.y - cy + this.viewH / 2;
      if (sx < 24 || sx > this.viewW - 24 || sy < 90 || sy > this.viewH - 100) {
        const ang = Math.atan2(sy - this.viewH / 2, sx - this.viewW / 2);
        const edgeDist = Math.min(this.viewW * 0.41, this.viewH * 0.34);
        const ax = this.viewW / 2 + Math.cos(ang) * edgeDist;
        const ay = this.viewH / 2 + Math.sin(ang) * edgeDist;

        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(ang);
        ctx.fillStyle = '#22c55e';
        ctx.strokeStyle = OUTLINE;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(16, 0);
        ctx.lineTo(-10, -11);
        ctx.lineTo(-5, 0);
        ctx.lineTo(-10, 11);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }
}
