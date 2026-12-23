/**
 * Where a plastic star lands on the photograph. The picture was taken from the bed with a
 * known lens, so a point on the ceiling can be put on the page, and a click put back on
 * the ceiling, with the slant and the size it should have.
 */

export interface Stuck {
  /** ceiling, far wall, left wall, right wall */
  on: "c" | "f" | "l" | "r";
  u: number;
  v: number;
  /** star, spiky star, moon, planet */
  shape: number;
  size: number;
  turn: number;
}

const X = 2.15;
const FAR = -2.35;
const TOP = 2.45;
const EYE = [-0.12, 1.343, 1.85];
const PITCH = 0.045;
const F = 450 / Math.tan((29 * Math.PI) / 180);
const CP = Math.cos(PITCH);
const SP = Math.sin(PITCH);

function project(x: number, y: number, z: number): [number, number] {
  const dx = x - EYE[0];
  const dy = y - EYE[1];
  const dz = z - EYE[2];
  const up = dy * CP + dz * SP;
  const away = Math.max(0.05, dy * SP - dz * CP);
  return [800 + (dx / away) * F, 450 - (up / away) * F];
}

function spot(st: Stuck, a: number, b: number): [number, number] {
  if (st.on === "c") return project(st.u + a, TOP, st.v + b);
  if (st.on === "f") return project(st.u + a, st.v + b, FAR);
  return project(st.on === "l" ? -X : X, st.v + b, st.u + a);
}

/** The bit of bare paint under a click, if there is any. */
export function paintAt(sx: number, sy: number): Pick<Stuck, "on" | "u" | "v"> | null {
  const cx = (sx - 800) / F;
  const cy = (450 - sy) / F;
  const dy = cy * CP + SP;
  const dz = cy * SP - CP;
  if (dy <= 0.02) return null;
  const k = (TOP - EYE[1]) / dy;
  const x = EYE[0] + cx * k;
  const z = EYE[2] + dz * k;
  if (Math.abs(x) < X && z > FAR) return { on: "c", u: x, v: z };
  const kf = (FAR - EYE[2]) / dz;
  const fx = EYE[0] + cx * kf;
  const fy = EYE[1] + dy * kf;
  if (Math.abs(fx) < X && fy > 2.02 && fy < TOP) return { on: "f", u: fx, v: fy };
  return null;
}

/** Which star is under a click, nearest first. */
export function starAt(list: Stuck[], sx: number, sy: number): number {
  let best = -1;
  let near = 1;
  list.forEach((st, i) => {
    const [x, y] = spot(st, 0, 0);
    const [ex] = spot(st, st.size, 0);
    const r = Math.max(13, Math.abs(ex - x) * 1.1);
    const d = Math.hypot(sx - x, sy - y) / r;
    if (d < near) {
      near = d;
      best = i;
    }
  });
  return best;
}

function outline(c: CanvasRenderingContext2D, shape: number) {
  c.beginPath();
  if (shape === 2) {
    c.arc(0, 0, 0.92, 0.75, 5.55);
    c.arc(0.41, 0, 0.72, 4.95, 1.33, true);
  } else if (shape === 3) {
    c.arc(0, 0, 0.58, 0, 7);
    c.ellipse(0, 0, 1.06, 0.24, -0.35, 0, 7);
  } else {
    const inner = shape === 1 ? 0.34 : 0.46;
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 ? inner : 1;
      c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
  }
  c.closePath();
}

/** `dark` 0..1: pale plastic with the light on, burning green without it. */
export function drawStars(c: CanvasRenderingContext2D, list: Stuck[], dark: number) {
  c.clearRect(0, 0, 1600, 900);
  for (const st of list) {
    const [x, y] = spot(st, 0, 0);
    if (x < -40 || x > 1640 || y < -60 || y > 700) continue;
    const e = 0.02;
    const cos = Math.cos(st.turn);
    const sin = Math.sin(st.turn);
    const [ax, ay] = spot(st, cos * e, sin * e);
    const [bx, by] = spot(st, -sin * e, cos * e);
    const k = (st.size * 0.95) / e;
    const wide = Math.max(Math.hypot(ax - x, ay - y), Math.hypot(bx - x, by - y)) * k;
    if (dark > 0.02) {
      c.globalCompositeOperation = "lighter";
      const r = wide * 3.4 + 5;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(150,255,150,${0.27 * dark})`);
      g.addColorStop(0.4, `rgba(110,255,140,${0.07 * dark})`);
      g.addColorStop(1, "rgba(90,255,130,0)");
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
      c.globalCompositeOperation = "source-over";
    }
    c.save();
    c.transform((ax - x) * k, (ay - y) * k, (bx - x) * k, (by - y) * k, x, y);
    outline(c, st.shape);
    c.fillStyle = `rgb(${Math.round(214 - 6 * dark)},${Math.round(222 + 33 * dark)},${Math.round(186 + 14 * dark)})`;
    c.globalAlpha = 0.78 + 0.22 * dark;
    c.fill();
    c.restore();
  }
}
