import { toPage, type View } from "@/lib/plates";
import { focal } from "@/lib/plates";
import { VIEW } from "./place";

/** Plastic stars, stuck flat on whichever surface was under your thumb. */
export interface Stuck {
  /** ceiling, far wall, left wall, right wall */
  on: "c" | "f" | "l" | "r";
  u: number;
  v: number;
  size: number;
  turn: number;
}

const X = 1.77;
const FAR = 2.44;
const TOP = 2.21;
type Depth = (x: number, y: number) => number;

const place = (s: Stuck, a: number, b: number): number[] => (s.on === "c" ? [s.u + a, s.v + b, TOP] : s.on === "f" ? [s.u + a, FAR, s.v + b] : [s.on === "l" ? -X : X, s.u + a, s.v + b]);

/** The bit of bare wall under a press, if that's what it is. */
export function wallAt(x: number, y: number, depth: Depth): Pick<Stuck, "on" | "u" | "v"> | null {
  const v: View = VIEW;
  const f = focal(v);
  const c = [(x - 800) / f, (450 - y) / f, -1];
  const d = [0, 1, 2].map((r) => v.rot[r][0] * c[0] + v.rot[r][1] * c[1] + v.rot[r][2] * c[2]);
  const hits: [Stuck["on"], number][] = [["c", (TOP - v.eye[2]) / d[2]], ["f", (FAR - v.eye[1]) / d[1]], ["l", (-X - v.eye[0]) / d[0]], ["r", (X - v.eye[0]) / d[0]]];
  const [on, k] = hits.filter((h) => h[1] > 0).sort((p, q) => p[1] - q[1])[0];
  if (Math.abs(depth(x, y) - k) > 0.05) return null;
  const p = d.map((e, i) => v.eye[i] + e * k);
  return on === "c" ? { on, u: p[0], v: p[1] } : on === "f" ? { on, u: p[0], v: p[2] } : { on, u: p[1], v: p[2] };
}

export function starAt(list: Stuck[], x: number, y: number): number {
  return list.findIndex((s) => {
    const [sx, sy, z] = toPage(VIEW, place(s, 0, 0));
    return z > 0 && Math.hypot(sx - x, sy - y) < Math.max(11, (s.size * focal(VIEW)) / z);
  });
}

export function drawStars(c: CanvasRenderingContext2D, list: Stuck[]) {
  c.clearRect(0, 0, 1600, 900);
  for (const s of list) {
    if (toPage(VIEW, place(s, 0, 0))[2] < 0.3) continue;
    c.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = s.turn + i * 0.6283;
      const r = i % 2 ? s.size * 0.45 : s.size;
      const [x, y] = toPage(VIEW, place(s, Math.cos(a) * r, Math.sin(a) * r));
      c.lineTo(x, y);
    }
    c.closePath();
    c.shadowColor = "rgba(120,255,140,.9)";
    c.shadowBlur = 14;
    c.fillStyle = "rgba(196,255,176,.86)";
    c.fill();
  }
}

/** The ones that were already up when you got here. */
export function firstNight(): Stuck[] {
  let k = 11;
  const r = () => {
    k = (k * 16807) % 2147483647;
    return k / 2147483647;
  };
  return Array.from({ length: 26 }, () => ({ on: "c" as const, u: (r() - 0.5) * 3.3, v: -0.2 + r() * 2.5, size: 0.018 + r() * r() * 0.05, turn: r() * 6.28 }));
}
