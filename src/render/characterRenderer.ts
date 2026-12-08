import type { WeaponId } from '../data/types';

const OUTLINE = '#1a1c2c';

export interface CharacterDrawOptions {
  x: number;
  y: number;
  aimAngle: number;
  walkPhase: number;
  isMoving: boolean;
  weaponId: WeaponId;
  recoil: number; // 0..1
  muzzleFlash: number; // 0..1
  invulnFlash?: boolean;
  scale?: number;
  time: number;
}

export function drawPlayerCharacter(
  ctx: CanvasRenderingContext2D,
  opts: CharacterDrawOptions
): void {
  if (opts.invulnFlash) return;

  const s = opts.scale ?? 1;
  const walkSin = opts.isMoving ? Math.sin(opts.walkPhase) : 0;
  const hop = opts.isMoving ? Math.abs(Math.sin(opts.walkPhase)) * 3.2 : Math.sin(opts.time * 3.2) * 1.1;
  const squashX = opts.isMoving ? 1 + Math.sin(opts.walkPhase * 2) * 0.05 : 1 + Math.sin(opts.time * 3.2) * 0.025;
  const squashY = opts.isMoving ? 1 - Math.sin(opts.walkPhase * 2) * 0.05 : 1 - Math.sin(opts.time * 3.2) * 0.025;

  ctx.save();
  ctx.translate(opts.x, opts.y);
  ctx.scale(s, s);

  // 1. Ground oval shadow
  ctx.fillStyle = 'rgba(15, 18, 30, 0.34)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 14, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. Animated feet
  const footStride = walkSin * 5.5;
  const cos = Math.cos(opts.aimAngle);
  const sin = Math.sin(opts.aimAngle);
  const perpX = -sin;
  const perpY = cos;

  const leftFootX = perpX * -5.5 + cos * footStride;
  const leftFootY = 9 + perpY * -3.5 + sin * footStride * 0.5;
  const rightFootX = perpX * 5.5 - cos * footStride;
  const rightFootY = 9 + perpY * 3.5 - sin * footStride * 0.5;

  drawBoot(ctx, leftFootX, leftFootY);
  drawBoot(ctx, rightFootX, rightFootY);

  // Body container with squash & hop
  ctx.save();
  ctx.translate(0, -hop);
  ctx.scale(squashX, squashY);

  // 3. Hero cape fluttering opposite aim direction
  const capeAngle = opts.aimAngle + Math.PI;
  const flutter = Math.sin(opts.time * 8 + opts.walkPhase) * 0.16;
  ctx.save();
  ctx.rotate(capeAngle + flutter);
  ctx.fillStyle = '#ef4444';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(2, -7);
  ctx.lineTo(17, -9);
  ctx.lineTo(15, 0);
  ctx.lineTo(17, 9);
  ctx.lineTo(2, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 4. Chibi torso / tactical armor
  ctx.fillStyle = '#2563eb';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.roundRect(-10.5, -5, 21, 15, 7);
  ctx.fill();
  ctx.stroke();

  // Chest plate & belt accent
  ctx.fillStyle = '#60a5fa';
  ctx.beginPath();
  ctx.roundRect(-7, -2, 14, 6, 3);
  ctx.fill();

  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-4, 5, 8, 4.5, 2);
  ctx.fill();
  ctx.stroke();

  // 5. Weapon & hands rotated toward aimAngle
  ctx.save();
  ctx.translate(0, 1);
  ctx.rotate(opts.aimAngle);
  const recoilPx = opts.recoil * 5.5;
  ctx.translate(-recoilPx, 0);

  drawEquippedWeapon(ctx, opts.weaponId, opts.time);

  // Cartoon muzzle flash
  if (opts.muzzleFlash > 0) {
    const flashX = opts.weaponId === 'railgun' ? 29 : opts.weaponId === 'plasma_disc' ? 22 : 24;
    const fScale = 0.7 + opts.muzzleFlash * 0.5;
    ctx.save();
    ctx.translate(flashX, 0);
    ctx.scale(fScale, fScale);
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(11, -2);
    ctx.lineTo(15, 0);
    ctx.lineTo(11, 2);
    ctx.lineTo(0, 6);
    ctx.lineTo(3, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // 6. Chibi Head with helmet/hood & expressive eyes
  ctx.save();
  ctx.translate(0, -9);

  // Face base
  ctx.fillStyle = '#fcd5b5';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(0, 0, 11.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Helmet / hood dome covering top & back
  ctx.fillStyle = '#1d4ed8';
  ctx.beginPath();
  ctx.arc(0, -1, 11.8, Math.PI * 0.92, Math.PI * 2.08);
  ctx.quadraticCurveTo(0, -4, -11.5, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Helmet visor stripe
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.roundRect(-6, -10.5, 12, 4, 2);
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Expressive eyes shifted toward aim direction
  const lookX = Math.cos(opts.aimAngle) * 2.8;
  const lookY = Math.sin(opts.aimAngle) * 1.6;
  drawEye(ctx, -3.6 + lookX, 1.8 + lookY);
  drawEye(ctx, 3.6 + lookX, 1.8 + lookY);

  ctx.restore(); // end head
  ctx.restore(); // end body squash/hop
  ctx.restore(); // end character
}

function drawBoot(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = '#334155';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(x, y, 4.6, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

function drawEye(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(x, y, 2.5, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = OUTLINE;
  ctx.beginPath();
  ctx.arc(x, y + 0.3, 1.25, 0, Math.PI * 2);
  ctx.fill();
}

export function drawEquippedWeapon(
  ctx: CanvasRenderingContext2D,
  weaponId: WeaponId,
  time: number
): void {
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.3;
  ctx.lineJoin = 'round';

  if (weaponId === 'pulse_rifle') {
    // Sleek cartoon tactical rifle
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(4, -3.5, 17, 7, 2.5);
    ctx.fill();
    ctx.stroke();

    // Blue barrel accent
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.roundRect(9, -2.5, 9, 4.5, 1.5);
    ctx.fill();
    ctx.stroke();

    // Muzzle tip
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.roundRect(20, -2.5, 4, 5, 1.2);
    ctx.fill();
    ctx.stroke();
  } else if (weaponId === 'tactical_shotgun') {
    // Wooden stock + wide heavy barrel
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.roundRect(2, -3.2, 8, 6.4, 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.roundRect(8, -4.4, 15, 8.8, 2);
    ctx.fill();
    ctx.stroke();

    // Orange pump grip
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.roundRect(12, -2.5, 7, 5, 1.5);
    ctx.fill();
    ctx.stroke();
  } else if (weaponId === 'railgun') {
    // Long futuristic heavy rail cannon
    ctx.fillStyle = '#4c1d95';
    ctx.beginPath();
    ctx.roundRect(3, -4, 24, 8, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#c084fc';
    ctx.beginPath();
    ctx.roundRect(11, -2.4, 14, 4.8, 1.5);
    ctx.fill();
    ctx.stroke();

    // Coils
    ctx.fillStyle = '#facc15';
    ctx.fillRect(14, -4, 2.5, 8);
    ctx.fillRect(20, -4, 2.5, 8);
  } else {
    // Plasma Disc launcher + spinning saw chakram
    ctx.fillStyle = '#065f46';
    ctx.beginPath();
    ctx.roundRect(4, -4, 11, 8, 3);
    ctx.fill();
    ctx.stroke();

    ctx.save();
    ctx.translate(18, 0);
    ctx.rotate(time * 5);
    ctx.fillStyle = '#10b981';
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Two gloved hands gripping the weapon
  ctx.fillStyle = '#fcd5b5';
  ctx.beginPath();
  ctx.arc(8, 3.5, 3.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(14, -3.5, 3.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}
