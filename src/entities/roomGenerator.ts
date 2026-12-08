import type { EnemyType, Obstacle } from '../data/types';
import { getWorldById } from '../data/worlds';
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  WALL_THICKNESS,
  type EnemyEntity,
  type EnemySpawnSpec,
  type RoomPlan,
} from './types';

let nextEnemyId = 1;

function getObstacleTemplate(worldId: number, roomIndex: number): Obstacle[] {
  const layoutIndex = (worldId * 3 + roomIndex) % 8;

  // Boss room (room 10): clean tactical pillars on sides so boss dash & rings are fair
  if (roomIndex === 10) {
    return [
      { x: 95, y: 260, w: 46, h: 46, kind: 'pillar' },
      { x: ARENA_WIDTH - 141, y: 260, w: 46, h: 46, kind: 'pillar' },
      { x: 95, y: 500, w: 46, h: 46, kind: 'pillar' },
      { x: ARENA_WIDTH - 141, y: 500, w: 46, h: 46, kind: 'pillar' },
    ];
  }

  // Mini-Boss room (room 5): symmetric cover + hazard strips
  if (roomIndex === 5) {
    return [
      { x: 90, y: 310, w: 72, h: 28, kind: 'wall' },
      { x: ARENA_WIDTH - 162, y: 310, w: 72, h: 28, kind: 'wall' },
      { x: 197, y: 455, w: 56, h: 56, kind: 'pillar' },
      { x: 52, y: 455, w: 46, h: 72, kind: 'spikes' },
      { x: ARENA_WIDTH - 98, y: 455, w: 46, h: 72, kind: 'spikes' },
    ];
  }

  switch (layoutIndex) {
    case 0:
      return [
        { x: 105, y: 245, w: 52, h: 52, kind: 'pillar' },
        { x: ARENA_WIDTH - 157, y: 245, w: 52, h: 52, kind: 'pillar' },
        { x: 105, y: 475, w: 52, h: 52, kind: 'pillar' },
        { x: ARENA_WIDTH - 157, y: 475, w: 52, h: 52, kind: 'pillar' },
        { x: 195, y: 365, w: 60, h: 60, kind: 'spikes' },
      ];
    case 1:
      return [
        { x: 75, y: 270, w: 110, h: 26, kind: 'wall' },
        { x: ARENA_WIDTH - 185, y: 270, w: 110, h: 26, kind: 'wall' },
        { x: 165, y: 455, w: 120, h: 26, kind: 'wall' },
        { x: 64, y: 360, w: 48, h: 64, kind: 'spikes' },
        { x: ARENA_WIDTH - 112, y: 360, w: 48, h: 64, kind: 'spikes' },
      ];
    case 2:
      return [
        { x: 195, y: 230, w: 60, h: 48, kind: 'pillar' },
        { x: 86, y: 375, w: 52, h: 80, kind: 'wall' },
        { x: ARENA_WIDTH - 138, y: 375, w: 52, h: 80, kind: 'wall' },
        { x: 195, y: 520, w: 60, h: 44, kind: 'spikes' },
      ];
    case 3:
      return [
        { x: 80, y: 220, w: 48, h: 48, kind: 'pillar' },
        { x: ARENA_WIDTH - 128, y: 220, w: 48, h: 48, kind: 'pillar' },
        { x: 197, y: 360, w: 56, h: 56, kind: 'pillar' },
        { x: 80, y: 500, w: 48, h: 48, kind: 'pillar' },
        { x: ARENA_WIDTH - 128, y: 500, w: 48, h: 48, kind: 'pillar' },
      ];
    case 4:
      return [
        { x: 145, y: 255, w: 160, h: 26, kind: 'wall' },
        { x: 66, y: 385, w: 54, h: 54, kind: 'spikes' },
        { x: ARENA_WIDTH - 120, y: 385, w: 54, h: 54, kind: 'spikes' },
        { x: 145, y: 515, w: 160, h: 26, kind: 'wall' },
      ];
    case 5:
      return [
        { x: 98, y: 255, w: 42, h: 110, kind: 'wall' },
        { x: ARENA_WIDTH - 140, y: 405, w: 42, h: 110, kind: 'wall' },
        { x: 200, y: 365, w: 50, h: 50, kind: 'spikes' },
      ];
    case 6:
      return [
        { x: 120, y: 220, w: 44, h: 44, kind: 'pillar' },
        { x: ARENA_WIDTH - 164, y: 220, w: 44, h: 44, kind: 'pillar' },
        { x: 185, y: 335, w: 80, h: 28, kind: 'wall' },
        { x: 120, y: 465, w: 44, h: 44, kind: 'spikes' },
        { x: ARENA_WIDTH - 164, y: 465, w: 44, h: 44, kind: 'spikes' },
      ];
    default:
      return [
        { x: 82, y: 310, w: 66, h: 28, kind: 'wall' },
        { x: ARENA_WIDTH - 148, y: 310, w: 66, h: 28, kind: 'wall' },
        { x: 199, y: 220, w: 52, h: 52, kind: 'pillar' },
        { x: 199, y: 475, w: 52, h: 52, kind: 'pillar' },
      ];
  }
}

function isPointClearOfObstacles(
  x: number,
  y: number,
  obstacles: Obstacle[],
  margin = 30
): boolean {
  if (
    x < WALL_THICKNESS + margin ||
    x > ARENA_WIDTH - WALL_THICKNESS - margin ||
    y < WALL_THICKNESS + 55 ||
    y > ARENA_HEIGHT - 210
  ) {
    return false;
  }
  for (const obs of obstacles) {
    if (
      x >= obs.x - margin &&
      x <= obs.x + obs.w + margin &&
      y >= obs.y - margin &&
      y <= obs.y + obs.h + margin
    ) {
      return false;
    }
  }
  return true;
}

function pickSpawnPoint(
  obstacles: Obstacle[],
  index: number,
  total: number,
  yMin = 95,
  yMax = 430
): { x: number; y: number } {
  const cols = Math.max(2, Math.min(4, total));
  const laneX =
    WALL_THICKNESS +
    52 +
    ((index % cols) / Math.max(1, cols - 1)) * (ARENA_WIDTH - (WALL_THICKNESS + 52) * 2);
  const baseY = yMin + (Math.floor(index / cols) * 95) % Math.max(80, yMax - yMin);

  if (isPointClearOfObstacles(laneX, baseY, obstacles, 26)) {
    return { x: laneX, y: baseY };
  }

  for (let attempt = 0; attempt < 30; attempt++) {
    const rx = WALL_THICKNESS + 45 + Math.random() * (ARENA_WIDTH - WALL_THICKNESS * 2 - 90);
    const ry = yMin + Math.random() * (yMax - yMin);
    if (isPointClearOfObstacles(rx, ry, obstacles, 26)) {
      return { x: rx, y: ry };
    }
  }

  return { x: ARENA_WIDTH / 2, y: 120 };
}

function pickEnemyMix(worldId: number, roomIndex: number, count: number): EnemyType[] {
  const pool: EnemyType[] = ['chaser', 'shooter'];
  if (roomIndex >= 2 || worldId >= 2) pool.push('shotgunner');
  if (roomIndex >= 3 || worldId >= 2) pool.push('sniper');
  if (roomIndex >= 4 || worldId >= 2) pool.push('kamikaze');

  const result: EnemyType[] = [];
  for (let i = 0; i < count; i++) {
    // Guarantee variety early on
    if (i < pool.length && roomIndex >= 4) {
      result.push(pool[i]);
    } else {
      result.push(pool[Math.floor(Math.random() * pool.length)]);
    }
  }
  return result;
}

export function generateRoomPlan(worldId: number, roomIndex: number): RoomPlan {
  const obstacles = getObstacleTemplate(worldId, roomIndex);
  const isMiniBoss = roomIndex === 5;
  const isBoss = roomIndex === 10;
  const isWaveRoom = roomIndex === 3 || roomIndex === 4 || roomIndex === 7 || roomIndex === 8 || roomIndex === 9;

  const waves: EnemySpawnSpec[][] = [];

  if (isBoss) {
    waves.push([{ type: 'boss', x: ARENA_WIDTH / 2, y: 165 }]);
  } else if (isMiniBoss) {
    const adds: EnemySpawnSpec[] = [
      { type: 'miniboss', x: ARENA_WIDTH / 2, y: 175 },
    ];
    const p1 = pickSpawnPoint(obstacles, 0, 2, 110, 260);
    const p2 = pickSpawnPoint(obstacles, 1, 2, 110, 260);
    adds.push({ type: 'shooter', x: p1.x, y: p1.y });
    adds.push({ type: 'chaser', x: p2.x, y: p2.y });
    waves.push(adds);
  } else {
    const waveCount = isWaveRoom ? (roomIndex >= 8 ? 3 : 2) : 1;
    const baseCount = 3 + Math.floor(roomIndex * 0.45) + Math.floor((worldId - 1) * 0.6);

    for (let w = 0; w < waveCount; w++) {
      const count = Math.max(3, Math.min(7, baseCount - (w > 0 ? 1 : 0)));
      const types = pickEnemyMix(worldId, roomIndex, count);
      const specs: EnemySpawnSpec[] = types.map((type, idx) => {
        const pt = pickSpawnPoint(obstacles, idx, count, 95, 420);
        return { type, x: pt.x, y: pt.y };
      });
      waves.push(specs);
    }
  }

  return {
    worldId,
    roomIndex,
    isWaveRoom,
    isMiniBoss,
    isBoss,
    obstacles,
    waves,
  };
}

export function createEnemyFromSpec(
  spec: EnemySpawnSpec,
  worldId: number,
  roomIndex: number
): EnemyEntity {
  const world = getWorldById(worldId);
  const scale = world.difficultyScale * (1 + (roomIndex - 1) * 0.085);

  const id = nextEnemyId++;
  const common = {
    id,
    type: spec.type,
    x: spec.x,
    y: spec.y,
    vx: 0,
    vy: 0,
    hitFlash: 0,
    walkPhase: Math.random() * Math.PI * 2,
    sniperPhase: 'idle' as const,
    sniperTimer: 0.9 + Math.random() * 0.7,
    sniperTargetX: spec.x,
    sniperTargetY: spec.y + 100,
    fuseTimer: 0,
    fusing: false,
    bossPattern: 'idle' as const,
    patternTimer: 1.2,
    patternCycle: 0,
    dashDirX: 0,
    dashDirY: 1,
  };

  switch (spec.type) {
    case 'chaser': {
      const hp = Math.round(52 * scale);
      return {
        ...common,
        radius: 14,
        hp,
        maxHp: hp,
        speed: 108 + worldId * 7,
        contactDamage: Math.round(14 * scale),
        bulletDamage: 0,
        attackTimer: 0.5,
      };
    }
    case 'shooter': {
      const hp = Math.round(46 * scale);
      return {
        ...common,
        radius: 14,
        hp,
        maxHp: hp,
        speed: 62 + worldId * 4,
        contactDamage: Math.round(10 * scale),
        bulletDamage: Math.round(13 * scale),
        attackTimer: 1.0 + Math.random() * 0.8,
      };
    }
    case 'shotgunner': {
      const hp = Math.round(74 * scale);
      return {
        ...common,
        radius: 17,
        hp,
        maxHp: hp,
        speed: 54 + worldId * 4,
        contactDamage: Math.round(14 * scale),
        bulletDamage: Math.round(11 * scale),
        attackTimer: 1.4 + Math.random() * 0.8,
      };
    }
    case 'sniper': {
      const hp = Math.round(44 * scale);
      return {
        ...common,
        radius: 14,
        hp,
        maxHp: hp,
        speed: 48,
        contactDamage: Math.round(10 * scale),
        bulletDamage: Math.round(22 * scale),
        attackTimer: 1.5,
      };
    }
    case 'kamikaze': {
      const hp = Math.round(38 * scale);
      return {
        ...common,
        radius: 13,
        hp,
        maxHp: hp,
        speed: 136 + worldId * 8,
        contactDamage: Math.round(24 * scale),
        bulletDamage: Math.round(24 * scale),
        attackTimer: 0,
      };
    }
    case 'miniboss': {
      const hp = Math.round(480 * scale);
      return {
        ...common,
        name: world.miniBossName,
        radius: 26,
        hp,
        maxHp: hp,
        speed: 74 + worldId * 5,
        contactDamage: Math.round(20 * scale),
        bulletDamage: Math.round(15 * scale),
        attackTimer: 1.2,
      };
    }
    case 'boss': {
      const hp = Math.round(1050 * scale);
      return {
        ...common,
        name: world.bossName,
        radius: 34,
        hp,
        maxHp: hp,
        speed: 82 + worldId * 6,
        contactDamage: Math.round(24 * scale),
        bulletDamage: Math.round(17 * scale),
        attackTimer: 1.1,
      };
    }
  }
}
