import { getStereoPanForCode } from '../engine/layout.ts';
import type { SoundProfileId } from '../types.ts';
import { SWITCH_PROFILES, type SwitchAcousticProfile } from './profiles.ts';

export type KeyAudioKind = 'alnum' | 'space' | 'enter' | 'backspace' | 'modifier' | 'release';

/**
 * Pure Web Audio API procedural mechanical keyboard synthesizer.
 * - Zero network audio file downloads.
 * - Lazily unlocks AudioContext on first gesture.
 * - Stereo panning by physical key column (-0.55..+0.55).
 * - DynamicsCompressorNode prevents clipping during high-WPM rollover bursts.
 * - Graceful no-op fallback if Web Audio is unavailable or suspended.
 */
export class MechSynth {
  private ctx: AudioContext | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private profileId: SoundProfileId = 'thock';
  private volume = 0.55;
  private errorThudEnabled = true;

  setProfile(profileId: SoundProfileId): void {
    this.profileId = profileId;
  }

  setVolume(volume: number): void {
    this.volume = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0.55;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.015);
    }
  }

  setErrorThud(enabled: boolean): void {
    this.errorThudEnabled = enabled;
  }

  /**
   * Unlocks AudioContext lazily inside a user gesture without ever throwing.
   */
  unlock(): void {
    if (this.profileId === 'off' || this.volume <= 0) return;
    if (typeof window === 'undefined') return;
    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return;

    try {
      if (!this.ctx) {
        this.ctx = new AudioCtor({ latencyHint: 'interactive' });
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -14;
        this.compressor.knee.value = 18;
        this.compressor.ratio.value = 6;
        this.compressor.attack.value = 0.002;
        this.compressor.release.value = 0.09;

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.volume;

        this.compressor.connect(this.masterGain);
        this.masterGain.connect(this.ctx.destination);

        // Precompute reusable 60ms white noise buffer (zero runtime GC allocation!)
        const sampleRate = this.ctx.sampleRate;
        const len = Math.max(128, Math.floor(sampleRate * 0.06));
        const buf = this.ctx.createBuffer(1, len, sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        this.noiseBuffer = buf;
      }

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {
          /* ignore autoplay rejection until next gesture */
        });
      }
    } catch {
      this.ctx = null;
    }
  }

  triggerKey(code: string, kind: KeyAudioKind, correct = true): void {
    if (this.profileId === 'off' || this.volume <= 0) return;
    this.unlock();

    const ctx = this.ctx;
    const dest = this.compressor;
    const noiseBuf = this.noiseBuffer;
    if (!ctx || !dest || !noiseBuf || ctx.state !== 'running') return;

    const profile = SWITCH_PROFILES[this.profileId];
    const now = ctx.currentTime;
    const pan = getStereoPanForCode(code);

    const panner = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = pan;
      panner.connect(dest);
    }
    const output: AudioNode = panner ?? dest;

    const jitterPitch = 1 + (Math.random() * 2 - 1) * profile.pitchJitter;
    const jitterGain = 1 + (Math.random() * 2 - 1) * profile.gainJitter;

    if (kind === 'release') {
      this.playRelease(ctx, output, noiseBuf, profile, now, jitterPitch, jitterGain);
      if (panner) this.scheduleCleanup(panner, now + 0.08);
      return;
    }

    if (!correct && this.errorThudEnabled) {
      this.playErrorThud(ctx, output, now, jitterPitch);
    }

    let pitchMult = jitterPitch;
    if (kind === 'space') pitchMult *= profile.spacePitchMult;
    else if (kind === 'enter' || kind === 'backspace' || kind === 'modifier') {
      pitchMult *= profile.modPitchMult;
    }

    // Layer 1: Filtered noise burst (leaf/actuation transient)
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = Math.max(80, Math.min(12000, profile.noiseFreqHz * pitchMult));
    filter.Q.value = Math.max(0.2, profile.noiseQ);
    const nGain = ctx.createGain();
    const peakNoise =
      profile.noiseGain *
      jitterGain *
      (kind === 'space' ? 1.15 : kind === 'backspace' ? 0.78 : kind === 'modifier' ? 0.6 : 1);
    nGain.gain.setValueAtTime(0.0001, now);
    nGain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peakNoise), now + 0.0012);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + profile.noiseDecaySec);
    noiseSrc.connect(filter);
    filter.connect(nGain);
    nGain.connect(output);
    noiseSrc.start(now);
    noiseSrc.stop(now + profile.noiseDecaySec + 0.008);

    // Layer 2: Pitch-dropped body oscillator (housing bottom-out)
    const osc = ctx.createOscillator();
    osc.type = profile.bodyType;
    const startHz = Math.max(40, Math.min(4000, profile.bodyStartHz * pitchMult));
    const endHz = Math.max(30, Math.min(startHz, profile.bodyEndHz * pitchMult));
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(endHz, now + profile.bodyDecaySec);

    const bGain = ctx.createGain();
    const peakBody =
      profile.bodyGain *
      jitterGain *
      (kind === 'space'
        ? 1.25
        : kind === 'enter'
          ? 1.1
          : kind === 'backspace'
            ? 0.75
            : kind === 'modifier'
              ? 0.55
              : 1);
    bGain.gain.setValueAtTime(0.0001, now);
    bGain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peakBody), now + 0.0018);
    bGain.gain.exponentialRampToValueAtTime(0.0001, now + profile.bodyDecaySec);
    osc.connect(bGain);
    bGain.connect(output);
    osc.start(now);
    osc.stop(now + profile.bodyDecaySec + 0.01);

    // Layer 3: Subtle damped spring resonance (plus typewriter Enter bell chime)
    if (profile.pingGain > 0.005) {
      const ping = ctx.createOscillator();
      ping.type = 'sine';
      const isTypewriterBell = profile.id === 'typewriter' && kind === 'enter';
      ping.frequency.setValueAtTime(
        isTypewriterBell ? 1760 : Math.max(100, profile.pingFreqHz * pitchMult),
        now,
      );
      const pGain = ctx.createGain();
      const pingDecay = isTypewriterBell ? 0.36 : profile.pingDecaySec;
      const peakPing = isTypewriterBell ? 0.12 : profile.pingGain * jitterGain;
      pGain.gain.setValueAtTime(0.0001, now);
      pGain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peakPing), now + 0.002);
      pGain.gain.exponentialRampToValueAtTime(0.0001, now + pingDecay);
      ping.connect(pGain);
      pGain.connect(output);
      ping.start(now);
      ping.stop(now + pingDecay + 0.01);
    }

    if (panner) {
      const maxDur = profile.id === 'typewriter' && kind === 'enter' ? 0.42 : 0.12;
      this.scheduleCleanup(panner, now + maxDur);
    }
  }

  private playRelease(
    ctx: AudioContext,
    output: AudioNode,
    noiseBuf: AudioBuffer,
    profile: SwitchAcousticProfile,
    now: number,
    jitterPitch: number,
    jitterGain: number,
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = Math.max(250, profile.releaseFreqHz * jitterPitch);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(
      Math.max(0.0002, profile.releaseGain * jitterGain),
      now + 0.001,
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.012);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(output);
    src.start(now);
    src.stop(now + 0.016);
  }

  private playErrorThud(
    ctx: AudioContext,
    output: AudioNode,
    now: number,
    jitterPitch: number,
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118 * jitterPitch, now);
    osc.frequency.exponentialRampToValueAtTime(58, now + 0.075);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    osc.connect(gain);
    gain.connect(output);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  private scheduleCleanup(node: AudioNode, disconnectAtSec: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const delayMs = Math.max(30, Math.ceil((disconnectAtSec - ctx.currentTime) * 1000) + 20);
    window.setTimeout(() => {
      try {
        node.disconnect();
      } catch {
        /* already disconnected */
      }
    }, delayMs);
  }

  destroy(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {
        /* ignore close errors */
      });
      this.ctx = null;
      this.compressor = null;
      this.masterGain = null;
      this.noiseBuffer = null;
    }
  }
}
