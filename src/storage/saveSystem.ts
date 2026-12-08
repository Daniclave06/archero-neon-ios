import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import type { SaveData, UpgradeKey, VehicleId } from '../data/types';
import { VEHICLES } from '../data/vehicles';

const SAVE_KEY = 'fuga_extrema_save_v1';
const memoryFallback = new Map<string, string>();

function defaultUpgrades(): Record<UpgradeKey, number> {
  return { speed: 0, armor: 0, drift: 0, nitro: 0 };
}

export function createDefaultSaveData(): SaveData {
  return {
    nickname: 'BANDIDO',
    plate: 'DVS-01',
    bankCash: 250,
    selectedVehicle: 'urban_coupe',
    unlockedVehicles: ['urban_coupe'],
    selectedGadget: 'nitro',
    unlockedGadgets: ['nitro'],
    upgrades: {
      urban_coupe: defaultUpgrades(),
      sport_moto: defaultUpgrades(),
      armored_suv: defaultUpgrades(),
      drift_supercar: defaultUpgrades(),
    },
    tuning: {
      urban_coupe: { paint: VEHICLES.urban_coupe.defaultColor, rims: 'classic', spoiler: 'none' },
      sport_moto: { paint: VEHICLES.sport_moto.defaultColor, rims: 'sport', spoiler: 'none' },
      armored_suv: { paint: VEHICLES.armored_suv.defaultColor, rims: 'classic', spoiler: 'none' },
      drift_supercar: { paint: VEHICLES.drift_supercar.defaultColor, rims: 'gold', spoiler: 'gt' },
    },
    bestLoot: 0,
    bestStars: 0,
    totalEscapes: 0,
    totalWrecks: 0,
    dailyRecord: null,
    muted: false,
  };
}

function isNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export async function loadSaveData(): Promise<SaveData> {
  const defaults = createDefaultSaveData();
  let raw: string | null = null;

  if (isNative()) {
    try {
      const res = await Preferences.get({ key: SAVE_KEY });
      raw = res.value ?? null;
    } catch {
      raw = null;
    }
  }

  if (!raw) {
    try {
      raw = window.localStorage.getItem(SAVE_KEY);
    } catch {
      raw = memoryFallback.get(SAVE_KEY) ?? null;
    }
  }

  if (!raw) return defaults;

  try {
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const vehicleIds: VehicleId[] = ['urban_coupe', 'sport_moto', 'armored_suv', 'drift_supercar'];
    const upgrades = { ...defaults.upgrades };
    const tuning = { ...defaults.tuning };

    for (const vid of vehicleIds) {
      if (parsed.upgrades?.[vid]) {
        upgrades[vid] = { ...defaults.upgrades[vid], ...parsed.upgrades[vid] };
      }
      if (parsed.tuning?.[vid]) {
        tuning[vid] = { ...defaults.tuning[vid], ...parsed.tuning[vid] };
      }
    }

    return {
      ...defaults,
      ...parsed,
      unlockedVehicles:
        Array.isArray(parsed.unlockedVehicles) && parsed.unlockedVehicles.length > 0
          ? parsed.unlockedVehicles
          : defaults.unlockedVehicles,
      unlockedGadgets:
        Array.isArray(parsed.unlockedGadgets) && parsed.unlockedGadgets.length > 0
          ? parsed.unlockedGadgets
          : defaults.unlockedGadgets,
      upgrades,
      tuning,
    };
  } catch {
    return defaults;
  }
}

export async function persistSaveData(data: SaveData): Promise<void> {
  const serialized = JSON.stringify(data);
  memoryFallback.set(SAVE_KEY, serialized);

  try {
    window.localStorage.setItem(SAVE_KEY, serialized);
  } catch {
    // Ignore Safari private browsing quota errors
  }

  if (isNative()) {
    try {
      await Preferences.set({ key: SAVE_KEY, value: serialized });
    } catch {
      // Ignore native bridge error
    }
  }
}
