export type WeaponId = 'pulse_rifle' | 'tactical_shotgun' | 'railgun' | 'plasma_disc';

export type TalentId =
  | 'max_hp'
  | 'base_damage'
  | 'attack_speed'
  | 'crit_chance'
  | 'extra_gold';

export type RogueliteSkillId =
  | 'front_arrow'
  | 'diagonal_arrows'
  | 'wall_bounce'
  | 'piercing_shot'
  | 'ricochet'
  | 'attack_speed'
  | 'damage_boost'
  | 'crit_boost'
  | 'orbital_shield'
  | 'lifesteal'
  | 'instant_heal';

export type EnemyType =
  | 'chaser'
  | 'shooter'
  | 'shotgunner'
  | 'sniper'
  | 'kamikaze'
  | 'miniboss'
  | 'boss';

export interface WorldPalette {
  bg: string;
  floor: string;
  floorAlt: string;
  grid: string;
  wallTop: string;
  wallFront: string;
  pillarTop: string;
  pillarFront: string;
  spikeFill: string;
  spikeStroke: string;
  accent: string;
  accentDark: string;
  doorClosed: string;
  doorOpen: string;
}

export interface WorldConfig {
  id: number;
  name: string;
  subtitle: string;
  description: string;
  unlockCost: number;
  difficultyScale: number;
  goldMultiplier: number;
  xpMultiplier: number;
  palette: WorldPalette;
  miniBossName: string;
  bossName: string;
}

export interface WeaponConfig {
  id: WeaponId;
  name: string;
  description: string;
  unlockCost: number;
  baseUpgradeCost: number;
  maxLevel: number;
  baseDamage: number;
  damagePerLevel: number;
  fireRate: number; // shots per second
  fireRatePerLevel: number;
  projectileSpeed: number;
  projectileRadius: number;
  range: number;
  pellets: number;
  spreadAngle: number; // radians
  pierce: number;
  wallBounce: number;
  boomerang: boolean;
  critChanceBonus: number;
  color: string;
}

export interface TalentConfig {
  id: TalentId;
  name: string;
  description: string;
  icon: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  effectPerLevel: number;
  unit: string;
  color: string;
}

export type SkillRarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface RogueliteSkillConfig {
  id: RogueliteSkillId;
  name: string;
  description: string;
  icon: string;
  color: string;
  rarity: SkillRarity;
  maxStacks: number;
}

export type ObstacleKind = 'wall' | 'pillar' | 'spikes';

export interface Obstacle {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: ObstacleKind;
}

export interface ActiveRunState {
  worldId: number;
  roomIndex: number; // 1..10
  playerHp: number;
  playerMaxHp: number;
  level: number;
  xp: number;
  xpToNext: number;
  runCoins: number;
  kills: number;
  weaponId: WeaponId;
  skills: Partial<Record<RogueliteSkillId, number>>;
  savedAt: number;
}

export interface MetaProgress {
  coins: number;
  unlockedWorlds: number[]; // world IDs 1..5
  bestRoomByWorld: Record<number, number>; // worldId -> 0..10
  clearedWorlds: number[];
  selectedWorld: number;
  selectedWeapon: WeaponId;
  unlockedWeapons: WeaponId[];
  weaponLevels: Record<WeaponId, number>;
  talentLevels: Record<TalentId, number>;
  muted: boolean;
}
