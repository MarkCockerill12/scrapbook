/**
 * Two pictures that breathe. The shader drifts the clouds, leans the flowers, lets the light
 * come and go, and dissolves from one place to the other. `mask` is what isn't sky.
 */

const VS = "#version 300 es\nin vec2 p; out vec2 uv; void main(){ uv=vec2(p.x*.5+.5,.5-p.y*.5); gl_Position=vec4(p,0.,1.); }";
const FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o; uniform sampler2D a,am,b,bm; uniform float t,k; uniform vec2 pt; uniform vec4 star;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
vec3 place(sampler2D s, sampler2D m, vec2 q, float wind){
  float land=texture(m,q).r;
  // sky: slid along two overlapping loops, so it never jumps back
  vec2 v=vec2(.020,.0016)*(.6+q.y); float f1=fract(t/26.), f2=fract(t/26.+.5);
  vec2 q1=q-v*(f1-.5), q2=q-v*(f2-.5);
  vec3 c1=texture(s,q1).rgb, c2=texture(s,q2).rgb, c0=texture(s,q).rgb;
  // near the edge of the land the slide would drag bits of it into the sky
  float e1=max(texture(m,q1).r,texture(m,q1+vec2(.006,0)).r), e2=max(texture(m,q2).r,texture(m,q2-vec2(.006,0)).r);
  c1=mix(c1,c0,smoothstep(0.,.25,e1)); c2=mix(c2,c0,smoothstep(0.,.25,e2));
  vec3 sky=mix(c1,c2,abs(f1*2.-1.));
  // land: only what's close moves, and more of it near the pointer
  float near=smoothstep(.66,1.,q.y)*wind; vec2 d=(q-pt)*vec2(1.78,1.);
  float gust=n(vec2(q.x*5.-t*.7,t*.25))*.7+exp(-dot(d,d)*16.)*.9;
  float sway=(sin(t*1.7+q.x*22.+n(q*18.)*4.)+.4)*near*gust*.0036;
  vec3 g=texture(s,q+vec2(sway,0.)).rgb;
  return mix(sky,g,smoothstep(.1,.7,land));
}
void main(){
  float z=k<.5?k:1.-k; // a small step forward while one becomes the other
  vec2 q=(uv-vec2(.5,.62))*(1.-z*.10)+vec2(.5,.62);
  vec3 c=vec3(0.); if(k<1.) c+=place(a,am,q,1.)*(1.-smoothstep(.25,.75,k)); if(k>0.) c+=place(b,bm,q,.55)*smoothstep(.25,.75,k);
  float land=mix(texture(am,q).r,texture(bm,q).r,step(.5,k));
  // the glow at the horizon, breathing
  float hz=exp(-pow((uv.y-.50)*4.2,2.)); c+=vec3(1.,.55,.45)*hz*(.030+.024*sin(t*.35));
  c+=vec3(1.,.80,.90)*sin(clamp(k,0.,1.)*3.14159)*.35;
  // a falling star, when somebody asks for one
  if(star.z>0.&&star.z<1.){ vec2 dir=normalize(vec2(-1.,.42)); vec2 w=(uv-star.xy)*vec2(1.78,1.)-dir*star.z*.55; float al=dot(w,dir), ac=dot(w,vec2(-dir.y,dir.x));
    float tail=smoothstep(-.26,0.,al)*step(al,0.); float fade=sin(star.z*3.14159); c+=(vec3(1.,.93,.97)*tail*tail*exp(-ac*ac*420000.)*1.3+vec3(1.,.9,.95)*exp(-(al*al+ac*ac)*36000.))*fade*(1.-land); }
  o=vec4(c,1.);
}`;

export class Dream {
  /** 0 is the shop, 1 is the house */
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
    ["a", "am", "b", "bm"].forEach((n, i) => gl.uniform1i(gl.getUniformLocation(prog, n), i));
    const u = (n: string) => gl.getUniformLocation(prog, n);
    const [uT, uK, uP, uS] = [u("t"), u("k"), u("pt"), u("star")];
    const t0 = performance.now();
    let last = 0;
    const frame = () => {
      const t = Math.max(0, (performance.now() - t0) / 1000);
      const dt = Math.min(0.05, t - last);
      last = t;
      this.k += Math.sign(this.to - this.k) * Math.min(Math.abs(this.to - this.k), dt / 2.4);
      for (const i of [0, 1]) this.pt[i] += (this.pointer[i] - this.pt[i]) * (1 - Math.exp(-dt * 4));
      if (this.star[2] >= 0) this.star[2] = this.star[2] > 1 ? -1 : this.star[2] + dt * 0.85;
      gl.uniform1f(uT, t);
      gl.uniform1f(uK, this.k);
      gl.uniform2f(uP, this.pt[0], this.pt[1]);
      gl.uniform4f(uS, this.star[0], this.star[1], this.star[2], 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.raf = requestAnimationFrame(frame);
    };
    let left = urls.length;
    urls.forEach((url, i) => {
      const im = new Image();
      im.crossOrigin = "anonymous";
      im.onload = () => {
        if (this.dead || gl.isContextLost()) return;
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
        for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, w, gl.MIRRORED_REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        if (--left === 0) {
          frame();
          onReady();
        }
      };
      im.src = url;
    });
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
