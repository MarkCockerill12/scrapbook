"use client";

import { useRef, type CSSProperties, type PointerEvent } from "react";
import { useCanvas } from "@/components/CanvasStage";
import { slot } from "@/lib/assets";
import { fx, ring } from "./sounds";
import s from "./styles.module.css";

/** Out of the machine and onto the page: drag them anywhere, press them and they do their thing. */

export interface Treasure {
  id: number;
  x: number;
  y: number;
}

const NAMES = ["balloon", "milkshake", "cassette", "rubber duck", "jelly heart", "star", "pinwheel", "egg pet", "disc", "gummy bear", "mushroom lamp", "paper plane"];
const SIZE = [128, 132, 112, 112, 104, 104, 128, 110, 112, 112, 116, 116];
export const COUNT = NAMES.length;
const ease = "cubic-bezier(.3,0,.3,1)";

const MOVES: Record<number, [Keyframe[], number]> = {
  0: [[{ transform: "none" }, { transform: "translate(30px,-300px) rotate(8deg)", offset: 0.4 }, { transform: "translate(-24px,-420px) rotate(-7deg)", offset: 0.6 }, { transform: "none" }], 5200],
  1: [[{ transform: "none" }, { transform: "rotate(-9deg)" }, { transform: "rotate(7deg)" }, { transform: "rotate(-4deg)" }, { transform: "none" }], 700],
  2: [[{ transform: "none" }, { transform: "rotateY(180deg) scale(1.08)" }, { transform: "rotateY(360deg)" }], 900],
  3: [[{ transform: "none" }, { transform: "scale(1.2,.72)" }, { transform: "scale(.9,1.16) translateY(-16px)" }, { transform: "none" }], 420],
  4: [[{ transform: "none" }, { transform: "scale(1.2)", offset: 0.1 }, { transform: "none", offset: 0.22 }, { transform: "scale(1.14)", offset: 0.32 }, { transform: "none", offset: 0.5 }, { transform: "scale(1.2)", offset: 0.62 }, { transform: "none" }], 1500],
  5: [[{ transform: "none" }, { transform: "translateY(-34px) rotate(360deg) scale(1.18)" }, { transform: "rotate(720deg)" }], 1300],
  7: [[{ transform: "none" }, { transform: "translateY(-20px) rotate(-8deg)" }, { transform: "none" }, { transform: "translateY(-20px) rotate(8deg)" }, { transform: "none" }], 700],
  8: [[{ transform: "none" }, { transform: "rotate(1440deg)" }], 2600],
  9: [[{ transform: "none" }, { transform: "scale(1.25,.7)" }, { transform: "scale(.82,1.2)" }, { transform: "scale(1.1,.92)" }, { transform: "scale(.97,1.03)" }, { transform: "none" }], 800],
};

export function Treasures({ items, onMove, onDrop, onRadio, fresh }: { items: Treasure[]; fresh: number; onMove: (id: number, x: number, y: number) => void; onDrop: (id: number) => void; onRadio: () => void }) {
  const { toCanvasSpace } = useCanvas();
  const held = useRef<{ id: number; dx: number; dy: number; sx: number; sy: number; moved: boolean } | null>(null);
  const pics = slot("dreamcore", "dm_t");

  const act = (id: number, el: HTMLElement) => {
    const inner = el.firstElementChild as HTMLElement;
    const w = 1600 - (el.offsetLeft + 60);
    if (id === 11) {
      // once round the sky and back to where it was
      fx.whoosh();
      inner.animate([{ transform: "none" }, { transform: "translate(-260px,-90px) rotate(8deg)" }, { transform: "translate(-420px,-280px) rotate(60deg)" }, { transform: "translate(-140px,-380px) rotate(165deg) " }, { transform: `translate(${Math.min(420, w)}px,-250px) rotate(200deg)` }, { transform: `translate(${Math.min(380, w)}px,-40px) rotate(320deg)` }, { transform: "rotate(360deg)" }], { duration: 4200, easing: "linear" });
      return;
    }
    if (id === 6) {
      fx.whoosh();
      inner.querySelector("img")?.animate([{ transform: "none" }, { transform: "rotate(2160deg)" }], { duration: 3600, easing: "cubic-bezier(.1,.6,.3,1)" });
      return;
    }
    if (id === 10) {
      fx.tap();
      ring([72, 79], 0.09, 0.02);
      el.toggleAttribute("data-lit");
      return;
    }
    if (id === 0) fx.whoosh();
    if (id === 1) fx.slurp();
    if (id === 2 || id === 8) onRadio();
    if (id === 3) fx.quack();
    if (id === 4) fx.heart();
    if (id === 5) ring([84, 88, 91, 96, 100], 0.07, 0.022);
    if (id === 7) fx.beep();
    if (id === 9) fx.boing();
    const [frames, duration] = MOVES[id];
    inner.animate(frames, { duration, easing: ease });
  };

  const down = (e: PointerEvent<HTMLButtonElement>, it: Treasure) => {
    e.stopPropagation();
    const p = toCanvasSpace(e.clientX, e.clientY);
    held.current = { id: it.id, dx: p.x - it.x, dy: p.y - it.y, sx: p.x, sy: p.y, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    const h = held.current;
    if (!h) return;
    const p = toCanvasSpace(e.clientX, e.clientY);
    if (Math.hypot(p.x - h.sx, p.y - h.sy) > 6) h.moved = true;
    if (h.moved) onMove(h.id, Math.min(1560, Math.max(40, p.x - h.dx)), Math.min(860, Math.max(40, p.y - h.dy)));
  };
  const up = () => {
    if (!held.current?.moved) return;
    onDrop(held.current.id);
    // the click that ends a drag comes next, unless the machine has just swallowed the thing
    window.setTimeout(() => {
      held.current = null;
    });
  };

  return items.map((it) => (
    <button
      key={it.id}
      type="button"
      className={s.treasure}
      style={{ left: it.x, top: it.y, width: SIZE[it.id], height: SIZE[it.id], animationDelay: `0s, ${-it.id * 0.9}s`, "--fx": `${1338 - it.x}px`, "--fy": `${620 - it.y}px` } as CSSProperties}
      data-fresh={it.id === fresh || undefined}
      aria-label={NAMES[it.id]}
      onPointerDown={(e) => down(e, it)}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onClick={(e) => {
        // a press, not the end of a drag; the keyboard never drags
        if (!held.current?.moved) act(it.id, e.currentTarget);
        held.current = null;
      }}
    >
      <span className={it.id === 6 ? s.pinwheel : undefined}>
        <img src={pics[it.id]?.src} alt="" draggable={false} />
      </span>
    </button>
  ));
}
