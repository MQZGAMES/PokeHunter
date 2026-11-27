// Chibi character sprites (16x24) for 4 directions x 3 frames.
import type { Dir } from '../engine';
import { canvas, flipH, light, pixelize, shade, type Ctx } from './pixel';

export interface Look {
  skin: string;
  hair: string;
  style: 'cap' | 'short' | 'long' | 'bun' | 'spiky' | 'bald';
  hat?: string;
  shirt: string;
  pants: string;
  shoes: string;
  coat?: string;
  bag?: string;
}

export const LOOKS: Record<string, Look> = {
  player: { skin: '#ffd8b8', hair: '#3a2a22', style: 'cap', hat: '#e8403a', shirt: '#2f6ad8', pants: '#2a3050', shoes: '#e8403a', bag: '#f0c040' },
  mom: { skin: '#ffd8b8', hair: '#8a4a2a', style: 'long', shirt: '#ff8aa8', pants: '#5a5a8a', shoes: '#4a3a3a' },
  prof: { skin: '#f0c8a8', hair: '#d8d8e0', style: 'short', shirt: '#4a8a5a', pants: '#5a4a3a', shoes: '#3a2a2a', coat: '#f4f4f8' },
  nurse: { skin: '#ffd8c0', hair: '#ff7aa8', style: 'bun', shirt: '#ffffff', pants: '#ffb0c8', shoes: '#ffffff', hat: '#ffffff' },
  clerk: { skin: '#e8b890', hair: '#2a2a3a', style: 'short', shirt: '#4a9ae0', pants: '#3a3a5a', shoes: '#2a2a3a', coat: '#3a7ac8' },
  rival: { skin: '#ffd8b8', hair: '#b85ad8', style: 'spiky', shirt: '#2a2a3a', pants: '#5a5a6a', shoes: '#ffffff', bag: '#5a5aff' },
  leader: { skin: '#c89070', hair: '#f0d050', style: 'long', shirt: '#7a3ad8', pants: '#2a1a4a', shoes: '#ffd23a', coat: '#4a1a8a' },
  hiker: { skin: '#d8a078', hair: '#5a3a2a', style: 'cap', hat: '#7a6a3a', shirt: '#c86a2a', pants: '#5a4a2a', shoes: '#3a2a1a', bag: '#8a6a3a' },
  lass: { skin: '#ffe0c8', hair: '#e8a040', style: 'long', shirt: '#ff6a8a', pants: '#ffffff', shoes: '#ff6a8a' },
  bugkid: { skin: '#ffd8b8', hair: '#2a2a2a', style: 'cap', hat: '#5ac05a', shirt: '#f0e060', pants: '#4a6a3a', shoes: '#3a3a3a' },
  mystic: { skin: '#f0d0c0', hair: '#3a2a5a', style: 'long', shirt: '#5a3a8a', pants: '#3a2a5a', shoes: '#2a1a3a', coat: '#7a5ab0' },
  oldman: { skin: '#e8c0a0', hair: '#e8e8e8', style: 'bald', shirt: '#8a6a4a', pants: '#4a4a5a', shoes: '#3a2a2a' },
  kid: { skin: '#ffd8b8', hair: '#f0c040', style: 'spiky', shirt: '#ff9a3a', pants: '#3a5aa8', shoes: '#ffffff' },
  girl: { skin: '#c89070', hair: '#2a1a1a', style: 'bun', shirt: '#5ad0b0', pants: '#3a3a5a', shoes: '#ffffff' },
  guard: { skin: '#e0b090', hair: '#2a2a3a', style: 'cap', hat: '#2a3a6a', shirt: '#3a5a9a', pants: '#2a3050', shoes: '#1a1a2a' },
  ace: { skin: '#ffd8b8', hair: '#3a3a3a', style: 'short', shirt: '#e8e8f0', pants: '#2a2a3a', shoes: '#c83a3a', coat: '#c83a3a' },
};

function rr(x: Ctx, X: number, Y: number, w: number, h: number, r: number, c: string) {
  const g = x.createLinearGradient(X, Y, X + w * 0.4, Y + h);
  g.addColorStop(0, light(c, 0.18));
  g.addColorStop(1, shade(c, 0.22));
  x.fillStyle = g;
  x.beginPath();
  x.roundRect(X, Y, w, h, r);
  x.fill();
}
function circ(x: Ctx, cx: number, cy: number, r: number, c: string) {
  const g = x.createRadialGradient(cx - r * 0.35, cy - r * 0.4, 0, cx, cy, r * 1.1);
  g.addColorStop(0, light(c, 0.25));
  g.addColorStop(0.6, c);
  g.addColorStop(1, shade(c, 0.25));
  x.fillStyle = g;
  x.beginPath();
  x.arc(cx, cy, r, 0, Math.PI * 2);
  x.fill();
}

type View = 'down' | 'up' | 'side';

function drawChar(x: Ctx, L: Look, view: View, frame: number) {
  const step = frame === 0 ? 0 : frame === 1 ? 1 : -1;
  const bob = frame === 0 ? 0 : -0.6;
  x.translate(0, bob);
  // legs
  if (view === 'side') {
    rr(x, 6 + step * 1.6, 17, 3, 6, 1, L.pants);
    rr(x, 7 - step * 1.6, 17, 3, 6, 1, shade(L.pants, 0.15));
    rr(x, 5.5 + step * 1.8, 21.5, 4, 2, 1, L.shoes);
    rr(x, 6.5 - step * 1.8, 21.5, 4, 2, 1, shade(L.shoes, 0.2));
  } else {
    rr(x, 4.6, 17, 3, 6 - (step > 0 ? 1 : 0), 1, L.pants);
    rr(x, 8.4, 17, 3, 6 - (step < 0 ? 1 : 0), 1, L.pants);
    rr(x, 4.2, 21.6 - (step > 0 ? 1 : 0), 3.6, 2, 1, L.shoes);
    rr(x, 8.2, 21.6 - (step < 0 ? 1 : 0), 3.6, 2, 1, L.shoes);
  }
  // backpack behind (down view hides it)
  if (L.bag && view === 'up') rr(x, 3.6, 11, 8.8, 7, 2, L.bag);
  if (L.bag && view === 'side') rr(x, 2.4, 11.5, 3.6, 6, 1.5, L.bag);
  // body
  if (L.coat) rr(x, 3, 11, 10, 8.5, 2.5, L.coat);
  rr(x, 3.6, 11, 8.8, 7.2, 2.5, L.shirt);
  if (L.coat && view === 'down') {
    rr(x, 3, 11, 3, 8.5, 1.5, L.coat);
    rr(x, 10, 11, 3, 8.5, 1.5, L.coat);
  }
  // arms
  const armSwing = step * 1.2;
  if (view === 'side') {
    rr(x, 7 - armSwing, 11.5, 2.6, 5.5, 1.2, L.coat ?? L.shirt);
    circ(x, 8.3 - armSwing, 17, 1.2, L.skin);
  } else {
    rr(x, 2, 11.5 + armSwing * 0.4, 2.4, 5.4, 1.2, L.coat ?? L.shirt);
    rr(x, 11.6, 11.5 - armSwing * 0.4, 2.4, 5.4, 1.2, L.coat ?? L.shirt);
    circ(x, 3.2, 17.2 + armSwing * 0.4, 1.2, L.skin);
    circ(x, 12.8, 17.2 - armSwing * 0.4, 1.2, L.skin);
  }
  // head
  const hx = view === 'side' ? 8.6 : 8;
  circ(x, hx, 6.6, 5.6, L.skin);
  // hair / hat
  const hair = L.hair;
  if (L.style === 'long') {
    if (view === 'up') rr(x, 2.4, 2, 11.2, 12, 4, hair);
    else if (view === 'side') rr(x, 3, 2, 8, 11, 4, hair);
    else {
      rr(x, 2.2, 3, 2.6, 10, 1.3, hair);
      rr(x, 11.2, 3, 2.6, 10, 1.3, hair);
    }
  }
  if (L.style === 'bun') circ(x, view === 'side' ? 4.5 : 8, 1.4, 2.4, hair);
  if (L.style !== 'bald') {
    x.save();
    x.beginPath();
    if (view === 'up') x.arc(hx, 6.6, 5.9, 0, Math.PI * 2);
    else if (view === 'side') {
      x.arc(hx, 6.6, 5.9, Math.PI * 0.95, Math.PI * 2.1);
      x.lineTo(hx - 4, 9.5);
    } else x.arc(hx, 6.6, 5.9, Math.PI * 1.02, Math.PI * 1.98);
    x.closePath();
    const g = x.createLinearGradient(0, 0, 0, 8);
    g.addColorStop(0, light(hair, 0.3));
    g.addColorStop(1, shade(hair, 0.2));
    x.fillStyle = g;
    x.fill();
    x.restore();
    if (L.style === 'spiky') {
      x.fillStyle = hair;
      x.beginPath();
      x.moveTo(3, 4);
      x.lineTo(4.5, -0.5);
      x.lineTo(6.5, 2.5);
      x.lineTo(8.5, -1);
      x.lineTo(10, 2.5);
      x.lineTo(12.5, 0);
      x.lineTo(13, 4.5);
      x.fill();
    }
    if (view === 'down' && L.style !== 'cap') {
      x.fillStyle = shade(hair, 0.05);
      x.beginPath();
      x.moveTo(2.8, 5);
      x.quadraticCurveTo(8, 2, 13.2, 5);
      x.lineTo(13.2, 6.5);
      x.quadraticCurveTo(10, 4.2, 8, 5.4);
      x.quadraticCurveTo(5, 4.2, 2.8, 6.5);
      x.fill();
    }
  } else {
    x.fillStyle = hair;
    if (view !== 'up') {
      x.fillRect(2.4, 6, 1.6, 3);
      x.fillRect(12, 6, 1.6, 3);
    } else x.fillRect(3, 6, 10, 4);
  }
  if (L.hat) {
    x.save();
    x.beginPath();
    x.arc(hx, 6, 6, Math.PI, Math.PI * 2);
    x.closePath();
    const g = x.createLinearGradient(0, 0, 0, 6);
    g.addColorStop(0, light(L.hat, 0.3));
    g.addColorStop(1, shade(L.hat, 0.15));
    x.fillStyle = g;
    x.fill();
    x.restore();
    x.fillStyle = shade(L.hat, 0.25);
    if (view === 'down') x.fillRect(3, 5, 10, 1.6);
    else if (view === 'side') x.fillRect(hx, 5, 6.5, 1.6);
    else x.fillRect(3, 5.2, 10, 1);
    if (L.style === 'cap' && view !== 'up') {
      x.fillStyle = '#ffffff';
      x.fillRect(hx - 1, 1.6, 2, 1.6);
    }
  }
}

const cache = new Map<string, Record<Dir, HTMLCanvasElement[]>>();

/** Returns frames [stand, stepA, stepB] for each direction */
export function charFrames(lookId: string): Record<Dir, HTMLCanvasElement[]> {
  let c = cache.get(lookId);
  if (c) return c;
  const L = LOOKS[lookId] ?? LOOKS.player;
  const make = (view: View, frame: number) => {
    const SS = 6;
    const big = canvas(16 * SS, 24 * SS);
    const bx = big.getContext('2d')!;
    bx.scale(SS, SS);
    drawChar(bx, L, view, frame);
    const out = canvas(16, 24);
    const ox = out.getContext('2d', { willReadFrequently: true })!;
    ox.imageSmoothingEnabled = true;
    ox.imageSmoothingQuality = 'high';
    ox.drawImage(big, 0, 0, 16, 24);
    pixelize(out, { levels: 10 });
    // crisp eyes
    const bob = frame === 0 ? 0 : -1;
    if (view === 'down') {
      ox.fillStyle = '#1a1424';
      ox.fillRect(5, 7 + bob, 1, 2);
      ox.fillRect(10, 7 + bob, 1, 2);
      ox.fillStyle = 'rgba(255,120,140,0.55)';
      ox.fillRect(4, 9 + bob, 1, 1);
      ox.fillRect(11, 9 + bob, 1, 1);
    } else if (view === 'side') {
      ox.fillStyle = '#1a1424';
      ox.fillRect(11, 7 + bob, 1, 2);
    }
    return out;
  };
  const down = [0, 1, 2].map((f) => make('down', f));
  const up = [0, 1, 2].map((f) => make('up', f));
  const right = [0, 1, 2].map((f) => make('side', f));
  const left = right.map((r) => flipH(r));
  c = { down, up, right, left };
  cache.set(lookId, c);
  return c;
}
