import { DYE, SKY, VERT } from "./glsl";

/** Plain WebGL2: a small dye field the pointer stirs, and one full-screen picture. */

export interface SkyState {
  moon: [number, number];
  /** 0..1 per crystal: how brightly it is still ringing */
  lit: [number, number, number];
}

const DW = 400;
const DH = 225;

export class Sky {
  readonly state: SkyState;
  private gl: WebGL2RenderingContext;
  private dye: WebGLProgram;
  private pic: WebGLProgram;
  private fields: { tex: WebGLTexture; fb: WebGLFramebuffer }[] = [];
  private textures: WebGLTexture[] = [];
  private raf = 0;
  private t0 = performance.now();
  private last = 0;
  private from = [0.5, 0.5];
  private to = [0.5, 0.5];
  private hue = 0;
  private press = 0;
  private size = 0.05;
  private rings = new Float32Array(12).fill(-99);
  private ringN = 0;
  private fall = new Float32Array([0, 0, -99, 1]);
  private dead = false;
  private uni = new Map<string, WebGLUniformLocation | null>();

  static create(canvas: HTMLCanvasElement, state: SkyState): Sky | null {
    const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" });
    if (!gl || !gl.getExtension("EXT_color_buffer_float")) return null;
    gl.getExtension("OES_texture_float_linear");
    return new Sky(gl, state);
  }

  private constructor(gl: WebGL2RenderingContext, state: SkyState) {
    this.gl = gl;
    this.state = state;
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.dye = this.program(DYE);
    this.pic = this.program(SKY);
    for (let i = 0; i < 2; i++) {
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, DW, DH, 0, gl.RGBA, gl.HALF_FLOAT, null);
      this.wrap(gl.CLAMP_TO_EDGE, gl.LINEAR);
      const fb = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      this.fields.push({ tex, fb });
    }
  }

  private wrap(mode: number, min: number) {
    const gl = this.gl;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, mode);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, mode);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }

  private program(frag: string): WebGLProgram {
    const gl = this.gl;
    const pr = gl.createProgram()!;
    for (const [type, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]] as const) {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, text);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "shader");
      gl.attachShader(pr, sh);
    }
    gl.bindAttribLocation(pr, 0, "p");
    gl.linkProgram(pr);
    return pr;
  }

  private u(pr: WebGLProgram, name: string) {
    const key = `${pr === this.dye ? "d" : "p"}:${name}`;
    if (!this.uni.has(key)) this.uni.set(key, this.gl.getUniformLocation(pr, name));
    return this.uni.get(key)!;
  }

  /** sea, cirrus, moon, then the three crystals */
  async load(urls: string[]): Promise<void> {
    const pics = await Promise.all(
      urls.map(async (src) => {
        const im = new Image();
        im.src = src;
        await im.decode();
        return im;
      }),
    );
    if (this.dead) return;
    const gl = this.gl;
    this.textures = pics.map((im) => {
      const tex = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
      gl.generateMipmap(gl.TEXTURE_2D);
      this.wrap(gl.MIRRORED_REPEAT, gl.LINEAR_MIPMAP_LINEAR);
      return tex;
    });
    this.raf = requestAnimationFrame(this.frame);
  }

  resize(w: number, h: number) {
    const c = this.gl.canvas as HTMLCanvasElement;
    if (c.width === w && c.height === h) return;
    c.width = w;
    c.height = h;
  }

  private now() {
    return (performance.now() - this.t0) / 1000;
  }

  /** The pointer is here now (0..1, y up). Colour follows the way it is moving. */
  brush(x: number, y: number) {
    const dx = x - this.to[0];
    const dy = y - this.to[1];
    const len = Math.hypot(dx, dy);
    if (len > 0.0005) {
      this.hue += len * 0.55;
      this.press = Math.min(1, this.press + len * 14);
    }
    this.to = [x, y];
  }

  /** Put the brush down somewhere new without dragging a line to it. */
  lift(x: number, y: number) {
    this.from = [x, y];
    this.to = [x, y];
  }

  /** A ring of colour spreading outward, like a bell seen instead of heard. */
  ring(x: number, y: number) {
    this.rings.set([x, y, this.now()], (this.ringN++ % 4) * 3);
  }

  star(x: number, y: number) {
    this.fall = new Float32Array([x, y, this.now(), x > 0.5 ? -1 : 1]);
  }

  private frame = () => {
    if (this.dead) return;
    const gl = this.gl;
    const t = this.now();
    const dt = Math.min(0.05, t - this.last);
    this.last = t;
    const [a, b] = this.fields;

    gl.useProgram(this.dye);
    gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb);
    gl.viewport(0, 0, DW, DH);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, a.tex);
    gl.uniform1i(this.u(this.dye, "prev"), 0);
    gl.uniform4f(this.u(this.dye, "pen"), this.from[0], this.from[1], this.to[0], this.to[1]);
    gl.uniform4f(this.u(this.dye, "pull"), this.hue % 4, 0, this.size, this.press);
    gl.uniform1f(this.u(this.dye, "t"), t);
    gl.uniform1f(this.u(this.dye, "dt"), dt);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.fields = [b, a];
    this.from = [...this.to];
    this.press *= Math.exp(-dt * 9);

    this.state.lit = this.state.lit.map((l) => l * Math.exp(-dt * 0.9)) as SkyState["lit"];

    gl.useProgram(this.pic);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
    ["sea", "cirrus", "moonT", "g1", "g2", "g3"].forEach((name, i) => {
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, this.textures[i]);
      gl.uniform1i(this.u(this.pic, name), i);
    });
    gl.activeTexture(gl.TEXTURE6);
    gl.bindTexture(gl.TEXTURE_2D, b.tex);
    gl.uniform1i(this.u(this.pic, "dye"), 6);
    gl.uniform2f(this.u(this.pic, "moon"), this.state.moon[0], this.state.moon[1]);
    gl.uniform1f(this.u(this.pic, "t"), t);
    gl.uniform3fv(this.u(this.pic, "ring[0]"), this.rings);
    gl.uniform4fv(this.u(this.pic, "fall"), this.fall);
    gl.uniform3f(this.u(this.pic, "lit"), ...this.state.lit);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    this.raf = requestAnimationFrame(this.frame);
  };

  dispose() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    const gl = this.gl;
    this.textures.forEach((x) => gl.deleteTexture(x));
    this.fields.forEach((f) => {
      gl.deleteTexture(f.tex);
      gl.deleteFramebuffer(f.fb);
    });
    gl.deleteProgram(this.dye);
    gl.deleteProgram(this.pic);
  }
}
