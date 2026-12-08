import type { WeaponId } from '../data/types';

class ProceduralAudio {
  private ctx: AudioContext | null = null;
  private muted = false;

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public unlock(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => undefined);
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0
  ): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => undefined);
    }

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playShoot(weapon: WeaponId): void {
    switch (weapon) {
      case 'pulse_rifle':
        this.tone(680, 220, 0.075, 'triangle', 0.07);
        break;
      case 'tactical_shotgun':
        this.tone(240, 75, 0.13, 'sawtooth', 0.1);
        this.tone(420, 120, 0.08, 'square', 0.05);
        break;
      case 'railgun':
        this.tone(1100, 160, 0.19, 'sawtooth', 0.11);
        this.tone(1600, 480, 0.14, 'sine', 0.07);
        break;
      case 'plasma_disc':
        this.tone(480, 760, 0.11, 'sine', 0.08);
        this.tone(320, 180, 0.12, 'triangle', 0.05);
        break;
    }
  }

  public playHit(isCrit: boolean): void {
    if (isCrit) {
      this.tone(920, 1420, 0.08, 'triangle', 0.08);
    } else {
      this.tone(260, 140, 0.045, 'sine', 0.045);
    }
  }

  public playEnemyDeath(): void {
    this.tone(290, 65, 0.14, 'sawtooth', 0.08);
  }

  public playExplosion(): void {
    this.tone(150, 38, 0.28, 'sawtooth', 0.14);
    this.tone(95, 32, 0.32, 'square', 0.09);
  }

  public playPlayerHurt(): void {
    this.tone(180, 68, 0.18, 'sawtooth', 0.14);
  }

  public playPickup(isCoin: boolean): void {
    if (isCoin) {
      this.tone(880, 1320, 0.07, 'sine', 0.06);
    } else {
      this.tone(540, 810, 0.06, 'triangle', 0.045);
    }
  }

  public playLevelUp(): void {
    this.tone(440, 554, 0.12, 'triangle', 0.1, 0);
    this.tone(554, 659, 0.12, 'triangle', 0.1, 0.09);
    this.tone(659, 880, 0.22, 'triangle', 0.12, 0.18);
  }

  public playDoorOpen(): void {
    this.tone(330, 660, 0.22, 'sine', 0.09);
    this.tone(660, 990, 0.2, 'triangle', 0.07, 0.1);
  }

  public playBossDeath(): void {
    this.tone(240, 42, 0.45, 'sawtooth', 0.16, 0);
    this.tone(520, 880, 0.25, 'triangle', 0.11, 0.18);
    this.tone(780, 1180, 0.3, 'sine', 0.1, 0.32);
  }

  public playUiTap(): void {
    this.tone(520, 620, 0.045, 'sine', 0.05);
  }
}

export const audio = new ProceduralAudio();
