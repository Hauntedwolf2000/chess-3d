// Impact sparks and spell bolts.
import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { burst, effects } from '../game/combat.js';

const SPARKS = 36;
const orbGeometry = new THREE.SphereGeometry(0.13, 16, 12);

function makeBurst({ position, color }) {
  const points = new Float32Array(SPARKS * 3);
  const velocity = Array.from({ length: SPARKS }, () =>
    new THREE.Vector3().randomDirection().multiplyScalar(1 + Math.random() * 2.2).setY(Math.random() * 3),
  );
  for (let i = 0; i < SPARKS; i++) points.set(position, i * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
  const material = new THREE.PointsMaterial({ color, size: 0.09, transparent: true, depthWrite: false });
  const object = new THREE.Points(geometry, material);
  object.frustumCulled = false;
  return { object, velocity, age: 0 };
}

function makeBolt({ from, to, color, onHit }) {
  const object = new THREE.Mesh(orbGeometry, new THREE.MeshBasicMaterial({ color }));
  const halo = new THREE.Mesh(
    orbGeometry,
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  halo.scale.setScalar(2.2);
  object.add(halo);
  object.position.set(...from);
  return { object, from: new THREE.Vector3(...from), to: new THREE.Vector3(...to), color, onHit, age: 0 };
}

function dispose(object) {
  object.removeFromParent();
  object.traverse((o) => {
    if (o.isPoints) o.geometry.dispose();
    o.material?.dispose();
  });
}

export default function Effects() {
  const group = useRef();
  const live = useRef({ bursts: [], bolts: [] });

  useEffect(
    () => () => {
      Object.values(live.current).flat().forEach((e) => dispose(e.object));
      live.current = { bursts: [], bolts: [] };
    },
    [],
  );

  useFrame((_, frameDelta) => {
    const delta = Math.min(frameDelta, 0.05);
    const { bursts, bolts } = live.current;

    for (const spec of effects.bolts.splice(0)) {
      const b = makeBolt(spec);
      bolts.push(b);
      group.current.add(b.object);
    }
    for (let i = bolts.length - 1; i >= 0; i--) {
      const b = bolts[i];
      b.age += delta;
      const t = Math.min(1, b.age / 0.35);
      b.object.position.lerpVectors(b.from, b.to, t);
      b.object.position.y += Math.sin(Math.PI * t) * 0.4;
      if (t === 1) {
        burst(b.to.toArray(), b.color);
        b.onHit();
        dispose(b.object);
        bolts.splice(i, 1);
      }
    }

    for (const spec of effects.bursts.splice(0)) {
      const b = makeBurst(spec);
      bursts.push(b);
      group.current.add(b.object);
    }
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.age += delta;
      const position = b.object.geometry.attributes.position;
      b.velocity.forEach((v, j) => {
        v.y -= 9 * delta;
        position.setXYZ(j, position.getX(j) + v.x * delta, Math.max(0.02, position.getY(j) + v.y * delta), position.getZ(j) + v.z * delta);
      });
      position.needsUpdate = true;
      b.object.material.opacity = 1 - b.age / 0.8;
      if (b.age > 0.8) {
        dispose(b.object);
        bursts.splice(i, 1);
      }
    }

    // Brief jolt of the table when a blow lands.
    effects.shake = Math.max(0, effects.shake - delta * 0.35);
    const s = effects.shake;
    group.current.parent.position.set((Math.random() - 0.5) * s, (Math.random() - 0.5) * s * 0.5, 0);
  });

  return <group ref={group} />;
}
