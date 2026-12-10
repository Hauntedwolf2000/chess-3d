// Two kingdoms with identical armies, told apart by their colours.
// Characters: KayKit Adventurers by Kay Lousberg (CC0).
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const MODELS = ['Knight', 'Barbarian', 'Mage', 'Rogue', 'Rogue_Hooded'];
export const modelUrl = (name) => `${import.meta.env.BASE_URL}models/${name}.glb`;

const R = 'handslotr'; // right hand
const L = 'handslotl'; // left hand

// show: the model's own accessories to keep. borrow: gear taken from another model.
export const ROSTER = {
  // foot soldier
  p: { model: 'Rogue_Hooded', size: 0.41, show: [], borrow: [['Knight', '1H_Sword', R], ['Knight', 'Round_Shield', L]], attack: '1H_Melee_Attack_Stab' },
  // cavalry
  n: { model: 'Knight', mount: 'horse', show: ['Knight_Helmet', 'Knight_Cape', '1H_Sword', 'Badge_Shield'], attack: '1H_Melee_Attack_Chop' },
  // war elephant
  r: { model: 'Barbarian', mount: 'elephant', show: ['Barbarian_Hat', 'Barbarian_Cape', '1H_Axe'], attack: '1H_Melee_Attack_Chop' },
  // sorcerer
  b: { model: 'Mage', size: 0.47, show: ['Mage_Hat', 'Mage_Cape', '2H_Staff'], attack: 'Spellcast_Shoot', magic: true },
  q: { model: 'Rogue', size: 0.5, show: ['Rogue_Cape', 'Knife', 'Knife_Offhand'], attack: 'Dualwield_Melee_Attack_Slice', crown: true },
  k: { model: 'Knight', size: 0.56, show: ['Knight_Cape', '2H_Sword'], attack: '2H_Melee_Attack_Spin', crown: true },
};

export const KINGDOMS = {
  w: { name: 'Blue', hue: 220, color: '#3d7bff', magic: '#6fd3ff' },
  b: { name: 'Red', hue: 355, color: '#e0394a', magic: '#ff8a3d' },
};

// Repaints the clothing in the kingdom colour, leaving skin, leather and steel alone.
const liveries = new Map();
function livery(material, color) {
  const key = material.uuid + color;
  if (liveries.has(key)) return liveries.get(key);
  const copy = material.clone();
  const image = material.map?.image;
  if (image) {
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = pixels.data;
    const c = new THREE.Color();
    const hsl = {};
    const done = new Map(); // the textures use few distinct colours
    for (let i = 0; i < d.length; i += 4) {
      const id = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
      let out = done.get(id);
      if (out === undefined) {
        c.setRGB(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255, THREE.SRGBColorSpace).getHSL(hsl, THREE.SRGBColorSpace);
        const hue = hsl.h * 360;
        const cloth = (hsl.s > 0.22 && hue > 55 && hue < 335) || (hsl.s > 0.55 && (hue >= 335 || hue < 9));
        if (cloth) c.setHSL(KINGDOMS[color].hue / 360, Math.max(hsl.s, 0.62), hsl.l, THREE.SRGBColorSpace);
        out = cloth ? c.getHex(THREE.SRGBColorSpace) : id;
        done.set(id, out);
      }
      d[i] = out >> 16;
      d[i + 1] = (out >> 8) & 255;
      d[i + 2] = out & 255;
    }
    ctx.putImageData(pixels, 0, 0);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.flipY = material.map.flipY;
    map.wrapS = material.map.wrapS;
    map.wrapT = material.map.wrapT;
    copy.map = map;
  }
  liveries.set(key, copy);
  return copy;
}

const gold = new THREE.MeshStandardMaterial({ color: '#ffc94d', metalness: 0.85, roughness: 0.28, side: THREE.DoubleSide });

// Band and spikes as one mesh.
function crownGeometry() {
  const parts = [new THREE.CylinderGeometry(0.37, 0.33, 0.17, 20, 1, true)];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    parts.push(new THREE.ConeGeometry(0.09, 0.26, 8).translate(Math.sin(a) * 0.35, 0.2, Math.cos(a) * 0.35));
  }
  return mergeGeometries(parts);
}
const crownShape = crownGeometry();

// The body arrives as separate parts. Joining them cuts draw calls by about 80%.
function mergeBody(scene) {
  const groups = new Map();
  scene.traverse((o) => {
    if (!o.isSkinnedMesh) return;
    if (!groups.has(o.material)) groups.set(o.material, []);
    groups.get(o.material).push(o);
  });
  for (const [material, parts] of groups) {
    if (parts.length < 2) continue;
    const geometry = mergeGeometries(parts.map((p) => p.geometry));
    if (!geometry) continue;
    const body = new THREE.SkinnedMesh(geometry, material);
    parts[0].parent.add(body);
    body.bind(parts[0].skeleton, parts[0].bindMatrix);
    parts.forEach((p) => p.removeFromParent());
  }
}

// A rider swings with its arms while its legs stay in the saddle.
const LEGS = /^(hips|upperleg|lowerleg|foot|toes)/i;
const riderClips = new Map();
function seatedClip(clips, name) {
  const sit = THREE.AnimationClip.findByName(clips, 'Sit_Chair_Idle');
  const action = THREE.AnimationClip.findByName(clips, name);
  const key = action.uuid;
  if (!riderClips.has(key)) {
    const tracks = [...action.tracks.filter((t) => !LEGS.test(t.name)), ...sit.tracks.filter((t) => LEGS.test(t.name))];
    riderClips.set(key, new THREE.AnimationClip(`Seated_${name}`, action.duration, tracks));
  }
  return riderClips.get(key);
}

const templates = new Map();

// `gltfs` maps model name to the loaded file. Returns a fresh, animatable copy.
export function createWarrior(gltfs, color, type) {
  const key = color + type;
  const spec = ROSTER[type];

  if (!templates.has(key)) {
    const scene = cloneSkinned(gltfs[spec.model].scene);

    const unused = [];
    scene.traverse((o) => {
      if (o.isMesh && !o.isSkinnedMesh && !spec.show.includes(o.name)) unused.push(o);
    });
    unused.forEach((o) => o.removeFromParent());

    for (const [donor, part, slot] of spec.borrow ?? []) {
      const item = gltfs[donor].scene.getObjectByName(part);
      if (item) scene.getObjectByName(slot)?.add(item.clone());
    }

    mergeBody(scene);
    scene.traverse((o) => {
      if (!o.isMesh) return;
      o.material = livery(o.material, color);
      o.frustumCulled = !o.isSkinnedMesh;
      o.raycast = () => {};
    });

    if (spec.crown) {
      const crown = new THREE.Mesh(crownShape, gold);
      crown.position.y = 1.08;
      crown.raycast = () => {};
      scene.getObjectByName('head')?.add(crown);
    }
    templates.set(key, scene);
  }

  const clips = gltfs[spec.model].animations;
  return {
    scene: cloneSkinned(templates.get(key)),
    clips: spec.mount ? [...clips, seatedClip(clips, spec.attack), seatedClip(clips, 'Cheer')] : clips,
    spec,
  };
}
