import { COMMON, Plates } from "@/lib/plates";
import { MAX, MARK, VIEW } from "./place";

/**
 * The room after dark. Seven pictures, one for each thing that gives off light, added up
 * live: so the televisions colour the carpet, and the projector really is projecting.
 */

export const LAMPS = ["night", "proj", "tv1", "tv2", "lava", "fairy", "hand"] as const;
export type Lamp = (typeof LAMPS)[number];
export type RGB = [number, number, number];

const FRAG = `in vec2 q; out vec4 o;
uniform sampler2D a[7]; uniform sampler2D b[6]; uniform sampler2D dep; uniform vec3 w[7];
uniform float disc, old, turn, flash, car, breath, wob, spin; uniform vec4 lava; ${COMMON}
const vec3 PJ=vec3(.10,.62,.165);
float star(vec2 p,float r){ const vec2 k1=vec2(.809017,-.587785),k2=vec2(-.809017,-.587785); p.x=abs(p.x); p-=2.*max(dot(k1,p),0.)*k1; p-=2.*max(dot(k2,p),0.)*k2; p.x=abs(p.x); p.y-=r; vec2 ba=.45*vec2(-k1.y,k1.x)-vec2(0,1); float h=clamp(dot(p,ba)/dot(ba,ba),0.,r); return length(p-ba*h)*sign(p.y*ba.x-p.x*ba.y); }
mat2 R(float x){ float c=cos(x),s=sin(x); return mat2(c,-s,s,c); }
vec3 face(vec3 d){ vec3 m=abs(d); return m.z>=m.x&&m.z>=m.y?vec3(d.xy/m.z,d.z>0.?1.:2.):m.x>=m.y?vec3(d.yz/m.x,d.x>0.?3.:4.):vec3(d.xz/m.y,d.y>0.?5.:6.); }
vec3 pal(float k){ return k<.34?vec3(1.,.16,.30):k<.56?vec3(1.,.40,.10):k<.72?vec3(.16,.42,1.):k<.86?vec3(.62,.20,1.):vec3(.10,.95,.75); }
vec3 stars(vec3 d){
  vec3 c=vec3(.012,.010,.03);
  for(int l=0;l<3;l++){ vec3 e=d; e.xy*=R(spin*(1.+float(l)*.35)+float(l)*2.1); e.xz*=R(.5+float(l)); vec3 f=face(e); vec2 g=f.xy*(float(l)*1.6+3.1)+f.z*17.; vec2 i=floor(g); vec2 u=fract(g)-.5; float k=h21(i+float(l)*9.); if(k<.24) continue;
    vec2 j=(vec2(h21(i+3.1),h21(i+8.7))-.5)*.44; float r=mix(.10,.30,h21(i+5.5)*h21(i+1.7)); c+=pal(h21(i+2.2))*smoothstep(.035,-.02,star((u-j)*R(k*9.),r))*(1.5-.3*float(l)); }
  vec3 f=face(d); vec2 g=f.xy*13.+spin*.6; vec2 i=floor(g); c+=pal(h21(i+.7))*smoothstep(.12,.02,length(fract(g)-.5-(h21(i)-.5)*.6))*step(.62,h21(i+4.))*.9; return c; }
vec3 rug(vec2 p){ vec3 c=vec3(.03,.02,.06); for(int l=0;l<2;l++){ vec2 g=(p+float(l)*vec2(3.3,1.7))*R(float(l)*.8+spin*.12)*(float(l)*2.2+4.0); vec2 i=floor(g),u=fract(g)-.5; float k=h21(i+float(l)*5.); if(k<.34) continue; vec2 j=(vec2(h21(i+3.1),h21(i+8.7))-.5)*.4; c+=(k<.80?vec3(1.,.13,.10):pal(h21(i+2.2)))*smoothstep(.05,-.05,star((u-j)*R(k*9.),mix(.16,.34,h21(i+5.5))))*1.5; } return c; }
float fish(vec2 p,float s){ p/=s; p.y+=.10*sin(p.x*3.-t*4.); float e=length(p*vec2(1.,2.1))-1.; vec2 u=p-vec2(-1.28,0.); float tl=max(abs(u.y)-.55*(-u.x+.32),abs(u.x)-.34); return min(e,tl)*s; }
vec3 sea(vec3 d){
  vec2 p=d.xy/(abs(d.z)*.75+.42)*2.3; float s=t*.5, c=0.; vec2 i=p*2.6; for(int n=0;n<4;n++){ float k=s*(1.-.3/float(n+1)); i=p*2.6+vec2(cos(k-i.x)+sin(k+i.y),sin(k-i.y)+cos(k+i.x)); c+=1./length(p*2.6/vec2(sin(i.x+k)*5.+.001,cos(i.y+k)*5.+.001)); }
  c=pow(clamp(1.17-pow(c/4.,1.35),0.,1.6),5.); vec3 r=vec3(.012,.10,.20)+vec3(.10,.72,.95)*c*1.15;
  // something enormous, and some things that aren't
  vec2 z=p-vec2(mod(t*.16,9.)-4.5,.25*sin(t*.11)); r*=mix(.10,1.,smoothstep(-.03,.10,fish(z,.85)));
  for(int n=0;n<7;n++){ float k=float(n); vec2 v=p-vec2(mod(t*(.24+.05*k)+k*1.9,7.)-3.5,sin(k*2.4)*1.5+.15*sin(t*.5+k)); r+=mix(vec3(1.,.42,.12),vec3(1.,.8,.3),fract(k*.37))*smoothstep(.02,-.02,fish(v,.10+.03*fract(k*.7)))*1.3; }
  return r; }
vec3 space(vec3 d){
  vec3 e=d; e.xy*=R(spin*.6); vec2 p=e.xy/(abs(e.z)*.7+.5)*1.6; float n=fbm(p*1.5+fbm(p*2.+t*.02)*1.6), m=fbm(p*2.6-4.);
  vec3 c=vec3(.05,.02,.16)+vec3(.75,.10,.62)*pow(n,2.6)*2.4+vec3(.10,.26,1.)*pow(m,3.)*2.4+vec3(1.,.42,.16)*pow(max(n*m*2.2-.35,0.),2.)*2.;
  vec2 g=p*13.; vec2 i=floor(g); c+=vec3(1.,.9,.8)*smoothstep(.16,.02,length(fract(g)-.5-(h21(i)-.5)*.5))*step(.66,h21(i+2.))*1.6;
  vec2 u=(d.xy/(abs(d.z)*.7+.5)*1.6-vec2(-.30,.62))*R(-.4); float r=length(u), k=length(u*vec2(1.,3.4)); vec3 ring=vec3(1.,.72,.40)*smoothstep(.52,.55,k)*smoothstep(.90,.86,k)*(.55+.45*sin(k*70.));
  if(d.z>0.){ if(r<.42) c=mix(vec3(1.7,.62,.12),vec3(.22,.03,.20),smoothstep(-.34,.42,u.x-u.y))*(.85+.28*sin(u.y*30.+.5*sin(u.x*5.))+.16*sin(u.y*71.)); if(r>.42||u.y<0.) c+=ring*1.3; }
  float sh=fract(t*.07)*8.; vec2 z=(p-vec2(1.8-sh*1.4,1.2-sh*.6))*R(-.40); c+=vec3(1.)*smoothstep(.03,.0,abs(z.y))*smoothstep(0.,.05,z.x)*smoothstep(.7,.0,z.x)*step(sh,2.4); return c; }
vec3 lights(vec3 d){
  float x=atan(d.x,d.y), y=d.z; float n=fbm(vec2(x*2.2+t*.05,t*.06)), c=0.; vec3 r=vec3(.010,.022,.05);
  for(int k=0;k<3;k++){ float f=float(k), h=.22+.20*f+.34*(fbm(vec2(x*1.4+f*4.+t*.035,f*9.+t*.03))-.4), g=y-h; float v=smoothstep(-.03,.05,g)*exp(-max(g,0.)*4.2)*(.35+.9*vn(vec2(x*22.+f*8.,t*.25))); r+=mix(vec3(.08,1.,.50),vec3(.72,.16,1.),smoothstep(.02,.42,g+n*.1))*v*1.15; }
  vec2 g=vec2(x*9.,y*9.-t*.12); vec2 i=floor(g); r+=vec3(.75,.9,1.)*smoothstep(.12,.02,length(fract(g)-.5-(h21(i)-.5)*.6))*step(.70,h21(i+6.))*.8; return r; }
vec3 show(float k,vec3 d){ return k<.5?vec3(0.):k<1.5?stars(d):k<2.5?space(d):k<3.5?sea(d):lights(d); }
vec2 warp(vec2 p){ // a cat breathing, a bear being nudged
  vec2 c=(p-vec2(330.,700.))/vec2(210.,120.); p.y+=breath*3.4*exp(-dot(c,c)*1.3); float k=smoothstep(640.,470.,p.y)*smoothstep(150.,190.,p.x)*smoothstep(430.,390.,p.x); p.x+=wob*26.*k; return p; }
vec4 toy(int i,vec2 u){ return i==0?texture(b[0],u):i==1?texture(b[1],u):i==2?texture(b[2],u):i==3?texture(b[3],u):i==4?texture(b[4],u):texture(b[5],u); }
void main(){
  vec2 s=q*vec2(1600.,900.); vec3 r=ray(q); float z=texture(dep,q).r; vec3 p=eye+r*z; vec2 uq=q; vec3 wet=vec3(0.);
  if(p.y>2.62){ // the window, and the weather on it
    vec3 g=eye+r*((2.47-eye.y)/r.y); vec2 v=g.xz*vec2(15.,9.); float col=floor(v.x); v.y+=t*(.10+.25*h21(vec2(col,1.)))+h21(vec2(col,3.))*9.; vec2 i=vec2(col,floor(v.y)), f=vec2(fract(v.x),fract(v.y))-.5; f.x+=(h21(i)-.5)*.5+.06*sin(v.y*9.); float d=length(f*vec2(1.,1.5)), dr=smoothstep(.20,.10,d)*step(.35,h21(i+7.)), tr=smoothstep(.10,.03,abs(f.x))*smoothstep(-.1,.5,f.y)*.5*step(.35,h21(i+7.));
    vec2 m=g.xz*vec2(46.,46.), mi=floor(m), mf=fract(m)-.5-(vec2(h21(mi),h21(mi+5.))-.5)*.6; float md=smoothstep(.22,.08,length(mf))*step(.55,h21(mi+9.)); uq+=f*dr*vec2(.030,-.05)+mf*md*.012+vec2(0.,tr*.006); wet=vec3(.30,.34,.62)*(dr*.09+md*.022+tr*.04)+vec3(1.,.55,.2)*smoothstep(.1,.0,length(f-vec2(-.05,.07)))*dr*.10;
  }
  vec3 dir=p-PJ; float d2=dot(dir,dir); dir=normalize(dir); vec3 beam=mix(show(old,dir),show(disc,dir),turn)*(d2/(.34+d2*.62));
  float fl=smoothstep(.17,.10,p.z)*step(.012,d2); if(fl>0.){ float one=mix(step(abs(old-1.),.5),step(abs(disc-1.),.5),turn); beam=mix(beam,rug(p.xy)*1.5*d2*(1.+d2)/(.10+d2*.55),fl*one); }
  if(d2<.012) beam=vec3(.8,.85,1.)*step(.5,disc)*.10;
  vec3 pl=texture(a[1],q).rgb; pl*=pl;
  vec3 c=vec3(0.),x; x=texture(a[0],uq).rgb; c+=x*x*w[0]+wet; c+=pl*w[1]*beam*2.3; x=texture(a[2],q).rgb; c+=x*x*w[2]; x=texture(a[3],q).rgb; c+=x*x*w[3]; x=texture(a[4],q).rgb;
  if(s.x>lava.x&&s.x<lava.z&&s.y>lava.y&&s.y<lava.w){ vec2 u=vec2((s.x-lava.x)/(lava.z-lava.x)-.5,(s.y-lava.y)/(lava.w-lava.y)); float m=0.; for(int i=0;i<6;i++){ float k=float(i); vec2 bb=vec2(.13*sin(t*.21+k*2.),.5+.46*sin(t*(.10+.027*k)+k*1.7)); m+=.010/dot((u-bb)*vec2(1.,1.7),(u-bb)*vec2(1.,1.7)); } float in_=smoothstep(.80,.95,x.r)*step(.01,w[4].r); x=mix(x,sqrt(mix(vec3(1.5,.13,.03),vec3(4.2,1.5,.28),smoothstep(.55,1.1,m))*mix(.75,1.15,u.y)),in_); }
  c+=x*x*w[4]; x=texture(a[5],q).rgb; c+=x*x*w[5]; x=texture(a[6],q).rgb; c+=x*x*w[6];
  // a car going past, late
  if(car>0.&&p.y<2.44){ vec3 l=vec3(mix(4.5,-6.,car),7.5,.75); float k=(2.47-l.y)/(p.y-l.y); vec3 h=l+(p-l)*k; float g=smoothstep(-1.28,-1.22,h.x)*smoothstep(-.28,-.34,h.x)*smoothstep(.97,1.02,h.z)*smoothstep(1.88,1.82,h.z)*(1.-.8*smoothstep(.03,.015,abs(h.x+.78))); c+=dot(pl,vec3(.33))*vec3(1.,.80,.50)*g*sin(car*3.14)*1.9*(d2/(.5+d2)); }
  vec2 tq=warp(s)/vec2(1600.,900.); float al=toy(0,tq).a;
  if(al>.004){ vec3 k=vec3(0.); for(int i=0;i<6;i++){ x=toy(i,tq).rgb; x*=x; k+=x*w[i]*(i==0?vec3(4.4):i==4||i==5?vec3(4.6):i==1?1.6*mix(vec3(dot(beam,vec3(.33))),beam,.8):vec3(1.)); } c=mix(c,k*vec3(1.75,1.5,1.4),al); }
  c+=vec3(.55,.62,1.)*flash*(p.y>2.62?.75:.0);
  c=film(c); c=mix(c,c*c*(3.-2.*c),.16);
  c*=1.-.42*pow(length((q-vec2(.52,.5))*vec2(1.05,.92))*1.25,2.6);
  o=vec4(c+(h21(gl_FragCoord.xy+fract(t))-.5)/110.,1.);
}`;

export class Den extends Plates {
  /** how bright each lamp is wanted, and in what colour */
  readonly want: Record<Lamp, RGB> = { night: [1, 1, 1], proj: [1, 1, 1], tv1: [0, 0, 0], tv2: [0, 0, 0], lava: [1, 1, 1], fairy: [1, 1, 1], hand: [0.6, 0.6, 0.6] };
  at: ((x: number, y: number) => number) | null = null;
  onReady: () => void = () => {};
  private now: Record<Lamp, RGB>;
  private disc = 1;
  private old = 1;
  private turned = -9;
  private flashed = -9;
  private nudged = -9;
  private drove = 6;
  private raf = 0;
  private t0 = performance.now();
  private last = 0;
  private prog;
  private tex: WebGLTexture[] = [];

  constructor(host: HTMLElement, urls: { rooms: string[]; toys: string[]; depth: string }) {
    super(host, 1600, 900);
    this.prog = this.program(FRAG);
    this.now = Object.fromEntries(LAMPS.map((l) => [l, [0, 0, 0]])) as unknown as Record<Lamp, RGB>;
    void this.load(urls);
  }

  private async load(u: { rooms: string[]; toys: string[]; depth: string }) {
    try {
      const [d, ...tex] = await Promise.all([this.depth(u.depth), ...[...u.rooms, ...u.toys].map((s) => this.layer(s))]);
      if (this.dead) return;
      this.at = d.at;
      this.tex = [...tex, d.tex];
      this.onReady();
      this.frame();
    } catch {
      // the still picture underneath stays up
    }
  }

  private get time() {
    return (performance.now() - this.t0) / 1000;
  }

  show(disc: number) {
    if (disc === this.disc) return;
    this.old = this.disc;
    this.disc = disc;
    this.turned = this.time;
  }

  lightning() {
    this.flashed = this.time;
  }

  nudge() {
    this.nudged = this.time;
  }

  drive() {
    this.drove = this.time;
  }

  private frame = () => {
    if (this.dead) return;
    this.raf = requestAnimationFrame(this.frame);
    const gl = this.gl;
    if (gl.isContextLost()) return;
    const t = this.time;
    const dt = Math.min(0.05, t - this.last);
    this.last = t;
    const { p, u } = this.prog;
    gl.useProgram(p);
    this.look(u, VIEW, t);
    this.tex.forEach((x, i) => this.bind(i, x));
    gl.uniform1iv(u("a"), [0, 1, 2, 3, 4, 5, 6]);
    gl.uniform1iv(u("b"), [7, 8, 9, 10, 11, 12]);
    gl.uniform1i(u("dep"), 13);
    const f = t - this.flashed;
    const flash = f < 1.4 ? Math.exp(-f * 5) + (f > 0.18 ? 0.7 * Math.exp(-(f - 0.18) * 6) : 0) : 0;
    LAMPS.forEach((l, i) => {
      const n = this.now[l];
      const k = l === "tv1" || l === "tv2" ? 14 : 3.2;
      const own = l === "fairy" ? 0.94 + 0.06 * Math.sin(t * 1.3) : l === "night" ? 0.8 + flash * 5 : l === "lava" ? 0.95 + 0.05 * Math.sin(t * 0.7) : 1;
      const v = n.map((x, c) => {
        n[c] = x + (this.want[l][c] - x) * Math.min(1, dt * k);
        return n[c] * MAX[l] * own;
      });
      gl.uniform3f(u(`w[${i}]`), v[0], v[1], v[2]);
    });
    const turn = Math.min(1, (t - this.turned) / 1.6);
    gl.uniform1f(u("disc"), this.disc);
    gl.uniform1f(u("old"), this.old);
    gl.uniform1f(u("turn"), turn * turn * (3 - 2 * turn));
    gl.uniform1f(u("spin"), t * 0.035 + (1 - (1 - turn) ** 3) * 0.7);
    gl.uniform1f(u("flash"), flash);
    if (t - this.drove > 31) this.drove = t;
    const car = (t - this.drove) / 6.5;
    gl.uniform1f(u("car"), car > 0 && car < 1 ? car : 0);
    gl.uniform1f(u("breath"), Math.sin(t * 1.5) + 0.25 * Math.sin(t * 3 + 0.6));
    const n = t - this.nudged;
    gl.uniform1f(u("wob"), n < 2.5 ? Math.sin(n * 9) * Math.exp(-n * 2) : 0);
    gl.uniform4f(u("lava"), ...MARK.lava);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  override dispose() {
    cancelAnimationFrame(this.raf);
    super.dispose();
  }
}
