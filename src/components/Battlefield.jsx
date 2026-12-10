// The world around the board: an evening sky, a ring of mountains, and two war
// camps with tents, banners and campfires. Everything is generated in code and
// merged or instanced, so the whole landscape costs about twenty draw calls.
import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { KINGDOMS } from '../game/roster.js';

export const HORIZON = '#d9a47a';
const GROUND = -0.49;

// Repeatable randomness, so the landscape is the same on every visit.
function seeded(seed) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

const hash = (x, y) => {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
};
function noise(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const top = THREE.MathUtils.lerp(hash(ix, iy), hash(ix + 1, iy), u);
  const bottom = THREE.MathUtils.lerp(hash(ix, iy + 1), hash(ix + 1, iy + 1), u);
  return THREE.MathUtils.lerp(top, bottom, v);
}
const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3) * 0.15;

function heightAt(x, z) {
  const r = Math.hypot(x, z);
  const bumps = (fbm(x * 0.12, z * 0.12) - 0.5) * 1.6 * THREE.MathUtils.smoothstep(r, 18, 32);
  const rise = THREE.MathUtils.smoothstep(r, 40, 68);
  const ridge = 1 - Math.abs(noise(x * 0.055 + 7, z * 0.055 + 3) * 2 - 1);
  const crag = fbm(x * 0.11, z * 0.11);
  return GROUND + bumps + rise * (ridge ** 3 * 11 + crag * 6 - 1.5);
}

// A polar grid: fine near the board, coarse in the distance.
function terrainGeometry() {
  const RINGS = 56;
  const SPOKES = 144;
  const positions = [];
  const colors = [];
  const uvs = [];
  const index = [];
  const dirt = new THREE.Color('#8a6a48');
  const grass = new THREE.Color('#68703a');
  const rock = new THREE.Color('#6f625b');
  const snow = new THREE.Color('#eee7e2');
  const color = new THREE.Color();

  for (let i = 0; i <= RINGS; i++) {
    const r = 125 * (i / RINGS) ** 1.35;
    for (let j = 0; j <= SPOKES; j++) {
      const a = ((j % SPOKES) / SPOKES) * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = heightAt(x, z);
      positions.push(x, y, z);
      uvs.push(x / 7, z / 7);

      const patch = fbm(x * 0.17 + 11, z * 0.17 + 5);
      color.copy(dirt).lerp(grass, THREE.MathUtils.smoothstep(patch, 0.42, 0.62) * THREE.MathUtils.smoothstep(r, 9, 17));
      color.lerp(rock, THREE.MathUtils.smoothstep(y, 0.6, 3));
      color.lerp(snow, THREE.MathUtils.smoothstep(y + patch * 4, 10, 12));
      colors.push(color.r, color.g, color.b);
    }
  }
  for (let i = 0; i < RINGS; i++) {
    for (let j = 0; j < SPOKES; j++) {
      const a = i * (SPOKES + 1) + j;
      const b = a + SPOKES + 1;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// Pebbles and trampled earth.
function gritTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#d8d8d8';
  ctx.fillRect(0, 0, 256, 256);
  const random = seeded(5);
  for (let i = 0; i < 2600; i++) {
    const shade = Math.floor(140 + random() * 115);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.beginPath();
    ctx.arc(random() * 256, random() * 256, 0.6 + random() ** 3 * 5, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function glowTexture(inner, outer) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(1, outer);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 64, 64);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

const skyShader = {
  uniforms: {
    horizon: { value: new THREE.Color(HORIZON) },
    middle: { value: new THREE.Color('#a8929a') },
    top: { value: new THREE.Color('#3f567d') },
    sun: { value: new THREE.Vector3(-0.45, 0.13, -0.88).normalize() },
  },
  vertexShader: `
    varying vec3 direction;
    void main() {
      direction = normalize(position);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform vec3 horizon, middle, top, sun;
    varying vec3 direction;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
    }
    void main() {
      float h = max(direction.y, 0.0);
      vec3 color = mix(horizon, middle, smoothstep(0.0, 0.16, h));
      color = mix(color, top, smoothstep(0.12, 0.6, h));
      vec2 p = vec2(atan(direction.z, direction.x) * 4.0, h * 22.0);
      float cloud = noise(p) * 0.6 + noise(p * 2.7) * 0.4;
      color = mix(color, vec3(0.36, 0.27, 0.31), smoothstep(0.55, 0.85, cloud) * 0.45 * smoothstep(0.02, 0.15, h));
      float s = max(dot(direction, sun), 0.0);
      color += vec3(1.0, 0.62, 0.3) * (pow(s, 600.0) * 1.2 + pow(s, 12.0) * 0.35);
      gl_FragColor = vec4(color, 1.0);
      #include <colorspace_fragment>
    }
  `,
};

// Paints a whole geometry one colour so many parts can share a single material.
function painted(geometry, color) {
  const c = new THREE.Color(color);
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  const colors = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i += 3) c.toArray(colors, i);
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}

function tent(color) {
  return mergeGeometries([
    painted(new THREE.CylinderGeometry(1.15, 1.25, 0.8, 10, 1, true).translate(0, 0.4, 0), '#cdb98f'),
    painted(new THREE.CylinderGeometry(1.16, 1.18, 0.14, 10, 1, true).translate(0, 0.76, 0), color),
    painted(new THREE.ConeGeometry(1.45, 1.15, 10, 1, true).translate(0, 1.37, 0), '#bfa77a'),
    painted(new THREE.ConeGeometry(0.5, 0.4, 10, 1, true).translate(0, 1.76, 0), color),
    painted(new THREE.CylinderGeometry(0.03, 0.03, 0.7, 5).translate(0, 2.25, 0), '#3a2a1a'),
    painted(new THREE.BoxGeometry(0.5, 0.26, 0.02).translate(0.26, 2.45, 0), color),
    painted(new THREE.PlaneGeometry(0.55, 0.65).translate(0, 0.32, 1.24), '#2b2017'),
  ]);
}

// Where each army pitched its camp. +z is the Blue side.
const CAMPS = {
  w: [[-11, 7], [-14.5, 3.5], [-12, 11.5], [-17, 8.5], [11.5, 7.5], [15, 4], [13, 12]],
  b: [[-10.5, -9], [-6, -13], [0, -15.5], [6.5, -13], [11, -9.5], [-14, -4], [14.5, -3.5], [-3, -19]],
};
const BANNERS = {
  w: [[-6.4, 3.8], [-6.4, 1], [6.4, 3.8], [6.4, 1], [-9, 5]],
  b: [[-6.4, -3.8], [-6.4, -1], [6.4, -3.8], [6.4, -1], [-3.5, -8], [3.5, -8]],
};
const FIRES = [[-9.2, -5.5], [8.8, -6.8], [-9.5, 9], [9.6, 4.6], [1.8, -11], [-22, -14], [24, -9]];

function Camps() {
  const parts = useMemo(
    () => ({
      material: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
      tents: Object.entries(CAMPS).map(([team, spots]) =>
        mergeGeometries(
          spots.map(([x, z]) =>
            tent(KINGDOMS[team].color)
              .rotateY(Math.atan2(-x, -z)) // doors face the battle
              .translate(x, heightAt(x, z), z),
          ),
        ),
      ),
    }),
    [],
  );
  return parts.tents.map((geometry, i) => <mesh key={i} geometry={geometry} material={parts.material} raycast={() => null} />);
}

function Banner({ position, color, phase }) {
  const cloth = useRef();
  const geometry = useMemo(() => new THREE.PlaneGeometry(1.1, 0.75, 10, 2).translate(0.55, 0, 0), []);

  useFrame(({ clock }) => {
    const p = cloth.current.geometry.attributes.position;
    const t = clock.elapsedTime * 4 + phase;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      p.setZ(i, Math.sin(x * 5 - t) * 0.12 * x);
    }
    p.needsUpdate = true;
  });

  return (
    <group position={position}>
      <mesh position-y={1.4} raycast={() => null}>
        <cylinderGeometry args={[0.035, 0.045, 2.8, 6]} />
        <meshLambertMaterial color="#3a2a1a" />
      </mesh>
      <mesh position-y={2.85} raycast={() => null}>
        <coneGeometry args={[0.07, 0.22, 6]} />
        <meshLambertMaterial color="#d8b25a" />
      </mesh>
      <mesh ref={cloth} geometry={geometry} position-y={2.3} rotation-y={0.35} raycast={() => null}>
        <meshLambertMaterial color={color} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

// Flickering fires with smoke rising into the wind.
function Fires() {
  const group = useRef();
  const parts = useMemo(() => {
    const flame = new THREE.SpriteMaterial({ map: glowTexture('rgba(255,225,130,1)', 'rgba(255,80,0,0)'), depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    const smoke = glowTexture('rgba(60,52,50,0.55)', 'rgba(60,52,50,0)');
    return FIRES.map(([x, z], i) => ({
      position: [x, heightAt(x, z), z],
      flame,
      puffs: Array.from({ length: 7 }, (_, j) => ({
        offset: j / 7 + i * 0.13,
        material: new THREE.SpriteMaterial({ map: smoke, depthWrite: false, transparent: true }),
      })),
    }));
  }, []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    group.current.children.forEach((fire, i) => {
      const [flame, ...puffs] = fire.children;
      const flicker = 1 + Math.sin(t * 13 + i * 3) * 0.12 + Math.sin(t * 21 + i) * 0.08;
      flame.scale.set(0.9 * flicker, 1.25 * flicker, 1);
      puffs.forEach((puff, j) => {
        const age = (t * 0.11 + parts[i].puffs[j].offset) % 1;
        puff.position.set(age * age * 3.5, 0.7 + age * 7, Math.sin(age * 6 + i) * 0.3);
        puff.scale.setScalar(0.6 + age * 3.2);
        puff.material.opacity = Math.sin(Math.PI * age);
      });
    });
  });

  return (
    <group ref={group}>
      {parts.map((fire, i) => (
        <group key={i} position={fire.position}>
          <sprite position-y={0.5} material={fire.flame} raycast={() => null} />
          {fire.puffs.map((puff, j) => (
            <sprite key={j} material={puff.material} raycast={() => null} />
          ))}
        </group>
      ))}
    </group>
  );
}

// One shape repeated many times across the field.
function Scatter({ geometry, material, items }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const dummy = new THREE.Object3D();
    items.forEach(({ position, rotation, scale }, i) => {
      dummy.position.set(...position);
      dummy.rotation.set(...rotation);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      ref.current.setMatrixAt(i, dummy.matrix);
    });
    ref.current.instanceMatrix.needsUpdate = true;
  }, [items]);
  return <instancedMesh ref={ref} args={[geometry, material, items.length]} frustumCulled={false} raycast={() => null} />;
}

function scatter(count, seed, near, far, place) {
  const random = seeded(seed);
  return Array.from({ length: count }, () => {
    const a = random() * Math.PI * 2;
    const r = near + random() * (far - near);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    return place(random, x, heightAt(x, z), z);
  });
}

function Props() {
  const parts = useMemo(() => {
    const solid = new THREE.MeshLambertMaterial({ vertexColors: true });
    return {
      solid,
      rock: painted(new THREE.DodecahedronGeometry(0.5, 0), '#776a60'),
      pine: mergeGeometries([
        painted(new THREE.CylinderGeometry(0.12, 0.18, 0.8, 5).translate(0, 0.4, 0), '#4a3320'),
        painted(new THREE.ConeGeometry(0.85, 1.6, 7).translate(0, 1.4, 0), '#34452a'),
        painted(new THREE.ConeGeometry(0.62, 1.3, 7).translate(0, 2.15, 0), '#3d5030'),
      ]),
      spear: mergeGeometries([
        painted(new THREE.CylinderGeometry(0.022, 0.022, 1.5, 5).translate(0, 0.6, 0), '#5a3d22'),
        painted(new THREE.ConeGeometry(0.06, 0.24, 5).translate(0, 1.47, 0), '#b9bec4'),
      ]),
      rocks: scatter(170, 11, 7.5, 40, (random, x, y, z) => ({
        position: [x, y, z],
        rotation: [random() * 3, random() * 3, random() * 3],
        scale: 0.15 + random() ** 3 * 1.5,
      })),
      pines: scatter(260, 23, 23, 52, (random, x, y, z) => ({
        position: [x, y - 0.1, z],
        rotation: [0, random() * 6, 0],
        scale: 0.6 + random() * 0.9,
      })),
      // Spears left standing from earlier fighting.
      spears: scatter(60, 37, 7, 14, (random, x, y, z) => ({
        position: [x, y - 0.15, z],
        rotation: [(random() - 0.5) * 1.1, random() * 6, (random() - 0.5) * 1.1],
        scale: 0.7 + random() * 0.4,
      })),
    };
  }, []);

  return (
    <>
      <Scatter geometry={parts.rock} material={parts.solid} items={parts.rocks} />
      <Scatter geometry={parts.pine} material={parts.solid} items={parts.pines} />
      <Scatter geometry={parts.spear} material={parts.solid} items={parts.spears} />
    </>
  );
}

export default function Battlefield() {
  const terrain = useMemo(
    () => ({ geometry: terrainGeometry(), material: new THREE.MeshLambertMaterial({ vertexColors: true, map: gritTexture() }) }),
    [],
  );

  return (
    <group>
      <mesh scale={400} frustumCulled={false} renderOrder={-1} raycast={() => null}>
        <sphereGeometry args={[1, 32, 20]} />
        <shaderMaterial args={[skyShader]} side={THREE.BackSide} depthWrite={false} />
      </mesh>
      <mesh geometry={terrain.geometry} material={terrain.material} raycast={() => null} />
      <Camps />
      {Object.entries(BANNERS).map(([team, spots]) =>
        spots.map(([x, z], i) => <Banner key={team + i} position={[x, heightAt(x, z), z]} color={KINGDOMS[team].color} phase={x + z} />),
      )}
      <Fires />
      <Props />
    </group>
  );
}
