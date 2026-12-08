export function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createSeededRng(seedStr: string): () => number {
  let a = hashString(seedStr) || 123456789;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getDailyVehicleId(dateKey: string): 'urban_coupe' | 'sport_moto' | 'armored_suv' | 'drift_supercar' {
  const list: Array<'urban_coupe' | 'sport_moto' | 'armored_suv' | 'drift_supercar'> = [
    'urban_coupe',
    'sport_moto',
    'armored_suv',
    'drift_supercar',
  ];
  const idx = hashString(`daily-car-${dateKey}`) % list.length;
  return list[idx];
}
