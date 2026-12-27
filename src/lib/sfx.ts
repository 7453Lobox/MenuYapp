import { allowed } from "./consent";
import { lsKey } from "./tenant";

let ctx: AudioContext | null = null;
let muted = false;

export const isMuted = () => muted;
export const setMuted = (m: boolean) => {
  muted = m;
  if (allowed("prefs")) try { localStorage.setItem(lsKey("mute"), m ? "1" : "0"); } catch { /* ignore */ }
};
export const loadMuted = () => {
  try { muted = localStorage.getItem(lsKey("mute")) === "1"; } catch { /* ignore */ }
  return muted;
};

function tone(freq: number, dur: number, delay = 0, type: OscillatorType = "sine", vol = 0.12) {
  if (muted || typeof window === "undefined") return;
  try {
    ctx ??= new AudioContext();
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  } catch { /* audio unavailable */ }
}

export const playAddToCartSound = () => { tone(660, 0.12); tone(990, 0.18, 0.08); };
export const playCartToggleSound = () => tone(320, 0.18, 0, "triangle", 0.06);
export const playClickSound = () => tone(1200, 0.04, 0, "square", 0.03);
/** The order moved one step. */
export const playStepSound = () => { tone(784, 0.18); tone(1047, 0.3, 0.14); };
export const playOrderSuccessSound = () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.25, i * 0.1)); };
