/** The shape of the place. x is east, z is south, y is up, in metres. Sea level is 0. */

export const SIZE = 1900;
export const GRID = 320;

function hash(x: number, y: number) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export function noise(x: number, y: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let fx = x - ix;
  let fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

export function fbm(x: number, y: number, n = 5) {
  let s = 0;
  let a = 0.5;
  for (let i = 0; i < n; i++) {
    s += a * noise(x, y);
    const q = x * 1.6 + y * 1.2;
    y = y * 1.6 - x * 1.2;
    x = q;
    a *= 0.5;
  }
  return s;
}

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export const PEAK: [number, number] = [-150, -210];
export const TOWN: [number, number] = [190, 215];
export const LIGHT: [number, number] = [720, 60];
export const RUINS: [number, number] = [300, -240];
export const WEST: [number, number] = [-470, 40];

function raw(x: number, z: number): number {
  const a = Math.atan2(z, x);
  const r = Math.hypot(x, z);
  const rough = (fbm(x * 0.008 + 9, z * 0.008) - 0.5) * 95;
  let d = 530 + 78 * Math.sin(2 * a + 0.5) + 52 * Math.sin(3 * a + 2.2) + 26 * Math.sin(5 * a) - r + rough;
  // the harbour, a bite out of the south
  const bay = Math.hypot(x - 90, (z - 505) * 0.9) - 165 + rough * 0.3;
  d = Math.min(d, bay);
  let h = d > 0 ? 1.2 * smooth(0, 14, d) + Math.max(0, d - 34) * 0.16 * smooth(34, 90, d) : d * 0.13;
  if (d > 0) h = Math.min(h, 24 + (h - 24) * 0.12 + 0.0);
  if (d > 40) h += (fbm(x * 0.012, z * 0.012) - 0.42) * 24 * smooth(40, 150, d);

  // the mountain
  const mx = x - PEAK[0];
  const mz = z - PEAK[1];
  const md = Math.hypot(mx, mz);
  const spine = 1 - Math.abs(fbm(x * 0.0085 + 3, z * 0.0085 + 7) * 2 - 1);
  const cone = Math.exp(-((md / 205) ** 1.7));
  h += smooth(0, 60, d) * cone * (150 + spine * 115);
  h += smooth(0, 60, d) * Math.exp(-((md / 90) ** 2)) * 34;

  // the ruins stand on a green knoll of their own
  h += smooth(0, 70, d) * Math.exp(-((Math.hypot(x - RUINS[0], z - RUINS[1]) / 120) ** 2)) * 62;
  h = mix(h, 74, smooth(48, 26, Math.hypot(x - RUINS[0], z - RUINS[1])) * smooth(0, 20, d));

  // the west side was lifted, and ends in cliffs
  const cliff = smooth(-250, -390, x) * smooth(0, 26, d + 8) * smooth(330, 210, z) * smooth(-330, -210, z);
  h += cliff * (54 + fbm(x * 0.02, z * 0.02) * 26);

  // the town is on the flat behind the harbour
  const t = smooth(190, 105, Math.hypot(x - TOWN[0], (z - TOWN[1]) * 1.25)) * smooth(4, 30, d);
  h = mix(h, 7 + Math.max(0, 250 - z) * 0.05, t);

  // the lighthouse rock
  const ld = 78 - Math.hypot(x - LIGHT[0], (z - LIGHT[1]) * 1.2) + rough * 0.35;
  const rock = ld > 0 ? 25 * smooth(0, 20, ld) + fbm(x * 0.05, z * 0.05) * 7 : ld * 0.35;
  h = Math.max(h, rock);
  // and a scatter of stacks and sandbars
  for (const [sx, sz, sr, sh] of [[-690, 250, 34, 40], [-640, 330, 22, 24], [-745, 170, 18, 20], [470, 520, 60, 3], [560, 455, 30, 2.4]]) {
    const q = sr - Math.hypot(x - sx, z - sz) + rough * 0.14;
    h = Math.max(h, q > 0 ? sh * smooth(0, sr * 0.6, q) : q * 0.4);
  }
  return Math.max(-46, h);
}

/** Heights, sampled once and then looked up: everything that stands on the island asks this. */
export class Ground {
  readonly h = new Float32Array((GRID + 1) * (GRID + 1));

  constructor() {
    for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) this.h[j * (GRID + 1) + i] = raw((i / GRID - 0.5) * SIZE, (j / GRID - 0.5) * SIZE);
  }

  at(x: number, z: number): number {
    const u = Math.min(GRID - 0.001, Math.max(0, (x / SIZE + 0.5) * GRID));
    const v = Math.min(GRID - 0.001, Math.max(0, (z / SIZE + 0.5) * GRID));
    const i = Math.floor(u);
    const j = Math.floor(v);
    const fx = u - i;
    const fz = v - j;
    const w = GRID + 1;
    const a = this.h[j * w + i];
    const b = this.h[j * w + i + 1];
    const c = this.h[(j + 1) * w + i];
    const d = this.h[(j + 1) * w + i + 1];
    return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
  }

  slope(x: number, z: number): number {
    return Math.hypot(this.at(x + 4, z) - this.at(x - 4, z), this.at(x, z + 4) - this.at(x, z - 4)) / 8;
  }
}

/** Where the footpaths go: harbour, town, round the mountain, out to the bridge and the cliffs. */
export const PATHS: [number, number][][] = [
  [[96, 318], [130, 268], [190, 215], [260, 150], [360, 110], [470, 80], [560, 66]],
  [[190, 215], [90, 170], [-20, 150], [-140, 170], [-260, 150], [-360, 90], [-440, 40]],
  [[260, 150], [270, 40], [250, -70], [275, -150], [300, -225]],
  [[-20, 150], [-10, 40], [30, -60], [0, -140], [-60, -170]],
  [[-140, 170], [-190, 250], [-260, 330]],
];

export const RIVER: [number, number][] = [[-196, -128], [-222, -82], [-268, -40], [-322, -14], [-378, 4], [-432, 12], [-486, 10], [-530, 4], [-570, 0], [-600, -2]];

export interface Place {
  id: string;
  name: string;
  x: number;
  z: number;
  /** height of the balloons above whatever is underneath */
  up: number;
}

export const PLACES: Place[] = [
  { id: "harbour", name: "Coconut Harbour", x: 90, z: 455, up: 26 },
  { id: "town", name: "Marina Town", x: 195, z: 215, up: 38 },
  { id: "hotel", name: "The Grand Lagoon", x: 330, z: 285, up: 52 },
  { id: "bridge", name: "Long Bridge", x: 622, z: 64, up: 46 },
  { id: "light", name: "Lantern Rock", x: 720, z: 60, up: 62 },
  { id: "ruins", name: "Old Stones", x: 300, z: -240, up: 34 },
  { id: "peak", name: "Mount Nona", x: -150, z: -210, up: 40 },
  { id: "falls", name: "Whitethread Falls", x: -590, z: 0, up: 34 },
  { id: "stacks", name: "The Three Sisters", x: -688, z: 250, up: 34 },
  { id: "mills", name: "Windmill Meadow", x: -220, z: 235, up: 44 },
  { id: "arch", name: "Needle's Eye", x: 60, z: -560, up: 22 },
  { id: "sandbar", name: "Pancake Sands", x: 480, z: 515, up: 20 },
];
