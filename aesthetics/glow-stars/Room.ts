import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { model, release, surface } from "@/lib/three-kit";
import { blanketPrint, carpetPrint, plastic } from "./paint";
import { Tube } from "./tv";

/** The bedroom, in metres. You are sitting up in bed; the television is at the far end. */

export type Act = "lamp" | "uv" | "tv" | "tvoff" | "globe" | "tape" | "duck" | "star" | "wall" | "curtain";

export interface Stuck {
  /** which surface: c = ceiling, f = far wall, l = left, r = right */
  on: "c" | "f" | "l" | "r";
  u: number;
  v: number;
  shape: number;
  size: number;
  turn: number;
}

export interface Lights {
  lamp: boolean;
  uv: boolean;
  globe: boolean;
}

export interface Hit {
  act: Act;
  star?: number;
  at?: { on: Stuck["on"]; u: number; v: number };
}

export interface Pics {
  tex: (n: number) => string;
  nrm: (n: number) => string;
  posters: string[];
  outside: string;
  earth: string;
  cosmos: string[];
}

const X = 2.15;
const Z0 = -2.35;
const Z1 = 2.4;
const TOP = 2.45;
/** the middle of the bed */
const BED = -0.98;

const GLOW = new THREE.Color(0xb6ffa8);

export class Room {
  readonly lights: Lights = { lamp: false, uv: true, globe: true };
  channel = 0;
  /** how much light the plastic has soaked up; it leaks away in the dark */
  charge = 1;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.05, 40);
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private tube: Tube;
  private screen: THREE.CanvasTexture;
  private screenMat!: THREE.MeshBasicMaterial;
  private raf = 0;
  private dead = false;
  private yaw = 0;
  private pitch = 0.045;
  private toYaw = 0;
  private toPitch = 0.045;
  private t0 = performance.now();
  private last = 0;
  private stars: THREE.InstancedMesh;
  private halos: THREE.InstancedMesh;
  private list: Stuck[] = [];
  private lampL = new THREE.PointLight(0xffd6a0, 0, 9, 1.6);
  private uvL = new THREE.PointLight(0x6a2cff, 0, 9, 1.3);
  private uvFill = new THREE.HemisphereLight(0x5a30ff, 0x2a1080, 0);
  private tvL = new THREE.SpotLight(0xffffff, 0, 7, 1.12, 0.9, 1.3);
  private globeL = new THREE.PointLight(0xffb45e, 0, 3.4, 1.6);
  private moon = new THREE.SpotLight(0x8fb0ff, 11, 9, 0.42, 0.35, 1);
  private hall = new THREE.PointLight(0xffc27a, 0, 2.6, 1.5);
  private hallStrip!: THREE.MeshBasicMaterial;
  private carpet!: THREE.MeshStandardMaterial;
  private bulb!: THREE.MeshStandardMaterial;
  private tubeMat!: THREE.MeshBasicMaterial;
  private starMat!: THREE.MeshStandardMaterial;
  private haloMat!: THREE.MeshBasicMaterial;
  private earth!: THREE.MeshStandardMaterial;
  private mobile = new THREE.Group();
  private planets: THREE.MeshStandardMaterial[] = [];
  private curtains: THREE.Mesh[] = [];
  private curtainAt = 1;
  curtainOpen = true;
  private shoes: THREE.Mesh[] = [];
  private visit = -99;
  private nextVisit = 38;
  private duck: THREE.Object3D | null = null;
  private squash = 0;
  private level = { lamp: 0, uv: 0, globe: 0 };
  onVisit: () => void = () => {};

  constructor(host: HTMLElement, pics: Pics) {
    const r = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    this.renderer = r;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.15;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    host.appendChild(r.domElement);
    this.camera.rotation.order = "YXZ";
    this.scene.background = new THREE.Color(0x020208);

    this.tube = new Tube(pics.cosmos);
    this.screen = new THREE.CanvasTexture(this.tube.el);
    this.screen.colorSpace = THREE.SRGBColorSpace;

    const cell = new THREE.PlaneGeometry(1, 1);
    this.starMat = new THREE.MeshStandardMaterial({ map: plastic(false), alphaTest: 0.5, roughness: 0.5, color: 0xdfe8c8, emissive: GLOW, emissiveIntensity: 0 });
    this.starMat.emissiveMap = this.starMat.map;
    this.haloMat = new THREE.MeshBasicMaterial({ map: plastic(true), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: GLOW, opacity: 0, toneMapped: false });
    // each instance looks at its own quarter of the sheet
    for (const m of [this.starMat, this.haloMat])
      m.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader
          .replace("#include <common>", "#include <common>\nattribute float cell;")
          .replace("#include <uv_vertex>", "#include <uv_vertex>\nvec2 cellUv=(uv+vec2(mod(cell,2.),1.-floor(cell/2.)))*.5;\n#ifdef USE_MAP\nvMapUv=cellUv;\n#endif\n#ifdef USE_EMISSIVEMAP\nvEmissiveMapUv=cellUv;\n#endif");
      };
    this.stars = new THREE.InstancedMesh(cell.clone(), this.starMat, 400);
    this.halos = new THREE.InstancedMesh(cell, this.haloMat, 400);
    for (const m of [this.stars, this.halos]) {
      m.geometry.setAttribute("cell", new THREE.InstancedBufferAttribute(new Float32Array(400), 1));
      m.frustumCulled = false;
      m.count = 0;
    }
    this.stars.userData.act = "star";
    this.scene.add(this.stars, this.halos);

    this.build(pics);
    void this.furnish();

    this.composer = new EffectComposer(r, new THREE.WebGLRenderTarget(1600, 900, { type: THREE.HalfFloatType, samples: 4 }));
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(800, 450), 0.5, 0.7, 0.72);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.resize(1);
    this.raf = requestAnimationFrame(this.frame);
  }

  resize(k: number) {
    const q = Math.min(1.5, Math.max(0.7, k));
    this.renderer.setPixelRatio(q);
    this.renderer.setSize(1600, 900, false);
    this.composer.setPixelRatio(q);
    this.composer.setSize(1600, 900);
  }

  private box(w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, act?: Act) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    b.position.set(x, y, z);
    b.castShadow = true;
    b.receiveShadow = true;
    if (act) b.userData.act = act;
    this.scene.add(b);
    return b;
  }

  private build(p: Pics) {
    const s = this.scene;
    const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
    const wall = (w: number, h: number) =>
      std({ map: surface(p.tex(2), w / 1.7, h / 1.7), normalMap: surface(p.nrm(2), w / 1.7, h / 1.7, true), normalScale: new THREE.Vector2(0.45, 0.45), roughness: 0.94, color: 0x7f92c4 });
    const plane = (w: number, h: number, m: THREE.Material, on: Stuck["on"]) => {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
      q.receiveShadow = true;
      q.userData.act = "wall";
      q.userData.on = on;
      s.add(q);
      return q;
    };
    const depth = Z1 - Z0;
    const mid = (Z0 + Z1) / 2;

    // floor: a real pile, printed
    this.carpet = std({ map: carpetPrint(false), normalMap: surface(p.nrm(1), 5, 5.6, true), normalScale: new THREE.Vector2(1.5, 1.5), roughness: 1, emissive: 0xffffff, emissiveMap: carpetPrint(true), emissiveIntensity: 0 });
    for (const t of [this.carpet.map, this.carpet.emissiveMap]) {
      if (!t) continue;
      t.wrapS = THREE.RepeatWrapping;
      t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(2.3, 2.55);
    }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(X * 2, depth), this.carpet);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, mid);
    floor.receiveShadow = true;
    s.add(floor);

    const ceil = plane(X * 2, depth, std({ map: surface(p.tex(2), 2.4, 2.6), normalMap: surface(p.nrm(2), 2.4, 2.6, true), normalScale: new THREE.Vector2(0.35, 0.35), roughness: 1, color: 0x8d93ad }), "c");
    ceil.rotation.x = Math.PI / 2;
    ceil.position.set(0, TOP, mid);
    plane(X * 2, TOP, wall(X * 2, TOP), "f").position.set(0, TOP / 2, Z0);
    const right = plane(depth, TOP, wall(depth, TOP), "r");
    right.rotation.y = -Math.PI / 2;
    right.position.set(X, TOP / 2, mid);

    // left wall, with a hole in it for the window
    const wz = -0.95;
    const ww = 1.3;
    const wy = 1.42;
    const wh = 1.12;
    const shape = new THREE.Shape([new THREE.Vector2(-depth / 2, 0), new THREE.Vector2(depth / 2, 0), new THREE.Vector2(depth / 2, TOP), new THREE.Vector2(-depth / 2, TOP)]);
    const cx = -(wz - mid);
    shape.holes.push(new THREE.Path([new THREE.Vector2(cx - ww / 2, wy - wh / 2), new THREE.Vector2(cx - ww / 2, wy + wh / 2), new THREE.Vector2(cx + ww / 2, wy + wh / 2), new THREE.Vector2(cx + ww / 2, wy - wh / 2)]));
    const lm = wall(1, 1);
    lm.map?.repeat.set(1 / 1.7, 1 / 1.7);
    lm.normalMap?.repeat.set(1 / 1.7, 1 / 1.7);
    const left = new THREE.Mesh(new THREE.ShapeGeometry(shape), lm);
    left.rotation.y = Math.PI / 2;
    left.position.set(-X, 0, mid);
    left.receiveShadow = true;
    left.userData.act = "wall";
    left.userData.on = "l";
    s.add(left);

    const paint = std({ color: 0xc9cede, roughness: 0.5 });
    const frame = (dy: number, dz: number, h: number, d: number, t = 0.05) => this.box(t, h, d, paint, -X - 0.02, wy + dy, wz + dz);
    frame(wh / 2, 0, 0.07, ww + 0.14, 0.1);
    frame(-wh / 2, 0, 0.07, ww + 0.2, 0.2);
    frame(0, -ww / 2, wh, 0.07, 0.1);
    frame(0, ww / 2, wh, 0.07, 0.1);
    frame(0, 0, wh, 0.04);
    frame(0.1, 0, 0.035, ww);
    const view = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 3.07), new THREE.MeshBasicMaterial({ map: surface(p.outside), color: 0x8b9ce0 }));
    view.rotation.y = Math.PI / 2;
    view.position.set(-X - 1.5, wy + 0.42, wz - 0.7);
    s.add(view);

    const cloth = std({ map: surface(p.tex(5), 2, 3), normalMap: surface(p.nrm(5), 2, 3, true), color: 0x46539a, roughness: 1, side: THREE.DoubleSide });
    for (const side of [-1, 1]) {
      const g = new THREE.PlaneGeometry(1, 1.62, 64, 6);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const u = pos.getX(i);
        pos.setZ(i, Math.sin(u * 46) * 0.032 + Math.sin(u * 19 + 1) * 0.02);
      }
      g.computeVertexNormals();
      const c = new THREE.Mesh(g, cloth);
      c.rotation.y = Math.PI / 2;
      c.position.set(-X + 0.1, wy - 0.12, wz);
      c.castShadow = true;
      c.receiveShadow = true;
      c.userData = { act: "curtain", side };
      this.curtains.push(c);
      s.add(c);
    }
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, ww + 0.9, 12), paint);
    rod.rotation.x = Math.PI / 2;
    rod.position.set(-X + 0.1, wy + 0.7, wz);
    s.add(rod);

    // skirting
    const skirt = std({ color: 0xb4bace, roughness: 0.55 });
    this.box(X * 2, 0.11, 0.02, skirt, 0, 0.055, Z0 + 0.01);
    this.box(0.02, 0.11, depth, skirt, -X + 0.01, 0.055, mid);
    this.box(0.02, 0.11, depth, skirt, X - 0.01, 0.055, mid);

    // the door, shut, with the landing behind it
    const dz = -1.28;
    const door = std({ color: 0xaab2ca, roughness: 0.55 });
    this.box(0.05, 2.0, 0.8, door, X - 0.01, 1.03, dz);
    for (const [y, h] of [[1.5, 0.72], [0.62, 0.66]]) for (const k of [-0.18, 0.18]) this.box(0.02, h, 0.27, door, X - 0.042, y, dz + k);
    this.box(0.07, 2.12, 0.07, paint, X - 0.02, 1.06, dz - 0.435);
    this.box(0.07, 2.12, 0.07, paint, X - 0.02, 1.06, dz + 0.435);
    this.box(0.07, 0.08, 0.94, paint, X - 0.02, 2.1, dz);
    const brass = std({ color: 0xb58a45, metalness: 0.9, roughness: 0.3 });
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.032, 20, 14), brass);
    knob.position.set(X - 0.085, 1.0, dz + 0.32);
    s.add(knob);
    this.hallStrip = new THREE.MeshBasicMaterial({ color: 0xffb868, toneMapped: false });
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.022, 0.78), this.hallStrip);
    strip.position.set(X - 0.035, 0.014, dz);
    s.add(strip);
    this.hall.position.set(X - 0.16, 0.05, dz);
    s.add(this.hall);
    const dark = new THREE.MeshBasicMaterial({ color: 0x000000 });
    for (const k of [0, 1]) {
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.03, 0.11), dark);
      shoe.position.set(X - 0.036, 0.014, dz);
      shoe.visible = false;
      shoe.userData.k = k;
      this.shoes.push(shoe);
      s.add(shoe);
    }

    // light switch by the door
    this.box(0.014, 0.14, 0.09, paint, X - 0.008, 1.16, dz + 0.62, "lamp");
    this.box(0.03, 0.045, 0.022, paint, X - 0.016, 1.16, dz + 0.62, "lamp");
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.26), new THREE.MeshBasicMaterial({ visible: false }));
    pad.position.set(X - 0.02, 1.16, dz + 0.62);
    pad.userData.act = "lamp";
    s.add(pad);

    // ceiling light: a paper globe
    this.bulb = std({ color: 0xe8e2d2, roughness: 1, emissive: 0xffd9a4, emissiveIntensity: 0 });
    const shade = new THREE.Mesh(new THREE.SphereGeometry(0.17, 40, 28), this.bulb);
    shade.scale.y = 0.86;
    shade.position.set(1.02, 2.2, -0.62);
    shade.userData.act = "lamp";
    s.add(shade);
    this.lampL.position.set(1.02, 1.95, -0.62);
    s.add(this.lampL);

    // the blacklight, over the television
    this.tubeMat = new THREE.MeshBasicMaterial({ color: 0x1a1030, toneMapped: false });
    const tubeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.84, 14), this.tubeMat);
    tubeMesh.rotation.z = Math.PI / 2;
    tubeMesh.position.set(0.42, 2.2, Z0 + 0.09);
    tubeMesh.userData.act = "uv";
    s.add(tubeMesh);
    this.box(0.94, 0.045, 0.07, std({ color: 0x15151c, roughness: 0.5 }), 0.42, 2.235, Z0 + 0.05, "uv");
    const uvPad = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.18, 0.1), new THREE.MeshBasicMaterial({ visible: false }));
    uvPad.position.copy(tubeMesh.position);
    uvPad.userData.act = "uv";
    s.add(uvPad);
    this.uvL.position.set(0.42, 2.05, Z0 + 0.45);
    s.add(this.uvL, this.uvFill);

    // posters, stuck up with tape
    const tape = std({ color: 0xe8dcae, roughness: 0.4, transparent: true, opacity: 0.55 });
    const poster = (url: string, w: number, h: number, x: number, y: number, tilt: number, wallR = false) => {
      const g = new THREE.Group();
      const t = surface(url, 1, 1, false, () => {
        // crop to the sheet, never squash
        const im = t.image as HTMLImageElement;
        const a = im.width / im.height;
        const b = w / h;
        if (a > b) t.repeat.set(b / a, 1);
        else t.repeat.set(1, a / b);
        t.offset.set((1 - t.repeat.x) / 2, (1 - t.repeat.y) / 2);
      });
      const sheet = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 12, 12), std({ map: t, roughness: 0.36, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0 }));
      const pp = sheet.geometry.attributes.position;
      for (let i = 0; i < pp.count; i++) pp.setZ(i, Math.max(0, Math.hypot(pp.getX(i) / w, pp.getY(i) / h) - 0.42) * 0.07);
      sheet.geometry.computeVertexNormals();
      sheet.receiveShadow = true;
      this.posters.push(sheet.material);
      g.add(sheet);
      for (const [a, b] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
        const bit = new THREE.Mesh(new THREE.PlaneGeometry(0.085, 0.028), tape);
        bit.position.set((a * w) / 2, (b * h) / 2, 0.012);
        bit.rotation.z = -a * b * 0.78;
        g.add(bit);
      }
      if (wallR) {
        g.position.set(X - 0.012, y, x);
        g.rotation.set(0, -Math.PI / 2, 0);
        g.rotateZ(tilt);
      } else {
        g.position.set(x, y, Z0 + 0.012);
        g.rotation.z = tilt;
      }
      s.add(g);
    };
    poster(p.posters[0], 0.62, 0.92, -1.62, 1.62, 0.02);
    poster(p.posters[1], 0.6, 0.6, 1.28, 1.62, -0.035);
    poster(p.posters[2], 0.74, 0.52, 0.32, 1.56, 0.018);
    poster(p.posters[3], 0.9, 0.6, 0.35, 1.5, -0.02, true);

    // the bed: the end of it, and your own knees under the duvet
    const pine = std({ map: surface(p.tex(4), 1.4, 0.4), normalMap: surface(p.nrm(4), 1.4, 0.4, true), roughness: 0.45, color: 0xffd9b0 });
    this.box(1.42, 0.2, 0.05, pine, BED, 0.5, 0.02);
    this.box(0.07, 0.66, 0.07, pine, BED - 0.71, 0.33, 0.02);
    this.box(0.07, 0.66, 0.07, pine, BED + 0.71, 0.33, 0.02);
    this.box(0.04, 0.2, 2.4, pine, BED + 0.7, 0.34, 1.2);
    const g = new THREE.PlaneGeometry(1.5, 2.3, 110, 150);
    g.rotateX(-Math.PI / 2);
    const bp = g.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const x = bp.getX(i);
      const z = bp.getZ(i) / 2.3 + 0.5; // 0 at the foot, 1 at the head
      const wob = Math.sin(z * 5) * 0.03;
      const legs = Math.exp(-(((x + 0.17 + wob) / 0.115) ** 2)) + Math.exp(-(((x - 0.15 + wob * 0.6) / 0.115) ** 2));
      const feet = Math.exp(-(((z - 0.16) / 0.07) ** 2)) * 0.6;
      const knees = Math.exp(-(((z - 0.52) / 0.17) ** 2)) * 0.9;
      let y = 0.60 + legs * (0.075 + feet * 0.1 + knees * 0.1) * Math.min(1, z * 9);
      y += (Math.sin(x * 21 + z * 9 + Math.sin(z * 17) * 1.4) * 0.5 + Math.sin(x * 9 - z * 26) * 0.6 + Math.sin((x + z) * 38) * 0.22) * 0.0115;
      const over = Math.max(0, Math.abs(x) - 0.655);
      y -= over * over * 34;
      y -= Math.max(0, 0.03 - z) * 1.5;
      bp.setY(i, y);
    }
    g.computeVertexNormals();
    const print = blanketPrint();
    print.wrapS = THREE.RepeatWrapping;
    print.wrapT = THREE.RepeatWrapping;
    print.repeat.set(1.5, 2.3);
    const duvet = new THREE.Mesh(g, std({ map: print, normalMap: surface(p.nrm(3), 7, 11, true), normalScale: new THREE.Vector2(0.55, 0.55), roughness: 1 }));
    duvet.position.set(BED, -0.02, 1.22);
    duvet.castShadow = true;
    duvet.receiveShadow = true;
    s.add(duvet);

    // the globe: a lamp with the world on it
    this.earth = std({ map: surface(p.earth), roughness: 0.4, emissive: 0xffd9a0, emissiveMap: surface(p.earth), emissiveIntensity: 0 });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.135, 48, 32), this.earth);
    ball.position.set(-0.98, 1.345, Z0 + 0.2);
    ball.rotation.set(0.38, 2.4, 0.12);
    ball.castShadow = true;
    ball.userData.act = "globe";
    ball.name = "earth";
    s.add(ball);
    const arc = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.007, 8, 40, Math.PI), brass);
    arc.position.copy(ball.position);
    arc.rotation.z = -Math.PI / 2 - 0.35;
    s.add(arc);
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.082, 0.045, 28), brass);
    foot.position.set(-0.98, 1.16, Z0 + 0.2);
    s.add(foot);
    this.globeL.position.set(-0.98, 1.38, Z0 + 0.42);
    s.add(this.globeL);

    // a solar system on fishing line
    const line = new THREE.LineBasicMaterial({ color: 0x8890a8, transparent: true, opacity: 0.35 });
    const dowel = std({ color: 0x8a6a48, roughness: 0.8 });
    const colours = [0xffb648, 0x7fd1ff, 0xffd98a, 0x6dff9e, 0xff8d6a, 0xc79bff];
    colours.forEach((c, i) => {
      const a = (i / 6) * Math.PI * 2;
      const rr = i === 0 ? 0 : 0.2 + (i % 3) * 0.09;
      const size = [0.068, 0.034, 0.05, 0.04, 0.03, 0.056][i];
      const y = -[0.3, 0.42, 0.3, 0.5, 0.26, 0.4][i];
      const m = std({ color: c, roughness: 0.55, emissive: c, emissiveIntensity: 0 });
      this.planets.push(m);
      const ballP = new THREE.Mesh(new THREE.SphereGeometry(size, 24, 16), m);
      ballP.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr);
      ballP.castShadow = true;
      this.mobile.add(ballP);
      if (i === 5) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(size * 1.7, 0.006, 6, 40), m);
        ring.scale.z = 0.4;
        ring.rotation.x = 1.25;
        ring.position.copy(ballP.position);
        this.mobile.add(ring);
      }
      this.mobile.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([ballP.position.clone(), new THREE.Vector3(ballP.position.x, 0, ballP.position.z)]), line));
    });
    for (const a of [0.52, 1.57, 2.62]) {
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.78, 6), dowel);
      stick.rotation.set(Math.PI / 2, 0, a);
      this.mobile.add(stick);
    }
    this.mobile.position.set(-0.82, TOP - 0.1, -0.95);
    s.add(this.mobile);

    // light from outside, and from the set
    this.moon.position.set(-X - 2.4, 3.6, wz - 0.2);
    this.moon.target.position.set(0.35, 0, wz + 0.25);
    this.moon.castShadow = true;
    this.moon.shadow.mapSize.set(1024, 1024);
    this.moon.shadow.bias = -0.0006;
    this.tvL.position.set(0.42, 0.98, Z0 + 0.62);
    this.tvL.target.position.set(-0.1, 0.75, 1.2);
    this.tvL.castShadow = true;
    this.tvL.shadow.mapSize.set(1024, 1024);
    this.tvL.shadow.bias = -0.0008;
    this.tvL.shadow.camera.near = 0.1;
    s.add(this.moon, this.moon.target, this.tvL, this.tvL.target, new THREE.HemisphereLight(0x5a70b8, 0x2a2440, 0.34));
  }

  private posters: THREE.MeshStandardMaterial[] = [];

  private async furnish() {
    const put = async (name: string, x: number, y: number, z: number, turn: number, k = 1, act?: Act, tint?: number) => {
      const m = await model(name, (mesh) => {
        if (tint !== undefined) {
          const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
          mat.color.setHex(tint);
          mesh.material = mat;
        }
      });
      if (this.dead) return m;
      m.position.set(x, y, z);
      m.rotation.y = turn;
      m.scale.setScalar(k);
      if (act) m.userData.act = act;
      this.scene.add(m);
      return m;
    };
    const tvK = 1.72;
    const tvY = 0.622 * 0.86;
    await Promise.all([
      put("painted_wooden_nightstand", 0.42, 0, Z0 + 0.36, 0, 1.0).then((m) => m.scale.set(1.75, 0.86, 1.25)),
      put("television_02", 0.42, tvY, Z0 + 0.42, 0, tvK, "tv").then((m) => {
        // the picture sits just proud of the glass
        this.screenMat = new THREE.MeshBasicMaterial({ map: this.screen, toneMapped: false });
        this.fit(m);
      }),
      put("painted_wooden_shelves", -0.98, 0, Z0 + 0.02, 0, 1.0),
      put("rubber_duck_toy", -0.98, 0.735, Z0 + 0.17, 0.5, 0.62, "duck").then((m) => {
        this.duck = m;
      }),
      put("alarm_clock_01", -1.1, 0.40, Z0 + 0.17, 0.25, 1.15),
      put("portable_cassette_player", 0.93, tvY + 0.10, Z0 + 0.42, -0.3, 1.45, "tape"),
      put("gamepad", 0.25, 0.012, -1.22, 2.6, 1.25),
      put("cardboard_box_01", 1.72, 0, Z0 + 0.38, -0.35, 1.45),
      put("throw_pillows_01", -1.62, 0, -1.8, 0.7, 1.05),
      put("SchoolChair_01", 1.72, 0, 0.2, -1.9, 0.86),
    ]);
  }

  /** Lay the live picture over the set's own dark glass, wherever the scan put it. */
  private fit(tv: THREE.Object3D) {
    const k = tv.scale.x;
    const geo = new THREE.PlaneGeometry(0.292 * k, 0.222 * k, 20, 16);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / (0.146 * k);
      const v = p.getY(i) / (0.111 * k);
      p.setZ(i, -(u * u + v * v) * 0.0085 * k);
      // rounded corners, by pulling them in
      const e = Math.max(0, Math.abs(u) + Math.abs(v) - 1.72);
      p.setX(i, p.getX(i) * (1 - e * 0.16));
      p.setY(i, p.getY(i) * (1 - e * 0.16));
    }
    const face = new THREE.Mesh(geo, this.screenMat);
    face.position.set(tv.position.x, tv.position.y + 0.245 * k, tv.position.z + 0.1305 * k);
    face.userData.act = "tv";
    face.name = "screen";
    this.scene.add(face);
  }

  // ---- the stars -----------------------------------------------------------

  setStars(list: Stuck[]) {
    this.list = list;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const pos = new THREE.Vector3();
    const cells = this.stars.geometry.getAttribute("cell") as THREE.InstancedBufferAttribute;
    const cellsH = this.halos.geometry.getAttribute("cell") as THREE.InstancedBufferAttribute;
    list.slice(0, 400).forEach((st, i) => {
      const off = 0.006;
      if (st.on === "c") {
        pos.set(st.u, TOP - off, st.v);
        e.set(Math.PI / 2, 0, st.turn, "XYZ");
      } else if (st.on === "f") {
        pos.set(st.u, st.v, Z0 + off);
        e.set(0, 0, st.turn);
      } else {
        const side = st.on === "l" ? -1 : 1;
        pos.set(side * (X - off), st.v, st.u);
        e.set(0, (-side * Math.PI) / 2, st.turn, "YXZ");
      }
      q.setFromEuler(e);
      this.stars.setMatrixAt(i, m.compose(pos, q, new THREE.Vector3(st.size, st.size, 1).multiplyScalar(1.9)));
      this.halos.setMatrixAt(i, m.compose(pos, q, new THREE.Vector3(1, 1, 1).multiplyScalar(st.size * 4.2)));
      cells.setX(i, st.shape);
      cellsH.setX(i, st.shape);
    });
    this.stars.count = this.halos.count = Math.min(400, list.length);
    this.stars.instanceMatrix.needsUpdate = true;
    this.halos.instanceMatrix.needsUpdate = true;
    this.stars.computeBoundingSphere();
    cells.needsUpdate = true;
    cellsH.needsUpdate = true;
  }

  // ---- hands and eyes --------------------------------------------------------

  look(dx: number, dy: number) {
    this.toYaw = Math.max(-1.05, Math.min(1.05, this.toYaw + dx * 0.0016));
    this.toPitch = Math.max(-0.42, Math.min(1.12, this.toPitch + dy * 0.0016));
  }

  squeak() {
    this.squash = 1;
  }

  pick(x: number, y: number): Hit | null {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x / 1600) * 2 - 1, 1 - (y / 900) * 2), this.camera);
    for (const h of ray.intersectObjects(this.scene.children, true)) {
      if (h.object === this.halos || h.object instanceof THREE.Line) continue;
      let o: THREE.Object3D | null = h.object;
      while (o && !o.userData.act) o = o.parent;
      if (!o) return null;
      const act = o.userData.act as Act;
      if (act === "star") return { act, star: h.instanceId };
      if (act === "wall") {
        const on = o.userData.on as Stuck["on"];
        const p = h.point;
        return { act, at: { on, u: on === "l" || on === "r" ? p.z : p.x, v: on === "c" ? p.z : p.y } };
      }
      return { act };
    }
    return null;
  }

  private frame = () => {
    if (this.dead) return;
    const t = (performance.now() - this.t0) / 1000;
    const dt = Math.min(0.05, t - this.last);
    this.last = t;
    const ease = (from: number, to: number, rate: number) => from + (to - from) * (1 - Math.exp(-dt * rate));

    this.yaw = ease(this.yaw, this.toYaw, 9);
    this.pitch = ease(this.pitch, this.toPitch, 9);
    this.camera.position.set(-0.12, 1.34 + Math.sin(t * 0.9) * 0.004, 1.85);
    this.camera.rotation.set(this.pitch, -this.yaw, 0);

    const L = this.level;
    L.lamp = ease(L.lamp, this.lights.lamp ? 1 : 0, this.lights.lamp ? 14 : 9);
    const strike = this.lights.uv && L.uv < 0.8 ? (Math.sin(t * 70) > 0.1 ? 1 : 0.2) : 1;
    L.uv = ease(L.uv, this.lights.uv ? 1 : 0, 4);
    L.globe = ease(L.globe, this.lights.globe ? 1 : 0, 7);

    // phosphorescence: quick to fill, slow to forget
    if (L.lamp > 0.5) this.charge = ease(this.charge, 1, 0.9);
    else if (L.uv > 0.5) this.charge = ease(this.charge, 1, 0.6);
    else this.charge = 0.16 + (this.charge - 0.16) * Math.exp(-dt / 75);

    this.lampL.intensity = L.lamp * 17;
    this.uvL.intensity = L.uv * strike * 5.4;
    this.uvFill.intensity = L.uv * strike * 0.62;
    this.globeL.intensity = L.globe * 1.9;
    this.bulb.emissiveIntensity = L.lamp * 1.3;
    this.tubeMat.color.setRGB(0.1 + L.uv * strike * 1.35, 0.06 + L.uv * strike * 0.62, 0.2 + L.uv * strike * 3.1);
    this.carpet.emissiveIntensity = L.uv * strike * 0.62 * (1 - L.lamp * 0.8);
    this.earth.emissiveIntensity = L.globe * 1.05;
    for (const p of this.posters) p.emissiveIntensity = L.uv * strike * 0.13 * (1 - L.lamp);
    const seen = 1 - L.lamp * 0.93;
    this.starMat.emissiveIntensity = this.charge * seen * (0.95 + L.uv * 0.5);
    this.haloMat.opacity = this.charge * seen * 0.17;
    for (const p of this.planets) p.emissiveIntensity = this.charge * seen * 0.34;
    this.bloom.strength = 0.42 - L.lamp * 0.3;

    if (this.screenMat) {
      if (this.tube.paint(this.channel, t)) this.screen.needsUpdate = true;
      const g = this.tube.glow;
      this.tvL.color.setRGB(g.r + 0.02, g.g + 0.02, g.b + 0.03);
      this.tvL.intensity = this.channel < 0 && g.r === 0 ? 0 : 15;
    }

    // someone on the landing
    if (t > this.nextVisit) {
      this.visit = t;
      this.nextVisit = t + 70 + Math.random() * 80;
      this.onVisit();
    }
    const v = t - this.visit;
    const hall = v < 9 ? Math.min(1, v * 6) * Math.min(1, (9 - v) * 3) : 0;
    this.hall.intensity = 0.03 + hall * 0.8;
    this.hallStrip.color.setRGB(0.05 + hall * 1.6, 0.03 + hall * 0.98, 0.02 + hall * 0.46);
    for (const s of this.shoes) {
      const walk = v < 4.4 ? (v - 1.2) * 0.42 - 0.62 : v < 6 ? 0.1 : 0.1 + (v - 6) * 0.42;
      const k = s.userData.k as number;
      s.position.z = -1.28 + walk + k * 0.17 + (v < 3 || v > 6 ? Math.sin(v * 5 + k * Math.PI) * 0.05 : 0);
      s.visible = v > 1 && v < 8.4 && Math.abs(s.position.z + 1.28) < 0.34;
    }

    this.curtainAt = ease(this.curtainAt, this.curtainOpen ? 1 : 0, 3.4);
    for (const c of this.curtains) {
      const side = c.userData.side as number;
      const w = 0.86 - this.curtainAt * 0.52;
      c.scale.x = w;
      c.position.z = -0.95 + side * (0.86 - w / 2) + Math.sin(t * 0.7 + side) * 0.004;
    }

    this.mobile.rotation.y = t * 0.11;
    if (this.duck) {
      this.squash *= Math.exp(-dt * 7);
      const q = this.squash * Math.cos(this.squash * 9);
      this.duck.scale.set(0.62 * (1 + q * 0.16), 0.62 * (1 - q * 0.26), 0.62 * (1 + q * 0.16));
    }
    this.composer.render();
    this.raf = requestAnimationFrame(this.frame);
  };

  dispose() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.composer.dispose();
    release(this.scene, this.renderer);
    this.renderer.domElement.remove();
  }
}
