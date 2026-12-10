import { useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, OrbitControls, PerformanceMonitor } from '@react-three/drei';
import * as THREE from 'three';
import Board from './Board.jsx';
import Piece from './Piece.jsx';
import { useGame } from '../game/store.js';
import { THEMES } from '../game/themes.js';

// Pull the camera back on narrow screens so the whole board stays visible.
function FitCamera() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  useEffect(() => {
    const aspect = size.width / size.height;
    const distance = aspect < 1.3 ? 14 * Math.min(2.1, 1.3 / aspect) : 14;
    camera.position.setLength(distance);
  }, [camera, size.width, size.height]);
  return null;
}

// Shadows are only redrawn when something moves, which saves a full render pass.
function StillShadows() {
  const gl = useThree((s) => s.gl);
  const frames = useRef(0);
  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    return () => {
      gl.shadowMap.autoUpdate = true;
    };
  }, [gl]);
  useFrame(() => {
    if (frames.current < 10) {
      frames.current++;
      gl.shadowMap.needsUpdate = true;
    }
  });
  return null;
}

// Board and pieces turn together when the view is flipped.
function Table({ theme }) {
  const ref = useRef();
  const pieces = useGame((s) => s.pieces);
  const flipped = useGame((s) => s.flipped);

  useFrame(({ gl }, delta) => {
    const target = flipped ? Math.PI : 0;
    const current = ref.current.rotation.y;
    if (current === target) return;
    const next = THREE.MathUtils.damp(current, target, 6, Math.min(delta, 0.05));
    ref.current.rotation.y = Math.abs(next - target) < 0.001 ? target : next;
    gl.shadowMap.needsUpdate = true;
  });

  return (
    <group ref={ref}>
      <Board theme={theme} />
      {pieces.map((p) => (
        <Piece key={p.id} piece={p} />
      ))}
    </group>
  );
}

export default function Scene() {
  const theme = THEMES[useGame((s) => s.theme)];
  const [dpr, setDpr] = useState(() => Math.min(window.devicePixelRatio, 1.5));

  return (
    <Canvas shadows="percentage" dpr={dpr} camera={{ position: [0, 11, 9], fov: 40 }} gl={{ powerPreference: 'high-performance' }}
      onCreated={(state) => {
        if (import.meta.env.DEV) window.__three = state;
      }}
    >
      {/* Lower the resolution automatically on machines that can't keep up. */}
      <PerformanceMonitor onDecline={() => setDpr((d) => Math.max(0.75, d - 0.25))} />
      <color attach="background" args={[theme.background]} />
      <fog attach="fog" args={[theme.background, 34, 60]} />

      <hemisphereLight args={['#dfe8ff', '#3a2a1c', 0.7]} />
      <directionalLight
        position={[5, 10, 5]}
        intensity={2}
        color="#fff0dc"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={7}
        shadow-camera-bottom={-7}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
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

      <mesh rotation-x={-Math.PI / 2} position-y={-0.49} receiveShadow raycast={() => null}>
        <circleGeometry args={[30, 48]} />
        <meshStandardMaterial color={theme.frame} roughness={0.95} />
      </mesh>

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
      <StillShadows />
    </Canvas>
  );
}
