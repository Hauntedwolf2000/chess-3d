// Peer-to-peer rooms over WebRTC. PeerJS's free public server only introduces the
// two browsers by room number; moves then travel directly between them.
import { Peer } from 'peerjs';

const PREFIX = 'chess3d-room-';
const TIMEOUT_MS = 15000;

let peer = null;
let link = null;
let timer = null;

export function leaveRoom() {
  clearTimeout(timer);
  const old = peer;
  peer = null;
  link = null;
  old?.destroy();
}

export const sendToFriend = (message) => {
  if (link?.open) link.send(message);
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

function describeError(err) {
  if (err.type === 'peer-unavailable') return 'No room with that number. Check it and try again.';
  if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(err.type))
    return 'Could not reach the connection server. Check your internet.';
  if (err.type === 'browser-incompatible') return 'This browser does not support online play.';
  return 'Connection failed. Please try again.';
}

export function hostRoom(on) {
  leaveRoom();
  const room = String(Math.floor(100000 + Math.random() * 900000));
  const me = new Peer(PREFIX + room);
  peer = me;

  me.on('open', () => peer === me && on.ready(room));
  me.on('connection', (conn) => {
    if (link?.open) {
      // Room already has two players.
      conn.on('open', () => {
        conn.send({ type: 'full' });
        setTimeout(() => conn.close(), 500);
      });
      return;
    }
    wire(conn, on);
  });
  // Losing the server doesn't drop the game, but reconnect so a friend can rejoin.
  me.on('disconnected', () => setTimeout(() => peer === me && !me.destroyed && me.reconnect(), 2000));
  me.on('error', (err) => {
    if (peer !== me) return;
    if (err.type === 'unavailable-id') hostRoom(on); // number taken, pick another
    else if (!link?.open) on.error(describeError(err));
  });
}

export function joinRoom(room, on) {
  leaveRoom();
  const me = new Peer();
  peer = me;

  const fail = (message) => {
    if (peer !== me) return;
    leaveRoom();
    on.error(message);
  };
  timer = setTimeout(() => fail('Timed out. Is your friend still on the room screen?'), TIMEOUT_MS);

  me.on('open', () => peer === me && wire(me.connect(PREFIX + room, { reliable: true }), on));
  me.on('error', (err) => {
    if (!link?.open) fail(describeError(err));
  });
}
