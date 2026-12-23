"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useCanvas } from "@/components/CanvasStage";
import { src } from "@/lib/assets";
import { audioBus, chime, noiseLoop, tone, unlock } from "@/lib/audio";
import { playKick, playNoise, playNote, useMusic, type Score } from "@/lib/music";
import { sbGet, sbSet } from "@/lib/storage";
import { useShell } from "@/lib/store";
import type { Island } from "./Island";
import { PLACES, type Place } from "./terrain";
import s from "./styles.module.css";

/**
 * Channel — Island Resort.
 *
 * The holiday island from the end of the 2000s, the kind you were allowed to fly round for
 * no reason. Hold the pointer and the seaplane goes where you point; let go and it takes
 * itself on a tour. Twelve places with names, five balloons over each.
 */

const A = "island-resort";
const TOTAL = PLACES.length * 5;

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
  const { toCanvasSpace, scale } = useCanvas();
  const host = useRef<HTMLDivElement>(null);
  const isle = useRef<Island | null>(null);
  const popped = useRef(new Set<string>());
  const [ready, setReady] = useState(false);
  const [n, setN] = useState(0);
  const [evening, setEvening] = useState(false);
  const [place, setPlace] = useState<Place | null>(null);
  const [shown, setShown] = useState<Place | null>(null);
  const [flown, setFlown] = useState(false);
  const [holding, setHolding] = useState(false);
  const keys = useRef(new Set<string>());
  const point = useRef<{ x: number; y: number } | null>(null);
  const engine = useRef<{ osc: OscillatorNode; sub: OscillatorNode; gain: GainNode; lp: BiquadFilterNode } | null>(null);

  useMusic(score, 108, true, 4);

  useEffect(() => {
    if (muted) return;
    const wind = noiseLoop({ gain: 0.016, lowpass: 900, highpass: 160, attack: 2 });
    const waves = noiseLoop({ gain: 0.01, lowpass: 420, highpass: 80, attack: 3 });
    // the engine: two detuned saws through a filter that opens as it works harder
    let id = 0;
    const start = () => {
      const bus = audioBus();
      if (!bus) return;
      window.clearInterval(id);
      const { ctx, master } = bus;
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      sub.type = "sawtooth";
      osc.frequency.value = 62;
      sub.frequency.value = 62.9;
      lp.type = "lowpass";
      lp.frequency.value = 260;
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.022, ctx.currentTime + 1.5);
      osc.connect(lp);
      sub.connect(lp);
      lp.connect(gain);
      gain.connect(master);
      osc.start();
      sub.start();
      engine.current = { osc, sub, gain, lp };
    };
    id = window.setInterval(start, 300);
    start();
    return () => {
      wind();
      waves();
      window.clearInterval(id);
      const e = engine.current;
      engine.current = null;
      if (!e) return;
      const at = e.gain.context.currentTime;
      e.gain.gain.cancelScheduledValues(at);
      e.gain.gain.setTargetAtTime(0, at, 0.06);
      e.osc.stop(at + 0.4);
      e.sub.stop(at + 0.4);
    };
  }, [muted]);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let off = false;
    let made: Island | null = null;
    const late = sbGet(A, "evening", false);
    popped.current = new Set(sbGet<string[]>(A, "popped", []));
    setEvening(late);
    setN(popped.current.size);
    const font = document.fonts.load('900 60px "Nunito"').catch(() => {});
    void Promise.all([import("./Island"), font]).then(([{ Island: Built }]) => {
      if (off) return;
      made = new Built(
        el,
        { tex: (k) => src(A, "is_tex", k), nrm: (k) => src(A, "is_nrm", k), sky: (k) => src(A, "is_sky", k) },
        popped.current,
        late,
        {
          pop: (id, side) => {
            playNoise({ dur: 0.09, gain: 0.16, highpass: 500, lowpass: 7000, pan: side, wet: 0.2 });
            tone({ freq: 620, toFreq: 140, duration: 0.08, type: "triangle", gain: 0.16 });
            if (id === "firework") return;
            popped.current.add(id);
            const size = popped.current.size;
            pan(74 + [0, 2, 4, 7, 9][size % 5] + (size % 2) * 12, audioBus()?.ctx.currentTime ?? 0, 0.09);
            if (size >= TOTAL) {
              // all sixty: fireworks, and somebody blows up sixty more
              made?.celebrate();
              popped.current = new Set();
              window.setTimeout(() => {
                if (off) return;
                made?.fill(popped.current);
                setN(0);
              }, 11000);
            }
            setN(size);
            sbSet(A, "popped", [...popped.current]);
          },
          place: (p) => {
            setPlace(p);
            if (p) {
              setShown(p);
              chime(true);
            }
          },
          rev: (speed, height) => {
            const e = engine.current;
            if (!e) return;
            const at = e.osc.context.currentTime;
            const f = 44 + speed * 0.42;
            e.osc.frequency.setTargetAtTime(f, at, 0.2);
            e.sub.frequency.setTargetAtTime(f * 1.012, at, 0.2);
            e.lp.frequency.setTargetAtTime(160 + speed * 4 + (height < 12 ? 120 : 0), at, 0.3);
          },
        },
      );
      isle.current = made;
      if (process.env.NODE_ENV !== "production") (window as unknown as { isle: Island }).isle = made;
      setReady(true);
    });
    return () => {
      off = true;
      made?.dispose();
      isle.current = null;
    };
  }, []);

  useEffect(() => {
    isle.current?.resize(scale * Math.min(window.devicePixelRatio, 1.5));
  }, [scale, ready]);

  /** Whatever is being held, turned into a stick position. */
  const steer = useRef(() => {});
  steer.current = () => {
    const k = keys.current;
    const i = isle.current;
    if (!i) return;
    const has = (...c: string[]) => c.some((q) => k.has(q));
    const x = Number(has("KeyD", "ArrowRight")) - Number(has("KeyA", "ArrowLeft"));
    const y = Number(has("KeyW", "ArrowUp")) - Number(has("KeyS", "ArrowDown"));
    i.boost = has("Space", "ShiftLeft", "ShiftRight");
    if (point.current) i.stick = point.current;
    else if (k.size) i.stick = { x: x * 0.85, y: y * 0.8 };
    else i.stick = null;
    if (i.stick) setFlown(true);
  };

  useEffect(() => {
    const MINE = new Set(["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space", "ShiftLeft", "ShiftRight"]);
    const down = (e: KeyboardEvent) => {
      if (!MINE.has(e.code) || e.metaKey || e.ctrlKey || e.altKey) return;
      // Space on a focused button is that button's business
      if (e.code === "Space" && e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      unlock();
      keys.current.add(e.code);
      steer.current();
    };
    const up = (e: KeyboardEvent) => {
      if (keys.current.delete(e.code)) steer.current();
    };
    const clear = () => {
      keys.current.clear();
      point.current = null;
      steer.current();
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", clear);
    };
  }, []);

  const aim = (e: PointerEvent) => {
    const p = toCanvasSpace(e.clientX, e.clientY);
    const dead = (v: number) => Math.sign(v) * Math.max(0, Math.abs(v) - 0.05);
    const clamp = (v: number) => Math.max(-1, Math.min(1, v));
    point.current = { x: clamp(dead((p.x - 800) / 560)), y: clamp(dead((430 - p.y) / 330)) };
    steer.current();
  };

  const letGo = () => {
    point.current = null;
    setHolding(false);
    steer.current();
  };

  return (
    <div
      className={s.root}
      data-evening={evening || undefined}
      data-holding={holding || undefined}
      onPointerDown={(e) => {
        unlock();
        if ((e.target as HTMLElement).closest("button")) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setHolding(true);
        aim(e);
      }}
      onPointerMove={(e) => {
        if (point.current) aim(e);
      }}
      onPointerUp={letGo}
      onPointerCancel={letGo}
    >
      <div ref={host} className={s.world} data-ready={ready || undefined} role="img" aria-label="A small red seaplane flying over a tropical island with a mountain, a harbour town, a lighthouse and beaches" />

      <div className={s.sign} data-on={place ? true : undefined}>
        <b>{shown?.name}</b>
      </div>

      <div className={s.tally} aria-label={`${n} of ${TOTAL} balloons popped`}>
        <svg viewBox="0 0 34 48" width="30" height="42" aria-hidden="true">
          <path d="M17 2C8 2 3 9 3 17c0 9 8 16 14 17 6-1 14-8 14-17C31 9 26 2 17 2Z" fill="#f0432f" />
          <path d="m17 33-4 5h8Z" fill="#c92f1e" />
          <path d="M17 38c0 4 3 5 1 9" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
          <ellipse cx="11" cy="12" rx="3.4" ry="5" fill="#fff" opacity=".6" transform="rotate(24 11 12)" />
        </svg>
        <b>{n}</b>
        <small>/ {TOTAL}</small>
      </div>

      <button
        type="button"
        className={s.hour}
        onClick={() => {
          const next = !evening;
          setEvening(next);
          isle.current?.hour(next);
          sbSet(A, "evening", next);
          chime(!next);
        }}
        aria-label={evening ? "Make it midday" : "Make it evening"}
      >
        <i />
      </button>

      <h1 className={s.name}>Island Resort</h1>
      {ready && !flown && <p className={s.how}>hold and point to fly</p>}
    </div>
  );
}
