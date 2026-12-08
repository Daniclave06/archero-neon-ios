import type { EnemyEntity } from '../entities/types';

const OUTLINE = '#1a1c2c';

export function drawEnemyTelegraphs(
  ctx: CanvasRenderingContext2D,
  enemies: EnemyEntity[],
  time: number
): void {
  for (const e of enemies) {
    // Sniper thin red laser sight before firing
    if (e.type === 'sniper' && (e.sniperPhase === 'aiming' || e.sniperPhase === 'locked')) {
      const isLocked = e.sniperPhase === 'locked';
      ctx.save();
      ctx.strokeStyle = isLocked ? '#ef4444' : 'rgba(239, 68, 68, 0.72)';
      ctx.lineWidth = isLocked ? 2.6 : 1.6;
      if (!isLocked) {
        ctx.setLineDash([7, 5]);
      }
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.sniperTargetX, e.sniperTargetY);
      ctx.stroke();
      ctx.restore();
    }

    // Boss dash danger path on the floor
    if ((e.type === 'boss' || e.type === 'miniboss') && e.bossPattern === 'dash_charge') {
      const pulse = 0.4 + 0.35 * Math.sin(time * 22);
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = e.radius * 1.45;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(e.x, e.y);
      ctx.lineTo(e.x + e.dashDirX * 260, e.y + e.dashDirY * 260);
      ctx.stroke();

      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      ctx.stroke();
      ctx.restore();
    }

    // Kamikaze blast radius danger indicator when fusing
    if (e.type === 'kamikaze' && e.fusing) {
      const flash = 0.25 + 0.2 * Math.sin(time * 28);
      ctx.save();
      ctx.fillStyle = `rgba(239, 68, 68, ${flash})`;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(e.x, e.y, 76, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }
}

export function drawEnemyCharacter(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  playerX: number,
  playerY: number,
  time: number
): void {
  const aimAngle = Math.atan2(playerY - e.y, playerX - e.x);
  const hop = Math.abs(Math.sin(e.walkPhase)) * (e.type === 'chaser' || e.type === 'kamikaze' ? 3.5 : 2.0);
  const flash = e.hitFlash > 0;

  ctx.save();
  ctx.translate(e.x, e.y);

  // Ground oval shadow
  ctx.fillStyle = 'rgba(15, 18, 30, 0.32)';
  ctx.beginPath();
  ctx.ellipse(0, e.radius * 0.82, e.radius * 0.92, e.radius * 0.44, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, -hop);

  if (e.type === 'chaser') {
    drawGoblinChaser(ctx, e.radius, aimAngle, e.walkPhase, flash);
  } else if (e.type === 'shooter') {
    drawSkeletonShooter(ctx, e.radius, aimAngle, e.walkPhase, flash);
  } else if (e.type === 'shotgunner') {
    drawOrcShotgunner(ctx, e.radius, aimAngle, e.walkPhase, flash);
  } else if (e.type === 'sniper') {
    drawAssassinSniper(ctx, e.radius, aimAngle, flash);
  } else if (e.type === 'kamikaze') {
    drawBombKamikaze(ctx, e.radius, e.walkPhase, e.fusing, flash, time);
  } else {
    drawBossCreature(ctx, e, aimAngle, flash, time);
  }

  ctx.restore();

  // Clean cartoon HP bar above damaged non-boss enemies
  if (e.type !== 'boss' && e.hp < e.maxHp) {
    const bw = Math.max(28, e.radius * 2.1);
    const bh = 6;
    const bx = e.x - bw / 2;
    const by = e.y - e.radius - 16;
    const ratio = Math.max(0, Math.min(1, e.hp / e.maxHp));

    ctx.fillStyle = OUTLINE;
    ctx.beginPath();
    ctx.roundRect(bx - 1.5, by - 1.5, bw + 3, bh + 3, 4);
    ctx.fill();

    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 3);
    ctx.fill();

    ctx.fillStyle = e.type === 'miniboss' ? '#f59e0b' : '#ef4444';
    if (bw * ratio > 1) {
      ctx.beginPath();
      ctx.roundRect(bx, by, bw * ratio, bh, 3);
      ctx.fill();
    }
  }
}

function drawGoblinChaser(
  ctx: CanvasRenderingContext2D,
  r: number,
  aimAngle: number,
  walkPhase: number,
  flash: boolean
): void {
  const stride = Math.sin(walkPhase) * 4;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.5;

  // Feet
  ctx.fillStyle = '#78350f';
  ctx.beginPath();
  ctx.ellipse(-5, r * 0.6 + stride * 0.4, 4, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(5, r * 0.6 - stride * 0.4, 4, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Pointy goblin ears
  ctx.fillStyle = flash ? '#ffffff' : '#4ade80';
  ctx.beginPath();
  ctx.moveTo(-9, -4);
  ctx.lineTo(-18, -8);
  ctx.lineTo(-11, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(9, -4);
  ctx.lineTo(18, -8);
  ctx.lineTo(11, 2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Round green body/head
  ctx.fillStyle = flash ? '#ffffff' : '#22c55e';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Little cream horns
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.moveTo(-6, -10);
  ctx.lineTo(-9, -17);
  ctx.lineTo(-2, -12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(6, -10);
  ctx.lineTo(9, -17);
  ctx.lineTo(2, -12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Wooden club swinging
  ctx.save();
  ctx.rotate(aimAngle + Math.sin(walkPhase) * 0.25);
  ctx.fillStyle = '#a16207';
  ctx.beginPath();
  ctx.roundRect(7, 4, 13, 5, 2.5);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Angry eyes & grin
  drawCartoonEyes(ctx, aimAngle, '#facc15', OUTLINE, 2.5);
}

function drawSkeletonShooter(
  ctx: CanvasRenderingContext2D,
  r: number,
  aimAngle: number,
  walkPhase: number,
  flash: boolean
): void {
  const stride = Math.sin(walkPhase) * 3;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.5;

  // Boots
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.ellipse(-4.5, r * 0.65 + stride * 0.3, 3.8, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(4.5, r * 0.65 - stride * 0.3, 3.8, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Hooded cloak
  ctx.fillStyle = flash ? '#ffffff' : '#6366f1';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Pale skull face
  ctx.fillStyle = flash ? '#ffffff' : '#f1f5f9';
  ctx.beginPath();
  ctx.arc(0, 1, r * 0.66, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Dark sockets + orange pupils
  drawCartoonEyes(ctx, aimAngle, '#1a1c2c', '#fb923c', 2.4);

  // Bow aimed toward player
  ctx.save();
  ctx.rotate(aimAngle);
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(6, 0, 11, -Math.PI * 0.42, Math.PI * 0.42);
  ctx.stroke();
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(8.5, -10.5);
  ctx.lineTo(8.5, 10.5);
  ctx.stroke();
  ctx.restore();
}

function drawOrcShotgunner(
  ctx: CanvasRenderingContext2D,
  r: number,
  aimAngle: number,
  walkPhase: number,
  flash: boolean
): void {
  const stride = Math.sin(walkPhase) * 3.5;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.7;

  // Heavy boots
  ctx.fillStyle = '#451a03';
  ctx.beginPath();
  ctx.ellipse(-6, r * 0.65 + stride * 0.4, 5, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(6, r * 0.65 - stride * 0.4, 5, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Broad orc body
  ctx.fillStyle = flash ? '#ffffff' : '#65a30d';
  ctx.beginPath();
  ctx.roundRect(-r * 0.95, -r * 0.72, r * 1.9, r * 1.45, 9);
  ctx.fill();
  ctx.stroke();

  // Heavy steel/leather shoulder pads
  ctx.fillStyle = '#78716c';
  ctx.beginPath();
  ctx.arc(-r * 0.85, -3, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(r * 0.85, -3, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Heavy blunderbuss aimed at player
  ctx.save();
  ctx.rotate(aimAngle);
  ctx.fillStyle = '#78350f';
  ctx.beginPath();
  ctx.roundRect(4, -4, 17, 8, 2.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.moveTo(15, -5);
  ctx.lineTo(24, -6.5);
  ctx.lineTo(24, 6.5);
  ctx.lineTo(15, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Tusks + fierce eyes
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.moveTo(-6, 7);
  ctx.lineTo(-4, 2);
  ctx.lineTo(-2, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(2, 7);
  ctx.lineTo(4, 2);
  ctx.lineTo(6, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  drawCartoonEyes(ctx, aimAngle, '#ffffff', '#dc2626', 2.6);
}

function drawAssassinSniper(
  ctx: CanvasRenderingContext2D,
  r: number,
  aimAngle: number,
  flash: boolean
): void {
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.5;

  // Dark hooded assassin cloak
  ctx.fillStyle = flash ? '#ffffff' : '#312e81';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Pointed hood crest
  ctx.fillStyle = flash ? '#ffffff' : '#1e1b4b';
  ctx.beginPath();
  ctx.arc(0, -1, r * 0.72, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Long sniper rifle
  ctx.save();
  ctx.rotate(aimAngle);
  ctx.fillStyle = '#1f2937';
  ctx.beginPath();
  ctx.roundRect(4, -2.5, 25, 5, 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.roundRect(11, -4.5, 6, 3, 1);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Glowing crimson eyes
  const lx = Math.cos(aimAngle) * 2.5;
  const ly = Math.sin(aimAngle) * 1.5;
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(-3.5 + lx, 1 + ly, 2.2, 0, Math.PI * 2);
  ctx.arc(3.5 + lx, 1 + ly, 2.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawBombKamikaze(
  ctx: CanvasRenderingContext2D,
  r: number,
  walkPhase: number,
  fusing: boolean,
  flash: boolean,
  time: number
): void {
  const stride = Math.sin(walkPhase) * 5;
  const blinkRed = fusing && Math.sin(time * 26) > 0;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 2.6;

  // Little running boots
  ctx.fillStyle = '#92400e';
  ctx.beginPath();
  ctx.ellipse(-5, r * 0.72 + stride * 0.4, 4.2, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(5, r * 0.72 - stride * 0.4, 4.2, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Bomb body
  ctx.fillStyle = flash ? '#ffffff' : blinkRed ? '#ef4444' : '#334155';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Warning band
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.roundRect(-r * 0.85, -3, r * 1.7, 6, 2);
  ctx.fill();
  ctx.stroke();

  // Fuse & sparks at top
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.9);
  ctx.quadraticCurveTo(5, -r - 6, 8, -r - 3);
  ctx.stroke();

  const sparkSize = 3.5 + Math.sin(time * 32) * 1.5;
  ctx.fillStyle = '#fde047';
  ctx.strokeStyle = '#ef4444';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(8, -r - 3, Math.max(2, sparkSize), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Angry eyes
  drawCartoonEyes(ctx, Math.PI / 2, '#ffffff', '#ef4444', 2.4);
}

function drawBossCreature(
  ctx: CanvasRenderingContext2D,
  e: EnemyEntity,
  aimAngle: number,
  flash: boolean,
  time: number
): void {
  const isFinal = e.type === 'boss';
  const r = e.radius;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 3.2;

  // Heavy cape
  ctx.fillStyle = isFinal ? '#7f1d1d' : '#581c87';
  ctx.beginPath();
  ctx.roundRect(-r * 0.85, -r * 0.3, r * 1.7, r * 1.15, 10);
  ctx.fill();
  ctx.stroke();

  // Armored body
  ctx.fillStyle = flash ? '#ffffff' : isFinal ? '#dc2626' : '#9333ea';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.92, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Giant shoulder pauldrons
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.arc(-r * 0.82, -2, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(r * 0.82, -2, r * 0.34, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Big horns
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.moveTo(-r * 0.45, -r * 0.65);
  ctx.lineTo(-r * 0.85, -r * 1.18);
  ctx.lineTo(-r * 0.15, -r * 0.82);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(r * 0.45, -r * 0.65);
  ctx.lineTo(r * 0.85, -r * 1.18);
  ctx.lineTo(r * 0.15, -r * 0.82);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Golden Crown on Final Boss
  if (isFinal) {
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.moveTo(-14, -r * 0.72);
    ctx.lineTo(-16, -r * 1.12);
    ctx.lineTo(-6, -r * 0.92);
    ctx.lineTo(0, -r * 1.2);
    ctx.lineTo(6, -r * 0.92);
    ctx.lineTo(16, -r * 1.12);
    ctx.lineTo(14, -r * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Weapon / war staff
  ctx.save();
  ctx.rotate(aimAngle);
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.roundRect(r * 0.45, -4, r * 0.75, 8, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isFinal ? '#facc15' : '#e879f9';
  ctx.beginPath();
  ctx.arc(r * 1.2, 0, 7 + Math.sin(time * 8) * 1.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Fierce eyes & brow
  drawCartoonEyes(ctx, aimAngle, '#fef08a', '#991b1b', 4.0);
}

function drawCartoonEyes(
  ctx: CanvasRenderingContext2D,
  aimAngle: number,
  sclera: string,
  pupil: string,
  size: number
): void {
  const lx = Math.cos(aimAngle) * 2.2;
  const ly = Math.sin(aimAngle) * 1.4;
  const spacing = size * 1.65;

  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.6;

  for (const sx of [-spacing, spacing]) {
    ctx.fillStyle = sclera;
    ctx.beginPath();
    ctx.arc(sx + lx, -1 + ly, size, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pupil;
    ctx.beginPath();
    ctx.arc(sx + lx * 1.2, -0.8 + ly * 1.2, size * 0.48, 0, Math.PI * 2);
    ctx.fill();
  }
}
