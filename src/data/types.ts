export type VehicleId = 'urban_coupe' | 'sport_moto' | 'armored_suv' | 'drift_supercar';
export type GadgetId = 'nitro' | 'oil_slick' | 'emp_pulse';
export type RimStyle = 'classic' | 'sport' | 'gold' | 'turbo';
export type SpoilerStyle = 'none' | 'street' | 'gt' | 'twin';
export type UpgradeKey = 'speed' | 'armor' | 'drift' | 'nitro';

export type GameMode = 'free' | 'daily' | 'tournament';
export type TimeOfDay = 'day' | 'sunset' | 'night';
export type RandomEventType = 'rush_hour' | 'gold_rush' | 'furious_cops' | 'infinite_turbo';

export type PoliceType = 'patrol' | 'interceptor' | 'swat' | 'military';

export interface VehicleConfig {
  id: VehicleId;
  name: string;
  subtitle: string;
  description: string;
  unlockCost: number;
  baseSpeed: number;
  baseHp: number;
  baseHandling: number; // turn rate rad/s
  driftGrip: number; // lower = wider slide
  mass: number;
  width: number; // half-width or full width in world px
  length: number;
  canSmashBarricades: boolean;
  isMoto: boolean;
  defaultColor: string;
}

export interface GadgetConfig {
  id: GadgetId;
  name: string;
  description: string;
  unlockCost: number;
  cooldown: number;
  duration: number;
  color: string;
}

export interface VehicleTuning {
  paint: string;
  rims: RimStyle;
  spoiler: SpoilerStyle;
}

export interface DailyRecord {
  dateKey: string; // YYYY-MM-DD
  bestLoot: number;
  bestStars: number;
  escaped: boolean;
  attempts: number;
}

export interface SaveData {
  nickname: string;
  plate: string;
  bankCash: number;
  selectedVehicle: VehicleId;
  unlockedVehicles: VehicleId[];
  selectedGadget: GadgetId;
  unlockedGadgets: GadgetId[];
  upgrades: Record<VehicleId, Record<UpgradeKey, number>>;
  tuning: Record<VehicleId, VehicleTuning>;
  bestLoot: number;
  bestStars: number;
  totalEscapes: number;
  totalWrecks: number;
  dailyRecord: DailyRecord | null;
  muted: boolean;
}

export interface TournamentConfig {
  players: string[];
  currentIndex: number;
  seed: string;
  vehicleId: VehicleId;
  gadgetId: GadgetId;
  results: TournamentPlayerResult[];
}

export interface TournamentPlayerResult {
  playerName: string;
  lootBanked: number;
  escaped: boolean;
  starsReached: number;
  policeWrecked: number;
}

export interface RunResult {
  mode: GameMode;
  playerName: string;
  vehicleId: VehicleId;
  vehicleName: string;
  escaped: boolean;
  bustReason: 'wrecked' | 'arrested' | 'escaped';
  rawLoot: number;
  finalLoot: number;
  maxMultiplier: number;
  starsReached: number;
  policeWrecked: number;
  contractsDone: number;
  durationSec: number;
  seed: string;
}
