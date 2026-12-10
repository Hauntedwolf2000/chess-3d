// Computer opponent: negamax with alpha-beta pruning, run off the main thread.
// Uses chess.js internal move methods (_moves/_makeMove/_undoMove) because the
// public ones build SAN and FEN strings per move, which is far too slow to search.
import { Chess } from 'chess.js';

const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
const MATE = 100000;

const LEVELS = {
  easy: { depth: 1, time: 500, noise: 120 },
  medium: { depth: 2, time: 1500, noise: 20 },
  hard: { depth: 4, time: 3500, noise: 0 },
};

const TIMEOUT = Symbol('timeout');
let deadline = Infinity;

// Static score from the side-to-move's point of view.
function evaluate(chess) {
  let score = 0;
  for (let i = 0; i < 128; i++) {
    if (i & 0x88) continue;
    const piece = chess._board[i];
    if (!piece) continue;
    const row = i >> 4; // 0 = rank 8
    const file = i & 7;
    const center = 3.5 - Math.max(Math.abs(file - 3.5), Math.abs(row - 3.5));
    const advance = piece.color === 'w' ? 6 - row : row - 1;
    let v = VALUE[piece.type];
    if (piece.type === 'p') v += advance * 8 + (file > 1 && file < 6 ? advance * 4 : 0);
    else if (piece.type === 'n') v += center * 14;
    else if (piece.type === 'b') v += center * 9;
    else if (piece.type === 'q') v += center * 3;
    else if (piece.type === 'k') v -= center * 15;
    score += piece.color === 'w' ? v : -v;
  }
  return chess.turn() === 'w' ? score : -score;
}

// Captures first (most valuable victim, cheapest attacker) so pruning works well.
const priority = (m) =>
  (m.captured ? 10 * VALUE[m.captured] - VALUE[m.piece] : 0) + (m.promotion ? VALUE[m.promotion] : 0);

const ordered = (moves) => moves.sort((a, b) => priority(b) - priority(a));

function quiesce(chess, alpha, beta, depth) {
  const stand = evaluate(chess);
  if (stand >= beta) return beta;
  alpha = Math.max(alpha, stand);
  if (depth === 0) return alpha;
  for (const move of ordered(chess._moves().filter((m) => m.captured))) {
    chess._makeMove(move);
    const score = -quiesce(chess, -beta, -alpha, depth - 1);
    chess._undoMove();
    if (score >= beta) return beta;
    alpha = Math.max(alpha, score);
  }
  return alpha;
}

function search(chess, depth, alpha, beta, ply) {
  if (performance.now() > deadline) throw TIMEOUT;
  const moves = chess._moves();
  if (moves.length === 0) return chess.isCheck() ? -MATE + ply : 0;
  if (depth === 0) return quiesce(chess, alpha, beta, 4);
  for (const move of ordered(moves)) {
    chess._makeMove(move);
    const score = -search(chess, depth - 1, -beta, -alpha, ply + 1);
    chess._undoMove();
    if (score >= beta) return beta;
    alpha = Math.max(alpha, score);
  }
  return alpha;
}

const square = (i) => 'abcdefgh'[i & 7] + (8 - (i >> 4));

function bestMove(fen, level) {
  const { depth, time, noise } = LEVELS[level];
  const root = ordered(new Chess(fen)._moves());
  let best = root[0];
  deadline = performance.now() + time;

  // Iterative deepening: keep the answer from the last depth that finished.
  for (let d = 1; d <= depth; d++) {
    const chess = new Chess(fen); // fresh copy, since a timeout leaves moves applied
    let top = -Infinity;
    let pick = best;
    try {
      for (const move of [best, ...root.filter((m) => m !== best)]) {
        chess._makeMove(move);
        const alpha = noise ? -MATE * 2 : top;
        let score = -search(chess, d - 1, -MATE * 2, -alpha, 1);
        chess._undoMove();
        score += Math.random() * noise;
        if (score > top) {
          top = score;
          pick = move;
        }
      }
    } catch (err) {
      if (err !== TIMEOUT) throw err;
      break;
    }
    best = pick;
  }

  return {
    from: square(best.from),
    to: square(best.to),
    promotion: best.promotion,
  };
}

self.onmessage = ({ data }) => {
  self.postMessage({ id: data.id, move: bestMove(data.fen, data.level) });
};
