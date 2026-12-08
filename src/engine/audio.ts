class ChaseAudio {
  private ctx: AudioContext | null = null;
  private muted = false;
  private sirenCooldown = 0;
  private driftCooldown = 0;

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
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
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
    osc.frequency.setValueAtTime(Math.max(25, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public tickCooldowns(dt: number): void {
    if (this.sirenCooldown > 0) this.sirenCooldown = Math.max(0, this.sirenCooldown - dt);
    if (this.driftCooldown > 0) this.driftCooldown = Math.max(0, this.driftCooldown - dt);
  }

  public playSirenPulse(stars: number): void {
    if (this.muted || this.sirenCooldown > 0 || stars <= 0) return;
    this.sirenCooldown = Math.max(0.85, 2.2 - stars * 0.25);
    this.tone(660, 920, 0.2, 'triangle', 0.04, 0);
    this.tone(920, 620, 0.22, 'triangle', 0.04, 0.2);
  }

  public playDriftScreech(): void {
    if (this.muted || this.driftCooldown > 0) return;
    this.driftCooldown = 0.22;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * 0.14);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1450;
    filter.Q.value = 4.5;

    const gain = ctx.createGain();
    gain.gain.value = 0.045;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  public playCrash(heavy = false): void {
    this.tone(heavy ? 150 : 210, 42, heavy ? 0.22 : 0.14, 'sawtooth', heavy ? 0.13 : 0.08);
    this.tone(110, 35, 0.12, 'square', heavy ? 0.08 : 0.04);
  }

  public playExplosion(): void {
    this.tone(160, 32, 0.38, 'sawtooth', 0.16);
    this.tone(95, 28, 0.4, 'square', 0.12, 0.03);
  }

  public playLoot(): void {
    this.tone(740, 1180, 0.08, 'sine', 0.07);
    this.tone(1180, 1480, 0.09, 'triangle', 0.05, 0.06);
  }

  public playNearMiss(): void {
    this.tone(480, 760, 0.09, 'triangle', 0.055);
  }

  public playNitro(): void {
    this.tone(180, 560, 0.28, 'sawtooth', 0.09);
  }

  public playEmp(): void {
    this.tone(980, 180, 0.32, 'sine', 0.11);
    this.tone(420, 90, 0.28, 'triangle', 0.08);
  }

  public playJump(): void {
    this.tone(240, 520, 0.16, 'triangle', 0.07);
  }

  public playExtractSuccess(): void {
    this.tone(523, 659, 0.12, 'triangle', 0.1, 0);
    this.tone(659, 784, 0.12, 'triangle', 0.1, 0.1);
    this.tone(784, 1046, 0.25, 'triangle', 0.12, 0.2);
  }

  public playUiTap(): void {
    this.tone(540, 680, 0.045, 'sine', 0.05);
  }
}

export const audio = new ChaseAudio();
