// The armies are modelled in code. Every figure is merged into just two meshes
// (painted parts and metal parts) so 32 of them stay cheap to draw.
// Figures stand on y = 0 and face +z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const ARMIES = {
  w: {
    base: '#d9d0bb', cloth: '#e8e2d2', accent: '#2457c5', armor: '#d5dde8', trim: '#e6b344',
    skin: '#dca983', leather: '#8a5c38', wood: '#9a6b3f', horse: '#d8d0c0', mane: '#8d8474', stone: '#cfc5ad',
  },
  b: {
    base: '#262122', cloth: '#2c2a31', accent: '#b01e28', armor: '#555c69', trim: '#b9832b',
    skin: '#b8855f', leather: '#38231a', wood: '#4a2f1d', horse: '#2a211d', mane: '#0f0c0b', stone: '#4b4647',
  },
};
const METALS = new Set(['armor', 'trim']);

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

function createFigure(palette) {
  const slots = { paint: [], metal: [] };

  function add(tone, geometry, position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1]) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
    g.deleteAttribute('uv');
    g.applyMatrix4(
      new THREE.Matrix4().compose(
        V(...position),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)),
        V(...scale),
      ),
    );
    const color = new THREE.Color(palette[tone]);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    slots[METALS.has(tone) ? 'metal' : 'paint'].push(g);
  }

  const ball = (tone, r, pos, scale) => add(tone, new THREE.SphereGeometry(r, r < 0.035 ? 7 : 12, r < 0.035 ? 5 : 8), pos, undefined, scale);
  const box = (tone, size, pos, rot) => add(tone, new THREE.BoxGeometry(...size), pos, rot);
  const tube = (tone, top, bottom, height, pos, rot, scale) =>
    add(tone, new THREE.CylinderGeometry(top, bottom, height, 14), pos, rot, scale);
  const cone = (tone, r, height, pos, rot) => add(tone, new THREE.ConeGeometry(r, height, 9), pos, rot);
  const ring = (tone, r, thickness, pos, rot = [Math.PI / 2, 0, 0]) =>
    add(tone, new THREE.TorusGeometry(r, thickness, 5, 20), pos, rot);

  // A smooth spline profile revolved around the vertical axis.
  const lathe = (tone, points, scale) => {
    const curve = new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y)));
    add(tone, new THREE.LatheGeometry(curve.getPoints(points.length * 4), 18), undefined, undefined, scale);
  };

  // A rounded limb running from point a to point b.
  function limb(tone, a, b, r1, r2 = r1) {
    const from = V(...a);
    const to = V(...b);
    const dir = to.clone().sub(from);
    const g = new THREE.CylinderGeometry(r2, r1, dir.length(), 9, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize()));
    add(tone, g, from.add(to).multiplyScalar(0.5).toArray());
    ball(tone, r1, a);
    ball(tone, r2, b);
  }

  const build = () =>
    Object.fromEntries(
      Object.entries(slots)
        .filter(([, list]) => list.length)
        .map(([name, list]) => [name, mergeGeometries(list)]),
    );

  return { add, ball, box, tube, cone, ring, lathe, limb, build };
}

function plinth(f, r) {
  f.tube('base', r - 0.02, r, 0.07, [0, 0.035, 0]);
  f.tube('base', r - 0.07, r - 0.04, 0.04, [0, 0.09, 0]);
  f.ring('accent', r - 0.025, 0.014, [0, 0.07, 0]);
}

function face(f, y, r = 0.082) {
  f.ball('skin', r, [0, y, 0]);
  f.ball('mane', 0.011, [-0.028, y + 0.008, r - 0.008]);
  f.ball('mane', 0.011, [0.028, y + 0.008, r - 0.008]);
  f.cone('skin', 0.014, 0.036, [0, y - 0.018, r], [Math.PI / 2, 0, 0]);
}

// Foot soldier with spear and round shield.
function pawn(f) {
  plinth(f, 0.29);
  for (const s of [-1, 1]) {
    f.limb('leather', [s * 0.07, 0.15, 0], [s * 0.06, 0.34, 0], 0.045, 0.05);
    f.box('leather', [0.085, 0.055, 0.15], [s * 0.075, 0.135, 0.025]);
  }
  f.tube('cloth', 0.1, 0.15, 0.2, [0, 0.39, 0]);
  f.ring('leather', 0.115, 0.018, [0, 0.43, 0]);
  f.tube('armor', 0.12, 0.1, 0.19, [0, 0.54, 0], undefined, [1, 1, 0.82]);
  f.box('accent', [0.09, 0.27, 0.012], [0, 0.46, 0.125]);
  f.tube('skin', 0.035, 0.04, 0.05, [0, 0.65, 0]);
  face(f, 0.725);
  f.add('armor', new THREE.SphereGeometry(0.098, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), [0, 0.745, -0.004]);
  f.ring('trim', 0.098, 0.01, [0, 0.748, -0.004]);
  f.box('armor', [0.018, 0.08, 0.012], [0, 0.72, 0.09]);
  f.cone('accent', 0.024, 0.1, [0, 0.88, -0.004]);
  for (const s of [-1, 1]) f.ball('armor', 0.058, [s * 0.135, 0.61, 0]);
  // right arm and spear
  f.limb('cloth', [-0.15, 0.59, 0], [-0.19, 0.45, 0.07], 0.038, 0.03);
  f.ball('skin', 0.032, [-0.19, 0.45, 0.08]);
  f.tube('wood', 0.013, 0.013, 0.92, [-0.2, 0.6, 0.09]);
  f.cone('armor', 0.032, 0.13, [-0.2, 1.12, 0.09]);
  // left arm and shield
  f.limb('cloth', [0.15, 0.59, 0], [0.16, 0.47, 0.09], 0.038, 0.03);
  f.tube('accent', 0.14, 0.14, 0.03, [0.14, 0.47, 0.15], [Math.PI / 2, 0, 0.25]);
  f.ring('trim', 0.14, 0.014, [0.14, 0.47, 0.152], [0, 0, 0]);
  f.ball('trim', 0.038, [0.14, 0.47, 0.17]);
}

// Castle tower with a sentry on the battlements.
function rook(f) {
  plinth(f, 0.37);
  f.lathe('stone', [[0.3, 0.1], [0.26, 0.2], [0.235, 0.45], [0.23, 0.7]]);
  for (const [y, r] of [[0.24, 0.254], [0.39, 0.24], [0.54, 0.234]]) f.ring('base', r, 0.008, [0, y, 0]);
  f.tube('stone', 0.29, 0.24, 0.1, [0, 0.74, 0]);
  f.ring('trim', 0.29, 0.014, [0, 0.79, 0]);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    f.box('stone', [0.12, 0.13, 0.075], [Math.sin(a) * 0.25, 0.855, Math.cos(a) * 0.25], [0, a, 0]);
  }
  for (const a of [0, Math.PI]) {
    const z = Math.cos(a);
    f.box('wood', [0.12, 0.17, 0.04], [0, 0.2, z * 0.255]);
    f.tube('wood', 0.06, 0.06, 0.04, [0, 0.285, z * 0.255], [Math.PI / 2, 0, 0]);
    f.box('mane', [0.035, 0.11, 0.03], [0, 0.55, z * 0.228]);
  }
  // sentry and banner
  f.tube('cloth', 0.07, 0.09, 0.2, [0, 0.9, 0]);
  face(f, 1.055, 0.065);
  f.cone('armor', 0.082, 0.09, [0, 1.135, 0]);
  f.tube('wood', 0.01, 0.01, 0.55, [0.12, 1.07, -0.05]);
  f.box('accent', [0.2, 0.12, 0.012], [0.225, 1.28, -0.05]);
  f.ball('trim', 0.022, [0.12, 1.36, -0.05]);
}

// Armoured rider on a horse.
function knight(f) {
  plinth(f, 0.36);
  for (const s of [-1, 1]) {
    f.limb('horse', [s * 0.1, 0.46, -0.16], [s * 0.11, 0.28, -0.23], 0.065, 0.036);
    f.limb('horse', [s * 0.11, 0.28, -0.23], [s * 0.1, 0.14, -0.17], 0.036, 0.028);
    f.tube('mane', 0.032, 0.042, 0.055, [s * 0.1, 0.135, -0.17]);
  }
  // one foreleg planted, one raised
  f.limb('horse', [-0.08, 0.46, 0.14], [-0.08, 0.28, 0.17], 0.055, 0.032);
  f.limb('horse', [-0.08, 0.28, 0.17], [-0.08, 0.14, 0.16], 0.032, 0.027);
  f.tube('mane', 0.031, 0.042, 0.055, [-0.08, 0.135, 0.16]);
  f.limb('horse', [0.08, 0.47, 0.15], [0.09, 0.39, 0.31], 0.055, 0.032);
  f.limb('horse', [0.09, 0.39, 0.31], [0.09, 0.25, 0.28], 0.032, 0.027);
  f.tube('mane', 0.031, 0.04, 0.055, [0.09, 0.235, 0.28]);
  // body, neck, head
  f.limb('horse', [0, 0.48, -0.15], [0, 0.52, 0.13], 0.145, 0.135);
  f.limb('horse', [0, 0.55, 0.14], [0, 0.83, 0.27], 0.105, 0.065);
  f.limb('horse', [0, 0.85, 0.27], [0, 0.73, 0.42], 0.072, 0.04);
  for (const s of [-1, 1]) {
    f.cone('horse', 0.024, 0.08, [s * 0.042, 0.94, 0.25], [-0.15, 0, -s * 0.2]);
    f.ball('mane', 0.014, [s * 0.063, 0.85, 0.32]);
  }
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    f.ball('mane', 0.045, [0, 0.9 - t * 0.28, 0.21 - t * 0.14], [0.6, 1.1, 0.9]);
  }
  f.limb('mane', [0, 0.53, -0.27], [0, 0.26, -0.36], 0.05, 0.015);
  // saddle cloth, breastplate and bridle
  f.tube('accent', 0.155, 0.155, 0.2, [0, 0.5, -0.02], [Math.PI / 2, 0, 0]);
  f.ring('trim', 0.155, 0.012, [0, 0.5, 0.09], [0, 0, 0]);
  f.ring('trim', 0.06, 0.009, [0, 0.77, 0.375], [-0.65, 0, 0]);
  // rider
  for (const s of [-1, 1]) f.limb('leather', [s * 0.1, 0.65, -0.05], [s * 0.18, 0.45, 0.04], 0.05, 0.035);
  f.tube('armor', 0.1, 0.075, 0.23, [0, 0.76, -0.05], undefined, [1, 1, 0.8]);
  for (const s of [-1, 1]) f.ball('armor', 0.05, [s * 0.115, 0.85, -0.05]);
  face(f, 0.955, 0.065);
  f.tube('armor', 0.076, 0.078, 0.06, [0, 1.0, -0.05]);
  f.ball('armor', 0.076, [0, 1.025, -0.052], [1, 0.75, 1]);
  f.limb('accent', [0, 1.09, -0.03], [0, 1.1, -0.16], 0.028, 0.012);
  f.limb('armor', [-0.13, 0.83, -0.05], [-0.18, 0.73, 0.08], 0.033, 0.027);
  f.limb('wood', [-0.18, 0.5, -0.03], [-0.19, 1.24, 0.22], 0.013);
  f.cone('armor', 0.03, 0.12, [-0.19, 1.29, 0.238], [0.33, 0, 0]);
  f.box('accent', [0.012, 0.09, 0.13], [-0.19, 1.15, 0.12], [0.33, 0, 0]);
  f.tube('accent', 0.1, 0.1, 0.025, [0.17, 0.74, -0.02], [0, 0, Math.PI / 2]);
  f.ball('trim', 0.03, [0.185, 0.74, -0.02]);
}

// Warrior priest with mitre and staff.
function bishop(f) {
  plinth(f, 0.32);
  f.lathe('cloth', [[0.23, 0.11], [0.18, 0.3], [0.12, 0.55], [0.13, 0.72], [0.05, 0.81]]);
  f.box('accent', [0.075, 0.52, 0.014], [0, 0.45, 0.165], [-0.14, 0, 0]);
  f.ring('trim', 0.218, 0.012, [0, 0.14, 0]);
  f.ring('trim', 0.124, 0.016, [0, 0.55, 0]);
  f.ring('trim', 0.085, 0.022, [0, 0.77, 0]);
  face(f, 0.89, 0.085);
  f.tube('accent', 0.092, 0.087, 0.06, [0, 0.975, 0]);
  f.add('cloth', new THREE.ConeGeometry(0.095, 0.2, 18), [0, 1.1, 0], undefined, [1, 1, 0.65]);
  f.box('trim', [0.022, 0.15, 0.012], [0, 1.065, 0.055], [-0.28, 0, 0]);
  f.ball('trim', 0.024, [0, 1.21, 0]);
  f.limb('cloth', [-0.12, 0.7, 0], [-0.21, 0.58, 0.09], 0.05, 0.04);
  f.ball('skin', 0.034, [-0.21, 0.58, 0.11]);
  f.tube('wood', 0.014, 0.014, 1.12, [-0.22, 0.68, 0.11]);
  f.ring('trim', 0.06, 0.014, [-0.22, 1.29, 0.11], [0, 0, 0]);
  f.ball('accent', 0.025, [-0.22, 1.29, 0.11]);
  f.limb('cloth', [0.12, 0.7, 0], [0.07, 0.6, 0.15], 0.05, 0.038);
  f.box('leather', [0.12, 0.15, 0.045], [0.04, 0.62, 0.18], [-0.35, 0, 0]);
  f.box('trim', [0.018, 0.08, 0.01], [0.04, 0.627, 0.207], [-0.35, 0, 0]);
}

// Cape draped behind the shoulders.
function cape(f, tone, top, bottom, height, y) {
  f.add(tone, new THREE.CylinderGeometry(top, bottom, height, 22, 1, true, Math.PI * 0.55, Math.PI * 0.9), [0, y, -0.01]);
  // Inner face, so the cape is visible from the front too.
  f.add(tone, new THREE.CylinderGeometry(top, bottom, height, 22, 1, true, Math.PI * 0.55, Math.PI * 0.9).scale(-1, 1, 1), [0, y, -0.005]);
}

function crown(f, y, r, points) {
  f.tube('trim', r, r * 0.9, 0.05, [0, y, 0]);
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const x = Math.sin(a) * r * 0.9;
    const z = Math.cos(a) * r * 0.9;
    f.cone('trim', 0.022, 0.09, [x, y + 0.065, z]);
    f.ball('accent', 0.014, [Math.sin(a) * r, y, Math.cos(a) * r]);
  }
}

function queen(f) {
  plinth(f, 0.37);
  f.lathe('accent', [[0.29, 0.11], [0.23, 0.26], [0.13, 0.52], [0.082, 0.68]]);
  f.ring('trim', 0.28, 0.014, [0, 0.14, 0]);
  f.box('cloth', [0.08, 0.5, 0.014], [0, 0.42, 0.19], [-0.27, 0, 0]);
  f.lathe('cloth', [[0.082, 0.67], [0.13, 0.82], [0.1, 0.9], [0.04, 0.93]], [1, 1, 0.82]);
  f.ring('trim', 0.088, 0.018, [0, 0.68, 0]);
  f.ring('trim', 0.06, 0.01, [0, 0.925, 0]);
  cape(f, 'cloth', 0.13, 0.33, 0.76, 0.52);
  f.tube('skin', 0.032, 0.036, 0.08, [0, 0.96, 0]);
  face(f, 1.065);
  f.ball('leather', 0.093, [0, 1.07, -0.028]);
  f.limb('leather', [0, 1.05, -0.07], [0, 0.86, -0.12], 0.07, 0.035);
  crown(f, 1.15, 0.08, 8);
  f.ball('trim', 0.03, [0, 1.25, 0]);
  f.limb('cloth', [-0.11, 0.86, 0], [-0.2, 0.7, 0.1], 0.036, 0.026);
  f.ball('skin', 0.028, [-0.2, 0.7, 0.11]);
  f.tube('trim', 0.012, 0.012, 0.58, [-0.21, 0.82, 0.12]);
  f.ball('accent', 0.048, [-0.21, 1.13, 0.12]);
  f.ring('trim', 0.052, 0.008, [-0.21, 1.13, 0.12]);
  f.limb('cloth', [0.11, 0.86, 0], [0.03, 0.7, 0.14], 0.036, 0.026);
  f.ball('skin', 0.028, [0.02, 0.7, 0.15]);
}

function king(f) {
  plinth(f, 0.39);
  for (const s of [-1, 1]) {
    f.limb('armor', [s * 0.09, 0.15, 0], [s * 0.08, 0.5, 0], 0.062, 0.072);
    f.box('armor', [0.12, 0.07, 0.19], [s * 0.095, 0.145, 0.035]);
  }
  f.tube('accent', 0.13, 0.21, 0.32, [0, 0.54, 0], undefined, [1, 1, 0.8]);
  f.ring('trim', 0.145, 0.024, [0, 0.67, 0]);
  f.tube('armor', 0.17, 0.13, 0.28, [0, 0.82, 0], undefined, [1, 1, 0.76]);
  f.box('trim', [0.035, 0.19, 0.012], [0, 0.82, 0.12]);
  f.box('trim', [0.12, 0.035, 0.012], [0, 0.85, 0.122]);
  cape(f, 'accent', 0.17, 0.38, 0.88, 0.57);
  f.ring('cloth', 0.1, 0.045, [0, 0.96, -0.01]);
  for (const s of [-1, 1]) {
    f.ball('armor', 0.09, [s * 0.2, 0.93, 0], [1, 0.8, 1]);
    f.ring('trim', 0.072, 0.012, [s * 0.215, 0.9, 0]);
    f.limb('armor', [s * 0.21, 0.88, 0], [s * 0.14, 0.7, 0.14], 0.05, 0.038);
    f.ball('leather', 0.04, [s * 0.045, 0.7, 0.2]);
  }
  f.tube('skin', 0.045, 0.05, 0.07, [0, 0.99, 0]);
  face(f, 1.11, 0.095);
  f.ball('mane', 0.075, [0, 1.065, 0.035], [1, 0.9, 0.75]); // beard
  crown(f, 1.21, 0.095, 6);
  f.box('trim', [0.032, 0.16, 0.032], [0, 1.37, 0]);
  f.box('trim', [0.11, 0.032, 0.032], [0, 1.39, 0]);
  // greatsword resting point-down in both hands
  f.box('armor', [0.05, 0.5, 0.016], [0, 0.39, 0.21]);
  f.box('trim', [0.2, 0.035, 0.04], [0, 0.655, 0.21]);
  f.tube('leather', 0.017, 0.017, 0.11, [0, 0.725, 0.21]);
  f.ball('trim', 0.028, [0, 0.79, 0.21]);
}

const BUILDERS = { p: pawn, r: rook, n: knight, b: bishop, q: queen, k: king };
const cache = new Map();

export function getSoldier(color, type) {
  const key = color + type;
  if (!cache.has(key)) {
    const figure = createFigure(ARMIES[color]);
    BUILDERS[type](figure);
    cache.set(key, figure.build());
  }
  return cache.get(key);
}

// One material per finish, shared by every figure.
export const MATERIALS = {
  paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05 }),
  metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.85 }),
};
