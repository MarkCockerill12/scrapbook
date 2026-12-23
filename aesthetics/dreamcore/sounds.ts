import { audioBus, tone } from "@/lib/audio";
import { playKick, playNoise, playNote, type Score } from "@/lib/music";

/** Notes one after another from now, soft and a long way off. */
export function ring(notes: number[], gap = 0.1, gain = 0.03, release = 1.8): void {
  const t = audioBus()?.ctx.currentTime ?? 0;
  notes.forEach((m, i) => m && playNote({ freq: m, midi: true, dur: 0.1, type: "sine", gain, attack: 0.01, release, wet: 0.8 }, t + i * gap));
}

// Slow major sevenths under something like a music box heard through a wall
const CH = [
  [41, 57, 60, 64, 67],
  [48, 55, 59, 64, 67],
  [38, 53, 57, 60, 64],
  [43, 53, 57, 59, 62],
];
const pad = (bar: number, time: number, gain = 0.017) =>
  CH[bar % 4].forEach((m, i) => playNote({ freq: m, midi: true, dur: 4.4, type: i ? "triangle" : "sine", gain: i ? gain : gain * 3, attack: 1.2, release: 2.4, filter: 800, detune: 11, wet: 0.7, vibrato: 4, pan: (i - 2) * 0.25 }, time));
const BOX = [79, 0, 0, 76, 0, 0, 72, 0, 76, 0, 0, 0, 74, 0, 72, 0, 71, 0, 0, 72, 0, 0, 67, 0, 69, 0, 0, 0, 0, 0, 0, 0];
const box: Score = (step, time) => {
  const bar = Math.floor(step / 16);
  if (step % 16 === 0) pad(bar, time);
  const m = BOX[step % 32];
  if (m && bar % 8 < 6) {
    playNote({ freq: m, midi: true, dur: 0.04, type: "sine", gain: 0.036, attack: 0.004, release: 1.7, wet: 0.7, vibrato: 4 }, time);
    playNote({ freq: m + 12, midi: true, dur: 0.02, type: "sine", gain: 0.008, attack: 0.002, release: 0.7, wet: 0.7 }, time);
  }
};

// The last slow dance: brushes, a round bass, an electric piano
const slow: Score = (step, time) => {
  const bar = Math.floor(step / 16);
  const s = step % 16;
  const c = CH[bar % 4];
  if (s === 0 || s === 8) playKick(time, 0.12, 0.7);
  if (s === 4 || s === 12) playNoise({ gain: 0.018, dur: 0.12, lowpass: 5200, highpass: 1400 }, time);
  if (s === 0 || s === 10) playNote({ freq: c[0], midi: true, dur: 0.5, type: "sine", gain: 0.07, attack: 0.02, release: 0.4 }, time);
  if (s === 0 || s === 6 || s === 12) c.slice(1).forEach((m, i) => playNote({ freq: m, midi: true, dur: 0.25, type: "triangle", gain: 0.018, attack: 0.01, release: 0.9, filter: 1400, wet: 0.45, pan: (i - 1.5) * 0.3 }, time + i * 0.012));
  const top = [0, 0, 76, 0, 79, 0, 0, 76, 0, 0, 74, 0, 72, 0, 0, 0][s];
  if (top && bar % 2) playNote({ freq: top, midi: true, dur: 0.3, type: "sine", gain: 0.028, attack: 0.03, release: 0.9, vibrato: 7, wet: 0.6 }, time);
};

// Between stations: only the long chords, and a bell now and then
const far: Score = (step, time) => {
  if (step % 32 === 0) pad(Math.floor(step / 32), time, 0.024);
  if (step % 32 === 20) playNote({ freq: [88, 83, 91, 86][Math.floor(step / 32) % 4], midi: true, dur: 0.1, type: "sine", gain: 0.02, attack: 0.01, release: 3, wet: 0.9 }, time);
};

export const STATIONS = [
  { score: box, bpm: 60, name: "the music box in the next room" },
  { score: slow, bpm: 68, name: "the last slow dance" },
  { score: far, bpm: 60, name: "somewhere between two stations" },
];

export const fx = {
  machine() {
    tone({ freq: 190, toFreq: 120, duration: 0.09, type: "square", gain: 0.03 });
    tone({ freq: 96, toFreq: 60, duration: 0.2, gain: 0.16, delay: 0.32 });
    tone({ freq: 140, toFreq: 80, duration: 0.12, gain: 0.1, delay: 0.46 });
    ring([0, 0, 0, 0, 0, 84, 88, 91], 0.1, 0.022);
  },
  bubble: (i: number) => tone({ freq: 380 + i * 40, toFreq: 900 + i * 60, duration: 0.09, gain: 0.035, delay: i * 0.17 }),
  phone() {
    for (const d of [0, 0.42]) for (let i = 0; i < 7; i++) tone({ freq: i % 2 ? 1180 : 960, duration: 0.045, type: "triangle", gain: 0.035, delay: d + i * 0.045 });
    tone({ freq: 1500, toFreq: 700, duration: 0.04, type: "square", gain: 0.015, delay: 1.25 });
  },
  quack() {
    tone({ freq: 720, toFreq: 1250, duration: 0.09, type: "sawtooth", gain: 0.03 });
    tone({ freq: 1200, toFreq: 640, duration: 0.13, type: "sawtooth", gain: 0.026, delay: 0.1 });
  },
  heart() {
    for (const d of [0, 0.2, 0.9, 1.1]) tone({ freq: 74, toFreq: 44, duration: 0.16, gain: 0.26, delay: d });
  },
  beep: () => [1047, 1319, 1568, 2093, 1568, 2093].forEach((f, i) => tone({ freq: f, duration: 0.07, type: "square", gain: 0.014, delay: i * 0.09 })),
  slurp: () => [0, 1, 2, 3, 4].forEach((i) => tone({ freq: 150 + i * 34, toFreq: 240 + i * 50, duration: 0.09, type: "sawtooth", gain: 0.018, delay: i * 0.085 })),
  boing() {
    tone({ freq: 150, toFreq: 340, duration: 0.14, gain: 0.12 });
    tone({ freq: 330, toFreq: 170, duration: 0.24, gain: 0.08, delay: 0.14 });
  },
  whoosh: () => tone({ freq: 260, toFreq: 920, duration: 0.7, gain: 0.035 }),
  knock: () => [0, 0.17, 0.34].forEach((d) => tone({ freq: 170, toFreq: 90, duration: 0.07, type: "triangle", gain: 0.2, delay: d })),
  tap: () => tone({ freq: 1400, toFreq: 700, duration: 0.03, type: "square", gain: 0.016 }),
  whistle: () => [392, 494, 587].forEach((f) => [0, 0.75].forEach((d) => tone({ freq: f, toFreq: f * 0.985, duration: d ? 1.1 : 0.5, type: "triangle", gain: 0.022, delay: d }))),
  whale() {
    tone({ freq: 92, toFreq: 168, duration: 1.7, gain: 0.1, delay: 0.3 });
    tone({ freq: 186, toFreq: 118, duration: 2.1, gain: 0.07, delay: 1.9 });
    tone({ freq: 330, toFreq: 520, duration: 1.3, gain: 0.02, delay: 2.6 });
  },
};
