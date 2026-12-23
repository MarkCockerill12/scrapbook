"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent } from "react";
import { useCanvas } from "@/components/CanvasStage";
import { cutouts, src } from "@/lib/assets";
import { noiseLoop, tone, unlock } from "@/lib/audio";
import { playNoise, playNote, useMusic, type Score } from "@/lib/music";
import { sbGet, sbSet } from "@/lib/storage";
import { useShell } from "@/lib/store";
import { drawStars, paintAt, starAt, type Stuck } from "./stars";
import { PROGRAMMES, Tube } from "./tv";
import s from "./styles.module.css";

/**
 * Channel — Glow-Star Bedroom.
 *
 * One picture: the view from bed in 1998, after lights-out. Stick a star on the ceiling or
 * peel one off, put the light on, change the channel. That's all there is to do in bed.
 */

const A = "glow-stars";

/** The ones that were already up when you got here: three real constellations and a scatter. */
function firstNight(): Stuck[] {
  const out: Stuck[] = [];
  const put = (on: Stuck["on"], u: number, v: number, shape: number, size: number) => out.push({ on, u, v, shape, size, turn: ((u * 91 + v * 57) % 1) * 6.28 });
  // the Plough, over the television
  [[-0.95, -1.62], [-0.72, -1.52], [-0.52, -1.5], [-0.32, -1.38], [-0.27, -1.18], [0.0, -1.14], [0.06, -1.38]].forEach(([u, v]) => put("c", u, v, 0, 0.085));
  // Orion
  [[0.86, -1.9], [1.22, -1.84], [0.98, -1.56], [1.06, -1.53], [1.14, -1.5], [0.92, -1.2], [1.27, -1.16]].forEach(([u, v]) => put("c", u, v, 0, 0.08));
  // Cassiopeia, nearly overhead
  [[-0.7, -0.62], [-0.5, -0.44], [-0.32, -0.6], [-0.12, -0.42], [0.06, -0.56]].forEach(([u, v]) => put("c", u, v, 0, 0.08));
  put("c", 0.58, -0.92, 2, 0.17);
  put("c", -1.5, -1.0, 3, 0.15);
  put("c", 1.62, -0.7, 3, 0.12);
  let k = 7;
  const r = () => {
    k = (k * 16807) % 2147483647;
    return k / 2147483647;
  };
  for (let i = 0; i < 74; i++) put("c", (r() - 0.5) * 4, -2.2 + r() * 3.6, r() < 0.25 ? 0 : 1, 0.028 + r() * 0.036);
  for (let i = 0; i < 11; i++) put("f", (r() - 0.5) * 4, 2.06 + r() * 0.32, 1, 0.03 + r() * 0.03);
  put("f", -0.55, 1.9, 0, 0.09);
  put("f", -0.3, 2.12, 2, 0.12);
  put("r", -0.32, 1.95, 0, 0.09);
  put("r", 0.1, 2.12, 1, 0.06);
  put("l", 0.05, 2.1, 0, 0.08);
  return out;
}

// The tape: a music box over one warm chord at a time. Side B of something.
const CH = [
  [41, 53, 57, 60, 64],
  [38, 53, 57, 60, 65],
  [46, 53, 58, 62, 65],
  [43, 55, 58, 62, 64],
];
const TUNE = [77, 0, 81, 0, 84, 0, 0, 81, 79, 0, 0, 77, 0, 0, 76, 0, 74, 0, 77, 0, 81, 0, 0, 79, 0, 0, 74, 0, 72, 0, 0, 0];
const score: Score = (step, time) => {
  const bar = Math.floor(step / 16);
  const c = CH[bar % 4];
  if (step % 16 === 0) c.forEach((m, i) => playNote({ freq: m, midi: true, dur: 4.6, type: i ? "triangle" : "sine", gain: i ? 0.014 : 0.045, attack: 0.9, release: 2, filter: 700, detune: 12, wet: 0.35, vibrato: 5 }, time));
  const m = TUNE[(step + (bar % 8 >= 4 ? 4 : 0)) % 32];
  if (m && bar % 4 !== 3) {
    playNote({ freq: m, midi: true, dur: 0.03, type: "sine", gain: 0.034, attack: 0.004, release: 1.5, wet: 0.5, vibrato: 6 }, time);
    playNote({ freq: m + 19, midi: true, dur: 0.02, type: "sine", gain: 0.008, attack: 0.003, release: 0.5, wet: 0.5 }, time);
  }
};

export default function GlowStars() {
  const muted = useShell((st) => st.muted);
  const { toCanvasSpace } = useCanvas();
  const sky = useRef<HTMLCanvasElement>(null);
  const set = useRef<HTMLDivElement>(null);
  const [light, setLight] = useState(false);
  const [ch, setCh] = useState(0);
  const [stars, setStars] = useState<Stuck[]>([]);
  const channel = useRef(0);
  channel.current = ch;
  const mobile = useMemo(() => cutouts(A, "gs_mobile")[0]?.src ?? "", []);

  useMusic(score, 66, true, 4);

  useEffect(() => {
    setLight(sbGet(A, "light", false));
    setCh(sbGet(A, "channel", 0));
    setStars(sbGet<Stuck[] | null>(A, "stars", null) ?? firstNight());
  }, []);

  // the stars soak up the light, and come up slowly when it goes off
  const dark = useRef(1);
  useEffect(() => {
    const c = sky.current?.getContext("2d");
    if (!c) return;
    let raf = 0;
    const to = light ? 0 : 1;
    const step = () => {
      dark.current += (to - dark.current) * (light ? 0.3 : 0.05);
      if (Math.abs(to - dark.current) < 0.01) dark.current = to;
      drawStars(c, stars, dark.current);
      if (dark.current !== to) raf = requestAnimationFrame(step);
    };
    step();
    return () => cancelAnimationFrame(raf);
  }, [stars, light]);

  useEffect(() => {
    const el = set.current;
    if (!el) return;
    const tube = new Tube([1, 4, 8, 12, 2].map((n) => src("space", "sp_obj", n)));
    el.appendChild(tube.el);
    let raf = 0;
    const t0 = performance.now();
    const step = () => {
      tube.paint(channel.current, Math.max(0, (performance.now() - t0) / 1000));
      raf = requestAnimationFrame(step);
    };
    step();
    return () => {
      cancelAnimationFrame(raf);
      tube.el.remove();
    };
  }, []);

  // the street, a long way off, and crickets
  useEffect(() => {
    if (muted) return;
    const night = noiseLoop({ gain: 0.01, lowpass: 380, highpass: 60, attack: 4 });
    const id = window.setInterval(() => {
      if (Math.random() < 0.6) playNote({ freq: 4300, dur: 0.018, type: "sine", gain: 0.006, attack: 0.006, release: 0.03, pan: -0.6 });
    }, 900);
    return () => {
      night();
      window.clearInterval(id);
    };
  }, [muted]);

  const keep = (next: Stuck[]) => {
    setStars(next);
    sbSet(A, "stars", next);
  };

  const flip = () => {
    unlock();
    setLight(!light);
    sbSet(A, "light", !light);
    tone({ freq: light ? 1300 : 1900, toFreq: 500, duration: 0.03, type: "square", gain: 0.05 });
  };

  const tune = () => {
    unlock();
    const next = ch + 1 >= PROGRAMMES.length ? -1 : ch + 1;
    setCh(next);
    sbSet(A, "channel", next);
    playNoise({ dur: 0.16, gain: 0.03, highpass: 900, lowpass: 6000 });
  };

  const stick = (e: PointerEvent) => {
    unlock();
    if ((e.target as HTMLElement).closest("button")) return;
    const p = toCanvasSpace(e.clientX, e.clientY);
    const i = starAt(stars, p.x, p.y);
    if (i >= 0) {
      keep(stars.filter((_, k) => k !== i));
      tone({ freq: 500, toFreq: 1100, duration: 0.07, type: "triangle", gain: 0.06 });
      return;
    }
    const on = paintAt(p.x, p.y);
    if (!on || stars.length >= 400) return;
    const shape = [0, 1, 0, 1, 2, 0, 1, 3][stars.length % 8];
    keep([...stars, { ...on, shape, size: [0.085, 0.055, 0.14, 0.13][shape], turn: Math.random() * 6.28 }]);
    tone({ freq: 240, toFreq: 160, duration: 0.05, type: "sine", gain: 0.12 });
    tone({ freq: 1568 + (stars.length % 5) * 180, duration: 0.5, type: "sine", gain: 0.035, delay: 0.04 });
  };

  return (
    <div className={s.root} data-light={light || undefined} onPointerDown={stick}>
      <img className={s.room} src={src(A, "gs_room", 1)} alt="A child's bedroom at night, lit by a blacklight, with glow-in-the-dark stars on the ceiling" draggable={false} />
      <img className={`${s.room} ${s.lit}`} src={src(A, "gs_room", 2)} alt="" draggable={false} />
      <canvas ref={sky} className={s.stars} width={1600} height={900} />
      <img className={s.mobile} src={mobile} alt="" draggable={false} />
      <div ref={set} className={s.screen} />
      <button type="button" className={s.lamp} onClick={flip} aria-label={`Ceiling light ${light ? "off" : "on"}`} />
      <button type="button" className={s.switch} onClick={flip} aria-label={`Light switch ${light ? "off" : "on"}`} />
      <button type="button" className={s.set} onClick={tune} aria-label="Change the channel" />
      <h1 className={s.name}>Glow-Star Bedroom</h1>
    </div>
  );
}
