import { create } from 'zustand';
import { Chess } from 'chess.js';
import { setSoundEnabled, sounds } from './sound.js';
import { hostRoom, joinRoom, leaveRoom, sendToAudience, sendToFriend, watchRoom } from './online.js';

const chess = new Chess();
let worker = null;
let requestId = 0;
let aiTimer = null;
let snapshots = []; // piece lists before each move, for undo

// Every piece keeps a stable id so React can animate it from square to square.
const initialPieces = () =>
  new Chess()
    .board()
    .flat()
    .filter(Boolean)
    .map((p) => ({ id: `${p.color}${p.type}-${p.square}`, ...p, captured: false }));

function describe() {
  const side = chess.turn() === 'w' ? 'Blue' : 'Red';
  const other = side === 'Blue' ? 'Red' : 'Blue';
  if (chess.isCheckmate()) return { over: true, status: `Checkmate: ${other} kingdom wins` };
  if (chess.isStalemate()) return { over: true, status: 'Draw by stalemate' };
  if (chess.isThreefoldRepetition()) return { over: true, status: 'Draw by repetition' };
  if (chess.isInsufficientMaterial()) return { over: true, status: 'Draw: not enough material' };
  if (chess.isDraw()) return { over: true, status: 'Draw by the fifty-move rule' };
  return { over: false, status: chess.isCheck() ? `${side} is in check` : `${side} to move` };
}

function checkedKing() {
  if (!chess.isCheck()) return null;
  return chess.board().flat().find((p) => p && p.type === 'k' && p.color === chess.turn()).square;
}

const snapshot = () => ({
  turn: chess.turn(),
  history: chess.history(),
  checkSquare: checkedKing(),
  ...describe(),
});

let searching = false;

function cancelAi() {
  requestId++;
  clearTimeout(aiTimer);
  // The worker is kept alive between moves; only stop it mid-search.
  if (searching) {
    worker.terminate();
    worker = null;
    searching = false;
  }
}

const startWorker = () => (worker ??= new Worker(new URL('./ai.worker.js', import.meta.url), { type: 'module' }));

const freshGame = () => ({
  pieces: initialPieces(),
  selected: null,
  targets: [],
  lastMove: null,
  promotion: null,
  thinking: false,
});

// phase: idle | opening | waiting | joining | connected | lost
// watch: the audience code. viewers: how many are watching (known to the host).
const offline = { phase: 'idle', room: '', watch: '', viewers: 0, error: '' };

export const useGame = create((set, get) => {
  function resetBoard() {
    cancelAi();
    chess.reset();
    snapshots = [];
    set({ ...freshGame(), ...snapshot() });
  }

  const board = () => ({
    type: 'sync',
    watch: get().net.watch,
    moves: chess.history({ verbose: true }).map(({ from, to, promotion }) => ({ from, to, promotion })),
  });
  const sendBoard = () => sendToFriend(board());
  const updateNet = (changes) => set((s) => ({ net: { ...s.net, ...changes } }));

  // What to do when things happen on the network. The host plays White and owns
  // the game; a friend who drops can rejoin and receives the current board.
  // role: 'host' | 'guest' (the opponent) | 'viewer' (the audience)
  const handlers = (role) => {
    const isHost = role === 'host';
    return {
    ready: (room) => updateNet({ phase: 'waiting', room, error: '' }),
    audienceReady: (watch) => {
      updateNet({ watch });
      sendBoard(); // tells an opponent who is already seated
    },
    viewers: (viewers) => updateNet({ viewers }),
    board,
    connected: () => {
      updateNet({ phase: 'connected', error: '' });
      if (isHost) sendBoard();
    },
    data: (message) => {
      if (message?.type === 'move') {
        const { myColor } = get();
        if (chess.turn() === myColor) return;
        try {
          get().makeMove(message.move, { remote: true });
        } catch {
          if (isHost) sendBoard(); // boards disagree, so resend ours
        }
      } else if (message?.type === 'sync' && !isHost) {
        if (message.watch) updateNet({ watch: message.watch });
        resetBoard();
        message.moves.forEach((m) => get().makeMove(m, { remote: true, silent: true }));
      } else if (message?.type === 'full') {
        leaveRoom();
        const error = role === 'viewer' ? 'The audience is full.' : 'That room already has two players. Ask for the audience code to watch.';
        set({ watching: false, net: { ...offline, error } });
      }
    },
    disconnected: () =>
      set((s) => ({
        selected: null,
        targets: [],
        promotion: null,
        net: {
          ...s.net,
          phase: isHost ? 'waiting' : 'lost',
          error: role === 'viewer' ? 'The host left the game.' : 'Your friend disconnected.',
        },
      })),
    error: (error) => set({ watching: false, myColor: 'w', flipped: false, net: { ...offline, error } }),
    };
  };

  return {
    ...freshGame(),
    ...snapshot(),
    mode: 'ai',
    level: 'medium',
    theme: 'marble',
    soundOn: true,
    badges: true,
    flipped: false,
    myColor: 'w', // null while watching
    watching: false,
    net: offline,

    play(name, seconds) {
      if (get().soundOn) sounds[name](seconds);
    },

    canMove() {
      const { mode, thinking, over, promotion, net, myColor } = get();
      if (over || thinking || promotion) return false;
      if (mode === 'ai') return chess.turn() === 'w';
      if (mode === 'online') return net.phase === 'connected' && chess.turn() === myColor;
      return true;
    },

    clickSquare(square) {
      if (!get().canMove()) return;
      const { selected, targets } = get();

      const target = targets.find((t) => t.to === square);
      if (selected && target) {
        if (target.promotion) set({ promotion: { from: selected, to: square } });
        else get().makeMove({ from: selected, to: square });
        return;
      }

      const piece = chess.get(square);
      if (piece && piece.color === chess.turn() && square !== selected) {
        set({ selected: square, targets: chess.moves({ square, verbose: true }) });
        get().play('select');
      } else {
        set({ selected: null, targets: [] });
      }
    },

    promote(type) {
      const { promotion } = get();
      set({ promotion: null });
      if (type) get().makeMove({ ...promotion, promotion: type });
      else set({ selected: null, targets: [] });
    },

    makeMove(input, { remote = false, silent = false } = {}) {
      const move = chess.move(input); // throws if the move is illegal
      const before = get().pieces;
      snapshots.push(before);

      // En passant captures a pawn that is not on the destination square.
      const capturedSquare = move.isEnPassant() ? move.to[0] + move.from[1] : move.to;
      const rank = move.from[1];
      const rook = move.isKingsideCastle()
        ? { from: `h${rank}`, to: `f${rank}` }
        : move.isQueensideCastle()
          ? { from: `a${rank}`, to: `d${rank}` }
          : null;

      const attacker = before.find((p) => !p.captured && p.square === move.from);
      const victim = move.captured ? before.find((p) => !p.captured && p.square === capturedSquare) : null;

      // `strike` and `killer` tell the 3D warriors to act out the fight.
      const pieces = before.map((p) => {
        if (p === attacker) {
          const strike = victim && !silent ? { id: victim.id, square: capturedSquare } : null;
          return { ...p, square: move.to, type: move.promotion ?? p.type, strike };
        }
        if (p === victim) return { ...p, captured: true, killer: silent ? null : attacker.id };
        if (!p.captured && rook && p.square === rook.from) return { ...p, square: rook.to, strike: null };
        return p;
      });

      set({ pieces, selected: null, targets: [], lastMove: { from: move.from, to: move.to }, ...snapshot() });

      if (get().mode === 'online' && !silent) {
        const message = { type: 'move', move: { from: move.from, to: move.to, promotion: move.promotion } };
        if (!remote) sendToFriend(message);
        sendToAudience(message); // only a host has an audience
      }
      if (silent) return;
      const { over } = get();
      // A capture makes its own noise when the blow lands.
      if (over) get().play('end');
      else if (chess.isCheck()) get().play('check');
      get().maybeAiMove(move.captured ? 2400 : 500);
    },

    maybeAiMove(delay) {
      const { mode, level, over } = get();
      if (mode !== 'ai' || over || chess.turn() !== 'b') return;
      cancelAi();
      const id = requestId;
      set({ thinking: true });
      // Think while the player's piece is still moving, so there is no extra wait.
      const started = performance.now();
      searching = true;
      startWorker().onmessage = ({ data }) => {
        if (data.id !== requestId) return;
        searching = false;
        aiTimer = setTimeout(() => {
          set({ thinking: false });
          get().makeMove(data.move);
        }, Math.max(0, delay - (performance.now() - started)));
      };
      worker.postMessage({ id, fen: chess.fen(), level });
    },

    undo() {
      if (!snapshots.length || get().mode === 'online') return;
      cancelAi();
      let pieces;
      const step = () => {
        chess.undo();
        pieces = snapshots.pop();
      };
      step();
      // Against the computer, go back to the player's own turn.
      if (get().mode === 'ai' && chess.turn() === 'b' && snapshots.length) step();
      const last = chess.history({ verbose: true }).at(-1);
      set({
        pieces: pieces.map((p) => ({ ...p, strike: null })),
        selected: null,
        targets: [],
        promotion: null,
        thinking: false,
        lastMove: last ? { from: last.from, to: last.to } : null,
        ...snapshot(),
      });
    },

    newGame() {
      const { mode, myColor } = get();
      if (mode === 'online' && myColor !== 'w') return; // only the host restarts
      resetBoard();
      if (mode === 'online') {
        sendBoard();
        sendToAudience(board());
      }
    },

    setMode(mode) {
      if (mode === get().mode) return;
      leaveRoom();
      set({ mode, flipped: false, myColor: 'w', watching: false, net: offline });
      resetBoard();
    },

    host() {
      resetBoard();
      set({ mode: 'online', myColor: 'w', watching: false, flipped: false, net: { ...offline, phase: 'opening' } });
      hostRoom(handlers('host'));
    },

    join(room) {
      if (!/^\d{6}$/.test(room)) {
        set({ net: { ...offline, error: 'Room numbers have 6 digits.' } });
        return;
      }
      resetBoard();
      set({ mode: 'online', myColor: 'b', watching: false, flipped: true, net: { ...offline, phase: 'joining', room } });
      joinRoom(room, handlers('guest'));
    },

    watch(code) {
      if (!/^\d{6}$/.test(code)) {
        set({ net: { ...offline, error: 'Audience codes have 6 digits.' } });
        return;
      }
      resetBoard();
      set({ mode: 'online', myColor: null, watching: true, flipped: false, net: { ...offline, phase: 'joining', watch: code } });
      watchRoom(code, handlers('viewer'));
    },

    leave() {
      leaveRoom();
      set({ net: offline, myColor: 'w', watching: false, flipped: false });
      resetBoard();
    },

    setLevel: (level) => set({ level }),
    setTheme: (theme) => set({ theme }),
    toggleBadges: () => set((s) => ({ badges: !s.badges })),
    toggleSound: () => {
      const soundOn = !get().soundOn;
      setSoundEnabled(soundOn);
      set({ soundOn });
    },
    flip: () => set((s) => ({ flipped: !s.flipped })),
  };
});

startWorker(); // load it up front so the first reply is instant

if (import.meta.env.DEV) window.__game = useGame;
