import { memo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getSoldier, MATERIALS } from '../game/soldiers.js';
import { squareToXZ } from '../game/coords.js';
import { useGame } from '../game/store.js';

const { damp, lerp } = THREE.MathUtils;
const HEIGHT = { p: 1.15, r: 1.35, n: 1.3, b: 1.35, q: 1.3, k: 1.45 };

// Turn the short way round.
const turn = (from, to, amount) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * amount;

function Piece({ piece }) {
  const root = useRef();
  const body = useRef();
  const selected = useGame((s) => s.selected === piece.square && !piece.captured);
  const clickSquare = useGame((s) => s.clickSquare);
  const [x, z] = squareToXZ(piece.square);
  // Each army faces the enemy; knights stand a little side-on.
  const rest = (piece.color === 'w' ? Math.PI : 0) + (piece.type === 'n' ? 0.75 : 0.2);
  const anim = useRef(null);
  anim.current ??= { from: new THREE.Vector2(x, z), to: new THREE.Vector2(x, z), t: 1, duration: 0.5, lift: 0, dead: 0, first: true };
  const soldier = getSoldier(piece.color, piece.type);

  useFrame((state, frameDelta) => {
    const a = anim.current;
    const g = root.current;
    const b = body.current;
    const delta = Math.min(frameDelta, 0.05); // no big jumps after a slow frame

    // Start marching whenever the target square changes.
    if (a.to.x !== x || a.to.y !== z) {
      a.from.set(g.position.x, g.position.z);
      a.to.set(x, z);
      a.t = 0;
      a.duration = 0.35 + a.from.distanceTo(a.to) * 0.11;
    }

    const wasDead = a.dead;
    // A captured soldier waits for the attacker, topples, then sinks away.
    a.dead = piece.captured ? Math.min(a.dead + delta, 2) : 0;
    const liftTarget = selected ? 0.22 : 0;
    const busy = a.first || a.t < 1 || Math.abs(a.lift - liftTarget) > 0.002 || a.dead !== wasDead;
    if (!busy) return;
    a.first = false;

    a.t = Math.min(1, a.t + delta / a.duration);
    const e = a.t * a.t * (3 - 2 * a.t);
    const distance = a.from.distanceTo(a.to);
    const moving = a.t < 1;
    const arc = Math.sin(Math.PI * e);
    // Knights leap; everyone else marches with a step bounce.
    const bounce = !moving ? 0
      : piece.type === 'n' ? arc * 1.2
        : Math.abs(Math.sin(e * Math.PI * Math.max(2, Math.round(distance * 2)))) * 0.09 + (selected ? 0 : arc * 0.05);

    a.lift = damp(a.lift, liftTarget, 14, delta);
    const fall = THREE.MathUtils.clamp((a.dead - 0.35) / 0.4, 0, 1);
    const sink = THREE.MathUtils.clamp((a.dead - 1) / 0.5, 0, 1);

    g.position.set(lerp(a.from.x, a.to.x, e), bounce + a.lift - sink * 0.3, lerp(a.from.y, a.to.y, e));
    g.scale.setScalar(1 - sink);
    g.visible = sink < 1;

    const heading = moving && piece.type !== 'n' ? Math.atan2(a.to.x - a.from.x, a.to.y - a.from.y) : rest;
    b.rotation.y = turn(b.rotation.y, heading, moving ? 1 - Math.exp(-14 * delta) : 1);
    b.rotation.x = -fall * fall * (Math.PI / 2);
    b.position.y = fall * 0.12;

    state.gl.shadowMap.needsUpdate = true;
  });

  return (
    <group ref={root} position={[x, 0, z]}>
      <group ref={body} rotation-order="YXZ" rotation-y={rest}>
        {Object.entries(soldier).map(([finish, geometry]) => (
          <mesh
            key={finish}
            geometry={geometry}
            material={MATERIALS[finish]}
            castShadow
            receiveShadow
            raycast={() => null}
            dispose={null}
          />
        ))}
      </group>
      {/* A simple invisible cylinder takes the clicks, which is far cheaper than the detailed mesh. */}
      {!piece.captured && (
        <mesh
          position-y={HEIGHT[piece.type] / 2}
          visible={false}
          onClick={(e) => {
            if (e.delta > 6) return;
            e.stopPropagation();
            clickSquare(piece.square);
          }}
          onPointerOver={() => (document.body.style.cursor = 'pointer')}
          onPointerOut={() => (document.body.style.cursor = '')}
        >
          <cylinderGeometry args={[0.33, 0.36, HEIGHT[piece.type], 10]} />
        </mesh>
      )}
    </group>
  );
}

export default memo(Piece);
