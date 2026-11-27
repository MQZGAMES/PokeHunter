import { TYPE_INFO, type ElementType } from '../data/types';
import { STATUS_INFO, type StatusId } from '../data/moves';
import { roundRect, type Ctx } from '../gfx/pixel';

export const FONT_FAMILY = "'Nunito', 'Segoe UI', system-ui, sans-serif";
/** Nunito: 500 -> 700 (body), 700 -> 800 (bold), 900 stays */
export const font = (size: number, weight = 500) => `${weight >= 900 ? 900 : weight >= 700 ? 800 : 700} ${size}px ${FONT_FAMILY}`;

export const C = {
  panel: 'rgba(14,18,40,0.94)',
  panel2: 'rgba(28,34,72,0.96)',
  border: '#7f93ff',
  borderSoft: 'rgba(160,176,255,0.35)',
  text: '#f4f5ff',
  muted: '#a8b0d8',
  accent: '#ffd23a',
  sel: 'rgba(255,210,58,0.18)',
  good: '#5ee07a',
  bad: '#ff5a6a',
};

export interface TextOpts {
  size?: number;
  color?: string;
  align?: CanvasTextAlign;
  weight?: number;
  shadow?: string | false;
  maxW?: number;
}

export function text(x: Ctx, s: string, X: number, Y: number, o: TextOpts = {}) {
  x.font = font(o.size ?? 9, o.weight ?? 500);
  x.textAlign = o.align ?? 'left';
  x.textBaseline = 'top';
  if (o.shadow !== false) {
    x.fillStyle = o.shadow ?? 'rgba(0,0,0,0.55)';
    x.fillText(s, X + 0.6, Y + 0.6, o.maxW);
  }
  x.fillStyle = o.color ?? C.text;
  x.fillText(s, X, Y, o.maxW);
}

export function measure(x: Ctx, s: string, size = 9, weight = 500): number {
  x.font = font(size, weight);
  return x.measureText(s).width;
}

export function wrap(x: Ctx, s: string, maxW: number, size = 9): string[] {
  x.font = font(size);
  const out: string[] = [];
  for (const para of s.split('\n')) {
    const words = para.split(' ');
    let line = '';
    for (const w of words) {
      const t = line ? line + ' ' + w : w;
      if (x.measureText(t).width > maxW && line) {
        out.push(line);
        line = w;
      } else line = t;
    }
    out.push(line);
  }
  return out;
}

export function panel(x: Ctx, X: number, Y: number, w: number, h: number, opts: { r?: number; fill?: string; border?: string; glow?: boolean } = {}) {
  const r = opts.r ?? 5;
  x.save();
  if (opts.glow !== false) {
    x.shadowColor = 'rgba(0,0,0,0.45)';
    x.shadowBlur = 6;
    x.shadowOffsetY = 2;
  }
  roundRect(x, X, Y, w, h, r);
  const g = x.createLinearGradient(X, Y, X, Y + h);
  g.addColorStop(0, opts.fill ?? 'rgba(30,38,80,0.96)');
  g.addColorStop(1, opts.fill ?? 'rgba(12,16,36,0.96)');
  x.fillStyle = g;
  x.fill();
  x.restore();
  x.save();
  roundRect(x, X + 0.5, Y + 0.5, w - 1, h - 1, r);
  x.strokeStyle = opts.border ?? C.border;
  x.lineWidth = 1;
  x.stroke();
  roundRect(x, X + 1.5, Y + 1.5, w - 3, h - 3, Math.max(1, r - 1));
  x.strokeStyle = 'rgba(255,255,255,0.08)';
  x.stroke();
  x.restore();
}

export function bar(x: Ctx, X: number, Y: number, w: number, h: number, frac: number, color: string, bg = 'rgba(0,0,0,0.5)') {
  frac = Math.max(0, Math.min(1, frac));
  roundRect(x, X, Y, w, h, h / 2);
  x.fillStyle = bg;
  x.fill();
  if (frac > 0) {
    x.save();
    roundRect(x, X, Y, w, h, h / 2);
    x.clip();
    const g = x.createLinearGradient(0, Y, 0, Y + h);
    g.addColorStop(0, lighten(color));
    g.addColorStop(1, color);
    x.fillStyle = g;
    x.fillRect(X, Y, w * frac, h);
    x.fillStyle = 'rgba(255,255,255,0.35)';
    x.fillRect(X, Y, w * frac, Math.max(0.6, h * 0.3));
    x.restore();
  }
}

function lighten(c: string) {
  return c === '#5ee07a' ? '#a8ffb8' : c === '#ffc83a' ? '#ffe89a' : c === '#ff5a5a' ? '#ffa0a0' : c === '#4ac0ff' ? '#a8e4ff' : c;
}

export function hpColor(frac: number) {
  return frac > 0.5 ? '#5ee07a' : frac > 0.2 ? '#ffc83a' : '#ff5a5a';
}

export function hpBar(x: Ctx, X: number, Y: number, w: number, hp: number, max: number) {
  text(x, 'HP', X - 12, Y - 2.5, { size: 7, color: C.accent, weight: 700 });
  bar(x, X, Y, w, 3.5, hp / max, hpColor(hp / max));
}

export function typeBadge(x: Ctx, t: ElementType, X: number, Y: number, w = 34) {
  const info = TYPE_INFO[t];
  roundRect(x, X, Y, w, 9, 3);
  const g = x.createLinearGradient(0, Y, 0, Y + 9);
  g.addColorStop(0, info.color);
  g.addColorStop(1, info.dark);
  x.fillStyle = g;
  x.fill();
  text(x, info.name.toUpperCase(), X + w / 2, Y + 1.2, { size: 6, align: 'center', weight: 700, shadow: 'rgba(0,0,0,0.5)' });
}

export function statusBadge(x: Ctx, s: StatusId | null, X: number, Y: number, fainted = false) {
  if (!s && !fainted) return;
  const info = fainted ? { short: 'DSM', color: '#6a6a7a' } : STATUS_INFO[s!];
  roundRect(x, X, Y, 18, 8, 2);
  x.fillStyle = info.color;
  x.fill();
  text(x, info.short, X + 9, Y + 0.8, { size: 6, align: 'center', weight: 700 });
}

export function button(x: Ctx, X: number, Y: number, w: number, h: number, label: string, opts: { selected?: boolean; color?: string; size?: number; sub?: string; disabled?: boolean } = {}) {
  const base = opts.color ?? '#3a4a9a';
  x.save();
  roundRect(x, X, Y, w, h, 4);
  const g = x.createLinearGradient(0, Y, 0, Y + h);
  g.addColorStop(0, opts.disabled ? '#3a3a48' : base);
  g.addColorStop(1, opts.disabled ? '#24242e' : shadeHex(base));
  x.fillStyle = g;
  x.fill();
  x.strokeStyle = opts.selected ? C.accent : 'rgba(255,255,255,0.25)';
  x.lineWidth = opts.selected ? 1.5 : 1;
  x.stroke();
  if (opts.selected) {
    x.shadowColor = C.accent;
    x.shadowBlur = 6;
    x.stroke();
  }
  x.restore();
  const size = opts.size ?? 9;
  const ty = opts.sub ? Y + h / 2 - size + 1 : Y + h / 2 - size / 2 - 0.5;
  text(x, label, X + w / 2, ty, { size, align: 'center', weight: 700, color: opts.disabled ? '#8a8a9a' : C.text });
  if (opts.sub) text(x, opts.sub, X + w / 2, ty + size + 1, { size: 7, align: 'center', color: opts.disabled ? '#7a7a8a' : '#dfe4ff' });
}

function shadeHex(c: string) {
  const n = parseInt(c.slice(1), 16);
  const r = Math.floor(((n >> 16) & 255) * 0.6);
  const g = Math.floor(((n >> 8) & 255) * 0.6);
  const b = Math.floor((n & 255) * 0.6);
  return `rgb(${r},${g},${b})`;
}

export function money(n: number) {
  return '$' + n.toLocaleString('pt-BR');
}

/** Draws a close (back) button at top-right; returns its rect. */
export function backButton(x: Ctx, W: number, label = 'Voltar'): [number, number, number, number] {
  const w = Math.max(42, measure(x, label, 8, 700) + 16);
  const r: [number, number, number, number] = [W - w - 4, 4, w, 15];
  button(x, r[0], r[1], r[2], r[3], '‹ ' + label, { color: '#5a3a6a', size: 8 });
  return r;
}
