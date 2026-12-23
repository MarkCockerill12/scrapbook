"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { useCanvas } from "@/components/CanvasStage";
import { src } from "@/lib/assets";
import { noiseLoop, tone, unlock } from "@/lib/audio";
import { playNoise, playNote, useMusic, type Score } from "@/lib/music";
import { sbGet, sbSet } from "@/lib/storage";
import { useShell } from "@/lib/store";
import s from "./styles.module.css";

/**
 * Channel — Last Day of School.
 *
 * Two pictures. The classroom with the sun coming in, a chalkboard anyone can write on and
 * a clock; press the clock and the bell goes, and it's the evening, and home.
 */

const A = "last-day";

/** The board on the page, and the chalk marks on it as flat lists of x,y. */
const BOARD = { x: 556, y: 330, w: 573, h: 182 };
const CHALK = ["#f7f4e8", "#ffe28a", "#ffb3c4"];
interface Mark {
  c: number;
  p: number[];
}

/** The windows of the house, as clip paths, and who has their light on. */
const PANES: [string, string][] = [
  ["58.38% 56.11%, 69.50% 65.67%, 71.56% 81.67%, 59.81% 76.67%", "linear-gradient(rgb(255,206,128), rgb(214,128,48) 80%)"],
  ["81.44% 74.44%, 88.12% 78.11%, 90.31% 91.67%, 83.62% 88.11%", "linear-gradient(rgb(150,96,255), rgb(88,44,214))"],
];

const CH = [
  [48, 55, 64, 67, 71],
  [45, 52, 60, 67, 71],
  [41, 53, 60, 64, 69],
  [43, 50, 59, 62, 69],
];
const TUNE = [79, 0, 0, 76, 0, 74, 0, 0, 72, 0, 74, 0, 76, 0, 0, 0, 71, 0, 0, 72, 0, 74, 0, 0, 67, 0, 0, 0, 0, 0, 0, 0];

function chalk(c: CanvasRenderingContext2D, m: Mark, from = 0) {
  c.fillStyle = CHALK[m.c];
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
  const [home, setHome] = useState(false);
  const [lit, setLit] = useState(false);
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
      if (!home) tone({ freq: 2600, toFreq: 1800, duration: 0.02, type: "square", gain: 0.005 });
    }, 1000);
    return () => {
      air();
      window.clearInterval(id);
    };
  }, [muted, home]);

  useEffect(() => {
    marks.current = sbGet<Mark[]>(A, "chalk", []);
    setCount(marks.current.length);
    const c = board.current?.getContext("2d");
    if (c) for (const m of marks.current) chalk(c, m);
    const w = wait.current;
    return () => w.forEach((id) => window.clearTimeout(id));
  }, []);

  const ring = () => {
    if (bell) return;
    unlock();
    setBell(true);
    for (let i = 0; i < 26; i++) tone({ freq: i % 2 ? 1180 : 1420, duration: 0.05, type: "square", gain: 0.03, delay: i * 0.055 });
    wait.current.push(
      window.setTimeout(() => setHome(true), 1500),
      window.setTimeout(() => setLit(true), 4600),
    );
  };

  const again = () => {
    unlock();
    setHome(false);
    setLit(false);
    setBell(false);
  };

  const at = (e: PointerEvent) => {
    const p = toCanvasSpace(e.clientX, e.clientY);
    return [Math.round(p.x - BOARD.x), Math.round(p.y - BOARD.y)];
  };

  const wipe = () => {
    marks.current = [];
    setCount(0);
    sbSet(A, "chalk", []);
    board.current?.getContext("2d")?.clearRect(0, 0, BOARD.w * 2, BOARD.h * 2);
    playNoise({ dur: 0.4, gain: 0.05, highpass: 700, lowpass: 3200 });
  };

  return (
    <div className={s.root} data-home={home || undefined}>
      <section className={s.page} inert={home}>
        <img className={s.photo} src={src(A, "ld_room", 1)} alt="An empty classroom in late golden sun: rows of desks, and a chalkboard that says have a wonderful summer" draggable={false} />
        <i className={s.beam} />
        {Array.from({ length: 22 }, (_, i) => (
          <i key={i} className={s.mote} style={{ left: 40 + ((i * 173) % 760), top: 180 + ((i * 97) % 520), animationDelay: `${-i * 1.7}s`, animationDuration: `${13 + (i % 7) * 2}s` }} />
        ))}
        <canvas
          ref={board}
          className={s.board}
          width={BOARD.w * 2}
          height={BOARD.h * 2}
          style={{ left: BOARD.x, top: BOARD.y, width: BOARD.w, height: BOARD.h }}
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
        <h1 className={s.name}>Last Day of School</h1>
      </section>

      <section className={`${s.page} ${s.evening}`} inert={!home}>
        <img className={s.photo} src={src(A, "ld_walk", 4)} alt="A house at dusk under a pink sky with a rainbow, its windows lighting up" draggable={false} />
        {PANES.map(([shape, col], i) => (
          <i key={shape} className={s.pane} data-on={lit || undefined} style={{ clipPath: `polygon(${shape})`, background: col, transitionDelay: `${i * 1.4}s` }} />
        ))}
        {Array.from({ length: 14 }, (_, i) => (
          <i key={i} className={s.fly} style={{ left: 60 + ((i * 211) % 1100), top: 620 + ((i * 83) % 220), animationDelay: `${-i * 0.9}s`, animationDuration: `${4 + (i % 5)}s` }} />
        ))}
        <p className={s.words}>home</p>
        <button type="button" className={s.back} onClick={again} aria-label="Back to the classroom" />
      </section>
    </div>
  );
}
