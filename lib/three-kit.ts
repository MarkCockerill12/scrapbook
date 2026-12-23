import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";

/**
 * Behaviour shared by the 3D channels: loading and clean-up, with no look of its own.
 *
 * The models in public/models are CC0 scans from Poly Haven, packed with
 * `gltf-transform optimize --compress meshopt --texture-compress webp --texture-size 1024`.
 */

let loader: GLTFLoader | null = null;

/** One model, standing on y = 0, in metres. */
export async function model(name: string, onMesh?: (mesh: THREE.Mesh) => void): Promise<THREE.Group> {
  loader ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await loader.loadAsync(`/models/${name}.glb`);
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.castShadow = true;
    o.receiveShadow = true;
    onMesh?.(o);
  });
  return scene;
}

/** A tiling surface. `x`/`y` are repeats; colour maps are sRGB, everything else is data. */
export function surface(url: string, x = 1, y = 1, data = false, onLoad?: () => void): THREE.Texture {
  const t = new THREE.TextureLoader().load(url, onLoad);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(x, y);
  t.anisotropy = 8;
  if (!data) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A texture painted once on a 2D canvas. */
export function painted(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const el = document.createElement("canvas");
  el.width = w;
  el.height = h;
  const c = el.getContext("2d");
  if (c) draw(c);
  const t = new THREE.CanvasTexture(el);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Everything a scene put on the graphics card, handed back. */
export function release(root: THREE.Object3D, renderer: THREE.WebGLRenderer): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    m.geometry?.dispose();
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
    for (const mat of mats) {
      for (const v of Object.values(mat)) if (v instanceof THREE.Texture) v.dispose();
      mat.dispose();
    }
  });
  renderer.dispose();
  renderer.forceContextLoss();
}
