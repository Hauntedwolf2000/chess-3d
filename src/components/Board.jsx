import { useEffect, useMemo } from 'react';
import { RoundedBox } from '@react-three/drei';
import { useGame } from '../game/store.js';
import { squareToXZ } from '../game/coords.js';
import { BOARD_SIZE, boardTexture } from '../game/textures.js';

function Flat({ square, color, opacity, y }) {
  const [x, z] = squareToXZ(square);
  return (
    <mesh position={[x, y, z]} rotation-x={-Math.PI / 2} raycast={() => null}>
      <planeGeometry args={[0.98, 0.98]} />
      <meshBasicMaterial color={color} transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
}

function Target({ square, capture, color }) {
  const [x, z] = squareToXZ(square);
  return (
    <mesh position={[x, 0.012, z]} rotation-x={-Math.PI / 2} raycast={() => null}>
      {capture ? <ringGeometry args={[0.39, 0.48, 32]} /> : <circleGeometry args={[0.15, 24]} />}
      <meshBasicMaterial color={capture ? '#ff4560' : color} transparent opacity={0.9} depthWrite={false} />
    </mesh>
  );
}

export default function Board({ theme }) {
  const selected = useGame((s) => s.selected);
  const targets = useGame((s) => s.targets);
  const lastMove = useGame((s) => s.lastMove);
  const checkSquare = useGame((s) => s.checkSquare);
  const clickSquare = useGame((s) => s.clickSquare);
  const texture = useMemo(() => boardTexture(theme), [theme]);
  useEffect(() => () => texture.dispose(), [texture]);

  const onClick = (e) => {
    if (e.delta > 6) return; // ignore camera drags
    e.stopPropagation();
    const p = e.object.parent.worldToLocal(e.point.clone());
    const file = Math.floor(p.x + 4);
    const rank = Math.floor(4 - p.z);
    if (file >= 0 && file < 8 && rank >= 0 && rank < 8) clickSquare('abcdefgh'[file] + (rank + 1));
  };

  return (
    <group>
      <RoundedBox args={[BOARD_SIZE + 0.2, 0.46, BOARD_SIZE + 0.2]} radius={0.1} smoothness={3} position={[0, -0.24, 0]}>
        <meshStandardMaterial color={theme.frame} roughness={0.45} metalness={0.2} />
      </RoundedBox>

      <mesh rotation-x={-Math.PI / 2} receiveShadow onClick={onClick}>
        <planeGeometry args={[BOARD_SIZE, BOARD_SIZE]} />
        <meshStandardMaterial map={texture} roughness={0.4} metalness={0.1} />
      </mesh>

      {lastMove && (
        <>
          <Flat square={lastMove.from} color={theme.accent} opacity={0.25} y={0.004} />
          <Flat square={lastMove.to} color={theme.accent} opacity={0.4} y={0.004} />
        </>
      )}
      {selected && <Flat square={selected} color={theme.accent} opacity={0.65} y={0.006} />}
      {checkSquare && <Flat square={checkSquare} color="#ff2d4a" opacity={0.75} y={0.008} />}
      {targets.map((t) => (
        <Target key={t.san} square={t.to} capture={Boolean(t.captured)} color={theme.accent} />
      ))}
    </group>
  );
}
