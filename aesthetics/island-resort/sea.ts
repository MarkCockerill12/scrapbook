/**
 * The picture of the island, with the water let go of. Two photographs-worth of the same
 * view (noon and evening) and a mask of where the sea is; the shader only moves the sea.
 */

const VS = "#version 300 es\nin vec2 p; out vec2 uv; void main(){ uv=vec2(p.x*.5+.5,.5-p.y*.5); gl_Position=vec4(p,0.,1.); }";
const FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o; uniform sampler2D day,eve,mask; uniform float t,late;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
void main(){
  float far=max(uv.y-.31,0.); float sea=texture(mask,uv).r*smoothstep(.0,.05,far);
  // nearer water has bigger waves on the page
  float z=.05+far*1.5; vec2 q=vec2((uv.x-.5)/z,1./z);
  float a=n(q*vec2(16.,9.)+vec2(t*.35,t*.8)), b=n(q*vec2(27.,15.)-vec2(t*.5,-t*.6));
  vec2 d=vec2(a-.5,b-.5)*vec2(.0052,.0065)*(.25+far*1.7);
  float safe=texture(mask,uv+d*2.).r;
  vec2 st=uv+d*sea*safe;
  vec3 c=mix(texture(day,st).rgb,texture(eve,st).rgb,late);
  float g=smoothstep(.80,.97,n(q*vec2(46.,22.)+vec2(t*.6,-t*.9))*.62+a*.44);
  c+=g*sea*safe*mix(vec3(.55,.62,.62),vec3(.9,.55,.35),late)*(.35+.4*late)*smoothstep(.0,.12,far);
  o=vec4(c,1.);
}`;

export class Sea {
  late = 0;
  to = 0;
  private gl: WebGL2RenderingContext | null;
  private raf = 0;
  private dead = false;
  private last = 0;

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
    ["day", "eve", "mask"].forEach((n, i) => gl.uniform1i(gl.getUniformLocation(prog, n), i));
    const uT = gl.getUniformLocation(prog, "t");
    const uL = gl.getUniformLocation(prog, "late");
    const t0 = performance.now();
    const frame = () => {
      const t = Math.max(0, (performance.now() - t0) / 1000);
      const dt = Math.min(0.05, t - this.last);
      this.last = t;
      this.late += Math.sign(this.to - this.late) * Math.min(Math.abs(this.to - this.late), dt * 0.6);
      gl.uniform1f(uT, t);
      gl.uniform1f(uL, this.late);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      this.raf = requestAnimationFrame(frame);
    };
    let left = urls.length;
    urls.forEach((u, i) => {
      const im = new Image();
      // the pictures come from another host in production
      im.crossOrigin = "anonymous";
      im.onload = () => {
        if (this.dead || gl.isContextLost()) return;
        gl.activeTexture(gl.TEXTURE0 + i);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
        for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        if (--left === 0) {
          frame();
          onReady();
        }
      };
      im.src = u;
    });
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.dead = true;
    // a canvas still on the page is about to be used again: a lost context would stay lost
    const el = this.gl?.canvas;
    if (el instanceof HTMLCanvasElement && !el.isConnected) this.gl?.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
