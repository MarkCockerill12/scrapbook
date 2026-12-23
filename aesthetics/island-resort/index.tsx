"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { cutouts, src } from "@/lib/assets";
import { audioBus, chime, noiseLoop, tone, unlock } from "@/lib/audio";
import { playKick, playNoise, playNote, useMusic, type Score } from "@/lib/music";
import { sbGet, sbSet } from "@/lib/storage";
import { useShell } from "@/lib/store";
import { Sea } from "./sea";
import s from "./styles.module.css";

/**
 * Channel — Island Resort.
 *
 * The holiday island from the end of the 2000s, as one picture of it: the sort you got
 * while the game was loading. Things drift past; a balloon can be popped; it can be evening.
 */

const A = "island-resort";
const cut = (n: string) => cutouts(A, `is_${n}`)[0]?.src ?? "";

/** x, height, how long it takes to go up, when it starts, colour (as a turn from red) */
const BALLOONS = [
  [236, 78, 34, -4, 0],
  [470, 62, 41, -22, 42],
  [742, 70, 37, -13, 205],
  [1010, 56, 44, -31, 120],
  [1290, 84, 32, -19, 325],
] as const;

// Steel pan, a nylon guitar and a shaker, in no hurry
const CH = [
  [50, 57, 62, 66],
  [55, 59, 62, 67],
  [47, 54, 59, 62],
  [45, 57, 61, 64],
  [50, 57, 62, 66],
  [55, 59, 62, 67],
  [52, 55, 59, 64],
  [45, 57, 61, 67],
];
const A1 = [78, 0, 0, 76, 0, 0, 74, 0, 78, 0, 0, 81, 0, 0, 0, 0, 83, 0, 0, 81, 0, 0, 78, 0, 79, 0, 78, 0, 74, 0, 0, 0];
const B1 = [71, 0, 74, 0, 78, 0, 0, 76, 0, 0, 74, 0, 71, 0, 0, 0, 73, 0, 76, 0, 79, 0, 0, 78, 0, 0, 76, 0, 73, 0, 0, 0];
const pan = (m: number, t: number, g = 0.055) => {
  playNote({ freq: m, midi: true, dur: 0.05, type: "sine", gain: g, attack: 0.004, release: 0.55, wet: 0.25, pan: 0.2 }, t);
  playNote({ freq: m + 12.05, midi: true, dur: 0.03, type: "sine", gain: g * 0.4, attack: 0.003, release: 0.3, wet: 0.25, pan: 0.2 }, t);
  playNote({ freq: m + 19, midi: true, dur: 0.02, type: "triangle", gain: g * 0.12, attack: 0.002, release: 0.1 }, t);
};
const score: Score = (step, time, d) => {
  const bar = Math.floor(step / 16);
  const i = step % 16;
  const c = CH[bar % 8];
  const part = Math.floor(bar / 8) % 3;
  if (i === 0 || i === 6 || i === 10) playNote({ freq: c[i === 6 ? 1 : 0] - 12, midi: true, dur: d * 3, type: "triangle", gain: 0.13, attack: 0.01, release: 0.18, filter: 420 }, time);
  if ([2, 5, 8, 11, 14].includes(i)) c.slice(1).forEach((m, k) => playNote({ freq: m + 12, midi: true, dur: 0.05, type: "triangle", gain: 0.02, attack: 0.004, release: 0.24, filter: 2400, pan: -0.3, wet: 0.12 }, time + k * 0.012));
  playNoise({ dur: i % 4 === 2 ? 0.06 : 0.03, gain: i % 4 === 2 ? 0.016 : 0.007, highpass: 6500, pan: 0.35 }, time);
  if (i === 0 || i === 8) playKick(time, 0.12);
  if (i === 4 || i === 12) playNoise({ dur: 0.05, gain: 0.02, highpass: 1600, lowpass: 5200, wet: 0.2 }, time);
  const m = (part === 1 ? B1 : A1)[step % 32];
  if (m && part !== 2) pan(m - (part === 1 ? 0 : bar % 8 === 7 ? 2 : 0), time);
  if (part === 2 && i % 4 === 0) pan(c[(i / 4 + bar) % 4] + 24, time, 0.03);
};

export default function IslandResort() {
  const muted = useShell((st) => st.muted);
  const canvas = useRef<HTMLCanvasElement>(null);
  const sea = useRef<Sea | null>(null);
  const [ready, setReady] = useState(false);
  const [evening, setEvening] = useState(false);
  /** how many times each balloon has been popped: a new one is let go each time */
  const [popped, setPopped] = useState<number[]>(() => BALLOONS.map(() => 0));
  const [burst, setBurst] = useState<{ x: number; y: number; hue: number; id: number } | null>(null);
  const root = useRef<HTMLDivElement>(null);

  useMusic(score, 108, true, 4);

  useEffect(() => {
    if (muted) return;
    return noiseLoop({ gain: 0.022, lowpass: 520, highpass: 80, attack: 3 });
  }, [muted]);

  useEffect(() => {
    if (!canvas.current) return;
    const late = sbGet(A, "evening", false);
    setEvening(late);
    const made = new Sea(canvas.current, [src(A, "is_view", 1), src(A, "is_view", 2), src(A, "is_mask", 1)], () => setReady(true));
    made.to = made.late = late ? 1 : 0;
    sea.current = made;
    return () => {
      made.dispose();
      sea.current = null;
    };
  }, []);

  const turn = () => {
    unlock();
    const next = !evening;
    setEvening(next);
    if (sea.current) sea.current.to = next ? 1 : 0;
    sbSet(A, "evening", next);
    chime(!next);
  };

  const pop = (i: number, el: HTMLElement) => {
    unlock();
    const box = root.current?.getBoundingClientRect();
    const b = el.getBoundingClientRect();
    if (box) {
      const k = 1600 / box.width;
      setBurst({ x: (b.left + b.width / 2 - box.left) * k, y: (b.top + b.height * 0.24 - box.top) * k, hue: BALLOONS[i][4], id: performance.now() });
    }
    setPopped((p) => p.map((n, k) => (k === i ? n + 1 : n)));
    playNoise({ dur: 0.09, gain: 0.16, highpass: 500, lowpass: 7000, wet: 0.2 });
    tone({ freq: 620, toFreq: 140, duration: 0.08, type: "triangle", gain: 0.16 });
    pan(74 + [0, 2, 4, 7, 9][i], audioBus()?.ctx.currentTime ?? 0, 0.09);
  };

  return (
    <div ref={root} className={s.root} data-evening={evening || undefined}>
      <img className={s.view} src={src(A, "is_view", evening ? 2 : 1)} alt="A small tropical island with a snow-topped mountain, a hotel, a harbour and a long red bridge" draggable={false} />
      <canvas ref={canvas} className={s.view} data-ready={ready || undefined} width={1600} height={900} />

      <img className={s.blimp} src={cut("blimp")} alt="" draggable={false} />
      <img className={s.ferry} src={cut("ferry")} alt="" draggable={false} />
      <img className={`${s.sail} ${s.one}`} src={cut("sail")} alt="" draggable={false} />
      <img className={`${s.sail} ${s.two}`} src={cut("sail")} alt="" draggable={false} />
      <img className={s.plane} src={cut("plane")} alt="" draggable={false} />

      {BALLOONS.map(([x, h, dur, delay, hue], i) => (
        <button
          key={`${x}-${popped[i]}`}
          type="button"
          className={s.balloon}
          style={{ left: x, height: h * 1.9, "--hue": `${hue}deg`, "--lift": hue === 42 ? 1.45 : 1, animationDuration: `${dur}s`, animationDelay: `${popped[i] ? 1.5 : delay}s` } as CSSProperties}
          onClick={(e) => pop(i, e.currentTarget)}
          aria-label="Pop the balloon"
        >
          <img src={cut("balloon")} alt="" draggable={false} />
        </button>
      ))}
      {burst && (
        <span key={burst.id} className={s.burst} style={{ left: burst.x, top: burst.y, "--hue": `${burst.hue}deg` } as CSSProperties}>
          {Array.from({ length: 9 }, (_, i) => (
            <i key={i} style={{ "--a": `${i * 40 + 12}deg` } as CSSProperties} />
          ))}
        </span>
      )}

      <button type="button" className={s.hour} onClick={turn} aria-label={evening ? "Make it midday" : "Make it evening"}>
        <i />
      </button>
      <h1 className={s.name}>Island Resort</h1>
    </div>
  );
}
