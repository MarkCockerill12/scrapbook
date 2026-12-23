import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { painted, surface } from "@/lib/three-kit";
import { fbm, GRID, type Ground, LIGHT, PATHS, RIVER, RUINS, SIZE, TOWN } from "./terrain";

/** Everything on the island that doesn't fly. */

export interface Pics {
  tex: (n: number) => string;
  nrm: (n: number) => string;
  sky: (n: number) => string;
}

function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);

function tint(g: THREE.BufferGeometry, hex: number, shade?: (x: number, y: number, z: number) => number) {
  const c = new THREE.Color(hex);
  const p = g.attributes.position;
  const a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const k = shade ? shade(p.getX(i), p.getY(i), p.getZ(i)) : 1;
    a[i * 3] = c.r * k;
    a[i * 3 + 1] = c.g * k;
    a[i * 3 + 2] = c.b * k;
  }
  g.setAttribute("color", new THREE.BufferAttribute(a, 3));
  return g.index ? g.toNonIndexed() : g;
}

const at = (g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));

function add(root: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, cast = true) {
  const o = new THREE.Mesh(g, m);
  o.castShadow = cast;
  o.receiveShadow = true;
  root.add(o);
  return o;
}

export function land(ground: Ground, p: Pics): THREE.Mesh {
  const g = new THREE.PlaneGeometry(SIZE, SIZE, GRID, GRID);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, ground.h[i]);
  g.computeVertexNormals();

  const mask = painted(1024, 1024, (c) => {
    c.fillStyle = "#000";
    c.fillRect(0, 0, 1024, 1024);
    const q = (v: number) => (v / SIZE + 0.5) * 1024;
    c.lineCap = "round";
    c.lineJoin = "round";
    c.filter = "blur(1px)";
    c.strokeStyle = "#f00";
    c.lineWidth = 3.4;
    for (const path of PATHS) {
      c.beginPath();
      c.moveTo(q(path[0][0]), q(path[0][1]));
      for (let i = 1; i < path.length - 1; i++) c.quadraticCurveTo(q(path[i][0]), q(path[i][1]), q((path[i][0] + path[i + 1][0]) / 2), q((path[i][1] + path[i + 1][1]) / 2));
      const e = path[path.length - 1];
      c.lineTo(q(e[0]), q(e[1]));
      c.stroke();
    }
    // the square, and the terraces round it
    c.fillStyle = "#f00";
    c.beginPath();
    c.arc(q(TOWN[0]), q(TOWN[1]), 9, 0, 7);
    c.fill();
  });
  mask.colorSpace = THREE.NoColorSpace;
  mask.flipY = false;

  const m = std({ roughness: 0.95, color: 0xffffff });
  const grass = surface(p.tex(1));
  const sand = surface(p.tex(2));
  const rock = surface(p.tex(3));
  const crag = surface(p.tex(7));
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tGrass: { value: grass }, tSand: { value: sand }, tRock: { value: rock }, tCrag: { value: crag }, tMask: { value: mask } });
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW; varying vec3 vN;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvW=position; vN=normal;");
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vW; varying vec3 vN;
uniform sampler2D tGrass,tSand,tRock,tCrag,tMask;
float h2(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
vec3 two(sampler2D t, vec2 p, float s){ return mix(texture2D(t,p*s).rgb,texture2D(t,p.yx*s*.23+.37).rgb,.45); }`,
      )
      .replace(
        "#include <map_fragment>",
        `
float slope=1.-vN.y;
float big=n2(vW.xz*.012)*.6+n2(vW.xz*.05)*.4;
vec3 gr=two(tGrass,vW.xz,.09);
gr=mix(gr*vec3(.92,1.06,.62),gr*vec3(1.30,1.22,.62),smoothstep(.35,.75,big))*1.5;
gr=mix(gr,gr*vec3(.78,.92,.80),smoothstep(70.,150.,vW.y));
vec3 sa=two(tSand,vW.xz,.055)*vec3(1.22,1.12,.94)*1.18;
sa*=mix(.70,1.,smoothstep(-.4,1.5,vW.y));
vec3 w=pow(abs(vN),vec3(3.)); w/=w.x+w.y+w.z;
vec3 rk=two(tRock,vW.zy,.024)*w.x+two(tRock,vW.xz,.024)*w.y+two(tRock,vW.xy,.024)*w.z;
vec3 cg=two(tCrag,vW.zy,.02)*w.x+two(tCrag,vW.xz,.02)*w.y+two(tCrag,vW.xy,.02)*w.z;
rk=mix(rk*vec3(1.75,1.52,1.28),cg*vec3(1.35,1.3,1.22),smoothstep(60.,130.,vW.y+big*40.));
vec3 col=mix(sa,gr,smoothstep(2.6,5.2,vW.y+(big-.5)*3.));
float cut=smoothstep(.20,.36,slope+(big-.5)*.12);
col=mix(col,rk,cut*smoothstep(1.,6.,vW.y));
float path=texture2D(tMask,vW.xz/${SIZE.toFixed(1)}+.5).r;
col=mix(col,sa*vec3(1.02,.95,.84),smoothstep(.25,.7,path)*(1.-cut)*step(1.5,vW.y));
col=mix(col,vec3(.96,.98,1.),smoothstep(228.,262.,vW.y+big*26.)*smoothstep(.62,.30,slope));
diffuseColor.rgb*=col;`,
      );
  };
  const mesh = new THREE.Mesh(g, m);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

export interface Sea {
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
}

export function sea(ground: Ground): Sea {
  const n = GRID + 1;
  const data = new Float32Array(n * n);
  data.set(ground.h);
  const depth = new THREE.DataTexture(data, n, n, THREE.RedFormat, THREE.FloatType);
  depth.magFilter = THREE.LinearFilter;
  depth.minFilter = THREE.LinearFilter;
  depth.needsUpdate = true;
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      t: { value: 0 },
      tDepth: { value: depth },
      sun: { value: new THREE.Vector3() },
      sunC: { value: new THREE.Color() },
      hi: { value: new THREE.Color() },
      lo: { value: new THREE.Color() },
      deep: { value: new THREE.Color() },
      shoal: { value: new THREE.Color() },
      tSky: { value: null },
      wash: { value: new THREE.Vector3(1, 1, 1) },
      turn: { value: 0 },
      fogD: { value: 0.0003 },
    },
    vertexShader: "varying vec3 w; void main(){ vec4 q=modelMatrix*vec4(position,1.); w=q.xyz; gl_Position=projectionMatrix*viewMatrix*q; }",
    fragmentShader: `
varying vec3 w; uniform float t,fogD,turn; uniform sampler2D tDepth,tSky; uniform vec3 sun,sunC,hi,lo,deep,shoal,wash;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float wave(vec2 p){ return n(p*.055+t*.22)*1.+n(p*.13-t*.31)*.5+n(p*.34+vec2(t*.5,-t*.42))*.22; }
void main(){
  vec3 V=cameraPosition-w; float dist=length(V); V/=dist;
  float fade=exp(-dist*.0016);
  vec2 p=w.xz; float e=.9;
  float a=wave(p),b=wave(p+vec2(e,0)),c=wave(p+vec2(0,e));
  vec3 N=normalize(vec3((a-b)*(.22+.95*fade),1.,(a-c)*(.22+.95*fade)));
  vec2 uv=p/${SIZE.toFixed(1)}+.5;
  float inside=step(0.,uv.x)*step(uv.x,1.)*step(0.,uv.y)*step(uv.y,1.);
  float d=inside>.5?-texture2D(tDepth,uv).r:46.; d=max(d,0.);
  float shallow=exp(-d*.17);
  vec3 body=mix(deep,shoal,shallow);
  body=mix(body,shoal*1.18+.06,exp(-d*.75));
  // light nets on the sandy bottom
  float net=pow(1.-abs(n(p*.16+t*.25)*2.-1.),7.)+pow(1.-abs(n(p*.19-t*.2+40.)*2.-1.),7.);
  body+=net*.10*shallow*fade*sunC;
  float fr=.03+.97*pow(1.-max(dot(N,V),0.),5.);
  vec3 R=reflect(-V,N); vec3 sky=mix(lo,hi,pow(clamp(R.y,0.,1.),.45));
  vec3 col=mix(body,sky,clamp(fr,0.,.82));
  float sp=pow(max(dot(R,sun),0.),260.)*2.4+pow(max(dot(R,sun),0.),26.)*.16;
  col+=sunC*sp;
  // surf: three lines walking up the beach, broken along their length
  float sh=d+ (n(p*.05+t*.05)-.5)*.9;
  float line=0.; for(int i=0;i<3;i++){ float k=fract(t*.075+float(i)/3.); float x=sh-(2.4-2.5*k); line+=exp(-x*x*26.)*sin(k*3.14159)*smoothstep(.28,.62,n(p*.11+float(i)*9.+t*.08)); }
  line+=smoothstep(.34,.0,sh)*.75;
  float cap=smoothstep(1.22,1.62,a)*.24*fade*smoothstep(8.,24.,d);
  col=mix(col,vec3(1.)*mix(vec3(1.),sunC,.4),clamp(line+cap,0.,.92)*inside);
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  // distance takes on the colour of the sky directly above it, so there is no seam to see
  float cs=cos(turn),sn=sin(turn); vec2 g=normalize(-V.xz); g=vec2(g.x*cs-g.y*sn,g.x*sn+g.y*cs);
  vec3 air=textureLod(tSky,vec2(atan(g.y,-g.x)/6.28318+1.,.512),3.).rgb*wash;
  gl_FragColor.rgb=mix(gl_FragColor.rgb,clamp(air,0.,1.),1.-exp(-dist*dist*fogD*fogD*.55));
  #include <colorspace_fragment>
}`,
  });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(9000, 64), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.05;
  return { mesh, mat };
}

/** A coconut palm: a trunk that leans the way palms do, and arching fronds with a crease. */
function palmGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const H = 11;
  const bend = (y: number) => 2.4 * (y / H) ** 2;
  const trunk = new THREE.CylinderGeometry(0.17, 0.32, H, 6, 6);
  trunk.translate(0, H / 2, 0);
  const tp = trunk.attributes.position;
  for (let i = 0; i < tp.count; i++) tp.setX(i, tp.getX(i) + bend(tp.getY(i)));
  parts.push(tint(trunk, 0x9a8060, (_x, y) => 0.8 + 0.25 * Math.abs(Math.sin(y * 3))));
  const r = rng(4);
  for (let k = 0; k < 11; k++) {
    const len = 4.4 + r() * 1.2;
    const f = new THREE.PlaneGeometry(1, 1, 2, 6);
    const p = f.attributes.position;
    const droop = 0.5 + (k % 3) * 0.55;
    for (let i = 0; i < p.count; i++) {
      const u = p.getY(i) + 0.5;
      const side = p.getX(i) * 2;
      const w = 0.95 * Math.sin(Math.min(1, u * 1.15 + 0.12) * Math.PI) ** 0.7;
      p.setXYZ(i, side * w, 0.9 * Math.sin(u * 1.5) - u * u * 3.1 * droop - Math.abs(side) * w * 0.55, u * len);
    }
    f.computeVertexNormals();
    parts.push(tint(at(f, bend(H), H - 0.1, 0, 0, (k / 11) * Math.PI * 2 + r() * 0.3, 0), k % 2 ? 0x6fa63a : 0x86bb45, (x, _y, z) => 0.72 + 0.09 * Math.min(5, Math.hypot(x - bend(H), z))));
  }
  for (let k = 0; k < 4; k++) parts.push(tint(at(new THREE.IcosahedronGeometry(0.24, 0), bend(H) + Math.cos(k * 1.6) * 0.32, H - 0.5, Math.sin(k * 1.6) * 0.32), 0x6b4a26));
  return mergeGeometries(parts.map((g) => (g.deleteAttribute("uv"), g)));
}

function leafyGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [tint(at(new THREE.CylinderGeometry(0.28, 0.42, 3.4, 5), 0, 1.7, 0), 0x6f5236)];
  const blobs: [number, number, number, number][] = [[0, 5.2, 0, 2.7], [1.7, 4.4, 0.6, 1.9], [-1.4, 4.5, -1.1, 2.0], [0.2, 4.2, -1.8, 1.7], [-0.7, 4.3, 1.8, 1.8]];
  blobs.forEach(([x, y, z, s], i) => {
    const ball = new THREE.IcosahedronGeometry(s, 2);
    ball.deleteAttribute("uv");
    ball.deleteAttribute("normal");
    const g = mergeVertices(ball, 0.01);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const j = 0.86 + fbm(p.getX(k) * 1.5 + i * 5, p.getZ(k) * 1.5 + p.getY(k)) * 0.42;
      p.setXYZ(k, p.getX(k) * j, p.getY(k) * j * 0.86, p.getZ(k) * j);
    }
    g.computeVertexNormals();
    parts.push(tint(at(g, x, y, z), 0x5d9438, (_x, yy) => 0.62 + Math.min(1, Math.max(0, (yy - 2.6) / 5)) * 0.62));
  });
  return mergeGeometries(parts.map((g) => (g.deleteAttribute("uv"), g)));
}

export function plants(root: THREE.Object3D, ground: Ground) {
  const r = rng(99);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const col = new THREE.Color();
  const sow = (geo: THREE.BufferGeometry, n: number, ok: (x: number, z: number, h: number, s: number) => boolean, size: () => number, sink: number) => {
    const inst = new THREE.InstancedMesh(geo, std({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide }), n);
    let k = 0;
    for (let i = 0; i < n * 60 && k < n; i++) {
      const x = (r() - 0.5) * SIZE * 0.9;
      const z = (r() - 0.5) * SIZE * 0.9;
      const h = ground.at(x, z);
      if (h < 1.6 || !ok(x, z, h, ground.slope(x, z))) continue;
      const s = size();
      q.setFromAxisAngle(up, r() * 6.283);
      inst.setMatrixAt(k, m.compose(new THREE.Vector3(x, h - sink, z), q, new THREE.Vector3(s, s * (0.85 + r() * 0.35), s)));
      inst.setColorAt(k, col.setHSL(0.24 + r() * 0.06, 0.12, 0.82 + r() * 0.18));
      k++;
    }
    inst.count = k;
    inst.castShadow = true;
    inst.receiveShadow = true;
    root.add(inst);
  };
  const near = (x: number, z: number, [a, b]: readonly [number, number], d: number) => Math.hypot(x - a, z - b) < d;
  const clear = (x: number, z: number) => PATHS.some((p) => p.some(([a, b], i) => {
    if (!i) return false;
    const [c, d] = p[i - 1];
    const l = (a - c) ** 2 + (b - d) ** 2;
    const k = Math.min(1, Math.max(0, ((x - c) * (a - c) + (z - d) * (b - d)) / l));
    return Math.hypot(x - c - (a - c) * k, z - d - (b - d) * k) < 8;
  }));
  sow(palmGeo(), 520, (x, z, h, s) => h < 9 && s < 0.32 && !clear(x, z) && (h < 5.5 || r() < 0.3) && fbm(x * 0.02, z * 0.02) > 0.42, () => 0.95 + r() * 0.6, 0.3);
  sow(leafyGeo(), 1500, (x, z, h, s) => h > 8 && h < 165 && s < 0.62 && !clear(x, z) && !near(x, z, TOWN, 118) && !near(x, z, RUINS, 44) && !near(x, z, [-220, 235], 85) && !near(x, z, [330, 285], 60) && !RIVER.some((v) => near(x, z, v, 20)) && fbm(x * 0.011 + 5, z * 0.011 + 5) > 0.47, () => 1.05 + r() * 0.95, 0.5);
}

/** Shuttered windows, painted once, laid on every house. */
function facade(rows: number, cols: number, balcony = false) {
  return painted(256, 64 * rows, (c) => {
    c.fillStyle = "#fbf5e8";
    c.fillRect(0, 0, 256, 64 * rows);
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const w = 256 / cols;
        const x = i * w + w / 2;
        const y = j * 64 + 14;
        c.fillStyle = "#37566b";
        c.fillRect(x - 8, y, 16, 28);
        c.fillStyle = "#6f97ad";
        c.fillRect(x - 6, y + 2, 5, 11);
        if (balcony) {
          c.fillStyle = "#ffffff";
          c.fillRect(x - w * 0.42, y + 24, w * 0.84, 5);
          c.fillStyle = "rgba(60,90,110,.35)";
          c.fillRect(x - w * 0.42, y + 29, w * 0.84, 5);
        } else {
          c.fillStyle = (i + j) % 2 ? "#3f8f9a" : "#4a9aa6";
          c.fillRect(x - 15, y, 6, 28);
          c.fillRect(x + 9, y, 6, 28);
        }
      }
  });
}

function hip(w: number, h: number, d: number): THREE.BufferGeometry {
  const o = 0.7;
  const x = w / 2 + o;
  const z = d / 2 + o;
  const rx = Math.max(0, x - z);
  const v = (a: number[]) => a;
  const A = v([-x, 0, z]);
  const B = v([x, 0, z]);
  const C = v([x, 0, -z]);
  const D = v([-x, 0, -z]);
  const E = v([-rx, h, 0]);
  const F = v([rx, h, 0]);
  const tri = [A, B, F, A, F, E, B, C, F, C, D, E, C, E, F, D, A, E].flat();
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(tri, 3));
  const uv: number[] = [];
  for (let i = 0; i < tri.length; i += 9) {
    const flat = Math.abs(tri[i + 2] - tri[i + 5]) < 0.01;
    for (let k = 0; k < 9; k += 3) uv.push((flat ? tri[i + k] : tri[i + k + 2]) * 0.16, tri[i + k + 1] * 0.3);
  }
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  return g;
}

export interface Moving {
  sails: THREE.Object3D[];
  lamp: THREE.Object3D;
  lampMat: THREE.MeshBasicMaterial;
  windows: THREE.MeshStandardMaterial[];
  river: THREE.Texture;
}

export function resort(root: THREE.Object3D, ground: Ground, p: Pics): Moving {
  const r = rng(41);
  const tiles = std({ map: surface(p.tex(5), 1, 1), normalMap: surface(p.nrm(5), 1, 1, true), roughness: 0.75, color: 0xff9468, side: THREE.DoubleSide });
  const blue = std({ normalMap: surface(p.nrm(5), 1, 1, true), roughness: 0.7, color: 0x2f8fc4, side: THREE.DoubleSide });
  const plaster = std({ map: surface(p.tex(6), 2, 2), normalMap: surface(p.nrm(6), 2, 2, true), roughness: 0.9, color: 0xfff6e6 });
  const deck = std({ map: surface(p.tex(4), 1, 6), normalMap: surface(p.nrm(4), 1, 6, true), roughness: 0.85, color: 0xe8c49a });
  const white = std({ color: 0xfbf8f0, roughness: 0.6 });
  const stone = std({ map: surface(p.tex(3), 1, 1), normalMap: surface(p.nrm(3), 1, 1, true), roughness: 0.95 });
  // the scan is of dark rock; these have been in the sun for two thousand years
  stone.color.setRGB(3.1, 2.7, 2.2);
  const wall = std({ map: facade(2, 3), roughness: 0.9, emissive: 0xffc27a, emissiveIntensity: 0 });
  const front = std({ map: facade(6, 8, true), roughness: 0.85, emissive: 0xffc27a, emissiveIntensity: 0 });
  const windows = [wall, front];

  // ---- Marina Town
  const taken: [number, number][] = [];
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const tones = [0xffffff, 0xfff0d8, 0xffdcc4, 0xe8f2f0, 0xfff6c8, 0xffd0c4];
  for (let i = 0; i < 1400 && taken.length < 74; i++) {
    const a = r() * 6.283;
    const d = 20 + Math.sqrt(r()) * 118;
    const x = TOWN[0] + Math.cos(a) * d;
    const z = TOWN[1] + Math.sin(a) * d * 0.8;
    const h = ground.at(x, z);
    if (h < 4 || h > 22 || ground.slope(x, z) > 0.2) continue;
    if (taken.some(([q, w]) => Math.hypot(q - x, w - z) < 15.5) || Math.hypot(x - 330, z - 285) < 56) continue;
    taken.push([x, z]);
    const w = 8 + r() * 5;
    const dd = 7 + r() * 2.4;
    const hh = r() < 0.35 ? 9.5 : 6.4;
    const g = new THREE.Group();
    const m = wall.clone();
    m.color.setHex(tones[(r() * 6) | 0]);
    windows.push(m);
    const b = add(g, cube, m);
    b.scale.set(w, hh, dd);
    b.position.y = hh / 2 - 0.6;
    const top = add(g, hip(w, 2.8, dd), r() < 0.8 ? tiles : blue);
    top.position.y = hh - 0.6;
    g.position.set(x, h, z);
    g.rotation.y = Math.atan2(TOWN[0] - x, TOWN[1] - z) + (r() - 0.5) * 0.3;
    root.add(g);
  }
  // the clock tower in the square
  const ty = ground.at(TOWN[0], TOWN[1]);
  const tower = add(root, cube, plaster);
  tower.scale.set(5.4, 26, 5.4);
  tower.position.set(TOWN[0], ty + 12.6, TOWN[1]);
  const spire = add(root, new THREE.ConeGeometry(4.9, 8, 4), tiles);
  spire.rotation.y = Math.PI / 4;
  spire.position.set(TOWN[0], ty + 29.6, TOWN[1]);
  const face = std({ color: 0xffffff, roughness: 0.4, map: painted(128, 128, (c) => {
    c.fillStyle = "#fffaf0";
    c.fillRect(0, 0, 128, 128);
    c.strokeStyle = "#2b3a4a";
    c.lineWidth = 6;
    c.beginPath();
    c.arc(64, 64, 56, 0, 7);
    c.stroke();
    for (let k = 0; k < 12; k++) c.fillRect(62 + Math.sin(k * 0.5236) * 46, 62 - Math.cos(k * 0.5236) * 46, 5, 5);
    c.beginPath();
    c.moveTo(64, 64);
    c.lineTo(86, 44);
    c.moveTo(64, 64);
    c.lineTo(64, 22);
    c.stroke();
  }) });
  for (let k = 0; k < 4; k++) {
    const f = add(root, new THREE.CircleGeometry(1.9, 24), face, false);
    f.rotation.y = (k * Math.PI) / 2;
    f.position.set(TOWN[0] + Math.sin(f.rotation.y) * 2.76, ty + 21.5, TOWN[1] + Math.cos(f.rotation.y) * 2.76);
  }

  // ---- The Grand Lagoon: two white wings round a pool
  const hx = 330;
  const hz = 285;
  const hy = ground.at(hx, hz);
  const hotel = new THREE.Group();
  [[0, 0, 62, 27, 15, 0], [-39, 13, 40, 20, 14, 0.62], [39, 13, 40, 20, 14, -0.62]].forEach(([x, z, w, h, d, turn]) => {
    const b = add(hotel, cube, front);
    b.scale.set(w, h, d);
    b.position.set(x, h / 2 - 2, z);
    b.rotation.y = turn;
    const top = add(hotel, hip(w, 5, d), blue);
    top.position.set(x, h - 2, z);
    top.rotation.y = turn;
  });
  const cup = add(hotel, new THREE.SphereGeometry(5.6, 24, 12, 0, 6.3, 0, 1.57), std({ color: 0xf2c65c, metalness: 0.5, roughness: 0.35 }));
  cup.position.set(0, 28, 0);
  const paving = add(hotel, new THREE.CylinderGeometry(25, 25, 3, 40), plaster, false);
  paving.scale.z = 0.62;
  paving.position.set(0, -1.1, 30);
  const pool = add(hotel, new THREE.CircleGeometry(17, 40), std({ color: 0x38c8e6, roughness: 0.08, metalness: 0.1, emissive: 0x0a7fa0, emissiveIntensity: 0.4 }), false);
  pool.rotation.x = -Math.PI / 2;
  pool.scale.y = 0.55;
  pool.position.set(0, 0.45, 30);
  const shades = [0xf0563f, 0xffd23c, 0x38a8d8, 0xffffff];
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * 6.283;
    const u = add(hotel, new THREE.ConeGeometry(1.7, 0.9, 8), std({ color: shades[k % 4], roughness: 0.8 }));
    u.position.set(Math.cos(a) * 21.6, 2.9, 30 + Math.sin(a) * 12.6);
    const s = add(hotel, new THREE.CylinderGeometry(0.06, 0.06, 2.6, 5), white);
    s.position.set(u.position.x, 1.5, u.position.z);
  }
  hotel.position.set(hx, hy, hz);
  hotel.rotation.y = 0.35;
  root.add(hotel);

  // beach parasols, all along the harbour sand
  for (let k = 0, n = 0; k < 1200 && n < 60; k++) {
    const x = -120 + r() * 560;
    const z = 240 + r() * 240;
    const h = ground.at(x, z);
    if (h < 1.0 || h > 2.6) continue;
    n++;
    const u = add(root, new THREE.ConeGeometry(2, 1, 8), std({ color: shades[n % 4], roughness: 0.8 }));
    u.position.set(x, h + 2.7, z);
    u.rotation.set((r() - 0.5) * 0.3, r(), (r() - 0.5) * 0.3);
    const t = add(root, new THREE.BoxGeometry(1.1, 0.06, 2.4), std({ color: shades[(n + 1) % 4], roughness: 1 }), false);
    t.position.set(x + 2.6, h + 0.25, z + 0.4);
    t.rotation.y = r() * 3;
  }

  // ---- jetties
  const jetty = (x: number, z: number, len: number, turn: number) => {
    const g = new THREE.Group();
    const b = add(g, new THREE.BoxGeometry(4.4, 0.4, len), deck);
    b.position.set(0, 2.2, len / 2);
    for (let k = 0; k < len; k += 9)
      for (const s of [-2, 2]) {
        const post = add(g, new THREE.CylinderGeometry(0.24, 0.24, 9, 6), deck);
        post.position.set(s, -1.4, k + 2);
      }
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    root.add(g);
  };
  jetty(96, 338, 92, 0.05);
  jetty(36, 332, 62, -0.28);
  jetty(158, 344, 66, 0.34);

  // ---- Long Bridge, out to Lantern Rock
  const bx0 = 548;
  const bx1 = LIGHT[0] - 48;
  const bz = 64;
  const by = 24;
  const L = bx1 - bx0;
  const road = add(root, new THREE.BoxGeometry(L + 40, 1.4, 8), plaster);
  road.position.set((bx0 + bx1) / 2, by, bz);
  const red = std({ color: 0xe2543c, roughness: 0.55 });
  const towers = [bx0 + L * 0.24, bx0 + L * 0.76];
  for (const x of towers) {
    for (const s of [-4.6, 4.6]) {
      const leg = add(root, new THREE.BoxGeometry(2.2, 62, 1.8), red);
      leg.position.set(x, 18, bz + s);
    }
    for (const y of [47, 36, 20]) {
      const bar = add(root, new THREE.BoxGeometry(2, 1.8, 11), red);
      bar.position.set(x, y, bz);
    }
  }
  const cable = (x0: number, y0: number, x1: number, y1: number, sag: number, s: number) => {
    const pts = Array.from({ length: 21 }, (_, i) => {
      const k = i / 20;
      return new THREE.Vector3(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k - Math.sin(k * Math.PI) * sag, bz + s);
    });
    add(root, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.24, 5), red);
    for (let i = 1; i < 20; i++) {
      const h = pts[i].y - by;
      if (h < 1) continue;
      const w = add(root, new THREE.CylinderGeometry(0.07, 0.07, h, 4), white, false);
      w.position.set(pts[i].x, by + h / 2, bz + s);
    }
  };
  for (const s of [-4.6, 4.6]) {
    cable(bx0 - 18, by, towers[0], 49, 3, s);
    cable(towers[0], 49, towers[1], 49, 21, s);
    cable(towers[1], 49, bx1 + 18, by, 3, s);
  }

  // ---- the lighthouse
  const ly = ground.at(LIGHT[0], LIGHT[1]);
  const lh = new THREE.Group();
  const stripes = painted(16, 128, (c) => {
    for (let k = 0; k < 6; k++) {
      c.fillStyle = k % 2 ? "#e0432f" : "#fdf8ee";
      c.fillRect(0, (k * 128) / 6, 16, 22);
    }
  });
  const shaft = add(lh, new THREE.CylinderGeometry(3.1, 5, 34, 28), std({ map: stripes, roughness: 0.6 }));
  shaft.position.y = 16;
  const gallery = add(lh, new THREE.CylinderGeometry(4.6, 4.2, 1, 28), white);
  gallery.position.y = 33.4;
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff2b8 });
  const glass = add(lh, new THREE.CylinderGeometry(2.3, 2.3, 4, 16), lampMat, false);
  glass.position.y = 35.8;
  const cap = add(lh, new THREE.ConeGeometry(3.2, 3, 20), std({ color: 0xe0432f, roughness: 0.5 }));
  cap.position.y = 39.2;
  const lamp = new THREE.Group();
  const beam = new THREE.ConeGeometry(15, 170, 24, 1, true);
  beam.translate(0, -85, 0);
  beam.rotateX(Math.PI / 2);
  const beamMat = new THREE.MeshBasicMaterial({ fog: false, color: 0xffe9a8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, map: painted(8, 64, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, "#fff");
    g.addColorStop(1, "#000");
    c.fillStyle = g;
    c.fillRect(0, 0, 8, 64);
  }) });
  for (const s of [0, Math.PI]) {
    const b = new THREE.Mesh(beam, beamMat);
    b.rotation.y = s;
    lamp.add(b);
  }
  lamp.position.y = 35.8;
  lamp.userData.beam = beamMat;
  lh.add(lamp);
  const cottage = add(lh, cube, wall);
  cottage.scale.set(9, 5, 6);
  cottage.position.set(-13, 2, 5);
  const croof = add(lh, hip(9, 2.6, 6), tiles);
  croof.position.set(-13, 4.5, 5);
  lh.position.set(LIGHT[0], ly - 1, LIGHT[1]);
  root.add(lh);

  // ---- Old Stones: a ring of columns, some still holding something up
  const ry = ground.at(RUINS[0], RUINS[1]);
  const floor = add(root, new THREE.CylinderGeometry(25, 27, 2.4, 40), stone);
  floor.position.set(RUINS[0], ry + 0.4, RUINS[1]);
  for (let k = 0; k < 14; k++) {
    const a = (k / 14) * 6.283;
    const broken = k % 5 === 2 || k === 9;
    const h = broken ? 4 + r() * 4 : 13;
    const c = add(root, new THREE.CylinderGeometry(1.15, 1.35, h, 12), stone);
    c.position.set(RUINS[0] + Math.cos(a) * 20, ry + 1.4 + h / 2, RUINS[1] + Math.sin(a) * 20);
    if (!broken && !((k + 1) % 5 === 2 || k + 1 === 9)) {
      const a2 = ((k + 0.5) / 14) * 6.283;
      const beamS = add(root, new THREE.BoxGeometry(2.6, 1.7, 9.6), stone);
      beamS.position.set(RUINS[0] + Math.cos(a2) * 19.6, ry + 15.2, RUINS[1] + Math.sin(a2) * 19.6);
      beamS.rotation.y = -a2;
    }
  }
  const altar = add(root, new THREE.BoxGeometry(5, 3, 5), stone);
  altar.position.set(RUINS[0], ry + 3, RUINS[1]);

  // ---- Windmill Meadow
  const sails: THREE.Object3D[] = [];
  [[-250, 215], [-200, 262], [-172, 206]].forEach(([x, z], i) => {
    const y = ground.at(x, z);
    const g = new THREE.Group();
    const body = add(g, new THREE.CylinderGeometry(3.4, 5, 17, 20), plaster);
    body.position.y = 8;
    const hat = add(g, new THREE.ConeGeometry(4.4, 5, 20), tiles);
    hat.position.y = 19;
    const hub = new THREE.Group();
    for (let k = 0; k < 4; k++) {
      const arm = new THREE.Group();
      const spar = add(arm, new THREE.BoxGeometry(0.34, 14, 0.34), deck);
      spar.position.y = 7;
      const cloth = add(arm, new THREE.BoxGeometry(2.7, 11, 0.1), white);
      cloth.position.set(1.4, 8, 0);
      arm.rotation.z = (k * Math.PI) / 2;
      hub.add(arm);
    }
    hub.position.set(0, 15.5, 5);
    g.add(hub);
    sails.push(hub);
    g.position.set(x, y, z);
    g.rotation.y = 0.5 + i * 0.25;
    root.add(g);
  });

  // ---- Needle's Eye: an arch the sea has cut
  const arch = new THREE.TorusGeometry(24, 7.5, 14, 44, Math.PI);
  const ap = arch.attributes.position;
  for (let i = 0; i < ap.count; i++) {
    const x = ap.getX(i);
    const y = ap.getY(i);
    const z = ap.getZ(i);
    const k = 0.72 + fbm(x * 0.12 + 3, y * 0.12 + z * 0.1) * 0.62;
    const rr = Math.hypot(x, y) || 1;
    const cx = (x / rr) * 24;
    const cy = (y / rr) * 24;
    ap.setXYZ(i, cx + (x - cx) * k * (1.25 - y * 0.006), (cy + (y - cy) * k) * 1.3 - 5, z * k * 1.25);
  }
  arch.computeVertexNormals();
  const eyeMat = stone.clone();
  eyeMat.map = surface(p.tex(3), 7, 2);
  eyeMat.normalMap = surface(p.nrm(3), 7, 2, true);
  eyeMat.color.setRGB(2.5, 2.1, 1.7);
  const eye = add(root, arch, eyeMat);
  eye.position.set(60, 0, -560);
  eye.rotation.y = 0.5;

  // ---- the river, and where it runs out of island
  const curve = new THREE.CatmullRomCurve3(RIVER.map(([x, z]) => new THREE.Vector3(x, 0, z)));
  const N = 150;
  const rp: number[] = [];
  const ruv: number[] = [];
  const ri: number[] = [];
  let run = 0;
  let prev = new THREE.Vector3();
  for (let i = 0; i <= N; i++) {
    const c = curve.getPoint(i / N);
    const t = curve.getTangent(i / N);
    const w = 4 + (i / N) * 5;
    const mid = Math.max(0.3, ground.at(c.x, c.z));
    if (i) run += Math.hypot(c.x - prev.x, mid - prev.y, c.z - prev.z);
    prev = new THREE.Vector3(c.x, mid, c.z);
    for (const s of [-1, 0, 1]) {
      const x = c.x - t.z * s * w;
      const z = c.z + t.x * s * w;
      rp.push(x, Math.max(0.3, Math.max(mid - 0.4, ground.at(x, z))) + 0.9, z);
      ruv.push((s + 1) / 2, run / 42);
    }
    // it stops being a river where it meets the sea
    if (i < N && ground.at(c.x, c.z) > 0.2) for (const k of [0, 1]) ri.push(i * 3 + k, i * 3 + k + 1, i * 3 + k + 3, i * 3 + k + 1, i * 3 + k + 4, i * 3 + k + 3);
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute("position", new THREE.Float32BufferAttribute(rp, 3));
  rg.setAttribute("uv", new THREE.Float32BufferAttribute(ruv, 2));
  rg.setIndex(ri);
  rg.computeVertexNormals();
  const river = painted(128, 512, (c) => {
    const q = rng(8);
    c.fillStyle = "#6fc3d8";
    c.fillRect(0, 0, 128, 512);
    for (let k = 0; k < 420; k++) {
      c.fillStyle = `rgba(255,255,255,${0.12 + q() * 0.5})`;
      const y = q() * 512;
      const h = 20 + q() * 90;
      const x = q() * 128;
      for (const o of [0, -512]) c.fillRect(x, y + o, 1 + q() * 2.4, h);
    }
  });
  river.wrapS = THREE.RepeatWrapping;
  river.wrapT = THREE.RepeatWrapping;
  const rm = std({ map: river, roughness: 0.2, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: river, emissiveIntensity: 0.12 });
  add(root, rg, rm, false);

  return { sails, lamp, lampMat, windows, river };
}

/** The little seaplane. Nose towards -z. */
export function plane(): { group: THREE.Group; prop: THREE.Object3D; disc: THREE.Mesh } {
  const g = new THREE.Group();
  const red = std({ color: 0xe8412f, roughness: 0.28, metalness: 0.05 });
  const cream = std({ color: 0xfff7e6, roughness: 0.32 });
  const dark = std({ color: 0x3a4a58, roughness: 0.12, metalness: 0.4 });
  const metal = std({ color: 0xc8ccd0, roughness: 0.3, metalness: 0.8 });
  const profile = [[0, -3.5], [0.5, -3.42], [0.78, -3.0], [0.86, -2.0], [0.88, -0.6], [0.78, 0.9], [0.52, 2.5], [0.26, 3.9], [0.05, 4.4]].map(([x, y]) => new THREE.Vector2(x, y));
  const body = add(g, new THREE.LatheGeometry(profile, 28), red);
  body.rotation.x = Math.PI / 2;
  body.scale.set(0.94, 1, 1.1);
  const band = add(g, new THREE.CylinderGeometry(0.905, 0.885, 0.5, 28), cream);
  band.rotation.x = Math.PI / 2;
  band.scale.set(0.95, 1, 1.11);
  band.position.z = 0.25;
  const cowl = add(g, new THREE.TorusGeometry(0.6, 0.2, 12, 28), cream);
  cowl.position.z = -3.15;
  const wing = (span: number, chord: number, thick: number, m: THREE.Material) => {
    const s = new THREE.Shape();
    s.absellipse(-span / 2, 0, chord / 2, chord / 2, Math.PI / 2, Math.PI * 1.5, false, 0);
    s.absellipse(span / 2, 0, chord / 2, chord / 2, -Math.PI / 2, Math.PI / 2, false, 0);
    s.closePath();
    const e = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.06, bevelSegments: 3, curveSegments: 14 });
    e.rotateX(Math.PI / 2);
    return add(g, e, m);
  };
  wing(9.2, 1.75, 0.1, cream).position.set(0, 1.5, -0.9);
  wing(8.2, 1.55, 0.1, red).position.set(0, -0.3, -0.7);
  for (const s of [-1, 1]) {
    for (const z of [-1.35, -0.35]) {
      const strut = add(g, new THREE.CylinderGeometry(0.05, 0.05, 1.8, 6), metal);
      strut.position.set(s * 3.5, 0.6, z);
    }
    const c = add(g, new THREE.CylinderGeometry(0.045, 0.045, 1.0, 6), metal);
    c.position.set(s * 0.62, 1.15, -0.9);
    c.rotation.z = -s * 0.25;
    const tip = add(g, new THREE.CircleGeometry(0.62, 5), red, false);
    tip.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    tip.position.set(s * 4.1, 1.57, -0.9);
    const fl = add(g, new THREE.CapsuleGeometry(0.34, 4.2, 6, 14), cream);
    fl.rotation.x = Math.PI / 2;
    fl.scale.y = 1;
    fl.position.set(s * 1.35, -1.75, -0.5);
    for (const z of [-1.6, 0.7]) {
      const leg = add(g, new THREE.CylinderGeometry(0.05, 0.05, 1.5, 6), metal);
      leg.position.set(s * 1.0, -1.1, z);
      leg.rotation.z = s * 0.5;
    }
  }
  const tail = wing(2.5, 0.95, 0.07, cream);
  tail.position.set(0, 0.28, 3.6);
  const fin = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(1.5, 0), new THREE.Vector2(1.5, 1.5), new THREE.Vector2(1.0, 1.75), new THREE.Vector2(0.6, 1.5)]);
  const fg = new THREE.ExtrudeGeometry(fin, { depth: 0.08, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.03, bevelSegments: 2 });
  fg.rotateY(-Math.PI / 2);
  add(g, fg, red).position.set(0.04, 0.15, 2.85);
  const screen = add(g, new THREE.SphereGeometry(0.5, 18, 12, 0, 6.3, 0, 1.6), dark);
  screen.position.set(0, 0.72, 0.1);
  screen.scale.set(0.86, 0.95, 1.35);
  const pilot = add(g, new THREE.SphereGeometry(0.29, 18, 14), std({ color: 0xffd8b0, roughness: 0.8 }));
  pilot.position.set(0, 1.28, 0.5);
  const cap = add(g, new THREE.SphereGeometry(0.315, 18, 10, 0, 6.3, 0, 1.7), std({ color: 0x7a4a2a, roughness: 0.8 }));
  cap.position.set(0, 1.32, 0.52);
  const scarf = add(g, new THREE.BoxGeometry(0.16, 0.1, 1.1), std({ color: 0xffd23c, roughness: 0.9 }));
  scarf.position.set(0.1, 1.06, 1.2);
  const prop = new THREE.Group();
  for (const k of [0, 1]) {
    const blade = add(prop, new THREE.BoxGeometry(0.2, 1.5, 0.05), metal, false);
    blade.position.y = k ? -0.78 : 0.78;
    blade.rotation.y = k ? 0.4 : -0.4;
  }
  const nose = add(prop, new THREE.SphereGeometry(0.24, 14, 10), red, false);
  nose.scale.z = 1.5;
  prop.position.z = -3.6;
  g.add(prop);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.55, 28), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
  disc.position.z = -3.62;
  g.add(disc);
  return { group: g, prop, disc };
}
