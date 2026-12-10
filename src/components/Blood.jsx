// Blood: flying droplets, splatter where they land, and pools under the fallen.
// Droplets and splats are instanced, so a whole battlefield costs three draw calls.
import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { effects } from '../game/combat.js';
import { useGame } from '../game/store.js';

const DROPS = 600;
const SPLATS = 220;
const POOLS = 30;
// Stains stay for a moment, then fade out. Seconds.
const LIFE = 1.8;
const FADE = 0.7;
const opacity = (age) => THREE.MathUtils.clamp((LIFE - age) / FADE, 0, 1);
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const FORWARD = new THREE.Vector3(0, 0, 1);

// Hand-painted stains from 0 A.D. (Wildfire Games, CC BY-SA 3.0).
function stain(name) {
  const map = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}units/tex/${name}.webp`);
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.18, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2 });
  // Instances share a material, so each one carries its own opacity.
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `attribute float fade;
varying float vFade;
${shader.vertexShader}`.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vFade = fade;`,
    );
    shader.fragmentShader = `varying float vFade;
${shader.fragmentShader}`.replace(
      '#include <dithering_fragment>',
      `#include <dithering_fragment>
      gl_FragColor.a *= vFade;`,
    );
  };
  return material;
}

// A flat square with room for one opacity value per instance.
function decal(count) {
  const geometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  geometry.setAttribute('fade', new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
  return geometry;
}

export default function Blood() {
  const drops = useRef();
  const splats = useRef();
  const pools = useRef();

  const parts = useMemo(
    () => ({
      drop: new THREE.SphereGeometry(0.009, 8, 6),
      dropMaterial: new THREE.MeshStandardMaterial({ color: '#6e0202', roughness: 0.25, emissive: '#1c0000' }),
      splatShape: decal(SPLATS),
      poolShape: decal(POOLS),
      splat: stain('blood1'),
      pool: stain('blood0'),
    }),
    [],
  );

  const state = useRef({ drops: [], splats: [], pools: [], spurts: [], nextSplat: 0, nextPool: 0, moves: 0 });
  const dummy = useMemo(() => new THREE.Object3D(), []);

  function clear() {
    Object.assign(state.current, { drops: [], splats: [], pools: [], spurts: [], nextSplat: 0, nextPool: 0 });
    for (const mesh of [drops.current, splats.current, pools.current]) {
      for (let i = 0; i < mesh.instanceMatrix.count; i++) mesh.setMatrixAt(i, HIDDEN);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  useEffect(clear, []);

  function place(mesh, index, x, y, z, size) {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
    dummy.scale.set(size, 1, size);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
    mesh.instanceMatrix.needsUpdate = true;
  }

  function spray({ position, direction, amount }) {
    const s = state.current;
    for (let i = 0; i < amount && s.drops.length < DROPS; i++) {
      const speed = 0.4 + Math.random() * 2.4;
      s.drops.push({
        p: new THREE.Vector3(...position),
        v: new THREE.Vector3(
          direction[0] * speed + (Math.random() - 0.5) * 1.3,
          0.3 + Math.random() * 2.6,
          direction[1] * speed + (Math.random() - 0.5) * 1.3,
        ),
        size: 0.45 + Math.random() ** 3 * 1.5,
      });
    }
  }

  useFrame((_, frameDelta) => {
    const s = state.current;
    const delta = Math.min(frameDelta, 0.05);

    // A new game or an undo wipes the battlefield.
    const moves = useGame.getState().history.length;
    if (moves < s.moves) clear();
    s.moves = moves;

    for (const request of effects.blood.splice(0)) {
      spray(request);
      if (request.spurt) s.spurts.push({ ...request, left: request.spurt, wait: 0.08 });
    }
    for (const { x, z, size } of effects.pools.splice(0)) {
      const index = s.nextPool++ % POOLS;
      s.pools[index] = { x, z, size, age: -0.45, index, turn: Math.random() * 6 };
    }

    // Wounds keep pumping for a moment.
    for (let i = s.spurts.length - 1; i >= 0; i--) {
      const w = s.spurts[i];
      w.left -= delta;
      w.wait -= delta;
      if (w.wait <= 0) {
        w.wait = 0.11;
        const y = Math.max(0.12, w.position[1] * (w.left / w.spurt));
        spray({ position: [w.position[0], y, w.position[2]], direction: w.direction, amount: 9 });
      }
      if (w.left <= 0) s.spurts.splice(i, 1);
    }

    const mesh = drops.current;
    const previous = mesh.count;
    for (let i = s.drops.length - 1; i >= 0; i--) {
      const d = s.drops[i];
      d.v.y -= 9.8 * delta;
      d.p.addScaledVector(d.v, delta);
      if (d.p.y <= 0.012) {
        if (Math.abs(d.p.x) < 4.5 && Math.abs(d.p.z) < 4.5 && Math.random() < 0.25) {
          const index = s.nextSplat++ % SPLATS;
          s.splats[index] = { age: 0 };
          place(splats.current, index, d.p.x, 0.011 + (index % 20) * 0.0001, d.p.z, 0.12 + Math.random() * 0.22 * d.size);
        }
        s.drops.splice(i, 1);
      }
    }
    s.drops.forEach((d, i) => {
      dummy.position.copy(d.p);
      dummy.quaternion.setFromUnitVectors(FORWARD, d.v.clone().normalize());
      // Fast drops stretch into streaks.
      dummy.scale.set(d.size, d.size, d.size * (1 + d.v.length() * 0.75));
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.count = s.drops.length;
    if (s.drops.length || previous) mesh.instanceMatrix.needsUpdate = true;

    const splatFade = parts.splatShape.attributes.fade;
    s.splats.forEach((splat, index) => {
      if (!splat || splat.age > LIFE) return;
      splat.age += delta;
      splatFade.setX(index, opacity(splat.age));
      splatFade.needsUpdate = true;
    });

    const poolFade = parts.poolShape.attributes.fade;
    for (const pool of s.pools) {
      if (!pool || pool.age > LIFE) continue;
      pool.age += delta;
      const grow = THREE.MathUtils.clamp(pool.age / 0.9, 0, 1);
      const size = pool.size * 1.2 * (1 - (1 - grow) ** 3);
      dummy.position.set(pool.x, 0.014 + pool.index * 0.00008, pool.z);
      dummy.rotation.set(0, pool.turn, 0);
      dummy.scale.set(size, 1, size);
      dummy.updateMatrix();
      pools.current.setMatrixAt(pool.index, dummy.matrix);
      pools.current.instanceMatrix.needsUpdate = true;
      poolFade.setX(pool.index, opacity(pool.age));
      poolFade.needsUpdate = true;
    }
  });

  return (
    <group>
      <instancedMesh ref={drops} args={[parts.drop, parts.dropMaterial, DROPS]} frustumCulled={false} raycast={() => null} />
      <instancedMesh ref={splats} args={[parts.splatShape, parts.splat, SPLATS]} frustumCulled={false} raycast={() => null} />
      <instancedMesh ref={pools} args={[parts.poolShape, parts.pool, POOLS]} frustumCulled={false} raycast={() => null} />
    </group>
  );
}
