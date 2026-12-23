import type * as THREE from "three";
import { painted } from "@/lib/three-kit";

/** Things people made by hand: the board, the drawings on the wall, the desk top. */

const CHALK = '"Schoolbell", "Comic Sans MS", cursive';

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Rub some of the chalk back off, so the lines are dry and broken. */
function dry(c: CanvasRenderingContext2D, w: number, h: number, n: number) {
  const r = rng(5);
  c.save();
  c.globalCompositeOperation = "destination-out";
  for (let i = 0; i < n; i++) {
    c.globalAlpha = 0.25 + r() * 0.5;
    c.fillRect(r() * w, r() * h, 1 + r() * 2.4, 1 + r() * 1.6);
  }
  c.restore();
}

export function board(): THREE.CanvasTexture {
  const W = 2048;
  const H = 672;
  return painted(W, H, (c) => {
    const lay = document.createElement("canvas");
    lay.width = W;
    lay.height = H;
    const k = lay.getContext("2d");
    if (!k) return;
    const say = (s: string, x: number, y: number, size: number, col: string, tilt = 0, align: CanvasTextAlign = "left") => {
      k.save();
      k.translate(x, y);
      k.rotate(tilt);
      k.font = `400 ${size}px ${CHALK}`;
      k.textAlign = align;
      k.fillStyle = col;
      k.fillText(s, 0, 0);
      k.restore();
    };
    say("Have a wonderful summer!", W / 2 - 130, 236, 156, "#f7f4e8", -0.012, "center");
    say("days left:", 180, 440, 74, "#f7f4e8");
    k.strokeStyle = "#f7f4e8";
    k.lineWidth = 5;
    k.lineCap = "round";
    // the count, crossed off
    for (let i = 0; i < 5; i++) {
      const x = 196 + i * 70;
      say(String(5 - i), x, 545, 78, "#ffe28a");
      k.strokeStyle = "#ffb3c4";
      k.beginPath();
      k.moveTo(x - 12, 548 - (i % 2) * 8);
      k.lineTo(x + 46, 488 + (i % 2) * 10);
      k.stroke();
    }
    say("0", 562, 556, 120, "#ffe28a", -0.06);
    say("books back in the crate", 850, 420, 60, "#f7f4e8", 0.006);
    say("take your drawings home", 850, 500, 60, "#f7f4e8", -0.004);
    say("clean out your desk", 850, 580, 60, "#f7f4e8", 0.004);
    k.strokeStyle = "#bfe8c0";
    k.lineWidth = 7;
    for (const y of [402, 482]) {
      k.beginPath();
      k.moveTo(796, y - 14);
      k.lineTo(810, y + 6);
      k.lineTo(838, y - 34);
      k.stroke();
    }
    // a sun, by whoever was nearest the board
    k.strokeStyle = "#ffe28a";
    k.lineWidth = 8;
    k.beginPath();
    k.arc(1868, 196, 70, 0, 7);
    k.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * 6.283;
      k.beginPath();
      k.moveTo(1868 + Math.cos(a) * 92, 196 + Math.sin(a) * 92);
      k.lineTo(1868 + Math.cos(a) * (128 + (i % 2) * 14), 196 + Math.sin(a) * (128 + (i % 2) * 14));
      k.stroke();
    }
    k.beginPath();
    k.arc(1846, 184, 6, 0, 7);
    k.arc(1890, 184, 6, 0, 7);
    k.stroke();
    k.beginPath();
    k.arc(1868, 194, 36, 0.4, 2.7);
    k.stroke();
    say("miss u mrs. bell", 1600, 470, 52, "#ffb3c4", -0.05);
    say("DAN WOZ ERE", 1690, 600, 40, "#cfe3ff", 0.04);
    say("summer 4 ever", 1500, 548, 46, "#bfe8c0", 0.03);
    dry(k, W, H, 60000);

    c.fillStyle = "#2f4a3c";
    c.fillRect(0, 0, W, H);
    // a year of rubbing out
    const r = rng(9);
    for (let i = 0; i < 150; i++) {
      const x = r() * W;
      const y = r() * H;
      const g = c.createRadialGradient(x, y, 0, x, y, 90 + r() * 190);
      g.addColorStop(0, `rgba(214,226,210,${0.02 + r() * 0.045})`);
      g.addColorStop(1, "rgba(214,226,210,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    }
    c.lineWidth = 46;
    c.lineCap = "round";
    for (let i = 0; i < 26; i++) {
      c.strokeStyle = `rgba(220,230,216,${0.012 + r() * 0.03})`;
      const x = r() * W;
      const y = r() * H;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + 120, y - 60 + r() * 120, x + 260 + r() * 180, y + 20 - r() * 60);
      c.stroke();
    }
    c.globalAlpha = 0.93;
    c.drawImage(lay, 0, 0);
  });
}

/** Wax crayon: many thin, wobbling passes. */
export function crayon(which: number): THREE.CanvasTexture {
  return painted(512, 390, (c) => {
    const r = rng(31 + which * 17);
    c.fillStyle = "#fbf6e8";
    c.fillRect(0, 0, 512, 390);
    c.lineCap = "round";
    const line = (pts: [number, number][], col: string, w = 5) => {
      c.strokeStyle = col;
      for (let k = 0; k < 4; k++) {
        c.globalAlpha = 0.5;
        c.lineWidth = w * (0.5 + r() * 0.5);
        c.beginPath();
        pts.forEach(([x, y]) => c.lineTo(x + (r() - 0.5) * 4, y + (r() - 0.5) * 4));
        c.stroke();
      }
      c.globalAlpha = 1;
    };
    const scribble = (x: number, y: number, w: number, h: number, col: string) => {
      c.strokeStyle = col;
      c.globalAlpha = 0.62;
      c.lineWidth = 6;
      c.beginPath();
      for (let i = 0; i <= w / 5; i++) c.lineTo(x + i * 5 + (r() - 0.5) * 6, y + (i % 2 ? h : 0) + (r() - 0.5) * 9);
      c.stroke();
      c.globalAlpha = 1;
    };
    const person = (x: number, y: number, s: number, col: string) => {
      const ring: [number, number][] = [];
      for (let i = 0; i <= 14; i++) ring.push([x + Math.cos((i / 14) * 6.3) * 15 * s, y - 40 * s + Math.sin((i / 14) * 6.3) * 15 * s]);
      line(ring, "#3a2a20", 3);
      scribble(x - 11 * s, y - 24 * s, 22 * s, 28 * s, col);
      line([[x - 6 * s, y + 5 * s], [x - 9 * s, y + 34 * s]], "#3a2a20", 3);
      line([[x + 6 * s, y + 5 * s], [x + 9 * s, y + 34 * s]], "#3a2a20", 3);
      line([[x - 11 * s, y - 16 * s], [x - 30 * s, y - 2 * s]], "#3a2a20", 3);
      line([[x + 11 * s, y - 16 * s], [x + 30 * s, y - 2 * s]], "#3a2a20", 3);
    };
    scribble(0, 330, 512, 52, "#4aa24a");
    if (which === 0) {
      // the house everybody draws
      scribble(0, 6, 512, 44, "#5aa7ea");
      line([[150, 330], [150, 190], [330, 190], [330, 330]], "#c8483a", 7);
      line([[132, 194], [240, 102], [348, 194]], "#7a4a2a", 9);
      line([[222, 330], [222, 256], [262, 256], [262, 330]], "#7a4a2a", 6);
      for (const x of [172, 284]) line([[x, 214], [x + 30, 214], [x + 30, 244], [x, 244], [x, 214]], "#3a6ad0", 5);
      person(400, 306, 1.1, "#e8609a");
      person(452, 314, 0.8, "#f0a030");
      const sun: [number, number][] = [];
      for (let i = 0; i <= 20; i++) sun.push([64 + Math.cos(i / 3.1) * 30, 74 + Math.sin(i / 3.1) * 30]);
      line(sun, "#f5b820", 10);
    } else if (which === 1) {
      // the sea, and a fish the size of the boat
      scribble(0, 210, 512, 120, "#3a86d8");
      scribble(0, 240, 512, 90, "#4ab0d8");
      line([[150, 204], [190, 240], [320, 240], [360, 204], [150, 204]], "#8a4a28", 9);
      line([[254, 200], [254, 70], [346, 180], [254, 180]], "#c8483a", 7);
      line([[392, 296], [430, 270], [470, 296], [430, 320], [392, 296], [372, 276], [372, 316], [392, 296]], "#f08030", 8);
      person(214, 170, 0.9, "#50b060");
    } else {
      // rainbow
      ["#d83a34", "#f08a2c", "#f2cf3a", "#4aa84a", "#3a74d8", "#8a4ac0"].forEach((col, i) => {
        const pts: [number, number][] = [];
        for (let k = 0; k <= 24; k++) {
          const a = Math.PI + (k / 24) * Math.PI;
          pts.push([256 + Math.cos(a) * (210 - i * 17), 318 + Math.sin(a) * (238 - i * 18)]);
        }
        line(pts, col, 15);
      });
      person(210, 318, 1, "#3a74d8");
      person(256, 312, 1.15, "#d83a34");
      person(306, 318, 1, "#f2cf3a");
    }
  });
}

export function worksheet(): THREE.CanvasTexture {
  return painted(360, 500, (c) => {
    c.fillStyle = "#fdfaf0";
    c.fillRect(0, 0, 360, 500);
    c.fillStyle = "#26304a";
    c.font = `400 30px ${CHALK}`;
    c.fillText("Times Tables", 88, 44);
    c.font = `400 22px ${CHALK}`;
    const sums = [[7, 8], [6, 9], [4, 7], [8, 8], [9, 3], [12, 4], [7, 7], [11, 6]];
    sums.forEach(([a, b], i) => {
      const x = 34 + (i % 2) * 166;
      const y = 108 + (i >> 1) * 86;
      c.fillStyle = "#26304a";
      c.fillText(`${a} x ${b} =`, x, y);
      c.fillStyle = "#3a56c0";
      c.fillText(String(i === 5 ? 46 : a * b), x + 84, y - 2);
      c.strokeStyle = "#d02a22";
      c.lineWidth = 3;
      c.beginPath();
      if (i === 5) c.arc(x + 98, y - 9, 22, 0, 7);
      else {
        c.moveTo(x + 118, y - 12);
        c.lineTo(x + 124, y - 2);
        c.lineTo(x + 138, y - 24);
      }
      c.stroke();
    });
    c.fillStyle = "#d02a22";
    c.font = `400 46px ${CHALK}`;
    c.save();
    c.translate(210, 474);
    c.rotate(-0.12);
    c.fillText("7/8 !", 0, 0);
    c.restore();
  });
}

/** Sugar-paper letters */
export function cutOut(): THREE.CanvasTexture {
  return painted(640, 264, (c) => {
    c.fillStyle = "#2c5fa8";
    c.fillRect(0, 0, 640, 264);
    const cols = ["#f2c230", "#e8553a", "#f6efdc", "#5cb85c", "#f29ac0"];
    c.font = `400 116px ${CHALK}`;
    c.textAlign = "center";
    [..."ROOM"].forEach((ch, i) => {
      c.save();
      c.translate(112 + i * 138, 122 + (i % 2) * 10);
      c.rotate((i % 2 ? 1 : -1) * 0.07);
      c.fillStyle = cols[i];
      c.fillText(ch, 0, 0);
      c.restore();
    });
    c.fillStyle = cols[4];
    c.fillText("12", 320, 246);
  });
}

/** What was already scratched into your desk when you were given it in September. */
export function oldDesk(c: CanvasRenderingContext2D, w: number, h: number) {
  c.clearRect(0, 0, w, h);
  c.lineCap = "round";
  c.lineJoin = "round";
  const write = (s: string, x: number, y: number, size: number, col: string, tilt: number, a = 0.72) => {
    c.save();
    c.translate(x, y);
    c.rotate(tilt);
    c.globalAlpha = a;
    c.fillStyle = col;
    c.font = `400 ${size}px "Reenie Beanie", "Schoolbell", cursive`;
    c.fillText(s, 0, 0);
    c.restore();
  };
  write("M + J", 120, 300, 80, "#3b2a1c", -0.08);
  c.strokeStyle = "rgba(59,42,28,.65)";
  c.lineWidth = 4;
  c.beginPath();
  c.moveTo(196, 372);
  c.bezierCurveTo(40, 280, 70, 190, 190, 224);
  c.bezierCurveTo(320, 176, 370, 290, 196, 372);
  c.stroke();
  write("this desk belongs to nobody", 640, 690, 50, "#2a3f8c", 0.03, 0.66);
  write("r u bored y / n", 1040, 330, 56, "#444", -0.05, 0.6);
  c.strokeStyle = "rgba(70,70,70,.6)";
  c.lineWidth = 3;
  c.beginPath();
  c.ellipse(1240, 316, 26, 22, 0, 0, 7);
  c.stroke();
  write("so bored", 1120, 384, 48, "#a3261e", 0.05, 0.62);
  // noughts and crosses, abandoned
  c.strokeStyle = "rgba(42,63,140,.6)";
  c.lineWidth = 4;
  for (const k of [0, 1]) {
    c.beginPath();
    c.moveTo(150, 640 + k * 56);
    c.lineTo(322, 634 + k * 56);
    c.moveTo(206 + k * 58, 588);
    c.lineTo(204 + k * 58, 752);
    c.stroke();
  }
  write("o", 164, 624, 70, "#2a3f8c", 0, 0.62);
  write("x", 222, 684, 70, "#a3261e", 0, 0.62);
  write("o", 280, 740, 70, "#2a3f8c", 0, 0.62);
  write("x", 280, 624, 70, "#a3261e", 0, 0.62);
  write("class of 99", 1120, 800, 64, "#3b2a1c", -0.07, 0.6);
}

/** The pull-down map: the satellite's land, on the pale blue every classroom map has. */
export function atlas(url: string): THREE.CanvasTexture {
  const tex = painted(1024, 512, (c) => {
    c.fillStyle = "#8fbcd6";
    c.fillRect(0, 0, 1024, 512);
  });
  const im = new Image();
  im.src = url;
  im.decode().then(
    () => {
      const c = (tex.image as HTMLCanvasElement).getContext("2d");
      if (!c) return;
      c.drawImage(im, 0, 0, 1024, 512);
      const d = c.getImageData(0, 0, 1024, 512);
      const q = d.data;
      for (let i = 0; i < q.length; i += 4) {
        // dry land is what isn't darker and bluer than it should be
        const land = Math.min(1, Math.max(0, (q[i] + q[i + 1] * 0.7 - q[i + 2] * 0.9 - 14) / 34));
        const ice = Math.min(1, Math.max(0, (q[i] - 150) / 60));
        const k = Math.max(land, ice);
        const lift = (v: number) => 255 * (v / 255) ** 0.55;
        q[i] = 143 + (lift(q[i]) - 143) * k;
        q[i + 1] = 188 + (lift(q[i + 1]) - 188) * k;
        q[i + 2] = 214 + (lift(q[i + 2]) * 0.86 - 214) * k;
      }
      c.putImageData(d, 0, 0);
      c.strokeStyle = "rgba(60,90,110,.28)";
      c.lineWidth = 1;
      for (let x = 0; x <= 1024; x += 64) c.strokeRect(x, 0, 0, 512);
      for (let y = 0; y <= 512; y += 64) c.strokeRect(0, y, 1024, 0);
      c.strokeStyle = "#f3ead2";
      c.lineWidth = 22;
      c.strokeRect(0, 0, 1024, 512);
      tex.needsUpdate = true;
    },
    () => {},
  );
  return tex;
}
