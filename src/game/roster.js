// Two ancient Indian armies with identical units, told apart by their colours.
// Models and animations: Wildfire Games, from 0 A.D. (CC BY-SA 3.0).
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';

const BASE = `${import.meta.env.BASE_URL}units/`;

// height: how tall the unit stands on the board, in squares.
export const ROSTER = {
  p: { unit: 'soldier', scale: 0.23, height: 1.0 },
  n: { unit: 'cavalry', scale: 0.17, height: 1.35, mounted: true },
  r: { unit: 'elephant', scale: 0.135, height: 1.6, mounted: true, heavy: true },
  b: { unit: 'sage', scale: 0.245, height: 1.08 },
  q: { unit: 'general', scale: 0.255, height: 1.15 },
  k: { unit: 'king', scale: 0.275, height: 1.25 },
};

export const UNITS = Object.values(ROSTER).map((r) => r.unit);
export const unitUrl = (name) => `${BASE}${name}.glb`;

export const KINGDOMS = {
  w: { name: 'Blue', color: '#3d7bff' },
  b: { name: 'Red', color: '#e0394a' },
};

// A material's name says which texture it wears: "<mode>__<file>".
const textureFile = (name, color) => (name.startsWith('team__') ? `${name}_${color}` : name);

// Every texture both armies need, so they can all be loaded before anyone appears.
export function textureUrls(gltfs) {
  const files = new Set();
  for (const gltf of gltfs) {
    gltf.scene.traverse((o) => {
      if (o.isMesh) for (const color of Object.keys(KINGDOMS)) files.add(textureFile(o.material.name, color));
    });
  }
  return Object.fromEntries([...files].map((file) => [file, `${BASE}tex/${file}.webp`]));
}

const materials = new Map();
function livery(name, color, textures) {
  const file = textureFile(name, color);
  if (!materials.has(file)) {
    const map = textures[file];
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    map.needsUpdate = true;
    materials.set(
      file,
      new THREE.MeshStandardMaterial({
        map,
        roughness: 0.75,
        metalness: 0.05,
        alphaTest: name.startsWith('cut__') ? 0.5 : 0,
        side: THREE.DoubleSide,
      }),
    );
  }
  return materials.get(file);
}

const templates = new Map();

// `gltfs` maps unit name to the loaded file, `textures` file name to image. Returns a fresh, animatable copy.
export function createWarrior(gltfs, textures, color, type) {
  const spec = ROSTER[type];
  const key = color + type;

  if (!templates.has(key)) {
    const scene = cloneSkinned(gltfs[spec.unit].scene);
    scene.traverse((o) => {
      if (!o.isMesh) return;
      o.material = livery(o.material.name, color, textures);
      o.frustumCulled = !o.isSkinnedMesh;
      o.raycast = () => {};
    });
    templates.set(key, scene);
  }

  return { scene: cloneSkinned(templates.get(key)), clips: gltfs[spec.unit].animations, spec };
}
