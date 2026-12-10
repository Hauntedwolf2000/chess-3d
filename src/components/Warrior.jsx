import { memo, useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { createWarrior, KINGDOMS, textureUrls, UNITS, unitUrl } from '../game/roster.js';
import { bleed, burst, effects, shake, warriors } from '../game/combat.js';
import { squareToXZ } from '../game/coords.js';
import { useGame } from '../game/store.js';

const URLS = UNITS.map(unitUrl);
const SYMBOL = { p: '♟', n: '♞', b: '♝', r: '♜', q: '♛', k: '♚' };
const ARMY = { w: KINGDOMS.w.color, b: KINGDOMS.b.color };

// A soft shadow plus a team-coloured ring, painted once per army. Far cheaper
// than real-time shadows for 32 animated characters.
const baseGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const baseMaterials = Object.fromEntries(
  Object.entries(ARMY).map(([key, color]) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const shade = ctx.createRadialGradient(64, 64, 6, 64, 64, 52);
    shade.addColorStop(0, 'rgba(0,0,0,0.65)');
    shade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = color;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(64, 64, 51, 0, Math.PI * 2);
    ctx.stroke();
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return [key, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false })];
  }),
);

// Small badge above each head so the chess piece is readable at a glance.
const badges = new Map();
function badge(color, type) {
  const key = color + type;
  if (!badges.has(key)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 96;
    const ctx = canvas.getContext('2d');
    ctx.beginPath();
    ctx.arc(48, 48, 42, 0, Math.PI * 2);
    ctx.fillStyle = ARMY[color];
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = '60px "Segoe UI Symbol", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(SYMBOL[type] + '︎', 48, 51);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    badges.set(key, new THREE.SpriteMaterial({ map: texture, depthWrite: false }));
  }
  return badges.get(key);
}

const yawTo = (from, to) => Math.atan2(to.x - from.x, to.y - from.y);
const turn = (from, to, amount) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * amount;

// Plans how a piece gets to its new square, with a fight on the way if it captures.
function plan(from, to, type, spec, strike) {
  const travel = (a, b) => {
    const distance = a.distanceTo(b);
    if (distance < 0.05) return [];
    if (type === 'n') return [{ kind: 'leap', from: a.clone(), to: b.clone(), duration: 0.7 }];
    const run = distance > 1.6;
    return [{ kind: 'walk', from: a.clone(), to: b.clone(), run, duration: Math.min(1.1, distance / (run ? 3.8 : 2)) }];
  };
  if (!strike) return travel(from, to);

  const victim = new THREE.Vector2(...squareToXZ(strike.square));
  const reach = spec.heavy ? 1.15 : spec.mounted ? 1.05 : 0.7;
  const gap = from.distanceTo(victim);
  // Stop at fighting distance; a mage already in range casts from where it stands.
  const stand = gap > reach ? victim.clone().lerp(from, reach / gap) : from.clone();
  return [
    ...travel(from, stand),
    // A first cut that wounds, then the killing blow.
    { kind: 'attack', victimId: strike.id, victim, duration: 0.75, struck: false, wound: true },
    { kind: 'attack', victimId: strike.id, victim, duration: 0.9, struck: false },
    { kind: 'wait', duration: 0.2 },
    ...travel(stand, to),
  ];
}

function Warrior({ piece }) {
  const files = useGLTF(URLS, false, true);
  const gltfs = useMemo(() => Object.fromEntries(UNITS.map((name, i) => [name, files[i]])), [files]);
  const textures = useTexture(useMemo(() => textureUrls(files), [files]));
  const { scene, clips, spec } = useMemo(
    () => createWarrior(gltfs, textures, piece.color, piece.type),
    [gltfs, textures, piece.color, piece.type],
  );
  const { height } = spec;

  const root = useRef();
  const body = useRef();
  const extras = useRef();
  const showBadges = useGame((s) => s.badges);
  const clickSquare = useGame((s) => s.clickSquare);

  const [x, z] = squareToXZ(piece.square);
  const rest = piece.color === 'w' ? Math.PI : 0;
  const state = useRef(null);
  state.current ??= {
    at: new THREE.Vector2(x, z), // where it is
    goal: new THREE.Vector2(x, z), // the square it belongs to
    yaw: rest,
    script: [],
    time: 0,
    dying: null, // seconds since the fatal blow
    waiting: 0,
    flinch: 0,
    gone: piece.captured,
  };

  // Animation playback with smooth cross-fades. Mounted units have two tracks,
  // rider and animal, that play the same action side by side.
  const anim = useMemo(() => {
    const mixer = new THREE.AnimationMixer(scene);
    const layers = ['', ...(spec.mounted ? ['mount_'] : [])].map((prefix) => ({ prefix, action: null }));
    let name = '';

    return {
      play(next, { once = false, duration, fade = 0.2 } = {}) {
        if (next === name && !once) return;
        name = next;
        for (const layer of layers) {
          const clip = THREE.AnimationClip.findByName(clips, layer.prefix + next);
          const action = mixer.clipAction(clip);
          if (action === layer.action && !once) continue;
          action.reset();
          action.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
          action.clampWhenFinished = once;
          action.timeScale = duration ? clip.duration / duration : 1;
          if (!once) action.time = Math.random() * clip.duration; // armies shouldn't breathe in unison
          if (layer.action && layer.action !== action) action.crossFadeFrom(layer.action, fade, false);
          action.play();
          layer.action = action;
        }
      },
      update: (delta) => mixer.update(delta),
      reset() {
        mixer.stopAllAction();
        layers.forEach((layer) => (layer.action = null));
        name = '';
      },
    };
  }, [scene, clips, spec.mounted]);

  useEffect(() => {
    anim.play('idle');
    return () => anim.reset();
  }, [anim]);

  // Other warriors reach this one through the registry.
  useEffect(() => {
    const handle = {
      position: () => state.current.at,
      hit(fromX, fromZ) {
        const s = state.current;
        if (s.dying !== null || s.gone) return;
        s.flinch = 0.45;
        bleed(s.at, { x: fromX, y: fromZ }, { amount: 55 });
        shake(0.05);
        useGame.getState().play('wound');
      },
      die(fromX, fromZ) {
        const s = state.current;
        if (s.dying !== null || s.gone) return;
        s.dying = 0;
        s.script = [];
        s.yaw = Math.atan2(fromX - s.at.x, fromZ - s.at.y);
        anim.play(Math.random() > 0.5 ? 'death' : 'death2', { once: true, duration: spec.heavy ? 2 : 1.3, fade: 0.08 });
        const from = { x: fromX, y: fromZ };
        bleed(s.at, from, { height: 0.75, amount: 170, spurt: 0.9 });
        // The pool forms where the body comes to rest, just behind where it stood.
        const dx = s.at.x - fromX;
        const dz = s.at.y - fromZ;
        const away = 0.25 / (Math.hypot(dx, dz) || 1);
        effects.pools.push({ x: s.at.x + dx * away, z: s.at.y + dz * away, size: spec.mounted ? 1.6 : 1.15 });
        burst([s.at.x, 0.8, s.at.y], '#ffd36b'); // steel sparks
        effects.slow = 0.35;
        shake(0.12);
        const { play } = useGame.getState();
        play('capture');
        if (spec.heavy) play('elephantDie');
        else {
          if (spec.mounted) play('horseDie');
          play('scream');
        }
      },
    };
    warriors.set(piece.id, handle);
    return () => warriors.delete(piece.id);
  }, [anim, piece.id, spec]);

  // New orders: the piece moved, was captured, or came back through undo / new game.
  useEffect(() => {
    const s = state.current;
    if (piece.captured) {
      s.waiting = 0;
      if (!piece.killer) s.gone = true; // restored from the network, no fight to show
      return;
    }
    if (s.gone || s.dying !== null) {
      Object.assign(s, { gone: false, dying: null, script: [], yaw: rest });
      s.at.set(x, z);
      s.goal.set(x, z);
      anim.reset();
      anim.play('idle');
      return;
    }
    if (s.goal.x === x && s.goal.y === z) return;
    // Finish any blow still in progress before taking the new order.
    for (const step of s.script) {
      if (step.kind === 'attack' && !step.struck) warriors.get(step.victimId)?.die(s.at.x, s.at.y);
    }
    s.goal.set(x, z);
    s.script = plan(s.at, s.goal, piece.type, spec, piece.strike);
    s.time = 0;
  }, [piece, x, z, rest, spec, anim]);

  useFrame((_, frameDelta) => {
    const s = state.current;
    const g = root.current;
    // The whole battle slows for a heartbeat on a killing blow.
    const delta = Math.min(frameDelta, 0.05) * (effects.slow > 0 ? 0.35 : 1);
    g.visible = !s.gone;
    if (s.gone) return;

    let lift = 0;
    let facing = s.yaw;
    const step = s.script[0];

    if (s.dying !== null) {
      s.dying += delta;
      // Lie where they fell for a moment, then sink into the board.
      const sink = Math.max(0, s.dying - 4.5);
      lift = -sink * 0.7;
      if (sink > 1) s.gone = true;
    } else if (step) {
      if ((step.kind === 'walk' || step.kind === 'leap') && !step.heard) {
        step.heard = true;
        // Footsteps stop when the piece arrives.
        useGame.getState().play(spec.heavy ? 'stomp' : spec.mounted ? 'gallop' : 'march', step.duration);
      }
      s.time += delta;
      const t = Math.min(1, s.time / step.duration);

      if (step.kind === 'walk') {
        anim.play(step.run ? 'run' : 'walk');
        s.at.lerpVectors(step.from, step.to, t);
        facing = yawTo(step.from, step.to);
      } else if (step.kind === 'leap') {
        anim.play('run');
        const e = t * t * (3 - 2 * t);
        s.at.lerpVectors(step.from, step.to, e);
        lift = Math.sin(Math.PI * e) * 1.1;
        facing = yawTo(step.from, step.to);
      } else if (step.kind === 'attack') {
        facing = yawTo(s.at, step.victim);
        if (!step.started) {
          step.started = true;
          anim.play(step.wound ? 'attack' : 'attack2', { once: true, duration: step.duration, fade: 0.12 });
          // Animals cry out as they charge in.
          if (step.wound && spec.mounted) useGame.getState().play(spec.heavy ? 'trumpet' : 'neigh');
        }
        if (!step.struck && t >= 0.5) {
          step.struck = true;
          const target = warriors.get(step.victimId);
          const { x: ax, y: az } = s.at;
          if (step.wound) {
            target?.hit(ax, az);
          } else {
            if (spec.heavy) {
              shake(0.22);
              burst([step.victim.x, 0.1, step.victim.y], '#c9a77a');
            }
            target?.die(ax, az);
          }
        }
      } else {
        anim.play('idle');
        facing = s.yaw;
      }

      if (t >= 1) {
        s.script.shift();
        s.time = 0;
        if (!s.script.length) anim.play('idle');
      }
    } else if (s.flinch > 0) {
      s.flinch -= delta;
    } else if (piece.captured) {
      // Brace and face the attacker until the blow arrives.
      const killer = warriors.get(piece.killer);
      if (killer) facing = yawTo(s.at, killer.position());
      anim.play('idle');
      s.waiting += delta;
      if (s.waiting > 5) warriors.get(piece.id)?.die(s.at.x, s.at.y);
    } else {
      s.at.set(s.goal.x, s.goal.y);
      facing = rest;
      const { over, checkSquare, turn: toMove, selected } = useGame.getState();
      // The winning army brandishes its weapons.
      if (over && checkSquare && toMove !== piece.color) anim.play('attack');
      else anim.play('idle');
      if (selected === piece.square) lift = 0.08;
    }

    s.yaw = turn(s.yaw, facing, 1 - Math.exp(-18 * delta));
    g.position.set(s.at.x, lift, s.at.y);
    // A wounded fighter reels back from the cut.
    const reel = s.flinch > 0 && s.dying === null ? Math.sin((s.flinch / 0.45) * Math.PI) : 0;
    body.current.rotation.set(-reel * (spec.mounted ? 0.1 : 0.3), s.yaw, 0, 'YXZ');
    extras.current.visible = s.dying === null;
    anim.update(delta);
  });

  return (
    <group ref={root} position={[x, 0, z]}>
      <group ref={body} rotation-y={rest}>
        <primitive object={scene} scale={spec.scale} dispose={null} />
      </group>
      <group ref={extras}>
        <mesh position-y={0.015} scale={spec.mounted ? 1.08 : 0.92} geometry={baseGeometry} material={baseMaterials[piece.color]} raycast={() => null} dispose={null} />
        {showBadges && (
          <sprite position-y={height + 0.12} scale={0.25} material={badge(piece.color, piece.type)} raycast={() => null} dispose={null} />
        )}
        {!piece.captured && (
          <mesh
            position-y={height * 0.45}
            visible={false}
            onClick={(e) => {
              if (e.delta > 6) return; // ignore camera drags
              e.stopPropagation();
              clickSquare(piece.square);
            }}
            onPointerOver={() => (document.body.style.cursor = 'pointer')}
            onPointerOut={() => (document.body.style.cursor = '')}
          >
            <cylinderGeometry args={[0.36, 0.4, height * 0.9, 10]} />
          </mesh>
        )}
      </group>
    </group>
  );
}

useGLTF.preload(URLS, false, true);

export default memo(Warrior);
