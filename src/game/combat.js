// Lets an attacking warrior tell its victim when the blow lands, and queues
// visual effects for <Effects /> to draw.
export const warriors = new Map(); // piece id -> { die(fromX, fromZ), position() }

export const effects = {
  bursts: [], // { position: [x, y, z], color }
  bolts: [], // { from, to, color, onHit }
  shake: 0,
};

export function burst(position, color) {
  effects.bursts.push({ position, color });
}

export function bolt(from, to, color, onHit) {
  effects.bolts.push({ from, to, color, onHit });
}

export function shake(amount) {
  effects.shake = Math.max(effects.shake, amount);
}
