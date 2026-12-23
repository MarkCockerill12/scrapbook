"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { useCanvas } from "@/components/CanvasStage";
import { cutN, src } from "@/lib/assets";
import { noiseLoop, unlock } from "@/lib/audio";
import { playNote, useMusic, type Score } from "@/lib/music";
import { sbGet, sbSet } from "@/lib/storage";
import { useShell } from "@/lib/store";
import { Sky } from "./Sky";
import s from "./styles.module.css";

/**
 * Channel — Dream Sky.
 *
 * Above the weather, at night, with the moon up. Everything in the picture is a
 * photograph (a cloud deck over Arizona, thin high cloud, the full moon, three
 * amethysts) and one shader lights them all from the same moon. Moving the pointer
 * leaves iridescence in the cloud, the way a thin cloud does it for real: colour that
 * depends on how thick the droplets are, so it follows the shape of the billows.
 */

const A = "dream-sky";

/** The three crystals: where they hang (px, for the buttons over them) and their chord. */
const GEMS = [
  { name: "the big crystal", x: 456, y: 410, w: 440, h: 330, c: [0.285, 0.545], notes: [50, 57, 62, 66, 69] },
  { name: "the amethyst", x: 1272, y: 396, w: 220, h: 190, c: [0.795, 0.56], notes: [62, 69, 74, 78, 81] },
  { name: "the far crystal", x: 952, y: 432, w: 120, h: 90, c: [0.595, 0.52], notes: [74, 78, 81, 86, 90] },
] as const;

const CHORDS = [
  [38, 57, 62, 66, 69],
  [35, 54, 62, 66, 73],
  [43, 55, 59, 66, 74],
  [45, 57, 61, 64, 71],
];
const HIGH = [81, 86, 90, 88, 85, 81, 78, 83];

const score: Score = (step, time) => {
  const bar = Math.floor(step / 16);
  const c = CHORDS[bar % CHORDS.length];
  if (step % 16 === 0)
    c.forEach((m, i) =>
      playNote({ freq: m, midi: true, dur: 7.5, type: i ? "triangle" : "sine", gain: i ? 0.016 : 0.05, attack: 2.4, release: 4, filter: 900, filterTo: 1500, detune: 9, pan: (i - 2) * 0.3, wet: 0.7 }, time + i * 0.1),
    );
  if (step % 8 === 6 && (bar + step) % 3 !== 0)
    playNote({ freq: HIGH[(bar * 3 + step / 2) % HIGH.length | 0], midi: true, dur: 0.6, type: "sine", gain: 0.014, attack: 0.08, release: 3, wet: 0.95, pan: ((bar % 5) - 2) * 0.3 }, time);
};

function bell(notes: readonly number[]) {
  notes.forEach((m, i) => {
    playNote({ freq: m, midi: true, dur: 0.05, type: "sine", gain: 0.06, attack: 0.006, release: 3.4, wet: 0.8, pan: (i - 2) * 0.2 }, undefined);
    playNote({ freq: m + 12.04, midi: true, dur: 0.02, type: "sine", gain: 0.016, attack: 0.004, release: 1.3, wet: 0.8 }, undefined);
  });
}

const HOME: [number, number] = [0.545, 0.80];

export default function DreamSky() {
  const muted = useShell((st) => st.muted);
  const { toCanvasSpace, scale } = useCanvas();
  const canvas = useRef<HTMLCanvasElement>(null);
  const sky = useRef<Sky | null>(null);
  const [moon, setMoon] = useState<[number, number]>(HOME);
  const [ready, setReady] = useState(false);
  const [flat, setFlat] = useState(false);
  const holding = useRef(false);
  const fresh = useRef(true);

  useMusic(score, 60, true, 2);

  useEffect(() => {
    if (muted) return;
    const a = noiseLoop({ gain: 0.02, lowpass: 420, highpass: 90, attack: 5 });
    const b = noiseLoop({ gain: 0.004, lowpass: 5200, highpass: 2400, attack: 7 });
    return () => {
      a();
      b();
    };
  }, [muted]);

  useEffect(() => {
    if (!canvas.current) return;
    const at = sbGet<[number, number]>(A, "moon", HOME);
    setMoon(at);
    const made = Sky.create(canvas.current, { moon: at, lit: [0, 0, 0] });
    if (!made) {
      setFlat(true);
      return;
    }
    sky.current = made;
    void made
      .load([src(A, "sky_sea", 1), src(A, "sky_cirrus", 1), src(A, "sky_moon", 1), ...[3, 1, 4].map((n) => cutN(A, "sky_crystal", n)?.src ?? "")])
      .then(() => setReady(true), () => setFlat(true));
    return () => {
      made.dispose();
      sky.current = null;
    };
  }, []);

  useEffect(() => {
    const k = Math.min(1.35, Math.max(0.6, scale * Math.min(window.devicePixelRatio, 1.5)));
    sky.current?.resize(Math.round(1600 * k), Math.round(900 * k));
  }, [scale]);

  const place = (x: number, y: number) => {
    const next: [number, number] = [Math.min(0.94, Math.max(0.06, x)), Math.min(0.9, Math.max(0.66, y))];
    setMoon(next);
    if (sky.current) sky.current.state.moon = next;
    return next;
  };

  const point = (e: PointerEvent) => {
    const p = toCanvasSpace(e.clientX, e.clientY);
    return [p.x / 1600, 1 - p.y / 900] as const;
  };

  const move = (e: PointerEvent) => {
    const [x, y] = point(e);
    if (holding.current) {
      place(x, y);
      return;
    }
    if (fresh.current) sky.current?.lift(x, y);
    fresh.current = false;
    sky.current?.brush(x, y);
  };

  const touch = (e: PointerEvent) => {
    unlock();
    if ((e.target as HTMLElement).closest("button")) return;
    const [x, y] = point(e);
    if (y > 0.5) {
      sky.current?.star(x, y);
      [90, 86, 81, 78].forEach((m, i) => window.setTimeout(() => playNote({ freq: m, midi: true, dur: 0.03, gain: 0.02, attack: 0.005, release: 1.6, wet: 0.9 }), i * 90));
    } else {
      sky.current?.ring(x, y);
      playNote({ freq: 54 + Math.round(x * 4) * 3, midi: true, dur: 0.4, gain: 0.04, attack: 0.12, release: 2.4, wet: 0.8 });
    }
  };

  const strike = (i: number) => {
    unlock();
    const g = GEMS[i];
    if (sky.current) {
      sky.current.state.lit[i] = 1;
      sky.current.ring(g.c[0], g.c[1]);
    }
    bell(g.notes);
  };

  const nudge = (e: KeyboardEvent) => {
    const d = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, 0.02], ArrowDown: [0, -0.02] }[e.key];
    if (!d) return;
    e.preventDefault();
    sbSet(A, "moon", place(moon[0] + d[0], moon[1] + d[1]));
  };

  return (
    <div
      className={s.root}
      onPointerMove={move}
      onPointerLeave={() => {
        fresh.current = true;
      }}
      onPointerDown={touch}
    >
      {flat && <img className={s.flat} src={src(A, "sky_sea", 1)} alt="" draggable={false} />}
      <canvas ref={canvas} className={s.sky} data-ready={ready || undefined} aria-label="A sea of violet cloud under a full moon with an ice halo, three crystals floating over it" />

      {GEMS.map((g, i) => (
        <button key={g.name} type="button" className={s.gem} style={{ left: g.x - g.w / 2, top: g.y - g.h / 2, width: g.w, height: g.h } as CSSProperties} onClick={() => strike(i)} aria-label={`Ring ${g.name}`} />
      ))}

      <button
        type="button"
        className={s.moon}
        style={{ left: moon[0] * 1600, top: (1 - moon[1]) * 900 }}
        aria-label="Move the moon"
        onKeyDown={nudge}
        onPointerDown={(e) => {
          unlock();
          holding.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerUp={() => {
          if (!holding.current) return;
          holding.current = false;
          fresh.current = true;
          sbSet(A, "moon", moon);
        }}
        onPointerCancel={() => {
          holding.current = false;
        }}
      />

      <h1 className={s.name}>Dream Sky</h1>
    </div>
  );
}
