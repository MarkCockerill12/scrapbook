/**
 * Two places, each painted on four sheets: sky, far cloud, near cloud, land. The shader slides
 * and boils the clouds, leans the flowers, and dissolves from one place to the other.
 */

const VS = "#version 300 es\nin vec2 p; out vec2 uv; void main(){ uv=vec2(p.x*.5+.5,.5-p.y*.5); gl_Position=vec4(p,0.,1.); }";
const FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o; uniform sampler2D as,ab,af,al,bs,bb,bf,bl; uniform float t,k; uniform vec2 pt; uniform vec4 star;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
vec2 boil(vec2 q,float s){ return vec2(n(q*vec2(12.,8.)+vec2(t*.05,s))-.5,n(q*vec2(12.,8.)+vec2(s,-t*.06))-.5); }
vec3 over(vec3 c,vec4 p){ return p.rgb+c*(1.-p.a); }
vec3 shooting(vec2 q){
  if(star.z<=0.||star.z>=1.) return vec3(0.);
  vec2 dir=normalize(vec2(-1.,.42)), w=(q-star.xy)*vec2(1.78,1.)-dir*star.z*.55; float al=dot(w,dir), ac=dot(w,vec2(-dir.y,dir.x)), tail=smoothstep(-.26,0.,al)*step(al,0.);
  return (vec3(1.,.95,.98)*tail*tail*exp(-ac*ac*420000.)*1.3+vec3(1.,.92,.96)*exp(-(al*al+ac*ac)*30000.))*sin(star.z*3.14159);
}
// what's close leans in the wind, more so near the pointer
vec2 lean(vec2 q,float from){
  if(q.y<from) return vec2(0.);
  vec2 d=(q-pt)*vec2(1.78,1.); float gust=n(vec2(q.x*5.-t*.7,t*.25))*.7+exp(-dot(d,d)*18.)*.9;
  return vec2((sin(t*1.7+q.x*22.+n(q*18.)*4.)+.4)*smoothstep(from,1.,q.y)*gust*.0034,0.);
}
// the sign has a tired tube in it
float tired(vec2 q){ return q.x>.16||q.y>.45?0.:step(.93,n(vec2(t*7.,2.)))*step(.62,n(vec2(t*.6,8.)))*smoothstep(.16,.14,q.x)*smoothstep(.45,.43,q.y); }
vec3 stop(vec2 q){
  vec4 g=texture(al,q+lean(q,.80)); if(g.a>.996) return g.rgb*(1.-.22*tired(q)); // nothing shows behind solid ground
  vec3 c=texture(as,q).rgb+shooting(q);
  c=over(c,texture(ab,q+vec2(-t*.0019,0.)+boil(q,3.)*.0035));
  c=over(c,texture(af,q+vec2(sin(t*.03)*.006,0.)+boil(q,9.)*.0040));
  return over(c,vec4(g.rgb*(1.-.22*tired(q)),g.a));
}
vec3 home(vec2 q){
  float still=smoothstep(.56,.62,q.x)*(1.-smoothstep(.95,.97,q.x));
  vec4 g=texture(bl,q+lean(q,.78)*(1.-still)); if(g.a>.996) return g.rgb;
  vec3 c=texture(bs,q).rgb+shooting(q);
  c=over(c,texture(bb,q+vec2(-t*.0011,0.)+boil(q,5.)*.0026));
  c=over(c,texture(bf,q+vec2(-t*.0030,sin(t*.11+q.x*5.)*.003)+boil(q,7.)*.0050));
  // somebody has the stove lit
  vec2 s=q-vec2(.4735,.172); float up=-s.y; if(up>0.&&up<.17){ float x=s.x*1.78-up*.55-sin(up*26.-t*.7)*.010*up*9.; float w=.006+up*.13; float a=exp(-x*x/(w*w))*n(vec2(s.x*34.-t*.05,s.y*30.+t*.55))*smoothstep(.17,.03,up)*smoothstep(0.,.008,up); c=mix(c,vec3(1.,.90,.93),a*.62); }
  return over(c,g);
}
void main(){
  float z=k<.5?k:1.-k; // a small step forward while one becomes the other
  vec2 q=(uv-vec2(.5,.60))*(1.-z*.12)+vec2(.5,.60);
  vec3 c=vec3(0.); float m=smoothstep(.25,.75,k);
  if(k<.75) c+=stop(q)*(1.-m); if(k>.25) c+=home(q)*m;
  c+=vec3(1.,.78,.88)*sin(clamp(k,0.,1.)*3.14159)*.30;
  o=vec4(c+(h(uv*917.+fract(t))-.5)/255.,1.);
}`;

const NAMES = ["as", "ab", "af", "al", "bs", "bb", "bf", "bl"];

export class Dream {
  /** 0 is the fuel stop, 1 is the farmhouse */
  to = 0;
  pointer: [number, number] = [0.5, 0.2];
  private k = 0;
  private star = [0, 0, -1];
  private pt: [number, number] = [0.5, 0.2];
  private gl: WebGL2RenderingContext | null;
  private raf = 0;
  private dead = false;

  constructor(el: HTMLCanvasElement, urls: string[], onReady: () => void) {
    const gl = el.getContext("webgl2", { antialias: false });
    this.gl = gl;
    if (!gl) return;
    const prog = gl.createProgram();
    for (const [kind, code] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) {
      const sh = gl.createShader(kind);
      if (!sh) return;
      gl.shaderSource(sh, code);
      gl.compileShader(sh);
      gl.attachShader(prog, sh);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "p");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    NAMES.forEach((n, i) => gl.uniform1i(gl.getUniformLocation(prog, n), i));
    const u = (n: string) => gl.getUniformLocation(prog, n);
    const [uT, uK, uP, uS] = [u("t"), u("k"), u("pt"), u("star")];
    const t0 = performance.now();
    let left = urls.length;
    let first = 4;
    let last = 0;
    const frame = () => {
      const t = Math.max(0, (performance.now() - t0) / 1000);
      const dt = Math.min(0.05, t - last);
      last = t;
      if (left === 0) this.k += Math.sign(this.to - this.k) * Math.min(Math.abs(this.to - this.k), dt / 2.4);
      for (const i of [0, 1]) this.pt[i] += (this.pointer[i] - this.pt[i]) * (1 - Math.exp(-dt * 4));
      if (this.star[2] >= 0) this.star[2] = this.star[2] > 1 ? -1 : this.star[2] + dt * 0.85;
      gl.uniform1f(uT, t);
      gl.uniform1f(uK, this.k);
      gl.uniform2f(uP, this.pt[0], this.pt[1]);
      gl.uniform4f(uS, this.star[0], this.star[1], this.star[2], 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.raf = requestAnimationFrame(frame);
    };
    const load = async (url: string, i: number) => {
      // decoded off the main thread, or eight big pictures arriving would stop the clouds
      const im = await createImageBitmap(await (await fetch(url)).blob(), { premultiplyAlpha: "premultiply" });
      if (!this.dead && !gl.isContextLost()) {
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
        // cloud sheets join up at the sides
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, i % 4 === 1 || i % 4 === 2 ? gl.REPEAT : gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        left--;
        if (i < 4 && --first === 0) {
          frame();
          onReady();
        }
      }
      im.close();
    };
    // this place first, then the other; if a sheet is lost the still picture stays
    void Promise.all(urls.slice(0, 4).map((url, i) => load(url, i)))
      .then(() => Promise.all(urls.slice(4).map((url, i) => load(url, i + 4))))
      .catch(() => {});
  }

  /** x and y as shares of the page */
  wish(x: number, y: number) {
    this.star = [x, y, 0.001];
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.dead = true;
    // a canvas still on the page is about to be used again: a lost context would stay lost
    const el = this.gl?.canvas;
    if (el instanceof HTMLCanvasElement && !el.isConnected) this.gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
