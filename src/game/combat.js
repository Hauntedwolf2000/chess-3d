// Lets an attacking warrior tell its victim when the blow lands, and queues
// visual effects for <Effects /> to draw.
export const warriors = new Map(); // piece id -> { die(fromX, fromZ), position() }

export const effects = {
  bursts: [], // { position: [x, y, z], color }
  blood: [], // { position, direction: [x, z], amount, spurt }
  pools: [], // { x, z, size }
  shake: 0,
  slow: 0, // seconds of slow motion left, for the killing blow
};

// `from` is the attacker, so the blood flies away from the blow.
export function bleed(at, from, { height = 0.6, amount = 30, spurt = 0 } = {}) {
  const dx = at.x - from.x;
  const dz = at.y - from.y;
  const length = Math.hypot(dx, dz) || 1;
  effects.blood.push({ position: [at.x, height, at.y], direction: [dx / length, dz / length], amount, spurt });
}

export function burst(position, color) {
  effects.bursts.push({ position, color });
}

export function shake(amount) {
  effects.shake = Math.max(effects.shake, amount);
}
