"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { useCanvas } from "@/components/CanvasStage";
import { src } from "@/lib/assets";
import { noiseLoop, tick, tone, unlock } from "@/lib/audio";
import { playNoise, playNote, useMusic, type Score } from "@/lib/music";
import { sbGet, sbRemove, sbSet } from "@/lib/storage";
import { useShell } from "@/lib/store";
import type { Classroom, Hit, Tool } from "./Classroom";
import { oldDesk } from "./paper";
import { PLACES, Walk } from "./Walk";
import s from "./styles.module.css";

/**
 * Channel — Last Day of School.
 *
 * Twenty-seven minutes past three, golden light, nothing left to teach. You are at your
 * own desk: draw on it, throw paper darts, or press the clock to make it hurry. When the
 * bell goes, the door opens, and it's a walk home through five real evenings.
 */

const A = "last-day";
const DW = 1400;
const DH = 1040;

const PEN: Record<Tool, { col: string; w: number }> = {
  pencil: { col: "rgba(58,56,60,.72)", w: 4 },
  blue: { col: "rgba(34,52,150,.86)", w: 5 },
  red: { col: "rgba(186,34,28,.84)", w: 5 },
  rubber: { col: "#000", w: 46 },
};

/** One stroke: tool, then x,y pairs in desk pixels. */
interface Stroke {
  t: Tool;
  p: number[];
}

function ink(c: CanvasRenderingContext2D, st: Stroke) {
  c.save();
  c.lineCap = "round";
  c.lineJoin = "round";
  c.strokeStyle = PEN[st.t].col;
  c.lineWidth = PEN[st.t].w;
  if (st.t === "rubber") c.globalCompositeOperation = "destination-out";
  c.beginPath();
  c.moveTo(st.p[0], st.p[1]);
  if (st.p.length === 2) c.lineTo(st.p[0] + 0.1, st.p[1]);
  for (let i = 2; i < st.p.length; i += 2) c.lineTo(st.p[i], st.p[i + 1]);
  c.stroke();
  c.restore();
}

// Indoors: a slow, slightly out-of-tune piano. Outside: the same four chords, opened out.
const CH = [
  [48, 55, 64, 67, 71],
  [45, 52, 60, 67, 71],
  [41, 53, 60, 64, 69],
  [43, 50, 59, 62, 69],
];
const TUNE = [79, 0, 0, 76, 0, 74, 0, 0, 72, 0, 74, 0, 76, 0, 0, 0, 71, 0, 0, 72, 0, 74, 0, 0, 67, 0, 0, 0, 0, 0, 0, 0];

export default function LastDay() {
  const muted = useShell((st) => st.muted);
  const { toCanvasSpace, scale } = useCanvas();
  const host = useRef<HTMLDivElement>(null);
  const room = useRef<Classroom | null>(null);
  const desk = useRef<HTMLCanvasElement | null>(null);
  const strokes = useRef<Stroke[]>([]);
  const drawing = useRef<Stroke | null>(null);
  const [ready, setReady] = useState(false);
  const [tool, setTool] = useState<Tool>("pencil");
  const [lean, setLean] = useState(false);
  const [bell, setBell] = useState(false);
  /** -1 is the classroom; 0.. is how far home you've got */
  const [at, setAt] = useState(-1);
  const [leaving, setLeaving] = useState(false);
  const [lit, setLit] = useState(false);
  const [hot, setHot] = useState<string | null>(null);
  const drag = useRef<{ x: number; y: number; far: number } | null>(null);
  const outside = at >= 0;

  const score: Score = useCallback(
    (step, time, d) => {
      const bar = Math.floor(step / 8);
      const c = CH[bar % 4];
      const i = step % 8;
      if (i === 0) {
        playNote({ freq: c[0] - (outside ? 12 : 0), midi: true, dur: d * 7, type: "triangle", gain: 0.05, attack: 0.02, release: 1.4, filter: 500, wet: 0.3 }, time);
        if (outside) c.slice(1).forEach((m, k) => playNote({ freq: m, midi: true, dur: d * 7.6, type: "sawtooth", gain: 0.009, attack: 1, release: 2, filter: 900, detune: 14, wet: 0.7, pan: (k - 1.5) * 0.4 }, time));
      }
      const m = c[1 + ([0, 2, 1, 3, 2, 1, 3, 2][i] % 4)];
      playNote({ freq: m, midi: true, dur: 0.12, type: "triangle", gain: i % 2 ? 0.014 : 0.022, attack: 0.006, release: 0.9, filter: 1500, detune: 7, wet: 0.45 }, time);
      const t = TUNE[step % 32];
      if (t && (outside || bar % 8 < 4)) playNote({ freq: t, midi: true, dur: 0.2, type: "sine", gain: 0.03, attack: 0.01, release: 1.5, wet: 0.6, vibrato: 4 }, time);
    },
    [outside],
  );
  useMusic(score, outside ? 84 : 72, true, 2);

  useEffect(() => {
    if (muted) return;
    // indoors, a class that has stopped pretending; outdoors, the evening
    const room1 = noiseLoop({ gain: outside ? 0.012 : 0.016, lowpass: outside ? 900 : 620, highpass: 180, attack: 2 });
    const id = window.setInterval(() => {
      if (outside) {
        // a blackbird, somewhere on an aerial
        if (Math.random() < 0.35) {
          const b = 2000 + Math.random() * 900;
          [0, 0.11, 0.21, 0.36].forEach((dl, i) => tone({ freq: b * (1 + ((i * 7) % 4) * 0.09), toFreq: b * (1.1 - i * 0.05), duration: 0.1, gain: 0.012, delay: dl }));
        }
      } else tone({ freq: 2600, toFreq: 1800, duration: 0.02, type: "square", gain: 0.006 });
    }, outside ? 2600 : 1000);
    return () => {
      room1();
      window.clearInterval(id);
    };
  }, [muted, outside]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let off = false;
    let made: Classroom | null = null;
    const pad = document.createElement("canvas");
    pad.width = DW;
    pad.height = DH;
    desk.current = pad;
    strokes.current = sbGet<Stroke[]>(A, "desk", []);
    // the handwriting has to be here before anything is written with it
    const fonts = Promise.all([document.fonts.load('60px "Schoolbell"'), document.fonts.load('60px "Reenie Beanie"')]).catch(() => {});
    void Promise.all([import("./Classroom"), fonts]).then(([{ Classroom: Built }]) => {
      if (off) return;
      const c = pad.getContext("2d");
      if (c) {
        oldDesk(c, DW, DH);
        strokes.current.forEach((st) => ink(c, st));
      }
      made = new Built(
        el,
        {
          tex: (n) => src(A, "ld_tex", n),
          nrm: (n) => src(A, "ld_nrm", n),
          rough: src(A, "ld_rgh", 1),
          field: src(A, "ld_walk", 3),
          sky: src(A, "ld_sky", 1),
          map: src("silicon-dreams", "sd_earth", 1),
          prints: [src(A, "ld_walk", 4), src("frutiger-aero", "fa_butterfly", 1), src(A, "ld_walk", 2)],
        },
        pad,
      );
      made.onBell = () => {
        setBell(true);
        setLean(false);
        if (made) {
          made.lean = false;
          made.open();
          made.face(0.5, -0.03);
        }
        for (let i = 0; i < 46; i++) {
          tone({ freq: 1180 + (i % 2) * 34, duration: 0.09, type: "square", gain: 0.026, delay: i * 0.066 });
          tone({ freq: 2410, duration: 0.05, type: "triangle", gain: 0.03, delay: i * 0.066 });
        }
        // twenty-six chairs
        for (let i = 0; i < 14; i++) window.setTimeout(() => playNoise({ dur: 0.12 + Math.random() * 0.2, gain: 0.035, highpass: 300, lowpass: 1500, pan: Math.random() * 1.6 - 0.8 }), 900 + Math.random() * 3200);
      };
      room.current = made;
      if (process.env.NODE_ENV !== "production") (window as unknown as { room12?: Classroom }).room12 = made;
      setReady(true);
    });
    return () => {
      off = true;
      made?.dispose();
      room.current = null;
    };
  }, []);

  useEffect(() => {
    room.current?.resize(scale * Math.min(window.devicePixelRatio, 1.5));
  }, [scale, ready]);

  // The classroom is a long way behind you by the second place; stop drawing it.
  useEffect(() => {
    if (at !== 1) return;
    room.current?.dispose();
    room.current = null;
  }, [at]);

  useEffect(() => {
    setLit(false);
    if (at < 0) return;
    const id = window.setTimeout(() => setLit(true), 3600);
    return () => window.clearTimeout(id);
  }, [at]);

  const home = at === PLACES.length - 1;

  const onward = useCallback(() => {
    unlock();
    if (leaving) return;
    [0, 0.42, 0.84].forEach((d, i) => tone({ freq: i % 2 ? 96 : 88, toFreq: 54, duration: 0.11, gain: 0.07, delay: d }));
    if (at < 0) {
      setLeaving(true);
      setLean(false);
      room.current?.go();
      window.setTimeout(() => {
        setAt(0);
        setLeaving(false);
      }, 2300);
    } else if (home) useShell.getState().beginTransition("glow-stars");
    else setAt(at + 1);
  }, [at, home, leaving]);

  const back = useCallback(() => {
    // you can't go back into school
    if (at > 1) setAt(at - 1);
  }, [at]);

  const wheel = useRef(0);
  useEffect(() => {
    if (!outside) return;
    const onWheel = (e: WheelEvent) => {
      const now = performance.now();
      if (now - wheel.current < 1100 || Math.abs(e.deltaY) < 8) return;
      wheel.current = now;
      if (e.deltaY < 0) back();
      else if (!home) onward();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.code === "KeyW" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!home) onward();
      } else if (e.code === "KeyS" || e.key === "ArrowDown") {
        e.preventDefault();
        back();
      }
    };
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
    };
  }, [outside, onward, back, home]);

  const sitUp = useCallback(() => {
    setLean(false);
    if (room.current) room.current.lean = false;
  }, []);

  useEffect(() => {
    if (!lean) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && sitUp();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [lean, sitUp]);

  const pickUp = (t: Tool) => {
    setTool(t);
    room.current?.hold(t);
    tick();
  };

  const press = (h: Hit | null) => {
    const r = room.current;
    if (!h || !r) return;
    if (h.act === "clock") {
      if (!bell) {
        r.rate = r.rate > 8 ? 2 : 46;
        tick();
      }
    } else if (h.act === "door") onward();
    else if (h.act === "desk" || h.act === "tool") {
      r.lean = true;
      setLean(true);
      if (h.tool) pickUp(h.tool);
      playNoise({ dur: 0.18, gain: 0.02, highpass: 400, lowpass: 2400 });
    } else if (h.act === "apple") {
      [0, 0.05].forEach((d) => window.setTimeout(() => playNoise({ dur: 0.09, gain: 0.09, highpass: 900, lowpass: 5200 }), d * 1000));
    } else if (h.point) {
      r.throwAt(h.point);
      playNoise({ dur: 0.35, gain: 0.02, highpass: 1200, lowpass: 5000 });
    }
  };

  const pos = (e: PointerEvent) => toCanvasSpace(e.clientX, e.clientY);

  const down = (e: PointerEvent) => {
    unlock();
    if (outside || leaving) return;
    if ((e.target as HTMLElement).closest("button")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = pos(e);
    drag.current = { ...p, far: 0 };
    if (!lean) return;
    const h = room.current?.pick(p.x, p.y);
    if (h?.act === "tool" && h.tool) {
      pickUp(h.tool);
      drag.current = null;
    } else if (h?.uv) {
      drawing.current = { t: tool, p: [Math.round(h.uv[0] * DW), Math.round(h.uv[1] * DH)] };
      lay();
    }
  };

  const lay = () => {
    const c = desk.current?.getContext("2d");
    const st = drawing.current;
    if (!c || !st || !room.current) return;
    ink(c, { t: st.t, p: st.p.slice(-4) });
    room.current.ink.needsUpdate = true;
  };

  const move = (e: PointerEvent) => {
    if (outside || leaving) return;
    const p = pos(e);
    const st = drawing.current;
    if (st) {
      const h = room.current?.pick(p.x, p.y);
      if (h?.uv) {
        const x = Math.round(h.uv[0] * DW);
        const y = Math.round(h.uv[1] * DH);
        const n = st.p.length;
        const far = Math.hypot(x - st.p[n - 2], y - st.p[n - 1]);
        if (far > 3) {
          st.p.push(x, y);
          lay();
          if (n % 12 === 0) playNoise({ dur: 0.05, gain: 0.008, highpass: 1800, lowpass: 6000 });
        }
      }
      return;
    }
    const d = drag.current;
    if (d) {
      d.far += Math.abs(p.x - d.x) + Math.abs(p.y - d.y);
      if (d.far > 6) room.current?.look(-(p.x - d.x), p.y - d.y);
      d.x = p.x;
      d.y = p.y;
      return;
    }
    setHot(room.current?.pick(p.x, p.y)?.act ?? null);
  };

  const up = (e: PointerEvent) => {
    if (drawing.current) {
      strokes.current.push(drawing.current);
      drawing.current = null;
      // a desk holds a lot, but storage doesn't hold everything
      let list = strokes.current;
      while (list.reduce((n, q) => n + q.p.length, 0) > 60000) list = list.slice(8);
      strokes.current = list;
      sbSet(A, "desk", list);
      drag.current = null;
      return;
    }
    const d = drag.current;
    drag.current = null;
    if (!d || d.far > 6) return;
    const p = pos(e);
    if (lean) sitUp();
    else press(room.current?.pick(p.x, p.y) ?? null);
  };

  const wipe = () => {
    strokes.current = [];
    sbRemove(A, "desk");
    const c = desk.current?.getContext("2d");
    if (c) oldDesk(c, DW, DH);
    if (room.current) room.current.ink.needsUpdate = true;
    playNoise({ dur: 0.5, gain: 0.04, highpass: 500, lowpass: 3000 });
  };

  return (
    <div className={s.root} data-hot={!outside && !lean ? (hot ?? undefined) : undefined} data-lean={lean || undefined} data-out={outside || undefined} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div ref={host} className={s.room} data-ready={ready || undefined} data-gone={outside || undefined} role="img" aria-label="An empty classroom in late golden sun: rows of desks, a chalkboard that says have a wonderful summer, a clock nearly at half past three" />
      {outside && <Walk at={at} lit={lit} onLamp={() => setLit(true)} />}
      <div className={s.flash} data-on={leaving || undefined} />
      <div className={s.grain} />

      {!outside && !lean && <h1 className={s.name}>Last Day of School</h1>}
      {outside && (
        <p className={s.words} key={at}>
          {PLACES[at].words}
        </p>
      )}

      {lean && (
        <div className={s.bar}>
          <button type="button" onClick={sitUp}>sit up</button>
          <button type="button" onClick={wipe}>rub it all out</button>
        </div>
      )}
      {!outside && !lean && bell && !leaving && (
        <button type="button" className={s.go} onClick={onward}>
          walk home
        </button>
      )}
      {outside && (
        <button type="button" className={s.go} data-end={home || undefined} onClick={onward} key={home ? "bed" : "on"}>
          {home ? "up to bed" : "keep walking"}
        </button>
      )}
    </div>
  );
}
