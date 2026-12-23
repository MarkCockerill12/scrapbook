import type * as THREE from "three";
import { painted } from "@/lib/three-kit";

/** Everything that was printed: the carpet, the blanket, the plastic stars. */

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

export function starPath(c: CanvasRenderingContext2D, x: number, y: number, r: number, turn = 0, points = 5, inner = 0.48) {
  c.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = turn - Math.PI / 2 + (i * Math.PI) / points;
    const k = i % 2 ? r * inner : r;
    c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  c.closePath();
}

const NEON = ["#ff3fa4", "#39f0ff", "#c6ff3a", "#ff8a1f", "#9b5cff", "#fff14a"];

/**
 * The carpet from every bowling alley, laser-tag and lucky bedroom of the nineties.
 * Drawn on a torus so it tiles. The same drawing is used twice: dull as dye by
 * lamplight, and bright as light under the tube.
 */
export function carpetPrint(glow: boolean): THREE.CanvasTexture {
  return painted(1024, 1024, (c) => {
    c.fillStyle = glow ? "#04020c" : "#17142e";
    c.fillRect(0, 0, 1024, 1024);
    const r = rng(77);
    const wrap = (x: number, y: number, pad: number, draw: (x: number, y: number) => void) => {
      for (const dx of [0, x < pad ? 1024 : x > 1024 - pad ? -1024 : 0])
        for (const dy of [0, y < pad ? 1024 : y > 1024 - pad ? -1024 : 0]) {
          draw(x + dx, y + dy);
        }
    };
    // confetti
    for (let i = 0; i < 520; i++) {
      c.fillStyle = NEON[(r() * 6) | 0];
      c.globalAlpha = 0.55;
      c.fillRect(r() * 1024, r() * 1024, 2 + r() * 3, 2 + r() * 3);
    }
    c.globalAlpha = 1;
    c.lineCap = "round";
    c.lineJoin = "round";
    const spots: [number, number][] = [];
    for (let tries = 0; spots.length < 34 && tries < 4000; tries++) {
      const x = r() * 1024;
      const y = r() * 1024;
      if (spots.every(([a, b]) => Math.hypot(Math.min(Math.abs(a - x), 1024 - Math.abs(a - x)), Math.min(Math.abs(b - y), 1024 - Math.abs(b - y))) > 138)) spots.push([x, y]);
    }
    spots.forEach(([x, y], i) => {
      const col = NEON[i % 6];
      const alt = NEON[(i + 2) % 6];
      const turn = r() * 6.28;
      const size = 34 + r() * 22;
      wrap(x, y, 90, (px, py) => {
        c.save();
        c.translate(px, py);
        c.rotate(turn);
        c.strokeStyle = col;
        c.fillStyle = col;
        c.lineWidth = 8;
        switch (i % 5) {
          case 0: // ringed planet
            c.beginPath();
            c.arc(0, 0, size * 0.62, 0, 7);
            c.fill();
            c.strokeStyle = alt;
            c.lineWidth = 7;
            c.beginPath();
            c.ellipse(0, 0, size * 1.15, size * 0.34, 0, -0.35, Math.PI + 0.35);
            c.stroke();
            break;
          case 1: // squiggle
            c.beginPath();
            for (let k = 0; k <= 40; k++) c.lineTo((k / 40 - 0.5) * size * 2.6, Math.sin(k * 0.62) * size * 0.34);
            c.stroke();
            break;
          case 2:
            starPath(c, 0, 0, size);
            c.fill();
            break;
          case 3: // swirl
            c.beginPath();
            for (let k = 0; k < 70; k++) c.lineTo(Math.cos(k * 0.24) * k * size * 0.0145, Math.sin(k * 0.24) * k * size * 0.0145);
            c.stroke();
            break;
          default: // comet
            c.lineWidth = 6;
            for (let k = -1; k <= 1; k++) {
              c.strokeStyle = k ? alt : col;
              c.beginPath();
              c.moveTo(0, k * 11);
              c.quadraticCurveTo(size, k * 13, size * 1.9 - Math.abs(k) * 20, k * 24 - 14);
              c.stroke();
            }
            c.fillStyle = col;
            c.beginPath();
            c.arc(0, 0, size * 0.44, 0, 7);
            c.fill();
        }
        c.restore();
      });
    });
    if (!glow) {
      // dye in dark wool, by a sixty-watt bulb
      c.globalAlpha = 0.34;
      c.fillStyle = "#14122a";
      c.fillRect(0, 0, 1024, 1024);
    }
  });
}

/** The duvet cover: moons and stars, faded by a hundred washes. */
export function blanketPrint(): THREE.CanvasTexture {
  return painted(1024, 1024, (c) => {
    c.fillStyle = "#3c4d86";
    c.fillRect(0, 0, 1024, 1024);
    const r = rng(12);
    for (let gx = 0; gx < 6; gx++)
      for (let gy = 0; gy < 6; gy++) {
        const x = (gx + 0.5 + (gy % 2 ? 0.25 : -0.25)) * 171;
        const y = (gy + 0.5) * 171;
        const turn = (r() - 0.5) * 1.2;
        if ((gx + gy) % 3 === 0) {
          c.save();
          c.translate(x, y);
          c.rotate(turn);
          c.fillStyle = "#e9d98f";
          c.beginPath();
          c.arc(0, 0, 40, 0.7, 5.6);
          c.arc(22, 0, 33, 5.0, 1.28, true);
          c.closePath();
          c.fill();
          c.restore();
        } else {
          c.fillStyle = (gx + gy) % 3 === 1 ? "#d9dff2" : "#93b0e6";
          starPath(c, x, y, (gx + gy) % 3 === 1 ? 32 : 18, turn);
          c.fill();
        }
      }
  });
}

/** A 2x2 sheet of plastic shapes, and beside it the soft light each one throws on the paint. */
export const SHAPES = 4;
export function plastic(halo: boolean): THREE.CanvasTexture {
  return painted(1024, 1024, (c) => {
    const draw = (i: number, fn: () => void) => {
      c.save();
      c.translate((i % 2) * 512 + 256, (i >> 1) * 512 + 256);
      if (halo) {
        const g = c.createRadialGradient(0, 0, 40, 0, 0, 250);
        g.addColorStop(0, "rgba(255,255,255,.5)");
        g.addColorStop(0.35, "rgba(255,255,255,.14)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g;
        c.fillRect(-256, -256, 512, 512);
      } else {
        c.fillStyle = "#fff";
        c.strokeStyle = "#fff";
        c.lineJoin = "round";
        c.lineWidth = 22;
        fn();
        c.fill();
        c.stroke();
        // the moulded ridge down each arm
        c.globalCompositeOperation = "source-atop";
        c.fillStyle = "rgba(0,0,0,.10)";
        c.fillRect(-256, 30, 512, 226);
      }
      c.restore();
    };
    draw(0, () => starPath(c, 0, 0, 128));
    draw(1, () => starPath(c, 0, 0, 122, 0.3, 5, 0.42));
    draw(2, () => {
      c.beginPath();
      c.arc(0, 0, 118, 0.75, 5.55);
      c.arc(52, 0, 92, 4.95, 1.33, true);
      c.closePath();
    });
    draw(3, () => {
      c.beginPath();
      c.arc(0, 0, 74, 0, 7);
      c.ellipse(0, 0, 136, 30, -0.35, 0, 7);
    });
  });
}
