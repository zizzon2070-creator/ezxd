/**
 * Zero-dependency Procedural Web Audio Synthesizer for Aetherforge.
 * Weight-scaled sound effects with +-8% pitch jitter, rising pentatonic XP chimes,
 * chest roulette ticks, elemental reaction bursts, and boss warning horns.
 */

import type { ElementType } from '../types';

const PENTATONIC_RATIOS = [1.0, 1.125, 1.25, 1.5, 1.667, 2.0, 2.25, 2.5];

export class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private muted = false;
  private masterVol = 0.65;
  private sfxVol = 0.8;
  private musicVol = 0.45;
  private xpStreakCount = 0;
  private lastXpTime = 0;
  private lastHitTime = 0;
  private lastSwingTime = 0;
  private ambientIntervalId: number | null = null;
  private ambientStep = 0;
  private noiseBuffer: AudioBuffer | null = null;

  constructor(initialMuted: boolean = false) {
    this.muted = initialMuted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    const ua = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation;
    if (ua && !ua.hasBeenActive) {
      return;
    }
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.sfxGain.connect(this.masterGain);
        this.musicGain.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);
        this.applyVolumes();
        this.createNoiseBuffer();
      } catch {
        this.ctx = null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const len = Math.floor(sampleRate * 0.4);
    const buf = this.ctx.createBuffer(1, len, sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buf;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolumes();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolumes(master: number, sfx: number, music: number): void {
    this.masterVol = master;
    this.sfxVol = sfx;
    this.musicVol = music;
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.masterVol, now, 0.02);
    this.sfxGain.gain.setTargetAtTime(this.sfxVol, now, 0.02);
    this.musicGain.gain.setTargetAtTime(this.musicVol, now, 0.02);
  }

  private jitter(base: number, range: number = 0.08): number {
    return base * (1 + (Math.random() * 2 - 1) * range);
  }

  private canPlaySfx(): boolean {
    return Boolean(this.ctx && this.sfxGain && !this.muted && this.ctx.state === 'running');
  }

  public startAmbientPulse(): void {
    if (typeof window === 'undefined' || this.ambientIntervalId !== null) return;
    const notes = [110, 130.81, 146.83, 164.81, 196.0, 146.83, 130.81, 98.0];
    this.ambientIntervalId = window.setInterval(() => {
      if (!this.ctx || !this.musicGain || this.muted || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const freq = notes[this.ambientStep % notes.length];
      this.ambientStep++;

      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(340, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.25);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.35);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);
      osc.start(now);
      osc.stop(now + 1.4);
    }, 1200);
  }

  public stopAmbientPulse(): void {
    if (this.ambientIntervalId !== null && typeof window !== 'undefined') {
      window.clearInterval(this.ambientIntervalId);
      this.ambientIntervalId = null;
    }
  }

  public playWeaponFire(element: ElementType): void {
    if (!this.canPlaySfx()) return;
    const now = this.ctx!.currentTime;
    if (now - this.lastSwingTime < 0.045) return;
    this.lastSwingTime = now;

    const osc = this.ctx!.createOscillator();
    const gain = this.ctx!.createGain();

    let startFreq = 260;
    let endFreq = 110;
    let wave: OscillatorType = 'triangle';

    switch (element) {
      case 'pyro':
        startFreq = 220;
        endFreq = 85;
        wave = 'sawtooth';
        break;
      case 'volt':
        startFreq = 640;
        endFreq = 240;
        wave = 'square';
        break;
      case 'cryo':
        startFreq = 520;
        endFreq = 320;
        wave = 'sine';
        break;
      case 'void':
        startFreq = 190;
        endFreq = 75;
        wave = 'sawtooth';
        break;
      case 'arcane':
        startFreq = 460;
        endFreq = 290;
        wave = 'sine';
        break;
      default:
        break;
    }

    osc.type = wave;
    osc.frequency.setValueAtTime(this.jitter(startFreq), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, this.jitter(endFreq)), now + 0.09);

    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);

    osc.connect(gain);
    gain.connect(this.sfxGain!);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playHit(isCrit: boolean, isSuperCrit: boolean, isKill: boolean): void {
    if (!this.canPlaySfx()) return;
    const now = this.ctx!.currentTime;
    if (!isCrit && !isKill && now - this.lastHitTime < 0.032) return;
    this.lastHitTime = now;

    const osc = this.ctx!.createOscillator();
    const gain = this.ctx!.createGain();

    const baseFreq = isSuperCrit ? 680 : isCrit ? 480 : isKill ? 240 : 170;
    osc.type = isCrit ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(this.jitter(baseFreq), now);
    osc.frequency.exponentialRampToValueAtTime(isCrit ? 190 : 65, now + (isKill ? 0.12 : 0.065));

    const vol = isSuperCrit ? 0.14 : isCrit ? 0.1 : isKill ? 0.08 : 0.045;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (isKill ? 0.13 : 0.07));

    osc.connect(gain);
    gain.connect(this.sfxGain!);
    osc.start(now);
    osc.stop(now + 0.14);

    if (isKill && this.noiseBuffer) {
      const noise = this.ctx!.createBufferSource();
      const nFilter = this.ctx!.createBiquadFilter();
      const nGain = this.ctx!.createGain();
      noise.buffer = this.noiseBuffer;
      nFilter.type = 'bandpass';
      nFilter.frequency.setValueAtTime(this.jitter(720, 0.15), now);
      nGain.gain.setValueAtTime(0.04, now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      noise.connect(nFilter);
      nFilter.connect(nGain);
      nGain.connect(this.sfxGain!);
      noise.start(now);
      noise.stop(now + 0.09);
    }
  }

  public playXpPickup(): void {
    if (!this.canPlaySfx()) return;
    const now = this.ctx!.currentTime;
    if (now - this.lastXpTime > 0.75) {
      this.xpStreakCount = 0;
    } else {
      this.xpStreakCount = Math.min(24, this.xpStreakCount + 1);
    }
    this.lastXpTime = now;

    const ratio = PENTATONIC_RATIOS[this.xpStreakCount % PENTATONIC_RATIOS.length];
    const octaveBoost = this.xpStreakCount >= 8 ? 1.5 : 1.0;
    const freq = 523.25 * ratio * (octaveBoost > 1 ? 1.18 : 1.0);

    const osc = this.ctx!.createOscillator();
    const gain = this.ctx!.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.15, now + 0.06);

    gain.gain.setValueAtTime(0.055, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    osc.connect(gain);
    gain.connect(this.sfxGain!);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playReaction(): void {
    if (!this.canPlaySfx()) return;
    const now = this.ctx!.currentTime;
    const freqs = [330, 495, 660];
    freqs.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(this.jitter(f, 0.05), now + idx * 0.025);
      osc.frequency.exponentialRampToValueAtTime(f * 0.55, now + idx * 0.025 + 0.16);
      gain.gain.setValueAtTime(0.055, now + idx * 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.025 + 0.17);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(now + idx * 0.025);
      osc.stop(now + idx * 0.025 + 0.18);
    });
  }

  public playDash(): void {
    if (!this.canPlaySfx() || !this.noiseBuffer) return;
    const now = this.ctx!.currentTime;
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx!.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(900, now);
    filter.frequency.exponentialRampToValueAtTime(240, now + 0.18);

    const gain = this.ctx!.createGain();
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain!);
    src.start(now);
    src.stop(now + 0.2);
  }

  public playPlayerHurt(): void {
    if (!this.canPlaySfx()) return;
    const now = this.ctx!.currentTime;
    const osc = this.ctx!.createOscillator();
    const gain = this.ctx!.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.22);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(gain);
    gain.connect(this.sfxGain!);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playLevelUp(): void {
    if (!this.canPlaySfx()) return;
    const now = this.ctx!.currentTime;
    const chord = [440, 554.37, 659.25, 880];
    chord.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playChestTick(step: number): void {
    if (!this.canPlaySfx()) return;
    const now = this.ctx!.currentTime;
    const osc = this.ctx!.createOscillator();
    const gain = this.ctx!.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(380 + (step % 8) * 55, now);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    osc.connect(gain);
    gain.connect(this.sfxGain!);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  public playChestJackpot(isMythic: boolean): void {
    if (!this.canPlaySfx()) return;
    const now = this.ctx!.currentTime;
    const notes = isMythic ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [440, 554.37, 659.25, 880];
    notes.forEach((f, i) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.065;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }

  public playBossWarning(): void {
    if (!this.canPlaySfx()) return;
    const now = this.ctx!.currentTime;
    [0, 0.28].forEach((offset) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sawtooth';
      const t = now + offset;
      osc.frequency.setValueAtTime(98, t);
      osc.frequency.linearRampToValueAtTime(82, t + 0.24);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.28);
    });
  }

  public playFeverTrigger(): void {
    if (!this.canPlaySfx()) return;
    const now = this.ctx!.currentTime;
    const notes = [330, 440, 554.37, 659.25, 880];
    notes.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'sawtooth';
      const t = now + idx * 0.035;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.075, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.28);
      osc.connect(gain);
      gain.connect(this.sfxGain!);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }
}
