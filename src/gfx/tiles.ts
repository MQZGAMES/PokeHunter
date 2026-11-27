// Procedural tiles and world object sprites (pixel art).
import { canvas, ctx2d, hash, light, pixelize, shade, type Ctx } from './pixel';

export const TS = 16;

export enum T {
  Grass = 0,
  Tall = 1,
  Path = 2,
  Pave = 3,
  Water = 4,
  Sand = 5,
  Flowers = 6,
  Forest = 7,
  Gravel = 8,
  Glade = 9,
  Bridge = 10,
  Wood = 11,
  Tile = 12,
  Wall = 13,
  Void = 14,
  Ledge = 15,
  Cliff = 16,
  TallDark = 17,
  TallGlade = 18,
  Carpet = 19,
  Mat = 20,
  GymFloor = 21,
}

export const TALL_TILES = new Set([T.Tall, T.TallDark, T.TallGlade]);
export const SOLID_TILES = new Set([T.Water, T.Wall, T.Void, T.Cliff]);

const PAL = {
  grass: ['#4fb455', '#62c766', '#7fdc78', '#3a9a48', '#2e7e3e'],
  forest: ['#3f9450', '#4ea65c', '#66bb6a', '#2f7a42', '#23613a'],
  glade: ['#5aaa84', '#6cbc94', '#8ad4aa', '#428a6a', '#346e58'],
  path: ['#dcc08a', '#e8d09c', '#c8a874', '#b8965e'],
  gravel: ['#b6a88e', '#c8bca2', '#9a8c74', '#857860'],
  sand: ['#f0dca2', '#f8eab8', '#d8c088'],
  water: ['#3d8fe0', '#5aa8f0', '#8cc8ff', '#2c72c4', '#d8f0ff'],
};

type Painter = (x: Ctx, v: number, f: number) => void;

function px(x: Ctx, X: number, Y: number, c: string, w = 1, h = 1) {
  x.fillStyle = c;
  x.fillRect(X, Y, w, h);
}

function grassBase(x: Ctx, v: number, pal: string[]) {
  px(x, 0, 0, pal[0], 16, 16);
  for (let i = 0; i < 16; i++)
    for (let j = 0; j < 16; j++) {
      const h = hash(i, j, v * 7 + 3);
      if (h < 0.08) px(x, i, j, pal[1]);
      else if (h > 0.95) px(x, i, j, pal[3]);
    }
  // small blade tufts
  for (let k = 0; k < 3; k++) {
    const bx = Math.floor(hash(k, v, 11) * 13) + 1;
    const by = Math.floor(hash(v, k, 19) * 12) + 2;
    px(x, bx, by, pal[3]);
    px(x, bx + 2, by, pal[3]);
    px(x, bx + 1, by - 1, pal[3]);
    px(x, bx + 1, by - 2, pal[2]);
  }
}

function tallBase(x: Ctx, v: number, f: number, pal: string[]) {
  px(x, 0, 0, pal[3], 16, 16);
  for (let i = 0; i < 16; i++)
    for (let j = 0; j < 16; j++) if (hash(i, j, v + 400) < 0.12) px(x, i, j, pal[4]);
  const sway = f % 2;
  const clump = (cx: number, by: number, seed: number) => {
    for (let i = -5; i <= 5; i++) px(x, cx + i, by, pal[4]);
    const blades = [
      { dx: -3, h: 5, lean: -1 },
      { dx: 3, h: 5, lean: 1 },
      { dx: 0, h: 7, lean: 0 },
    ];
    for (const bl of blades) {
      const h = bl.h - (hash(cx, seed, bl.dx) > 0.6 ? 1 : 0);
      for (let k = 0; k < h; k++) {
        const y = by - 1 - k;
        const xo = bl.dx + Math.round((bl.lean * k * 2) / h) + (k > h / 2 ? sway : 0);
        const w = k < h - 2 ? 3 : k < h - 1 ? 2 : 1;
        for (let q = 0; q < w; q++) {
          const c = q === 0 ? pal[4] : q === w - 1 && k > 0 ? pal[2] : pal[1];
          px(x, cx + xo - Math.floor(w / 2) + q, y, k === h - 1 ? pal[2] : c);
        }
      }
    }
  };
  clump(4, 8, v);
  clump(12, 8, v + 1);
  clump(0, 16, v + 2);
  clump(8, 16, v + 3);
  clump(16, 16, v + 4);
}

const painters: Record<number, Painter> = {
  [T.Grass]: (x, v) => grassBase(x, v, PAL.grass),
  [T.Forest]: (x, v) => grassBase(x, v, PAL.forest),
  [T.Glade]: (x, v) => {
    grassBase(x, v, PAL.glade);
    if (hash(v, 9, 1) > 0.6) {
      const fx = 3 + Math.floor(hash(v, 1, 2) * 10);
      const fy = 3 + Math.floor(hash(v, 2, 3) * 10);
      px(x, fx, fy, '#e0b8ff');
      px(x, fx + 1, fy, '#c890ff');
    }
  },
  [T.Tall]: (x, v, f) => tallBase(x, v, f, ['#3fa452', '#4cbc5c', '#b2f08e', '#2f8a42', '#1c5a30']),
  [T.TallDark]: (x, v, f) => tallBase(x, v, f, ['#2f8448', '#3aa05a', '#8ada7a', '#23703e', '#123f26']),
  [T.TallGlade]: (x, v, f) => tallBase(x, v, f, ['#4a9a80', '#5ab89a', '#d0b8ff', '#3a8470', '#1e4a40']),
  [T.Flowers]: (x, v, f) => {
    grassBase(x, v, PAL.grass);
    const cols = [['#ff5a6a', '#ffd0d8'], ['#ffd23a', '#fff4b0'], ['#ffffff', '#ffe8a0'], ['#9a7aff', '#e0d0ff']];
    for (let k = 0; k < 2; k++) {
      const c = cols[Math.floor(hash(v, k, 5) * cols.length)];
      const fx = k === 0 ? 4 : 11;
      const fy = (k === 0 ? 4 : 10) + (f % 2 === k ? 0 : 1);
      px(x, fx, fy + 2, '#2e7e3e', 1, 3);
      px(x, fx - 1, fy, c[0]);
      px(x, fx + 1, fy, c[0]);
      px(x, fx, fy - 1, c[0]);
      px(x, fx, fy + 1, c[0]);
      px(x, fx, fy, c[1]);
    }
  },
  [T.Path]: (x, v) => {
    px(x, 0, 0, PAL.path[0], 16, 16);
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 16; j++) {
        const h = hash(i, j, v + 50);
        if (h < 0.06) px(x, i, j, PAL.path[2]);
        else if (h > 0.94) px(x, i, j, PAL.path[1]);
      }
    const sx = Math.floor(hash(v, 3, 4) * 12) + 2;
    const sy = Math.floor(hash(v, 4, 4) * 12) + 2;
    px(x, sx, sy, PAL.path[3], 2, 1);
    px(x, sx, sy - 1, PAL.path[1], 2, 1);
  },
  [T.Gravel]: (x, v) => {
    px(x, 0, 0, PAL.gravel[0], 16, 16);
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 16; j++) {
        const h = hash(i, j, v + 70);
        if (h < 0.1) px(x, i, j, PAL.gravel[2]);
        else if (h > 0.92) px(x, i, j, PAL.gravel[1]);
      }
    for (let k = 0; k < 2; k++) {
      const sx = Math.floor(hash(v, k, 8) * 12) + 2;
      const sy = Math.floor(hash(k, v, 8) * 12) + 2;
      px(x, sx, sy, PAL.gravel[3], 3, 2);
      px(x, sx, sy, PAL.gravel[1], 2, 1);
    }
  },
  [T.Sand]: (x, v) => {
    px(x, 0, 0, PAL.sand[0], 16, 16);
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 16; j++) {
        const h = hash(i, j, v + 90);
        if (h < 0.07) px(x, i, j, PAL.sand[2]);
        else if (h > 0.95) px(x, i, j, PAL.sand[1]);
      }
  },
  [T.Pave]: (x, v) => {
    px(x, 0, 0, '#a39a92', 16, 16);
    for (const [ox, oy] of [[0, 0], [8, 0], [4, 8], [12, 8], [-4, 8]]) {
      const c = hash(ox + v, oy, 3) > 0.5 ? '#d2cac0' : '#c8c0b6';
      px(x, ox + 1, oy + 1, c, 6, 6);
      px(x, ox + 1, oy + 1, '#e2dcd2', 6, 1);
      px(x, ox + 1, oy + 6, '#b0a89e', 6, 1);
    }
  },
  [T.Water]: (x, v, f) => {
    px(x, 0, 0, PAL.water[0], 16, 16);
    for (let j = 0; j < 16; j += 4) {
      const off = (f * 2 + j + v * 3) % 16;
      px(x, off, j + 1, PAL.water[1], 4, 1);
      px(x, (off + 8) % 16, j + 3, PAL.water[3], 3, 1);
    }
    if (hash(v, f, 2) > 0.6) px(x, (v * 5 + f * 3) % 14, (v * 7) % 14, PAL.water[2], 2, 1);
  },
  [T.Bridge]: (x) => {
    px(x, 0, 0, '#8a5a32', 16, 16);
    for (let j = 0; j < 16; j += 4) {
      px(x, 0, j, '#b07a46', 16, 3);
      px(x, 0, j, '#c8925a', 16, 1);
      px(x, 0, j + 3, '#5a3a20', 16, 1);
    }
    px(x, 0, 0, '#4a2e18', 1, 16);
    px(x, 15, 0, '#4a2e18', 1, 16);
  },
  [T.Wood]: (x, v) => {
    px(x, 0, 0, '#c08a58', 16, 16);
    for (let j = 0; j < 16; j += 4) {
      px(x, 0, j + 3, '#946238', 16, 1);
      px(x, 0, j, '#d09a68', 16, 1);
      const seam = (j * 5 + v * 3) % 16;
      px(x, seam, j, '#946238', 1, 3);
    }
  },
  [T.Tile]: (x) => {
    px(x, 0, 0, '#e8eef4', 16, 16);
    px(x, 0, 0, '#d4dde8', 8, 8);
    px(x, 8, 8, '#d4dde8', 8, 8);
    px(x, 0, 15, '#c0cad6', 16, 1);
    px(x, 15, 0, '#c0cad6', 1, 16);
  },
  [T.GymFloor]: (x, v) => {
    px(x, 0, 0, '#5a6a8a', 16, 16);
    px(x, 1, 1, '#6a7aa0', 14, 14);
    px(x, 1, 1, '#7a8ab0', 14, 1);
    if (v % 3 === 0) px(x, 7, 7, '#8aa0d0', 2, 2);
  },
  [T.Carpet]: (x) => {
    px(x, 0, 0, '#c84a5a', 16, 16);
    for (let i = 0; i < 16; i += 4) px(x, i, 0, '#d8606e', 2, 16);
  },
  [T.Mat]: (x) => {
    px(x, 0, 0, '#c08a58', 16, 16);
    px(x, 1, 3, '#3a7ac8', 14, 10);
    px(x, 2, 4, '#5a9ae0', 12, 8);
  },
  [T.Wall]: (x) => {
    px(x, 0, 0, '#f0e2c8', 16, 16);
    for (let i = 0; i < 16; i += 4) px(x, i, 0, '#e4d2b2', 2, 12);
    px(x, 0, 12, '#8a6a4a', 16, 4);
    px(x, 0, 12, '#a8845e', 16, 1);
  },
  [T.Void]: (x) => px(x, 0, 0, '#0b0e1c', 16, 16),
  [T.Ledge]: (x, v) => {
    grassBase(x, v, PAL.grass);
    px(x, 0, 7, '#7fdc78', 16, 1);
    px(x, 0, 8, '#3a9a48', 16, 1);
    px(x, 0, 9, '#b08a52', 16, 4);
    px(x, 0, 9, '#c8a46a', 16, 1);
    for (let i = 1; i < 16; i += 4) px(x, i, 10, '#8a6a3a', 2, 2);
    px(x, 0, 13, '#5a4022', 16, 1);
    px(x, 0, 14, 'rgba(0,0,0,0.25)', 16, 1);
  },
  [T.Cliff]: (x, v) => {
    px(x, 0, 0, '#9a8466', 16, 16);
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 16; j++) {
        const h = hash(i, j, v + 130);
        if (h < 0.1) px(x, i, j, '#7a664c');
        else if (h > 0.93) px(x, i, j, '#b8a282');
      }
    px(x, (v * 5) % 12 + 2, 2, '#5e4c36', 1, 9);
    px(x, (v * 7) % 12 + 2, 6, '#5e4c36', 1, 8);
    px(x, 0, 0, '#c8b292', 16, 1);
  },
};

const tileCache = new Map<string, HTMLCanvasElement>();
export const VARIANTS = 6;

export function tileImage(type: number, variant: number, frame: number): HTMLCanvasElement {
  const animated = type === T.Water || type === T.Flowers || TALL_TILES.has(type);
  const f = animated ? frame % 4 : 0;
  const key = `${type}:${variant}:${f}`;
  let c = tileCache.get(key);
  if (c) return c;
  c = canvas(TS, TS);
  const x = ctx2d(c);
  (painters[type] ?? painters[T.Void])(x, variant, f);
  tileCache.set(key, c);
  return c;
}

/** Edge overlays: draws transitions on a tile at (px,py) given 4-neighbour predicates. */
export function drawEdges(x: Ctx, X: number, Y: number, type: number, nb: { n: number; s: number; e: number; w: number }, v: number, f: number) {
  const isWater = (t: number) => t === T.Water;
  const soft = (t: number) => t === T.Path || t === T.Sand || t === T.Gravel || t === T.Pave;
  if (isWater(type)) {
    // foam and shore on land sides
    const shore = (side: 'n' | 's' | 'e' | 'w') => {
      const t = nb[side];
      if (isWater(t) || t === T.Bridge) return;
      const foam = (f + v) % 2 === 0 ? '#d8f0ff' : '#b8e0ff';
      if (side === 'n') {
        px(x, X, Y, '#e8d8a0', 16, 2);
        px(x, X, Y + 2, foam, 16, 1);
        px(x, X + ((f * 3) % 12), Y + 3, '#8cc8ff', 4, 1);
      } else if (side === 's') {
        px(x, X, Y + 15, '#2c72c4', 16, 1);
        px(x, X, Y + 14, foam, 16, 1);
      } else if (side === 'w') {
        px(x, X, Y, '#e8d8a0', 1, 16);
        px(x, X + 1, Y, foam, 1, 16);
      } else {
        px(x, X + 15, Y, '#e8d8a0', 1, 16);
        px(x, X + 14, Y, foam, 1, 16);
      }
    };
    shore('n');
    shore('s');
    shore('e');
    shore('w');
    // rounded convex corners
    const land = (t: number) => !isWater(t) && t !== T.Bridge;
    const corner = (cx: number, cy: number, sx: number, sy: number) => {
      for (let j = 0; j < 5; j++)
        for (let i = 0; i < 5; i++) {
          const d = Math.hypot(4.5 - i, 4.5 - j);
          if (d > 4.6) px(x, X + cx + sx * i, Y + cy + sy * j, '#e8d8a0');
          else if (d > 3.6) px(x, X + cx + sx * i, Y + cy + sy * j, '#d8f0ff');
        }
    };
    if (land(nb.n) && land(nb.w)) corner(0, 0, 1, 1);
    if (land(nb.n) && land(nb.e)) corner(15, 0, -1, 1);
    if (land(nb.s) && land(nb.w)) corner(0, 15, 1, -1);
    if (land(nb.s) && land(nb.e)) corner(15, 15, -1, -1);
    return;
  }
  if (soft(type)) {
    // grass fringe from grassy neighbours over this soft tile
    const grassy = (t: number) => t === T.Grass || t === T.Flowers || t === T.Forest || t === T.Glade || TALL_TILES.has(t);
    const gc = '#4fb455';
    const gd = '#3a9a48';
    const fringe = (side: 'n' | 's' | 'e' | 'w') => {
      if (!grassy(nb[side])) return;
      for (let i = 0; i < 16; i++) {
        const d = 1 + Math.floor(hash(i + X, side.charCodeAt(0) + Y, 7) * 2.6);
        if (side === 'n') {
          px(x, X + i, Y, gc, 1, d);
          px(x, X + i, Y + d, gd, 1, 1);
        } else if (side === 's') {
          px(x, X + i, Y + 16 - d, gc, 1, d);
          px(x, X + i, Y + 15 - d, '#c8a874', 1, 1);
        } else if (side === 'w') {
          px(x, X, Y + i, gc, d, 1);
          px(x, X + d, Y + i, gd, 1, 1);
        } else {
          px(x, X + 16 - d, Y + i, gc, d, 1);
          px(x, X + 15 - d, Y + i, gd, 1, 1);
        }
      }
    };
    fringe('n');
    fringe('s');
    fringe('e');
    fringe('w');
  }
  if (type === T.Cliff && nb.s !== T.Cliff) {
    px(x, X, Y + 14, '#5e4c36', 16, 2);
  }
}

// ---------- Object sprites (vector + pixelize) ----------
const objCache = new Map<string, HTMLCanvasElement>();

function vecSprite(key: string, w: number, h: number, draw: (x: Ctx) => void, levels = 9, outline = true): HTMLCanvasElement {
  let c = objCache.get(key);
  if (c) return c;
  const SS = 4;
  const big = canvas(w * SS, h * SS);
  const bx = big.getContext('2d')!;
  bx.scale(SS, SS);
  draw(bx);
  c = canvas(w, h);
  const cx = c.getContext('2d', { willReadFrequently: true })!;
  cx.imageSmoothingEnabled = true;
  cx.imageSmoothingQuality = 'high';
  cx.drawImage(big, 0, 0, w, h);
  pixelize(c, { levels, outline });
  objCache.set(key, c);
  return c;
}

function ball(x: Ctx, cx: number, cy: number, r: number, color: string) {
  const g = x.createRadialGradient(cx - r * 0.4, cy - r * 0.45, 0, cx, cy, r * 1.15);
  g.addColorStop(0, light(color, 0.35));
  g.addColorStop(0.5, color);
  g.addColorStop(1, shade(color, 0.45));
  x.fillStyle = g;
  x.beginPath();
  x.arc(cx, cy, r, 0, Math.PI * 2);
  x.fill();
}

function rect(x: Ctx, X: number, Y: number, w: number, h: number, c: string, grad = true) {
  if (grad) {
    const g = x.createLinearGradient(X, Y, X + w * 0.3, Y + h);
    g.addColorStop(0, light(c, 0.2));
    g.addColorStop(1, shade(c, 0.25));
    x.fillStyle = g;
  } else x.fillStyle = c;
  x.fillRect(X, Y, w, h);
}

export function treeSprite(kind: 'round' | 'pine' | 'dark' | 'glade', v: number): HTMLCanvasElement {
  return vecSprite(`tree:${kind}:${v % 3}`, 32, 42, (x) => {
    const leaf = kind === 'pine' ? '#2f8a4a' : kind === 'dark' ? '#2a7444' : kind === 'glade' ? '#3aa088' : '#3fa04c';
    // shadow
    x.fillStyle = 'rgba(0,0,0,0.0)';
    rect(x, 13, 28, 6, 12, '#7a4e2e');
    if (kind === 'pine') {
      for (let i = 0; i < 3; i++) {
        const y = 4 + i * 8;
        const w = 9 + i * 4;
        const g = x.createLinearGradient(16 - w, y, 16 + w, y + 14);
        g.addColorStop(0, light(leaf, 0.3));
        g.addColorStop(1, shade(leaf, 0.4));
        x.fillStyle = g;
        x.beginPath();
        x.moveTo(16, y);
        x.lineTo(16 + w, y + 14);
        x.lineTo(16 - w, y + 14);
        x.closePath();
        x.fill();
      }
    } else {
      const blobs: [number, number, number][] = [
        [16, 24, 12], [8, 20, 8], [24, 20, 8], [16, 12, 10], [10, 12, 7], [22, 12, 7], [16, 5, 6],
      ];
      for (const [bx, by, r] of blobs) ball(x, bx + (v % 3) - 1, by, r, leaf);
      for (let i = 0; i < 6; i++) ball(x, 6 + ((i * 7 + v * 5) % 20), 8 + ((i * 11 + v * 3) % 16), 1.6, light(leaf, 0.45));
      if (kind === 'glade') for (let i = 0; i < 4; i++) ball(x, 8 + ((i * 9 + v) % 18), 10 + ((i * 7) % 14), 1.5, '#e0b8ff');
      if (kind === 'round' && v % 3 === 1) for (let i = 0; i < 3; i++) ball(x, 9 + i * 7, 18 + (i % 2) * 5, 1.8, '#ff5a5a');
    }
  });
}

export function bushSprite(): HTMLCanvasElement {
  return vecSprite('bush', 16, 16, (x) => {
    ball(x, 8, 10, 6.5, '#3a9a48');
    ball(x, 4.5, 9, 4, '#3a9a48');
    ball(x, 11.5, 9, 4, '#3a9a48');
    ball(x, 6, 7, 1.2, '#9ae68a');
  });
}

export function rockSprite(v: number): HTMLCanvasElement {
  return vecSprite(`rock:${v % 2}`, 16, 16, (x) => {
    const g = x.createLinearGradient(2, 2, 14, 15);
    g.addColorStop(0, '#d8d0c4');
    g.addColorStop(1, '#6a6258');
    x.fillStyle = g;
    x.beginPath();
    if (v % 2) {
      x.moveTo(2, 14);
      x.lineTo(3, 6);
      x.lineTo(8, 2);
      x.lineTo(13, 5);
      x.lineTo(14, 14);
    } else {
      x.ellipse(8, 10, 6.5, 5, 0, 0, Math.PI * 2);
    }
    x.fill();
  });
}

export function signSprite(): HTMLCanvasElement {
  return vecSprite('sign', 16, 16, (x) => {
    rect(x, 7, 8, 2, 8, '#6a4424');
    rect(x, 1.5, 2, 13, 8, '#b07a46');
    rect(x, 3, 4, 10, 1, '#6a4424', false);
    rect(x, 3, 6.5, 7, 1, '#6a4424', false);
  });
}

export function lampSprite(): HTMLCanvasElement {
  return vecSprite('lamp', 16, 32, (x) => {
    rect(x, 7, 8, 2, 23, '#3a4458');
    rect(x, 5, 29, 6, 3, '#2a3040');
    rect(x, 4, 3, 8, 6, '#2a3040');
    rect(x, 5, 4, 6, 4, '#ffe9a0', false);
    rect(x, 3, 2, 10, 1.5, '#3a4458');
  });
}

export function fenceSprite(): HTMLCanvasElement {
  return vecSprite('fence', 16, 16, (x) => {
    rect(x, 0, 6, 16, 2, '#f0e8dc');
    rect(x, 0, 11, 16, 2, '#f0e8dc');
    rect(x, 2, 3, 3, 12, '#ffffff');
    rect(x, 11, 3, 3, 12, '#ffffff');
  });
}

export function flowerPotSprite(): HTMLCanvasElement {
  return vecSprite('pot', 16, 16, (x) => {
    rect(x, 3, 9, 10, 6, '#c8643a');
    ball(x, 8, 7, 4.5, '#3a9a48');
    ball(x, 6, 5, 1.8, '#ff6a8a');
    ball(x, 10.5, 6, 1.8, '#ffd23a');
  });
}

export function fountainSprite(): HTMLCanvasElement {
  return vecSprite('fountain', 48, 40, (x) => {
    x.fillStyle = '#b8b0a8';
    x.beginPath();
    x.ellipse(24, 26, 23, 13, 0, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#4a9ae8';
    x.beginPath();
    x.ellipse(24, 25, 19, 10, 0, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#8cc8ff';
    x.beginPath();
    x.ellipse(20, 22, 9, 3, 0, 0, Math.PI * 2);
    x.fill();
    rect(x, 21, 8, 6, 16, '#d0c8c0');
    x.fillStyle = '#c8c0b8';
    x.beginPath();
    x.ellipse(24, 9, 9, 4, 0, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#bfe4ff';
    x.beginPath();
    x.ellipse(24, 4, 3, 5, 0, 0, Math.PI * 2);
    x.fill();
  }, 10);
}

export interface BuildingStyle {
  roof: string;
  wall: string;
  trim: string;
  door: string;
  emblem?: 'heart' | 'ball' | 'flask' | 'badge' | 'none';
}

/** Building sprite w x h tiles; roof occupies the top part. Door is at bottom, column doorCol. */
export function buildingSprite(key: string, wT: number, hT: number, doorCol: number, st: BuildingStyle): HTMLCanvasElement {
  const W = wT * 16;
  const H = hT * 16 + 8;
  return vecSprite(`bld:${key}`, W, H, (x) => {
    const roofH = Math.floor(H * 0.5);
    // walls
    rect(x, 2, roofH - 4, W - 4, H - roofH + 4, st.wall);
    for (let i = 6; i < W - 6; i += 8) {
      x.fillStyle = shade(st.wall, 0.08);
      x.fillRect(i, roofH, 1, H - roofH);
    }
    // base
    rect(x, 1, H - 5, W - 2, 5, shade(st.wall, 0.35));
    // roof
    const g = x.createLinearGradient(0, 0, 0, roofH);
    g.addColorStop(0, light(st.roof, 0.3));
    g.addColorStop(1, shade(st.roof, 0.3));
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(-1, roofH + 2);
    x.lineTo(8, 2);
    x.lineTo(W - 8, 2);
    x.lineTo(W + 1, roofH + 2);
    x.closePath();
    x.fill();
    x.fillStyle = shade(st.roof, 0.35);
    for (let yy = 8; yy < roofH; yy += 6) x.fillRect(4, yy, W - 8, 1.2);
    x.fillStyle = light(st.roof, 0.4);
    x.fillRect(8, 2, W - 16, 2);
    rect(x, 0, roofH, W, 3, st.trim);
    // windows
    const winY = roofH + 8;
    const doorX = doorCol * 16;
    for (let wx = 8; wx < W - 16; wx += 24) {
      if (Math.abs(wx + 6 - (doorX + 8)) < 16) continue;
      rect(x, wx, winY, 13, 11, '#3a3a5a', false);
      rect(x, wx + 1, winY + 1, 11, 9, '#8ad0ff');
      x.fillStyle = 'rgba(255,255,255,0.7)';
      x.fillRect(wx + 2, winY + 2, 3, 3);
      rect(x, wx - 1, winY + 11, 15, 2, st.trim);
    }
    // door
    rect(x, doorX + 2, H - 22, 12, 18, '#3a2a2a', false);
    rect(x, doorX + 3, H - 21, 10, 17, st.door);
    x.fillStyle = 'rgba(255,255,255,0.35)';
    x.fillRect(doorX + 4, H - 20, 8, 6);
    rect(x, doorX + 1, H - 24, 14, 2, st.trim);
    // emblem
    const ex = W / 2;
    const ey = roofH - 10;
    if (st.emblem && st.emblem !== 'none') {
      ball(x, ex, ey, 7, '#ffffff');
      if (st.emblem === 'heart') {
        x.fillStyle = '#ff4a6a';
        x.beginPath();
        x.moveTo(ex, ey + 4.5);
        x.bezierCurveTo(ex - 7, ey - 1, ex - 3, ey - 6, ex, ey - 2);
        x.bezierCurveTo(ex + 3, ey - 6, ex + 7, ey - 1, ex, ey + 4.5);
        x.fill();
      } else if (st.emblem === 'ball') {
        x.fillStyle = '#2a8ae0';
        x.beginPath();
        x.arc(ex, ey, 5, Math.PI, 0);
        x.fill();
        x.fillStyle = '#2a2a3a';
        x.fillRect(ex - 5, ey - 0.6, 10, 1.4);
        ball(x, ex, ey, 1.6, '#ffffff');
      } else if (st.emblem === 'flask') {
        x.fillStyle = '#5ad08a';
        x.beginPath();
        x.moveTo(ex - 1.5, ey - 5);
        x.lineTo(ex + 1.5, ey - 5);
        x.lineTo(ex + 4.5, ey + 4);
        x.lineTo(ex - 4.5, ey + 4);
        x.fill();
      } else if (st.emblem === 'badge') {
        x.fillStyle = '#ffc020';
        x.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const r = i % 2 ? 2.5 : 5.5;
          x.lineTo(ex + Math.cos(a) * r, ey + Math.sin(a) * r);
        }
        x.fill();
      }
    }
  }, 10);
}

// ---------- Interior furniture ----------
export function furnitureSprite(kind: string): HTMLCanvasElement {
  const sizes: Record<string, [number, number]> = {
    counter: [16, 24], healer: [32, 28], pc: [16, 28], shelf: [16, 28], bed: [16, 32], table: [32, 24], plant: [16, 24],
    tv: [16, 24], starterTable: [48, 24], bookshelf: [32, 32], statue: [16, 32], machine: [32, 32],
  };
  const [w, h] = sizes[kind] ?? [16, 16];
  return vecSprite(`furn:${kind}`, w, h, (x) => {
    switch (kind) {
      case 'counter':
        rect(x, 0, 6, 16, 18, '#c8a07a');
        rect(x, 0, 4, 16, 4, '#f0e0c8');
        break;
      case 'healer':
        rect(x, 2, 8, 28, 20, '#e8eef8');
        rect(x, 4, 10, 24, 6, '#5ab0ff');
        for (let i = 0; i < 3; i++) ball(x, 8 + i * 8, 13, 2.4, '#ff6a8a');
        rect(x, 2, 4, 28, 4, '#ff8aa0');
        break;
      case 'pc':
        rect(x, 1, 10, 14, 18, '#c8d0dc');
        rect(x, 2, 2, 12, 10, '#3a4050');
        rect(x, 3, 3, 10, 7, '#5ae0b0');
        break;
      case 'shelf':
        rect(x, 0, 2, 16, 26, '#8a5a32');
        for (let i = 0; i < 3; i++) {
          rect(x, 1, 4 + i * 8, 14, 6, '#5a3a20', false);
          for (let k = 0; k < 3; k++) ball(x, 4 + k * 4, 8 + i * 8, 1.6, ['#ff5a5a', '#5ab0ff', '#ffd23a'][(i + k) % 3]);
        }
        break;
      case 'bookshelf':
        rect(x, 0, 2, 32, 30, '#7a4a2a');
        for (let i = 0; i < 3; i++) {
          rect(x, 1, 4 + i * 9, 30, 7, '#4a2a18', false);
          for (let k = 0; k < 9; k++) rect(x, 2 + k * 3.3, 5 + i * 9, 2.6, 6, ['#c84a4a', '#4a7ac8', '#4ab06a', '#e0b040'][(k + i) % 4]);
        }
        break;
      case 'bed':
        rect(x, 1, 2, 14, 28, '#8a5a32');
        rect(x, 2, 4, 12, 7, '#ffffff');
        rect(x, 2, 11, 12, 18, '#4a8ae0');
        break;
      case 'table':
        rect(x, 2, 6, 28, 12, '#a8744a');
        rect(x, 4, 18, 3, 6, '#6a4424');
        rect(x, 25, 18, 3, 6, '#6a4424');
        break;
      case 'starterTable':
        rect(x, 2, 8, 44, 12, '#a8744a');
        rect(x, 4, 20, 3, 4, '#6a4424');
        rect(x, 41, 20, 3, 4, '#6a4424');
        for (let i = 0; i < 3; i++) {
          const c = ['#ff6a3a', '#3a9aff', '#4ac85a'][i];
          ball(x, 12 + i * 12, 8, 4.5, '#eef2f8');
          x.fillStyle = c;
          x.beginPath();
          x.arc(12 + i * 12, 8, 4.5, Math.PI, 0);
          x.fill();
          x.fillStyle = '#2a2a3a';
          x.fillRect(7.5 + i * 12, 7.5, 9, 1);
        }
        break;
      case 'plant':
        rect(x, 4, 14, 8, 10, '#c8643a');
        ball(x, 8, 10, 6, '#3a9a48');
        ball(x, 5, 6, 3.5, '#4fb455');
        ball(x, 11, 6, 3.5, '#4fb455');
        break;
      case 'tv':
        rect(x, 1, 4, 14, 11, '#2a2a3a');
        rect(x, 2, 5, 12, 8, '#6ac0ff');
        rect(x, 3, 15, 10, 9, '#8a5a32');
        break;
      case 'statue':
        rect(x, 3, 24, 10, 8, '#8a8a9a');
        ball(x, 8, 14, 6, '#b8b8c8');
        ball(x, 8, 6, 4, '#c8c8d8');
        break;
      case 'machine':
        rect(x, 2, 6, 28, 26, '#9aa4b8');
        rect(x, 5, 9, 22, 10, '#2a3040');
        rect(x, 6, 10, 20, 8, '#5ae0b0');
        ball(x, 9, 25, 2, '#ff5a5a');
        ball(x, 16, 25, 2, '#ffd23a');
        ball(x, 23, 25, 2, '#5ab0ff');
        break;
    }
  });
}

const BALL_STYLE: Record<string, { top: string; band: string; gem: string }> = {
  esfera: { top: '#1fb59a', band: '#f2c94c', gem: '#bff7ff' },
  superesfera: { top: '#7a4ae0', band: '#ffd23a', gem: '#ffe9ff' },
  ultraesfera: { top: '#d0365a', band: '#d8dde8', gem: '#fff2b0' },
};

export function ballIcon(kind: string, size = 12): HTMLCanvasElement {
  const st = BALL_STYLE[kind] ?? BALL_STYLE.esfera;
  return vecSprite(`ball:${kind}:${size}`, size, size, (x) => {
    const r = size / 2 - 0.8;
    const c = size / 2;
    ball(x, c, c, r, '#eef2f8');
    x.save();
    x.beginPath();
    x.arc(c, c, r, 0, Math.PI * 2);
    x.clip();
    // colored crown with a wavy edge
    x.fillStyle = st.top;
    x.beginPath();
    x.moveTo(c - r, c);
    for (let i = 0; i <= 8; i++) x.lineTo(c - r + (i * 2 * r) / 8, c + (i % 2 ? r * 0.12 : -r * 0.08));
    x.lineTo(c + r, c - r);
    x.lineTo(c - r, c - r);
    x.fill();
    ball(x, c - r * 0.3, c - r * 0.45, r * 0.35, st.top);
    // band
    x.fillStyle = st.band;
    x.fillRect(c - r, c - size * 0.05, r * 2, size * 0.13);
    x.restore();
    // gem
    x.save();
    x.translate(c, c + size * 0.015);
    x.rotate(Math.PI / 4);
    x.fillStyle = '#2a2a3a';
    x.fillRect(-r * 0.32, -r * 0.32, r * 0.64, r * 0.64);
    x.fillStyle = st.gem;
    x.fillRect(-r * 0.2, -r * 0.2, r * 0.4, r * 0.4);
    x.restore();
  }, 10);
}

export function itemIcon(kind: string): HTMLCanvasElement {
  if (kind === 'esfera' || kind === 'superesfera' || kind === 'ultraesfera') return ballIcon(kind, 14);
  return vecSprite(`item:${kind}`, 14, 14, (x) => {
    const col: Record<string, string> = {
      pocao: '#b05aff', superpocao: '#ff5a8a', hiperpocao: '#ffa020', antidoto: '#5ad06a', antiqueima: '#ff7a3a', antipara: '#ffd23a',
      despertador: '#5ab0ff', curatotal: '#ffffff', eter: '#3ad0d0', reviver: '#ffd23a', repelente: '#8a8aa0',
    };
    const c = col[kind] ?? '#cccccc';
    if (kind === 'reviver') {
      x.fillStyle = c;
      x.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 4;
        const r = i % 2 ? 2.5 : 6;
        x.lineTo(7 + Math.cos(a) * r, 7 + Math.sin(a) * r);
      }
      x.fill();
      return;
    }
    rect(x, 5, 1, 4, 3, '#c8c8d0');
    const g = x.createLinearGradient(2, 4, 12, 13);
    g.addColorStop(0, light(c, 0.4));
    g.addColorStop(1, shade(c, 0.3));
    x.fillStyle = g;
    x.beginPath();
    x.roundRect(2, 4, 10, 9, 3);
    x.fill();
    x.fillStyle = 'rgba(255,255,255,0.6)';
    x.fillRect(4, 6, 2, 4);
  }, 10);
}
