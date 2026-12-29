import type { Settings } from "./settings";
export function ambient(s: Settings) {
  if (!window.AudioContext) return;
  const c = new AudioContext(),
    buffer = c.createBuffer(1, c.sampleRate * 6, c.sampleRate),
    data = buffer.getChannelData(0);
  let a = 0,
    b = 0,
    d = 0;
  for (let i = 0; i < data.length; i++) {
    const noise = Math.random() * 2 - 1;
    a = 0.995 * a + noise * 0.04;
    b = 0.92 * b + noise * 0.18;
    d = 0.6 * d + noise * 0.32;
    data[i] =
      s.ambient === "Brown"
        ? a
        : s.ambient === "Pink"
          ? (a + b + d) * 0.45
          : s.ambient === "Rain"
            ? (0.55 * noise + 0.35 * b) * (0.6 + 0.25 * Math.sin((i * 2 * Math.PI) / data.length))
            : 0.15 * b + (Math.random() < 0.0003 ? noise : 0);
  }
  const source = c.createBufferSource(),
    gain = c.createGain();
  source.buffer = buffer;
  source.loop = true;
  source.connect(gain);
  gain.connect(c.destination);
  gain.gain.value = 0.1 * s.ambientVolume;
  source.start();
  const resume = () => {
    if (c.state === "suspended") void c.resume();
  };
  const visible = () => {
    if (document.hidden) void c.suspend();
    else resume();
  };
  window.addEventListener("pointerdown", resume);
  window.addEventListener("keydown", resume);
  document.addEventListener("visibilitychange", visible);
  return {volume:(value:number)=>gain.gain.setTargetAtTime(value*0.1,c.currentTime,0.025),stop:()=>{
    source.stop();
    void c.close();
    window.removeEventListener("pointerdown", resume);
    window.removeEventListener("keydown", resume);
    document.removeEventListener("visibilitychange", visible);
  }};
}
