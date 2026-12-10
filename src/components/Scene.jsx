import { Suspense, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls, PerformanceMonitor } from '@react-three/drei';
import * as THREE from 'three';
import Board from './Board.jsx';
import Warrior from './Warrior.jsx';
import Effects from './Effects.jsx';
import Blood from './Blood.jsx';
import Battlefield, { HORIZON } from './Battlefield.jsx';
import { useGame } from '../game/store.js';
import { THEMES } from '../game/themes.js';

// Pull the camera back on narrow screens so the whole board stays visible, and
// set the board low in the frame to leave room for the mountains.
function FitCamera() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  useEffect(() => {
    const aspect = size.width / size.height;
    const distance = aspect < 1.3 ? 13 * Math.min(2.1, 1.3 / aspect) : 13;
    camera.position.setLength(distance);
    camera.setViewOffset(size.width, size.height, 0, -size.height * 0.22, size.width, size.height);
  }, [camera, size.width, size.height]);
  return null;
}

// Board and pieces turn together when the view is flipped.
function Table({ theme }) {
  const ref = useRef();
  const pieces = useGame((s) => s.pieces);
  const flipped = useGame((s) => s.flipped);

  useFrame((_, delta) => {
    const target = flipped ? Math.PI : 0;
    const current = ref.current.rotation.y;
    if (current === target) return;
    const next = THREE.MathUtils.damp(current, target, 6, Math.min(delta, 0.05));
    ref.current.rotation.y = Math.abs(next - target) < 0.001 ? target : next;
  });

  return (
    <group ref={ref}>
      <Board theme={theme} />
      <Suspense fallback={null}>
        {pieces.map((p) => (
          <Warrior key={p.id} piece={p} />
        ))}
      </Suspense>
      <Effects />
      <Blood />
    </group>
  );
}

export default function Scene() {
  const theme = THEMES[useGame((s) => s.theme)];
  const [dpr, setDpr] = useState(() => Math.min(window.devicePixelRatio, 1.25));

  return (
    <Canvas dpr={dpr} camera={{ position: [0, 5.6, 11.8], fov: 46 }} gl={{ powerPreference: 'high-performance' }}
      onCreated={(state) => {
        if (import.meta.env.DEV) window.__three = state;
      }}
    >
      {/* Lower the resolution automatically on machines that can't keep up. */}
      <PerformanceMonitor onDecline={() => setDpr((d) => Math.max(0.75, d - 0.25))} />
      <fog attach="fog" args={[HORIZON, 42, 150]} />

      <hemisphereLight args={['#eef3ff', '#6b5540', 1.3]} />
      <directionalLight
        position={[5, 10, 5]}
        intensity={2.5}
        color="#fff0dc"
      />
      <directionalLight position={[-7, 4, -6]} intensity={0.7} color="#9fc0ff" />

      {/* Reflections for the armour, rendered once at start. */}
      <Environment resolution={128} frames={1}>
        <Lightformer intensity={2} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[8, 8, 1]} />
        <Lightformer intensity={1.3} position={[-6, 2, 2]} rotation-y={Math.PI / 2} scale={[8, 2, 1]} />
        <Lightformer intensity={1.3} position={[6, 2, -2]} rotation-y={-Math.PI / 2} scale={[8, 2, 1]} />
        <Lightformer intensity={0.8} position={[0, 2, 8]} rotation-y={Math.PI} scale={[8, 1, 1]} />
      </Environment>

      <Table theme={theme} />

      <Battlefield />

      <OrbitControls
        makeDefault
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        minDistance={7}
        maxDistance={34}
        maxPolarAngle={Math.PI / 2.3}
      />
      <FitCamera />
    </Canvas>
  );
}
