import { canvas, ctx2d, hash, type Ctx } from '../gfx/pixel';

interface BgTheme {
  sky: [string, string];
  far: string;
  mid: string;
  ground: [string, string];
  plat: [string, string, string];
  indoor?: boolean;
}

const THEMES: Record<string, BgTheme> = {
  campina: { sky: ['#6ec8ff', '#d8f4ff'], far: '#8ad0a0', mid: '#5ab86a', ground: ['#7ad870', '#4aa04e'], plat: ['#8ae07a', '#5ab85a', '#3a8a44'] },
  lago: { sky: ['#5ab4ff', '#d0f0ff'], far: '#7ab8d8', mid: '#4a9ad0', ground: ['#e8dca0', '#6ac0e8'], plat: ['#f0e0a8', '#d8c488', '#a8945a'] },
  bosque: { sky: ['#3a7a6a', '#a8d8b0'], far: '#2a6a4a', mid: '#1e5a3e', ground: ['#4a9a58', '#2a6a3a'], plat: ['#5aac62', '#3a8a48', '#24603a'] },
  encosta: { sky: ['#f0a860', '#ffe6b8'], far: '#b88a6a', mid: '#8a6a50', ground: ['#c8b08a', '#8a7458'], plat: ['#d0bc98', '#a8946e', '#786446'] },
  clareira: { sky: ['#5a4aa8', '#e0b8ff'], far: '#6a5ab0', mid: '#4a8a8a', ground: ['#7ac8a8', '#3a8a7a'], plat: ['#8ad8b8', '#5ab098', '#3a8070'] },
  ginasio: { sky: ['#2a2a5a', '#5a4a9a'], far: '#3a3a7a', mid: '#2a2a5a', ground: ['#5a6a9a', '#3a4a7a'], plat: ['#8a9ad0', '#6a7ab0', '#4a5a8a'], indoor: true },
  lab: { sky: ['#c8d8e8', '#f4f8fc'], far: '#b0c0d0', mid: '#98a8b8', ground: ['#e0e8f0', '#b8c4d0'], plat: ['#f0f4f8', '#c8d0dc', '#a0aab8'], indoor: true },
};

const cache = new Map<string, HTMLCanvasElement>();

export function battleBackground(bg: string, W: number, H: number, night: boolean): HTMLCanvasElement {
  const key = `${bg}:${Math.round(W)}:${Math.round(H)}:${night}`;
  const c0 = cache.get(key);
  if (c0) return c0;
  const th = THEMES[bg] ?? THEMES.campina;
  const c = canvas(W, H);
  const x = ctx2d(c);
  const nightK = night && !th.indoor ? 1 : 0;
  // sky
  const g = x.createLinearGradient(0, 0, 0, H * 0.6);
  g.addColorStop(0, nightK ? '#141a44' : th.sky[0]);
  g.addColorStop(1, nightK ? '#3a3a7a' : th.sky[1]);
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  if (nightK) {
    for (let i = 0; i < 60; i++) {
      x.fillStyle = `rgba(255,255,255,${0.4 + hash(i, 1) * 0.6})`;
      x.fillRect(hash(i, 2) * W, hash(i, 3) * H * 0.45, 1, 1);
    }
    x.fillStyle = '#fff6d0';
    x.beginPath();
    x.arc(W * 0.82, H * 0.12, 7, 0, Math.PI * 2);
    x.fill();
  } else if (!th.indoor) {
    const sg = x.createRadialGradient(W * 0.85, H * 0.1, 0, W * 0.85, H * 0.1, 40);
    sg.addColorStop(0, 'rgba(255,255,230,0.9)');
    sg.addColorStop(1, 'rgba(255,255,230,0)');
    x.fillStyle = sg;
    x.fillRect(0, 0, W, H);
  }
  const horizon = H * 0.42;
  if (th.indoor) {
    // walls with panels
    x.fillStyle = th.far;
    x.fillRect(0, 0, W, horizon + 10);
    for (let i = 0; i < W; i += 24) {
      x.fillStyle = 'rgba(255,255,255,0.07)';
      x.fillRect(i, 0, 12, horizon + 10);
    }
    x.fillStyle = th.mid;
    x.fillRect(0, horizon, W, 10);
    if (bg === 'ginasio') {
      for (let i = 0; i < 5; i++) {
        const lx = (i + 0.5) * (W / 5);
        const lg = x.createLinearGradient(lx, 0, lx, horizon);
        lg.addColorStop(0, 'rgba(255,220,120,0.35)');
        lg.addColorStop(1, 'rgba(255,220,120,0)');
        x.fillStyle = lg;
        x.beginPath();
        x.moveTo(lx - 4, 0);
        x.lineTo(lx + 4, 0);
        x.lineTo(lx + 22, horizon);
        x.lineTo(lx - 22, horizon);
        x.fill();
      }
    }
  } else {
    // far hills / mountains
    const hills = (base: number, amp: number, col: string, seed: number, jag: boolean) => {
      x.fillStyle = nightK ? mixNight(col) : col;
      x.beginPath();
      x.moveTo(0, H);
      for (let i = 0; i <= W; i += 4) {
        const yy = base - Math.abs(Math.sin(i * 0.02 + seed) * amp) - Math.sin(i * 0.05 + seed * 2) * amp * 0.3 - (jag ? (hash(i, seed) * amp * 0.25) : 0);
        x.lineTo(i, yy);
      }
      x.lineTo(W, H);
      x.fill();
    };
    hills(horizon, bg === 'encosta' ? 46 : 22, th.far, 1, bg === 'encosta');
    if (bg === 'bosque' || bg === 'clareira') {
      for (let i = -10; i < W + 10; i += 9) {
        const h = 26 + hash(i, 7) * 22;
        x.fillStyle = nightK ? mixNight(th.mid) : th.mid;
        x.beginPath();
        x.moveTo(i, horizon + 6);
        x.lineTo(i + 8, horizon + 6 - h);
        x.lineTo(i + 16, horizon + 6);
        x.fill();
      }
    } else hills(horizon + 8, 12, th.mid, 3, false);
  }
  // ground
  const gg = x.createLinearGradient(0, horizon, 0, H);
  gg.addColorStop(0, nightK ? mixNight(th.ground[0]) : th.ground[0]);
  gg.addColorStop(1, nightK ? mixNight(th.ground[1]) : th.ground[1]);
  x.fillStyle = gg;
  x.fillRect(0, horizon + 8, W, H);
  if (bg === 'lago') {
    x.fillStyle = nightK ? '#2a4a8a' : '#5ab0f0';
    x.fillRect(0, horizon + 8, W, 14);
    x.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 20; i++) x.fillRect(hash(i, 9) * W, horizon + 10 + hash(i, 4) * 10, 6, 1);
  }
  // ground texture strokes
  for (let i = 0; i < 140; i++) {
    const yy = horizon + 12 + hash(i, 11) * (H - horizon);
    x.fillStyle = 'rgba(0,0,0,0.06)';
    x.fillRect(hash(i, 12) * W, yy, 3 + hash(i, 13) * 6, 1);
  }
  cache.set(key, c);
  if (cache.size > 24) cache.delete(cache.keys().next().value!);
  return c;
}

function mixNight(c: string): string {
  const n = parseInt(c.slice(1), 16);
  const r = ((n >> 16) & 255) * 0.45 + 20;
  const g = ((n >> 8) & 255) * 0.45 + 22;
  const b = (n & 255) * 0.55 + 60;
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

export function drawPlatform(x: Ctx, cx: number, cy: number, rx: number, ry: number, bg: string, night: boolean) {
  const th = THEMES[bg] ?? THEMES.campina;
  const [a, b, c] = night && !th.indoor ? th.plat.map(mixNight) : th.plat;
  x.save();
  x.fillStyle = 'rgba(0,0,0,0.18)';
  x.beginPath();
  x.ellipse(cx, cy + 3, rx + 2, ry + 1, 0, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = c;
  x.beginPath();
  x.ellipse(cx, cy + 1.5, rx, ry, 0, 0, Math.PI * 2);
  x.fill();
  const g = x.createRadialGradient(cx - rx * 0.3, cy - ry * 0.5, 0, cx, cy, rx);
  g.addColorStop(0, a);
  g.addColorStop(1, b);
  x.fillStyle = g;
  x.beginPath();
  x.ellipse(cx, cy, rx, ry - 1, 0, 0, Math.PI * 2);
  x.fill();
  x.strokeStyle = 'rgba(255,255,255,0.25)';
  x.lineWidth = 1;
  x.beginPath();
  x.ellipse(cx, cy - 0.5, rx - 3, ry - 3, 0, Math.PI * 1.1, Math.PI * 1.9);
  x.stroke();
  x.restore();
}
