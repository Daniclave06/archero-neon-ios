import type { RimStyle, SpoilerStyle, UpgradeKey, VehicleConfig, VehicleId } from './types';

export const PAINT_COLORS = [
  { id: '#ef4444', name: 'Rojo Furia' },
  { id: '#3b82f6', name: 'Azul Turbo' },
  { id: '#facc15', name: 'Amarillo Taxi' },
  { id: '#22c55e', name: 'Verde Calle' },
  { id: '#f97316', name: 'Naranja GT' },
  { id: '#a855f7', name: 'Morado Club' },
  { id: '#f8fafc', name: 'Blanco Perla' },
  { id: '#334155', name: 'Gris Grafito' },
];

export const RIM_STYLES: Array<{ id: RimStyle; name: string }> = [
  { id: 'classic', name: 'Acero' },
  { id: 'sport', name: 'Sport 5P' },
  { id: 'gold', name: 'Doradas' },
  { id: 'turbo', name: 'Turbo' },
];

export const SPOILER_STYLES: Array<{ id: SpoilerStyle; name: string }> = [
  { id: 'none', name: 'Sin Alerón' },
  { id: 'street', name: 'Calle' },
  { id: 'gt', name: 'GT Alto' },
  { id: 'twin', name: 'Doble Ala' },
];

export const VEHICLES: Record<VehicleId, VehicleConfig> = {
  urban_coupe: {
    id: 'urban_coupe',
    name: 'Coupé Urbano',
    subtitle: 'Equilibrado · Drift Fácil',
    description: 'Compacto ágil ideal para derrapar en esquinas y escapar entre callejones.',
    unlockCost: 0,
    baseSpeed: 295,
    baseHp: 110,
    baseHandling: 3.7,
    driftGrip: 4.5,
    mass: 1.0,
    width: 24,
    length: 44,
    canSmashBarricades: false,
    isMoto: false,
    defaultColor: '#ef4444',
  },
  sport_moto: {
    id: 'sport_moto',
    name: 'Moto Deportiva',
    subtitle: 'Ultra Estrecha · Muy Rápida',
    description: 'Cabe por cualquier callejón estrecho donde los furgones SWAT no pasan. Poca resistencia.',
    unlockCost: 1800,
    baseSpeed: 345,
    baseHp: 68,
    baseHandling: 4.4,
    driftGrip: 5.2,
    mass: 0.6,
    width: 14,
    length: 32,
    canSmashBarricades: false,
    isMoto: true,
    defaultColor: '#f97316',
  },
  armored_suv: {
    id: 'armored_suv',
    name: 'Todoterreno Blindado',
    subtitle: 'Ariete · Rompe Barricadas',
    description: 'Más lento, pero destruye barricadas al pasar y empuja patrullas sin perder velocidad.',
    unlockCost: 3400,
    baseSpeed: 268,
    baseHp: 210,
    baseHandling: 3.1,
    driftGrip: 5.6,
    mass: 2.4,
    width: 29,
    length: 50,
    canSmashBarricades: true,
    isMoto: false,
    defaultColor: '#334155',
  },
  drift_supercar: {
    id: 'drift_supercar',
    name: 'Superdeportivo Drift',
    subtitle: 'Velocidad Máxima · Drift Largo',
    description: 'Máquina de precisión con derrapes eternos para multiplicar el botín al máximo.',
    unlockCost: 6000,
    baseSpeed: 365,
    baseHp: 120,
    baseHandling: 4.1,
    driftGrip: 3.2,
    mass: 1.15,
    width: 25,
    length: 46,
    canSmashBarricades: false,
    isMoto: false,
    defaultColor: '#facc15',
  },
};

export const VEHICLE_LIST: VehicleConfig[] = [
  VEHICLES.urban_coupe,
  VEHICLES.sport_moto,
  VEHICLES.armored_suv,
  VEHICLES.drift_supercar,
];

export const UPGRADE_LABELS: Record<UpgradeKey, { name: string; unit: string; max: number }> = {
  speed: { name: 'Velocidad', unit: '+14 km/h', max: 5 },
  armor: { name: 'Blindaje', unit: '+22 HP', max: 5 },
  drift: { name: 'Derrape', unit: '+Agilidad', max: 5 },
  nitro: { name: 'Nitro', unit: '-10% Recarga', max: 5 },
};

export function getUpgradeCost(level: number): number {
  return Math.round(350 * Math.pow(1.55, level));
}

export function getVehicleComputedStats(
  id: VehicleId,
  levels: Record<UpgradeKey, number>
): {
  maxSpeed: number;
  maxHp: number;
  turnRate: number;
  driftGrip: number;
  cooldownFactor: number;
} {
  const v = VEHICLES[id];
  return {
    maxSpeed: v.baseSpeed + (levels.speed ?? 0) * 16,
    maxHp: v.baseHp + (levels.armor ?? 0) * 24,
    turnRate: v.baseHandling + (levels.drift ?? 0) * 0.22,
    driftGrip: Math.max(2.4, v.driftGrip - (levels.drift ?? 0) * 0.16),
    cooldownFactor: Math.max(0.5, 1 - (levels.nitro ?? 0) * 0.1),
  };
}
