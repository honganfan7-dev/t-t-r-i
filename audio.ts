import { EraId } from './types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private sfxEnabled = true;
  private bgmEnabled = true;
  private sfxVolume = 0.75;
  private bgmVolume = 0.45;
  private vibrationEnabled = true;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private currentScale: number[] = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25];
  private isPlayingBgm = false;

  public configure(opts: {
    sfxEnabled: boolean;
    bgmEnabled: boolean;
    sfxVolume: number;
    bgmVolume: number;
    vibration: boolean;
  }) {
    this.sfxEnabled = opts.sfxEnabled;
    this.bgmEnabled = opts.bgmEnabled;
    this.sfxVolume = opts.sfxVolume;
    this.bgmVolume = opts.bgmVolume;
    this.vibrationEnabled = opts.vibration;

    if (!this.bgmEnabled) {
      this.stopBgm();
    }
  }

  public unlock() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  public startBgm(era: EraId, scale: number[]) {
    this.currentScale = scale;
    if (!this.bgmEnabled || !this.ctx) return;
    if (this.isPlayingBgm) return;
    this.isPlayingBgm = true;
    this.bgmStep = 0;

    const tempoMs = era === 'tran' ? 390 : era === 'hai_ba_trung' ? 420 : 480;
    const motif = [0, 2, 3, 2, 4, 3, 2, 1, 0, 1, 2, 4, 5, 4, 3, 2];

    this.bgmTimer = window.setInterval(() => {
      if (!this.bgmEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const step = this.bgmStep++;
      const now = this.ctx.currentTime;

      // Trống trận heartbeat on strong beats
      if (step % 4 === 0) {
        this.playDrumInternal(now, step % 8 === 0 ? 78 : 66, this.bgmVolume * 0.24, 0.24);
      } else if (step % 4 === 2 && era === 'tran') {
        this.playDrumInternal(now, 96, this.bgmVolume * 0.14, 0.15);
      }

      // Đàn tranh / ngũ cung plucked note
      const noteIdx = motif[step % motif.length];
      if (step % 2 === 0 || step % 7 === 3) {
        const freq = this.currentScale[noteIdx % this.currentScale.length];
        this.playPluckInternal(now, freq, this.bgmVolume * 0.11, 0.55);
      }

      // Occasional bronze gong accent every 16 beats
      if (step % 16 === 0) {
        this.playGongInternal(now, era === 'tran' ? 110 : 130, this.bgmVolume * 0.08, 1.8);
      }
    }, tempoMs);
  }

  public stopBgm() {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.isPlayingBgm = false;
  }

  public vibrate(ms: number | number[]) {
    if (!this.vibrationEnabled) return;
    try {
      navigator.vibrate?.(ms);
    } catch {
      // ignore unsupported
    }
  }

  private playDrumInternal(time: number, freq: number, gainVal: number, dur: number) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq * 1.45, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.52, time + dur);
    g.gain.setValueAtTime(gainVal, time);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private playPluckInternal(time: number, freq: number, gainVal: number, dur: number) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, time);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.992, time + dur);
    g.gain.setValueAtTime(0.001, time);
    g.gain.linearRampToValueAtTime(gainVal, time + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, time + dur);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }

  private playGongInternal(time: number, freq: number, gainVal: number, dur: number) {
    if (!this.ctx) return;
    const ratios = [1, 1.41, 2.02, 2.76];
    for (const r of ratios) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq * r, time);
      g.gain.setValueAtTime(gainVal / r, time);
      g.gain.exponentialRampToValueAtTime(0.0008, time + dur);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(time);
      osc.stop(time + dur + 0.04);
    }
  }

  public playHit(heavy = false, crit = false) {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const jitter = 0.92 + Math.random() * 0.16;
    const vol = this.sfxVolume * (heavy ? 0.25 : 0.12);

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = heavy ? 'sawtooth' : 'square';
    osc.frequency.setValueAtTime((crit ? 320 : heavy ? 150 : 210) * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + (heavy ? 0.16 : 0.07));
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.18 : 0.08));
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);

    if (heavy) this.vibrate(22);
  }

  public playBlock() {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(640 + Math.random() * 90, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.09);
    g.gain.setValueAtTime(this.sfxVolume * 0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playShoot(kind: 'arrow' | 'bolt' | 'fire_lance' | 'rock' | 'wave' = 'arrow') {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = kind === 'fire_lance' ? 'sawtooth' : 'triangle';
    const startFreq = kind === 'fire_lance' ? 280 : kind === 'bolt' ? 520 : 410;
    osc.frequency.setValueAtTime(startFreq * (0.94 + Math.random() * 0.12), now);
    osc.frequency.exponentialRampToValueAtTime(110, now + (kind === 'fire_lance' ? 0.22 : 0.09));
    g.gain.setValueAtTime(this.sfxVolume * (kind === 'fire_lance' ? 0.16 : 0.08), now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (kind === 'fire_lance' ? 0.24 : 0.1));
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  }

  public playSpawn() {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    this.playDrumInternal(this.ctx.currentTime, 118, this.sfxVolume * 0.22, 0.18);
  }

  public playSkill(isUltimate = false) {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.playGongInternal(now, isUltimate ? 146.83 : 196, this.sfxVolume * (isUltimate ? 0.22 : 0.14), isUltimate ? 1.5 : 0.8);
    this.playDrumInternal(now, 88, this.sfxVolume * 0.32, 0.35);
    this.vibrate(isUltimate ? [35, 25, 60] : 30);
  }

  public playBossRoar() {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.linearRampToValueAtTime(62, now + 0.65);
    g.gain.setValueAtTime(this.sfxVolume * 0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    osc.connect(g);
    g.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.75);
    this.vibrate([45, 30, 45]);
  }

  public playHarvest() {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    this.playPluckInternal(this.ctx.currentTime, 523.25, this.sfxVolume * 0.08, 0.2);
  }

  public playClick() {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    this.playPluckInternal(now, 392, this.sfxVolume * 0.1, 0.1);
  }

  public playVictory() {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [261.63, 329.63, 392.0, 523.25, 659.25];
    notes.forEach((n, idx) => {
      this.playPluckInternal(now + idx * 0.11, n, this.sfxVolume * 0.16, 0.75);
    });
    this.playGongInternal(now + 0.45, 130.81, this.sfxVolume * 0.2, 2.2);
  }

  public playDefeat() {
    if (!this.sfxEnabled || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const notes = [293.66, 261.63, 220.0, 174.61];
    notes.forEach((n, idx) => {
      this.playPluckInternal(now + idx * 0.18, n, this.sfxVolume * 0.15, 0.65);
    });
  }
}

export const soundEngine = new SoundEngine();
