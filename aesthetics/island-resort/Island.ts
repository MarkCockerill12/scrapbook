import * as THREE from "three";
import { painted, release, surface } from "@/lib/three-kit";
import { land, type Moving, type Pics, plane, plants, resort, sea, type Sea } from "./build";
import { Ground, PLACES, type Place } from "./terrain";

/** The world, the aeroplane, and the camera that follows it. */

export interface Events {
  pop: (id: string, pan: number) => void;
  place: (p: Place | null) => void;
  rev: (speed: number, height: number) => void;
}

interface Hour {
  sky: number;
  /** where the sun is in the photograph of the sky, as shares of its width and height */
  sun: [number, number];
  turn: number;
  light: number;
  lightK: number;
  hemi: [number, number, number];
  fog: number;
  fogD: number;
  hi: number;
  lo: number;
  deep: number;
  shoal: number;
  exposure: number;
  /** what the photograph of the sky is multiplied by */
  wash: [number, number, number];
}

const HOURS: Record<"day" | "evening", Hour> = {
  day: { sky: 1, sun: [0.562, 0.222], turn: 2.2, light: 0xfff2d8, lightK: 3.6, hemi: [0xcfe6ff, 0xa8b070, 1.35], fog: 0xb9d6ee, fogD: 0.00026, hi: 0x3f7fd0, lo: 0xbcdcf2, deep: 0x04508f, shoal: 0x35d3cf, exposure: 1.0, wash: [1.12, 1.34, 1.42] },
  evening: { sky: 2, sun: [0.597, 0.47], turn: 0.9, light: 0xff9a58, lightK: 3.6, hemi: [0xd0bdf0, 0xb07a6c, 2.3], fog: 0xd3a7a4, fogD: 0.00032, hi: 0x7a78a8, lo: 0xf0b09a, deep: 0x2a3566, shoal: 0x6f8fae, exposure: 1.05, wash: [1.2, 1.1, 1.1] },
};

const COLOURS = [0xf0432f, 0xffc928, 0x2f9be0, 0x4fb845, 0xf26fa8];
const N = 420;

interface Balloon {
  id: string;
  mesh: THREE.Group;
  base: THREE.Vector3;
  place: Place;
  colour: number;
  p: number;
}

export class Island {
  /** -1..1 each way; null when nobody is holding the stick */
  stick: { x: number; y: number } | null = null;
  boost = false;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.5, 13000);
  private ground = new Ground();
  private pics: Pics;
  private sea: Sea;
  private moving: Moving;
  private sun = new THREE.DirectionalLight(0xffffff, 3);
  private hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  private dome: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  private skies = new Map<number, THREE.Texture>();
  private ship = plane();
  private pos = new THREE.Vector3(-70, 74, 860);
  private yaw = 0.12;
  private pitch = 0;
  private roll = 0;
  private rate = 0;
  private speed = 46;
  private eye = new THREE.Vector3(-70, 84, 890);
  private look = new THREE.Vector3(0, 60, 0);
  private shadow: THREE.Mesh;
  private balloons: Balloon[] = [];
  private puffs: THREE.Points;
  private puff = { v: new Float32Array(N * 3), life: new Float32Array(N), g: new Float32Array(N), n: 0 };
  private boats: { o: THREE.Object3D; r: number; a: number; w: number; cx: number; cz: number }[] = [];
  private blimp = new THREE.Group();
  private raf = 0;
  private dead = false;
  private t0 = performance.now();
  private last = 0;
  private leg = 0;
  private here: Place | null = null;
  private evening = false;
  private on: Events;
  private shake = 0;
  private party = -1;

  constructor(host: HTMLElement, pics: Pics, popped: Set<string>, evening: boolean, on: Events) {
    this.on = on;
    this.pics = pics;
    const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer = r;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    // one shadow map for the whole island, drawn when the hour changes
    r.shadowMap.autoUpdate = false;
    r.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    host.appendChild(r.domElement);

    const s = this.scene;
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(11000, 48, 32), new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, toneMapped: false, depthWrite: false }));
    this.dome.renderOrder = -1;
    s.add(this.dome);
    this.sea = sea(this.ground);
    s.add(this.sea.mesh, land(this.ground, pics));
    plants(s, this.ground);
    this.moving = resort(s, this.ground, pics);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(4096, 4096);
    const c = this.sun.shadow.camera;
    c.left = -820;
    c.right = 820;
    c.top = 760;
    c.bottom = -760;
    c.near = 200;
    c.far = 4200;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.9;
    s.add(this.sun, this.sun.target, this.hemi);

    s.add(this.ship.group);
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 8),
      new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: 0.4, map: painted(64, 64, (k) => {
        const g = k.createRadialGradient(32, 32, 0, 32, 32, 32);
        g.addColorStop(0, "rgba(10,24,40,.9)");
        g.addColorStop(1, "rgba(10,24,40,0)");
        k.fillStyle = g;
        k.fillRect(0, 0, 64, 64);
      }) }),
    );
    this.shadow.rotation.order = "YXZ";
    s.add(this.shadow);

    this.fleet();
    this.fill(popped);

    const pg = new THREE.BufferGeometry();
    pg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(N * 3).fill(-999), 3));
    pg.setAttribute("color", new THREE.BufferAttribute(new Float32Array(N * 3), 3));
    this.puffs = new THREE.Points(pg, new THREE.PointsMaterial({ size: 1.7, vertexColors: true, transparent: true, opacity: 0.95, depthWrite: false, alphaTest: 0.02, map: painted(32, 32, (k) => {
      const g = k.createRadialGradient(16, 16, 4, 16, 16, 16);
      g.addColorStop(0, "#fff");
      g.addColorStop(1, "rgba(255,255,255,0)");
      k.fillStyle = g;
      k.fillRect(0, 0, 32, 32);
    }) }));
    this.puffs.frustumCulled = false;
    s.add(this.puffs);

    this.hour(evening);
    this.resize(1);
    this.raf = requestAnimationFrame(this.frame);
  }

  resize(k: number) {
    this.renderer.setPixelRatio(Math.min(1.25, Math.max(0.7, k)));
    this.renderer.setSize(1600, 900, false);
  }

  hour(evening: boolean) {
    this.evening = evening;
    const h = HOURS[evening ? "evening" : "day"];
    let tex = this.skies.get(h.sky);
    if (!tex) {
      tex = surface(this.pics.sky(h.sky));
      this.skies.set(h.sky, tex);
    }
    this.dome.material.map = tex;
    this.dome.material.needsUpdate = true;
    this.dome.material.color.setRGB(...h.wash);
    this.dome.rotation.y = h.turn;
    const phi = h.sun[0] * Math.PI * 2;
    const theta = h.sun[1] * Math.PI;
    const dir = new THREE.Vector3(-Math.cos(phi) * Math.sin(theta), Math.cos(theta), Math.sin(phi) * Math.sin(theta)).applyAxisAngle(new THREE.Vector3(0, 1, 0), h.turn);
    // low light still has to get over the hills to be worth having
    const cast = dir.clone();
    cast.y = Math.max(cast.y, 0.26);
    cast.normalize();
    this.sun.position.copy(cast).multiplyScalar(2200);
    this.sun.color.setHex(h.light);
    this.sun.intensity = h.lightK;
    this.hemi.color.setHex(h.hemi[0]);
    this.hemi.groundColor.setHex(h.hemi[1]);
    this.hemi.intensity = h.hemi[2];
    this.scene.fog = new THREE.FogExp2(h.fog, h.fogD);
    this.renderer.toneMappingExposure = h.exposure;
    const u = this.sea.mat.uniforms;
    u.sun.value.copy(dir).setY(Math.max(dir.y, 0.05)).normalize();
    u.sunC.value.setHex(h.light);
    u.hi.value.setHex(h.hi);
    u.lo.value.setHex(h.lo);
    u.deep.value.setHex(h.deep);
    u.shoal.value.setHex(h.shoal);
    u.tSky.value = tex;
    u.wash.value.set(...h.wash);
    u.turn.value = h.turn;
    u.fogD.value = h.fogD;
    for (const w of this.moving.windows) w.emissiveIntensity = evening ? 0.16 : 0;
    (this.moving.lamp.userData.beam as THREE.MeshBasicMaterial).opacity = evening ? 0.1 : 0;
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** Put the aeroplane somewhere, pointing somewhere. For looking at the place while building it. */
  put(x: number, y: number, z: number, yaw: number) {
    this.pos.set(x, y, z);
    this.yaw = yaw;
    this.eye.set(x + Math.sin(yaw) * 16, y + 5, z + Math.cos(yaw) * 16);
    this.look.set(x - Math.sin(yaw) * 24, y + 2, z - Math.cos(yaw) * 24);
  }

  // ---- things that move on their own ----------------------------------------

  private fleet() {
    const wood = new THREE.MeshStandardMaterial({ color: 0xfdf6e8, roughness: 0.5 });
    const cloths = [0xffffff, 0xffd23c, 0xf0563f, 0x58b8e0].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, side: THREE.DoubleSide }));
    const hull = new THREE.SphereGeometry(1, 16, 8, 0, 6.3, 1.57, 1.57);
    hull.scale(1.5, 1.5, 4.6);
    const tri = (a: number, h: number, b: number) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute([0, 1, a, 0, h, 0, 0.7, 1, b], 3));
      g.computeVertexNormals();
      return g;
    };
    for (let i = 0; i < 16; i++) {
      const g = new THREE.Group();
      const deck = new THREE.Mesh(new THREE.CircleGeometry(1, 16), wood);
      deck.rotation.x = -Math.PI / 2;
      deck.scale.set(1.5, 4.6, 1);
      g.add(new THREE.Mesh(hull, i % 3 ? wood : cloths[3]), deck, new THREE.Mesh(tri(0.2, 11, 4), cloths[i % 4]), new THREE.Mesh(tri(-0.3, 9.4, -4), cloths[0]));
      g.scale.setScalar(1.15);
      this.scene.add(g);
      this.boats.push({ o: g, r: 70 + i * 26, a: i * 2.1, w: (i % 2 ? 1 : -1) * 0.02, cx: 120 + (i % 4) * 40, cz: 760 + (i % 3) * 70 });
    }
    // the ferry
    const f = new THREE.Group();
    const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
    const blue = new THREE.MeshStandardMaterial({ color: 0x2a7fc0, roughness: 0.5 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x284a60, roughness: 0.2 });
    const part = (m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
      const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      o.position.set(x, y, z);
      f.add(o);
    };
    const bow = new THREE.Shape([new THREE.Vector2(-5, -20), new THREE.Vector2(5, -20), new THREE.Vector2(5, 14), new THREE.Vector2(0, 25), new THREE.Vector2(-5, 14)]);
    const hg = new THREE.ExtrudeGeometry(bow, { depth: 4.4, bevelEnabled: false });
    hg.rotateX(-Math.PI / 2);
    f.add(new THREE.Mesh(hg, blue));
    part(white, 9, 3.2, 29, 0, 6, 3);
    part(glass, 9.1, 1.1, 27, 0, 6.4, 3);
    part(white, 7.4, 2.8, 17, 0, 9, 1);
    part(glass, 7.5, 1, 15, 0, 9.3, 1);
    part(white, 6, 2.2, 5, 0, 11.4, -5);
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 5, 16), new THREE.MeshStandardMaterial({ color: 0xe8412f, roughness: 0.5 }));
    funnel.position.set(0, 13, 5);
    f.add(funnel);
    this.scene.add(f);
    this.boats.push({ o: f, r: 760, a: 1.1, w: -0.014, cx: 40, cz: 0 });

    // the airship, with the name of the place down its side
    const skin = painted(1024, 512, (c) => {
      c.fillStyle = "#fffaf0";
      c.fillRect(0, 0, 1024, 512);
      c.fillStyle = "#2f9be0";
      c.fillRect(0, 0, 1024, 96);
      c.fillRect(0, 416, 1024, 96);
      c.fillStyle = "#ffc928";
      c.fillRect(0, 96, 1024, 18);
      c.fillRect(0, 398, 1024, 18);
      c.fillStyle = "#e8412f";
      c.font = '900 92px "Nunito", sans-serif';
      c.textAlign = "center";
      for (const x of [256, 768]) c.fillText("ISLAND RESORT", x, 288, 440);
    });
    const env = new THREE.SphereGeometry(1, 40, 24);
    // poles to the ends, so the lettering runs along the side
    const ep = env.attributes.position;
    const uv = env.attributes.uv;
    for (let i = 0; i < ep.count; i++) {
      const y = ep.getY(i);
      const x = ep.getX(i);
      const z = ep.getZ(i);
      uv.setXY(i, z >= 0 ? 0.25 + x * 0.25 : 0.75 - x * 0.25, 0.5 + y * 0.5);
    }
    const bag = new THREE.Mesh(env, new THREE.MeshStandardMaterial({ map: skin, roughness: 0.45 }));
    bag.scale.set(27, 9, 9);
    this.blimp.add(bag);
    const finM = new THREE.MeshStandardMaterial({ color: 0x2f9be0, roughness: 0.5 });
    for (const [w, h, d, y, z] of [[7, 9, 0.5, 6, 0], [7, 9, 0.5, -6, 0], [7, 0.5, 9, 0, 6], [7, 0.5, 9, 0, -6]]) {
      const fin = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), finM);
      fin.position.set(-22, y, z);
      this.blimp.add(fin);
    }
    const gondola = new THREE.Mesh(new THREE.CapsuleGeometry(1.6, 7, 6, 14), new THREE.MeshStandardMaterial({ color: 0xe8412f, roughness: 0.4 }));
    gondola.rotation.z = Math.PI / 2;
    gondola.position.set(2, -10, 0);
    this.blimp.add(gondola);
    this.scene.add(this.blimp);
  }

  // ---- balloons -------------------------------------------------------------

  /** Put up every balloon that hasn't already been popped. */
  fill(popped: Set<string>) {
    for (const b of this.balloons) this.scene.remove(b.mesh);
    this.balloons = [];
    const geo = new THREE.SphereGeometry(2.5, 20, 16);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setY(i, p.getY(i) * 1.25);
    geo.computeVertexNormals();
    const knot = new THREE.ConeGeometry(0.4, 0.7, 8);
    const string = new THREE.CylinderGeometry(0.035, 0.035, 6, 4);
    const line = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const place of PLACES) {
      const under = Math.max(0, this.ground.at(place.x, place.z));
      for (let i = 0; i < 5; i++) {
        const id = `${place.id}${i}`;
        if (popped.has(id)) continue;
        const a = (i / 5) * Math.PI * 2 + place.x;
        const colour = COLOURS[i];
        const g = new THREE.Group();
        const k = new THREE.Mesh(knot, new THREE.MeshStandardMaterial({ color: colour, roughness: 0.3 }));
        k.position.y = -3.4;
        const s = new THREE.Mesh(string, line);
        s.position.y = -6.6;
        g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: colour, roughness: 0.18, emissive: colour, emissiveIntensity: 0.16 })), k, s);
        const base = new THREE.Vector3(place.x + Math.cos(a) * 11, under + place.up + Math.sin(i * 2.3) * 5, place.z + Math.sin(a) * 11);
        g.position.copy(base);
        this.scene.add(g);
        this.balloons.push({ id, mesh: g, base, place, colour, p: i * 1.9 + place.z });
      }
    }
  }

  private spray(x: number, y: number, z: number, colour: number, n: number, force: number, g: number, life: number) {
    const pos = this.puffs.geometry.attributes.position as THREE.BufferAttribute;
    const col = this.puffs.geometry.attributes.color as THREE.BufferAttribute;
    const c = new THREE.Color(colour);
    for (let k = 0; k < n; k++) {
      const i = this.puff.n++ % N;
      const a = Math.random() * 6.283;
      const u = Math.random() * 2 - 1;
      const f = force * (0.5 + Math.random() * 0.6);
      const q = Math.sqrt(1 - u * u);
      this.puff.v.set([Math.cos(a) * q * f, u * f, Math.sin(a) * q * f], i * 3);
      this.puff.life[i] = life * (0.6 + Math.random() * 0.6);
      this.puff.g[i] = g;
      pos.setXYZ(i, x, y, z);
      col.setXYZ(i, c.r, c.g, c.b);
    }
    col.needsUpdate = true;
  }

  /** Every last balloon: the harbour lets off what it was saving. */
  celebrate() {
    this.party = 0;
  }

  // ---- flying -----------------------------------------------------------------

  private frame = () => {
    if (this.dead) return;
    const t = Math.max(0, (performance.now() - this.t0) / 1000);
    const dt = Math.min(0.05, Math.max(0, t - this.last));
    this.last = t;
    const ease = (a: number, b: number, k: number) => a + (b - a) * (1 - Math.exp(-dt * k));

    let ix = 0;
    let iy = 0;
    if (this.stick) {
      ix = this.stick.x;
      iy = this.stick.y;
    } else {
      // left alone, it goes and looks at things
      const TOUR = [1, 2, 3, 4, 5, 6, 10, 7, 8, 9, 11, 0];
      const p = PLACES[TOUR[this.leg % TOUR.length]];
      const dx = p.x - this.pos.x;
      const dz = p.z - this.pos.z;
      if (Math.hypot(dx, dz) < 85) this.leg++;
      let turn = Math.atan2(-dx, -dz) - this.yaw;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      ix = Math.max(-0.62, Math.min(0.62, -turn * 1.5));
      const want = Math.max(0, this.ground.at(p.x, p.z)) + p.up + 14;
      iy = Math.max(-0.4, Math.min(0.55, (want - this.pos.y) * 0.02));
    }
    // too far out, the wind brings you home
    const far = Math.hypot(this.pos.x, this.pos.z);
    if (far > 1250) {
      let turn = Math.atan2(this.pos.x, this.pos.z) - this.yaw;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      const k = Math.min(1, (far - 1250) / 200);
      ix = ix * (1 - k) + Math.max(-1, Math.min(1, -turn * 1.6)) * k;
    }
    if (this.pos.y > 430) iy = Math.min(iy, (460 - this.pos.y) / 30);

    // look ahead for the hill
    const f = new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
    let need = -99;
    for (const s of [0, 16, 34, 58, 86]) need = Math.max(need, this.ground.at(this.pos.x + f.x * s, this.pos.z + f.z * s) + 7 - s * 0.32);
    const floor = Math.max(3.1, need);
    if (this.pos.y < floor + 7) iy = Math.max(iy, Math.min(1.35, (floor + 7 - this.pos.y) * 0.13));

    this.rate = ease(this.rate, -ix * 0.92, 3.2);
    this.yaw += this.rate * dt;
    this.pitch = ease(this.pitch, iy * 0.62, 2.4);
    this.roll = ease(this.roll, -ix * 0.98, 3.6);
    this.speed = ease(this.speed, (this.boost ? 88 : 46) - this.pitch * 15, 1.4);
    this.pos.addScaledVector(f, this.speed * dt);
    const hard = Math.max(2.35, this.ground.at(this.pos.x, this.pos.z) + 3.2);
    if (this.pos.y < hard) this.pos.y = ease(this.pos.y, hard, 14);

    const ship = this.ship.group;
    ship.position.copy(this.pos);
    ship.position.y += Math.sin(t * 1.7) * 0.12;
    ship.rotation.set(0, 0, 0);
    ship.rotateY(this.yaw);
    ship.rotateX(this.pitch);
    ship.rotateZ(this.roll + Math.sin(t * 1.1) * 0.02);
    this.ship.prop.rotation.z = t * 41;

    const under = Math.max(0.12, this.ground.at(this.pos.x, this.pos.z));
    const up = this.pos.y - under;
    this.shadow.position.set(this.pos.x, under + 0.35, this.pos.z);
    this.shadow.rotation.set(-Math.PI / 2, this.yaw, 0);
    this.shadow.scale.setScalar(1 + up * 0.01);
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.5 * Math.exp(-up * 0.018);
    // floats touching the sea
    if (up < 3.4 && under < 0.2 && Math.random() < 0.8) {
      const side = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      for (const s of [-1.35, 1.35]) this.spray(this.pos.x + side.x * s + f.x * -1, 0.4, this.pos.z + side.z * s + f.z * -1, 0xffffff, 2, 3.2, 9, 0.7);
    }

    this.shake = ease(this.shake, this.boost ? 1 : 0, 3);
    const back = 15.5 + this.shake * 4;
    const level = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const goal = this.pos.clone().addScaledVector(level, -back * 0.6).addScaledVector(f, -back * 0.4);
    goal.y += 4.7;
    goal.y = Math.max(goal.y, Math.max(1.8, this.ground.at(goal.x, goal.z) + 3));
    this.eye.lerp(goal, 1 - Math.exp(-dt * 5.5));
    this.look.lerp(this.pos.clone().addScaledVector(f, 24).add(new THREE.Vector3(0, 2.4, 0)), 1 - Math.exp(-dt * 7));
    this.camera.position.copy(this.eye);
    this.camera.up.set(Math.cos(this.yaw) * this.roll * -0.2, 1, Math.sin(this.yaw) * this.roll * 0.2).normalize();
    this.camera.lookAt(this.look);
    this.camera.fov = 58 + this.shake * 9;
    this.camera.updateProjectionMatrix();
    this.dome.position.copy(this.eye);
    this.sea.mesh.position.x = this.eye.x;
    this.sea.mesh.position.z = this.eye.z;
    this.sea.mat.uniforms.t.value = t;

    // balloons
    for (let i = this.balloons.length - 1; i >= 0; i--) {
      const b = this.balloons[i];
      b.mesh.position.set(b.base.x + Math.sin(t * 0.6 + b.p) * 0.9, b.base.y + Math.sin(t * 0.8 + b.p) * 0.8, b.base.z + Math.cos(t * 0.5 + b.p) * 0.9);
      b.mesh.rotation.z = Math.sin(t * 0.7 + b.p) * 0.08;
      if (b.mesh.position.distanceTo(this.pos) < 6.6) {
        this.scene.remove(b.mesh);
        this.balloons.splice(i, 1);
        const q = b.mesh.position;
        this.spray(q.x, q.y, q.z, b.colour, 26, 13, 11, 0.9);
        const n = q.clone().project(this.camera);
        this.on.pop(b.id, Math.max(-0.8, Math.min(0.8, n.x || 0)));
      }
    }
    let here: Place | null = null;
    for (const p of PLACES) if (Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 92) here = p;
    if (here !== this.here) {
      this.here = here;
      this.on.place(here);
    }

    const pos = this.puffs.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < N; i++) {
      if (this.puff.life[i] <= 0) continue;
      this.puff.life[i] -= dt;
      const v = this.puff.v;
      v[i * 3 + 1] -= this.puff.g[i] * dt;
      if (this.puff.life[i] <= 0) pos.setXYZ(i, 0, -999, 0);
      else pos.setXYZ(i, pos.getX(i) + v[i * 3] * dt, pos.getY(i) + v[i * 3 + 1] * dt, pos.getZ(i) + v[i * 3 + 2] * dt);
    }
    pos.needsUpdate = true;
    if (this.party >= 0) {
      const was = Math.floor(this.party * 3);
      this.party += dt;
      if (Math.floor(this.party * 3) !== was) {
        const a = this.pos.clone().addScaledVector(level, 90 + Math.random() * 60);
        this.spray(a.x + (Math.random() - 0.5) * 110, a.y + Math.random() * 40, a.z + (Math.random() - 0.5) * 60, COLOURS[was % 5], 70, 30, 7, 1.7);
        this.on.pop("firework", Math.random() - 0.5);
      }
      if (this.party > 11) this.party = -1;
    }

    // the rest of the island, getting on with it
    this.moving.sails.forEach((s, i) => (s.rotation.z = -t * (0.5 + i * 0.09)));
    this.moving.lamp.rotation.y = t * 0.55;
    this.moving.river.offset.y = t * 0.5;
    for (const b of this.boats) {
      const a = b.a + t * b.w;
      const x = b.cx + Math.cos(a) * b.r;
      const z = b.cz + Math.sin(a) * b.r * (b.r > 700 ? 0.98 : 0.42);
      b.o.visible = this.ground.at(x, z) < -2;
      b.o.position.set(x, Math.sin(t * 0.9 + b.a) * 0.25, z);
      const s = Math.sign(b.w);
      b.o.rotation.set(Math.sin(t * 0.8 + b.a) * 0.03, Math.atan2(-Math.sin(a) * b.r * s, Math.cos(a) * b.r * (b.r > 700 ? 0.98 : 0.42) * s), b.r > 700 ? 0 : 0.12 + Math.sin(t + b.a) * 0.05);
    }
    const ba = 0.9 + t * 0.018;
    this.blimp.position.set(60 + Math.cos(ba) * 430, 205 + Math.sin(t * 0.3) * 4, 60 + Math.sin(ba) * 430);
    this.blimp.rotation.set(0, -ba - Math.PI / 2, 0);

    this.on.rev(this.speed, up);
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this.frame);
  };

  dispose() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    for (const s of this.skies.values()) s.dispose();
    release(this.scene, this.renderer);
    this.renderer.domElement.remove();
  }
}
