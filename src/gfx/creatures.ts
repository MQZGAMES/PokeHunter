// Procedural creature art. Each family is drawn with vector shapes in a 100x100 space,
// shaded with light from the top-left, then pixelized (hard edges, banded shading, outline).
import { species, type Species } from '../data/species';
import { canvas, flipH, light, pixelize, shade, silhouette, type Ctx } from './pixel';

type P = [number, number];

class G {
  constructor(public x: Ctx, public back: boolean) {}
  /** shaded ellipse */
  ell(cx: number, cy: number, rx: number, ry: number, color: string, rot = 0, flat = false) {
    const x = this.x;
    x.save();
    x.translate(cx, cy);
    x.rotate(rot);
    x.beginPath();
    x.ellipse(0, 0, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
    if (flat) x.fillStyle = color;
    else {
      const g = x.createRadialGradient(-rx * 0.38, -ry * 0.42, 0, 0, 0, Math.max(rx, ry) * 1.15);
      g.addColorStop(0, light(color, 0.45));
      g.addColorStop(0.45, color);
      g.addColorStop(1, shade(color, 0.42));
      x.fillStyle = g;
    }
    x.fill();
    x.restore();
  }
  poly(pts: P[], color: string, flat = false) {
    const x = this.x;
    x.beginPath();
    x.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts.slice(1)) x.lineTo(p[0], p[1]);
    x.closePath();
    this.fillShaded(pts, color, flat);
  }
  /** smooth closed shape through points (quadratic midpoints) */
  blob(pts: P[], color: string, flat = false) {
    const x = this.x;
    x.beginPath();
    const n = pts.length;
    const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const m0 = mid(pts[n - 1], pts[0]);
    x.moveTo(m0[0], m0[1]);
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const m = mid(p, pts[(i + 1) % n]);
      x.quadraticCurveTo(p[0], p[1], m[0], m[1]);
    }
    x.closePath();
    this.fillShaded(pts, color, flat);
  }
  private fillShaded(pts: P[], color: string, flat: boolean) {
    const x = this.x;
    if (flat) x.fillStyle = color;
    else {
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const g = x.createLinearGradient(x0, y0, x1 * 0.6 + x0 * 0.4, y1);
      g.addColorStop(0, light(color, 0.38));
      g.addColorStop(0.5, color);
      g.addColorStop(1, shade(color, 0.4));
      x.fillStyle = g;
    }
    x.fill();
  }
  line(pts: P[], color: string, w: number) {
    const x = this.x;
    x.beginPath();
    x.moveTo(pts[0][0], pts[0][1]);
    for (const p of pts.slice(1)) x.lineTo(p[0], p[1]);
    x.strokeStyle = color;
    x.lineWidth = w;
    x.lineCap = 'round';
    x.lineJoin = 'round';
    x.stroke();
  }
  curve(a: P, c: P, b: P, color: string, w: number) {
    const x = this.x;
    x.beginPath();
    x.moveTo(a[0], a[1]);
    x.quadraticCurveTo(c[0], c[1], b[0], b[1]);
    x.strokeStyle = color;
    x.lineWidth = w;
    x.lineCap = 'round';
    x.stroke();
  }
  /** thick shaded tube along a quadratic curve */
  tube(a: P, c: P, b: P, w0: number, w1: number, color: string) {
    const steps = 14;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = (1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0];
      const py = (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1];
      const r = w0 + (w1 - w0) * t;
      this.ell(px, py, r, r, color);
    }
  }
  eye(cx: number, cy: number, r: number, opts: { iris?: string; sharp?: boolean; look?: number; glow?: string } = {}) {
    if (this.back) return;
    const x = this.x;
    const look = opts.look ?? -0.25;
    if (opts.glow) {
      this.ell(cx, cy, r * 1.05, r * 0.8, opts.glow, 0, true);
      this.ell(cx + look * r * 0.3, cy, r * 0.35, r * 0.5, '#ffffff', 0, true);
      return;
    }
    this.ell(cx, cy, r, r * 1.15, '#ffffff', 0, true);
    this.ell(cx + look * r * 0.45, cy + r * 0.12, r * 0.68, r * 0.85, opts.iris ?? '#2a2040', 0, true);
    this.ell(cx + look * r * 0.45, cy + r * 0.2, r * 0.36, r * 0.45, '#0e0a18', 0, true);
    this.ell(cx + look * r * 0.45 - r * 0.28, cy - r * 0.28, r * 0.26, r * 0.26, '#ffffff', 0, true);
    if (opts.sharp) {
      x.beginPath();
      x.moveTo(cx - r * 1.4, cy - r * 1.4);
      x.lineTo(cx + r * 1.4, cy - r * 1.4);
      x.lineTo(cx + r * 1.3, cy - r * 0.7);
      x.lineTo(cx - r * 1.3, cy - r * 0.15);
      x.closePath();
      x.fillStyle = (x as any).__skin ?? '#000';
      x.fill();
    }
  }
  mouth(cx: number, cy: number, w: number, open = false, color = '#3a1424') {
    if (this.back) return;
    if (open) {
      this.ell(cx, cy + w * 0.15, w * 0.5, w * 0.38, color, 0, true);
      this.ell(cx, cy + w * 0.3, w * 0.3, w * 0.15, '#ff7a8a', 0, true);
    } else this.curve([cx - w / 2, cy], [cx, cy + w * 0.45], [cx + w / 2, cy], color, Math.max(1.6, w * 0.16));
  }
  fang(x: number, y: number, s: number) {
    if (this.back) return;
    this.poly([[x, y], [x + s, y], [x + s / 2, y + s * 1.3]], '#ffffff', true);
  }
  blush(cx: number, cy: number, r: number) {
    if (this.back) return;
    this.x.globalAlpha = 0.55;
    this.ell(cx, cy, r, r * 0.6, '#ff6a8a', 0, true);
    this.x.globalAlpha = 1;
  }
  flame(cx: number, cy: number, s: number, outer: string, inner: string) {
    this.blob([[cx, cy - s * 1.6], [cx + s * 0.9, cy - s * 0.2], [cx + s * 0.6, cy + s * 0.7], [cx - s * 0.6, cy + s * 0.7], [cx - s * 0.9, cy - s * 0.2], [cx - s * 0.2, cy - s * 0.9]], outer);
    this.blob([[cx + s * 0.1, cy - s * 0.9], [cx + s * 0.5, cy + 0.1 * s], [cx, cy + s * 0.55], [cx - s * 0.5, cy + 0.1 * s]], inner, true);
  }
  skin(c: string) {
    (this.x as any).__skin = c;
  }
}

// ---------- Families ----------
type DrawFn = (g: G, s: Species) => void;

const gills = (g: G, cx: number, cy: number, spread: number, size: number, outer: string, inner: string) => {
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const a = (-0.5 + i * 0.5) * 0.9;
      const x = cx + side * (spread + Math.cos(a) * size * 0.6);
      const y = cy + Math.sin(a) * size * 1.4 - size * 0.3;
      g.x.save();
      g.x.translate(x, y);
      g.x.rotate(side * (1.2 + a * 0.6));
      g.flame(0, 0, size * (i === 1 ? 1 : 0.8), outer, inner);
      g.x.restore();
    }
  }
};

// Fire newt line
const lizard: DrawFn = (g, s) => {
  const [c, belly, fl] = s.colors;
  g.skin(c);
  if (s.stage === 1) {
    g.blob([[62, 84], [88, 80], [94, 70], [80, 74], [64, 76]], shade(c, 0.05));
    g.ell(36, 92, 8, 4.5, shade(c, 0.1));
    g.ell(64, 92, 8, 4.5, shade(c, 0.1));
    g.ell(50, 78, 22, 15, c);
    if (!g.back) g.ell(48, 82, 13, 9, belly);
    gills(g, 48, 46, 21, 5.5, '#ff5a1a', fl);
    g.ell(48, 50, 23, 17, c);
    if (!g.back) g.ell(48, 56, 14, 7, light(c, 0.2));
    g.eye(37, 48, 4.2, { iris: '#2a1010' });
    g.eye(59, 48, 4.2, { iris: '#2a1010' });
    g.mouth(48, 57, 14);
    g.blush(30, 55, 3.5);
    g.blush(66, 55, 3.5);
  } else if (s.stage === 2) {
    g.blob([[60, 80], [86, 84], [98, 70], [92, 64], [78, 74], [62, 70]], shade(c, 0.05));
    for (let i = 0; i < 4; i++) g.poly([[64 + i * 8, 74 - i * 2], [70 + i * 8, 62 - i * 3], [74 + i * 8, 74 - i * 2]], fl);
    g.ell(36, 93, 9, 5, shade(c, 0.1));
    g.ell(62, 93, 9, 5, shade(c, 0.1));
    g.ell(48, 72, 18, 22, c);
    if (!g.back) g.ell(46, 76, 11, 15, belly);
    g.ell(30, 70, 5, 10, c, 0.6);
    g.ell(66, 68, 5, 10, c, -0.6);
    gills(g, 46, 36, 18, 7.5, '#ff4a10', fl);
    g.ell(46, 38, 20, 15, c);
    if (!g.back) g.ell(44, 44, 12, 6, light(c, 0.15));
    g.eye(37, 35, 4.2, { sharp: true });
    g.eye(55, 35, 4.2, { sharp: true });
    g.mouth(45, 45, 12);
  } else {
    const rock = '#6e5a4e';
    g.blob([[62, 78], [92, 84], [104, 66], [96, 58], [80, 70], [64, 66]], shade(c, 0.05));
    g.ell(28, 92, 13, 6, shade(c, 0.15));
    g.ell(70, 92, 13, 6, shade(c, 0.15));
    g.ell(50, 66, 28, 27, c);
    for (let i = 0; i < 4; i++) g.poly([[54 + i * 9, 42 + i * 7], [66 + i * 9, 30 + i * 8], [70 + i * 9, 48 + i * 7]], rock);
    if (!g.back) {
      g.ell(46, 70, 16, 19, belly);
      g.ell(46, 62, 5, 5, fl);
    }
    g.ell(22, 64, 7, 14, c, 0.5);
    g.ell(78, 62, 7, 14, c, -0.5);
    g.poly([[14, 74], [18, 80], [10, 80]], '#fff6e0', true);
    gills(g, 42, 26, 22, 10, '#ff3a08', fl);
    g.ell(42, 28, 22, 16, c);
    if (!g.back) g.ell(40, 36, 14, 7, light(c, 0.1));
    g.poly([[34, 14], [42, 4], [50, 14]], rock);
    g.eye(33, 25, 4.4, { sharp: true, iris: '#ffcc22' });
    g.eye(51, 25, 4.4, { sharp: true, iris: '#ffcc22' });
    g.mouth(42, 37, 14, true);
    g.fang(36, 35, 3);
    g.fang(45, 35, 3);
  }
};

// Shell otter line
const turtle: DrawFn = (g, s) => {
  const [c, belly, shell] = s.colors;
  g.skin(c);
  const scallop = (cx: number, cy: number, r: number) => {
    g.x.save();
    g.x.translate(cx, cy);
    g.x.beginPath();
    g.x.moveTo(0, r * 0.7);
    g.x.arc(0, 0, r, Math.PI * 0.85, Math.PI * 2.15);
    g.x.closePath();
    const gr = g.x.createLinearGradient(0, -r, 0, r);
    gr.addColorStop(0, light(shell, 0.4));
    gr.addColorStop(1, shade(shell, 0.3));
    g.x.fillStyle = gr;
    g.x.fill();
    for (let i = -2; i <= 2; i++) {
      g.x.beginPath();
      g.x.moveTo(0, r * 0.6);
      g.x.lineTo(Math.sin(i * 0.5) * r * 0.9, -Math.cos(i * 0.5) * r * 0.9);
      g.x.strokeStyle = shade(shell, 0.35);
      g.x.lineWidth = r * 0.08;
      g.x.stroke();
    }
    g.x.restore();
  };
  const whisk = (cx: number, cy: number, w: number) => {
    if (g.back) return;
    for (const sd of [-1, 1]) for (let i = 0; i < 2; i++) g.line([[cx + sd * w * 0.3, cy + i * 2], [cx + sd * w, cy - 2 + i * 4]], shade(c, 0.5), 1);
  };
  if (s.stage === 1) {
    g.ell(76, 88, 14, 5, shade(c, 0.1), -0.3);
    g.ell(36, 92, 8, 4.5, c);
    g.ell(62, 92, 8, 4.5, c);
    g.ell(50, 76, 19, 18, c);
    if (!g.back) g.ell(48, 80, 12, 12, belly);
    if (!g.back) scallop(48, 76, 9);
    g.ell(36, 74, 5, 7, c, -0.6);
    g.ell(60, 74, 5, 7, c, 0.6);
    g.ell(48, 50, 19, 16, c);
    g.ell(32, 38, 5, 5, shade(c, 0.1));
    g.ell(64, 38, 5, 5, shade(c, 0.1));
    if (!g.back) g.ell(46, 57, 10, 6, belly);
    g.eye(40, 48, 4.6, { iris: '#1a2a4a' });
    g.eye(56, 48, 4.6, { iris: '#1a2a4a' });
    if (!g.back) g.ell(46, 54, 2.4, 1.8, '#1a1a2a', 0, true);
    whisk(46, 57, 14);
    g.mouth(46, 59, 5);
  } else if (s.stage === 2) {
    g.blob([[62, 84], [82, 90], [96, 80], [100, 66], [90, 74], [70, 78]], shade(c, 0.05));
    g.ell(36, 93, 9, 5, c);
    g.ell(62, 93, 9, 5, c);
    g.ell(50, 70, 18, 24, c);
    if (!g.back) g.ell(47, 74, 11, 16, belly);
    g.ell(70, 66, 5, 12, c, -0.4);
    scallop(76, 72, 10);
    g.ell(30, 68, 5, 11, c, 0.5);
    g.poly([[50, 28], [62, 12], [64, 30]], light(c, 0.2));
    g.ell(46, 38, 17, 15, c);
    g.ell(32, 28, 4.5, 4.5, shade(c, 0.1));
    g.ell(60, 26, 4.5, 4.5, shade(c, 0.1));
    if (!g.back) g.ell(43, 45, 9, 5, belly);
    g.eye(38, 36, 4.2, { iris: '#1a2a4a', sharp: true });
    g.eye(52, 36, 4.2, { iris: '#1a2a4a', sharp: true });
    if (!g.back) g.ell(43, 42, 2.2, 1.6, '#1a1a2a', 0, true);
    whisk(43, 45, 13);
    g.mouth(43, 47, 5);
  } else {
    g.blob([[64, 82], [86, 90], [104, 78], [104, 62], [92, 72], [72, 76]], shade(c, 0.05));
    g.ell(30, 92, 12, 6, c);
    g.ell(68, 92, 12, 6, c);
    g.ell(50, 64, 26, 28, c);
    if (!g.back) g.ell(46, 68, 15, 19, belly);
    scallop(26, 44, 10);
    scallop(72, 44, 10);
    g.ell(22, 66, 7, 13, c, 0.5);
    scallop(18, 72, 15);
    g.ell(80, 64, 7, 13, c, -0.5);
    for (let i = 0; i < 3; i++) g.poly([[38 + i * 8, 22], [44 + i * 9, 2 + i * 2], [50 + i * 8, 22]], light(c, 0.2));
    g.ell(46, 30, 18, 15, c);
    g.ell(32, 20, 4.5, 4.5, shade(c, 0.1));
    g.ell(60, 18, 4.5, 4.5, shade(c, 0.1));
    if (!g.back) g.ell(43, 37, 9, 5, belly);
    g.eye(38, 28, 4.2, { iris: '#0a1a3a', sharp: true });
    g.eye(52, 28, 4.2, { iris: '#0a1a3a', sharp: true });
    if (!g.back) g.ell(43, 34, 2.2, 1.6, '#1a1a2a', 0, true);
    whisk(43, 37, 14);
    g.mouth(43, 40, 6);
  }
};

// Sprout line: leaf sprout -> budding sprite -> blooming forest guardian
const sprout: DrawFn = (g, s) => {
  const [c, belly, flower] = s.colors;
  g.skin(c);
  const leaf = shade(c, 0.12);
  if (s.stage === 1) {
    g.ell(38, 92, 8, 5, c);
    g.ell(60, 92, 8, 5, c);
    g.ell(50, 72, 26, 21, c);
    if (!g.back) g.ell(48, 78, 14, 11, belly);
    g.line([[50, 52], [52, 38]], shade(c, 0.3), 3);
    g.blob([[52, 38], [70, 26], [80, 30], [66, 42]], leaf);
    g.blob([[52, 38], [36, 24], [28, 30], [42, 42]], leaf);
    g.eye(40, 66, 5.5, { iris: '#c83a6a' });
    g.eye(58, 66, 5.5, { iris: '#c83a6a' });
    g.mouth(48, 78, 7);
    g.blush(32, 74, 4);
    g.blush(66, 74, 4);
  } else if (s.stage === 2) {
    g.ell(38, 93, 8, 5, c);
    g.ell(60, 93, 8, 5, c);
    g.blob([[30, 92], [34, 62], [50, 54], [66, 62], [70, 92]], c);
    if (!g.back) g.ell(48, 78, 10, 11, belly);
    g.blob([[34, 66], [14, 60], [8, 70], [22, 74]], leaf);
    g.blob([[66, 66], [86, 60], [92, 70], [78, 74]], leaf);
    g.ell(50, 46, 18, 16, c);
    for (let i = 0; i < 4; i++) g.ell(36 + i * 9.5, 30, 6, 10, leaf, (i - 1.5) * 0.4);
    g.blob([[42, 28], [50, 8], [58, 28], [50, 34]], flower);
    g.eye(43, 46, 4.6, { iris: '#a82a5a' });
    g.eye(57, 46, 4.6, { iris: '#a82a5a' });
    g.mouth(50, 55, 6);
    g.blush(36, 52, 3);
    g.blush(64, 52, 3);
  } else {
    const gem = '#b06aff';
    g.ell(36, 94, 10, 5, shade(c, 0.1));
    g.ell(64, 94, 10, 5, shade(c, 0.1));
    for (let i = 0; i < 7; i++) g.ell(22 + i * 9.3, 84, 7, 12, i % 2 ? flower : light(flower, 0.2), (i - 3) * 0.25);
    g.blob([[30, 86], [32, 52], [50, 44], [68, 52], [70, 86]], c);
    if (!g.back) g.ell(48, 66, 10, 12, belly);
    if (!g.back) g.poly([[48, 52], [52, 56], [48, 60], [44, 56]], gem);
    g.tube([32, 56], [12, 60], [10, 80], 4, 3, leaf);
    g.tube([68, 56], [88, 60], [90, 80], 4, 3, leaf);
    g.ell(10, 82, 5, 5, flower);
    g.ell(90, 82, 5, 5, flower);
    for (let i = 0; i < 8; i++) {
      const a = Math.PI + (i / 7) * Math.PI;
      g.ell(50 + Math.cos(a) * 20, 30 + Math.sin(a) * 16, 9, 6, flower, a);
    }
    g.ell(50, 34, 16, 14, c);
    g.ell(50, 14, 6, 4, '#ffe05a');
    g.eye(43, 33, 4.3, { iris: '#7a1a4a', sharp: true });
    g.eye(57, 33, 4.3, { iris: '#7a1a4a', sharp: true });
    g.mouth(50, 42, 6);
  }
};

const fox: DrawFn = (g, s) => {
  const [c, belly, ear] = s.colors;
  g.skin(c);
  const bolt = (x: number, y: number, k: number) =>
    g.poly([[x, y], [x + 12 * k, y - 18 * k], [x + 8 * k, y - 6 * k], [x + 20 * k, y - 22 * k], [x + 4 * k, y - 4 * k], [x + 10 * k, y - 8 * k]], light(c, 0.15));
  if (s.stage === 1) {
    bolt(64, 84, 1.4);
    g.ell(38, 92, 6, 5, c);
    g.ell(58, 92, 6, 5, c);
    g.ell(50, 76, 17, 15, c);
    if (!g.back) g.ell(47, 80, 9, 9, belly);
    g.poly([[32, 44], [26, 20], [44, 38]], c);
    g.poly([[58, 38], [70, 18], [70, 44]], c);
    g.poly([[33, 40], [29, 26], [40, 37]], ear, true);
    g.poly([[61, 38], [68, 24], [68, 41]], ear, true);
    g.ell(48, 52, 20, 16, c);
    if (!g.back) g.ell(42, 58, 10, 6, belly);
    g.eye(40, 50, 4.8, { iris: '#3a2a10' });
    g.eye(55, 50, 4.8, { iris: '#3a2a10' });
    if (!g.back) g.ell(38, 58, 2, 1.5, '#2a1a1a', 0, true);
    g.mouth(42, 61, 6);
    g.blush(32, 57, 3.5);
    g.blush(62, 57, 3.5);
  } else if (s.stage === 2) {
    bolt(66, 82, 2);
    g.ell(34, 93, 6, 5, c);
    g.ell(48, 93, 6, 5, c);
    g.ell(62, 93, 6, 5, c);
    g.ell(52, 74, 22, 15, c);
    if (!g.back) g.ell(40, 74, 11, 12, belly);
    for (let i = 0; i < 4; i++) g.poly([[38 + i * 8, 54], [44 + i * 8, 40 - (i % 2) * 6], [48 + i * 8, 56]], light(c, 0.12));
    g.poly([[28, 36], [22, 10], [40, 28]], c);
    g.poly([[52, 28], [64, 6], [64, 34]], c);
    g.poly([[29, 32], [25, 16], [36, 28]], ear, true);
    g.ell(42, 42, 18, 14, c);
    if (!g.back) g.ell(32, 48, 10, 6, belly);
    g.eye(36, 40, 4.2, { sharp: true, iris: '#3a2a10' });
    g.eye(50, 40, 4.2, { sharp: true, iris: '#3a2a10' });
    if (!g.back) g.ell(26, 47, 2, 1.5, '#2a1a1a', 0, true);
    g.mouth(32, 51, 7);
  } else {
    bolt(66, 78, 2.4);
    bolt(70, 66, 1.6);
    g.ell(28, 93, 7, 5, c);
    g.ell(44, 93, 7, 5, c);
    g.ell(64, 93, 7, 5, c);
    g.ell(76, 93, 7, 5, c);
    g.ell(54, 72, 28, 16, c);
    if (!g.back) g.ell(36, 72, 12, 13, belly);
    for (let i = 0; i < 5; i++) g.poly([[30 + i * 8, 52], [36 + i * 9, 30 - (i % 2) * 8], [42 + i * 8, 54]], ear);
    g.poly([[22, 30], [14, 0], [36, 22]], c);
    g.poly([[46, 22], [60, -2], [60, 30]], c);
    g.ell(36, 36, 18, 14, c);
    if (!g.back) g.ell(24, 42, 11, 6, belly);
    g.eye(30, 34, 4.2, { sharp: true, iris: '#22aaff' });
    g.eye(44, 34, 4.2, { sharp: true, iris: '#22aaff' });
    if (!g.back) g.ell(16, 41, 2, 1.5, '#2a1a1a', 0, true);
    g.mouth(24, 46, 8);
    g.fang(22, 45.5, 2.4);
  }
};

const golem: DrawFn = (g, s) => {
  const [c, hi, crystal] = s.colors;
  g.skin(c);
  const cr = (x: number, y: number, k: number, r = 0) => {
    g.x.save();
    g.x.translate(x, y);
    g.x.rotate(r);
    g.poly([[0, 0], [4 * k, -12 * k], [8 * k, 0], [4 * k, 4 * k]], crystal);
    g.poly([[2 * k, -2 * k], [4 * k, -9 * k], [5 * k, -2 * k]], light(crystal, 0.6), true);
    g.x.restore();
  };
  if (s.stage === 1) {
    g.blob([[22, 88], [20, 66], [34, 50], [60, 48], [78, 62], [80, 88]], c);
    if (!g.back) g.blob([[30, 70], [40, 58], [52, 60], [46, 68]], hi, true);
    cr(56, 52, 1.2, 0.3);
    cr(38, 52, 0.9, -0.3);
    g.ell(26, 82, 6, 6, c);
    g.ell(76, 82, 6, 6, c);
    g.eye(40, 70, 4.5, { iris: '#1a6a6a' });
    g.eye(56, 70, 4.5, { iris: '#1a6a6a' });
    g.mouth(48, 80, 8);
  } else if (s.stage === 2) {
    g.ell(34, 93, 10, 5, shade(c, 0.1));
    g.ell(64, 93, 10, 5, shade(c, 0.1));
    g.blob([[24, 86], [18, 56], [32, 30], [66, 28], [82, 54], [78, 86]], c);
    if (!g.back) g.blob([[30, 54], [38, 40], [52, 40], [44, 52]], hi, true);
    cr(54, 32, 1.4, 0.3);
    cr(40, 32, 1.1, -0.2);
    cr(68, 40, 1, 0.8);
    g.blob([[12, 54], [4, 74], [10, 86], [22, 80], [22, 60]], shade(c, 0.05));
    g.blob([[86, 54], [94, 74], [88, 86], [76, 80], [76, 60]], shade(c, 0.05));
    g.eye(38, 60, 4.5, { iris: '#0a5a7a', sharp: true });
    g.eye(56, 60, 4.5, { iris: '#0a5a7a', sharp: true });
    g.mouth(47, 72, 12);
  } else {
    g.ell(28, 93, 14, 6, shade(c, 0.1));
    g.ell(72, 93, 14, 6, shade(c, 0.1));
    g.blob([[18, 88], [12, 50], [26, 20], [74, 18], [90, 50], [84, 88]], c);
    if (!g.back) g.blob([[26, 50], [34, 30], [56, 30], [46, 48]], hi, true);
    cr(46, 22, 1.8, 0);
    cr(28, 26, 1.3, -0.5);
    cr(66, 24, 1.4, 0.5);
    cr(80, 44, 1.1, 1);
    g.blob([[8, 44], [-2, 70], [4, 92], [22, 88], [20, 54]], shade(c, 0.05));
    g.blob([[92, 44], [102, 70], [96, 92], [78, 88], [80, 54]], shade(c, 0.05));
    if (!g.back) g.poly([[30, 56], [70, 56], [66, 62], [34, 62]], shade(c, 0.35), true);
    g.eye(38, 52, 4.2, { glow: '#5af0ff' });
    g.eye(60, 52, 4.2, { glow: '#5af0ff' });
    g.mouth(49, 72, 14);
  }
};

const bird: DrawFn = (g, s) => {
  const [c, belly, beak] = s.colors;
  g.skin(c);
  if (s.stage === 1) {
    g.line([[42, 86], [40, 94]], beak, 2.5);
    g.line([[56, 86], [58, 94]], beak, 2.5);
    g.poly([[66, 72], [86, 70], [80, 80]], shade(c, 0.1));
    g.ell(50, 66, 22, 22, c);
    if (!g.back) g.ell(46, 74, 14, 13, belly);
    g.ell(70, 66, 7, 13, shade(c, 0.08), -0.5);
    g.ell(30, 68, 6, 11, shade(c, 0.08), 0.5);
    g.poly([[48, 46], [44, 34], [54, 44]], shade(c, 0.1));
    g.eye(40, 60, 5, { iris: '#2a1a10' });
    g.eye(56, 60, 5, { iris: '#2a1a10' });
    if (!g.back) g.poly([[44, 66], [52, 66], [48, 72]], beak);
    g.blush(33, 68, 3.5);
    g.blush(63, 68, 3.5);
  } else if (s.stage === 2) {
    g.line([[44, 84], [42, 94]], beak, 3);
    g.line([[58, 84], [60, 94]], beak, 3);
    g.poly([[60, 74], [92, 80], [86, 90], [62, 84]], shade(c, 0.1));
    g.blob([[64, 44], [96, 30], [90, 50], [70, 66]], shade(c, 0.08));
    g.ell(50, 66, 20, 22, c);
    if (!g.back) g.ell(44, 72, 12, 14, belly);
    g.blob([[36, 44], [4, 30], [10, 50], [30, 66]], shade(c, 0.08));
    g.poly([[50, 34], [56, 14], [62, 30]], beak);
    g.poly([[44, 34], [44, 18], [52, 32]], beak);
    g.ell(46, 42, 14, 12, c);
    g.eye(40, 40, 4, { sharp: true, iris: '#2a1a10' });
    g.eye(52, 40, 4, { sharp: true, iris: '#2a1a10' });
    if (!g.back) g.poly([[38, 46], [48, 46], [40, 54]], beak);
  } else {
    g.line([[42, 80], [38, 94]], beak, 4);
    g.line([[58, 80], [62, 94]], beak, 4);
    g.poly([[60, 74], [96, 84], [90, 96], [60, 86]], shade(c, 0.1));
    g.blob([[62, 50], [104, 14], [100, 40], [90, 56], [72, 70]], shade(c, 0.05));
    g.blob([[38, 50], [-4, 14], [0, 40], [10, 56], [28, 70]], shade(c, 0.05));
    for (let i = 0; i < 4; i++) {
      g.line([[66 + i * 8, 52 - i * 7], [80 + i * 6, 40 - i * 7]], light(c, 0.2), 2);
      g.line([[34 - i * 8, 52 - i * 7], [20 - i * 6, 40 - i * 7]], light(c, 0.2), 2);
    }
    g.ell(50, 64, 20, 22, c);
    if (!g.back) g.ell(44, 70, 12, 15, belly);
    for (let i = 0; i < 4; i++) g.poly([[48 + i * 3, 30], [50 + i * 6, 4 + i * 3], [56 + i * 3, 28]], i % 2 ? beak : '#ff3a2a');
    g.ell(46, 38, 14, 12, c);
    g.eye(39, 36, 4, { sharp: true, iris: '#ffb020' });
    g.eye(51, 36, 4, { sharp: true, iris: '#ffb020' });
    if (!g.back) g.poly([[36, 42], [48, 42], [36, 52]], beak);
  }
};

const bug: DrawFn = (g, s) => {
  const [c, hi, acc] = s.colors;
  g.skin(c);
  if (s.stage === 1) {
    for (let i = 4; i >= 1; i--) {
      g.ell(48 + i * 10, 86 - i * 2, 11 - i, 10 - i * 0.5, c);
      if (!g.back) g.ell(48 + i * 10, 80 - i * 2, 3, 2, hi, 0, true);
      g.ell(48 + i * 10, 95, 2.5, 2, shade(c, 0.3), 0, true);
    }
    g.line([[38, 58], [30, 42]], shade(c, 0.4), 2.5);
    g.line([[48, 58], [54, 42]], shade(c, 0.4), 2.5);
    g.ell(30, 42, 3.5, 3.5, acc);
    g.ell(54, 42, 3.5, 3.5, acc);
    g.ell(42, 72, 16, 15, c);
    g.eye(36, 70, 4.8, { iris: '#1a1a1a' });
    g.eye(50, 70, 4.8, { iris: '#1a1a1a' });
    g.mouth(42, 80, 6);
    g.blush(30, 78, 3);
  } else if (s.stage === 2) {
    g.blob([[50, 14], [72, 30], [74, 64], [62, 92], [38, 92], [26, 64], [30, 30]], c);
    g.line([[36, 40], [66, 50]], shade(c, 0.25), 2);
    g.line([[32, 62], [70, 70]], shade(c, 0.25), 2);
    g.line([[40, 82], [64, 86]], shade(c, 0.25), 2);
    if (!g.back) g.blob([[40, 28], [52, 22], [60, 32], [48, 36]], hi, true);
    g.eye(42, 46, 3.6, { sharp: true, iris: '#3a3a10' });
    g.eye(56, 48, 3.6, { sharp: true, iris: '#3a3a10' });
    g.line([[50, 92], [50, 98]], acc, 3);
  } else {
    const wing = (sx: number) => {
      g.x.save();
      g.x.translate(50, 54);
      g.x.scale(sx, 1);
      g.blob([[0, -4], [24, -40], [48, -40], [46, -10], [10, 4]], c);
      g.blob([[4, 4], [36, 6], [38, 30], [18, 32]], shade(c, 0.1));
      g.ell(32, -24, 8, 8, acc);
      g.ell(32, -24, 4, 4, hi, 0, true);
      g.ell(24, 18, 5, 5, hi);
      g.x.restore();
    };
    wing(1);
    wing(-1);
    g.ell(50, 60, 7, 22, shade(c, 0.45));
    g.line([[46, 34], [36, 16]], shade(c, 0.5), 2);
    g.line([[54, 34], [64, 16]], shade(c, 0.5), 2);
    g.ell(36, 16, 3, 3, acc);
    g.ell(64, 16, 3, 3, acc);
    g.ell(50, 40, 10, 9, shade(c, 0.35));
    g.eye(46, 40, 3.8, { iris: '#ff3a8a' });
    g.eye(55, 40, 3.8, { iris: '#ff3a8a' });
  }
};

const bunny: DrawFn = (g, s) => {
  const [c, inner, dark] = s.colors;
  g.skin(c);
  if (s.stage === 1) {
    g.ell(68, 84, 7, 7, '#ffffff');
    g.ell(38, 92, 9, 5, c);
    g.ell(60, 92, 9, 5, c);
    g.ell(50, 76, 20, 17, c);
    g.ell(40, 30, 6, 20, c, -0.2);
    g.ell(60, 30, 6, 20, c, 0.25);
    if (!g.back) {
      g.ell(40, 30, 3, 15, inner, -0.2, true);
      g.ell(60, 30, 3, 15, inner, 0.25, true);
    }
    g.ell(50, 56, 19, 16, c);
    g.eye(42, 54, 5, { iris: dark });
    g.eye(57, 54, 5, { iris: dark });
    if (!g.back) g.ell(49, 61, 2, 1.5, '#ff6a8a', 0, true);
    g.mouth(49, 64, 5);
    g.blush(35, 62, 3.5);
    g.blush(64, 62, 3.5);
  } else if (s.stage === 2) {
    g.ell(70, 80, 7, 7, '#ffffff');
    g.ell(36, 93, 10, 5, c);
    g.ell(62, 93, 10, 5, c);
    g.ell(40, 84, 7, 10, c);
    g.ell(60, 84, 7, 10, c);
    g.ell(50, 66, 17, 18, c);
    if (!g.back) g.ell(48, 68, 9, 12, light(c, 0.25));
    g.ell(32, 64, 5, 9, c, 0.4);
    g.ell(68, 64, 5, 9, c, -0.4);
    g.ell(38, 20, 6, 20, c, -0.35);
    g.ell(62, 20, 6, 20, c, 0.35);
    if (!g.back) {
      g.ell(38, 20, 3, 15, inner, -0.35, true);
      g.ell(62, 20, 3, 15, inner, 0.35, true);
    }
    g.ell(50, 42, 16, 14, c);
    g.eye(43, 40, 4.5, { iris: dark, sharp: true });
    g.eye(57, 40, 4.5, { iris: dark, sharp: true });
    g.mouth(50, 49, 6);
  } else {
    g.ell(30, 93, 12, 6, c);
    g.ell(68, 93, 12, 6, c);
    g.ell(36, 82, 9, 13, c);
    g.ell(64, 82, 9, 13, c);
    g.ell(50, 60, 22, 22, c);
    if (!g.back) g.ell(48, 62, 12, 15, light(c, 0.25));
    g.blob([[30, 44], [70, 44], [74, 52], [56, 56], [86, 70], [80, 76], [50, 58], [26, 52]], '#d83a3a');
    g.ell(24, 60, 7, 13, c, 0.4);
    g.ell(76, 60, 7, 13, c, -0.4);
    g.ell(18, 72, 7, 7, light(c, 0.1));
    g.ell(82, 72, 7, 7, light(c, 0.1));
    g.ell(38, 10, 6, 20, c, -0.45);
    g.ell(62, 10, 6, 20, c, 0.45);
    if (!g.back) {
      g.ell(38, 10, 3, 15, inner, -0.45, true);
      g.ell(62, 10, 3, 15, inner, 0.45, true);
    }
    g.ell(50, 32, 16, 14, c);
    g.eye(43, 30, 4.4, { iris: dark, sharp: true });
    g.eye(57, 30, 4.4, { iris: dark, sharp: true });
    g.mouth(50, 39, 7);
  }
};

const psy: DrawFn = (g, s) => {
  const [c, hi, gem] = s.colors;
  g.skin(c);
  if (s.stage === 1) {
    g.x.globalAlpha = 0.35;
    g.ell(50, 94, 14, 3, gem, 0, true);
    g.x.globalAlpha = 1;
    g.blob([[50, 40], [74, 56], [70, 84], [50, 90], [30, 84], [26, 56]], c);
    g.ell(28, 70, 5, 8, c, 0.6);
    g.ell(72, 70, 5, 8, c, -0.6);
    g.ell(36, 38, 5, 10, c, -0.4);
    g.ell(64, 38, 5, 10, c, 0.4);
    if (!g.back) g.ell(48, 74, 12, 10, hi);
    if (!g.back) g.poly([[50, 46], [54, 50], [50, 54], [46, 50]], gem);
    g.eye(42, 62, 4.8, { iris: gem });
    g.eye(57, 62, 4.8, { iris: gem });
    g.mouth(49, 72, 5);
    g.blush(33, 70, 3);
    g.blush(66, 70, 3);
  } else if (s.stage === 2) {
    g.x.globalAlpha = 0.35;
    g.ell(50, 95, 16, 3, gem, 0, true);
    g.x.globalAlpha = 1;
    g.blob([[50, 52], [68, 64], [64, 92], [36, 92], [32, 64]], hi);
    g.ell(30, 66, 5, 14, c, 0.5);
    g.ell(70, 66, 5, 14, c, -0.5);
    g.ell(50, 62, 14, 14, c);
    g.blob([[36, 26], [26, 6], [44, 20]], c);
    g.blob([[64, 26], [74, 6], [56, 20]], c);
    g.ell(50, 36, 16, 15, c);
    if (!g.back) g.poly([[50, 22], [55, 28], [50, 34], [45, 28]], gem);
    g.eye(43, 38, 4.5, { iris: gem, sharp: true });
    g.eye(57, 38, 4.5, { iris: gem, sharp: true });
    g.mouth(50, 46, 5);
  } else {
    g.x.strokeStyle = gem;
    g.x.lineWidth = 3;
    g.x.beginPath();
    g.x.ellipse(50, 40, 40, 10, -0.2, 0, Math.PI * 2);
    g.x.stroke();
    g.x.globalAlpha = 0.35;
    g.ell(50, 96, 18, 3, gem, 0, true);
    g.x.globalAlpha = 1;
    g.blob([[50, 46], [74, 60], [70, 96], [30, 96], [26, 60]], hi);
    g.blob([[30, 54], [10, 80], [18, 84], [36, 64]], c);
    g.blob([[70, 54], [90, 80], [82, 84], [64, 64]], c);
    g.ell(50, 58, 16, 14, c);
    g.blob([[34, 22], [20, -2], [44, 14]], c);
    g.blob([[66, 22], [80, -2], [56, 14]], c);
    g.ell(50, 30, 17, 15, c);
    if (!g.back) g.ell(50, 20, 4, 5, '#ffffff', 0, true);
    g.eye(50, 20, 3.2, { iris: gem });
    g.eye(42, 32, 4, { iris: gem, sharp: true });
    g.eye(58, 32, 4, { iris: gem, sharp: true });
    g.mouth(50, 40, 6);
    g.ell(18, 82, 4, 4, gem);
    g.ell(82, 82, 4, 4, gem);
  }
};

const shadeFam: DrawFn = (g, s) => {
  const [c, hi, eyeC] = s.colors;
  g.skin(c);
  const wisp = (pts: P[]) => g.blob(pts, c);
  if (s.stage === 1) {
    wisp([[30, 88], [22, 64], [32, 44], [52, 38], [72, 46], [80, 66], [74, 88], [64, 80], [56, 92], [46, 82], [38, 92]]);
    if (!g.back) g.ell(44, 54, 10, 7, hi, 0, true);
    g.x.globalAlpha = 0.7;
    g.ell(52, 50, 18, 6, light(c, 0.2), -0.2, true);
    g.x.globalAlpha = 1;
    g.eye(42, 62, 5, { glow: eyeC });
    g.eye(60, 62, 5, { glow: eyeC });
    g.mouth(51, 74, 8, true, '#1a0a2a');
  } else if (s.stage === 2) {
    wisp([[34, 96], [26, 70], [28, 40], [50, 22], [72, 40], [74, 70], [66, 96], [58, 86], [50, 98], [42, 86]]);
    g.blob([[28, 50], [8, 56], [4, 72], [14, 66], [28, 66]], shade(c, 0.1));
    g.blob([[72, 50], [92, 56], [96, 72], [86, 66], [72, 66]], shade(c, 0.1));
    g.poly([[34, 32], [26, 10], [44, 26]], c);
    g.poly([[66, 32], [74, 10], [56, 26]], c);
    if (!g.back) g.ell(44, 38, 9, 6, hi, 0, true);
    g.eye(42, 46, 4.6, { glow: eyeC });
    g.eye(58, 46, 4.6, { glow: eyeC });
    g.mouth(50, 60, 12, true, '#14061e');
    g.fang(45, 59, 3);
    g.fang(52, 59, 3);
  } else {
    const wing = (sx: number) => {
      g.x.save();
      g.x.translate(50, 44);
      g.x.scale(sx, 1);
      g.poly([[4, 0], [30, -34], [52, -30], [48, -8], [40, 0], [44, 16], [30, 10], [24, 26], [10, 14]], shade(c, 0.05));
      g.line([[6, 2], [30, -32]], hi, 1.5);
      g.line([[8, 6], [46, -10]], hi, 1.5);
      g.x.restore();
    };
    wing(1);
    wing(-1);
    wisp([[36, 98], [30, 70], [32, 46], [50, 30], [68, 46], [70, 70], [64, 98], [56, 88], [50, 100], [44, 88]]);
    g.poly([[38, 30], [32, 4], [48, 24]], c);
    g.poly([[62, 30], [68, 4], [52, 24]], c);
    g.ell(50, 36, 15, 13, c);
    if (!g.back) g.ell(46, 30, 7, 4, hi, 0, true);
    g.eye(43, 38, 4.2, { glow: eyeC });
    g.eye(57, 38, 4.2, { glow: eyeC });
    g.mouth(50, 48, 9, true, '#0e0418');
    g.fang(46, 47, 2.6);
    g.fang(52, 47, 2.6);
    g.ell(50, 66, 5, 5, eyeC);
  }
};

const FAMILY_DRAW: Record<Species['family'], DrawFn> = {
  lizard, turtle, sprout, fox, golem, bird, bug, bunny, psy, shade: shadeFam,
};

const STAGE_SCALE = [0, 0.76, 0.9, 1];

export interface CreatureSprites {
  front: HTMLCanvasElement;
  back: HTMLCanvasElement;
  icon: HTMLCanvasElement;
  white: HTMLCanvasElement;
  dark: HTMLCanvasElement;
}

const cache = new Map<string, CreatureSprites>();
export const SPRITE_SIZE = 80;

function render(s: Species, size: number, back: boolean, fit: boolean): HTMLCanvasElement {
  // supersample then downscale for nicer shapes before pixelizing
  const SS = 4;
  const big = canvas(size * SS, size * SS);
  const bx = big.getContext('2d')!;
  const scale = fit ? 0.92 : STAGE_SCALE[s.stage];
  const k = (size * SS) / 100;
  bx.scale(k, k);
  bx.translate(50, 97);
  bx.scale(scale, scale);
  bx.translate(-50, -97);
  const g = new G(bx, back);
  FAMILY_DRAW[s.family](g, s);
  const out = canvas(size, size);
  const ox = out.getContext('2d', { willReadFrequently: true })!;
  ox.imageSmoothingEnabled = true;
  ox.imageSmoothingQuality = 'high';
  ox.drawImage(big, 0, 0, size, size);
  pixelize(out, { levels: 10 });
  return back ? flipH(out) : out;
}

export function creatureSprites(id: string): CreatureSprites {
  let c = cache.get(id);
  if (c) return c;
  const s = species(id);
  const front = render(s, SPRITE_SIZE, false, false);
  c = {
    front,
    back: render(s, 104, true, false),
    icon: render(s, 32, false, true),
    white: silhouette(front, '#ffffff'),
    dark: silhouette(front, '#1a1430'),
  };
  cache.set(id, c);
  return c;
}
