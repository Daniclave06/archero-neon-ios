import type { PoliceType, RimStyle, SpoilerStyle, VehicleId, VehicleTuning } from '../data/types';
import { VEHICLES } from '../data/vehicles';
import type { CivilianCar, Helicopter, PoliceCar } from '../entities/types';

const OUTLINE = '#1a1c2c';

export interface PlayerVehicleDrawOpts {
  x: number;
  y: number;
  angle: number;
  vehicleId: VehicleId;
  tuning: VehicleTuning;
  steerInput: number; // -1..1
  airFactor: number; // 0..1 jump height
  nitroActive: boolean;
  invulnFlash?: boolean;
  time: number;
  scale?: number;
}

export function drawPlayerVehicle(
  ctx: CanvasRenderingContext2D,
  opts: PlayerVehicleDrawOpts
): void {
  if (opts.invulnFlash) return;

  const spec = VEHICLES[opts.vehicleId];
  const s = (opts.scale ?? 1) * (1 + opts.airFactor * 0.38);
  const w = spec.width;
  const len = spec.length;
  const hw = w / 2;
  const hl = len / 2;

  ctx.save();
  ctx.translate(opts.x, opts.y);

  // 1. Ground shadow (offsets downward-right when airborne!)
  ctx.save();
  ctx.translate(4 + opts.airFactor * 16, 6 + opts.airFactor * 22);
  ctx.rotate(opts.angle);
  ctx.scale(opts.scale ?? 1, opts.scale ?? 1);
  ctx.fillStyle = `rgba(15, 18, 30, ${0.34 - opts.airFactor * 0.14})`;
  ctx.beginPath();
  ctx.roundRect(-hl, -hw, len, w, 7);
  ctx.fill();
  ctx.restore();

  // 2. Main vehicle body rotated & scaled
  ctx.rotate(opts.angle);
  ctx.scale(s, s);

  // Nitro flame exhaust
  if (opts.nitroActive) {
    const flameLen = 14 + Math.sin(opts.time * 45) * 6;
    ctx.fillStyle = '#f97316';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-hl + 2, -5);
    ctx.lineTo(-hl - flameLen, 0);
    ctx.lineTo(-hl + 2, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(-hl + 2, -2.5);
    ctx.lineTo(-hl - flameLen * 0.6, 0);
    ctx.lineTo(-hl + 2, 2.5);
    ctx.closePath();
    ctx.fill();
  }

  if (spec.isMoto) {
    drawSportMoto(ctx, opts.tuning, opts.steerInput);
  } else {
    drawFourWheelCar(ctx, spec.id, hw, hl, opts.tuning, opts.steerInput);
  }

  ctx.restore();
}

function drawFourWheelCar(
  ctx: CanvasRenderingContext2D,
  vehicleId: VehicleId,
  hw: number,
  hl: number,
  tuning: VehicleTuning,
  steerInput: number
): void {
  // Wheels protruding slightly at corners
  const wheelPositions = [
    { x: hl * 0.56, y: -hw - 1.5, front: true },
    { x: hl * 0.56, y: hw + 1.5, front: true },
    { x: -hl * 0.58, y: -hw - 1.5, front: false },
    { x: -hl * 0.58, y: hw + 1.5, front: false },
  ];

  for (const wp of wheelPositions) {
    ctx.save();
    ctx.translate(wp.x, wp.y);
    if (wp.front) ctx.rotate(steerInput * 0.35);
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-5, -2.5, 10, 5, 2);
    ctx.fill();
    ctx.stroke();
    drawRimAccent(ctx, tuning.rims);
    ctx.restore();
  }

  // Chassis
  ctx.fillStyle = tuning.paint;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(-hl, -hw, hl * 2, hw * 2, vehicleId === 'armored_suv' ? 5 : 8);
  ctx.fill();
  ctx.stroke();

  // Hood stripe on supercar/coupe
  if (vehicleId === 'drift_supercar') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.fillRect(-hl + 4, -3, hl * 2 - 8, 6);
  }

  // Armored SUV front ram bullbar
  if (vehicleId === 'armored_suv') {
    ctx.fillStyle = '#64748b';
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(hl - 2, -hw + 1, 5, hw * 2 - 2, 2);
    ctx.fill();
    ctx.stroke();
  }

  // Windshield & cabin roof
  const cabFront = vehicleId === 'armored_suv' ? hl * 0.45 : hl * 0.38;
  const cabBack = -hl * 0.58;
  ctx.fillStyle = '#38bdf8';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(cabBack, -hw + 3.5, cabFront - cabBack, (hw - 3.5) * 2, 4);
  ctx.fill();
  ctx.stroke();

  // Roof panel inside cabin
  ctx.fillStyle = tuning.paint;
  ctx.beginPath();
  ctx.roundRect(cabBack + 4, -hw + 4.5, (cabFront - cabBack) * 0.6, (hw - 4.5) * 2, 3);
  ctx.fill();
  ctx.stroke();

  // Headlights
  ctx.fillStyle = '#fef08a';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(hl - 4, -hw + 2.5, 4, 4.5, 1.5);
  ctx.roundRect(hl - 4, hw - 7, 4, 4.5, 1.5);
  ctx.fill();
  ctx.stroke();

  // Spoiler
  drawSpoiler(ctx, hl, hw, tuning.spoiler);
}

function drawRimAccent(ctx: CanvasRenderingContext2D, style: RimStyle): void {
  if (style === 'classic') return;
  ctx.fillStyle = style === 'gold' ? '#facc15' : style === 'turbo' ? '#38bdf8' : '#e2e8f0';
  ctx.fillRect(-2, -1.2, 4, 2.4);
}

function drawSpoiler(
  ctx: CanvasRenderingContext2D,
  hl: number,
  hw: number,
  style: SpoilerStyle
): void {
  if (style === 'none') return;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2;

  if (style === 'street') {
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-hl - 1, -hw + 2, 5, (hw - 2) * 2, 2);
    ctx.fill();
    ctx.stroke();
  } else if (style === 'gt') {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-hl - 3, -hw - 2, 6, (hw + 2) * 2, 2);
    ctx.fill();
    ctx.stroke();
  } else if (style === 'twin') {
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.roundRect(-hl - 4, -hw - 3, 7, (hw + 3) * 2, 2);
    ctx.fill();
    ctx.stroke();
  }
}

function drawSportMoto(
  ctx: CanvasRenderingContext2D,
  tuning: VehicleTuning,
  steerInput: number
): void {
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.4;

  // Front & rear tires
  ctx.fillStyle = '#1e293b';
  ctx.save();
  ctx.translate(11, 0);
  ctx.rotate(steerInput * 0.32);
  ctx.beginPath();
  ctx.roundRect(-5, -2.8, 10, 5.6, 2.5);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  ctx.roundRect(-15, -3, 10, 6, 2.5);
  ctx.fill();
  ctx.stroke();

  // Bike fairing
  ctx.fillStyle = tuning.paint;
  ctx.beginPath();
  ctx.roundRect(-11, -5.5, 22, 11, 5);
  ctx.fill();
  ctx.stroke();

  // Rider helmet
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.arc(-1, 0, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#0ea5e9';
  ctx.beginPath();
  ctx.arc(1.5, 0, 3.2, -Math.PI * 0.45, Math.PI * 0.45);
  ctx.fill();
}

export function drawPoliceVehicle(
  ctx: CanvasRenderingContext2D,
  p: PoliceCar,
  time: number
): void {
  const hw = p.width / 2;
  const hl = p.length / 2;
  const sirenLeft = Math.floor(time * 9 + p.id) % 2 === 0;

  ctx.save();
  ctx.translate(p.x, p.y);

  // Drop shadow
  ctx.save();
  ctx.translate(4, 6);
  ctx.rotate(p.angle);
  ctx.fillStyle = 'rgba(15, 18, 30, 0.34)';
  ctx.beginPath();
  ctx.roundRect(-hl, -hw, p.length, p.width, 6);
  ctx.fill();
  ctx.restore();

  ctx.rotate(p.angle);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.6;

  if (p.type === 'patrol' || p.type === 'interceptor') {
    const isInter = p.type === 'interceptor';
    // Body
    ctx.fillStyle = isInter ? '#1e3a8a' : '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-hl, -hw, p.length, p.width, 7);
    ctx.fill();
    ctx.stroke();

    // White police doors / roof band
    ctx.fillStyle = isInter ? '#e2e8f0' : '#f8fafc';
    ctx.beginPath();
    ctx.roundRect(-hl * 0.48, -hw + 1, p.length * 0.46, p.width - 2, 3);
    ctx.fill();
    ctx.stroke();

    // Windshield
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.roundRect(hl * 0.14, -hw + 3.5, hl * 0.32, p.width - 7, 2.5);
    ctx.fill();
    ctx.stroke();

    // Flashing red/blue siren bar
    drawLightbar(ctx, -2, p.width * 0.68, sirenLeft);
  } else if (p.type === 'swat') {
    // Heavy SWAT armored van
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(-hl, -hw, p.length, p.width, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(-hl + 4, -hw + 4, p.length - 12, p.width - 8, 4);
    ctx.fill();
    ctx.stroke();

    // Windshield
    ctx.fillStyle = '#60a5fa';
    ctx.beginPath();
    ctx.roundRect(hl * 0.36, -hw + 4, hl * 0.28, p.width - 8, 2);
    ctx.fill();
    ctx.stroke();

    drawLightbar(ctx, hl * 0.16, p.width * 0.72, sirenLeft);
  } else {
    // 5-star Military Armored Truck
    ctx.fillStyle = '#3f6212';
    ctx.beginPath();
    ctx.roundRect(-hl, -hw, p.length, p.width, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#65a30d';
    ctx.beginPath();
    ctx.roundRect(-hl + 5, -hw + 4, p.length - 14, p.width - 8, 3);
    ctx.fill();
    ctx.stroke();

    // Roof hatch turret
    ctx.fillStyle = '#365314';
    ctx.beginPath();
    ctx.arc(-2, 0, hw * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    drawLightbar(ctx, hl * 0.34, p.width * 0.6, sirenLeft);
  }

  // EMP disabled electric indicator
  if (p.empTimer > 0) {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, hl * 0.9, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawLightbar(
  ctx: CanvasRenderingContext2D,
  x: number,
  barWidth: number,
  redOnLeft: boolean
): void {
  const half = barWidth / 2;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.6;

  ctx.fillStyle = redOnLeft ? '#ef4444' : '#3b82f6';
  ctx.beginPath();
  ctx.roundRect(x - 2.5, -half, 5, half, 1.5);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = redOnLeft ? '#3b82f6' : '#ef4444';
  ctx.beginPath();
  ctx.roundRect(x - 2.5, 0, 5, half, 1.5);
  ctx.fill();
  ctx.stroke();
}

export function drawCivilianCar(ctx: CanvasRenderingContext2D, c: CivilianCar): void {
  const len = 38;
  const w = 21;
  ctx.save();
  ctx.translate(c.x, c.y);

  ctx.save();
  ctx.translate(3, 5);
  ctx.rotate(c.angle);
  ctx.fillStyle = 'rgba(15, 18, 30, 0.28)';
  ctx.beginPath();
  ctx.roundRect(-len / 2, -w / 2, len, w, 6);
  ctx.fill();
  ctx.restore();

  ctx.rotate(c.angle);
  ctx.fillStyle = c.color;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.3;
  ctx.beginPath();
  ctx.roundRect(-len / 2, -w / 2, len, w, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#7dd3fc';
  ctx.beginPath();
  ctx.roundRect(-7, -w / 2 + 3, 16, w - 6, 3);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

export function drawHelicopter(ctx: CanvasRenderingContext2D, heli: Helicopter): void {
  if (!heli.active) return;

  // Ground shadow
  ctx.save();
  ctx.translate(heli.x + 28, heli.y + 42);
  ctx.fillStyle = 'rgba(15, 18, 30, 0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 0, 26, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Helicopter fuselage
  const angle = Math.atan2(heli.spotY - heli.y, heli.spotX - heli.x);
  ctx.save();
  ctx.translate(heli.x, heli.y);
  ctx.rotate(angle);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.8;

  // Tail boom
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.roundRect(-38, -4, 24, 8, 3);
  ctx.fill();
  ctx.stroke();

  // Main cabin
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.ellipse(0, 0, 22, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cockpit glass
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.ellipse(9, 0, 9, 8, 0, -Math.PI * 0.45, Math.PI * 0.45);
  ctx.fill();
  ctx.stroke();

  // Spinning rotor blades
  ctx.rotate(heli.rotorAngle);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-40, 0);
  ctx.lineTo(40, 0);
  ctx.moveTo(0, -40);
  ctx.lineTo(0, 40);
  ctx.stroke();

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.restore();
}

export function getPoliceColorLabel(type: PoliceType): string {
  switch (type) {
    case 'patrol':
      return 'Patrulla';
    case 'interceptor':
      return 'Interceptor';
    case 'swat':
      return 'Furgón SWAT';
    case 'military':
      return 'Blindado Militar';
  }
}
