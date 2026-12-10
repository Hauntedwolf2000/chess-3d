# Chess 3D

A 3D chess war between the Blue and Red kingdoms, with swordsmen, cavalry and armoured war elephants. For adults: the fights are bloody. Built with React, Three.js (React Three Fiber), chess.js and Vite.

## Play with a friend

1. Choose **Online**, then **Host a game**. You get a 6-digit room number.
2. Send your friend the number (or the invite link).
3. Your friend opens the game, chooses **Online**, types the number and presses **Join**.

## Invite an audience

The host also gets an **audience code** (shown under the room number). Anyone with it can choose **Online**, type it under *watch a game* and press **Watch**, or just open the audience link. Viewers see the battle live and can't move pieces. Up to 30 can watch.

## Rules of the room

The host leads the Blue Kingdom and moves first. If your friend drops, they can rejoin with the same number and the board is restored. Keep the host's tab open while you play.

The two browsers connect directly (WebRTC). The free public [PeerJS](https://peerjs.com) server is used to find each other by room number. Some strict office or school networks block this kind of connection.

## Features

- All standard rules: castling, en passant, promotion, check, checkmate and draws
- Online rooms, two players on one screen, or a computer opponent (Easy, Medium, Hard)
- Swordsmen (pawns), horse cavalry (knights), war elephants (rooks), sages with daggers (bishops), the king's general (queen) and the king
- Marching, galloping, sword fights, elephant charges, wounds, deaths and blood
- Recorded sword hits, death cries, elephant trumpets and horses, timed to each blow and footstep
- A mountain battlefield with war camps, banners and campfires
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
| `public/units/` | Animated warriors, horses and elephants |
| `public/sounds/` | Battle recordings |
| `src/components/` | 3D scene and on-screen interface |

## Credits

Warrior, horse and elephant models, textures, animations, blood stains and sound recordings are from [0 A.D.](https://play0ad.com) and are covered by their own licence: see [public/units/LICENSE.txt](public/units/LICENSE.txt).
