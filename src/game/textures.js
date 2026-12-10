// The whole board top (squares, wood border, coordinates) is painted into one
// texture, so it costs a single draw call.
import * as THREE from 'three';

export const BOARD_SIZE = 9.2; // world units covered by the texture
const PIXELS = 1536;
const UNIT = PIXELS / BOARD_SIZE;
const EDGE = ((BOARD_SIZE - 8) / 2) * UNIT;

// Seeded random numbers, so the grain looks the same every time.
function random(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

function grain(ctx, rand, x, y, size, type) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, size, size);
  ctx.clip();

  if (type === 'wood') {
    for (let i = 0; i < 34; i++) {
      const gy = y + rand() * size;
      ctx.strokeStyle = rand() > 0.5 ? 'rgba(50,22,5,0.2)' : 'rgba(255,225,180,0.12)';
      ctx.lineWidth = 1 + rand() * 3;
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.bezierCurveTo(x + size * 0.33, gy + rand() * 16 - 8, x + size * 0.66, gy + rand() * 16 - 8, x + size, gy);
      ctx.stroke();
    }
  } else {
    if (type === 'marble') {
      for (let i = 0; i < 5; i++) {
        ctx.strokeStyle = rand() > 0.4 ? 'rgba(255,255,255,0.22)' : 'rgba(20,30,28,0.2)';
        ctx.lineWidth = 0.5 + rand() * 2.5;
        ctx.beginPath();
        ctx.moveTo(x + rand() * size, y);
        ctx.bezierCurveTo(x + rand() * size, y + size * 0.3, x + rand() * size, y + size * 0.7, x + rand() * size, y + size);
        ctx.stroke();
      }
    }
    const dots = type === 'stone' ? 700 : 220;
    for (let i = 0; i < dots; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.13)';
      const d = 1 + rand() * 3;
      ctx.fillRect(x + rand() * size, y + rand() * size, d, d);
    }
  }
  ctx.restore();
}

export function boardTexture(theme) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = PIXELS;
  const ctx = canvas.getContext('2d');
  const rand = random(7);

  ctx.fillStyle = theme.frame;
  ctx.fillRect(0, 0, PIXELS, PIXELS);
  grain(ctx, rand, 0, 0, PIXELS, 'wood');

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const x = EDGE + col * UNIT;
      const y = EDGE + row * UNIT;
      ctx.fillStyle = (row + col) % 2 ? theme.darkSquare : theme.lightSquare;
      ctx.fillRect(x, y, UNIT + 1, UNIT + 1);
      grain(ctx, rand, x, y, UNIT, theme.grain);
    }
  }

  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 5;
  ctx.strokeRect(EDGE - 7, EDGE - 7, UNIT * 8 + 14, UNIT * 8 + 14);

  // Each player reads the labels along their own edge.
  ctx.fillStyle = theme.accent;
  ctx.font = `600 ${EDGE * 0.5}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = (text, x, y, upsideDown) => {
    ctx.save();
    ctx.translate(x, y);
    if (upsideDown) ctx.rotate(Math.PI);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };
  for (let i = 0; i < 8; i++) {
    const mid = EDGE + (i + 0.5) * UNIT;
    label('abcdefgh'[i], mid, PIXELS - EDGE / 2, false);
    label('abcdefgh'[i], mid, EDGE / 2, true);
    label(String(8 - i), EDGE / 2, mid, false);
    label(String(8 - i), PIXELS - EDGE / 2, mid, true);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}
