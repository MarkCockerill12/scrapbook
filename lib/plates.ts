/**
 * A picture rendered once per light, put back together live. Each layer is stored as
 * sqrt(light / max), so adding them up in the shader is the same as switching lamps on.
 */

export interface View {
  eye: number[];
  /** camera axes as columns, listed row by row */
  rot: number[][];
  vfov: number;
}

/** Pixels per metre at one metre, on the 1600x900 page. */
export const focal = (v: View) => 450 / Math.tan((v.vfov * Math.PI) / 360);

/** Where a point of the room lands on the page, and how far away it is. */
export function toPage(v: View, p: number[]): [number, number, number] {
  const d = [p[0] - v.eye[0], p[1] - v.eye[1], p[2] - v.eye[2]];
  const at = (c: number) => v.rot[0][c] * d[0] + v.rot[1][c] * d[1] + v.rot[2][c] * d[2];
  const away = -at(2);
  const f = focal(v);
  return [800 + (at(0) / away) * f, 450 - (at(1) / away) * f, away];
}

export function toRoom(v: View, x: number, y: number, away: number): [number, number, number] {
  const f = focal(v);
  const a = [((x - 800) / f) * away, ((450 - y) / f) * away, -away];
  const at = (r: number) => v.eye[r] + v.rot[r][0] * a[0] + v.rot[r][1] * a[1] + v.rot[r][2] * a[2];
  return [at(0), at(1), at(2)];
}

/** Shared by the shaders: the film curve, a cheap noise, and page position to room position. */
export const COMMON = `
uniform vec3 eye; uniform mat3 rot; uniform float foc; uniform float t;
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return vn(p)*.55+vn(p*2.1+7.)*.28+vn(p*4.3+3.)*.17; }
vec3 ray(vec2 q){ return rot*vec3((q.x-.5)*1600./foc,(.5-q.y)*900./foc,-1.); }
vec3 film(vec3 c){
  c=max(c,0.); float m=max(c.r,max(c.g,c.b)), s=.72, n=m>s?s+(1.-s)*(1.-exp(-(m-s)/(1.-s)*.62)):m;
  vec3 d=c*(m>1e-5?n/m:1.); d+=(n-d)*(1.-1./(1.+.16*max(m-1.,0.)));
  return mix(d*12.92,1.055*pow(max(d,1e-6),vec3(1./2.4))-.055,step(.0031308,d));
}`;

const VERT = `#version 300 es
out vec2 q; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); q=vec2(p.x,1.-p.y); gl_Position=vec4(p*2.-1.,0.,1.); }`;

export class Plates {
  readonly gl: WebGL2RenderingContext;
  dead = false;
  readonly canvas = document.createElement("canvas");
  constructor(host: HTMLElement, width = 1920, height = 1080) {
    // its own canvas every time: a lost context never comes back to the same one
    const canvas = this.canvas;
    canvas.width = width;
    canvas.height = height;
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "high-performance" });
    if (!gl) throw new Error("no webgl2");
    this.gl = gl;
    host.appendChild(canvas);
  }

  program(frag: string, vert = VERT) {
    const gl = this.gl;
    const p = gl.createProgram();
    for (const [kind, text] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, `#version 300 es\nprecision highp float;\n${frag}`]] as const) {
      const s = gl.createShader(kind);
      if (!s) continue;
      gl.shaderSource(s, text);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? "shader");
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    const seen = new Map<string, WebGLUniformLocation | null>();
    const u = (name: string) => {
      if (!seen.has(name)) seen.set(name, gl.getUniformLocation(p, name));
      return seen.get(name) ?? null;
    };
    return { p, u };
  }

  private bitmap = async (url: string) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(url);
    return createImageBitmap(await res.blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
  };

  private finish(tex: WebGLTexture) {
    const gl = this.gl;
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    return tex;
  }

  async layer(url: string): Promise<WebGLTexture> {
    const gl = this.gl;
    const im = await this.bitmap(url);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
    im.close();
    return this.finish(tex);
  }

  /** Metres to every part of the picture, for the shader and for the page. */
  async depth(url: string) {
    const gl = this.gl;
    const im = await this.bitmap(url);
    const c = new OffscreenCanvas(im.width, im.height).getContext("2d", { willReadFrequently: true });
    if (!c) throw new Error("no 2d");
    c.drawImage(im, 0, 0);
    const { width: w, height: h } = im;
    const px = c.getImageData(0, 0, w, h).data;
    const m = new Float32Array(w * h);
    for (let i = 0; i < m.length; i++) m[i] = ((px[i * 4] * 256 + px[i * 4 + 1]) / 65535) * 16;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, w, h, 0, gl.RED, gl.FLOAT, m);
    const at = (x: number, y: number) => m[Math.min(h - 1, Math.max(0, Math.floor((y / 900) * h))) * w + Math.min(w - 1, Math.max(0, Math.floor((x / 1600) * w)))];
    return { tex: this.finish(tex), at };
  }

  bind(unit: number, tex: WebGLTexture | null) {
    this.gl.activeTexture(this.gl.TEXTURE0 + unit);
    this.gl.bindTexture(this.gl.TEXTURE_2D, tex);
  }

  look(u: (n: string) => WebGLUniformLocation | null, v: View, t: number) {
    const gl = this.gl;
    gl.uniform3f(u("eye"), v.eye[0], v.eye[1], v.eye[2]);
    const r = v.rot;
    gl.uniformMatrix3fv(u("rot"), false, [r[0][0], r[1][0], r[2][0], r[0][1], r[1][1], r[2][1], r[0][2], r[1][2], r[2][2]]);
    gl.uniform1f(u("foc"), focal(v));
    gl.uniform1f(u("t"), t);
  }

  dispose() {
    this.dead = true;
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
    this.canvas.remove();
  }
}
