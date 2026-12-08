import type { EnemyType, Obstacle } from '../data/types';

export const ARENA_WIDTH = 450;
export const ARENA_HEIGHT = 800;
export const WALL_THICKNESS = 18;
export const DOOR_WIDTH = 88;

export interface PlayerEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  aimAngle: number;
  fireCooldown: number;
  invulnTimer: number;
  spikeCooldown: number;
  orbitAngle: number;
  orbitHitTimers: Map<number, number>;
  walkPhase: number;
  isMoving: boolean;
  recoilTimer: number;
  muzzleFlashTimer: number;
}

export type SniperPhase = 'idle' | 'aiming' | 'locked' | 'cooldown';
export type BossPattern = 'idle' | 'fan' | 'ring' | 'dash_charge' | 'dashing';

export interface EnemyEntity {
  id: number;
  type: EnemyType;
  name?: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  contactDamage: number;
  bulletDamage: number;
  attackTimer: number;
  hitFlash: number;
  walkPhase: number;
  // Sniper state
  sniperPhase: SniperPhase;
  sniperTimer: number;
  sniperTargetX: number;
  sniperTargetY: number;
  // Kamikaze state
  fuseTimer: number;
  fusing: boolean;
  // Boss / Mini-boss pattern state
  bossPattern: BossPattern;
  patternTimer: number;
  patternCycle: number;
  dashDirX: number;
  dashDirY: number;
}

export interface ProjectileEntity {
  id: number;
  fromPlayer: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  isCrit: boolean;
  color: string;
  distanceTraveled: number;
  maxRange: number;
  pierceLeft: number;
  wallBounceLeft: number;
  ricochetLeft: number;
  hitEnemyIds: Set<number>;
  boomerang: boolean;
  returning: boolean;
  trail: Array<{ x: number; y: number }>;
}

export interface PickupEntity {
  id: number;
  kind: 'coin' | 'xp';
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  magnetized: boolean;
}

export interface ParticleEntity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

export interface FloatingTextEntity {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface EnemySpawnSpec {
  type: EnemyType;
  x: number;
  y: number;
}

export interface RoomPlan {
  worldId: number;
  roomIndex: number;
  isWaveRoom: boolean;
  isMiniBoss: boolean;
  isBoss: boolean;
  obstacles: Obstacle[];
  waves: EnemySpawnSpec[][];
}
