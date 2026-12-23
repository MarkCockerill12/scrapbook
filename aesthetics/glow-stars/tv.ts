/**
 * What's on, after midnight, on a set with a coat-hanger aerial. Each channel is a tiny
 * program that paints 256x192. The room is lit by the average colour of whatever it draws.
 */

export type Programme = (c: CanvasRenderingContext2D, t: number, pics: HTMLImageElement[]) => void;

const W = 256;
const H = 192;

function text(c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, fill: string, align: CanvasTextAlign = "left") {
  c.font = `700 ${size}px "Courier New", monospace`;
  c.textAlign = align;
  c.fillStyle = "rgba(0,0,0,.6)";
  c.fillText(s, x + 1.5, y + 1.5);
  c.fillStyle = fill;
  c.fillText(s, x, y);
}

/** The game that was paused at bedtime and is not paused. */
const game: Programme = (c, t) => {
  c.imageSmoothingEnabled = false;
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#2a2f8f");
  g.addColorStop(0.6, "#7d6fe0");
  g.addColorStop(1, "#f6a8c8");
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
  c.fillStyle = "#fff6c8";
  c.fillRect(196, 22, 18, 18);
  const x = t * 46;
  c.fillStyle = "#4a3f9e";
  for (let i = -1; i < 7; i++) {
    const bx = i * 48 - ((x * 0.25) % 48);
    const n = Math.floor((x * 0.25) / 48) + i;
    const h = 38 + ((n * 37) % 5) * 9;
    for (let k = 0; k < h; k += 6) c.fillRect(Math.round(bx + k * 0.42), 142 - k, Math.round(58 - k * 0.84), 6);
  }
  const ground = (wx: number) => 152 - ((Math.floor(wx / 64) * 7) % 3) * 12;
  for (let i = -1; i < 18; i++) {
    const wx = Math.floor(x / 16) * 16 + i * 16;
    const y = ground(wx);
    c.fillStyle = "#3f9b45";
    c.fillRect(Math.round(wx - x), y, 16, 7);
    c.fillStyle = (wx / 16) % 2 ? "#8a4b2a" : "#7b4125";
    c.fillRect(Math.round(wx - x), y + 7, 16, H - y);
  }
  for (let i = 0; i < 6; i++) {
    const wx = Math.floor(x / 64) * 64 + i * 64 + 32;
    const sx = wx - x;
    if (sx < 92) continue;
    const w = Math.abs(Math.sin(t * 5 + i)) * 8 + 2;
    c.fillStyle = "#ffd83a";
    c.fillRect(Math.round(sx - w / 2), ground(wx) - 32, Math.round(w), 11);
  }
  // the hero hops whenever the ground is about to step up
  const px = 84;
  const phase = ((x + px) % 64) / 64;
  const here = ground(x + px);
  const next = ground(x + px + 64);
  const base = phase > 0.6 ? here + (next - here) * ((phase - 0.6) / 0.4) : here;
  const y = Math.round(base - (phase > 0.45 ? Math.sin(((phase - 0.45) / 0.55) * Math.PI) * 26 : 0) - 20);
  c.fillStyle = "#e8433f";
  c.fillRect(px - 6, y, 13, 6);
  c.fillStyle = "#ffd9b0";
  c.fillRect(px - 5, y + 5, 11, 6);
  c.fillStyle = "#2b2140";
  c.fillRect(px + 2, y + 6, 2, 3);
  c.fillStyle = "#3a6cf0";
  c.fillRect(px - 5, y + 11, 11, 6);
  c.fillStyle = "#2b2140";
  const step = Math.floor(t * 8) % 2;
  c.fillRect(px - 5 + step * 2, y + 17, 4, 3);
  c.fillRect(px + 2 - step * 2, y + 17, 4, 3);
  text(c, `x${String(Math.floor(x / 64) % 100).padStart(2, "0")}`, 12, 20, 13, "#fff");
  text(c, "WORLD 3", W - 12, 20, 13, "#fff", "right");
};

/** The documentary you always woke up to the end of. */
const cosmos: Programme = (c, t, pics) => {
  if (!pics.length) return;
  const each = 9;
  const i = Math.floor(t / each) % pics.length;
  const k = (t % each) / each;
  const show = (im: HTMLImageElement, z: number, a: number) => {
    if (!im.naturalWidth) return;
    const s = Math.max(W / im.naturalWidth, H / im.naturalHeight) * z;
    c.globalAlpha = a;
    c.drawImage(im, W / 2 - (im.naturalWidth * s) / 2, H / 2 - (im.naturalHeight * s) / 2, im.naturalWidth * s, im.naturalHeight * s);
    c.globalAlpha = 1;
  };
  c.fillStyle = "#000";
  c.fillRect(0, 0, W, H);
  show(pics[i], 1.05 + k * 0.3, 1);
  if (k > 0.85) show(pics[(i + 1) % pics.length], 1.05, (k - 0.85) / 0.15);
};

const card: Programme = (c, t) => {
  ["#c8c8c8", "#c8c83c", "#3cc8c8", "#3cc83c", "#c83cc8", "#c83c3c", "#3c3cc8"].forEach((col, i) => {
    c.fillStyle = col;
    c.fillRect(Math.floor((i * W) / 7), 0, Math.ceil(W / 7), 132);
  });
  ["#3c3cc8", "#111", "#c83cc8", "#111", "#3cc8c8", "#111", "#c8c8c8"].forEach((col, i) => {
    c.fillStyle = col;
    c.fillRect(Math.floor((i * W) / 7), 132, Math.ceil(W / 7), 14);
  });
  c.fillStyle = "#101010";
  c.fillRect(0, 146, W, 46);
  const d = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  text(c, `${two(d.getHours())}:${two(d.getMinutes())}${Math.floor(t) % 2 ? ":" : " "}${two(d.getSeconds())}`, W / 2, 174, 18, "#e8e8e8", "center");
};

/** Screensaver-grade shapes over drum and bass, at one in the morning, for no one. */
const chill: Programme = (c, t) => {
  c.fillStyle = "rgba(8,4,30,.16)";
  c.fillRect(0, 0, W, H);
  c.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    c.strokeStyle = `hsl(${(t * 24 + i * 16) % 360} 90% 64%)`;
    c.beginPath();
    for (let k = 0; k <= 48; k++) {
      const a = (k / 48) * Math.PI * 2;
      const r = 24 + i * 9 + Math.sin(a * 3 + t * 1.3 + i * 0.5) * (10 + i * 2);
      c.lineTo(W / 2 + Math.cos(a + t * 0.2) * r * 1.2, H / 2 + Math.sin(a + t * 0.2) * r * 0.85);
    }
    c.stroke();
  }
};

let grain: ImageData | null = null;
const snow: Programme = (c) => {
  grain ??= c.createImageData(W, H);
  const d = grain.data;
  for (let i = 0; i < d.length; i += 4) {
    const v = Math.random() * 215;
    d[i] = v;
    d[i + 1] = v;
    d[i + 2] = v + 14;
    d[i + 3] = 255;
  }
  c.putImageData(grain, 0, 0);
};

export const PROGRAMMES: { name: string; show: Programme }[] = [
  { name: "game", show: game },
  { name: "cosmos", show: cosmos },
  { name: "chill", show: chill },
  { name: "card", show: card },
  { name: "snow", show: snow },
];

export class Tube {
  readonly el = document.createElement("canvas");
  readonly glow = { r: 0, g: 0, b: 0 };
  private c = this.el.getContext("2d", { willReadFrequently: true })!;
  private tiny = document.createElement("canvas");
  private tc: CanvasRenderingContext2D;
  private pics: HTMLImageElement[];
  private cut = -9;
  private last = -1;
  private n = 0;

  constructor(urls: string[]) {
    this.el.width = W;
    this.el.height = H;
    this.tiny.width = 4;
    this.tiny.height = 3;
    this.tc = this.tiny.getContext("2d", { willReadFrequently: true })!;
    this.pics = urls.map((u) => {
      const im = new Image();
      im.src = u;
      return im;
    });
  }

  /** `ch` -1 is off. Returns true when there is a new picture to upload. */
  paint(ch: number, t: number): boolean {
    const c = this.c;
    if (ch !== this.last) {
      this.last = ch;
      this.cut = t;
      c.fillStyle = "#000";
      c.fillRect(0, 0, W, H);
    }
    if (ch < 0) {
      // the picture collapsing to a dot
      const k = Math.min(1, (t - this.cut) / 0.35);
      c.fillStyle = "#020304";
      c.fillRect(0, 0, W, H);
      if (k < 1) {
        c.fillStyle = "#dfe8ff";
        const w = W * (1 - k) ** 2;
        c.fillRect(W / 2 - w / 2, H / 2 - 1.5, w, 3);
      }
      this.glow.r = this.glow.g = this.glow.b = k < 1 ? 0.3 * (1 - k) : 0;
      return k < 1 || t - this.cut < 0.6;
    }
    c.save();
    (t - this.cut < 0.22 ? snow : PROGRAMMES[ch].show)(c, t, this.pics);
    c.restore();
    c.fillStyle = "rgba(0,0,0,.20)";
    for (let y = 0; y < H; y += 2) c.fillRect(0, y, W, 1);
    if (t - this.cut < 2.4) text(c, `CH ${String(ch + 3).padStart(2, "0")}`, W - 14, 28, 18, "#7dff7a", "right");
    if (this.n++ % 3 === 0) {
      this.tc.drawImage(this.el, 0, 0, 4, 3);
      const d = this.tc.getImageData(0, 0, 4, 3).data;
      let r = 0;
      let g = 0;
      let b = 0;
      for (let i = 0; i < d.length; i += 4) {
        r += d[i];
        g += d[i + 1];
        b += d[i + 2];
      }
      const k = 1 / (12 * 255);
      this.glow.r += (r * k - this.glow.r) * 0.35;
      this.glow.g += (g * k - this.glow.g) * 0.35;
      this.glow.b += (b * k - this.glow.b) * 0.35;
    }
    return true;
  }
}
