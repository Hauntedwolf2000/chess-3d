// War horses and war elephants, modelled and animated in code.
// Each moving part is one merged mesh. Mounts stand on y = 0 and face +z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.08 });

const KINGDOM = {
  w: { cloth: '#2456d6', horse: '#e9e2d3', mane: '#a59a86' },
  b: { cloth: '#c4202f', horse: '#6b4028', mane: '#1d110b' },
};
const GOLD = '#e8b13c';
const LEATHER = '#5a3820';
const DARK = '#17110d';
const IVORY = '#f3ead2';
const HIDE = '#8d8a90';
const HIDE_DARK = '#75727a';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

// Collects coloured shapes and fuses them into a single mesh.
function sculpt(draw) {
  const parts = [];
  const add = (color, geometry, position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1]) => {
    const g = geometry.toNonIndexed();
    g.deleteAttribute('uv');
    g.applyMatrix4(new THREE.Matrix4().compose(V(...position), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)), V(...scale)));
    const c = new THREE.Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(g);
  };
  const ball = (color, r, position, scale) => add(color, new THREE.SphereGeometry(r, 14, 10), position, undefined, scale);
  const limb = (color, a, b, r1, r2 = r1) => {
    const from = V(...a);
    const to = V(...b);
    const dir = to.clone().sub(from);
    const g = new THREE.CylinderGeometry(r2, r1, dir.length(), 10, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize()));
    add(color, g, from.add(to).multiplyScalar(0.5).toArray());
    ball(color, r1, a);
    ball(color, r2, b);
  };
  const box = (color, size, position, rotation) => add(color, new THREE.BoxGeometry(...size), position, rotation);
  draw({ add, ball, limb, box });
  const mesh = new THREE.Mesh(mergeGeometries(parts), material);
  mesh.raycast = () => {};
  return mesh;
}

// A part that rotates around `position`.
function joint(parent, position, mesh) {
  const group = new THREE.Group();
  group.position.set(...position);
  if (mesh) group.add(mesh);
  parent.add(group);
  return group;
}

function horseParts(color) {
  const k = KINGDOM[color];
  const body = sculpt(({ add, ball, limb, box }) => {
    limb(k.horse, [0, 0, -0.2], [0, 0.01, 0.18], 0.17, 0.165);
    ball(k.horse, 0.15, [0, -0.01, -0.22], [1.05, 1.05, 1]);
    add(k.cloth, new THREE.CylinderGeometry(0.178, 0.178, 0.28, 18, 1, true), [0, 0, -0.02], [Math.PI / 2, 0, 0]);
    for (const z of [-0.16, 0.12]) add(GOLD, new THREE.TorusGeometry(0.178, 0.012, 6, 24), [0, 0, z]);
    box(LEATHER, [0.17, 0.05, 0.2], [0, 0.178, -0.02]);
    box(LEATHER, [0.14, 0.09, 0.035], [0, 0.215, -0.12], [-0.2, 0, 0]);
  });
  const neck = sculpt(({ add, ball, limb }) => {
    limb(k.horse, [0, 0, 0], [0, 0.26, 0.14], 0.12, 0.072);
    limb(k.horse, [0, 0.28, 0.14], [0, 0.17, 0.31], 0.085, 0.048);
    for (const s of [-1, 1]) {
      add(k.horse, new THREE.ConeGeometry(0.028, 0.1, 8), [s * 0.048, 0.385, 0.12], [-0.1, 0, -s * 0.22]);
      ball(DARK, 0.018, [s * 0.072, 0.29, 0.2]);
      ball(DARK, 0.012, [s * 0.032, 0.17, 0.35]);
    }
    for (let i = 0; i < 6; i++) ball(k.mane, 0.05, [0, 0.35 - i * 0.065, 0.08 - i * 0.032], [0.6, 1.1, 1]);
    // armoured face plate and reins
    add(k.cloth, new THREE.BoxGeometry(0.07, 0.17, 0.03), [0, 0.265, 0.255], [-0.95, 0, 0]);
    add(GOLD, new THREE.TorusGeometry(0.066, 0.01, 6, 20), [0, 0.2, 0.275], [-0.6, 0, 0]);
    add(GOLD, new THREE.ConeGeometry(0.022, 0.08, 8), [0, 0.39, 0.19], [0.5, 0, 0]);
  });
  const leg = () =>
    sculpt(({ add, limb }) => {
      limb(k.horse, [0, 0, 0], [0, -0.2, 0.015], 0.068, 0.038);
      limb(k.horse, [0, -0.2, 0.015], [0, -0.38, 0], 0.036, 0.03);
      add(DARK, new THREE.CylinderGeometry(0.036, 0.048, 0.06, 10), [0, -0.405, 0.006]);
    });
  const tail = sculpt(({ limb }) => {
    limb(k.mane, [0, 0, 0], [0, -0.1, -0.1], 0.04, 0.06);
    limb(k.mane, [0, -0.1, -0.1], [0, -0.32, -0.12], 0.06, 0.012);
  });
  return { body, neck, leg, tail };
}

function createHorse(color) {
  const parts = horseParts(color);
  const root = new THREE.Group();
  const torso = joint(root, [0, 0.5, 0], parts.body);
  const neck = joint(torso, [0, 0.05, 0.22], parts.neck);
  const tail = joint(torso, [0, 0.05, -0.34], parts.tail);
  // front-left, front-right, back-left, back-right
  const legs = [[0.105, 0.19], [-0.105, 0.19], [0.105, -0.22], [-0.105, -0.22]].map(([x, z]) => joint(torso, [x, -0.07, z], parts.leg()));
  const saddle = joint(torso, [0, 0.19, -0.03]);

  function pose(mode, t, p) {
    let pitch = 0;
    let lift = 0;
    let nod = Math.sin(t * 1.7) * 0.05;
    let swing = [0, 0, 0, 0];
    if (mode === 'walk') {
      swing = [0, Math.PI, Math.PI, 0].map((phase) => Math.sin(t * 11 + phase) * 0.5);
      lift = Math.abs(Math.sin(t * 11)) * 0.03;
      nod = Math.sin(t * 11) * 0.1;
    } else if (mode === 'run') {
      swing = [0, 0.5, Math.PI, Math.PI + 0.5].map((phase) => Math.sin(t * 15 + phase) * 0.85);
      lift = Math.abs(Math.sin(t * 15)) * 0.09;
      pitch = Math.sin(t * 15) * 0.1;
      nod = 0.15;
    } else if (mode === 'jump') {
      swing = [-1.2, -1.0, 0.9, 1.1].map((v) => v * Math.sin(Math.PI * p));
      pitch = -Math.cos(Math.PI * p) * 0.35;
    } else if (mode === 'attack') {
      // Rear up on the hind legs, then crash down.
      const rear = Math.sin(Math.PI * Math.min(1, p / 0.75));
      pitch = -rear * 0.7;
      lift = rear * 0.17;
      swing = [-rear * 1.3 + Math.sin(t * 22) * 0.3 * rear, -rear * 1.3 - Math.sin(t * 22) * 0.3 * rear, rear * 0.65, rear * 0.65];
      nod = -rear * 0.2;
    }
    torso.rotation.x = pitch;
    torso.position.y = 0.5 + lift;
    neck.rotation.x = nod;
    tail.rotation.x = mode === 'run' ? 0.7 : 0;
    tail.rotation.z = Math.sin(t * 2.3) * 0.18;
    legs.forEach((leg, i) => (leg.rotation.x = swing[i]));
  }

  return { object: root, saddle, pose, riderSize: 0.28, riderDrop: 0.1, height: 1.25 };
}

function createElephant(color) {
  const k = KINGDOM[color];
  const root = new THREE.Group();
  const torso = joint(
    root,
    [0, 0.6, 0],
    sculpt(({ add, ball, box }) => {
      ball(HIDE, 0.29, [0, 0, -0.03], [1, 0.95, 1.22]);
      // drape in the kingdom colour
      add(k.cloth, new THREE.CylinderGeometry(0.3, 0.3, 0.38, 22, 1, true, Math.PI * 0.45, Math.PI * 1.1), [0, 0.005, -0.04], [Math.PI / 2, Math.PI, 0]);
      for (const z of [-0.23, 0.15]) add(GOLD, new THREE.TorusGeometry(0.29, 0.014, 6, 32), [0, 0, z]);
      // howdah
      box(LEATHER, [0.36, 0.06, 0.36], [0, 0.285, -0.04]);
      for (const x of [-0.16, 0.16]) {
        for (const z of [-0.2, 0.12]) {
          box(GOLD, [0.035, 0.15, 0.035], [x, 0.38, z]);
          ball(GOLD, 0.028, [x, 0.465, z]);
        }
        box(k.cloth, [0.025, 0.07, 0.31], [x, 0.36, -0.04]);
      }
      box(k.cloth, [0.31, 0.09, 0.025], [0, 0.37, -0.2]);
    }),
  );

  const head = joint(
    torso,
    [0, 0.07, 0.31],
    sculpt(({ add, ball, box }) => {
      ball(HIDE, 0.19, [0, 0.02, 0.07], [1, 1.05, 0.95]);
      box(k.cloth, [0.17, 0.19, 0.025], [0, 0.08, 0.255], [-0.25, 0, 0]);
      ball(GOLD, 0.032, [0, 0.1, 0.275]);
      for (const s of [-1, 1]) {
        ball(DARK, 0.022, [s * 0.11, 0.04, 0.225]);
        const curve = new THREE.CatmullRomCurve3([V(s * 0.09, -0.08, 0.19), V(s * 0.12, -0.22, 0.28), V(s * 0.12, -0.23, 0.39), V(s * 0.1, -0.16, 0.46)]);
        add(IVORY, new THREE.TubeGeometry(curve, 14, 0.026, 8));
        ball(IVORY, 0.02, [s * 0.1, -0.16, 0.46]);
      }
    }),
  );

  const ears = [-1, 1].map((s) =>
    joint(
      head,
      [s * 0.15, 0.05, 0.03],
      sculpt(({ ball }) => {
        ball(HIDE_DARK, 0.17, [s * 0.1, -0.02, 0], [0.8, 1.05, 0.16]);
        ball('#a98d92', 0.12, [s * 0.1, -0.02, 0.02], [0.8, 1.05, 0.12]);
      }),
    ),
  );

  // Trunk: a chain of segments that can curl.
  const trunk = [];
  let parent = head;
  let position = [0, -0.05, 0.22];
  for (let i = 0; i < 4; i++) {
    const r = 0.075 - i * 0.012;
    const segment = joint(parent, position, sculpt(({ limb }) => limb(HIDE, [0, 0, 0], [0, -0.13, 0], r, r - 0.012)));
    trunk.push(segment);
    parent = segment;
    position = [0, -0.13, 0];
  }

  const legs = [[0.16, 0.19], [-0.16, 0.19], [0.16, -0.23], [-0.16, -0.23]].map(([x, z]) =>
    joint(
      torso,
      [x, -0.12, z],
      sculpt(({ add, ball, limb }) => {
        limb(HIDE, [0, 0, 0], [0, -0.41, 0], 0.11, 0.085);
        add(HIDE_DARK, new THREE.CylinderGeometry(0.09, 0.1, 0.07, 14), [0, -0.445, 0]);
        for (const dx of [-0.045, 0, 0.045]) ball(IVORY, 0.022, [dx, -0.46, 0.09]);
      }),
    ),
  );

  const tail = joint(torso, [0, 0.05, -0.38], sculpt(({ ball, limb }) => {
    limb(HIDE_DARK, [0, 0, 0], [0, -0.28, -0.07], 0.028, 0.015);
    ball(DARK, 0.035, [0, -0.3, -0.075]);
  }));
  const saddle = joint(torso, [0, 0.31, -0.04]);

  function pose(mode, t, p) {
    let pitch = 0;
    let lift = 0;
    let nod = 0;
    let curl = [-0.15, 0.05, 0.18, 0.4].map((v, i) => v + Math.sin(t * 1.6 + i) * 0.09);
    let swing = [0, 0, 0, 0];
    if (mode === 'walk' || mode === 'run') {
      const speed = mode === 'run' ? 11 : 8;
      swing = [0, Math.PI, Math.PI, 0].map((phase) => Math.sin(t * speed + phase) * 0.38);
      lift = Math.abs(Math.sin(t * speed)) * 0.035;
      nod = Math.sin(t * speed) * 0.07;
      curl = curl.map((v, i) => v + Math.sin(t * speed - i * 0.6) * 0.15);
    } else if (mode === 'attack') {
      // Raise trunk and forelegs, then smash down.
      const rise = Math.sin(Math.PI * Math.min(1, p / 0.6));
      const slam = p > 0.45 ? Math.sin(Math.PI * Math.min(1, (p - 0.45) / 0.35)) : 0;
      pitch = -rise * 0.38 + slam * 0.1;
      lift = rise * 0.12;
      swing = [-rise * 1.0, -rise * 0.8, rise * 0.35, rise * 0.35];
      nod = -rise * 0.35 + slam * 0.4;
      curl = [-1.5, -0.5, -0.45, -0.4].map((v, i) => THREE.MathUtils.lerp(curl[i], v, rise) - slam * 0.25);
    }
    torso.rotation.x = pitch;
    torso.position.y = 0.6 + lift;
    head.rotation.x = nod;
    trunk.forEach((segment, i) => (segment.rotation.x = curl[i]));
    const flap = Math.sin(t * (mode === 'attack' ? 14 : 2.4)) * 0.22;
    ears[0].rotation.y = 0.35 + flap;
    ears[1].rotation.y = -0.35 - flap;
    tail.rotation.z = Math.sin(t * 2) * 0.3;
    legs.forEach((leg, i) => (leg.rotation.x = swing[i]));
  }

  return { object: root, saddle, pose, riderSize: 0.25, riderDrop: 0.07, height: 1.55 };
}

export const createMount = (kind, color) => (kind === 'horse' ? createHorse(color) : createElephant(color));
