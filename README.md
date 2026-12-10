# Chess 3D

A 3D chess war between the Blue and Red kingdoms, with foot soldiers, cavalry and war elephants. Built with React, Three.js (React Three Fiber), chess.js and Vite.

## Play with a friend

1. Choose **Online**, then **Host a game**. You get a 6-digit room number.
2. Send your friend the number (or the invite link).
3. Your friend opens the game, chooses **Online**, types the number and presses **Join**.

The host leads the Blue Kingdom and moves first. If your friend drops, they can rejoin with the same number and the board is restored. Keep the host's tab open while you play.

The two browsers connect directly (WebRTC). The free public [PeerJS](https://peerjs.com) server is used to find each other by room number. Some strict office or school networks block this kind of connection.

## Features

- All standard rules: castling, en passant, promotion, check, checkmate and draws
- Online rooms, two players on one screen, or a computer opponent (Easy, Medium, Hard)
- Foot soldiers (pawns), horse cavalry (knights), war elephants (rooks), sorcerers (bishops), queen and king
- Marching, galloping, sword fights, spells and elephant charges
- Three boards (Marble, Walnut, Stone), move history, undo, board flip, sound

## Run locally

```
npm install
npm run dev
```

Open http://localhost:5173. For a production build, run `npm run build` (output in `dist/`).

## Layout

| Path | Contents |
| --- | --- |
| `src/game/store.js` | Game state and rules |
| `src/game/online.js` | Multiplayer rooms |
| `src/game/ai.worker.js` | Computer opponent |
| `src/game/roster.js` | Armies and kingdom colours |
| `src/game/mounts.js` | Horses and elephants |
| `public/models/` | Animated characters |
| `src/components/` | 3D scene and on-screen interface |

## Credits

Character models and animations: [KayKit Adventurers](https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0) by Kay Lousberg, CC0.
