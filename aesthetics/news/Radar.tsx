"use client";

import { useEffect, useRef } from "react";
import styles from "./styles.module.css";

/**
 * The doppler radar wall.
 *
 * Scrubbable, which means the storm cannot be random: the rain is a noise field that
 * is a pure function of (place, frame), so dragging the timeline backwards shows you
 * exactly the weather you already saw. A radar loop you can't rewind is just an
 * animation.
 *
 * Reflectivity is sampled on a coarse grid and snapped to the NEXRAD colour table with
 * no smoothing, because that is what a real product looks like: square range bins and
 * hard bands at fixed dBZ thresholds. Underneath is the Storm Team 7 viewing area, a
 * coast, counties, interstates and towns, drawn once and cached.
 */

const BIN = 6;
const LAST = 47;

/** dBZ floor -> colour, the classic National Weather Service table from light rain up. */
const TABLE: [number, number, number, number][] = [
  [20, 2, 190, 2],
  [27, 1, 150, 1],
  [33, 0, 108, 0],
  [38, 253, 248, 2],
  [43, 229, 188, 0],
  [47, 253, 149, 0],
  [51, 253, 0, 0],
  [56, 200, 0, 0],
  [61, 236, 0, 240],
];

const TOWNS: [string, number, number, boolean?][] = [
  ["NORTHGATE", 330, 190],
  ["MILL CREEK", 130, 330],
  ["RANDALL PARK", 560, 330, true],
  ["WESTSIDE", 290, 480],
  ["PORT ELLIS", 836, 270],
  ["RESERVOIR", 520, 560],
  ["HARLAN", 90, 590],
  ["CAPE DORIS", 800, 560],
];

/** Integer lattice hash, 0..1. */
function h(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function noise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = (x - xi) * (x - xi) * (3 - 2 * (x - xi));
  const v = (y - yi) * (y - yi) * (3 - 2 * (y - yi));
  const a = h(xi, yi);
  const b = h(xi + 1, yi);
  const c = h(xi, yi + 1);
  const d = h(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

const fbm = (x: number, y: number) => noise(x, y) * 0.54 + noise(x * 2.1, y * 2.1) * 0.28 + noise(x * 4.3, y * 4.3) * 0.18;

/** Where the land stops, for a given screen y. */
const coast = (y: number) => 940 + Math.sin(y * 0.008 + 0.6) * 74 + (noise(y * 0.021, 3) - 0.5) * 120 + (noise(y * 0.09, 9) - 0.5) * 30;

/** Rain intensity in dBZ: a squall line crossing the area, with showers ahead of it. */
function dbz(x: number, y: number, frame: number): number {
  const front = -140 + frame * 21 + Math.sin(y * 0.006) * 70 - (y - 450) * 0.34;
  const d = x - front;
  // sharp leading edge, long ragged stratiform tail, as a real squall line has
  const line = d > 0 ? Math.exp(-(d * d) / 2600) : Math.exp(-(d * d) / 26000);
  const drift = frame * 0.09;
  const texture = fbm(x * 0.011 - drift, y * 0.011 + frame * 0.012);
  const showers = Math.max(0, fbm(x * 0.0075 - drift * 0.8 + 40, y * 0.0075) - 0.6) * 150;
  return line * (18 + texture * 66) + showers * (0.5 + texture * 0.7);
}

function drawMap(ctx: CanvasRenderingContext2D, w: number, ht: number) {
  ctx.fillStyle = "#0b2c55";
  ctx.fillRect(0, 0, w, ht);

  // land, shaded by the same kind of noise so it reads as terrain rather than a fill
  for (let y = 0; y < ht; y += 4) {
    const edge = coast(y);
    for (let x = 0; x < edge; x += 4) {
      const t = fbm(x * 0.008 + 11, y * 0.008 + 5) + (h(x, y) - 0.5) * 0.05;
      ctx.fillStyle = `rgb(${24 + t * 44}, ${46 + t * 48}, ${30 + t * 26})`;
      ctx.fillRect(x, y, 4, 4);
    }
  }
  const shore = () => {
    ctx.beginPath();
    for (let y = 0; y <= ht; y += 6) {
      if (y) ctx.lineTo(coast(y), y);
      else ctx.moveTo(coast(y), y);
    }
  };
  shore();
  ctx.strokeStyle = "rgba(120, 190, 240, 0.28)";
  ctx.lineWidth = 14;
  ctx.stroke();
  ctx.strokeStyle = "#e8f2ff";
  ctx.lineWidth = 2;
  ctx.stroke();

  // counties and interstates stop at the water
  ctx.save();
  shore();
  ctx.lineTo(0, ht);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.clip();
  ctx.strokeStyle = "rgba(225, 235, 220, 0.34)";
  ctx.lineWidth = 1.5;
  const wall = (pts: number[][]) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  };
  wall([[210, 0], [214, 250], [196, 262], [200, 430], [222, 640], [218, ht]]);
  wall([[440, 0], [436, 240], [452, 420], [430, 440], [434, ht]]);
  wall([[690, 0], [694, 214], [676, 230], [684, 460], [702, ht]]);
  wall([[0, 252], [214, 250], [436, 240], [676, 230], [1100, 222]]);
  wall([[0, 436], [200, 430], [452, 420], [684, 460], [1100, 452]]);
  wall([[0, 646], [222, 640], [434, 634], [698, 650], [1100, 640]]);

  const road = (pts: [number, number][]) => {
    for (const [width, colour] of [[6, "rgba(0,0,0,.55)"], [3, "#c9803a"]] as const) {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length - 1; i++) {
        const [x, y] = pts[i];
        ctx.quadraticCurveTo(x, y, (x + pts[i + 1][0]) / 2, (y + pts[i + 1][1]) / 2);
      }
      ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  };
  road([[300, 0], [330, 190], [560, 330], [530, 470], [520, 560], [560, ht]]);
  road([[0, 350], [130, 330], [330, 380], [560, 330], [720, 290], [1000, 260]]);
  ctx.restore();
}

function drawTowns(ctx: CanvasRenderingContext2D) {
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  for (const [name, x, y, big] of TOWNS) {
    ctx.fillStyle = big ? "#ffd84a" : "#fff";
    ctx.strokeStyle = "#000";
    ctx.lineWidth = 3;
    const r = big ? 8 : 5;
    ctx.strokeRect(x - r, y - r, r * 2, r * 2);
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.font = `italic 700 ${big ? 25 : 19}px "Arial Narrow", Arial, sans-serif`;
    ctx.lineWidth = 5;
    ctx.strokeText(name, x + 15, y + 1);
    ctx.fillStyle = "#fff";
    ctx.fillText(name, x + 15, y + 1);
  }
}

/** The colour key, top left, and the time the picture was taken. */
function drawKey(ctx: CanvasRenderingContext2D, frame: number) {
  ctx.fillStyle = "rgba(4, 16, 48, 0.82)";
  ctx.fillRect(26, 24, 330, 70);
  ctx.font = 'italic 700 17px "Arial Narrow", Arial, sans-serif';
  ctx.fillStyle = "#ffd84a";
  const ago = (LAST - frame) * 5;
  ctx.fillText(ago ? `DOPPLER 7 · ${ago} MIN AGO` : "DOPPLER 7 · NOW", 40, 43);
  TABLE.forEach(([, r, g, b], i) => {
    ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
    ctx.fillRect(92 + i * 21, 62, 21, 16);
  });
  ctx.font = '700 13px "Arial Narrow", Arial, sans-serif';
  ctx.fillStyle = "#fff";
  ctx.fillText("LIGHT", 40, 71);
  ctx.fillText("HEAVY", 292, 71);
}

export function Radar({
  frame,
  chroma,
  width = 1200,
  height = 900,
}: {
  /** 0..47 — the scrub position. */
  frame: number;
  /** Chroma-key mode: the map is replaced by flat key green. */
  chroma: boolean;
  width?: number;
  height?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const ground = useRef<HTMLCanvasElement | null>(null);
  const rain = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    if (chroma) {
      ctx.fillStyle = "#00b140";
      ctx.fillRect(0, 0, width, height);
      return;
    }

    if (!ground.current) {
      ground.current = document.createElement("canvas");
      ground.current.width = width;
      ground.current.height = height;
      const g = ground.current.getContext("2d");
      if (g) drawMap(g, width, height);
    }
    ctx.drawImage(ground.current, 0, 0);

    const cols = Math.ceil(width / BIN);
    const rows = Math.ceil(height / BIN);
    if (!rain.current) {
      rain.current = document.createElement("canvas");
      rain.current.width = cols;
      rain.current.height = rows;
    }
    const rc = rain.current.getContext("2d");
    if (rc) {
      const image = rc.createImageData(cols, rows);
      for (let j = 0; j < rows; j++)
        for (let i = 0; i < cols; i++) {
          const v = dbz(i * BIN, j * BIN, frame);
          if (v < TABLE[0][0]) continue;
          let k = 0;
          while (k < TABLE.length - 1 && v >= TABLE[k + 1][0]) k++;
          const at = (j * cols + i) * 4;
          image.data[at] = TABLE[k][1];
          image.data[at + 1] = TABLE[k][2];
          image.data[at + 2] = TABLE[k][3];
          image.data[at + 3] = 218;
        }
      rc.putImageData(image, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(rain.current, 0, 0, cols * BIN, rows * BIN);
    }

    // the sweep: a fading wedge turning about the station's own dish
    const [, cx, cy] = TOWNS[2];
    const ang = (frame / 48) * Math.PI * 4;
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = `rgba(170, 255, 200, ${0.085 * (1 - i / 14)})`;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, 1100, ang - (i + 1) * 0.035, ang - i * 0.035);
      ctx.fill();
    }

    drawTowns(ctx);
    drawKey(ctx, frame);
  }, [frame, chroma, width, height]);

  return <canvas ref={ref} className={styles.radar} />;
}
