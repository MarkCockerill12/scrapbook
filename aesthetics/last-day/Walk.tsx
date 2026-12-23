"use client";

import { useEffect, useRef } from "react";
import { src } from "@/lib/assets";
import s from "./styles.module.css";

/**
 * The walk home: five real places on one evening, each a little later than the last.
 * You go forward by going forward. The photographs are pushed into slowly, all in the
 * same pink, and what lights up in them (a lamp, a porch) lights up when it would.
 */

export interface Place {
  id: string;
  n: number;
  /** where you are walking to, as a share of the photograph */
  to: [number, number];
  words: string;
  /** things that glow, as shares of the 1600x900 frame: x, y, size, colour */
  lamps?: [number, number, number, string][];
  /** windows with somebody in: a clip-path polygon and the colour of the room */
  panes?: [string, string][];
  flies?: boolean;
  birds?: boolean;
  sky: string;
}

export const PLACES: Place[] = [
  { id: "hall", n: 1, to: [0.52, 0.36], words: "nobody shouts at you for running", sky: "rgba(255,170,90,.20)" },
  { id: "field", n: 3, to: [0.82, 0.5], words: "the long way, across the field", birds: true, sky: "rgba(255,130,120,.26)" },
  { id: "hill", n: 2, to: [0.52, 0.56], words: "ten weeks. ten whole weeks", lamps: [[0.631, 0.322, 170, "255,196,120"], [0.574, 0.537, 74, "255,200,130"]], flies: true, sky: "rgba(255,110,150,.30)" },
  { id: "roofs", n: 5, to: [0.5, 0.86], words: "tea's nearly ready, you can smell it", sky: "rgba(255,90,140,.16)" },
  { id: "home", n: 4, to: [0.62, 0.62], words: "home", panes: [["58.38% 56.11%, 69.50% 65.67%, 71.56% 81.67%, 59.81% 76.67%", "linear-gradient(rgb(255,206,128), rgb(214,128,48) 80%)"], ["81.44% 74.44%, 88.12% 78.11%, 90.31% 91.67%, 83.62% 88.11%", "linear-gradient(rgb(150,96,255), rgb(88,44,214))"]], flies: true, sky: "rgba(210,110,220,.16)" },
];

export function Walk({ at, lit, onLamp }: { at: number; lit: boolean; onLamp: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const place = PLACES[at];

  // fireflies in the grass, swifts over the field
  useEffect(() => {
    const c = canvas.current?.getContext("2d");
    if (!c) return;
    let raf = 0;
    const seeds = Array.from({ length: 46 }, (_, i) => ({ x: (i * 0.618) % 1, y: (i * 0.377) % 1, p: i * 1.7, v: 0.4 + ((i * 0.23) % 1) }));
    const t0 = performance.now();
    const draw = () => {
      const t = Math.max(0, (performance.now() - t0) / 1000);
      c.clearRect(0, 0, 1600, 900);
      if (place.flies) {
        c.globalCompositeOperation = "lighter";
        for (const f of seeds) {
          const on = Math.max(0, Math.sin(t * f.v * 1.3 + f.p)) ** 6 * Math.min(1, t / 3);
          if (on < 0.02) continue;
          const x = f.x * 1600 + Math.sin(t * 0.4 * f.v + f.p) * 70;
          const y = 560 + f.y * 330 + Math.sin(t * 0.7 * f.v + f.p * 2) * 34;
          const r = 9 + f.y * 9;
          const g = c.createRadialGradient(x, y, 0, x, y, r);
          g.addColorStop(0, `rgba(240,255,150,${on})`);
          g.addColorStop(0.25, `rgba(214,240,90,${on * 0.55})`);
          g.addColorStop(1, "rgba(190,220,60,0)");
          c.fillStyle = g;
          c.fillRect(x - r, y - r, r * 2, r * 2);
        }
        c.globalCompositeOperation = "source-over";
      }
      if (place.birds) {
        c.strokeStyle = "rgba(44,26,40,.8)";
        c.lineWidth = 2.4;
        c.lineCap = "round";
        for (const b of seeds.slice(0, 9)) {
          const u = (b.x + t * 0.035 * (0.7 + b.v)) % 1.2;
          const x = 1700 - u * 1500;
          const y = 130 + b.y * 210 + Math.sin(t * 0.8 + b.p) * 36;
          const w = 9 + b.v * 5;
          const flap = Math.sin(t * 9 * b.v + b.p) * 5 * (Math.sin(t * 0.9 + b.p) > 0 ? 1 : 0.15);
          c.beginPath();
          c.moveTo(x - w, y - 3 - flap);
          c.quadraticCurveTo(x - w * 0.4, y - 5, x, y);
          c.quadraticCurveTo(x + w * 0.4, y - 5, x + w, y - 3 - flap);
          c.stroke();
        }
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [place]);

  return (
    <div className={s.walk}>
      {PLACES.map((p, i) => (
        <div key={p.id} className={s.place} data-at={i === at ? "here" : i < at ? "past" : "ahead"} style={{ transformOrigin: `${p.to[0] * 100}% ${p.to[1] * 100}%` }}>
          <div className={s.drift} style={{ transformOrigin: `${p.to[0] * 100}% ${p.to[1] * 100}%` }}>
            <img src={src("last-day", "ld_walk", p.n)} alt="" data-place={p.id} draggable={false} />
            <div className={s.air} style={{ background: `linear-gradient(${p.sky}, transparent 85%)` }} />
            {p.panes?.map(([shape, col], k) => (
              <i key={col} className={s.pane} data-on={(i === at && lit) || undefined} style={{ clipPath: `polygon(${shape})`, background: col, transitionDelay: `${k * 1.6}s` }} />
            ))}
            {p.lamps?.map(([x, y, r, col], k) => (
              <i key={k} className={s.lamp} data-on={(i === at && lit) || undefined} style={{ left: x * 1600 - r, top: y * 900 - r, width: r * 2, height: r * 2, background: `radial-gradient(circle, rgba(255,250,232,.98) 0, rgba(${col},.85) 5%, rgba(${col},.28) 22%, rgba(${col},0) 66%)`, transitionDelay: `${k * 0.45}s` }} />
            ))}
          </div>
        </div>
      ))}
      <canvas ref={canvas} width={1600} height={900} className={s.life} />
      {place.lamps && !lit && <button type="button" className={s.touch} style={{ left: place.lamps[0][0] * 1600 - 70, top: place.lamps[0][1] * 900 - 70 }} onClick={onLamp} aria-label="The lights come on" />}
    </div>
  );
}
