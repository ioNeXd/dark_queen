/**
 * Procedural Web Audio Engine for DARK QUEEN (Glitch-Free Lookahead Scheduler).
 * - 4 independent gain buses: Master, Music, Card/Ritual SFX, Board/Piece SFX
 * - Hardware-clock 140ms Lookahead Scheduler (zero setInterval jitter or catch-up bursts)
 * - Shared Distortion Bus + Master DynamicsCompressor (zero per-note WaveShaper allocation or clipping)
 * - Automatic node cleanup on `.onended` and visibility-change resync
 * - 3-tier adaptive soundtrack:
 *    1) ambient     — D Harmonic Minor Baroque Harpsichord + Pipe Organ drone
 *    2) tension     — Accelerated Harpsichord + Dark Bass + Cathedral Timpani
 *    3) gothic_rock — Castlevania-inspired ~140 BPM Baroque Gothic Rock
 */

import type { AudioSettings, MusicMood, SfxId } from '../game/types';

// Frequencies in Hz for D Harmonic Minor (D, E, F, G, A, Bb, C#) across octaves 2–5
const NOTE: Record<string, number> = {
  D2: 73.42,
  E2: 82.41,
  F2: 87.31,
  G2: 98.0,
  A2: 110.0,
  Bb2: 116.54,
  Cs3: 138.59,
  D3: 146.83,
  E3: 164.81,
  F3: 174.61,
  G3: 196.0,
  A3: 220.0,
  Bb3: 233.08,
  Cs4: 277.18,
  D4: 293.66,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  Bb4: 466.16,
  Cs5: 554.37,
  D5: 587.33,
  E5: 659.25,
  F5: 698.46,
  A5: 880.0,
};

const AMBIENT_ARP = [
  'D4', 'F4', 'A4', 'D5', 'A4', 'F4', 'Bb4', 'A4',
  'G4', 'Bb4', 'D5', 'G4', 'A4', 'Cs5', 'E5', 'A4',
];

const GOTHIC_ROCK_LEAD: (string | null)[] = [
  'D5', null, 'F5', 'E5', 'D5', 'Cs5', 'D5', 'A4',
  'Bb4', null, 'A4', 'G4', 'A4', null, null, null,
  'D5', 'F5', 'A5', 'F5', 'E5', 'D5', 'Cs5', 'E5',
  'D5', null, 'A4', 'F4', 'D4', null, 'A4', 'Cs5',
];

const GOTHIC_ROCK_BASS: string[] = [
  'D2', 'D2', 'D3', 'D2', 'D2', 'D2', 'F2', 'E2',
  'Bb2', 'Bb2', 'Bb2', 'A2', 'A2', 'A2', 'Cs3', 'A2',
  'D2', 'D2', 'D3', 'D2', 'G2', 'G2', 'Bb2', 'G2',
  'A2', 'A2', 'E2', 'A2', 'D2', 'D2', 'A2', 'Cs3',
];

const GOTHIC_ROCK_ARP: string[] = [
  'D4', 'F4', 'A4', 'D5', 'A4', 'F4', 'D4', 'F4',
  'Bb3', 'D4', 'F4', 'Bb4', 'A3', 'Cs4', 'E4', 'A4',
  'D4', 'F4', 'A4', 'D5', 'G4', 'Bb4', 'D5', 'G4',
  'A4', 'Cs5', 'E5', 'Cs5', 'D4', 'F4', 'A4', 'E4',
];

function makeDistortionCurve(amount: number): Float32Array<ArrayBuffer> {
  const samples = 512;
  const buffer = new ArrayBuffer(samples * 4);
  const curve = new Float32Array(buffer);
  const deg = Math.PI / 180;
  for (let i = 0; i < samples; i += 1) {
    const x = (i * 2) / samples - 1;
    curve[i] = ((3 + amount) * x * 20 * deg) / (Math.PI + amount * Math.abs(x));
  }
  return curve;
}

class DarkQueenSoundEngine {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private cardGain: GainNode | null = null;
  private boardGain: GainNode | null = null;
  private guitarMusicBus: GainNode | null = null;
  private guitarCardBus: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private settings: AudioSettings = {
    masterVolume: 0.72,
    musicVolume: 0.45,
    cardVolume: 0.8,
    boardVolume: 0.85,
    muted: false,
  };

  private currentMood: MusicMood = 'ambient';
  private schedulerTimer: number | null = null;
  private nextStepTime = 0;
  private stepIndex = 0;
  private isMusicPlaying = false;
  private visibilityBound = false;

  private readonly LOOKAHEAD_SEC = 0.14;
  private readonly PUMP_MS = 30;

  private getStepDurationSec(mood: MusicMood): number {
    if (mood === 'gothic_rock') return 0.107; // ~140 BPM 16th notes
    if (mood === 'tension') return 0.185;
    return 0.34;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx({ latencyHint: 'playback' });

      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.setValueAtTime(-14, this.ctx.currentTime);
      this.compressor.knee.setValueAtTime(18, this.ctx.currentTime);
      this.compressor.ratio.setValueAtTime(4, this.ctx.currentTime);
      this.compressor.attack.setValueAtTime(0.005, this.ctx.currentTime);
      this.compressor.release.setValueAtTime(0.12, this.ctx.currentTime);

      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.cardGain = this.ctx.createGain();
      this.boardGain = this.ctx.createGain();

      this.musicGain.connect(this.compressor);
      this.cardGain.connect(this.compressor);
      this.boardGain.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      // Shared Cathedral Chamber Echo Send Bus (allocated ONCE — rich gothic acoustic tail at ~0 CPU)
      const echoInput = this.ctx.createGain();
      const echoDelay = this.ctx.createDelay(0.5);
      echoDelay.delayTime.setValueAtTime(0.185, this.ctx.currentTime);
      const echoDamping = this.ctx.createBiquadFilter();
      echoDamping.type = 'lowpass';
      echoDamping.frequency.setValueAtTime(1850, this.ctx.currentTime);
      const echoFeedback = this.ctx.createGain();
      echoFeedback.gain.setValueAtTime(0.28, this.ctx.currentTime);
      const echoReturn = this.ctx.createGain();
      echoReturn.gain.setValueAtTime(0.22, this.ctx.currentTime);

      echoInput.connect(echoDelay);
      echoDelay.connect(echoDamping);
      echoDamping.connect(echoFeedback);
      echoFeedback.connect(echoDelay);
      echoDamping.connect(echoReturn);
      echoReturn.connect(this.compressor);

      const musicEchoSend = this.ctx.createGain();
      musicEchoSend.gain.setValueAtTime(0.18, this.ctx.currentTime);
      this.musicGain.connect(musicEchoSend);
      musicEchoSend.connect(echoInput);

      const cardEchoSend = this.ctx.createGain();
      cardEchoSend.gain.setValueAtTime(0.26, this.ctx.currentTime);
      this.cardGain.connect(cardEchoSend);
      cardEchoSend.connect(echoInput);

      // Shared guitar distortion buses (allocated ONCE — prevents per-note CPU spikes!)
      const curve = makeDistortionCurve(55);
      this.guitarMusicBus = this.createGuitarBus(this.ctx, this.musicGain, curve);
      this.guitarCardBus = this.createGuitarBus(this.ctx, this.cardGain, curve);

      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      this.applyVolumes();
    }

    if (!this.visibilityBound && typeof document !== 'undefined') {
      this.visibilityBound = true;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && this.ctx && this.isMusicPlaying) {
          this.nextStepTime = this.ctx.currentTime + 0.06;
        }
      });
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        /* wait for next user gesture */
      });
    }
    return this.ctx;
  }

  private createGuitarBus(
    ctx: AudioContext,
    dest: AudioNode,
    curve: Float32Array<ArrayBuffer>,
  ): GainNode {
    const input = ctx.createGain();
    const shaper = ctx.createWaveShaper();
    shaper.curve = curve;
    shaper.oversample = 'none';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2100, ctx.currentTime);
    input.connect(shaper);
    shaper.connect(filter);
    filter.connect(dest);
    return input;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 1.2);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (ctx && this.isMusicPlaying && this.nextStepTime < ctx.currentTime) {
      this.nextStepTime = ctx.currentTime + 0.05;
    }
  }

  public updateSettings(next: AudioSettings): void {
    this.settings = { ...next };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.cardGain || !this.boardGain) {
      return;
    }
    const now = this.ctx.currentTime;
    const master = this.settings.muted ? 0 : this.settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(master, now, 0.03);
    this.musicGain.gain.setTargetAtTime(this.settings.musicVolume * 0.55, now, 0.05);
    this.cardGain.gain.setTargetAtTime(this.settings.cardVolume * 0.85, now, 0.03);
    this.boardGain.gain.setTargetAtTime(this.settings.boardVolume * 0.85, now, 0.03);
  }

  public startMusic(mood: MusicMood = 'ambient'): void {
    this.currentMood = mood;
    if (this.isMusicPlaying) {
      return;
    }
    this.isMusicPlaying = true;
    this.stepIndex = 0;
    const ctx = this.ctx;
    this.nextStepTime = ctx ? ctx.currentTime + 0.05 : 0;
    this.ensurePumpRunning();
  }

  public setMusicMood(mood: MusicMood): void {
    if (this.currentMood === mood) return;
    this.currentMood = mood;
    // Smoothly continue on the next scheduled beat without resetting or overlapping timers!
  }

  public stopMusic(): void {
    this.isMusicPlaying = false;
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  private ensurePumpRunning(): void {
    if (typeof window === 'undefined' || this.schedulerTimer !== null) return;
    this.schedulerTimer = window.setInterval(() => {
      this.pumpScheduler();
    }, this.PUMP_MS);
  }

  private pumpScheduler(): void {
    if (!this.isMusicPlaying) return;
    if (this.settings.muted || this.settings.musicVolume <= 0.01) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.musicGain) return;

    const now = ctx.currentTime;
    // Guard against stale clock after suspend/tab-switch so we NEVER fire a burst of catch-up notes!
    if (this.nextStepTime === 0 || this.nextStepTime < now - 0.12 || this.nextStepTime > now + 1.5) {
      this.nextStepTime = now + 0.05;
    }

    let safetyCounter = 0;
    while (this.nextStepTime < now + this.LOOKAHEAD_SEC && safetyCounter < 4) {
      this.scheduleStepAt(ctx, this.musicGain, this.stepIndex, this.nextStepTime);
      this.stepIndex = (this.stepIndex + 1) % 32;
      this.nextStepTime += this.getStepDurationSec(this.currentMood);
      safetyCounter += 1;
    }
  }

  private scheduleStepAt(ctx: AudioContext, dest: AudioNode, step: number, time: number): void {
    if (this.currentMood === 'ambient') {
      const noteKey = AMBIENT_ARP[step % AMBIENT_ARP.length];
      this.playHarpsichordNote(ctx, dest, NOTE[noteKey], time, 0.32, 0.14);
      if (step % 8 === 0) {
        const bassKey = step < 16 ? 'D2' : step < 24 ? 'Bb2' : 'A2';
        const bass = NOTE[bassKey];
        if (bass) {
          this.playOrganChord(ctx, dest, [bass, bass * 1.5], time, 2.1, 0.09);
        }
      }
      return;
    }

    if (this.currentMood === 'tension') {
      const noteKey = AMBIENT_ARP[step % AMBIENT_ARP.length];
      this.playHarpsichordNote(ctx, dest, NOTE[noteKey], time, 0.22, 0.17);
      if (step % 4 === 0) {
        this.playKick(ctx, dest, time, 0.24, 92);
      }
      if (step % 8 === 0) {
        const bassKey = step < 16 ? 'D2' : 'Bb2';
        const bass = NOTE[bassKey];
        if (bass) {
          this.playOrganChord(ctx, dest, [bass, bass * 2], time, 1.25, 0.12);
        }
      }
      return;
    }

    // Castlevania-inspired Baroque Gothic Rock (~140 BPM)
    const bassFreq = NOTE[GOTHIC_ROCK_BASS[step]];
    const arpFreq = NOTE[GOTHIC_ROCK_ARP[step]];
    const leadKey = GOTHIC_ROCK_LEAD[step];

    // Driving harpsichord 16th arpeggio
    this.playHarpsichordNote(ctx, dest, arpFreq, time, 0.11, 0.11);

    // Heavy bass & distorted guitar palm-mute on 8th steps (via shared distortion bus!)
    if (step % 2 === 0 && bassFreq) {
      if (this.guitarMusicBus) {
        this.playDistortedGuitar(ctx, this.guitarMusicBus, bassFreq * 2, time, 0.17, 0.13);
      }
      this.playBassNote(ctx, dest, bassFreq, time, 0.18, 0.19);
    }

    // Baroque pipe organ melody
    if (leadKey && NOTE[leadKey]) {
      const lead = NOTE[leadKey];
      this.playOrganChord(ctx, dest, [lead, lead * 0.5], time, 0.24, 0.12);
    }

    // Gothic Rock drum kit
    const barStep = step % 16;
    if (barStep === 0 || barStep === 6 || barStep === 8 || barStep === 14) {
      this.playKick(ctx, dest, time, 0.32, 125);
    }
    if (barStep === 4 || barStep === 12) {
      this.playSnare(ctx, dest, time, 0.2);
    }
    if (barStep % 2 === 0) {
      this.playHiHat(ctx, dest, time, barStep % 4 === 2 ? 0.075 : 0.04);
    }
  }

  private playHarpsichordNote(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number | undefined,
    start: number,
    dur: number,
    vol: number,
  ): void {
    if (!freq || !Number.isFinite(freq) || freq <= 0) return;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(freq, start);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(Math.min(8000, freq * 3.0), start);
    filter.Q.setValueAtTime(2.0, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.onended = () => {
      osc.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  private playOrganChord(
    ctx: AudioContext,
    dest: AudioNode,
    freqs: number[],
    start: number,
    dur: number,
    vol: number,
  ): void {
    const valid = freqs.filter((f) => Number.isFinite(f) && f > 0);
    if (valid.length === 0) return;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1750, start);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.02);
    gain.gain.setValueAtTime(vol * 0.85, start + Math.max(0.03, dur - 0.08));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    filter.connect(gain);
    gain.connect(dest);

    let remaining = valid.length;
    for (const f of valid) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, start);
      osc.connect(filter);
      osc.onended = () => {
        osc.disconnect();
        remaining -= 1;
        if (remaining <= 0) {
          filter.disconnect();
          gain.disconnect();
        }
      };
      osc.start(start);
      osc.stop(start + dur + 0.02);
    }
  }

  private playDistortedGuitar(
    ctx: AudioContext,
    guitarBus: AudioNode,
    freq: number,
    start: number,
    dur: number,
    vol: number,
  ): void {
    if (!Number.isFinite(freq) || freq <= 0) return;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'sawtooth';
    osc2.type = 'sawtooth';
    osc1.frequency.setValueAtTime(freq, start);
    osc2.frequency.setValueAtTime(freq * 1.498, start); // Power chord 5th

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(guitarBus);

    let done = 0;
    const cleanup = () => {
      done += 1;
      if (done >= 2) {
        osc1.disconnect();
        osc2.disconnect();
        gain.disconnect();
      }
    };
    osc1.onended = cleanup;
    osc2.onended = cleanup;

    osc1.start(start);
    osc2.start(start);
    osc1.stop(start + dur + 0.02);
    osc2.stop(start + dur + 0.02);
  }

  private playBassNote(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    start: number,
    dur: number,
    vol: number,
  ): void {
    if (!Number.isFinite(freq) || freq <= 0) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(dest);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  private playKick(ctx: AudioContext, dest: AudioNode, start: number, vol: number, startHz: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, start);
    osc.frequency.exponentialRampToValueAtTime(38, start + 0.11);
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.14);
    osc.connect(gain);
    gain.connect(dest);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(start);
    osc.stop(start + 0.15);
  }

  private playSnare(ctx: AudioContext, dest: AudioNode, start: number, vol: number): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(1100, start);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.12);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    src.start(start);
    src.stop(start + 0.13);
  }

  private playHiHat(ctx: AudioContext, dest: AudioNode, start: number, vol: number): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(7000, start);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.04);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    src.start(start);
    src.stop(start + 0.05);
  }

  private playNoiseBurst(
    ctx: AudioContext,
    dest: AudioNode,
    start: number,
    dur: number,
    filterType: BiquadFilterType,
    freq: number,
    vol: number,
  ): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(freq, start);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.onended = () => {
      src.disconnect();
      filter.disconnect();
      gain.disconnect();
    };
    src.start(start);
    src.stop(start + dur + 0.02);
  }

  /** Play any SFX from the catalog / board with micro-pitch variance */
  public playSfx(sfxId: SfxId): void {
    const ctx = this.ensureContext();
    if (!ctx || this.settings.muted || !this.cardGain || !this.boardGain) return;
    const now = ctx.currentTime + 0.008;
    const variance = 0.93 + Math.random() * 0.14;

    const isBoard =
      sfxId === 'piece_move' ||
      sfxId === 'piece_capture' ||
      sfxId === 'castle_march' ||
      sfxId === 'check_bell' ||
      sfxId === 'blood_decree_bell' ||
      sfxId === 'turn_notify' ||
      sfxId === 'timer_tick';
    const bus = isBoard ? this.boardGain : this.cardGain;

    switch (sfxId) {
      case 'piece_move': {
        this.playKick(ctx, bus, now, 0.34, 195 * variance);
        this.playNoiseBurst(ctx, bus, now, 0.04, 'bandpass', 1800 * variance, 0.18);
        break;
      }
      case 'castle_march': {
        this.playKick(ctx, bus, now, 0.38, 175 * variance);
        this.playKick(ctx, bus, now + 0.1, 0.34, 210 * variance);
        this.playHarpsichordNote(ctx, bus, 293.66, now + 0.05, 0.25, 0.18);
        this.playHarpsichordNote(ctx, bus, 440, now + 0.13, 0.32, 0.18);
        break;
      }
      case 'piece_capture': {
        this.playKick(ctx, bus, now, 0.5, 160 * variance);
        this.playNoiseBurst(ctx, bus, now, 0.09, 'bandpass', 2600 * variance, 0.3);
        this.playHarpsichordNote(ctx, bus, 146.8 * variance, now + 0.02, 0.24, 0.22);
        break;
      }
      case 'turn_notify': {
        // Crisp, unmistakable 3-note ascending gothic chime + resonant bell (~50% tighter duration)
        this.playCathedralBell(ctx, bus, 587.33, now, 0.36, 0.44);
        this.playHarpsichordNote(ctx, bus, 587.33, now, 0.14, 0.42);
        this.playHarpsichordNote(ctx, bus, 739.99, now + 0.05, 0.18, 0.46);
        this.playCathedralBell(ctx, bus, 880, now + 0.09, 0.52, 0.5);
        this.playHarpsichordNote(ctx, bus, 1174.66, now + 0.1, 0.26, 0.34);
        break;
      }
      case 'timer_tick': {
        this.playHarpsichordNote(ctx, bus, 659.25, now, 0.07, 0.12);
        break;
      }
      case 'blood_sacrifice': {
        this.playOrganChord(ctx, bus, [146.83, 174.61, 220], now, 0.55, 0.22);
        this.playKick(ctx, bus, now + 0.04, 0.4, 115);
        break;
      }
      case 'check_bell': {
        this.playCathedralBell(ctx, bus, 220, now, 1.35, 0.38);
        break;
      }
      case 'blood_decree_bell': {
        this.playCathedralBell(ctx, bus, 146.83, now, 2.2, 0.5);
        this.playCathedralBell(ctx, bus, 174.61, now + 0.28, 1.9, 0.34);
        break;
      }
      case 'card_draw': {
        this.playNoiseBurst(ctx, bus, now, 0.11, 'bandpass', 3200 * variance, 0.16);
        break;
      }
      case 'card_burn': {
        this.playNoiseBurst(ctx, bus, now, 0.35, 'bandpass', 2100, 0.25);
        this.playNoiseBurst(ctx, bus, now + 0.1, 0.28, 'highpass', 4200, 0.18);
        this.playHarpsichordNote(ctx, bus, 138.59, now + 0.05, 0.35, 0.14);
        break;
      }
      case 'iron_maiden': {
        this.playCathedralBell(ctx, bus, 330 * variance, now, 0.55, 0.32);
        this.playNoiseBurst(ctx, bus, now, 0.14, 'highpass', 3600, 0.32);
        this.playCathedralBell(ctx, bus, 196 * variance, now + 0.08, 0.6, 0.28);
        break;
      }
      case 'belfry_crash': {
        this.playKick(ctx, bus, now, 0.6, 95);
        this.playNoiseBurst(ctx, bus, now, 0.45, 'lowpass', 950, 0.44);
        this.playCathedralBell(ctx, bus, 155, now + 0.05, 1.1, 0.35);
        break;
      }
      case 'sovereign_march': {
        if (this.guitarCardBus) {
          this.playDistortedGuitar(ctx, this.guitarCardBus, 146.83, now, 0.65, 0.28);
        }
        this.playOrganChord(ctx, bus, [293.66, 349.23, 440, 587.33], now, 0.8, 0.25);
        this.playCathedralBell(ctx, bus, 293.66, now + 0.08, 1.2, 0.24);
        break;
      }
      case 'ossuary_rise': {
        const notes = [146.83, 174.61, 220, 293.66, 349.23];
        notes.forEach((f, idx) => {
          this.playHarpsichordNote(ctx, bus, f, now + idx * 0.06, 0.35, 0.2);
        });
        this.playOrganChord(ctx, bus, [146.83, 220, 293.66], now + 0.1, 0.9, 0.18);
        break;
      }
      case 'aegis_chime':
      case 'star_chime':
      case 'wheel_harp': {
        const notes = [293.66, 440, 554.37, 587.33];
        notes.forEach((f, idx) => {
          this.playHarpsichordNote(ctx, bus, f * variance, now + idx * 0.055, 0.42, 0.2);
        });
        break;
      }
      case 'sword_cleave':
      case 'reaper_slash':
      case 'crossbow_bolt': {
        this.playNoiseBurst(ctx, bus, now, 0.16, 'highpass', 2800 * variance, 0.32);
        this.playKick(ctx, bus, now + 0.06, 0.4, 140);
        if (this.guitarCardBus) {
          this.playDistortedGuitar(ctx, this.guitarCardBus, 110 * variance, now + 0.04, 0.28, 0.2);
        }
        break;
      }
      case 'blood_chalice':
      case 'hourglass_siphon': {
        this.playOrganChord(ctx, bus, [220, 233.08, 329.63], now, 0.65, 0.2);
        this.playHarpsichordNote(ctx, bus, 440, now + 0.12, 0.4, 0.18);
        break;
      }
      case 'eclipse_chord':
      case 'mirror_curse':
      case 'ritual_sigil': {
        this.playOrganChord(ctx, bus, [146.83, 174.61, 233.08, 277.18], now, 0.75, 0.22);
        this.playCathedralBell(ctx, bus, 233.08, now + 0.04, 0.9, 0.22);
        break;
      }
      case 'spectral_whoosh':
      case 'iron_gallop':
      default: {
        this.playNoiseBurst(ctx, bus, now, 0.22, 'bandpass', 1400 * variance, 0.24);
        this.playHarpsichordNote(ctx, bus, 293.66 * variance, now + 0.04, 0.3, 0.18);
        break;
      }
    }
  }

  /** Tactile carved-brass micro-click for menus and toggles */
  public playUiClick(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.boardGain || this.settings.muted) return;
    const now = ctx.currentTime + 0.004;
    this.playHarpsichordNote(ctx, this.boardGain, 880, now, 0.045, 0.085);
    this.playNoiseBurst(ctx, this.boardGain, now, 0.024, 'bandpass', 2600, 0.06);
  }

  /** Light bone-on-stone pickup tap when selecting a chess piece */
  public playPieceSelect(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.boardGain || this.settings.muted) return;
    const now = ctx.currentTime + 0.004;
    this.playKick(ctx, this.boardGain, now, 0.14, 170);
    this.playNoiseBurst(ctx, this.boardGain, now, 0.035, 'bandpass', 1900, 0.09);
  }

  /** Parchment & gold chime flick when selecting a Tarot card from hand */
  public playCardSelect(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.cardGain || this.settings.muted) return;
    const now = ctx.currentTime + 0.004;
    this.playNoiseBurst(ctx, this.cardGain, now, 0.055, 'highpass', 3600, 0.1);
    this.playHarpsichordNote(ctx, this.cardGain, 587.33, now + 0.01, 0.09, 0.14);
  }

  /** Regal D-minor -> D-major baroque fanfare when winning a match */
  public playVictoryFanfare(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.cardGain || this.settings.muted) return;
    const now = ctx.currentTime + 0.02;
    const arpeggio = [293.66, 369.99, 440, 587.33, 739.99];
    arpeggio.forEach((freq, idx) => {
      this.playHarpsichordNote(ctx, this.cardGain!, freq, now + idx * 0.085, 0.45, 0.24);
    });
    this.playOrganChord(ctx, this.cardGain, [146.83, 293.66, 369.99, 440], now + 0.16, 1.4, 0.24);
    this.playCathedralBell(ctx, this.cardGain, 587.33, now + 0.34, 1.5, 0.34);
  }

  /** Solemn low cathedral toll + dark minor cadence on defeat */
  public playDefeatToll(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.cardGain || this.settings.muted) return;
    const now = ctx.currentTime + 0.02;
    this.playCathedralBell(ctx, this.cardGain, 146.83, now, 1.9, 0.36);
    this.playOrganChord(ctx, this.cardGain, [146.83, 174.61, 220, 261.63], now + 0.12, 1.5, 0.22);
    this.playCathedralBell(ctx, this.cardGain, 110.0, now + 0.45, 1.8, 0.28);
  }

  private playCathedralBell(
    ctx: AudioContext,
    dest: AudioNode,
    baseFreq: number,
    start: number,
    dur: number,
    vol: number,
  ): void {
    const partials = [1, 2, 2.4, 3.01, 4.18];
    partials.forEach((ratio, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(baseFreq * ratio, start);
      const pVol = vol / (idx + 1);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(pVol, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur / (1 + idx * 0.35));
      osc.connect(gain);
      gain.connect(dest);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(start);
      osc.stop(start + dur + 0.05);
    });
  }
}

export const soundEngine = new DarkQueenSoundEngine();
