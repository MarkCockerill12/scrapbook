/** Shaders for the sky. One shared vertex shader, a dye pass and the picture itself. */

export const VERT = `#version 300 es
in vec2 p; out vec2 uv;
void main(){ uv = p*.5+.5; gl_Position = vec4(p,0.,1.); }`;

const NOISE = `
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }
`;

/**
 * The dye. r = how much colour is here, g = which colour, ba = the wind the pointer left.
 * Everything is carried along by its own velocity plus a slow curl, and forgets slowly.
 */
export const DYE = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D prev; uniform vec4 pen; uniform vec4 pull; uniform float t, dt;
${NOISE}
void main(){
  vec2 asp=vec2(1.7778,1.);
  vec2 c=uv*asp*3.; float e=.05;
  vec2 curl=vec2(vn(c+vec2(0,e)+t*.05)-vn(c-vec2(0,e)+t*.05), vn(c-vec2(e,0)+t*.05)-vn(c+vec2(e,0)+t*.05))/(2.*e);
  vec2 v=texture(prev,uv).ba;
  vec2 from=uv-(v+curl*.012+vec2(.004,0.))*dt;
  vec4 q=texture(prev,from);
  q.r*=exp(-dt*.055); q.ba*=exp(-dt*1.5);
  vec2 a=pen.xy*asp,b=pen.zw*asp,w=uv*asp;
  vec2 ab=b-a; float h=clamp(dot(w-a,ab)/max(dot(ab,ab),1e-6),0.,1.);
  float d=length(w-a-ab*h);
  float k=exp(-d*d/(pull.z*pull.z))*pull.w;
  q.g=mix(q.g,pull.x,k*.55*(1.-q.r*.4)); q.r=min(1.,q.r+k*.5);
  q.ba+=(pen.zw-pen.xy)*k*1.6/max(dt,.008)*.12;
  q.ba=clamp(q.ba,-.6,.6);
  o=q;
}`;

export const SKY = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D sea, cirrus, moonT, dye, g1, g2, g3;
uniform vec2 moon; uniform float t; uniform vec3 ring[4]; uniform vec4 fall; uniform vec3 lit;
${NOISE}
const float W=1.7778;
// thin film: the soft pinks, mints and lilacs of light through droplets, never the full rainbow
vec3 film(float x){ return .76+.21*cos(6.28318*(x*vec3(1.,1.04,1.12)+vec3(.0,.36,.62))); }

vec3 skyAt(vec2 p){
  float h=clamp((p.y-.44)/.56,0.,1.);
  vec3 c=mix(vec3(1.,.74,.83),vec3(.80,.56,.88),smoothstep(0.,.22,h));
  c=mix(c,vec3(.43,.33,.74),smoothstep(.16,.52,h));
  c=mix(c,vec3(.15,.12,.40),smoothstep(.45,1.,h));
  return c;
}
float ringWave(vec2 a){ float s=0.; for(int i=0;i<4;i++){ float age=t-ring[i].z; if(age<0.||age>7.) continue;
  float d=length(a-ring[i].xy*vec2(W,1.)); float x=d-age*.24; s+=exp(-x*x*260.)*exp(-age*.55)*smoothstep(0.,.25,age); } return s; }

float seaL(vec2 q){ return dot(texture(sea,q).rgb,vec3(.33)); }

// one floating crystal: r = centre x,y (y up), width, and the file's visible box
vec4 gem(sampler2D s, vec2 p, vec3 r, vec4 box, float ratio, float bob, float haze, float glow){
  vec2 c=r.xy+vec2(0.,bob);
  float h=r.z*W*(box.w/box.z)/ratio;
  vec2 q=(p-c)/vec2(r.z,h)+.5;
  if(q.x<0.||q.x>1.||q.y<0.||q.y>1.) return vec4(0);
  vec2 st=vec2(box.x+q.x*box.z, box.y+(1.-q.y)*box.w);
  vec4 k=texture(s,st); if(k.a<.01) return vec4(0);
  float L=dot(k.rgb,vec3(.3,.5,.2))/max(k.a,.01);
  float sat=(max(k.r,max(k.g,k.b))-min(k.r,min(k.g,k.b)));
  float side=clamp(dot(normalize((q-.5)+1e-4),normalize((moon-c)*vec2(W,1.)+1e-4))*.5+.5,0.,1.);
  vec3 gemC=mix(vec3(.13,.07,.30),vec3(.55,.36,.82),smoothstep(.05,.5,L));
  gemC=mix(gemC,vec3(1.,.86,.97),smoothstep(.45,.95,L));
  vec3 col=mix(gemC,k.rgb/max(k.a,.01),.22);
  col*=.62+.62*side;
  col+=film(L*2.1+q.x*.7-q.y*.4+t*.035)*pow(L,1.6)*(.22+glow*.9)*(.4+side*.8);
  col+=vec3(1.,.6,.8)*(1.-q.y)*(1.-q.y)*.16;
  col=1.-exp(-col*1.28); col=mix(col,skyAt(vec2(p.x,.5)),haze);
  return vec4(col,smoothstep(.1,.75,k.a)*smoothstep(1.,.975,q.y)*smoothstep(.02,.24,q.y+(vn(p*vec2(26.,8.)+t*.05)-.5)*.16));
}

void main(){
  vec2 p=uv, a=p*vec2(W,1.); vec2 m=moon*vec2(W,1.);
  vec4 d=texture(dye,p);
  float wave=ringWave(a);
  float md=length(a-m);

  // ---- sky
  vec3 c=skyAt(p);
  float lowMoon=smoothstep(.9,.5,moon.y);
  c+=vec3(1.,.72,.80)*exp(-md*md*9.)*.13+vec3(.95,.62,.8)*exp(-md*2.4)*.09;
  vec2 sg=mat2(.8,.6,-.6,.8)*(p*vec2(150.,84.)); vec2 si=floor(sg); float sr=hash(si);
  float star=step(.955,sr)*smoothstep(.04+.16*hash(si+11.),.01,length(fract(sg)-.5-(vec2(hash(si+3.),hash(si+7.))-.5)*.5));
  float clear=smoothstep(.62,.95,p.y);
  c+=star*clear*(.35+.65*sin(t*(.6+sr*2.)+sr*90.)*.5+.3)*vec3(.95,.9,1.);

  // high thin cloud, photographed; what isn't blue in the photograph is cloud
  vec2 cu=vec2(p.x*.86+t*.0011,1.-(p.y-.36)*1.18);
  cu+=(vec2(fbm(p*3.+t*.02),fbm(p*3.+9.-t*.02))-.5)*.05+d.ba*.05;
  cu.x=abs(mod(cu.x,2.)-1.);
  vec3 ci=texture(cirrus,cu).rgb;
  float hi=smoothstep(.30,1.02,ci.r/max(ci.b,.05))*smoothstep(.44,.66,p.y);
  float streak=fbm(vec2(p.x*2.2+p.y*1.6+t*.006,p.y*9.-p.x*2.6)); 
  hi=max(hi,smoothstep(.52,.86,streak)*.62*smoothstep(.5,.72,p.y));
  float near=exp(-md*2.1);
  vec3 fi=film(hi*1.5+md*2.6+streak*.8+t*.012+d.g*d.r*1.6+wave*.8);
  float tint=clamp(.10+near*.62+d.r*.9+wave,0.,1.);
  vec3 cloudC=mix(mix(vec3(.66,.52,.84),vec3(.96,.82,.90),near),fi*.96,tint);
  c=mix(c,cloudC,hi*(.46+.26*near));
  c=mix(c,fi,clamp(d.r*.34+wave*.36,0.,.6)*smoothstep(.40,.6,p.y));

  // ---- the moon and what ice does to its light
  float R=.066;
  float cor=exp(-md*md*60.);
  c+=film(md*7.2+.1)*exp(-pow((md-.135)/.045,2.))*.10;
  c+=vec3(1.,.90,.95)*cor*.20;
  float hr=(md-.40);
  vec3 halo=vec3(exp(-pow((hr+.006)/.013,2.)),exp(-pow((hr-.004)/.014,2.)),exp(-pow((hr-.014)/.020,2.)));
  c+=halo*(.105+.12*hi)*smoothstep(.36,.60,p.y);
  c-=vec3(.05,.045,.02)*smoothstep(.40,.34,md)*smoothstep(.07,.2,md)*smoothstep(.36,.60,p.y);
  for(int i=-1;i<=1;i+=2){ vec2 e=(a-m-vec2(float(i)*.415,0.)); float g=exp(-dot(e*vec2(1.6,1.),e*vec2(1.6,1.))*560.);
    c+=mix(vec3(1.,.55,.42),vec3(.72,.86,1.),smoothstep(-.03,.04,e.x*float(i)))*g*.34; }
  vec2 mq=(a-m)/R;
  if(dot(mq,mq)<1.1){
    // the disc in the file: centre .505,.49 and .40 of the width across
    vec2 st=vec2(.5+mq.x*.4135,.5-mq.y*.4135*1.052);
    vec3 mt=texture(moonT,st).rgb;
    float edge=smoothstep(1.02,.95,length(mq));
    vec3 mc=mix(vec3(.74,.60,.80),vec3(1.10,1.05,1.03),smoothstep(.10,.80,mt.r));
    c=mix(c,mc,edge*(1.-hi*.12));
  }

  // a falling star, where you asked for one
  float fa=t-fall.z; if(fa>0.&&fa<1.3){ vec2 dir=normalize(vec2(fall.w,-.42)); vec2 f=a-fall.xy*vec2(W,1.);
    float al=dot(f,dir)-fa*.62, ac=abs(dot(f,vec2(-dir.y,dir.x)));
    float tail=smoothstep(-.34,0.,al)*step(al,0.); c+=vec3(1.,.93,1.)*tail*tail*exp(-ac*ac*260000.)*smoothstep(1.3,.4,fa)*1.4;
    c+=vec3(1.)*exp(-(al*al+ac*ac)*52000.)*smoothstep(1.3,.6,fa)*1.4; }

  // ---- the far crystals stand in the air behind the swell
  float bob1=sin(t*.23)*.007,bob2=sin(t*.31+2.)*.008,bob3=sin(t*.19+4.)*.005;
  vec4 g=gem(g3,p,vec3(.595,.520,.082),vec4(.074,.032,.891,.875),1.407,bob3,.46,lit.z); c=mix(c,g.rgb,g.a);
  g=gem(g2,p,vec3(.795,.560,.150),vec4(.214,.127,.603,.790),1.5,bob2,.10,lit.y); c=mix(c,g.rgb,g.a);
  g=gem(g1,p,vec3(.285,.545,.290),vec4(.131,.058,.735,.869),1.272,bob1,.04,lit.x); c=mix(c,g.rgb,g.a);

  // ---- the sea of cloud: one photograph, made to roll by sliding it along itself
  float depth=clamp((.47-p.y)/.47,0.,1.);
  vec2 q=vec2(.016+p.x*.97,((1.-p.y)*.5625-.010)/.75);
  vec2 n=vec2(fbm(vec2(p.x*5.,p.y*13.)+t*.018),fbm(vec2(p.x*5.+7.,p.y*13.)-t*.014))-.5;
  vec2 flow=vec2(.030+.05*depth,0.)+n*vec2(.055,.040)*(.25+depth)+d.ba*vec2(.10,-.06);
  float ph=t*.030; float f1=fract(ph),f2=fract(ph+.5); float mixr=abs(1.-2.*f1);
  vec2 q1=q-flow*(f1-.5),q2=q-flow*(f2-.5)+vec2(.0,.0);
  q1.x=abs(mod(q1.x+.004,2.)-.0); q2.x=abs(mod(q2.x+.004,2.)-.0);
  float L=mix(seaL(q1),seaL(q2),mixr);
  vec2 toM=normalize(vec2(moon.x,.95)-vec2(p.x,p.y))*.006;
  float Lb=mix(seaL(q1-vec2(toM.x,-toM.y)),seaL(q2-vec2(toM.x,-toM.y)),mixr);
  float rim=clamp((L-Lb)*3.2,-1.,1.);
  float lum=smoothstep(.20,.98,L);
  vec3 s=mix(vec3(.24,.17,.50),vec3(.56,.41,.80),smoothstep(0.,.45,lum));
  s=mix(s,vec3(.84,.60,.85),smoothstep(.36,.80,lum));
  s=mix(s,vec3(1.,.87,.91),smoothstep(.80,1.,lum));
  float pathX=(p.x-moon.x)*W; float path=exp(-pathX*pathX*(3.2-1.6*depth));
  s*=.74+.26*path;
  s+=rim*vec3(.24,.18,.24)*(.5+path);
  float th=L*1.7+n.x*1.6+p.x*.5+t*.010+d.g*d.r*1.5+wave*.9;
  float ir=clamp((.08+.20*path)*smoothstep(.25,.7,lum)+d.r*.86+wave*.95,0.,.92);
  s=mix(s,s*.30+film(th)*(.26+.62*lum),ir);
  // crystals leave a little of themselves on the cloud below
  s+=vec3(.55,.25,.75)*(exp(-dot((p-vec2(.285,.40))*vec2(5.,12.),(p-vec2(.285,.40))*vec2(5.,12.)))*(.22+lit.x*.7)
     +exp(-dot((p-vec2(.795,.44))*vec2(9.,16.),(p-vec2(.795,.44))*vec2(9.,16.)))*(.16+lit.y*.7));
  float air=exp(-depth*8.); s=mix(s,skyAt(vec2(p.x,.44))*.97,air*.75);
  // a soft, billowing edge rather than a horizon line
  float puff=fbm(vec2(p.x*7.+t*.02,t*.03))*.050+fbm(vec2(p.x*21.-t*.03,3.))*.016;
  float edge=smoothstep(.045,-.03,p.y-(.430+puff));
  c=mix(c,s,edge);
  // loose mist drifting across the feet of the crystals
  float mist=smoothstep(.46,.82,fbm(vec2(p.x*3.4-t*.022,p.y*9.+t*.012)))*exp(-pow((p.y-.455)/.055,2.));
  c=mix(c,mix(vec3(1.,.86,.93),film(p.x*2.+t*.02),.25+d.r*.5),mist*.62);

  c+=(hash(p*vec2(1601.,901.)+fract(t))-.5)*.018;
  vec2 vg=p-.5; c*=1.-dot(vg,vg)*.34;
  c=clamp(c,0.,1.); c=mix(c,c*c*(3.-2.*c),.30);
  o=vec4(c,1.);
}`;
