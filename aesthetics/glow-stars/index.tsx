"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useCanvas } from "@/components/CanvasStage";
import { src } from "@/lib/assets";
import { noiseLoop, tick, tone, unlock } from "@/lib/audio";
import { playNoise, playNote, useMusic, type Score } from "@/lib/music";
import { sbGet, sbSet } from "@/lib/storage";
import { useShell } from "@/lib/store";
import { PROGRAMMES } from "./tv";
import type { Act, Hit, Lights, Room, Stuck } from "./Room";
import s from "./styles.module.css";

/**
 * Channel — Glow-Star Bedroom.
 *
 * Sitting up in bed in 1998, after lights-out. Plastic stars on the ceiling that drink
 * light and give it back slowly, a blacklight, the carpet from the bowling alley, and a
 * television that should be off. Drag to look about; press things to work them; press
 * bare paint to stick a star there, press a star to peel it off.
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

const TIPS: Partial<Record<Act, string>> = {
  lamp: "ceiling light",
  uv: "blacklight",
  globe: "globe",
  tape: "tape player",
  curtain: "curtains",
  tv: "television",
};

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
  const { toCanvasSpace, scale } = useCanvas();
  const host = useRef<HTMLDivElement>(null);
  const room = useRef<Room | null>(null);
  const [ready, setReady] = useState(false);
  const [lights, setLights] = useState<Lights>({ lamp: false, uv: true, globe: true });
  const [ch, setCh] = useState(0);
  const [tape, setTape] = useState(true);
  const [stars, setStars] = useState<Stuck[]>([]);
  const [tip, setTip] = useState<{ x: number; y: number; act: Act } | null>(null);
  const drag = useRef<{ x: number; y: number; far: number } | null>(null);
  const quiet = useRef(muted);
  quiet.current = muted;

  useMusic(score, 66, tape, 4);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const l = sbGet<Lights>(A, "lights", { lamp: false, uv: true, globe: true });
    const c = sbGet(A, "channel", 0);
    const up = sbGet<Stuck[] | null>(A, "stars", null) ?? firstNight();
    setLights(l);
    setCh(c);
    setTape(sbGet(A, "tape", true));
    setStars(up);
    let gone = false;
    let made: Room | null = null;
    void import("./Room").then(({ Room: Built }) => {
      if (gone) return;
      const sp = (n: number) => src("space", "sp_obj", n);
      made = new Built(el, {
        tex: (n) => src(A, "gs_tex", n),
        nrm: (n) => src(A, "gs_nrm", n),
        posters: [sp(13), sp(3), sp(5), sp(11)],
        outside: src("last-day", "ld_walk", 2),
        earth: src("silicon-dreams", "sd_earth", 1),
        cosmos: [sp(1), sp(4), sp(8), sp(12), sp(2)],
      });
      Object.assign(made.lights, l);
      made.channel = c;
      made.setStars(up);
      made.onVisit = () => {
        // slippers on the landing: four steps, a pause, four more
        [1.3, 1.9, 2.5, 3.1, 6.4, 7.0, 7.6].forEach((d) => tone({ freq: 72, toFreq: 44, duration: 0.14, gain: 0.05, delay: d }));
      };
      room.current = made;
      setReady(true);
    });
    return () => {
      gone = true;
      made?.dispose();
      room.current = null;
    };
  }, []);

  useEffect(() => {
    room.current?.resize(scale * Math.min(window.devicePixelRatio, 1.5));
  }, [scale, ready]);

  // crickets, the street, and the whine of a tube that is on
  useEffect(() => {
    if (muted) return;
    const night = noiseLoop({ gain: 0.01, lowpass: 380, highpass: 60, attack: 4 });
    const id = window.setInterval(() => {
      if (Math.random() < 0.6) for (let i = 0; i < 3; i++) playNote({ freq: 4300, dur: 0.018, type: "sine", gain: 0.006, attack: 0.006, release: 0.03, pan: -0.6 }, undefined);
    }, 900);
    return () => {
      night();
      window.clearInterval(id);
    };
  }, [muted]);

  useEffect(() => {
    if (muted || ch !== PROGRAMMES.length - 1) return;
    return noiseLoop({ gain: 0.012, lowpass: 6000, highpass: 900, attack: 0.2 });
  }, [muted, ch]);

  const keep = (next: Stuck[]) => {
    setStars(next);
    room.current?.setStars(next);
    sbSet(A, "stars", next);
  };

  const flip = (k: keyof Lights) => {
    const next = { ...lights, [k]: !lights[k] };
    setLights(next);
    if (room.current) Object.assign(room.current.lights, next);
    sbSet(A, "lights", next);
    tone({ freq: next[k] ? 1900 : 1300, toFreq: 500, duration: 0.03, type: "square", gain: 0.05 });
    if (k === "uv" && next.uv) tone({ freq: 118, duration: 0.7, type: "sawtooth", gain: 0.012 });
  };

  const tune = (next: number) => {
    setCh(next);
    if (room.current) room.current.channel = next;
    sbSet(A, "channel", next);
    playNoise({ dur: 0.16, gain: 0.03, highpass: 900, lowpass: 6000 });
    tone({ freq: 2100, toFreq: 700, duration: 0.03, type: "square", gain: 0.03 });
  };

  const press = (h: Hit | null) => {
    if (!h) return;
    if (h.act === "lamp" || h.act === "uv" || h.act === "globe") flip(h.act);
    else if (h.act === "tv") tune(ch + 1 >= PROGRAMMES.length ? -1 : ch + 1);
    else if (h.act === "tape") {
      tick();
      setTape(!tape);
      sbSet(A, "tape", !tape);
    } else if (h.act === "curtain") {
      if (room.current) room.current.curtainOpen = !room.current.curtainOpen;
      playNoise({ dur: 0.4, gain: 0.03, highpass: 1500, lowpass: 7000 });
    } else if (h.act === "duck") {
      room.current?.squeak();
      tone({ freq: 900, toFreq: 1700, duration: 0.09, type: "triangle", gain: 0.1 });
      tone({ freq: 1500, toFreq: 800, duration: 0.14, type: "triangle", gain: 0.07, delay: 0.11 });
    } else if (h.act === "star" && h.star !== undefined) {
      keep(stars.filter((_, i) => i !== h.star));
      tone({ freq: 500, toFreq: 1100, duration: 0.07, type: "triangle", gain: 0.06 });
    } else if (h.act === "wall" && h.at && stars.length < 400) {
      const shape = [0, 1, 0, 1, 2, 0, 1, 3][stars.length % 8];
      keep([...stars, { ...h.at, shape, size: [0.085, 0.055, 0.14, 0.13][shape], turn: Math.random() * 6.28 }]);
      tone({ freq: 240, toFreq: 160, duration: 0.05, type: "sine", gain: 0.12 });
      tone({ freq: 1568 + (stars.length % 5) * 180, duration: 0.5, type: "sine", gain: 0.035, delay: 0.04 });
    }
  };

  const at = (e: PointerEvent) => toCanvasSpace(e.clientX, e.clientY);

  return (
    <div
      className={s.root}
      data-hot={tip ? tip.act : undefined}
      onPointerDown={(e) => {
        unlock();
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current = { ...at(e), far: 0 };
      }}
      onPointerMove={(e) => {
        const p = at(e);
        const d = drag.current;
        if (d) {
          d.far += Math.abs(p.x - d.x) + Math.abs(p.y - d.y);
          if (d.far > 6) {
            room.current?.look(-(p.x - d.x), p.y - d.y);
            setTip(null);
          }
          d.x = p.x;
          d.y = p.y;
          return;
        }
        const h = room.current?.pick(p.x, p.y);
        setTip(h ? { ...p, act: h.act } : null);
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        if (d && d.far <= 6) {
          const p = at(e);
          press(room.current?.pick(p.x, p.y) ?? null);
        }
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onPointerLeave={() => setTip(null)}
    >
      <div ref={host} className={s.room} data-ready={ready || undefined} role="img" aria-label="A child's bedroom at night: glow-in-the-dark stars on the ceiling, a blacklight, a patterned carpet and a television left on" />
      <h1 className={s.name}>Glow-Star Bedroom</h1>
      {tip && TIPS[tip.act] && (
        <span className={s.tip} style={{ left: Math.min(1420, tip.x + 18), top: tip.y + 20 }}>
          {TIPS[tip.act]}
        </span>
      )}
      <div className={s.keys}>
        <button type="button" onClick={() => flip("lamp")}>ceiling light {lights.lamp ? "off" : "on"}</button>
        <button type="button" onClick={() => flip("uv")}>blacklight {lights.uv ? "off" : "on"}</button>
        <button type="button" onClick={() => tune(ch + 1 >= PROGRAMMES.length ? -1 : ch + 1)}>next channel</button>
      </div>
    </div>
  );
}
