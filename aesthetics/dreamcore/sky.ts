/**
 * Two places, each painted on four sheets: sky, far cloud, near cloud, land. The shader slides
 * and boils the clouds, leans the flowers, and dissolves from one place to the other.
 */

const VS = "#version 300 es\nin vec2 p; out vec2 uv; void main(){ uv=vec2(p.x*.5+.5,.5-p.y*.5); gl_Position=vec4(p,0.,1.); }";
const FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o; uniform sampler2D as,ab,af,al,bs,bb,bf,bl,an,bn,tr,wh; uniform float t,k,night,train; uniform vec2 pt,whale; uniform vec4 star;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
vec2 boil(vec2 q,float s){ return vec2(n(q*vec2(12.,8.)+vec2(t*.05,s))-.5,n(q*vec2(12.,8.)+vec2(s,-t*.06))-.5); }
vec3 over(vec3 c,vec4 p){ return p.rgb+c*(1.-p.a); }
vec3 shooting(vec2 q){
  if(star.z<=0.||star.z>=1.) return vec3(0.);
  vec2 dir=normalize(vec2(-1.,.42)), w=(q-star.xy)*vec2(1.78,1.)-dir*star.z*.55; float al=dot(w,dir), ac=dot(w,vec2(-dir.y,dir.x)), tail=smoothstep(-.26,0.,al)*step(al,0.);
  return (vec3(1.,.95,.98)*tail*tail*exp(-ac*ac*420000.)*1.3+vec3(1.,.92,.96)*exp(-(al*al+ac*ac)*30000.))*sin(star.z*3.14159);
}
// after dark: the same sky with the light gone out of it, stars, and curtains of colour
vec3 dark(vec3 c,vec2 q){
  if(night<=0.) return c;
  vec3 d=c*vec3(.20,.20,.50)+vec3(.015,.012,.05);
  vec2 g=q*vec2(96.,54.), i=floor(g); float s=h(i); vec2 w=(fract(g)-.5-(vec2(h(i+7.),h(i+3.))-.5)*.7);
  d+=step(.80,s)*exp(-dot(w,w)*(170.-120.*step(.97,s)))*(.55+.45*sin(t*(1.+s*2.)+s*60.))*smoothstep(.62,.25,q.y)*vec3(1.,.95,1.);
  float x=q.x*2.6+n(vec2(q.x*3.,t*.05))*1.5, up=.30+.12*n(vec2(x,t*.04))-q.y, ray=n(vec2(x*16.,t*.16))*.6+n(vec2(x*47.,t*.3))*.4;
  d+=mix(vec3(.20,1.,.72),vec3(1.,.30,.82),smoothstep(.03,.20,up))*smoothstep(-.02,.09,up)*exp(-max(up,0.)*6.)*ray*ray*1.05;
  return mix(c,d,night);
}
vec4 dim(vec4 p){ return vec4(p.rgb*mix(vec3(1.),vec3(.34,.31,.66),night),p.a); }
// what's close leans in the wind, more so near the pointer
vec2 lean(vec2 q,float from){
  if(q.y<from) return vec2(0.);
  vec2 d=(q-pt)*vec2(1.78,1.); float gust=n(vec2(q.x*5.-t*.7,t*.25))*.7+exp(-dot(d,d)*18.)*.9;
  return vec2((sin(t*1.7+q.x*22.+n(q*18.)*4.)+.4)*smoothstep(from,1.,q.y)*gust*.0034,0.);
}
// the sign has a tired tube in it
float tired(vec2 q){ return q.x>.16||q.y>.45?0.:step(.93,n(vec2(t*7.,2.)))*step(.62,n(vec2(t*.6,8.)))*smoothstep(.16,.14,q.x)*smoothstep(.45,.43,q.y); }
vec3 stop(vec2 q){
  vec2 l=q+lean(q,.80); vec4 g=night<1.?texture(al,l):vec4(0.); if(night>0.) g=mix(g,texture(an,l),night); if(g.a>.996) return g.rgb*(1.-.22*tired(q)); // nothing shows behind solid ground
  vec3 c=dark(texture(as,q).rgb,q)+shooting(q);
  c=over(c,dim(texture(ab,q+vec2(-t*.0019,0.)+boil(q,3.)*.0035)));
  vec4 big=dim(texture(af,q+vec2(sin(t*.03)*.006,0.)+boil(q,9.)*.0040));
  // heat lightning, too far off to hear
  if(night>0.){ float w=floor(t/6.5), p=t/6.5-w; vec2 a=(q-vec2(.47+.13*h(vec2(w,1.)),.14+.26*h(vec2(w,2.))))*vec2(1.78,1.); big.rgb+=big.a*vec3(1.,.62,.86)*exp(-dot(a,a)*70.)*smoothstep(0.,.04,p)*exp(-p*7.)*.75*night; }
  c=over(c,big);
  return over(c,vec4(g.rgb*(1.-.22*tired(q)),g.a));
}
vec3 home(vec2 q){
  float still=smoothstep(.56,.62,q.x)*(1.-smoothstep(.95,.97,q.x));
  vec2 l=q+lean(q,.78)*(1.-still); vec4 g=night<1.?texture(bl,l):vec4(0.); if(night>0.) g=mix(g,texture(bn,l),night); if(g.a>.996) return g.rgb;
  vec2 mo=(q-vec2(.245,.135))*vec2(1.78,1.); vec3 c0=texture(bs,q).rgb, c=mix(dark(c0,q),c0,exp(-dot(mo,mo)*620.)*night)+shooting(q);
  c=over(c,dim(texture(bb,q+vec2(-t*.0011,0.)+boil(q,5.)*.0026)));
  if(train<2.){ // the sleeper, going somewhere
    vec2 u=(q-vec2(train,.492+.002*sin(t*9.)))/vec2(.36,.060)+vec2(0.,.5);
    if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){ vec4 v=texture(tr,u); float lit=step(.78,v.g)*step(.12,v.r-v.b)*step(.3,u.y)*step(u.y,.72); c=over(c,vec4(v.rgb*mix(vec3(1.),mix(vec3(.36,.32,.66),vec3(1.1,1.,.8),lit),night),v.a)); }
    vec2 b=(q-vec2(train,.497))*vec2(1.78,1.); if(b.x<0.) c+=vec3(1.,.85,.6)*exp(b.x*9.)*exp(-pow(b.y/(.006-b.x*.10),2.))*(.10+.45*night);
  }
  c=over(c,dim(texture(bf,q+vec2(-t*.0030,sin(t*.11+q.x*5.)*.003)+boil(q,7.)*.0050)));
  if(whale.y>0.){ // up out of the cloud, over, and back under
    float a=mix(.42,-.34,whale.y); vec2 w=(q-vec2(whale.x-(whale.y-.5)*.12,.74-.36*sin(whale.y*3.14159)))*vec2(1.78,1.); w=mat2(cos(a),sin(a),-sin(a),cos(a))*w; w.x+=0.; w.y+=sin(w.x*9.-t*2.)*.006;
    vec2 u=w/vec2(.50,.239)+.5; if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.) c=over(c,dim(texture(wh,u)*vec4(.60,.70,1.06,1.))*smoothstep(.70,.57,q.y+(n(q*vec2(26.,18.)+t*.2)-.5)*.05));
  }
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

const NAMES = ["as", "ab", "af", "al", "bs", "bb", "bf", "bl", "an", "bn", "tr", "wh"];

export class Dream {
  /** 0 is the fuel stop, 1 is the farmhouse */
  to = 0;
  pointer: [number, number] = [0.5, 0.2];
  /** 0 is the pink hour, 1 is after dark */
  night = 0;
  private nk = -1;
  private train = 2;
  private due = 7;
  private whale = [0, 0];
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
    const [uT, uK, uP, uS, uN, uR, uW] = [u("t"), u("k"), u("pt"), u("star"), u("night"), u("train"), u("whale")];
    const t0 = performance.now();
    let left = urls.length;
    let first = 4;
    let last = 0;
    const frame = () => {
      const t = Math.max(0, (performance.now() - t0) / 1000);
      const dt = Math.min(0.05, t - last);
      last = t;
      if (left === 0) {
        // the first night comes straight on, later ones fall slowly
        this.nk = this.nk < 0 ? this.night : this.nk + Math.sign(this.night - this.nk) * Math.min(Math.abs(this.night - this.nk), dt / 3);
        if (this.whale[1] > 0) this.whale[1] = this.whale[1] >= 1 ? 0 : this.whale[1] + dt / 6.5;
        if (this.k > 0.5) {
          this.due -= dt;
          if (this.due < 0) {
            this.train = 1.06;
            this.due = 62;
          }
        }
        if (this.train < 2) this.train = this.train < -0.4 ? 2 : this.train - dt / 24;
      }
      if (left < urls.length - 7) this.k += Math.sign(this.to - this.k) * Math.min(Math.abs(this.to - this.k), dt / 2.4);
      for (const i of [0, 1]) this.pt[i] += (this.pointer[i] - this.pt[i]) * (1 - Math.exp(-dt * 4));
      if (this.star[2] >= 0) this.star[2] = this.star[2] > 1 ? -1 : this.star[2] + dt * 0.85;
      gl.uniform1f(uT, t);
      gl.uniform1f(uK, this.k);
      gl.uniform1f(uN, Math.max(0, this.nk));
      gl.uniform1f(uR, this.train);
      gl.uniform2f(uW, this.whale[0], this.whale[1]);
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
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, i < 8 && (i % 4 === 1 || i % 4 === 2) ? gl.REPEAT : gl.CLAMP_TO_EDGE);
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
      .then(() => Promise.all(urls.slice(4, 8).map((url, i) => load(url, i + 4))))
      .then(() => Promise.all(urls.slice(8).map((url, i) => load(url, i + 8))))
      .catch(() => {});
  }

  /** x and y as shares of the page */
  wish(x: number, y: number) {
    this.star = [x, y, 0.001];
  }

  /** something big comes up through the cloud; false if it is already up */
  surface(x: number): boolean {
    if (this.whale[1] > 0) return false;
    this.whale = [x, 0.001];
    return true;
  }

  /** is the train under this point? */
  onTrain(x: number, y: number): boolean {
    return Math.abs(y - 0.492) < 0.035 && x > this.train && x < this.train + 0.36;
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.dead = true;
    // a canvas still on the page is about to be used again: a lost context would stay lost
    const el = this.gl?.canvas;
    if (el instanceof HTMLCanvasElement && !el.isConnected) this.gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
