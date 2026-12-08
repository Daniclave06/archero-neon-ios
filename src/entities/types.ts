import type { PoliceType, VehicleId } from '../data/types';

export const WORLD_SIZE = 2800;

export interface Building {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  height: number; // 2.5D roof offset height
  roofColor: string;
  wallColor: string;
  hasHelipad?: boolean;
}

export interface GasStation {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  exploded: boolean;
  respawnTimer: number;
}

export interface Ramp {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number; // launch direction
}

export interface Streetlamp {
  x: number;
  y: number;
}

export interface CityMap {
  seed: string;
  buildings: Building[];
  gasStations: GasStation[];
  ramps: Ramp[];
  streetlamps: Streetlamp[];
  roadHorizontalY: number[];
  roadVerticalX: number[];
  highwayY: number[];
  highwayX: number[];
  spawnX: number;
  spawnY: number;
}

export interface PlayerCar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  speed: number;
  hp: number;
  maxHp: number;
  vehicleId: VehicleId;
  airTimer: number; // > 0 when jumping off a ramp
  spikeSlipTimer: number;
  nitroTimer: number;
  gadgetCooldown: number;
  gadgetMaxCooldown: number;
  invulnTimer: number;
  driftTimeAccum: number;
  isDrifting: boolean;
}

export interface PoliceCar {
  id: number;
  type: PoliceType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  hp: number;
  maxHp: number;
  speed: number;
  radius: number;
  width: number;
  length: number;
  mass: number;
  empTimer: number; // > 0 disabled by EMP
  oilTimer: number; // > 0 spinning out from oil slick
  pitCooldown: number;
  stuckTimer: number;
}

export interface CivilianCar {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  speed: number;
  color: string;
  radius: number;
  hp: number;
}

export interface Helicopter {
  active: boolean;
  x: number;
  y: number;
  spotX: number;
  spotY: number;
  spotRadius: number;
  illuminateTimer: number;
  rotorAngle: number;
}

export interface Barricade {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  isSpikeStrip: boolean;
  hp: number;
  life: number;
}

export interface OilPuddle {
  x: number;
  y: number;
  radius: number;
  life: number;
}

export interface LootBag {
  id: number;
  x: number;
  y: number;
  value: number;
  isPackage: boolean; // contract special package
  bobPhase: number;
}

export interface ExtractionZone {
  active: boolean;
  x: number;
  y: number;
  radius: number;
  timeRemaining: number;
  holdProgress: number; // 0..3 seconds inside
}

export interface SkidMark {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  alpha: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  life: number;
  maxLife: number;
  outlined: boolean;
}

export interface FloatingPopup {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}
