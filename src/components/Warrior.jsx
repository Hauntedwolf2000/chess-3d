import { memo, useEffect, useMemo, useRef } from 'react';
import { createPortal, useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { createWarrior, KINGDOMS, modelUrl, MODELS } from '../game/roster.js';
import { createMount } from '../game/mounts.js';
import { bolt, burst, shake, warriors } from '../game/combat.js';
import { squareToXZ } from '../game/coords.js';
import { useGame } from '../game/store.js';

const URLS = MODELS.map(modelUrl);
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
    if (type === 'n') return [{ kind: 'leap', from: a.clone(), to: b.clone(), duration: 0.55 }];
    const run = distance > 1.6;
    return [{ kind: 'walk', from: a.clone(), to: b.clone(), run, duration: Math.min(0.9, distance / (run ? 5 : 2.8)) }];
  };
  if (!strike) return travel(from, to);

  const victim = new THREE.Vector2(...squareToXZ(strike.square));
  const reach = spec.magic ? 1.7 : spec.mount ? 1.0 : 0.8;
  const gap = from.distanceTo(victim);
  // Stop at fighting distance; a mage already in range casts from where it stands.
  const stand = gap > reach ? victim.clone().lerp(from, reach / gap) : from.clone();
  return [
    ...travel(from, stand),
    { kind: 'attack', victimId: strike.id, victim, duration: 0.8, struck: false },
    { kind: 'wait', duration: 0.2 },
    ...travel(stand, to),
  ];
}

function Warrior({ piece }) {
  const files = useGLTF(URLS, false, true);
  const gltfs = useMemo(() => Object.fromEntries(MODELS.map((name, i) => [name, files[i]])), [files]);
  const { scene, clips, spec } = useMemo(() => createWarrior(gltfs, piece.color, piece.type), [gltfs, piece.color, piece.type]);

  const mount = useMemo(() => (spec.mount ? createMount(spec.mount, piece.color) : null), [spec.mount, piece.color]);
  const size = mount ? mount.riderSize : spec.size;
  const height = mount ? mount.height : spec.size * 2.75;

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
    gone: piece.captured,
  };

  // Animation playback with smooth cross-fades. For cavalry and elephants the
  // same calls also drive the animal, and the rider stays seated.
  const anim = useMemo(() => {
    const mixer = new THREE.AnimationMixer(scene);
    let current = null;
    let name = '';
    const gait = { mode: 'idle', time: Math.random() * 10, since: 0, duration: 1, fallen: 0 };

    function start(next, { once = false, duration, fade = 0.15 }) {
      const clip = THREE.AnimationClip.findByName(clips, next) ?? THREE.AnimationClip.findByName(clips, 'Idle');
      const action = mixer.clipAction(clip);
      if (action === current && !once) return;
      action.reset();
      action.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity);
      action.clampWhenFinished = once;
      action.timeScale = duration ? clip.duration / duration : 1;
      if (!once) action.time = Math.random() * clip.duration; // armies shouldn't breathe in unison
      if (current && current !== action) action.crossFadeFrom(current, fade, false);
      action.play();
      current = action;
    }

    return {
      play(next, options = {}) {
        if (next === name && !options.once) return;
        name = next;
        if (!mount) return start(next, options);

        const attacking = next === spec.attack;
        gait.mode = attacking ? 'attack'
          : next.startsWith('Death') ? 'die'
            : next === 'Walking_A' ? 'walk'
              : next === 'Running_A' ? 'run'
                : next.startsWith('Jump') ? 'jump' : 'idle';
        gait.since = 0;
        gait.duration = options.duration ?? 1;
        if (attacking) start(`Seated_${next}`, options);
        else if (gait.mode === 'die') start(next, options);
        else if (next === 'Cheer') start('Seated_Cheer', {});
        else start('Sit_Chair_Idle', {});
      },
      update(delta) {
        mixer.update(delta);
        if (!mount) return;
        gait.time += delta;
        gait.since += delta;
        if (gait.mode === 'die') {
          // The animal keels over onto its side, taking the rider with it.
          gait.fallen = Math.min(1, gait.fallen + delta / 0.6);
          const f = gait.fallen * gait.fallen;
          mount.object.rotation.z = f * 1.45;
          mount.object.position.y = f * 0.22;
        } else {
          mount.pose(gait.mode, gait.time, Math.min(1, gait.since / gait.duration));
        }
      },
      reset() {
        mixer.stopAllAction();
        current = null;
        name = '';
        gait.mode = 'idle';
        gait.fallen = 0;
        mount?.object.rotation.set(0, 0, 0);
        mount?.object.position.set(0, 0, 0);
      },
    };
  }, [scene, clips, mount, spec.attack]);

  useEffect(() => {
    anim.play('Idle');
    return () => anim.reset();
  }, [anim]);

  // Other warriors reach this one through the registry.
  useEffect(() => {
    const handle = {
      position: () => state.current.at,
      die(fromX, fromZ) {
        const s = state.current;
        if (s.dying !== null || s.gone) return;
        s.dying = 0;
        s.script = [];
        s.yaw = Math.atan2(fromX - s.at.x, fromZ - s.at.y);
        anim.play(Math.random() > 0.5 ? 'Death_A' : 'Death_B', { once: true, duration: 1.0, fade: 0.06 });
        burst([s.at.x, 0.7, s.at.y], KINGDOMS[piece.color].color);
        burst([s.at.x, 0.8, s.at.y], '#ffd36b');
        shake(0.09);
        useGame.getState().play('capture');
      },
    };
    warriors.set(piece.id, handle);
    return () => warriors.delete(piece.id);
  }, [anim, piece.id, piece.color]);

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
      anim.play('Idle');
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
    const delta = Math.min(frameDelta, 0.05);
    g.visible = !s.gone;
    if (s.gone) return;

    let height = 0;
    let facing = s.yaw;
    const step = s.script[0];

    if (s.dying !== null) {
      s.dying += delta;
      // Lie where they fell for a moment, then sink into the board.
      const sink = Math.max(0, s.dying - 1.4);
      height = -sink * 0.7;
      if (sink > 1) s.gone = true;
    } else if (step) {
      s.time += delta;
      const t = Math.min(1, s.time / step.duration);

      if (step.kind === 'walk') {
        anim.play(step.run ? 'Running_A' : 'Walking_A');
        s.at.lerpVectors(step.from, step.to, t);
        facing = yawTo(step.from, step.to);
      } else if (step.kind === 'leap') {
        if (!step.started) anim.play('Jump_Full_Short', { once: true, duration: step.duration });
        step.started = true;
        const e = t * t * (3 - 2 * t);
        s.at.lerpVectors(step.from, step.to, e);
        height = Math.sin(Math.PI * e) * 1.3;
        facing = yawTo(step.from, step.to);
      } else if (step.kind === 'attack') {
        facing = yawTo(s.at, step.victim);
        if (!step.started) {
          step.started = true;
          anim.play(spec.attack, { once: true, duration: step.duration, fade: 0.12 });
          if (spec.magic) useGame.getState().play('spell');
          else useGame.getState().play('swing');
        }
        if (!step.struck && t >= (spec.mount ? 0.65 : 0.45)) {
          step.struck = true;
          const target = warriors.get(step.victimId);
          const { x: ax, y: az } = s.at;
          if (spec.magic) {
            bolt([ax, 1.0, az], [step.victim.x, 0.7, step.victim.y], KINGDOMS[piece.color].magic, () => target?.die(ax, az));
          } else if (spec.mount === 'elephant') {
            shake(0.22);
            burst([step.victim.x, 0.1, step.victim.y], '#c9a77a');
            target?.die(ax, az);
          } else {
            target?.die(ax, az);
          }
        }
      } else {
        anim.play('Idle');
        facing = s.yaw;
      }

      if (t >= 1) {
        s.script.shift();
        s.time = 0;
        if (!s.script.length) anim.play('Idle');
      }
    } else if (piece.captured) {
      // Brace and face the attacker until the blow arrives.
      const killer = warriors.get(piece.killer);
      if (killer) facing = yawTo(s.at, killer.position());
      anim.play('Idle_Combat');
      s.waiting += delta;
      if (s.waiting > 5) warriors.get(piece.id)?.die(s.at.x, s.at.y);
    } else {
      s.at.set(s.goal.x, s.goal.y);
      facing = rest;
      const { over, checkSquare, turn: toMove, selected } = useGame.getState();
      if (over && checkSquare && toMove !== piece.color) anim.play('Cheer');
      else anim.play(selected === piece.square ? 'Idle_Combat' : 'Idle');
    }

    s.yaw = turn(s.yaw, facing, 1 - Math.exp(-18 * delta));
    g.position.set(s.at.x, height, s.at.y);
    body.current.rotation.y = s.yaw;
    extras.current.visible = s.dying === null;
    anim.update(delta);
  });

  return (
    <group ref={root} position={[x, 0, z]}>
      <group ref={body} rotation-y={rest}>
        {mount ? (
          <>
            <primitive object={mount.object} dispose={null} />
            {createPortal(<primitive object={scene} scale={size} position-y={-mount.riderDrop} dispose={null} />, mount.saddle)}
          </>
        ) : (
          <primitive object={scene} scale={size} dispose={null} />
        )}
      </group>
      <group ref={extras}>
        <mesh position-y={0.015} scale={spec.mount ? 1.08 : 0.92} geometry={baseGeometry} material={baseMaterials[piece.color]} raycast={() => null} dispose={null} />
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
