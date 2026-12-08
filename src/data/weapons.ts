import type { WeaponConfig, WeaponId } from './types';

export const WEAPONS: Record<WeaponId, WeaponConfig> = {
  pulse_rifle: {
    id: 'pulse_rifle',
    name: 'Rifle de Pulso',
    description: 'Equilibrado y fiable. Alta cadencia de ráfagas de plasma azul.',
    unlockCost: 0,
    baseUpgradeCost: 60,
    maxLevel: 15,
    baseDamage: 24,
    damagePerLevel: 6,
    fireRate: 2.7,
    fireRatePerLevel: 0.14,
    projectileSpeed: 640,
    projectileRadius: 5,
    range: 700,
    pellets: 1,
    spreadAngle: 0,
    pierce: 0,
    wallBounce: 0,
    boomerang: false,
    critChanceBonus: 0,
    color: '#00f0ff',
  },
  tactical_shotgun: {
    id: 'tactical_shotgun',
    name: 'Escopeta Táctica',
    description: '5 perdigones en cono. Daño devastador a corta distancia.',
    unlockCost: 350,
    baseUpgradeCost: 85,
    maxLevel: 15,
    baseDamage: 14,
    damagePerLevel: 3.5,
    fireRate: 1.55,
    fireRatePerLevel: 0.09,
    projectileSpeed: 560,
    projectileRadius: 4.5,
    range: 330,
    pellets: 5,
    spreadAngle: 0.56,
    pierce: 0,
    wallBounce: 0,
    boomerang: false,
    critChanceBonus: 0.04,
    color: '#ff7b29',
  },
  railgun: {
    id: 'railgun',
    name: 'Railgun',
    description: 'Disparo lento de hipervelocidad que atraviesa enemigos con alto crítico.',
    unlockCost: 750,
    baseUpgradeCost: 110,
    maxLevel: 15,
    baseDamage: 62,
    damagePerLevel: 15,
    fireRate: 0.95,
    fireRatePerLevel: 0.06,
    projectileSpeed: 980,
    projectileRadius: 6,
    range: 920,
    pellets: 1,
    spreadAngle: 0,
    pierce: 99,
    wallBounce: 0,
    boomerang: false,
    critChanceBonus: 0.25,
    color: '#e879f9',
  },
  plasma_disc: {
    id: 'plasma_disc',
    name: 'Disco Plasma',
    description: 'Rebota en paredes y vuelve hacia ti, dañando a la ida y a la vuelta.',
    unlockCost: 1200,
    baseUpgradeCost: 130,
    maxLevel: 15,
    baseDamage: 32,
    damagePerLevel: 8,
    fireRate: 1.45,
    fireRatePerLevel: 0.09,
    projectileSpeed: 520,
    projectileRadius: 9,
    range: 460,
    pellets: 1,
    spreadAngle: 0,
    pierce: 99,
    wallBounce: 2,
    boomerang: true,
    critChanceBonus: 0.08,
    color: '#39ff14',
  },
};

export const WEAPON_LIST: WeaponConfig[] = [
  WEAPONS.pulse_rifle,
  WEAPONS.tactical_shotgun,
  WEAPONS.railgun,
  WEAPONS.plasma_disc,
];

export function getWeaponDamage(id: WeaponId, level: number): number {
  const w = WEAPONS[id];
  return Math.round(w.baseDamage + (level - 1) * w.damagePerLevel);
}

export function getWeaponFireRate(id: WeaponId, level: number): number {
  const w = WEAPONS[id];
  return Number((w.fireRate + (level - 1) * w.fireRatePerLevel).toFixed(2));
}

export function getWeaponUpgradeCost(id: WeaponId, currentLevel: number): number {
  const w = WEAPONS[id];
  return Math.round(w.baseUpgradeCost * Math.pow(1.38, currentLevel - 1));
}
