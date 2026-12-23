import * as THREE from "three";
import { model, painted, release, surface } from "@/lib/three-kit";
import { atlas, board, crayon, cutOut, worksheet } from "./paper";

/** Room 12, in metres, from the third desk back. The windows are on your left, facing the sun. */

export type Act = "clock" | "desk" | "tool" | "door" | "throw" | "apple";
export type Tool = "pencil" | "blue" | "red" | "rubber";
export interface Hit {
  act: Act;
  tool?: Tool;
  /** on your own desk, 0..1 */
  uv?: [number, number];
  point?: THREE.Vector3;
}

export interface Pics {
  tex: (n: number) => string;
  nrm: (n: number) => string;
  rough: string;
  field: string;
  sky: string;
  map: string;
  prints: string[];
}

const X = 3.7;
const Z0 = -4.3;
const Z1 = 3.4;
const TOP = 3.05;
const WINDOWS = [-3.05, -1.35, 0.35, 2.05];
const WIN = { w: 1.42, y0: 0.98, y1: 2.72 };
/** the way the light is travelling */
const SUN = new THREE.Vector3(0.86, -0.36, -0.24).normalize();
const COLS = [-2.35, -0.95, 0.45, 1.85];
const ROWS = [-1.75, -0.45, 0.85];
const MINE = new THREE.Vector3(0.45, 0, 2.15);
/** the writing surface of the scanned desk */
export const DESK = { w: 0.7, d: 0.52, y: 0.886 };

interface Plane3 {
  mesh: THREE.Mesh;
  v: THREE.Vector3;
  roll: number;
  down: boolean;
}

export class Classroom {
  /** seconds past midnight on the wall clock */
  time = 15 * 3600 + 27 * 60 + 12;
  rate = 2;
  lean = false;
  gone = false;
  onBell: () => void = () => {};
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(56, 16 / 9, 0.05, 80);
  private raf = 0;
  private dead = false;
  private t0 = performance.now();
  private last = 0;
  private yaw = 0;
  private pitch = 0;
  private toYaw = -0.08;
  private toPitch = -0.02;
  private leanAt = 0;
  private leave = 0;
  private hands: THREE.Object3D[] = [];
  private door = new THREE.Group();
  private doorAt = 0;
  private hall = new THREE.PointLight(0xffd9a0, 0, 6, 1.4);
  private dust: THREE.Points;
  private dustSeed: Float32Array;
  private planes: Plane3[] = [];
  private paperGeo: THREE.BufferGeometry;
  private paperMat = new THREE.MeshStandardMaterial({ color: 0xfaf4e4, roughness: 0.9, side: THREE.DoubleSide });
  private tools = new Map<Tool, THREE.Object3D>();
  private held: Tool = "pencil";
  private ringing = false;
  readonly ink: THREE.CanvasTexture;

  constructor(host: HTMLElement, pics: Pics, desk: HTMLCanvasElement) {
    const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer = r;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.12;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    // nothing that casts a shadow in here moves
    r.shadowMap.autoUpdate = false;
    r.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    host.appendChild(r.domElement);
    this.camera.rotation.order = "YXZ";
    this.scene.fog = new THREE.FogExp2(0xffb877, 0.018);

    this.ink = new THREE.CanvasTexture(desk);
    this.ink.colorSpace = THREE.SRGBColorSpace;
    this.ink.anisotropy = 8;

    // a dart, folded from exercise paper
    const g = new THREE.BufferGeometry();
    const v = [0, 0, -0.16, 0.085, 0.022, 0.12, 0.006, 0.02, 0.12, 0, 0, -0.16, 0.006, 0.02, 0.12, 0, -0.045, 0.12, 0, 0, -0.16, -0.006, 0.02, 0.12, -0.085, 0.022, 0.12, 0, 0, -0.16, 0, -0.045, 0.12, -0.006, 0.02, 0.12];
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    this.paperGeo = g;

    const n = 700;
    this.dustSeed = new Float32Array(n * 3);
    const dg = new THREE.BufferGeometry();
    for (let i = 0; i < n * 3; i++) this.dustSeed[i] = Math.random();
    dg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    dg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const speck = painted(32, 32, (c) => {
      const f = c.createRadialGradient(16, 16, 0, 16, 16, 16);
      f.addColorStop(0, "#fff");
      f.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = f;
      c.fillRect(0, 0, 32, 32);
    });
    this.dust = new THREE.Points(dg, new THREE.PointsMaterial({ size: 0.016, map: speck, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.dust.frustumCulled = false;
    this.scene.add(this.dust);

    this.build(pics);
    void this.furnish();
    this.resize(1);
    this.raf = requestAnimationFrame(this.frame);
  }

  resize(k: number) {
    this.renderer.setPixelRatio(Math.min(1.25, Math.max(0.7, k)));
    this.renderer.setSize(1600, 900, false);
  }

  private std(o: THREE.MeshStandardMaterialParameters) {
    return new THREE.MeshStandardMaterial(o);
  }

  private add(m: THREE.Mesh, x: number, y: number, z: number, cast = true) {
    m.position.set(x, y, z);
    m.castShadow = cast;
    m.receiveShadow = true;
    this.scene.add(m);
    return m;
  }

  private box(w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, cast = true) {
    return this.add(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m), x, y, z, cast);
  }

  private build(p: Pics) {
    const s = this.scene;
    const depth = Z1 - Z0;
    const mid = (Z0 + Z1) / 2;

    // the floor: strip maple under forty coats of polish
    const wood = this.std({
      map: surface(p.tex(1), 4.2, 4.4),
      normalMap: surface(p.nrm(1), 4.2, 4.4, true),
      normalScale: new THREE.Vector2(0.4, 0.4),
      roughnessMap: surface(p.rough, 4.2, 4.4, true),
      roughness: 0.75,
      color: 0xf2c896,
    });
    const floor = this.add(new THREE.Mesh(new THREE.PlaneGeometry(X * 2, depth), wood), 0, 0, mid, false);
    floor.rotation.x = -Math.PI / 2;

    const tiles = this.std({ map: surface(p.tex(3), 3, 3.2), normalMap: surface(p.nrm(3), 3, 3.2, true), roughness: 1, color: 0xf0e2cb });
    const ceil = this.add(new THREE.Mesh(new THREE.PlaneGeometry(X * 2, depth), tiles), 0, TOP, mid, false);
    ceil.rotation.x = Math.PI / 2;
    const troffer = this.std({ color: 0xf6efe0, roughness: 0.5, emissive: 0xffe9c8, emissiveIntensity: 0.12 });
    for (const x of [-1.7, 1.7]) for (const z of [-2.6, 0.2]) this.box(0.58, 0.03, 1.18, troffer, x, TOP - 0.01, z, false);

    // painted blockwork, cream above and duck-egg below, with the line every school has
    const block = (w: number, h: number, colour: number) =>
      this.std({ map: surface(p.tex(2), w / 1.9, h / 1.9), normalMap: surface(p.nrm(2), w / 1.9, h / 1.9, true), normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.6, color: colour });
    const CREAM = 0xf3e3c3;
    const EGG = 0x9fb9a6;
    const LINE = 1.12;
    const wallAt = (w: number, x: number, z: number, turn: number) => {
      const lo = this.add(new THREE.Mesh(new THREE.PlaneGeometry(w, LINE), block(w, LINE, EGG)), x, LINE / 2, z, false);
      const hi = this.add(new THREE.Mesh(new THREE.PlaneGeometry(w, TOP - LINE), block(w, TOP - LINE, CREAM)), x, LINE + (TOP - LINE) / 2, z, false);
      lo.rotation.y = turn;
      hi.rotation.y = turn;
    };
    wallAt(X * 2, 0, Z0, 0);
    wallAt(depth, X, mid, -Math.PI / 2);
    wallAt(X * 2, 0, Z1, Math.PI);

    // the window wall: solid, with four holes, and it is what cuts the light into bars
    const sh = new THREE.Shape([new THREE.Vector2(-depth / 2, 0), new THREE.Vector2(depth / 2, 0), new THREE.Vector2(depth / 2, TOP), new THREE.Vector2(-depth / 2, TOP)]);
    for (const z of WINDOWS) {
      const c = -(z - mid);
      sh.holes.push(new THREE.Path([new THREE.Vector2(c - WIN.w / 2, WIN.y0), new THREE.Vector2(c - WIN.w / 2, WIN.y1), new THREE.Vector2(c + WIN.w / 2, WIN.y1), new THREE.Vector2(c + WIN.w / 2, WIN.y0)]));
    }
    const wl = block(1, 1, CREAM);
    wl.map?.repeat.set(1 / 1.9, 1 / 1.9);
    wl.normalMap?.repeat.set(1 / 1.9, 1 / 1.9);
    wl.side = THREE.DoubleSide;
    wl.shadowSide = THREE.DoubleSide;
    const lw = this.add(new THREE.Mesh(new THREE.ShapeGeometry(sh), wl), -X, 0, mid);
    lw.rotation.y = Math.PI / 2;
    const trim = this.std({ color: 0xe9dcc4, roughness: 0.45 });
    for (const z of WINDOWS) {
      const h = WIN.y1 - WIN.y0;
      const cy = (WIN.y0 + WIN.y1) / 2;
      for (const k of [-1, 0, 1]) this.box(0.07, h, k ? 0.06 : 0.04, trim, -X, cy, z + (k * WIN.w) / 2);
      for (const y of [WIN.y0, WIN.y0 + h * 0.36, WIN.y1]) this.box(0.07, 0.05, WIN.w, trim, -X, y, z);
      this.box(0.24, 0.035, WIN.w + 0.12, trim, -X + 0.11, WIN.y0 - 0.02, z);
      // a blind, let down unevenly, as they all are
      const drop = [0.28, 0.5, 0.2, 0.36][WINDOWS.indexOf(z)];
      const blind = this.std({ color: 0xf1dcae, roughness: 1, emissive: 0xffb35c, emissiveIntensity: 0.32, side: THREE.DoubleSide });
      this.box(0.012, drop, WIN.w - 0.05, blind, -X + 0.05, WIN.y1 - drop / 2, z);
    }
    this.box(0.24, 0.62, depth - 0.4, this.std({ color: 0xc8c0a8, roughness: 0.6 }), -X + 0.13, 0.31, mid);

    // outside: the ball field with the sun going down on it, and the rest of the sky
    const field = new THREE.Mesh(new THREE.PlaneGeometry(30, 19.8), new THREE.MeshBasicMaterial({ map: surface(p.field), color: 0xffd9b0, fog: false, toneMapped: false }));
    field.rotation.y = Math.PI / 2;
    field.position.set(-X - 13, 3.0, -7);
    s.add(field);
    const dome = surface(p.sky);
    const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 40, 20), new THREE.MeshBasicMaterial({ map: dome, side: THREE.BackSide, fog: false, color: 0xffcf9e }));
    sky.rotation.y = 1.7;
    s.add(sky);

    // skirting and the line
    const dark = this.std({ color: 0x4a3a2c, roughness: 0.6 });
    this.box(X * 2, 0.13, 0.02, dark, 0, 0.065, Z0 + 0.01, false);
    this.box(0.02, 0.13, depth, dark, X - 0.01, 0.065, mid, false);
    const stripe = this.std({ color: 0x5d7a68, roughness: 0.5 });
    this.box(X * 2, 0.035, 0.008, stripe, 0, LINE, Z0 + 0.005, false);
    this.box(0.008, 0.035, depth, stripe, X - 0.005, LINE, mid, false);

    // the board
    const oak = this.std({ map: surface(p.tex(1), 1, 0.1), roughness: 0.5, color: 0xd09a62 });
    const bw = 3.9;
    const bh = 1.28;
    const by = 1.62;
    const bx = -0.55;
    const chalk = board();
    this.add(new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), this.std({ map: chalk, normalMap: surface(p.nrm(5), 2, 0.7, true), normalScale: new THREE.Vector2(0.25, 0.25), roughness: 0.92 })), bx, by, Z0 + 0.035, false);
    this.box(bw + 0.14, 0.07, 0.06, oak, bx, by + bh / 2 + 0.035, Z0 + 0.03, false);
    this.box(bw + 0.14, 0.05, 0.13, oak, bx, by - bh / 2 - 0.025, Z0 + 0.065, false);
    for (const k of [-1, 1]) this.box(0.07, bh, 0.06, oak, bx + k * (bw / 2 + 0.035), by, Z0 + 0.03, false);
    const stick = (x: number, c: number) => {
      const m = this.add(new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.075, 8), this.std({ color: c, roughness: 1 })), x, by - bh / 2 + 0.008, Z0 + 0.1);
      m.rotation.z = Math.PI / 2;
    };
    stick(-0.9, 0xffffff);
    stick(-0.76, 0xffe28a);
    stick(0.3, 0xffb3c4);
    this.box(0.14, 0.045, 0.05, this.std({ color: 0x3c3a40, roughness: 1 }), 0.62, by - bh / 2 + 0.025, Z0 + 0.1);

    // things pinned up: the world, a corkboard, a term of work
    const cork = this.std({ map: surface(p.tex(4), 1.6, 1), normalMap: surface(p.nrm(4), 1.6, 1, true), roughness: 1 });
    const cw = 2.5;
    const ch = 1.25;
    const cz = -0.35;
    const cy = 1.83;
    const cb = this.add(new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), cork), X - 0.02, cy, cz, false);
    cb.rotation.y = -Math.PI / 2;
    for (const k of [-1, 1]) {
      this.box(0.03, 0.045, cw + 0.09, oak, X - 0.015, cy + (k * ch) / 2, cz, false);
      this.box(0.03, ch, 0.045, oak, X - 0.015, cy, cz + (k * cw) / 2, false);
    }
    const sheets: [THREE.Texture, number, number, number, number, number][] = [
      [crayon(0), -0.9, 0.24, 0.42, 0.32, 0.05],
      [surface(p.prints[0]), -0.36, 0.3, 0.3, 0.24, -0.06],
      [crayon(1), 0.16, 0.22, 0.42, 0.32, -0.03],
      [worksheet(), 0.74, 0.18, 0.31, 0.43, 0.04],
      [surface(p.prints[1]), -0.98, -0.28, 0.28, 0.28, -0.04],
      [crayon(2), -0.42, -0.26, 0.42, 0.32, 0.035],
      [surface(p.prints[2]), 0.12, -0.3, 0.32, 0.24, 0.05],
      [cutOut(), 0.72, -0.36, 0.58, 0.24, -0.015],
    ];
    const pins = [0xd8362f, 0x2f6fd8, 0xf0c02c, 0x3a9b4a];
    sheets.forEach(([tex, dz, dy, w, h, tilt], i) => {
      const m = this.add(new THREE.Mesh(new THREE.PlaneGeometry(w, h), this.std({ map: tex, roughness: 0.9 })), X - 0.028, cy + dy, cz + dz, false);
      m.rotation.set(0, -Math.PI / 2, 0);
      m.rotateZ(tilt);
      const pin = this.add(new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 8), this.std({ color: pins[i % 4], roughness: 0.3 })), X - 0.034, cy + dy + h / 2 - 0.025, cz + dz, false);
      pin.name = "pin";
    });
    const world = this.add(new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.65), this.std({ map: atlas(p.map), roughness: 0.75 })), 2.72, 2.06, Z0 + 0.02, false);
    world.rotation.z = 0.008;
    this.box(1.36, 0.025, 0.025, dark, 2.72, 2.395, Z0 + 0.03, false);

    // the door, at the front on the right, and the corridor behind it
    const dz = -3.32;
    const dw = 0.95;
    const dh = 2.12;
    this.box(0.06, dh + 0.09, 0.08, oak, X - 0.02, dh / 2, dz - dw / 2 - 0.03, false);
    this.box(0.06, dh + 0.09, 0.08, oak, X - 0.02, dh / 2, dz + dw / 2 + 0.03, false);
    this.box(0.06, 0.09, dw + 0.14, oak, X - 0.02, dh + 0.04, dz, false);
    const way = new THREE.Mesh(new THREE.PlaneGeometry(dw, dh), new THREE.MeshBasicMaterial({ color: 0xffdba0, fog: false }));
    way.rotation.y = -Math.PI / 2;
    way.position.set(X - 0.012, dh / 2, dz);
    s.add(way);
    const grained = surface(p.tex(1), 0.6, 1);
    grained.rotation = Math.PI / 2;
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.045, dh, dw), this.std({ map: grained, normalMap: surface(p.nrm(1), 0.5, 1, true), normalScale: new THREE.Vector2(0.2, 0.2), roughness: 0.42, color: 0xd8a068 }));
    leaf.position.set(0, dh / 2, dw / 2);
    leaf.receiveShadow = true;
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.66, 0.16), new THREE.MeshStandardMaterial({ color: 0xffe3b4, emissive: 0xffc67a, emissiveIntensity: 0.55, roughness: 0.2 }));
    pane.position.set(0, 1.52, dw - 0.17);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.034, 18, 12), this.std({ color: 0xc79a4b, metalness: 0.9, roughness: 0.25 }));
    knob.position.set(-0.07, 1.0, dw - 0.09);
    this.door.add(leaf, pane, knob);
    this.door.position.set(X - 0.035, 0, dz - dw / 2);
    this.door.userData.act = "door";
    way.userData.act = "door";
    s.add(this.door);
    this.hall.position.set(X - 0.3, 1.5, dz);
    s.add(this.hall);

    // light
    const sun = new THREE.DirectionalLight(0xffb465, 8.4);
    sun.position.copy(SUN).multiplyScalar(-14).add(new THREE.Vector3(0, 1.1, -0.4));
    sun.target.position.set(0, 1.1, -0.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(3072, 3072);
    const sc = sun.shadow.camera;
    sc.left = -5.2;
    sc.right = 5.2;
    sc.top = 3.4;
    sc.bottom = -4.2;
    sc.near = 2;
    sc.far = 30;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.012;
    sun.shadow.radius = 2.4;
    s.add(sun, sun.target);
    s.add(new THREE.HemisphereLight(0xdfe4ff, 0xd79a62, 1.75));
    // what comes back off the floor and the far wall
    const bounce = new THREE.PointLight(0xffb878, 6, 9, 1.3);
    bounce.position.set(1.4, 0.7, -0.6);
    s.add(bounce);

    // the light itself, standing in the chalk dust
    const fade = painted(64, 64, (c) => {
      const g = c.createLinearGradient(0, 0, 64, 0);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.35, "rgba(255,255,255,.5)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
      c.globalCompositeOperation = "destination-in";
      const v = c.createLinearGradient(0, 0, 0, 64);
      v.addColorStop(0, "rgba(0,0,0,.0)");
      v.addColorStop(0.18, "#000");
      v.addColorStop(0.82, "#000");
      v.addColorStop(1, "rgba(0,0,0,.0)");
      c.fillStyle = v;
      c.fillRect(0, 0, 64, 64);
    });
    const shaft = new THREE.MeshBasicMaterial({ map: fade, color: 0xffb060, transparent: true, opacity: 0.075, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false });
    const L = 5.4;
    WINDOWS.forEach((z, wi) => {
      const top = WIN.y1 - [0.28, 0.5, 0.2, 0.36][wi];
      for (let i = 0; i < 6; i++) {
        const z0 = z - WIN.w / 2 + ((i + 0.5) / 6) * WIN.w;
        const g = new THREE.BufferGeometry();
        const a = new THREE.Vector3(-X, WIN.y0, z0);
        const b = new THREE.Vector3(-X, top, z0);
        const c = b.clone().addScaledVector(SUN, L);
        const d = a.clone().addScaledVector(SUN, L);
        g.setAttribute("position", new THREE.Float32BufferAttribute([a, b, c, a, c, d].flatMap((q) => [q.x, q.y, q.z]), 3));
        g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0], 2));
        const m = new THREE.Mesh(g, shaft);
        m.userData.air = true;
        s.add(m);
      }
    });

    // your desk, seen from above: everything ever written on it
    const top = new THREE.Mesh(new THREE.PlaneGeometry(DESK.w, DESK.d), new THREE.MeshStandardMaterial({ map: this.ink, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }));
    top.rotation.x = -Math.PI / 2;
    top.position.set(MINE.x, DESK.y, MINE.z);
    top.receiveShadow = true;
    top.userData.act = "desk";
    s.add(top);
  }

  private async furnish() {
    const [desk, chair, clock, apple, teacher, plant, notebook, pens, notes] = await Promise.all(
      ["SchoolDesk_01", "SchoolChair_01", "wall_clock", "food_apple_01", "metal_office_desk", "potted_plant_04", "binder_notebook", "stationery_supplies", "office_notepads"].map((n) => model(n)),
    );
    if (this.dead) return;
    const s = this.scene;
    const seat = (x: number, z: number, i: number) => {
      const d = desk.clone();
      d.position.set(x, 0, z);
      d.rotation.y = Math.sin(i * 7.3) * 0.045;
      s.add(d);
      const c = chair.clone();
      const out = i % 5 === 2 ? 0.2 : 0;
      c.position.set(x + Math.sin(i * 5.1) * 0.05 + out, 0, z + 0.5 + out * 0.7);
      c.rotation.y = Math.PI + Math.sin(i * 3.7) * 0.14 + out * 2.2;
      s.add(c);
    };
    let i = 0;
    for (const z of ROWS) for (const x of COLS) seat(x, z, i++);
    for (const x of COLS) if (x !== MINE.x) seat(x, MINE.z, i++);
    const mine = desk.clone();
    mine.position.copy(MINE);
    mine.traverse((o) => (o.userData.act = "desk"));
    s.add(mine);

    clock.position.set(-0.55, 2.62, Z0 + 0.005);
    clock.scale.setScalar(1.5);
    clock.traverse((o) => {
      o.userData.act = "clock";
      if (/hand/.test(o.name)) o.visible = false;
    });
    s.add(clock);
    const ink = new THREE.MeshStandardMaterial({ color: 0x17150f, roughness: 0.4 });
    const red = new THREE.MeshStandardMaterial({ color: 0xc0281c, roughness: 0.4 });
    for (const [w, h, m, z] of [[0.013, 0.112, ink, 0.052], [0.009, 0.17, ink, 0.056], [0.004, 0.18, red, 0.06]] as const) {
      const pivot = new THREE.Group();
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.002), m);
      bar.position.y = h * 0.4;
      pivot.add(bar);
      pivot.position.set(-0.55, 2.62, Z0 + z);
      pivot.userData.act = "clock";
      this.hands.push(pivot);
      s.add(pivot);
    }

    const put = (o: THREE.Object3D, x: number, y: number, z: number, turn = 0, k = 1) => {
      o.position.set(x, y, z);
      o.rotation.y = turn;
      o.scale.setScalar(k);
      s.add(o);
      return o;
    };
    put(teacher, 2.15, 0, -2.95, Math.PI + 0.06, 0.86);
    const ty = 0.79 * 0.86;
    put(apple, 1.62, ty, -2.86, 0.4, 1.25).traverse((o) => (o.userData.act = "apple"));
    put(plant, 2.78, ty, -3.0, 1, 1.35);
    put(notebook, 1.98, ty, -2.86, -0.25, 1.15);
    put(plant.clone(), -X + 0.16, 0.63, -2.2, 2, 1.25);
    // a sheet or two left behind on other people's desks
    const sheet = notes.getObjectByName("office_notepads_a4_a");
    if (sheet)
      [[-0.95, -0.45, 0.3], [1.85, 0.85, -0.5], [-2.35, 0.85, 0.9], [0.45, 0.85, -0.2]].forEach(([x, z, a]) => {
        const holder = new THREE.Group();
        const c = sheet.clone();
        c.position.set(0, 0, 0);
        holder.add(c);
        put(holder, x + 0.05, DESK.y, z, a, 0.86);
      });

    // the pens, across the top of your desk
    const lay = (tool: Tool, name: string, dx: number, dz: number, turn: number) => {
      const o = pens.getObjectByName(name);
      if (!o) return;
      const box = new THREE.Box3().setFromObject(o);
      const c = box.getCenter(new THREE.Vector3());
      const g = new THREE.Group();
      const copy = o.clone();
      copy.applyMatrix4(new THREE.Matrix4());
      copy.position.sub(c);
      copy.position.y += (box.max.y - box.min.y) / 2;
      g.add(copy);
      g.traverse((q) => {
        q.userData.act = "tool";
        q.userData.tool = tool;
      });
      // a fatter thing to aim at than a pencil
      const pad = new THREE.Mesh(new THREE.BoxGeometry(tool === "rubber" ? 0.06 : 0.16, 0.02, 0.034), new THREE.MeshBasicMaterial({ visible: false }));
      pad.userData = { act: "tool", tool };
      g.add(pad);
      put(g, MINE.x + dx, DESK.y + 0.001, MINE.z + dz, turn, 1);
      this.tools.set(tool, g);
    };
    lay("pencil", "stationery_supplies_pencil_used", -0.21, -0.225, 0.04);
    lay("blue", "stationery_supplies_pen_blue", -0.03, -0.225, -0.05);
    lay("red", "stationery_supplies_pen_red", 0.15, -0.225, 0.03);
    lay("rubber", "stationery_supplies_eraser", 0.285, -0.22, 0.25);
    this.hold("pencil");
    this.renderer.shadowMap.needsUpdate = true;
    window.setTimeout(() => {
      if (!this.dead) this.renderer.shadowMap.needsUpdate = true;
    }, 900);
  }

  hold(tool: Tool) {
    this.held = tool;
    for (const [k, o] of this.tools) o.position.y = DESK.y + (k === tool ? 0.022 : 0.001);
  }

  look(dx: number, dy: number) {
    if (this.lean) return;
    this.toYaw = Math.max(-1.15, Math.min(1.15, this.toYaw + dx * 0.0016));
    this.toPitch = Math.max(-0.6, Math.min(0.5, this.toPitch + dy * 0.0016));
  }

  /** Turn to face something, rather than being left to find it. */
  face(yaw: number, pitch: number) {
    this.toYaw = yaw;
    this.toPitch = pitch;
  }

  /** On your feet and out of the door. */
  go() {
    this.lean = false;
    this.gone = true;
    this.doorAt = 1;
  }

  open() {
    this.doorAt = 1;
  }

  pick(x: number, y: number): Hit | null {
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((x / 1600) * 2 - 1, 1 - (y / 900) * 2), this.camera);
    for (const h of ray.intersectObjects(this.scene.children, true)) {
      if (h.object.userData.air || h.object === this.dust) continue;
      let o: THREE.Object3D | null = h.object;
      while (o && !o.userData.act) o = o.parent;
      const act = (o?.userData.act as Act | undefined) ?? "throw";
      const uv = h.uv && h.object.userData.act === "desk" && h.object instanceof THREE.Mesh && h.object.geometry instanceof THREE.PlaneGeometry ? ([h.uv.x, 1 - h.uv.y] as [number, number]) : undefined;
      return { act, tool: o?.userData.tool as Tool | undefined, uv, point: h.point };
    }
    return null;
  }

  /** A paper dart, from your hand, more or less at what you pointed at. */
  throwAt(target: THREE.Vector3) {
    if (this.planes.length >= 40) {
      const old = this.planes.shift();
      if (old) this.scene.remove(old.mesh);
    }
    const mesh = new THREE.Mesh(this.paperGeo, this.paperMat);
    const from = this.camera.position.clone().add(new THREE.Vector3(0.22, -0.12, -0.25).applyEuler(this.camera.rotation));
    mesh.position.copy(from);
    const v = target.clone().sub(from);
    const d = v.length();
    v.normalize().multiplyScalar(3.1);
    v.y += Math.min(1.5, d * 0.2);
    this.scene.add(mesh);
    this.planes.push({ mesh, v, roll: (Math.random() - 0.5) * 1.2, down: false });
  }

  private frame = () => {
    if (this.dead) return;
    const t = (performance.now() - this.t0) / 1000;
    const dt = Math.min(0.05, t - this.last);
    this.last = t;
    const ease = (a: number, b: number, k: number) => a + (b - a) * (1 - Math.exp(-dt * k));

    // the clock
    const BELL = 15.5 * 3600;
    const before = this.time;
    this.time += dt * (this.time < BELL ? this.rate : 1);
    if (before < BELL && this.time >= BELL) {
      this.time = BELL;
      this.rate = 1;
      this.ringing = true;
      this.onBell();
      window.setTimeout(() => {
        this.ringing = false;
      }, 3200);
    }
    if (this.hands.length === 3) {
      const sec = this.rate > 8 ? this.time : Math.floor(this.time);
      this.hands[0].rotation.z = -((this.time / 43200) % 1) * Math.PI * 2;
      this.hands[1].rotation.z = -((this.time / 3600) % 1) * Math.PI * 2;
      this.hands[2].rotation.z = -((sec % 60) / 60) * Math.PI * 2;
    }

    this.yaw = ease(this.yaw, this.gone ? 0.62 : this.toYaw, this.gone ? 2.2 : 8);
    this.pitch = ease(this.pitch, this.gone ? -0.05 : this.toPitch, 8);
    this.leanAt = ease(this.leanAt, this.lean ? 1 : 0, 5);
    this.leave = ease(this.leave, this.gone ? 1 : 0, 0.75);
    const k = this.leanAt * this.leanAt * (3 - 2 * this.leanAt);
    const shake = this.ringing ? Math.sin(t * 90) * 0.0012 : 0;
    const sit = new THREE.Vector3(MINE.x + 0.02, 1.36 + shake, MINE.z + 0.68);
    const over = new THREE.Vector3(MINE.x, 1.36, MINE.z + 0.09);
    this.camera.position.lerpVectors(sit, over, k);
    if (this.leave > 0.001) this.camera.position.lerp(new THREE.Vector3(2.5, 1.55, -2.9), Math.min(1, this.leave * 1.08));
    if (this.gone) this.camera.position.y += Math.sin(t * 8) * 0.012;
    this.camera.rotation.set(this.pitch * (1 - k) + (-Math.PI / 2 + 0.2) * k, -this.yaw * (1 - k), 0);

    this.door.rotation.y = ease(this.door.rotation.y, this.doorAt ? -1.5 : 0, 2.2);
    this.hall.intensity = ease(this.hall.intensity, this.doorAt ? 9 : 0, 2);

    // dust shows only where the sun is
    const pos = this.dust.geometry.attributes.position as THREE.BufferAttribute;
    const col = this.dust.geometry.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const a = this.dustSeed[i * 3];
      const b = this.dustSeed[i * 3 + 1];
      const c = this.dustSeed[i * 3 + 2];
      const x = -X + ((a + t * 0.004 * (0.4 + c)) % 1) * X * 2 + Math.sin(t * 0.3 + b * 40) * 0.05;
      const y = 0.2 + ((b + 1 + Math.sin(t * 0.11 + a * 30) * 0.02 - t * 0.0016 * c) % 1) * 2.6;
      const z = Z0 + 0.4 + c * (Z1 - Z0 - 0.8) + Math.sin(t * 0.21 + a * 50) * 0.08;
      pos.setXYZ(i, x, y, z);
      const back = (x + X) / SUN.x;
      const wy = y - SUN.y * back;
      const wz = z - SUN.z * back;
      const lit = wy > WIN.y0 && wy < WIN.y1 - 0.35 && WINDOWS.some((q) => Math.abs(wz - q) < WIN.w / 2) ? 0.35 + 0.65 * Math.abs(Math.sin(t * 0.8 + a * 60)) : 0.015;
      col.setXYZ(i, lit, lit * 0.78, lit * 0.46);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;

    for (const p of this.planes) {
      if (p.down) continue;
      const speed = p.v.length();
      // gravity, and lift that bleeds away as it slows
      p.v.y -= dt * (1.5 - Math.min(1.25, speed * 0.36));
      p.v.multiplyScalar(1 - dt * 0.16);
      p.v.applyAxisAngle(new THREE.Vector3(0, 1, 0), p.roll * dt * 0.5);
      p.mesh.position.addScaledVector(p.v, dt);
      p.mesh.lookAt(p.mesh.position.clone().sub(p.v));
      p.mesh.rotateZ(-p.roll * 0.5 + Math.sin(t * 5 + p.roll * 9) * 0.08);
      const q = p.mesh.position;
      const hitX = Math.abs(q.x) > X - 0.1;
      const hitZ = q.z < Z0 + 0.12;
      if (hitX) p.v.x *= -0.15;
      if (hitZ) p.v.z *= -0.15;
      q.x = Math.max(-X + 0.1, Math.min(X - 0.1, q.x));
      q.z = Math.max(Z0 + 0.12, q.z);
      let ground = 0.03;
      if (p.v.y < 0)
        for (const cx of COLS) for (const cz of [...ROWS, MINE.z]) if (Math.abs(q.x - cx) < 0.33 && Math.abs(q.z - cz) < 0.25 && q.y > 0.8) ground = DESK.y + 0.03;
      if (q.y <= ground) {
        q.y = ground;
        p.down = true;
        const yaw = Math.atan2(-p.v.x, -p.v.z);
        p.mesh.rotation.set(0, yaw, 0.5 * Math.sign(p.roll || 1));
      }
    }

    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.frame);
  };

  dispose() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    release(this.scene, this.renderer);
    this.renderer.domElement.remove();
  }
}
