"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useCanvas } from "@/components/CanvasStage";
import { slot, src } from "@/lib/assets";
import { audioBus, noiseLoop, tone, unlock } from "@/lib/audio";
import { playNoise, playNote, useMusic, type Score } from "@/lib/music";
import { sbGet, sbSet } from "@/lib/storage";
import { useShell } from "@/lib/store";
import { Den, type Lamp, type RGB } from "./light";
import { MARK } from "./place";
import { around, onto } from "./quad";
import { drawStars, firstNight, starAt, wallAt, type Stuck } from "./stars";
import { PROGRAMMES, Tube } from "./tv";
import s from "./styles.module.css";

/**
 * Channel — Glow-Star Bedroom.
 *
 * The room you had when you were ten, at night, in the rain, from the nest of blankets on the
 * floor. Everything that lights up can be switched; the projector turns the whole place into
 * somewhere else. The cat is asleep.
 */

const A = "glow-stars";

interface On {
  disc: number;
  tv1: number;
  tv2: number;
  lava: boolean;
  fairy: boolean;
  hand: number;
  radio: boolean;
}
const FIRST: On = { disc: 1, tv1: 1, tv2: 0, lava: true, fairy: true, hand: 0, radio: true };
const DISCS = ["off", "stars", "deep space", "under the sea", "northern lights"];
/** what's on the little screen, and the light it gives your blanket */
const HANDS: { c: string; rgb: RGB; text: string }[] = [
  { c: "#7fe0b4", rgb: [0.45, 1, 0.7], text: "PRESS\nSTART" },
  { c: "#e88ab0", rgb: [1, 0.45, 0.7], text: "1UP\n\u2665 \u2665 \u2665" },
  { c: "#8db4ff", rgb: [0.45, 0.6, 1], text: "SAVE?\n> YES" },
  { c: "#10141a", rgb: [0, 0, 0], text: "" },
];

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

const lin = (v: number) => v ** 2.2;

export default function GlowStars() {
  const muted = useShell((st) => st.muted);
  const { toCanvasSpace } = useCanvas();
  const host = useRef<HTMLDivElement>(null);
  const top = useRef<HTMLDivElement>(null);
  const low = useRef<HTMLDivElement>(null);
  const sky = useRef<HTMLCanvasElement>(null);
  const den = useRef<Den | null>(null);
  const [on, setOn] = useState<On>(FIRST);
  const [stars, setStars] = useState<Stuck[]>([]);
  const [ready, setReady] = useState(false);
  const [purr, setPurr] = useState(0);
  const [moth, setMoth] = useState(0);
  const [odd, setOdd] = useState(0);
  const now = useRef(on);
  now.current = on;
  const snowy = useRef(0);

  useMusic(score, 58, on.radio, 4);

  useEffect(() => {
    setOn({ ...FIRST, ...sbGet<Partial<On>>(A, "on", {}) });
    setStars(sbGet<Stuck[] | null>(A, "stuck", null) ?? firstNight());
  }, []);

  const set = (next: Partial<On>) => {
    unlock();
    const all = { ...now.current, ...next };
    setOn(all);
    sbSet(A, "on", all);
  };

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let d: Den;
    try {
      d = new Den(el, { rooms: slot(A, "gs_lit").map((x) => x.src), toys: slot(A, "gs_toys").map((x) => x.src), depth: "/depth/den_depth.png" });
    } catch {
      return;
    }
    den.current = d;
    d.onReady = () => setReady(true);
    const pics = [1, 4, 8, 12, 2].map((n) => src("space", "sp_obj", n));
    const sets: [Lamp, Tube, HTMLDivElement | null, "tv1" | "tv2"][] = [["tv1", new Tube(pics), top.current, "tv1"], ["tv2", new Tube(pics), low.current, "tv2"]];
    for (const [, tube, box] of sets) box?.appendChild(tube.el);
    let raf = 0;
    const t0 = performance.now();
    const step = () => {
      raf = requestAnimationFrame(step);
      const t = (performance.now() - t0) / 1000;
      for (const [lamp, tube, , key] of sets) {
        tube.paint(snowy.current > performance.now() ? PROGRAMMES.length - 1 : now.current[key], t + (key === "tv1" ? 40 : 0));
        const { r, g, b } = tube.glow;
        const k = key === "tv1" ? 6.5 : 13;
        // a small set in a dark room does more than its share
        d.want[lamp] = [lin(r) * k, lin(g) * k, lin(b) * k];
      }
    };
    step();
    return () => {
      cancelAnimationFrame(raf);
      for (const [, tube] of sets) tube.el.remove();
      d.dispose();
      den.current = null;
    };
  }, []);

  useEffect(() => {
    const d = den.current;
    if (!d) return;
    d.show(on.disc);
    d.want.lava = on.lava ? [1, 1, 1] : [0, 0, 0];
    d.want.fairy = on.fairy ? [1, 1, 1] : [0, 0, 0];
    d.want.hand = HANDS[on.hand].rgb;
  }, [on, ready]);

  useEffect(() => {
    const c = sky.current?.getContext("2d");
    if (c) drawStars(c, stars);
  }, [stars]);

  // rain on the roof, rain on the glass, and thunder that has somewhere else to be
  useEffect(() => {
    if (muted) return;
    const roof = noiseLoop({ gain: 0.03, lowpass: 900, highpass: 140, attack: 3 });
    const glass = noiseLoop({ gain: 0.007, lowpass: 7000, highpass: 2600, attack: 3 });
    const drip = window.setInterval(() => {
      if (Math.random() < 0.5) playNote({ freq: 1400 + Math.random() * 1500, dur: 0.012, type: "sine", gain: 0.008, attack: 0.002, release: 0.05, pan: -0.5 });
    }, 420);
    return () => {
      roof();
      glass();
      window.clearInterval(drip);
    };
  }, [muted]);

  useEffect(() => {
    const id = window.setInterval(() => {
      if (!document.hidden && Math.random() < 0.5) storm(0.5);
    }, 26000);
    return () => window.clearInterval(id);
  }, []);

  const disc = (n: number) => {
    set({ disc: n });
    tone({ freq: 220, toFreq: 340, duration: 0.09, type: "square", gain: 0.03 });
    playNoise({ dur: 0.5, gain: 0.02, highpass: 400, lowpass: 1800 });
    if (n === 1) [84, 88, 91, 96].forEach((m, i) => ping(m, 0.12 + i * 0.09));
    if (n === 2) [48, 55, 62, 69, 76].forEach((m, i) => ping(m, 0.1 + i * 0.16, 2.4));
    if (n === 3) {
      tone({ freq: 190, toFreq: 420, duration: 1.7, type: "sine", gain: 0.05, delay: 0.3 });
      tone({ freq: 410, toFreq: 160, duration: 1.9, type: "sine", gain: 0.045, delay: 2.1 });
    }
    if (n === 4) [69, 76, 81, 83].forEach((m, i) => ping(m, 0.1 + i * 0.22, 2));
  };

  const click = (freq = 900) => tone({ freq, toFreq: freq * 0.5, duration: 0.03, type: "square", gain: 0.035 });

  const flick = (key: "tv1" | "tv2") => {
    const n = now.current[key] + 1;
    set({ [key]: n >= PROGRAMMES.length ? -1 : n });
    playNoise({ dur: 0.16, gain: 0.03, highpass: 900, lowpass: 6000 });
  };

  /** 25 Hz, and a bit under the breath. */
  const stroke = () => {
    unlock();
    setPurr(purr + 1);
    const at = audioBus()?.ctx.currentTime;
    if (at === undefined) return;
    for (let i = 0; i < 54; i++) playNoise({ dur: 0.022, gain: 0.05 * Math.sin(((i % 27) / 27) * Math.PI) + 0.008, highpass: 40, lowpass: 260 }, at + i * 0.042);
  };

  const hug = () => {
    unlock();
    den.current?.nudge();
    tone({ freq: 330, toFreq: 230, duration: 0.18, type: "triangle", gain: 0.05 });
    tone({ freq: 260, toFreq: 390, duration: 0.2, type: "triangle", gain: 0.04, delay: 0.2 });
  };

  const poster = (which: string) => {
    unlock();
    if (which === "p_saturn") disc(2);
    if (which === "p_wave") disc(3);
    if (which === "p_moon") disc(4);
    if (which === "p_dino") {
      tone({ freq: 150, toFreq: 48, duration: 1.1, type: "sawtooth", gain: 0.07 });
      playNoise({ dur: 1.1, gain: 0.09, highpass: 60, lowpass: 700 });
      den.current?.nudge();
    }
    if (which === "p_map") [67, 71, 74, 79, 83].forEach((m, i) => ping(m, i * 0.08));
    if (which === "p_ufo") {
      // they heard you
      snowy.current = performance.now() + 2600;
      setOdd(odd + 1);
      for (let i = 0; i < 10; i++) tone({ freq: i % 2 ? 620 : 480, toFreq: i % 2 ? 480 : 620, duration: 0.24, type: "sine", gain: 0.03, delay: i * 0.24 });
    }
  };

  const stick = (e: PointerEvent) => {
    if ((e.target as HTMLElement).closest("button")) return;
    unlock();
    const p = toCanvasSpace(e.clientX, e.clientY);
    const i = starAt(stars, p.x, p.y);
    let next: Stuck[] | null = null;
    if (i >= 0) {
      next = stars.filter((_, k) => k !== i);
      tone({ freq: 500, toFreq: 1100, duration: 0.07, type: "triangle", gain: 0.06 });
    } else if (den.current?.at && stars.length < 300) {
      const on = wallAt(p.x, p.y, den.current.at);
      if (!on) return;
      next = [...stars, { ...on, size: [0.05, 0.032, 0.07, 0.04][stars.length % 4], turn: Math.random() * 6.28 }];
      tone({ freq: 240, toFreq: 160, duration: 0.05, type: "sine", gain: 0.12 });
      tone({ freq: 1568 + (stars.length % 5) * 180, duration: 0.5, type: "sine", gain: 0.035, delay: 0.04 });
    }
    if (!next) return;
    setStars(next);
    sbSet(A, "stuck", next);
  };

  /** Thunder, some seconds after. */
  function storm(k = 1) {
    den.current?.lightning();
    window.setTimeout(() => {
      if (!den.current) return;
      playNoise({ dur: 2.6, gain: 0.12 * k, highpass: 30, lowpass: 210 });
      tone({ freq: 62, toFreq: 34, duration: 2, type: "sine", gain: 0.09 * k });
    }, 900);
  }

  const lava = around([[MARK.lava[0], MARK.lava[1]], [MARK.lava[2], MARK.lava[3]]], 10);
  const [px, py] = MARK.projector[0];
  const [mx, my] = MARK.mug[0];
  const hand = HANDS[on.hand];

  return (
    <div className={s.root} onPointerDown={stick}>
      <img className={s.room} src={src(A, "gs_room", 1)} alt="A small bedroom at night in the rain: coloured stars thrown over the walls, two old televisions glowing, a cat asleep on a nest of blankets" draggable={false} />
      <div ref={host} className={s.live} data-on={ready || undefined} />
      <canvas ref={sky} className={s.stars} width={1600} height={900} />
      <div ref={top} className={s.tube} data-off={on.tv1 < 0 || undefined} style={{ transform: onto(256, 192, MARK.tv1) }} />
      <div ref={low} className={s.tube} data-off={on.tv2 < 0 || undefined} style={{ transform: onto(256, 192, MARK.tv2) }} />
      <div className={s.pocket} style={{ transform: onto(148, 100, MARK.handheld), background: hand.c }}>
        {hand.text}
      </div>
      {[0, 1, 2].map((i) => (
        <i key={i} className={s.steam} style={{ left: mx - 16 + i * 9, top: my - 92, animationDelay: `${-i * 1.6}s` }} />
      ))}

      <button type="button" style={around(MARK.window, 0)} onClick={() => { unlock(); storm(); }} aria-label="Look out at the rain" />
      {(["p_saturn", "p_moon", "p_wave", "p_map", "p_dino", "p_ufo"] as const).map((k) => (
        <button key={k} type="button" className={s.poster} style={{ clipPath: `polygon(${MARK[k].map(([x, y]) => `${x}px ${y}px`).join(",")})` }} onClick={() => poster(k)} aria-label={`Poster: ${k.slice(2)}`} />
      ))}
      <button type="button" style={{ left: 240, top: 126, width: 66, height: 216 }} onClick={() => { unlock(); setMoth(moth + 1); playNoise({ dur: 0.5, gain: 0.03, highpass: 900, lowpass: 3000 }); }} aria-label="Poster: moth" />
      <button type="button" style={around(MARK.tv1, 14)} onClick={() => flick("tv1")} aria-label="Top television: change the channel" />
      <button type="button" style={around(MARK.tv2, 10)} onClick={() => flick("tv2")} aria-label="Bottom television: change the channel" />
      <button type="button" style={lava} onClick={() => { click(); set({ lava: !on.lava }); }} aria-label="Lava lamp" />
      <button type="button" style={{ left: lava.left + lava.width + 2, top: lava.top + 34, width: 72, height: 38 }} onClick={() => { click(500); set({ radio: !on.radio }); }} aria-label="Radio" />
      <button type="button" style={{ left: 480, top: 196, width: 210, height: 34 }} onClick={() => { click(1300); set({ fairy: !on.fairy }); }} aria-label="Fairy lights" />
      <button type="button" className={s.round} style={{ left: px - 46, top: py - 40, width: 92, height: 70 }} onClick={() => disc((on.disc + 1) % DISCS.length)} aria-label={`Projector: ${DISCS[on.disc]}. Next disc`} />
      <button type="button" style={{ left: 200, top: 490, width: 150, height: 110 }} onClick={hug} aria-label="Hug the bear" />
      <button type="button" className={s.round} style={{ left: 60, top: 604, width: 510, height: 220 }} onClick={stroke} aria-label="Stroke the cat" />
      <button type="button" style={around(MARK.handheld, 16)} onClick={() => { const n = (on.hand + 1) % HANDS.length; set({ hand: n }); [988, 1319].forEach((f, i) => tone({ freq: f, duration: 0.09 + i * 0.25, type: "square", gain: 0.025, delay: i * 0.09 })); }} aria-label="Handheld game" />

      {purr > 0 && Array.from({ length: 5 }, (_, i) => (
        <i key={`${purr}-${i}`} className={s.z} style={{ left: 170 + i * 26, top: 610 - (i % 2) * 14, animationDelay: `${i * 0.34}s` }}>
          {i % 2 ? "\u2665" : "prr"}
        </i>
      ))}
      {moth > 0 && <i key={`moth-${moth}`} className={s.moth}><b /><b /></i>}
      {odd > 0 && <i key={`odd-${odd}`} className={s.odd} />}
      <h1 className={s.name}>Glow-Star Bedroom</h1>
    </div>
  );
}

function ping(midi: number, delay: number, duration = 0.9) {
  tone({ freq: 440 * 2 ** ((midi - 69) / 12), duration, type: "sine", gain: 0.032, delay });
}
