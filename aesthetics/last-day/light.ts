import { COMMON, focal, Plates, toPage, toRoom } from "@/lib/plates";
import { CLASS, HALL, TOP, type Place } from "./places";

/** The sun, the dust in it, and everything made of paper that anybody throws. */

const SUN = `
uniform vec4 gap[6]; uniform vec2 wall[6]; uniform int n; uniform vec3 sd;
uniform float shaft;
// how much sun gets to a point, looking back up the light to the window it came through
float lit(vec3 p){
  float s=0.;
  for(int i=0;i<n;i++){
    float x=wall[i].x<.5?p.x:p.y, d=wall[i].x<.5?sd.x:sd.y, k=(x-wall[i].y)/d; if(k<0.) continue;
    vec3 o=p-sd*k; float a=wall[i].x<.5?o.y:o.x; vec4 g=gap[i];
    float w=smoothstep(g.x-.03,g.x+.05,a)*smoothstep(g.y+.03,g.y-.05,a)*smoothstep(g.z-.03,g.z+.05,o.z)*smoothstep(g.w+.03,g.w-.05,o.z);
    if(w>0.){ // leaves outside, moving
      vec2 l=vec2(a*2.1+sin(t*.31+a)*.10+t*.012,o.z*2.4+sin(t*.43+a*2.)*.08);
      float g=shaft>.5?2.3*pow(smoothstep(.20,.80,vn(vec2(o.z*4.6+3.,a*.22+t*.035))*.7+vn(vec2(o.z*11.,a*.3-t*.05))*.3),2.2):mix(1.,smoothstep(.30,.56,vn(l*1.5)*.6+vn(l*3.6+t*.05)*.4),.62); s=max(s,w*g);
    }
  }
  return s;
}`;

const BEAM = `in vec2 q; out vec4 o; uniform sampler2D dep; ${COMMON}${SUN}
void main(){
  vec3 r=ray(q); float d=min(texture(dep,q).r,14.), j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))), s=0.;
  const float N=30.;
  for(float i=0.;i<N;i++){ float k=(i+j)/N; k*=k; float z=k*d; vec3 p=eye+r*z; s+=lit(p)*(.70+.6*vn(p.xz*1.7+vec2(t*.05,p.y)))*(2.*sqrt(k))*d/N; }
  float ph=.42+1.5*pow(max(dot(normalize(r),-sd),0.),3.);
  o=vec4(1.-exp(-s*ph*.34));
}`;

const ROOM = `in vec2 q; out vec4 o; uniform sampler2D a0,b0,a1,b1,dep,beam; uniform vec2 mx; uniform vec3 mixr; uniform vec4 cols[5]; uniform float opn[5]; uniform float cloud; ${COMMON}${SUN}
void main(){
  vec3 day=texture(a0,q).rgb, sun=texture(b0,q).rgb; float x=q.x*1600., y=q.y*900., m=0.;
  for(int i=0;i<5;i++) m=max(m,opn[i]*smoothstep(cols[i].x-1.5,cols[i].x+1.5,x)*smoothstep(cols[i].y+1.5,cols[i].y-1.5,x)*smoothstep(cols[i].z-2.,cols[i].z+1.,y+(x-cols[i].x)*-.245*step(x,cols[i].x+170.))*smoothstep(cols[i].w+46.,cols[i].w+4.,y));
  if(m>0.){ day=mix(day,texture(a1,q).rgb,m); sun=mix(sun,texture(b1,q).rgb,m); }
  day*=day*mx.x; sun*=sun*mx.y;
  float z=texture(dep,q).r; vec3 p=eye+ray(q)*z; float l=mix(lit(p),.72,m);
  vec3 c=day*mixr.x*(.72+.28*cloud)+sun*mixr.y*mix(1.,.55+.62*l,step(.01,l))*(.35+.65*cloud);
  vec2 bq=vec2(q.x,1.-q.y), e=vec2(1.6/640.,1.6/360.); float bm=0.; for(int i=0;i<9;i++) bm+=texture(beam,bq+e*vec2(float(i%3)-1.,float(i/3)-1.)).r; float b=bm/9.*mixr.z*(.25+.75*cloud);
  c=c*(1.-b*.25)+vec3(1.,.52,.17)*b*1.25;
  c=film(c); c=mix(c,c*c*(3.-2.*c),.22);
  c*=1.-.34*pow(length((q-.5)*vec2(1.05,.95))*1.25,3.);
  o=vec4(c+(h21(gl_FragCoord.xy+fract(t))-.5)/200.,1.);
}`;

const PAPER_V = `#version 300 es
layout(location=0) in vec3 v; uniform mat3 m; uniform vec3 at; uniform vec3 eye; uniform mat3 rot; uniform float foc; out vec3 w; out float away;
void main(){ w=at+m*v; vec3 c=transpose(rot)*(w-eye); away=-c.z; gl_Position=vec4(c.x*foc/800.,c.y*foc/450.,(away-.3)*.98,away); }`;
const PAPER = `in vec3 w; in float away; out vec4 o; uniform sampler2D dep; uniform float cloud, amb; uniform vec2 px; ${COMMON}${SUN}
void main(){
  vec2 s=gl_FragCoord.xy/px; s.y=1.-s.y; if(away>texture(dep,s).r+.10) discard;
  vec3 n=normalize(cross(dFdx(w),dFdy(w))); float l=lit(w)*cloud, f=abs(dot(n,sd));
  n*=sign(dot(n,eye-w)); float g=dot(n,sd);
  // sky-warm on the side facing the windows, floor-orange underneath, and lit through when the sun is behind
  vec3 c=mix(vec3(.20,.115,.065),vec3(.66,.42,.22),smoothstep(-.7,.8,g))*(.85+.3*n.z)*amb+vec3(.10,.045,.015)*max(-n.z,0.);
  c+=mix(vec3(1.5,.62,.18),vec3(2.1,1.2,.52),step(0.,g))*l*(.30+.9*f)*(g>0.?1.:.6);
  o=vec4(film(c),1.);
}`;

const DUST_V = `#version 300 es
uniform vec4 box; ${COMMON}${SUN} uniform sampler2D dep; uniform float cloud; out float a;
void main(){
  float i=float(gl_VertexID); vec3 r=vec3(h21(vec2(i,1.3)),h21(vec2(i,7.7)),h21(vec2(i,3.1)));
  vec3 p=vec3(mix(box.x,box.y,fract(r.x+t*.003*(r.z-.4)))+.07*sin(t*.23+r.y*40.),mix(box.z,box.w,r.y*r.y)+.06*sin(t*.19+r.x*50.),.15+2.6*fract(r.z-t*.0035*(.3+r.x))+.05*sin(t*.31+r.x*30.));
  vec3 c=transpose(rot)*(p-eye); float z=-c.z; vec2 s=vec2(c.x*foc/800.,c.y*foc/450.)/max(z,.01);
  vec2 u=vec2(s.x*.5+.5,.5-s.y*.5); a=z>.35&&z<textureLod(dep,u,0.).r?lit(p)*cloud*(.35+.65*abs(sin(t*(.5+r.x)+r.y*60.))):0.;
  gl_Position=vec4(s,0.,1.); gl_PointSize=clamp(9./z,1.6,9.); if(a<.02) gl_Position=vec4(9.);
}`;
const DUST = `in float a; out vec4 o; void main(){ float d=length(gl_PointCoord-.5); o=vec4(vec3(1.,.74,.42)*a*smoothstep(.5,.05,d)*.75,0.); }`;

/** A dart: nose forward along y. */
const DART = new Float32Array([0, 0.17, 0, 0.09, -0.12, 0.024, 0.006, -0.12, 0.02, 0, 0.17, 0, 0.006, -0.12, 0.02, 0, -0.12, -0.046, 0, 0.17, 0, -0.006, -0.12, 0.02, -0.09, -0.12, 0.024, 0, 0.17, 0, 0, -0.12, -0.046, -0.006, -0.12, 0.02]);

interface Dart {
  /** where it will settle, and how long it wanders first */
  aim?: [number, number, number, number];
  /** thrown at something: the line it holds until it gets there, `u` of the way along */
  shot?: { from: [number, number, number]; to: [number, number, number]; u: number; secs: number };
  p: [number, number, number];
  v: [number, number, number];
  roll: number;
  seed: number;
  down: boolean;
  yaw: number;
}

export class Light extends Plates {
  place = 0;
  open = [0, 0, 0, 0, 0];
  readonly want = [0, 0, 0, 0, 0];
  onReady: () => void = () => {};
  onLand: () => void = () => {};
  private darts: [Dart[], Dart[]] = [[], []];
  private raf = 0;
  private t0 = performance.now();
  private last = 0;
  private tex: (WebGLTexture | null)[][] = [[], []];
  private away: (((x: number, y: number) => number) | null)[] = [null, null];
  private half: { tex: WebGLTexture; fb: WebGLFramebuffer };
  private progs;
  private vao: WebGLVertexArrayObject;
  private none: WebGLVertexArrayObject;

  constructor(host: HTMLElement, urls: { day: string[]; sun: string[]; depth: string[] }) {
    super(host, 2560, 1440);
    const gl = this.gl;
    this.progs = { beam: this.program(BEAM), room: this.program(ROOM), paper: this.program(PAPER, PAPER_V), dust: this.program(DUST, DUST_V) };
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 640, 360, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    this.half = { tex, fb };
    this.none = gl.createVertexArray();
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, DART, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    void this.load(urls);
  }

  private async load(u: { day: string[]; sun: string[]; depth: string[] }) {
    const room = async (i: number, sheets: string[]) => {
      const [d, ...rest] = await Promise.all([this.depth(u.depth[i]), ...sheets.map((s) => this.layer(s))]);
      this.away[i] = d.at;
      this.tex[i] = [...rest, d.tex];
    };
    try {
      await room(0, [u.day[0], u.sun[0]]);
      if (this.dead) return;
      this.onReady();
      this.frame();
      await room(1, [u.day[1], u.sun[1], u.day[2], u.sun[2]]);
    } catch {
      // the still picture underneath stays up
    }
  }

  get here(): Place {
    return this.place ? HALL : CLASS;
  }

  /** Throw one from your own hand at whatever is under that point of the page. */
  throwAt(x: number, y: number) {
    const v = this.here.view;
    const far = this.away[this.place]?.(x, y) ?? 5;
    const from = toRoom(v, 1080, 1010, 0.62);
    // stop just short of what's there, so the plane isn't inside it
    const to = toRoom(v, x, y, Math.max(0.7, Math.min(far, 9) - 0.12));
    const len = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const secs = 0.18 + len / 6;
    const d = this.send(from, [(to[0] - from[0]) / secs, (to[1] - from[1]) / secs, (to[2] - from[2]) / secs]);
    d.shot = { from, to, u: 0, secs };
    d.roll *= 0.25;
  }

  /** One from somewhere behind you. */
  gust() {
    const [x0, x1, , y1] = this.here.room;
    const hall = this.place === 1;
    const x = x0 + 0.5 + Math.random() * (x1 - x0 - 1);
    // most of them find somewhere you can see to come down
    const { tops } = this.here;
    const desk = tops[Math.floor(Math.random() * tops.length)];
    const spot = (n: number) => (Math.random() - 0.5) * n;
    const aim: Dart["aim"] = Math.random() < 0.3 ? undefined : desk ? [desk[0] + spot(0.4), desk[1] + spot(0.25), TOP, 1 + Math.random()] : [(x0 + x1) / 2 + spot(1.6), 2.6 + Math.random() * 4.5, 0, 0.8 + Math.random() * 0.7];
    this.send([x, hall ? 0.6 : -2.4, 1.7 + Math.random() * 0.6], [(Math.random() - 0.5) * (hall ? 0.3 : 1.4), 2.6 + Math.random() * 1.4 + (hall ? y1 * 0.06 : 0), 0.35 + Math.random() * 0.6], aim);
  }

  private send(p: [number, number, number], v: [number, number, number], aim?: Dart["aim"]) {
    const list = this.darts[this.place];
    if (list.length >= 48) list.shift();
    const d: Dart = { aim, p: [...p], v, roll: (Math.random() - 0.5) * 1.1, seed: Math.random() * 9, down: false, yaw: 0 };
    list.push(d);
    return d;
  }

  /** The landed plane under a point, if there is one. Picks it up. */
  pick(x: number, y: number): number | null {
    const list = this.darts[this.place];
    let best = -1;
    let near = 1;
    list.forEach((d, i) => {
      if (!d.down) return;
      const [sx, sy, z] = toPage(this.here.view, d.p);
      const k = Math.hypot(sx - x, sy - y) / Math.max(15, (focal(this.here.view) * 0.15) / z);
      if (z > 0 && k < near) {
        near = k;
        best = i;
      }
    });
    if (best < 0) return null;
    return list.splice(best, 1)[0].seed;
  }

  private fly(d: Dart, dt: number, t: number) {
    const v = d.v;
    const shot = d.shot;
    if (shot) {
      shot.u = Math.min(1, shot.u + dt / shot.secs);
      for (let i = 0; i < 3; i++) d.p[i] = shot.from[i] + (shot.to[i] - shot.from[i]) * shot.u;
      d.yaw = Math.atan2(-v[0], v[1]);
      if (shot.u < 1) return;
      // it has hit: most of the speed goes, and then it falls like any other
      d.shot = undefined;
      [v[0], v[1], v[2]] = [v[0] * -0.08, v[1] * -0.08, 0];
      return;
    }
    const [x0, x1, y0, y1] = this.here.room;
    const speed = Math.hypot(v[0], v[1], v[2]);
    // it falls, less while it's quick
    v[2] -= dt * (1.5 - Math.min(1.24, speed * 0.36));
    const drag = 1 - dt * 0.15;
    const a = d.roll * dt * 0.5;
    [v[0], v[1], v[2]] = [(v[0] * Math.cos(a) - v[1] * Math.sin(a)) * drag, (v[0] * Math.sin(a) + v[1] * Math.cos(a)) * drag, (v[2] + Math.sin(t * 2 + d.seed) * dt * 0.25) * drag];
    if (d.aim && (d.aim[3] -= dt) < 0) {
      const to = [0, 1, 2].map((i) => (d.aim?.[i] ?? 0) - d.p[i]);
      const far = Math.hypot(to[0], to[1], to[2]) || 1;
      for (let i = 0; i < 3; i++) v[i] += ((to[i] / far) * 1.9 - v[i]) * Math.min(1, dt * 2.6);
    }
    for (let i = 0; i < 3; i++) d.p[i] += v[i] * dt;
    if (d.p[0] < x0 || d.p[0] > x1) v[0] *= -0.2;
    if (d.p[1] > y1 || d.p[1] < y0) v[1] *= -0.2;
    d.p[0] = Math.min(x1, Math.max(x0, d.p[0]));
    d.p[1] = Math.min(y1, Math.max(y0, d.p[1]));
    if (d.p[2] > 2.85) v[2] = Math.min(v[2], -0.1);
    const over = v[2] < 0 && d.p[2] > TOP - 0.12 && this.here.tops.some(([x, y]) => Math.abs(d.p[0] - x) < 0.36 && Math.abs(d.p[1] - y) < 0.28);
    const floor = (over ? TOP : 0) + 0.045;
    d.yaw = Math.atan2(-v[0], v[1]);
    if (d.p[2] <= floor) {
      d.p[2] = floor;
      d.down = true;
      this.onLand();
    }
  }

  private set(p: { p: WebGLProgram; u: (n: string) => WebGLUniformLocation | null }, t: number) {
    const gl = this.gl;
    const h = this.here;
    gl.useProgram(p.p);
    this.look(p.u, h.view, t);
    gl.uniform3f(p.u("sd"), ...h.sun);
    gl.uniform1i(p.u("n"), h.gaps.length);
    gl.uniform4fv(p.u("gap"), h.gaps.flatMap((g) => g.slice(2)));
    gl.uniform2fv(p.u("wall"), h.gaps.flatMap((g) => g.slice(0, 2)));
    gl.uniform1i(p.u("dep"), 4);
    // a cloud goes over now and then
    gl.uniform1f(p.u("cloud"), 0.80 + 0.20 * Math.sin(t * 0.17) - 0.22 * Math.max(0, Math.sin(t * 0.061 + 4)) ** 4);
  }

  private frame = () => {
    if (this.dead) return;
    this.raf = requestAnimationFrame(this.frame);
    const gl = this.gl;
    const tex = this.tex[this.place];
    if (!tex.length || gl.isContextLost()) return;
    const t = (performance.now() - this.t0) / 1000;
    const dt = Math.min(0.05, t - this.last);
    this.last = t;
    const { beam, room, paper, dust } = this.progs;
    this.bind(4, tex[tex.length - 1]);
    gl.bindVertexArray(this.none);
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.half.fb);
    gl.viewport(0, 0, 640, 360);
    this.set(beam, t);
    gl.uniform1f(beam.u("shaft"), 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const { width: w, height: h } = this.canvas;
    gl.viewport(0, 0, w, h);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    this.set(room, t);
    this.bind(0, tex[0]);
    this.bind(1, tex[1]);
    this.bind(2, this.place ? tex[2] : tex[0]);
    this.bind(3, this.place ? tex[3] : tex[1]);
    this.bind(5, this.half.tex);
    ["a0", "b0", "a1", "b1"].forEach((k, i) => gl.uniform1i(room.u(k), i));
    gl.uniform1i(room.u("beam"), 5);
    gl.uniform2f(room.u("mx"), ...this.here.max);
    gl.uniform3f(room.u("mixr"), ...this.here.mix);
    this.open = this.open.map((o, i) => o + (this.want[i] - o) * Math.min(1, dt * 16));
    gl.uniform4fv(room.u("cols"), COLS.flat());
    gl.uniform1fv(room.u("opn"), this.open.map((o) => (this.place ? o : 0)));
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    this.set(dust, t);
    gl.uniform4f(dust.u("box"), this.here.room[0], this.here.room[1], this.here.view.eye[1] + 0.4, Math.min(8, this.here.room[3]));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.drawArrays(gl.POINTS, 0, 900);
    gl.disable(gl.BLEND);

    this.set(paper, t);
    gl.uniform1f(paper.u("amb"), this.place ? 3.2 : 1.3);
    gl.uniform2f(paper.u("px"), w, h);
    gl.enable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.vao);
    for (const d of this.darts[this.place]) {
      if (!d.down) this.fly(d, dt, t);
      const pitch = d.down ? 0 : Math.atan2(d.v[2], Math.hypot(d.v[0], d.v[1]));
      const roll = d.down ? 0.42 * Math.sign(d.roll) : -d.roll * 0.7 + Math.sin(t * 5 + d.seed) * 0.1;
      const [cy, sy, cp, sp, cr, sr] = [Math.cos(d.yaw), Math.sin(d.yaw), Math.cos(pitch), Math.sin(pitch), Math.cos(roll), Math.sin(roll)];
      // yaw about up, then pitch, then roll about the nose
      const f = [-sy * cp, cy * cp, sp];
      const r0 = [cy, sy, 0];
      const u0 = [r0[1] * f[2] - r0[2] * f[1], r0[2] * f[0] - r0[0] * f[2], r0[0] * f[1] - r0[1] * f[0]];
      const r = r0.map((k, i) => k * cr - u0[i] * sr);
      const u = u0.map((k, i) => k * cr + r0[i] * sr);
      gl.uniformMatrix3fv(paper.u("m"), false, [...r, ...f, ...u]);
      gl.uniform3f(paper.u("at"), d.p[0], d.p[1], d.p[2]);
      gl.drawArrays(gl.TRIANGLES, 0, 12);
    }
  };

  override dispose() {
    cancelAnimationFrame(this.raf);
    super.dispose();
  }
}

/** left, right, top at the left edge, floor */
const COLS = [[279, 516, 229, 800], [516, 636, 286, 712], [636, 709, 316, 655], [709, 779, 334, 602], [779, 825, 350, 568]];
