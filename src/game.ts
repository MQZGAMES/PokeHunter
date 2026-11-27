import { Clock, Input, Screen } from './engine';
import { audio } from './audio';
import type { Ctx } from './gfx/pixel';
import { newGame, save, type GameState } from './game/state';
import { C, panel, text, wrap, button, measure } from './ui/ui';

export interface Scene {
  opaque: boolean;
  update(dt: number): void;
  render(x: Ctx): void;
  /** runs every frame even when not on top */
  tick?(dt: number): void;
  /** full-bleed scenes draw edge to edge and place their own UI inside g.safe;
   *  other scenes are drawn translated into the safe area automatically */
  fullBleed?: boolean;
  onTop?(): void;
}

export class Game {
  screen = new Screen();
  input = new Input(this.screen);
  clock = new Clock();
  scenes: Scene[] = [];
  state: GameState = newGame();
  fadeAlpha = 0;
  fadeColor = '#000';
  toastMsg: { text: string; until: number } | null = null;
  time = 0;
  private last = 0;
  private inset = false;

  get safe() {
    return this.screen.safe;
  }
  /** width/height of the current drawing space (safe area for normal scenes) */
  get W() {
    return this.inset ? this.safeW : this.screen.W;
  }
  get H() {
    return this.inset ? this.safeH : this.screen.H;
  }
  get safeW() {
    return this.screen.W - this.screen.safe.l - this.screen.safe.r;
  }
  get safeH() {
    return this.screen.H - this.screen.safe.t - this.screen.safe.b;
  }
  /** fills the whole physical screen, even from inside a safe-area scene */
  fillScreen(x: Ctx, style: string | CanvasGradient | CanvasPattern) {
    x.fillStyle = style;
    x.fillRect(-this.screen.safe.l - 2, -this.screen.safe.t - 2, this.screen.W + 4, this.screen.H + 4);
  }
  get top(): Scene | undefined {
    return this.scenes[this.scenes.length - 1];
  }

  push(s: Scene) {
    this.scenes.push(s);
    this.input.clearAll();
  }
  pop(s?: Scene) {
    if (s) {
      const i = this.scenes.lastIndexOf(s);
      if (i >= 0) this.scenes.splice(i, 1);
    } else this.scenes.pop();
    this.input.clearAll();
    this.top?.onTop?.();
  }
  sleep(ms: number) {
    return this.clock.sleep(ms);
  }
  tween(ms: number, fn: (t: number) => void) {
    return this.clock.tween(ms, fn);
  }

  start() {
    this.input.onAnyInput = () => audio.unlock();
    const loop = (t: number) => {
      const dt = Math.min(50, this.last ? t - this.last : 16);
      this.last = t;
      this.frame(dt);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state.party.length) this.autosave();
    });
  }

  private frame(dt: number) {
    this.time += dt;
    this.input.frame();
    this.clock.tick(dt);
    for (const s of this.scenes) s.tick?.(dt);
    const top = this.top;
    if (top) {
      const sf = this.screen.safe;
      const inset = !top.fullBleed;
      this.inset = inset;
      this.input.ox = inset ? sf.l : 0;
      this.input.oy = inset ? sf.t : 0;
      try {
        top.update(dt);
      } finally {
        this.inset = false;
        this.input.ox = 0;
        this.input.oy = 0;
      }
    }
    const x = this.screen.ctx;
    const S = this.screen.S;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.fillStyle = '#0b0e1c';
    x.fillRect(0, 0, this.screen.canvas.width, this.screen.canvas.height);
    x.setTransform(S, 0, 0, S, 0, 0);
    x.imageSmoothingEnabled = false;
    let start = 0;
    for (let i = this.scenes.length - 1; i >= 0; i--)
      if (this.scenes[i].opaque) {
        start = i;
        break;
      }
    const sf = this.screen.safe;
    for (let i = start; i < this.scenes.length; i++) {
      const sc = this.scenes[i];
      x.save();
      if (!sc.fullBleed) {
        x.translate(sf.l, sf.t);
        this.inset = true;
      }
      try {
        sc.render(x);
      } finally {
        this.inset = false;
        x.restore();
      }
    }
    if (this.toastMsg && this.toastMsg.until > this.time) {
      const w = measure(x, this.toastMsg.text, 8) + 16;
      panel(x, (this.W - w) / 2, sf.t + 26, w, 17, { r: 8 });
      text(x, this.toastMsg.text, this.W / 2, sf.t + 29.5, { size: 8, align: 'center' });
    }
    if (this.fadeAlpha > 0) {
      x.globalAlpha = this.fadeAlpha;
      x.fillStyle = this.fadeColor;
      x.fillRect(0, 0, this.W, this.H);
      x.globalAlpha = 1;
    }
  }

  toast(t: string, ms = 1600) {
    this.toastMsg = { text: t, until: this.time + ms };
  }

  async fade(to: number, ms = 260, color = '#000') {
    this.fadeColor = color;
    const from = this.fadeAlpha;
    await this.tween(ms, (t) => (this.fadeAlpha = from + (to - from) * t));
  }

  autosave() {
    try {
      save(this.state);
    } catch {
      /* storage full or blocked */
    }
  }

  // ---------- Dialog helpers ----------
  say(msg: string, opts: { auto?: number; keep?: boolean } = {}): Promise<void> {
    return new Promise((resolve) => {
      const d = new DialogScene(this, msg, opts.auto, () => {
        this.pop(d);
        resolve();
      });
      this.push(d);
    });
  }

  ask(msg: string, options: string[], cancel = -1): Promise<number> {
    return new Promise((resolve) => {
      const d = new DialogScene(this, msg, undefined, () => {}, true);
      this.push(d);
      const c = new ChoiceScene(this, options, cancel, (i) => {
        this.pop(c);
        this.pop(d);
        resolve(i);
      });
      d.onTyped = () => {
        if (!this.scenes.includes(c)) this.push(c);
      };
    });
  }

  async yesNo(msg: string): Promise<boolean> {
    return (await this.ask(msg, ['Sim', 'Não'], 1)) === 0;
  }
}

/** Dialog box rect, in safe-area coordinates. */
export function dialogRect(g: Game): [number, number, number, number] {
  const w = Math.min(g.safeW - 8, 380);
  const h = g.screen.portrait ? 52 : 46;
  return [(g.safeW - w) / 2, g.safeH - h - 4, w, h];
}

export class DialogScene implements Scene {
  opaque = false;
  private pages: string[][] = [];
  private page = 0;
  private shown = 0;
  private t = 0;
  onTyped: (() => void) | null = null;
  private typedFired = false;
  constructor(
    private g: Game,
    private msg: string,
    private auto: number | undefined,
    private done: () => void,
    private holdLast = false,
  ) {
    this.layout();
  }
  private layout() {
    const [, , w] = dialogRect(this.g);
    const lines = wrap(this.g.screen.ctx, this.msg, w - 18, 9);
    const per = this.g.screen.portrait ? 3 : 2;
    this.pages = [];
    for (let i = 0; i < lines.length; i += per) this.pages.push(lines.slice(i, i + per));
    if (!this.pages.length) this.pages.push(['']);
  }
  get pageText() {
    return this.pages[this.page].join('\n');
  }
  update(dt: number) {
    const inp = this.g.input;
    const full = this.pageText.length;
    this.t += dt;
    const speed = inp.isHeld('a') || inp.isHeld('b') ? 3 : 1;
    this.shown = Math.min(full, this.shown + dt * 0.06 * speed);
    const typed = this.shown >= full;
    const isLast = this.page === this.pages.length - 1;
    if (typed && isLast && this.holdLast) {
      if (!this.typedFired) {
        this.typedFired = true;
        this.onTyped?.();
      }
      return;
    }
    const advance = inp.was('a') || inp.was('b') || inp.anyTap();
    if (advance) {
      if (!typed) this.shown = full;
      else this.next();
      return;
    }
    if (typed && this.auto !== undefined) {
      this.t += 0;
      if (this.autoT === undefined) this.autoT = this.g.time;
      if (this.g.time - this.autoT > this.auto) this.next();
    }
  }
  private autoT: number | undefined;
  private next() {
    audio.sfx('select');
    this.autoT = undefined;
    if (this.page < this.pages.length - 1) {
      this.page++;
      this.shown = 0;
    } else this.done();
  }
  render(x: Ctx) {
    const [X, Y, w, h] = dialogRect(this.g);
    panel(x, X, Y, w, h, { r: 6 });
    const txt = this.pageText.slice(0, Math.floor(this.shown));
    const lines = txt.split('\n');
    lines.forEach((l, i) => text(x, l, X + 9, Y + 7 + i * 12, { size: 9 }));
    if (this.shown >= this.pageText.length && !(this.holdLast && this.page === this.pages.length - 1) && this.auto === undefined) {
      const bob = Math.sin(this.g.time / 150) * 1.2;
      x.fillStyle = C.accent;
      x.beginPath();
      x.moveTo(X + w - 12, Y + h - 10 + bob);
      x.lineTo(X + w - 6, Y + h - 10 + bob);
      x.lineTo(X + w - 9, Y + h - 6 + bob);
      x.fill();
    }
  }
}

export class ChoiceScene implements Scene {
  opaque = false;
  sel = 0;
  rects: [number, number, number, number][] = [];
  constructor(
    private g: Game,
    private options: string[],
    private cancel: number,
    private done: (i: number) => void,
  ) {}
  update() {
    const inp = this.g.input;
    if (inp.was('up')) {
      this.sel = (this.sel + this.options.length - 1) % this.options.length;
      audio.sfx('select');
    }
    if (inp.was('down')) {
      this.sel = (this.sel + 1) % this.options.length;
      audio.sfx('select');
    }
    for (let i = 0; i < this.rects.length; i++) {
      const r = this.rects[i];
      if (inp.tapIn(r[0], r[1], r[2], r[3])) {
        audio.sfx('confirm');
        return this.done(i);
      }
    }
    if (inp.was('a')) {
      audio.sfx('confirm');
      return this.done(this.sel);
    }
    if (inp.was('b') && this.cancel >= 0) {
      audio.sfx('back');
      return this.done(this.cancel);
    }
  }
  render(x: Ctx) {
    const [dx, dy, dw] = dialogRect(this.g);
    const bw = Math.max(70, ...this.options.map((o) => measure(x, o, 9, 700) + 26));
    const bh = 18;
    const h = this.options.length * (bh + 3) + 5;
    const X = dx + dw - bw - 4;
    const Y = dy - h - 2;
    panel(x, X - 4, Y, bw + 8, h, { r: 6 });
    this.rects = [];
    this.options.forEach((o, i) => {
      const r: [number, number, number, number] = [X, Y + 4 + i * (bh + 3), bw, bh];
      this.rects.push(r);
      button(x, r[0], r[1], r[2], r[3], o, { selected: i === this.sel, color: i === this.sel ? '#4a5ac8' : '#2e3a7a' });
    });
  }
}
