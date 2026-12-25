import type { Settings } from "./settings";
// Body pitch, resonance, transient cutoff, decay (s), transient strength
export const profiles = {
  Thock: [186, 710, 1050, 0.082, 0.43],
  Tactile: [275, 1360, 2400, 0.052, 0.53],
  Clicky: [380, 2300, 5100, 0.047, 0.76],
  "Silent Cream": [152, 615, 720, 0.05, 0.18],
  Typewriter: [213, 3050, 3500, 0.119, 0.68],
} as const;
export class Switches {
  private context?: AudioContext;
  private noise?: AudioBuffer;
  private limiter?: DynamicsCompressorNode;
  private failed = false;
  private create() {
    const ctx = new AudioContext({ latencyHint: "interactive" });
    this.context = ctx;
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -14;
    this.limiter.ratio.value = 10;
    this.limiter.connect(ctx.destination);
    this.noise = ctx.createBuffer(1, Math.ceil(0.04 * ctx.sampleRate), ctx.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  play(s: Settings, code: string, column = 7.5, release = false, wrong = false) {
    if (s.muted || s.volume === 0 || this.failed) return;
    try {
      if (!this.context) this.create();
      const ctx = this.context!;
      if (ctx.state === "suspended") void ctx.resume().catch(() => {});
      const t = ctx.currentTime;
      const [base, ring, cutoff, decay, noise] = profiles[s.sound];
      const shift =
        code === "Space"
          ? 0.63
          : code === "Backspace"
            ? 0.84
            : code === "Enter"
              ? 0.73
              : code.length > 6
                ? 0.88
                : 1;
      const pitch =
        shift * (0.965 + 0.07 * Math.random()) * (release ? 1.37 : 1) * (wrong && s.errorSound ? 0.58 : 1);
      const duration = decay * (release ? 0.5 : 1) * (code === "Space" ? 1.2 : 1);
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.max(-0.55, Math.min(0.55, (column - 7.5) * 0.075));
      const out = ctx.createGain();
      out.gain.value = s.volume * (release ? 0.15 : 0.48) * (0.87 + Math.random() * 0.13);
      out.connect(pan).connect(this.limiter!);
      const tone = (f: number, volume: number, length: number, drop: number) => {
        const wave = ctx.createOscillator(),
          gain = ctx.createGain();
        wave.frequency.setValueAtTime(f * pitch, t);
        wave.frequency.exponentialRampToValueAtTime(f * pitch * drop, t + length);
        gain.gain.setValueAtTime(volume, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
        wave.connect(gain).connect(out);
        wave.start(t);
        wave.stop(t + length);
        return wave;
      };
      const source = ctx.createBufferSource();
      source.buffer = this.noise!;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = cutoff * pitch;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(noise, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
      source.connect(filter).connect(gain).connect(out);
      source.start(t);
      tone(base, 0.55, duration, 0.4);
      const spring = tone(
        ring,
        s.sound === "Typewriter" ? 0.16 : 0.055,
        Math.max(0.042, duration * 1.15),
        0.95,
      );
      spring.onended = () => {
        out.disconnect();
        pan.disconnect();
      };
    } catch {
      this.failed = true;
    }
  }
}
export const sound = new Switches();
