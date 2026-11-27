// Core: canvas scaling, input (keyboard, gamepad, floating touch joystick), task scheduler.

export type Dir = 'up' | 'down' | 'left' | 'right';
export type Button = 'a' | 'b' | 'start';

export interface Tap {
  x: number;
  y: number;
  consumed: boolean;
}

export class Screen {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  S = 4;
  W = 320;
  H = 200;
  /** safe-area insets in logical px (notch, status bar, gesture bar) */
  safe = { t: 0, r: 0, b: 0, l: 0 };
  private probe: HTMLDivElement;
  constructor() {
    this.probe = document.createElement('div');
    this.probe.style.cssText =
      'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
      'padding-top:env(safe-area-inset-top);padding-right:env(safe-area-inset-right);' +
      'padding-bottom:env(safe-area-inset-bottom);padding-left:env(safe-area-inset-left);';
    document.body.appendChild(this.probe);
    this.canvas = document.getElementById('game') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d', { alpha: false })!;
    this.resize();
    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());
  }
  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const vw = window.visualViewport?.width ?? window.innerWidth;
    const vh = window.visualViewport?.height ?? window.innerHeight;
    const cw = Math.round(vw * dpr);
    const ch = Math.round(vh * dpr);
    this.canvas.width = cw;
    this.canvas.height = ch;
    this.canvas.style.width = vw + 'px';
    this.canvas.style.height = vh + 'px';
    const short = Math.min(cw, ch);
    const target = cw < ch ? 184 : 232;
    this.S = Math.max(1, Math.round(short / target));
    this.W = Math.ceil(cw / this.S);
    this.H = Math.ceil(ch / this.S);
    this.ctx.imageSmoothingEnabled = false;
    // Safe area: device insets, plus minimum margins on touch screens so nothing
    // sits under the clock/battery bar or the home-gesture bar.
    const cs = getComputedStyle(this.probe);
    const env = (k: string) => parseFloat(cs.getPropertyValue(k)) || 0;
    const touch = (window.matchMedia?.('(pointer: coarse)').matches ?? false) || navigator.maxTouchPoints > 0;
    const port = vh > vw;
    const css = {
      t: Math.max(env('padding-top'), touch ? (port ? 34 : 10) : 0),
      r: Math.max(env('padding-right'), touch && !port ? 12 : 0),
      b: Math.max(env('padding-bottom'), touch ? (port ? 16 : 8) : 0),
      l: Math.max(env('padding-left'), touch && !port ? 12 : 0),
    };
    const k = dpr / this.S;
    this.safe = { t: Math.ceil(css.t * k), r: Math.ceil(css.r * k), b: Math.ceil(css.b * k), l: Math.ceil(css.l * k) };
  }
  get portrait() {
    return this.H > this.W;
  }
}

const KEYMAP: Record<string, Dir | Button | 'run'> = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  KeyZ: 'a', Space: 'a', KeyJ: 'a', Enter: 'a', NumpadEnter: 'a',
  KeyX: 'b', Escape: 'b', Backspace: 'b', KeyK: 'b',
  KeyM: 'start', Tab: 'start', KeyP: 'start',
  ShiftLeft: 'run', ShiftRight: 'run',
};

export class Input {
  held = new Set<string>();
  private pressedQ = new Set<string>();
  pressed = new Set<string>();
  taps: Tap[] = [];
  private tapQ: Tap[] = [];
  /** joystick state in logical px */
  joy: { active: boolean; ox: number; oy: number; x: number; y: number; id: number; start: number; moved: boolean } = {
    active: false, ox: 0, oy: 0, x: 0, y: 0, id: -1, start: 0, moved: false,
  };
  lastDevice: 'touch' | 'keys' | 'pad' = 'keys';
  private padPrev: boolean[] = [];
  pointerX = -1;
  pointerY = -1;
  /** offset subtracted from taps (scenes rendered inside the safe area) */
  ox = 0;
  oy = 0;
  onAnyInput: (() => void) | null = null;
  constructor(private screen: Screen) {
    window.addEventListener('keydown', (e) => {
      const k = KEYMAP[e.code];
      this.onAnyInput?.();
      if (!k) return;
      e.preventDefault();
      this.lastDevice = 'keys';
      if (!this.held.has(k)) this.pressedQ.add(k);
      this.held.add(k);
    });
    window.addEventListener('keyup', (e) => {
      const k = KEYMAP[e.code];
      if (k) this.held.delete(k);
    });
    window.addEventListener('blur', () => this.held.clear());
    const c = screen.canvas;
    c.addEventListener('pointerdown', (e) => this.down(e));
    c.addEventListener('pointermove', (e) => this.move(e));
    c.addEventListener('pointerup', (e) => this.up(e));
    c.addEventListener('pointercancel', (e) => this.up(e, true));
    c.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  private toLogical(e: PointerEvent) {
    const r = this.screen.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * (this.screen.canvas.width / this.screen.S),
      y: ((e.clientY - r.top) / r.height) * (this.screen.canvas.height / this.screen.S),
    };
  }
  private down(e: PointerEvent) {
    e.preventDefault();
    this.onAnyInput?.();
    this.lastDevice = e.pointerType === 'mouse' ? 'keys' : 'touch';
    const p = this.toLogical(e);
    this.pointerX = p.x;
    this.pointerY = p.y;
    if (this.joy.active) return;
    try {
      this.screen.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    this.joy = { active: true, ox: p.x, oy: p.y, x: p.x, y: p.y, id: e.pointerId, start: performance.now(), moved: false };
  }
  private move(e: PointerEvent) {
    const p = this.toLogical(e);
    this.pointerX = p.x;
    this.pointerY = p.y;
    if (!this.joy.active || e.pointerId !== this.joy.id) return;
    this.joy.x = p.x;
    this.joy.y = p.y;
    const dx = p.x - this.joy.ox;
    const dy = p.y - this.joy.oy;
    if (Math.hypot(dx, dy) > 7) this.joy.moved = true;
    // floating origin: keep the knob within radius
    const R = 26;
    const d = Math.hypot(dx, dy);
    if (d > R) {
      this.joy.ox = p.x - (dx / d) * R;
      this.joy.oy = p.y - (dy / d) * R;
    }
  }
  private up(e: PointerEvent, cancel = false) {
    if (!this.joy.active || e.pointerId !== this.joy.id) return;
    const p = this.toLogical(e);
    const dt = performance.now() - this.joy.start;
    if (!cancel && !this.joy.moved && dt < 450) this.tapQ.push({ x: p.x, y: p.y, consumed: false });
    this.joy.active = false;
  }
  /** Joystick direction when dragging, else null. */
  joyDir(): { dir: Dir; mag: number } | null {
    if (!this.joy.active || !this.joy.moved) return null;
    const dx = this.joy.x - this.joy.ox;
    const dy = this.joy.y - this.joy.oy;
    const d = Math.hypot(dx, dy);
    if (d < 6) return null;
    const dir: Dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
    return { dir, mag: Math.min(1, d / 26) };
  }
  private pollPad() {
    const pads = navigator.getGamepads?.() ?? [];
    const gp = Array.from(pads).find((p) => p && p.connected);
    if (!gp) return;
    const b = (i: number) => !!gp.buttons[i]?.pressed;
    const ax = gp.axes[0] ?? 0;
    const ay = gp.axes[1] ?? 0;
    const state: [string, boolean][] = [
      ['up', b(12) || ay < -0.5],
      ['down', b(13) || ay > 0.5],
      ['left', b(14) || ax < -0.5],
      ['right', b(15) || ax > 0.5],
      ['a', b(0)],
      ['b', b(1)],
      ['start', b(9) || b(3)],
      ['run', b(2) || b(7)],
    ];
    state.forEach(([k, v], i) => {
      const was = this.padPrev[i] ?? false;
      if (v && !was) {
        this.pressedQ.add(k);
        this.lastDevice = 'pad';
        this.onAnyInput?.();
      }
      if (v) this.held.add('pad:' + k);
      else this.held.delete('pad:' + k);
      this.padPrev[i] = v;
    });
  }
  /** Call once per frame before update. */
  frame() {
    this.pollPad();
    this.pressed = this.pressedQ;
    this.pressedQ = new Set();
    this.taps = this.tapQ;
    this.tapQ = [];
  }
  isHeld(k: string) {
    return this.held.has(k) || this.held.has('pad:' + k);
  }
  heldDir(): Dir | null {
    for (const d of ['up', 'down', 'left', 'right'] as Dir[]) if (this.isHeld(d)) return d;
    return null;
  }
  was(k: string) {
    return this.pressed.has(k);
  }
  consume(k: string) {
    this.pressed.delete(k);
  }
  /** First unconsumed tap inside rect */
  tapIn(x: number, y: number, w: number, h: number): boolean {
    for (const t of this.taps) {
      const tx = t.x - this.ox;
      const ty = t.y - this.oy;
      if (!t.consumed && tx >= x && tx < x + w && ty >= y && ty < y + h) {
        t.consumed = true;
        return true;
      }
    }
    return false;
  }
  anyTap(): boolean {
    for (const t of this.taps)
      if (!t.consumed) {
        t.consumed = true;
        return true;
      }
    return false;
  }
  clearAll() {
    this.pressed.clear();
    for (const t of this.taps) t.consumed = true;
  }
}

// --- Frame-synced task scheduler (await-able) ---
type Waiter = { until: number; resolve: () => void };
export class Clock {
  now = 0;
  private waiters: Waiter[] = [];
  tick(dt: number) {
    this.now += dt;
    const ready = this.waiters.filter((w) => w.until <= this.now);
    this.waiters = this.waiters.filter((w) => w.until > this.now);
    for (const w of ready) w.resolve();
  }
  sleep(ms: number): Promise<void> {
    return new Promise((resolve) => this.waiters.push({ until: this.now + ms, resolve }));
  }
  /** Calls fn(t) each frame with t from 0 to 1 over ms. */
  async tween(ms: number, fn: (t: number) => void): Promise<void> {
    const start = this.now;
    fn(0);
    while (this.now - start < ms) {
      await this.sleep(0);
      fn(Math.min(1, (this.now - start) / ms));
    }
    fn(1);
  }
}

export const ease = {
  outCubic: (t: number) => 1 - (1 - t) ** 3,
  inCubic: (t: number) => t ** 3,
  inOut: (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  outBack: (t: number) => {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
  },
};
