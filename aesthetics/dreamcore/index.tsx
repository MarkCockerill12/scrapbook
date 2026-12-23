"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { useCanvas } from "@/components/CanvasStage";
import { slot, src } from "@/lib/assets";
import { audioBus, noiseLoop, unlock } from "@/lib/audio";
import { playNote, useMusic, type Score } from "@/lib/music";
import { useShell } from "@/lib/store";
import { Dream } from "./sky";
import s from "./styles.module.css";

/**
 * Channel — Dreamcore.
 *
 * The soft kind: an all-night fuel stop in a field of lupins, and a farmhouse at the end of a
 * road above the clouds, both at the same pink hour. Follow the path to get from one to the
 * other. Press the sky for a falling star.
 */

const A = "dreamcore";
const SHEETS = ["dm_stop_sky", "dm_stop_back", "dm_stop_front", "dm_stop_land", "dm_home_sky", "dm_home_back", "dm_home_front", "dm_home_land"];
const WORDS = ["you used to come here on the way home", "they left a light on for you"];

// Slow major sevenths on something like a music box heard through a wall
const CH = [
  [41, 57, 60, 64, 67],
  [48, 55, 59, 64, 67],
  [38, 53, 57, 60, 64],
  [43, 53, 57, 59, 62],
];
const BOX = [79, 0, 0, 76, 0, 0, 72, 0, 76, 0, 0, 0, 74, 0, 72, 0, 71, 0, 0, 72, 0, 0, 67, 0, 69, 0, 0, 0, 0, 0, 0, 0];
const score: Score = (step, time) => {
  const bar = Math.floor(step / 16);
  if (step % 16 === 0) CH[bar % 4].forEach((m, i) => playNote({ freq: m, midi: true, dur: 4.4, type: i ? "triangle" : "sine", gain: i ? 0.017 : 0.05, attack: 1.2, release: 2.4, filter: 800, detune: 11, wet: 0.7, vibrato: 4, pan: (i - 2) * 0.25 }, time));
  const m = BOX[step % 32];
  if (m && bar % 8 < 6) {
    playNote({ freq: m, midi: true, dur: 0.04, type: "sine", gain: 0.036, attack: 0.004, release: 1.7, wet: 0.7, vibrato: 4 }, time);
    playNote({ freq: m + 12, midi: true, dur: 0.02, type: "sine", gain: 0.008, attack: 0.002, release: 0.7, wet: 0.7 }, time);
  }
};

export default function Dreamcore() {
  const muted = useShell((st) => st.muted);
  const { toCanvasSpace } = useCanvas();
  const canvas = useRef<HTMLCanvasElement>(null);
  const dream = useRef<Dream | null>(null);
  const [ready, setReady] = useState(false);
  const [at, setAt] = useState(0);

  useMusic(score, 60, true, 4);

  useEffect(() => {
    if (muted) return;
    // wind through a lot of flowers
    return noiseLoop({ gain: 0.014, lowpass: 1100, highpass: 220, attack: 4 });
  }, [muted]);

  useEffect(() => {
    if (!canvas.current) return;
    const made = new Dream(canvas.current, SHEETS.map((n) => src(A, n, 1)), () => setReady(true));
    dream.current = made;
    return () => {
      made.dispose();
      dream.current = null;
    };
  }, []);

  const chord = (notes: number[], gap: number, gain: number) => {
    const t = audioBus()?.ctx.currentTime ?? 0;
    notes.forEach((m, i) => playNote({ freq: m, midi: true, dur: 0.1, type: "sine", gain, attack: 0.02, release: 2, wet: 0.85 }, t + i * gap));
  };

  const go = () => {
    unlock();
    const next = 1 - at;
    setAt(next);
    if (dream.current) dream.current.to = next;
    chord([60, 64, 67, 71, 76], 0.13, 0.035);
  };

  const wish = (e: PointerEvent) => {
    unlock();
    if ((e.target as HTMLElement).closest("button")) return;
    const p = toCanvasSpace(e.clientX, e.clientY);
    if (p.y > 340) return;
    dream.current?.wish(p.x / 1600, p.y / 900);
    chord([91, 88, 86, 83, 79], 0.06, 0.02);
  };

  return (
    <div
      className={s.root}
      onPointerDown={wish}
      onPointerMove={(e) => {
        const p = toCanvasSpace(e.clientX, e.clientY);
        if (dream.current) dream.current.pointer = [p.x / 1600, p.y / 900];
      }}
    >
      <img className={s.place} src={slot(A, at ? "dm_home" : "dm_stop")[0]?.thumb} alt={at ? "A farmhouse with every window lit, at the end of a winding road above a sea of pink clouds" : "An all-night fuel stop glowing in a field of purple flowers, under a huge pink and gold cloud and a rainbow"} draggable={false} />
      <canvas ref={canvas} className={s.place} data-ready={ready || undefined} width={1600} height={900} />
      {Array.from({ length: 16 }, (_, i) => (
        <i key={i} className={s.petal} style={{ top: 120 + ((i * 137) % 620), animationDuration: `${19 + ((i * 5) % 13)}s`, animationDelay: `${-i * 3.1}s`, "--s": 0.5 + ((i * 3) % 7) / 7, "--fall": `${120 + ((i * 53) % 190)}px` } as CSSProperties} />
      ))}
      <button type="button" className={at ? s.road : s.path} onClick={go} aria-label={at ? "Go back down the road" : "Follow the path"} />
      <p key={at} className={s.words}>{WORDS[at]}</p>
      <h1 className={s.name}>Dreamcore</h1>
    </div>
  );
}
