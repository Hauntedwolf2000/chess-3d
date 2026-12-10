// Peer-to-peer rooms over WebRTC. PeerJS's free public server only introduces the
// browsers by number; moves then travel directly between them.
//
// A host has two numbers. The room number gives the one opponent seat; the
// audience code only lets people watch, so it is safe to share widely.
import { Peer } from 'peerjs';

const PLAY = 'chess3d-room-';
const WATCH = 'chess3d-watch-';
const TIMEOUT_MS = 15000;
const MAX_AUDIENCE = 30;

let peer = null; // our own connection to the server
let link = null; // the opponent (for a host) or the host (for everyone else)
let gate = null; // the host's second identity, where the audience arrives
let audience = new Set();
let timer = null;

const newCode = () => String(Math.floor(100000 + Math.random() * 900000));

export function leaveRoom() {
  clearTimeout(timer);
  const old = [peer, gate];
  peer = null;
  link = null;
  gate = null;
  audience = new Set();
  old.forEach((p) => p?.destroy());
}

export const sendToFriend = (message) => {
  if (link?.open) link.send(message);
};

export const sendToAudience = (message) => {
  for (const viewer of audience) if (viewer.open) viewer.send(message);
};

function wire(conn, on) {
  link = conn;
  conn.on('open', () => {
    clearTimeout(timer);
    on.connected();
  });
  conn.on('data', (data) => conn === link && on.data(data));
  conn.on('close', () => {
    if (conn !== link) return;
    link = null;
    on.disconnected();
  });
}

function turnAway(conn) {
  conn.on('open', () => {
    conn.send({ type: 'full' });
    setTimeout(() => conn.close(), 500);
  });
}

function describeError(err) {
  if (err.type === 'peer-unavailable') return 'No game with that number. Check it and try again.';
  if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(err.type))
    return 'Could not reach the connection server. Check your internet.';
  if (err.type === 'browser-incompatible') return 'This browser does not support online play.';
  return 'Connection failed. Please try again.';
}

// Losing the server doesn't drop a game, but reconnect so others can still arrive.
const stayListed = (me, current) =>
  me.on('disconnected', () => setTimeout(() => current() && !me.destroyed && me.reconnect(), 2000));

function openGate(on) {
  const code = newCode();
  const me = new Peer(WATCH + code);
  gate = me;
  const viewers = audience;

  me.on('open', () => gate === me && on.audienceReady(code));
  me.on('connection', (conn) => {
    if (viewers.size >= MAX_AUDIENCE) return turnAway(conn);
    // Nothing a viewer sends is ever read.
    conn.on('open', () => {
      viewers.add(conn);
      on.viewers(viewers.size);
      conn.send(on.board());
    });
    conn.on('close', () => {
      if (viewers.delete(conn) && gate === me) on.viewers(viewers.size);
    });
  });
  stayListed(me, () => gate === me);
  me.on('error', (err) => {
    if (gate === me && err.type === 'unavailable-id') {
      me.destroy();
      openGate(on);
    }
  });
}

export function hostRoom(on) {
  leaveRoom();
  const room = newCode();
  const me = new Peer(PLAY + room);
  peer = me;

  me.on('open', () => {
    if (peer !== me) return;
    on.ready(room);
    openGate(on);
  });
  me.on('connection', (conn) => {
    if (link?.open) turnAway(conn); // the opponent seat is taken
    else wire(conn, on);
  });
  stayListed(me, () => peer === me);
  me.on('error', (err) => {
    if (peer !== me) return;
    if (err.type === 'unavailable-id') hostRoom(on); // number taken, pick another
    else if (!link?.open) on.error(describeError(err));
  });
}

function connectTo(id, on) {
  leaveRoom();
  const me = new Peer();
  peer = me;

  const fail = (message) => {
    if (peer !== me) return;
    leaveRoom();
    on.error(message);
  };
  timer = setTimeout(() => fail('Timed out. Is the host still in the game?'), TIMEOUT_MS);

  me.on('open', () => peer === me && wire(me.connect(id, { reliable: true }), on));
  me.on('error', (err) => {
    if (!link?.open) fail(describeError(err));
  });
}

export const joinRoom = (room, on) => connectTo(PLAY + room, on);
export const watchRoom = (code, on) => connectTo(WATCH + code, on);
