import { createSeededRng } from '../engine/prng';
import {
  WORLD_SIZE,
  type Building,
  type CityMap,
  type GasStation,
  type Ramp,
  type Streetlamp,
} from '../entities/types';

const ROOF_PALETTES = [
  { roof: '#e2e8f0', wall: '#94a3b8' },
  { roof: '#f59e0b', wall: '#b45309' },
  { roof: '#38bdf8', wall: '#0369a1' },
  { roof: '#fb7185', wall: '#be123c' },
  { roof: '#34d399', wall: '#047857' },
  { roof: '#cbd5e1', wall: '#64748b' },
];

export function generateCityMap(seed: string): CityMap {
  const rng = createSeededRng(seed);

  // Grid lines defining roads (700px wide major avenues, 350px urban streets)
  const highwayX = [700, 1400, 2100];
  const highwayY = [700, 1400, 2100];
  const roadVerticalX = [350, 700, 1050, 1400, 1750, 2100, 2450];
  const roadHorizontalY = [350, 700, 1050, 1400, 1750, 2100, 2450];

  const buildings: Building[] = [];
  const gasStations: GasStation[] = [];
  const ramps: Ramp[] = [];
  const streetlamps: Streetlamp[] = [];

  let nextId = 1;

  // Build 8x8 grid of city blocks between roads
  const edgesX = [40, ...roadVerticalX, WORLD_SIZE - 40];
  const edgesY = [40, ...roadHorizontalY, WORLD_SIZE - 40];

  for (let row = 0; row < edgesY.length - 1; row++) {
    for (let col = 0; col < edgesX.length - 1; col++) {
      const roadWLeft = highwayX.includes(edgesX[col]) ? 78 : 52;
      const roadWRight = highwayX.includes(edgesX[col + 1]) ? 78 : 52;
      const roadHTop = highwayY.includes(edgesY[row]) ? 78 : 52;
      const roadHBot = highwayY.includes(edgesY[row + 1]) ? 78 : 52;

      const bx = edgesX[col] + (col === 0 ? 16 : roadWLeft);
      const by = edgesY[row] + (row === 0 ? 16 : roadHTop);
      const bw = edgesX[col + 1] - (col === edgesX.length - 2 ? 16 : roadWRight) - bx;
      const bh = edgesY[row + 1] - (row === edgesY.length - 2 ? 16 : roadHBot) - by;

      if (bw < 110 || bh < 110) continue;

      // Streetlamps along corners
      streetlamps.push({ x: bx - 10, y: by - 10 });
      if ((row + col) % 2 === 0) {
        streetlamps.push({ x: bx + bw + 10, y: by + bh + 10 });
      }

      const roll = rng();

      // Leave center spawn block open plaza!
      if ((row === 3 || row === 4) && (col === 3 || col === 4)) {
        if (row === 3 && col === 3) {
          ramps.push({
            id: nextId++,
            x: bx + bw * 0.5 - 24,
            y: by + bh * 0.5 - 32,
            w: 48,
            h: 64,
            angle: -Math.PI / 2,
          });
        }
        continue;
      }

      // Gas stations in ~12% of blocks
      if (roll < 0.13) {
        gasStations.push({
          id: nextId++,
          x: bx + bw * 0.5 - 48,
          y: by + bh * 0.5 - 34,
          w: 96,
          h: 68,
          exploded: false,
          respawnTimer: 0,
        });
        continue;
      }

      // Open park/plaza with jump ramp in ~14% of blocks
      if (roll < 0.27) {
        const horiz = rng() > 0.5;
        ramps.push({
          id: nextId++,
          x: bx + bw * 0.5 - (horiz ? 32 : 24),
          y: by + bh * 0.5 - (horiz ? 24 : 32),
          w: horiz ? 64 : 48,
          h: horiz ? 48 : 64,
          angle: horiz ? (rng() > 0.5 ? 0 : Math.PI) : rng() > 0.5 ? -Math.PI / 2 : Math.PI / 2,
        });
        continue;
      }

      // Split block with a narrow alleyway (~42px wide) so bikes/coupes slip through while SWAT vans cannot!
      if (roll < 0.65 && bw > 170) {
        const alleyW = 42;
        const leftW = Math.floor((bw - alleyW) * (0.42 + rng() * 0.16));
        const rightW = bw - alleyW - leftW;
        const pal1 = ROOF_PALETTES[Math.floor(rng() * ROOF_PALETTES.length)];
        const pal2 = ROOF_PALETTES[Math.floor(rng() * ROOF_PALETTES.length)];

        buildings.push({
          id: nextId++,
          x: bx + 8,
          y: by + 8,
          w: leftW - 8,
          h: bh - 16,
          height: 24 + Math.floor(rng() * 24),
          roofColor: pal1.roof,
          wallColor: pal1.wall,
        });
        buildings.push({
          id: nextId++,
          x: bx + leftW + alleyW,
          y: by + 8,
          w: rightW - 8,
          h: bh - 16,
          height: 22 + Math.floor(rng() * 26),
          roofColor: pal2.roof,
          wallColor: pal2.wall,
        });
      } else {
        const pal = ROOF_PALETTES[Math.floor(rng() * ROOF_PALETTES.length)];
        buildings.push({
          id: nextId++,
          x: bx + 10,
          y: by + 10,
          w: bw - 20,
          h: bh - 20,
          height: 28 + Math.floor(rng() * 26),
          roofColor: pal.roof,
          wallColor: pal.wall,
          hasHelipad: rng() < 0.18,
        });
      }
    }
  }

  return {
    seed,
    buildings,
    gasStations,
    ramps,
    streetlamps,
    roadHorizontalY,
    roadVerticalX,
    highwayY,
    highwayX,
    spawnX: 1400,
    spawnY: 1400,
  };
}
