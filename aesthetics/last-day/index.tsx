"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { useCanvas } from "@/components/CanvasStage";
import { src } from "@/lib/assets";
import { noiseLoop, tone, unlock } from "@/lib/audio";
import { playNoise, playNote, useMusic, type Score } from "@/lib/music";
import { sbGet, sbSet } from "@/lib/storage";
import { useShell } from "@/lib/store";
import { Light } from "./light";
import { LOCKERS } from "./places";
import s from "./styles.module.css";

/**
 * Channel — Last Day of School.
 *
 * Three pictures: Room 12 with the sun pouring in, the hall outside it, and home. The board
 * can be written on, anything can have a paper plane thrown at it, the lockers have been left
 * the way people left them. The bell gets everybody out.
 */

const A = "last-day";

/** The board on the page, and the chalk marks on it as flat lists of x,y. */
const BOARD = { x: 556, y: 330, w: 573, h: 182 };
const ON = { x: 577, y: 302, w: 553, h: 178 };
/** The sticks in the tray. */
const CHALK = ["#f7f4e8", "#ffe28a", "#ffb3c4"];
/**
 * The same three once they're on the board. The writing is colour-dodged onto the picture, so these
 * say how much each one brightens the slate under it, and the room's light does the rest.
 */
const MARKS = ["#ccc4cf", "#cfc4a1", "#c9a8bd"];
/** The small writing, live rather than baked into the picture so it stays sharp: words, left, baseline, width, size, colour. */
const SCRAWL: [string, number, number, number, number, string][] = [
  ["miss u mrs. bell", 1009.5, 426, 91, 15, "#c9a8bd"],
  ["summer 4 ever", 982, 449, 77, 13, "#bfc2bf"],
  ["DAN WOZ ERE", 1033, 463.5, 60, 12.5, "#bfbfd4"],
];
interface Mark {
  c: number;
  p: number[];
}

/** The windows of the house, as clip paths, and who has their light on. */
const PANES: [string, string][] = [
  ["58.38% 56.11%, 69.50% 65.67%, 71.56% 81.67%, 59.81% 76.67%", "linear-gradient(rgb(255,206,128), rgb(214,128,48) 80%)"],
  ["81.44% 74.44%, 88.12% 78.11%, 90.31% 91.67%, 83.62% 88.11%", "linear-gradient(rgb(150,96,255), rgb(88,44,214))"],
];

/** What people wrote on the paper before they folded it. */
const NOTES = [
  "do u like me\n\n[ ] yes   [ ] no\n[x] as a friend",
  "meet at the big tree\nafter the bell",
  "sorry i broke your ruler\nin march",
  "you can keep\nmy good rubber",
  "remember when\nmr hall fell off the chair",
  "if you find this\nits already summer",
  "my new house has\na trampoline.\nyou can still come",
  "i counted.\n1,330 days\nand i sat next to you\nfor 900 of them",
  "this plane flew\n11 desks!!!\nWORLD RECORD",
  "bye room 12",
  "same table next year??\npromise",
  "i never did\nmy reading log.\nnot once",
];

type Where = "class" | "hall" | "home";

const CH = [
  [48, 55, 64, 67, 71],
  [45, 52, 60, 67, 71],
  [41, 53, 60, 64, 69],
  [43, 50, 59, 62, 69],
];
const TUNE = [79, 0, 0, 76, 0, 74, 0, 0, 72, 0, 74, 0, 76, 0, 0, 0, 71, 0, 0, 72, 0, 74, 0, 0, 67, 0, 0, 0, 0, 0, 0, 0];

function chalk(c: CanvasRenderingContext2D, m: Mark, from = 0) {
  c.fillStyle = MARKS[m.c];
  for (let i = Math.max(0, from - 2); i < m.p.length; i += 2) {
    const x0 = m.p[Math.max(0, i - 2)];
    const y0 = m.p[Math.max(1, i - 1)];
    const x1 = m.p[i];
    const y1 = m.p[i + 1];
    const n = Math.max(2, Math.hypot(x1 - x0, y1 - y0) * 3);
    for (let k = 0; k < n; k++) {
      // chalk skips: only some of it stays on the board
      const r = Math.abs(Math.sin((x0 + k * 1.7 + i) * 91.7 + y0 * 47.3) * 43758.5) % 1;
      if (r > 0.78) continue;
      const u = k / n;
      c.globalAlpha = 0.35 + r * 0.6;
      c.fillRect((x0 + (x1 - x0) * u) * 2 + (r - 0.4) * 7, (y0 + (y1 - y0) * u) * 2 + (((r * 17) % 1) - 0.5) * 6, 2.2, 2.2);
    }
  }
  c.globalAlpha = 1;
}

export default function LastDay() {
  const muted = useShell((st) => st.muted);
  const { toCanvasSpace } = useCanvas();
  const board = useRef<HTMLCanvasElement>(null);
  const marks = useRef<Mark[]>([]);
  const now = useRef<Mark | null>(null);
  const [count, setCount] = useState(0);
  const [colour, setColour] = useState(0);
  const [bell, setBell] = useState(false);
  const [where, setWhere] = useState<Where>("class");
  const [lit, setLit] = useState(false);
  const [ready, setReady] = useState(false);
  const [walk, setWalk] = useState(false);
  const [note, setNote] = useState<{ text: string; n: number } | null>(null);
  const [open, setOpen] = useState<boolean[]>([false, false, false, false, false]);
  const [popped, setPopped] = useState(0);
  const home = where === "home";
  const glass = useRef<HTMLDivElement>(null);
  const light = useRef<Light | null>(null);
  const wait = useRef<number[]>([]);

  const score: Score = useCallback(
    (step, time, d) => {
      const bar = Math.floor(step / 8);
      const c = CH[bar % 4];
      const i = step % 8;
      if (i === 0) {
        playNote({ freq: c[0] - (home ? 12 : 0), midi: true, dur: d * 7, type: "triangle", gain: 0.05, attack: 0.02, release: 1.4, filter: 500, wet: 0.3 }, time);
        if (home) c.slice(1).forEach((m, k) => playNote({ freq: m, midi: true, dur: d * 7.6, type: "sawtooth", gain: 0.009, attack: 1, release: 2, filter: 900, detune: 14, wet: 0.7, pan: (k - 1.5) * 0.4 }, time));
      }
      const m = c[1 + ([0, 2, 1, 3, 2, 1, 3, 2][i] % 4)];
      playNote({ freq: m, midi: true, dur: 0.12, type: "triangle", gain: i % 2 ? 0.014 : 0.022, attack: 0.006, release: 0.9, filter: 1500, detune: 7, wet: 0.45 }, time);
      const t = TUNE[step % 32];
      if (t && (home || bar % 8 < 4)) playNote({ freq: t, midi: true, dur: 0.2, type: "sine", gain: 0.03, attack: 0.01, release: 1.5, wet: 0.6, vibrato: 4 }, time);
    },
    [home],
  );
  useMusic(score, home ? 84 : 72, true, 2);

  useEffect(() => {
    if (muted) return;
    const air = noiseLoop({ gain: home ? 0.012 : 0.016, lowpass: home ? 900 : 620, highpass: 180, attack: 2 });
    const id = window.setInterval(() => {
      if (where === "class") tone({ freq: 2600, toFreq: 1800, duration: 0.02, type: "square", gain: 0.005 });
    }, 1000);
    return () => {
      air();
      window.clearInterval(id);
    };
  }, [muted, home, where]);

  useEffect(() => {
    const el = glass.current;
    if (!el) return;
    let l: Light;
    try {
      l = new Light(el, { day: [1, 2, 3].map((n) => src(A, "ld_day", n)), sun: [1, 2, 3].map((n) => src(A, "ld_sun", n)), depth: ["/depth/school_depth.png", "/depth/hall_depth.png"] });
    } catch {
      return;
    }
    light.current = l;
    l.onReady = () => setReady(true);
    l.onLand = () => playNoise({ dur: 0.04, gain: 0.02, highpass: 1800, lowpass: 7000 });
    // somebody behind you is still at it
    const id = window.setInterval(() => {
      if (!document.hidden && Math.random() < 0.6) l.gust();
    }, 9000);
    return () => {
      window.clearInterval(id);
      l.dispose();
      light.current = null;
    };
  }, []);

  useEffect(() => {
    if (light.current && where !== "home") light.current.place = where === "hall" ? 1 : 0;
  }, [where, ready]);

  useEffect(() => {
    marks.current = sbGet<Mark[]>(A, "chalk", []);
    setCount(marks.current.length);
    const c = board.current?.getContext("2d");
    if (c) for (const m of marks.current) chalk(c, m);
    const w = wait.current;
    return () => w.forEach((id) => window.clearTimeout(id));
  }, []);

  const later = (f: () => void, ms: number) => wait.current.push(window.setTimeout(f, ms));

  /** Footsteps, a wash of sunlight, and you're there. */
  const go = (to: Where) => {
    unlock();
    if (walk) return;
    setWalk(true);
    setNote(null);
    for (let i = 0; i < 4; i++) later(() => playNoise({ dur: 0.07, gain: 0.05, highpass: 90, lowpass: 700 }), i * 210);
    later(() => {
      setWhere(to);
      setWalk(false);
      if (to === "home") later(() => setLit(true), 2600);
      else {
        setLit(false);
        setBell(false);
      }
    }, 850);
  };

  const ring = () => {
    if (bell) return;
    unlock();
    setBell(true);
    for (let i = 0; i < 26; i++) tone({ freq: i % 2 ? 1180 : 1420, duration: 0.05, type: "square", gain: 0.03, delay: i * 0.055 });
    // everybody, all at once
    for (let i = 0; i < 16; i++) later(() => light.current?.gust(), 500 + i * 110 + Math.random() * 90);
    later(() => setBell(false), 3400);
  };

  const read = (text: string) => {
    setNote({ text, n: Math.random() });
    playNoise({ dur: 0.16, gain: 0.05, highpass: 1500, lowpass: 7000 });
  };

  /** Press anywhere: pick up a plane that's lying there, or throw one. */
  const paper = (e: PointerEvent) => {
    unlock();
    if (note) {
      setNote(null);
      return;
    }
    const l = light.current;
    if (!l || (e.target as HTMLElement).closest("button")) return;
    const p = toCanvasSpace(e.clientX, e.clientY);
    const seed = l.pick(p.x, p.y);
    if (seed !== null) {
      read(NOTES[Math.floor((seed / 9) * NOTES.length) % NOTES.length]);
      return;
    }
    l.throwAt(p.x, p.y);
    playNoise({ dur: 0.3, gain: 0.045, highpass: 700, lowpass: 3400 });
  };

  const locker = (i: number) => {
    unlock();
    const next = open.map((o, k) => (k === i ? !o : o));
    setOpen(next);
    if (light.current) light.current.want[i] = next[i] ? 1 : 0;
    tone({ freq: next[i] ? 190 : 130, toFreq: 70, duration: 0.12, type: "square", gain: 0.05 });
    playNoise({ dur: 0.22, gain: 0.09, highpass: 300, lowpass: 2600 });
    tone({ freq: 880 + i * 60, toFreq: 700, duration: 0.25, type: "triangle", gain: 0.02, delay: 0.03 });
    if (next[i]) later(() => read(LOCKERS[i].note), 420);
    else setNote(null);
  };

  const drink = () => {
    unlock();
    playNoise({ dur: 1.3, gain: 0.05, highpass: 900, lowpass: 5200 });
    for (let i = 0; i < 9; i++) tone({ freq: 500 + Math.random() * 700, toFreq: 1300, duration: 0.05, type: "sine", gain: 0.03, delay: 0.1 + i * 0.13 });
  };

  /** Sixteen hands, sixteen notes. */
  const hands = (e: PointerEvent<HTMLButtonElement>) => {
    unlock();
    const b = e.currentTarget.getBoundingClientRect();
    const k = Math.floor(((e.clientX - b.left) / b.width) * 8) + (e.clientY - b.top > b.height / 2 ? 8 : 0);
    tone({ freq: 261.6 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36][Math.min(15, Math.max(0, k))] / 12), duration: 0.7, type: "triangle", gain: 0.07 });
  };

  /** An ice cream van, a street away. */
  const van = () => {
    unlock();
    [76, 79, 84, 79, 76, 72, 74, 76, 74, 67].forEach((m, i) => tone({ freq: 440 * 2 ** ((m - 69) / 12), duration: 0.24, type: "triangle", gain: 0.022, delay: i * 0.2 }));
  };

  const cups = () => {
    unlock();
    [1318, 1760, 2093, 2637].forEach((f, i) => tone({ freq: f, duration: 0.9, type: "sine", gain: 0.03, delay: i * 0.07 }));
  };

  const at = (e: PointerEvent) => {
    const p = toCanvasSpace(e.clientX, e.clientY);
    return [Math.round(((p.x - ON.x) / ON.w) * BOARD.w), Math.round(((p.y - ON.y) / ON.h) * BOARD.h)];
  };

  const wipe = () => {
    marks.current = [];
    setCount(0);
    sbSet(A, "chalk", []);
    board.current?.getContext("2d")?.clearRect(0, 0, BOARD.w * 2, BOARD.h * 2);
    playNoise({ dur: 0.4, gain: 0.05, highpass: 700, lowpass: 3200 });
  };

  return (
    <div className={s.root} data-home={home || undefined} data-walk={walk || undefined}>
      <div className={s.page} onPointerDown={paper} inert={home}>
        <img className={s.photo} src={src(A, "ld_room", where === "hall" ? 2 : 1)} alt={where === "hall" ? "A school corridor in deep golden light: open lockers, a goodbye banner, papers on a checked floor" : "An empty classroom in low golden sun, chairs up on the desks, and a chalkboard that says have a wonderful summer"} draggable={false} />
        <div ref={glass} className={s.glass} data-on={ready || undefined} />
      </div>

      <section className={s.set} hidden={where !== "class"}>
        <svg className={s.scrawl} viewBox="0 0 1600 900" role="img" aria-label={SCRAWL.map((l) => l[0]).join(", ")}>
          {SCRAWL.map(([words, x, y, w, size, fill]) => (
            <text key={words} x={x} y={y} textLength={w} lengthAdjust="spacingAndGlyphs" fontSize={size} fill={fill} transform={`rotate(-0.5 ${x} ${y})`}>
              {words}
            </text>
          ))}
        </svg>
        <canvas
          ref={board}
          className={s.board}
          width={BOARD.w * 2}
          height={BOARD.h * 2}
          style={{ left: ON.x, top: ON.y, width: ON.w, height: ON.h }}
          role="img"
          aria-label="Chalkboard: draw on it"
          onPointerDown={(e) => {
            unlock();
            e.currentTarget.setPointerCapture(e.pointerId);
            now.current = { c: colour, p: at(e) };
            const c = board.current?.getContext("2d");
            if (c) chalk(c, now.current);
            playNoise({ dur: 0.05, gain: 0.05, highpass: 1800, lowpass: 5200 });
          }}
          onPointerMove={(e) => {
            const m = now.current;
            const c = board.current?.getContext("2d");
            if (!m || !c) return;
            const [x, y] = at(e);
            const n = m.p.length;
            if (Math.hypot(x - m.p[n - 2], y - m.p[n - 1]) < 2) return;
            m.p.push(x, y);
            chalk(c, m, n);
            if (n % 16 === 0) playNoise({ dur: 0.06, gain: 0.025, highpass: 2200, lowpass: 6000 });
          }}
          onPointerUp={() => {
            if (!now.current) return;
            marks.current = [...marks.current, now.current].slice(-300);
            now.current = null;
            setCount(marks.current.length);
            sbSet(A, "chalk", marks.current);
          }}
          onPointerCancel={() => {
            now.current = null;
          }}
        />
        <div className={s.tray}>
          {CHALK.map((c, i) => (
            <button key={c} type="button" data-on={i === colour || undefined} style={{ background: c }} onClick={() => setColour(i)} aria-label={`${["White", "Yellow", "Pink"][i]} chalk`} />
          ))}
          {count > 0 && <button type="button" className={s.duster} onClick={wipe} aria-label="Wipe the board" />}
        </div>
        <button type="button" className={s.clock} data-bell={bell || undefined} onClick={ring} aria-label="Nearly half past three. Ring the bell">
          <i className={s.hour} />
          <i className={s.minute} />
          <i className={s.second} />
        </button>
        <button type="button" className={s.window} onClick={van} aria-label="Listen at the window" />
        <button type="button" className={s.door} onClick={() => go("hall")} aria-label="Out into the hall" />
      </section>

      <section className={s.set} hidden={where !== "hall"}>
        {LOCKERS.map((l, i) => (
          <button key={l.x0} type="button" className={s.locker} style={{ left: l.x0, top: l.y0, width: l.x1 - l.x0, height: l.y1 - l.y0 }} aria-pressed={open[i]} aria-label={`Locker ${i + 1}`} onClick={() => locker(i)} />
        ))}
        <button type="button" className={s.cups} onClick={cups} aria-label="Trophies" />
        <button type="button" className={s.hands} onPointerDown={hands} aria-label="Everybody's hands" />
        <button type="button" className={s.fountain} onClick={drink} aria-label="Water fountain" />
        <button type="button" className={s.lost} onClick={() => read(["one (1) left welly", "a jumper.\nit says DAN in it", "the ball from\nthe roof!!!"][popped % 3])} onPointerDown={() => setPopped(popped + 1)} aria-label="Lost and found" />
        <button type="button" className={s.room12} onClick={() => go("class")} aria-label="Back into Room 12" />
        <button type="button" className={s.exit} onClick={() => go("home")} aria-label="Go home" />
      </section>

      {note && (
        <button key={note.n} type="button" className={s.note} onClick={() => setNote(null)} aria-label="Put the note back">
          {note.text}
        </button>
      )}
      {!home && <h1 className={s.name}>Last Day of School</h1>}
      <i className={s.wash} />

      <section className={`${s.page} ${s.evening}`} inert={!home}>
        <img className={s.photo} src={src(A, "ld_walk", 4)} alt="A house at dusk under a pink sky with a rainbow, its windows lighting up" draggable={false} />
        {PANES.map(([shape, col], i) => (
          <i key={shape} className={s.pane} data-on={lit || undefined} style={{ clipPath: `polygon(${shape})`, background: col, transitionDelay: `${i * 1.4}s` }} />
        ))}
        {Array.from({ length: 14 }, (_, i) => (
          <i key={i} className={s.fly} style={{ left: 60 + ((i * 211) % 1100), top: 620 + ((i * 83) % 220), animationDelay: `${-i * 0.9}s`, animationDuration: `${4 + (i % 5)}s` }} />
        ))}
        <p className={s.words}>home</p>
        <button type="button" className={s.back} onClick={() => go("class")} aria-label="Back to the classroom" />
      </section>
    </div>
  );
}
