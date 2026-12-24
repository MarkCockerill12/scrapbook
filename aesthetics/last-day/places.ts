import type { View } from "@/lib/plates";

/** What the pictures were taken with, measured off the models they were made from. */
export interface Place {
  view: View;
  /** brightest value in each layer: daylight, sun */
  max: [number, number];
  /** which way the sunlight is travelling */
  sun: [number, number, number];
  /** openings the sun comes through: axis (0 = x, 1 = y), where that wall is, then a0 a1 z0 z1 */
  gaps: number[][];
  /** the room, for things that fly: x0 x1 y0 y1 */
  room: [number, number, number, number];
  /** desk tops: x, y */
  tops: [number, number][];
  mix: [number, number, number];
}

const DESK = 0.877;
export const TOP = DESK;

export const CLASS: Place = {
  view: { eye: [0.3, -2.95, 1.46], rot: [[0.9962, -0.0018, 0.0871], [0.0872, 0.0209, -0.996], [0, 0.9998, 0.0209]], vfov: 55 },
  max: [3.092, 5.568],
  sun: [0.8932, 0.2493, -0.3739],
  gaps: [3.05, 1.35, -0.35, -2.05].map((y) => [0, -3.7, y - 0.68, y + 0.68, 1.0, 2.5]),
  room: [-3.6, 3.55, -3.6, 4.2],
  tops: [2.35, 0.95, -0.45].flatMap((y) => [-2.45, -0.98, 0.49, 1.96].map((x): [number, number] => [x, y])).concat([[0.35, -1.72]]),
  mix: [0.62, 0.95, 1.0],
};

export const HALL: Place = {
  view: { eye: [0.86, -0.55, 1.42], rot: [[0.9659, -0.0113, 0.2586], [0.2588, 0.0421, -0.965], [0, 0.999, 0.0436]], vfov: 56 },
  max: [3.108, 4.461],
  sun: [-0.7259, -0.6251, -0.2873],
  gaps: [...[4.25, 6.05, 7.85, 9.65, 11.45].map((y) => [0, 1.75, y - 0.71, y + 0.71, 0.94, 2.6]), [1, 13.5, -1.5, 1.5, 0.42, 2.86]],
  room: [-1.25, 1.62, -1, 13.2],
  tops: [],
  mix: [0.4, 0.74, 0.8],
};

/** Page columns that change when each locker is opened. */
export const LOCKERS = [
  { x0: 279, x1: 516, y0: 231, y1: 845, note: "save me a seat\nin september\n(please)" },
  { x0: 516, x1: 636, y0: 280, y1: 734, note: "DAN WOZ ERE\nTOO" },
  { x0: 636, x1: 709, y0: 306, y1: 669, note: "i didnt tell anyone\nim moving\n\nyou were my best\nfriend here\n- J" },
  { x0: 709, x1: 779, y0: 331, y1: 609, note: "best year ever\ndont forget us ok" },
  { x0: 779, x1: 825, y0: 347, y1: 572, note: "summer = pool\nevery day. 10am.\nbring ur bike" },
];
