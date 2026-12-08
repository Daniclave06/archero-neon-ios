import type { TimeOfDay } from '../data/types';
import { clamp } from '../engine/math';
import {
  WORLD_SIZE,
  type Barricade,
  type Building,
  type CityMap,
  type ExtractionZone,
  type GasStation,
  type Helicopter,
  type LootBag,
  type OilPuddle,
  type PlayerCar,
  type PoliceCar,
  type Ramp,
} from '../entities/types';

const OUTLINE = '#1a1c2c';

let roadFloorCache: HTMLCanvasElement | null = null;
let cachedSeed = '';

function getRoadFloorCanvas(city: CityMap): HTMLCanvasElement {
  if (roadFloorCache && cachedSeed === city.seed) {
    return roadFloorCache;
  }

  const off = document.createElement('canvas');
  off.width = WORLD_SIZE;
  off.height = WORLD_SIZE;
  const ctx = off.getContext('2d')!;

  // Base city ground / sidewalks
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, WORLD_SIZE, WORLD_SIZE);

  // Grass parks in open spaces around plazas
  ctx.fillStyle = '#5bb450';
  ctx.fillRect(50, 50, WORLD_SIZE - 100, WORLD_SIZE - 100);

  // Concrete sidewalks under every city block
  ctx.fillStyle = '#cbd5e1';
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2;
  for (const b of city.buildings) {
    ctx.fillRect(b.x - 10, b.y - 10, b.w + 20, b.h + 20);
  }

  // Asphalt roads
  const drawRoadH = (y: number, halfW: number, isHighway: boolean) => {
    ctx.fillStyle = isHighway ? '#334155' : '#475569';
    ctx.fillRect(0, y - halfW, WORLD_SIZE, halfW * 2);

    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, y - halfW);
    ctx.lineTo(WORLD_SIZE, y - halfW);
    ctx.moveTo(0, y + halfW);
    ctx.lineTo(WORLD_SIZE, y + halfW);
    ctx.stroke();

    // Dashed yellow center stripe
    ctx.strokeStyle = isHighway ? '#facc15' : '#e2e8f0';
    ctx.lineWidth = isHighway ? 4 : 2.5;
    ctx.setLineDash([28, 22]);
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(WORLD_SIZE, y);
    ctx.stroke();
    ctx.setLineDash([]);
  };

  const drawRoadV = (x: number, halfW: number, isHighway: boolean) => {
    ctx.fillStyle = isHighway ? '#334155' : '#475569';
    ctx.fillRect(x - halfW, 0, halfW * 2, WORLD_SIZE);

    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - halfW, 0);
    ctx.lineTo(x - halfW, WORLD_SIZE);
    ctx.moveTo(x + halfW, 0);
    ctx.lineTo(x + halfW, WORLD_SIZE);
    ctx.stroke();

    ctx.strokeStyle = isHighway ? '#facc15' : '#e2e8f0';
    ctx.lineWidth = isHighway ? 4 : 2.5;
    ctx.setLineDash([28, 22]);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, WORLD_SIZE);
    ctx.stroke();
    ctx.setLineDash([]);
  };

  // Draw urban streets first, then highways cleanly over intersections
  for (const y of city.roadHorizontalY) {
    if (!city.highwayY.includes(y)) drawRoadH(y, 50, false);
  }
  for (const x of city.roadVerticalX) {
    if (!city.highwayX.includes(x)) drawRoadV(x, 50, false);
  }
  for (const y of city.highwayY) drawRoadH(y, 76, true);
  for (const x of city.highwayX) drawRoadV(x, 76, true);

  // Clean intersections (remove center stripes inside junctions)
  for (const x of city.roadVerticalX) {
    for (const y of city.roadHorizontalY) {
      const hwX = city.highwayX.includes(x) ? 74 : 48;
      const hwY = city.highwayY.includes(y) ? 74 : 48;
      ctx.fillStyle = city.highwayX.includes(x) || city.highwayY.includes(y) ? '#334155' : '#475569';
      ctx.fillRect(x - hwX, y - hwY, hwX * 2, hwY * 2);
    }
  }

  // City outer perimeter fence
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 14;
  ctx.strokeRect(14, 14, WORLD_SIZE - 28, WORLD_SIZE - 28);

  roadFloorCache = off;
  cachedSeed = city.seed;
  return off;
}

export function drawCityBase(
  ctx: CanvasRenderingContext2D,
  city: CityMap,
  camX: number,
  camY: number,
  viewW: number,
  viewH: number,
  isRain: boolean
): void {
  const floor = getRoadFloorCanvas(city);
  const sx = Math.max(0, Math.floor(camX - viewW * 0.6));
  const sy = Math.max(0, Math.floor(camY - viewH * 0.6));
  const sw = Math.min(WORLD_SIZE - sx, Math.ceil(viewW * 1.2));
  const sh = Math.min(WORLD_SIZE - sy, Math.ceil(viewH * 1.2));

  if (sw > 0 && sh > 0) {
    ctx.drawImage(floor, sx, sy, sw, sh, sx, sy, sw, sh);
  }

  if (isRain) {
    // Glossy darker wet asphalt tint
    ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
    ctx.fillRect(sx, sy, sw, sh);
  }
}

export function drawRampsAndGasStations(
  ctx: CanvasRenderingContext2D,
  ramps: Ramp[],
  stations: GasStation[],
  camX: number,
  camY: number,
  viewW: number,
  viewH: number
): void {
  const halfW = viewW * 0.65;
  const halfH = viewH * 0.65;

  for (const r of ramps) {
    if (Math.abs(r.x - camX) > halfW || Math.abs(r.y - camY) > halfH) continue;
    ctx.save();
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
    ctx.rotate(r.angle + Math.PI / 2);
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-24, -30, 48, 60, 6);
    ctx.fill();
    ctx.stroke();

    // Black chevrons indicating launch
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const cy of [-10, 6, 20]) {
      ctx.beginPath();
      ctx.moveTo(-12, cy + 6);
      ctx.lineTo(0, cy - 5);
      ctx.lineTo(12, cy + 6);
      ctx.stroke();
    }
    ctx.restore();
  }

  for (const g of stations) {
    if (Math.abs(g.x - camX) > halfW || Math.abs(g.y - camY) > halfH) continue;
    if (g.exploded) {
      // Charred scorched blast mark
      ctx.fillStyle = 'rgba(15, 18, 30, 0.65)';
      ctx.beginPath();
      ctx.ellipse(g.x + g.w / 2, g.y + g.h / 2, 54, 42, 0, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    // Drop shadow
    ctx.fillStyle = 'rgba(15, 18, 30, 0.3)';
    ctx.beginPath();
    ctx.roundRect(g.x + 6, g.y + 8, g.w, g.h, 8);
    ctx.fill();

    // Bright red/yellow Gas Station canopy
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(g.x, g.y, g.w, g.h, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#facc15';
    ctx.fillRect(g.x + 6, g.y + 8, g.w - 12, 10);

    ctx.fillStyle = '#ffffff';
    ctx.font = "900 13px 'Arial Rounded MT Bold', ui-rounded, system-ui, sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 3;
    ctx.strokeText('GAS', g.x + g.w / 2, g.y + g.h / 2 + 6);
    ctx.fillText('GAS', g.x + g.w / 2, g.y + g.h / 2 + 6);
  }
}

export function drawBarricadesAndProps(
  ctx: CanvasRenderingContext2D,
  barricades: Barricade[],
  oils: OilPuddle[],
  loots: LootBag[],
  extraction: ExtractionZone,
  time: number
): void {
  // Oil slick puddles
  for (const o of oils) {
    ctx.save();
    ctx.globalAlpha = clamp(o.life / 1.5, 0, 0.88);
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(o.x, o.y, o.radius, o.radius * 0.78, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Barricades & Spike strips
  for (const b of barricades) {
    if (b.isSpikeStrip) {
      ctx.fillStyle = '#475569';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 3);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#e2e8f0';
      const step = 12;
      if (b.w >= b.h) {
        for (let sx = b.x + 6; sx < b.x + b.w - 4; sx += step) {
          ctx.beginPath();
          ctx.moveTo(sx, b.y - 3);
          ctx.lineTo(sx + 4, b.y + b.h / 2);
          ctx.lineTo(sx - 4, b.y + b.h / 2);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        for (let sy = b.y + 6; sy < b.y + b.h - 4; sy += step) {
          ctx.beginPath();
          ctx.moveTo(b.x - 3, sy);
          ctx.lineTo(b.x + b.w / 2, sy + 4);
          ctx.lineTo(b.x + b.w / 2, sy - 4);
          ctx.closePath();
          ctx.fill();
        }
      }
    } else {
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, b.w, b.h, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      if (b.w >= b.h) {
        for (let sx = b.x + 8; sx < b.x + b.w - 8; sx += 20) {
          ctx.fillRect(sx, b.y + 2, 9, b.h - 4);
        }
      } else {
        for (let sy = b.y + 8; sy < b.y + b.h - 8; sy += 20) {
          ctx.fillRect(b.x + 2, sy, b.w - 4, 9);
        }
      }
    }
  }

  // Extraction Safe House Zone
  if (extraction.active) {
    const pulse = 1 + Math.sin(time * 6) * 0.05;
    ctx.save();
    ctx.translate(extraction.x, extraction.y);
    ctx.fillStyle = 'rgba(34, 197, 94, 0.24)';
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, extraction.radius * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Hold progress arc (0..3s)
    if (extraction.holdProgress > 0) {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(
        0,
        0,
        extraction.radius + 7,
        -Math.PI / 2,
        -Math.PI / 2 + (extraction.holdProgress / 3) * Math.PI * 2
      );
      ctx.stroke();
    }

    ctx.font = "900 13px 'Arial Rounded MT Bold', ui-rounded, system-ui, sans-serif";
    ctx.textAlign = 'center';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 4;
    const label = extraction.holdProgress > 0
      ? `EXTRAYENDO ${(3 - extraction.holdProgress).toFixed(1)}s`
      : 'PISO FRANCO';
    ctx.strokeText(label, 0, -extraction.radius - 14);
    ctx.fillStyle = '#4ade80';
    ctx.fillText(label, 0, -extraction.radius - 14);
    ctx.restore();
  }

  // Loot bags & Contract packages
  for (const bag of loots) {
    const bob = Math.sin(time * 5 + bag.bobPhase) * 3;
    ctx.save();
    ctx.translate(bag.x, bag.y + bob);

    ctx.fillStyle = 'rgba(15, 18, 30, 0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 12 - bob, 11, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = bag.isPackage ? '#38bdf8' : '#22c55e';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-10, -9, 20, 18, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#facc15';
    ctx.font = '900 12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(bag.isPackage ? '★' : '$', 0, 1);
    ctx.restore();
  }
}

export function draw25DBuildings(
  ctx: CanvasRenderingContext2D,
  buildings: Building[],
  camX: number,
  camY: number,
  viewW: number,
  viewH: number
): void {
  const halfW = viewW * 0.72;
  const halfH = viewH * 0.72;

  // Sort back-to-front by distance from camera so closer roofs overlap cleanly
  const visible = buildings.filter(
    (b) => Math.abs(b.x + b.w / 2 - camX) < halfW && Math.abs(b.y + b.h / 2 - camY) < halfH
  );

  for (const b of visible) {
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const dx = clamp((cx - camX) * (b.height / 420), -24, 24);
    const dy = clamp((cy - camY) * (b.height / 420) - b.height * 0.35, -30, 16);

    const rx = b.x + dx;
    const ry = b.y + dy;

    // Ground cast shadow
    ctx.fillStyle = 'rgba(15, 18, 30, 0.24)';
    ctx.fillRect(b.x + 8, b.y + 10, b.w, b.h);

    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.8;
    ctx.lineJoin = 'round';

    // Side extruded faces connecting base footprint to shifted roof
    ctx.fillStyle = b.wallColor;
    // Bottom face
    ctx.beginPath();
    ctx.moveTo(b.x, b.y + b.h);
    ctx.lineTo(b.x + b.w, b.y + b.h);
    ctx.lineTo(rx + b.w, ry + b.h);
    ctx.lineTo(rx, ry + b.h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Left or Right visible side face
    if (dx >= 0) {
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x, b.y + b.h);
      ctx.lineTo(rx, ry + b.h);
      ctx.lineTo(rx, ry);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(b.x + b.w, b.y);
      ctx.lineTo(b.x + b.w, b.y + b.h);
      ctx.lineTo(rx + b.w, ry + b.h);
      ctx.lineTo(rx + b.w, ry);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Top face if shifted downward
    if (dy > 0) {
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x + b.w, b.y);
      ctx.lineTo(rx + b.w, ry);
      ctx.lineTo(rx, ry);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Roof surface
    ctx.fillStyle = b.roofColor;
    ctx.beginPath();
    ctx.roundRect(rx, ry, b.w, b.h, 4);
    ctx.fill();
    ctx.stroke();

    // Inner roof trim + AC unit or Helipad
    ctx.strokeStyle = 'rgba(26, 28, 44, 0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(rx + 8, ry + 8, Math.max(4, b.w - 16), Math.max(4, b.h - 16));

    if (b.hasHelipad && b.w > 85 && b.h > 85) {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(rx + b.w / 2, ry + b.h / 2, 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.font = '900 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('H', rx + b.w / 2, ry + b.h / 2 + 1);
    }
  }
}

let lightMaskCanvas: HTMLCanvasElement | null = null;

export function drawAtmosphereAndLighting(
  ctx: CanvasRenderingContext2D,
  viewW: number,
  viewH: number,
  camX: number,
  camY: number,
  timeOfDay: TimeOfDay,
  isRain: boolean,
  city: CityMap,
  player: PlayerCar,
  police: PoliceCar[],
  heli: Helicopter,
  time: number
): void {
  if (timeOfDay === 'sunset') {
    ctx.fillStyle = 'rgba(249, 115, 22, 0.16)';
    ctx.fillRect(0, 0, viewW, viewH);
  }

  if (timeOfDay === 'night') {
    if (!lightMaskCanvas || lightMaskCanvas.width !== viewW || lightMaskCanvas.height !== viewH) {
      lightMaskCanvas = document.createElement('canvas');
      lightMaskCanvas.width = Math.max(1, Math.floor(viewW));
      lightMaskCanvas.height = Math.max(1, Math.floor(viewH));
    }
    const lctx = lightMaskCanvas.getContext('2d')!;
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, viewW, viewH);
    lctx.fillStyle = 'rgba(10, 16, 36, 0.68)';
    lctx.fillRect(0, 0, viewW, viewH);

    // Punch warm light cones & streetlamp pools through night darkness
    lctx.globalCompositeOperation = 'destination-out';

    const toScreenX = (wx: number) => wx - camX + viewW / 2;
    const toScreenY = (wy: number) => wy - camY + viewH / 2;

    // Streetlamps
    for (const lamp of city.streetlamps) {
      const sx = toScreenX(lamp.x);
      const sy = toScreenY(lamp.y);
      if (sx < -120 || sx > viewW + 120 || sy < -120 || sy > viewH + 120) continue;
      const g = lctx.createRadialGradient(sx, sy, 8, sx, sy, 95);
      g.addColorStop(0, 'rgba(0,0,0,0.92)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(sx, sy, 95, 0, Math.PI * 2);
      lctx.fill();
    }

    // Player headlights cone
    drawHeadlightCone(lctx, toScreenX(player.x), toScreenY(player.y), player.angle, 230, 0.52);

    // Police headlights cones
    for (const p of police) {
      if (p.empTimer > 0) continue;
      const sx = toScreenX(p.x);
      const sy = toScreenY(p.y);
      if (sx < -220 || sx > viewW + 220 || sy < -220 || sy > viewH + 220) continue;
      drawHeadlightCone(lctx, sx, sy, p.angle, 165, 0.45);
    }

    // Helicopter spotlight cutout
    if (heli.active) {
      const hx = toScreenX(heli.spotX);
      const hy = toScreenY(heli.spotY);
      const g = lctx.createRadialGradient(hx, hy, 12, hx, hy, heli.spotRadius * 1.15);
      g.addColorStop(0, 'rgba(0,0,0,0.98)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(hx, hy, heli.spotRadius * 1.15, 0, Math.PI * 2);
      lctx.fill();
    }

    ctx.drawImage(lightMaskCanvas, 0, 0);

    // Colored warm headlight tint & red/blue siren flashes on asphalt
    for (const p of police) {
      if (p.empTimer > 0) continue;
      const sx = toScreenX(p.x);
      const sy = toScreenY(p.y);
      if (sx < -120 || sx > viewW + 120 || sy < -120 || sy > viewH + 120) continue;
      const isRed = Math.floor(time * 9 + p.id) % 2 === 0;
      const grad = ctx.createRadialGradient(sx, sy, 4, sx, sy, 68);
      grad.addColorStop(0, isRed ? 'rgba(239, 68, 68, 0.36)' : 'rgba(59, 130, 246, 0.36)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(sx, sy, 68, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Helicopter spotlight beam ring (visible day & night)
  if (heli.active) {
    const hx = heli.spotX - camX + viewW / 2;
    const hy = heli.spotY - camY + viewH / 2;
    ctx.save();
    ctx.fillStyle =
      heli.illuminateTimer > 0.2 ? 'rgba(239, 68, 68, 0.22)' : 'rgba(254, 240, 138, 0.24)';
    ctx.strokeStyle = heli.illuminateTimer > 0.2 ? '#ef4444' : '#fef08a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(hx, hy, heli.spotRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Rain streaks across screen
  if (isRain) {
    ctx.save();
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 42; i++) {
      const rx = ((i * 97 + time * 260) % (viewW + 80)) - 40;
      const ry = ((i * 151 + time * 640) % (viewH + 80)) - 40;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 9, ry + 22);
    }
    ctx.stroke();
    ctx.restore();
  }
}

function drawHeadlightCone(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  length: number,
  spread: number
): void {
  const grad = ctx.createRadialGradient(x, y, 10, x, y, length);
  grad.addColorStop(0, 'rgba(0,0,0,0.95)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.arc(x, y, length, angle - spread, angle + spread);
  ctx.closePath();
  ctx.fill();
}
