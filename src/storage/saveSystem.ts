import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import type { ActiveRunState, MetaProgress } from '../data/types';

const META_KEY = 'neon_archero_meta_v1';
const RUN_KEY = 'neon_archero_active_run_v1';

// In-memory fallback if both native Preferences and Safari localStorage are restricted
const memoryStore = new Map<string, string>();

export function createDefaultMetaProgress(): MetaProgress {
  return {
    coins: 0,
    unlockedWorlds: [1],
    bestRoomByWorld: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    clearedWorlds: [],
    selectedWorld: 1,
    selectedWeapon: 'pulse_rifle',
    unlockedWeapons: ['pulse_rifle'],
    weaponLevels: {
      pulse_rifle: 1,
      tactical_shotgun: 1,
      railgun: 1,
      plasma_disc: 1,
    },
    talentLevels: {
      max_hp: 0,
      base_damage: 0,
      attack_speed: 0,
      crit_chance: 0,
      extra_gold: 0,
    },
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

async function setItem(key: string, value: string): Promise<void> {
  memoryStore.set(key, value);

  if (isNative()) {
    try {
      await Preferences.set({ key, value });
    } catch {
      // Fallback to localStorage below
    }
  }

  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore quota / Safari private mode errors
  }
}

async function getItem(key: string): Promise<string | null> {
  if (isNative()) {
    try {
      const res = await Preferences.get({ key });
      if (res.value !== null && res.value !== undefined) {
        return res.value;
      }
    } catch {
      // Fallback to localStorage below
    }
  }

  try {
    const val = window.localStorage.getItem(key);
    if (val !== null) return val;
  } catch {
    // Fallback to memoryStore
  }

  return memoryStore.get(key) ?? null;
}

async function removeItem(key: string): Promise<void> {
  memoryStore.delete(key);

  if (isNative()) {
    try {
      await Preferences.remove({ key });
    } catch {
      // Fallback to localStorage below
    }
  }

  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore
  }
}

export async function loadMetaProgress(): Promise<MetaProgress> {
  const defaults = createDefaultMetaProgress();
  const raw = await getItem(META_KEY);
  if (!raw) return defaults;

  try {
    const parsed = JSON.parse(raw) as Partial<MetaProgress>;
    return {
      ...defaults,
      ...parsed,
      unlockedWorlds: Array.isArray(parsed.unlockedWorlds) && parsed.unlockedWorlds.length > 0
        ? parsed.unlockedWorlds
        : defaults.unlockedWorlds,
      bestRoomByWorld: { ...defaults.bestRoomByWorld, ...(parsed.bestRoomByWorld ?? {}) },
      clearedWorlds: Array.isArray(parsed.clearedWorlds) ? parsed.clearedWorlds : [],
      unlockedWeapons: Array.isArray(parsed.unlockedWeapons) && parsed.unlockedWeapons.length > 0
        ? parsed.unlockedWeapons
        : defaults.unlockedWeapons,
      weaponLevels: { ...defaults.weaponLevels, ...(parsed.weaponLevels ?? {}) },
      talentLevels: { ...defaults.talentLevels, ...(parsed.talentLevels ?? {}) },
    };
  } catch {
    return defaults;
  }
}

export async function saveMetaProgress(meta: MetaProgress): Promise<void> {
  await setItem(META_KEY, JSON.stringify(meta));
}

export async function loadActiveRun(): Promise<ActiveRunState | null> {
  const raw = await getItem(RUN_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as ActiveRunState;
    if (
      typeof parsed.worldId === 'number' &&
      typeof parsed.roomIndex === 'number' &&
      parsed.roomIndex >= 1 &&
      parsed.roomIndex <= 10 &&
      parsed.playerHp > 0
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export async function saveActiveRun(run: ActiveRunState): Promise<void> {
  await setItem(RUN_KEY, JSON.stringify(run));
}

export async function clearActiveRun(): Promise<void> {
  await removeItem(RUN_KEY);
}
