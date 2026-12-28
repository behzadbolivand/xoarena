import type { AudioSettings } from './types';

/**
 * Pure Web Audio API synthesizer for XO ARENA.
 * Independent SFX & BGM toggles/volumes + optional vibration, zero external assets.
 */
class ArenaAudioEngine {
  private ctx: AudioContext | null = null;
  private bgmGain: GainNode | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private settings: AudioSettings = {
    sfxEnabled: true,
    sfxVolume: 0.7,
    bgmEnabled: false,
    bgmVolume: 0.25,
    vibrationEnabled: true,
  };

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public updateSettings(next: AudioSettings): void {
    this.settings = { ...next };
    if (this.bgmGain && this.ctx) {
      this.bgmGain.gain.setTargetAtTime(
        this.settings.bgmEnabled ? this.settings.bgmVolume * 0.12 : 0,
        this.ctx.currentTime,
        0.15
      );
    }
    if (this.settings.bgmEnabled) {
      this.startBgm();
    } else {
      this.stopBgm();
    }
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && this.settings.bgmEnabled) {
      this.startBgm();
    }
  }

  private vibrate(pattern: number | number[]): void {
    if (!this.settings.vibrationEnabled) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignore on unsupported devices
      }
    }
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType,
    volumeMultiplier = 1,
    endFreq?: number,
    delaySec = 0
  ): void {
    if (!this.settings.sfxEnabled || this.settings.sfxVolume <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);
    }

    const peak = Math.min(0.45, this.settings.sfxVolume * 0.22 * volumeMultiplier);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public playTap(): void {
    this.playTone(540, 0.055, 'triangle', 0.45, 420);
  }

  public playPlaceMark(mark: 'X' | 'O'): void {
    if (mark === 'X') {
      this.playTone(460, 0.095, 'triangle', 0.9, 690);
      this.playTone(920, 0.05, 'sine', 0.35, 780, 0.015);
    } else {
      this.playTone(340, 0.12, 'sine', 0.95, 290);
      this.playTone(510, 0.08, 'sine', 0.3, 480, 0.02);
    }
    this.vibrate(14);
  }

  public playInvalid(): void {
    this.playTone(185, 0.11, 'sawtooth', 0.35, 130);
    this.vibrate([20, 30, 20]);
  }

  public playWin(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.28, 'triangle', 0.75, n * 1.005, idx * 0.075);
    });
    this.vibrate([25, 40, 50]);
  }

  public playDraw(): void {
    this.playTone(392, 0.2, 'sine', 0.65, 369.99, 0);
    this.playTone(329.63, 0.26, 'sine', 0.65, 311.13, 0.12);
    this.vibrate(25);
  }

  public playWarningTick(): void {
    this.playTone(880, 0.045, 'square', 0.22, 740);
  }

  public startBgm(): void {
    if (this.bgmTimer !== null) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (!this.bgmGain) {
      this.bgmGain = ctx.createGain();
      this.bgmGain.gain.value = this.settings.bgmEnabled ? this.settings.bgmVolume * 0.12 : 0;
      this.bgmGain.connect(ctx.destination);
    }

    // Calm minimalist ambient progression in D dorian/minor pentatonic
    const chords = [
      [146.83, 220.0, 293.66], // D
      [174.61, 220.0, 261.63], // F
      [130.81, 196.0, 261.63], // C
      [164.81, 220.0, 246.94], // Am/E
    ];

    const triggerChord = () => {
      if (!this.settings.bgmEnabled || !this.ctx || !this.bgmGain) return;
      const now = this.ctx.currentTime;
      const notes = chords[this.bgmStep % chords.length];
      this.bgmStep++;

      notes.forEach((freq, idx) => {
        if (!this.ctx || !this.bgmGain) return;
        const osc = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(idx === 0 ? 0.45 : 0.25, now + 0.8);
        env.gain.linearRampToValueAtTime(0.0001, now + 3.4);
        osc.connect(env);
        env.connect(this.bgmGain);
        osc.start(now);
        osc.stop(now + 3.6);
      });
    };

    triggerChord();
    this.bgmTimer = window.setInterval(triggerChord, 3200);
  }

  public stopBgm(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }
}

export const arenaAudio = new ArenaAudioEngine();
