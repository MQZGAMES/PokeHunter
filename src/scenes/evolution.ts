import { audio } from '../audio';
import type { Game, Scene } from '../game';
import { species } from '../data/species';
import { move } from '../data/moves';
import { displayName, evolve, tryLearn, replaceMove, type Mon } from '../game/monster';
import { markCaught } from '../game/state';
import { creatureSprites } from '../gfx/creatures';
import type { Ctx } from '../gfx/pixel';
import { C, panel, text, wrap } from '../ui/ui';
import { MoveForgetScene } from './menus';

export class EvolutionScene implements Scene {
  opaque = true;
  fullBleed = true;
  from: string;
  to: string;
  mix = 0; // 0 = from, 1 = to
  glow = 0;
  white = 0;
  msg = '';
  cancelled = false;
  canCancel = false;
  sparks: { a: number; r: number; s: number; life: number }[] = [];
  bgPulse = 0;
  private waiting: (() => void) | null = null;

  constructor(
    private g: Game,
    private mon: Mon,
    private done: () => void,
  ) {
    this.from = mon.species;
    this.to = species(mon.species).evolvesTo!;
  }

  private say(t: string): Promise<void> {
    this.msg = t;
    return new Promise((res) => (this.waiting = res));
  }

  update() {
    const inp = this.g.input;
    if (this.canCancel && inp.was('b')) {
      this.cancelled = true;
      this.canCancel = false;
    }
    if (this.waiting && (inp.was('a') || inp.was('b') || inp.anyTap())) {
      const w = this.waiting;
      this.waiting = null;
      audio.sfx('select');
      w();
    }
  }

  tick(dt: number) {
    for (const s of this.sparks) {
      s.life += dt;
      s.r -= dt * 0.05;
      s.a += dt * 0.004;
    }
    this.sparks = this.sparks.filter((s) => s.r > 2);
    this.bgPulse += dt;
  }

  async run() {
    const g = this.g;
    const name = displayName(this.mon);
    audio.music(null);
    await this.say(`O quê? ${name} está evoluindo!`);
    audio.music('evolution');
    this.canCancel = true;
    await g.tween(800, (t) => (this.glow = t));
    // alternate silhouettes, accelerating
    let period = 520;
    for (let i = 0; i < 14 && !this.cancelled; i++) {
      await g.tween(period / 2, (t) => (this.mix = i % 2 === 0 ? t : 1 - t));
      for (let k = 0; k < 6; k++) this.sparks.push({ a: Math.random() * Math.PI * 2, r: 60 + Math.random() * 30, s: 1 + Math.random() * 2, life: 0 });
      period *= 0.84;
    }
    this.canCancel = false;
    if (this.cancelled) {
      await g.tween(400, (t) => {
        this.glow = 1 - t;
        this.mix = 0;
      });
      audio.music(null);
      await this.say(`Hã? ${name} parou de evoluir.`);
      return this.done();
    }
    audio.sfx('evolveFlash');
    await g.tween(500, (t) => (this.white = t));
    const newMoves = evolve(this.mon);
    markCaught(g.state, this.mon.species);
    this.mix = 1;
    await g.tween(700, (t) => {
      this.white = 1 - t;
      this.glow = 1 - t;
    });
    audio.music(null);
    audio.cry(species(this.to).dex, 3);
    for (let k = 0; k < 30; k++) this.sparks.push({ a: Math.random() * Math.PI * 2, r: 30 + Math.random() * 60, s: 1.5 + Math.random() * 2, life: 0 });
    await audio.jingleDuck('evolved', (ms) => g.sleep(ms));
    await this.say(`Parabéns! ${name} evoluiu para ${species(this.to).name}!`);
    for (const m of newMoves) {
      const r = tryLearn(this.mon, m);
      if (r === 'learned') {
        audio.jingle('item');
        await this.say(`${displayName(this.mon)} aprendeu ${move(m).name}!`);
      } else if (r === 'full') {
        await this.say(`${displayName(this.mon)} quer aprender ${move(m).name}, mas já conhece quatro golpes.`);
        const yes = await g.yesNo(`Esquecer um golpe para aprender ${move(m).name}?`);
        if (yes) {
          const slot = await new Promise<number>((res) => g.push(new MoveForgetScene(g, this.mon, m, res)));
          if (slot >= 0) {
            const old = move(this.mon.moves[slot].id).name;
            replaceMove(this.mon, slot, m);
            await this.say(`${displayName(this.mon)} esqueceu ${old} e aprendeu ${move(m).name}!`);
            continue;
          }
        }
        await this.say(`${displayName(this.mon)} não aprendeu ${move(m).name}.`);
      }
    }
    this.done();
  }

  render(x: Ctx) {
    const g = this.g;
    const W = g.W;
    const H = g.H;
    const grd = x.createRadialGradient(W / 2, H * 0.42, 10, W / 2, H * 0.42, Math.max(W, H) * 0.7);
    const p = 0.5 + 0.5 * Math.sin(this.bgPulse / 300);
    grd.addColorStop(0, `rgba(${80 + 60 * this.glow * p},${70 + 40 * this.glow},${160 + 60 * this.glow},1)`);
    grd.addColorStop(1, '#070816');
    x.fillStyle = grd;
    x.fillRect(0, 0, W, H);
    // light rays
    x.save();
    x.translate(W / 2, H * 0.42);
    x.rotate(this.bgPulse / 4000);
    x.globalAlpha = 0.1 + 0.15 * this.glow;
    x.fillStyle = '#fff4c0';
    for (let i = 0; i < 12; i++) {
      x.rotate((Math.PI * 2) / 12);
      x.beginPath();
      x.moveTo(0, 0);
      x.lineTo(-8, -Math.max(W, H));
      x.lineTo(8, -Math.max(W, H));
      x.fill();
    }
    x.restore();
    const a = creatureSprites(this.from);
    const b = creatureSprites(this.to);
    const cx = W / 2;
    const cy = H * 0.42;
    const k = Math.max(1, Math.min(2, Math.floor(((H * 0.55) / 80) * 2) / 2));
    const draw = (img: HTMLCanvasElement, white: HTMLCanvasElement, alpha: number, glow: number) => {
      if (alpha <= 0) return;
      const w = img.width * k;
      const h = img.height * k;
      x.globalAlpha = alpha;
      x.drawImage(img, cx - w / 2, cy - h * 0.6, w, h);
      if (glow > 0) {
        x.globalAlpha = alpha * glow;
        x.drawImage(white, cx - w / 2, cy - h * 0.6, w, h);
      }
      x.globalAlpha = 1;
    };
    draw(a.front, a.white, 1 - this.mix, this.glow);
    draw(b.front, b.white, this.mix, this.glow);
    for (const s of this.sparks) {
      x.fillStyle = '#fff4b0';
      x.globalAlpha = Math.min(1, s.r / 30);
      x.fillRect(cx + Math.cos(s.a) * s.r * 1.6, cy - 40 + Math.sin(s.a) * s.r, s.s, s.s);
    }
    x.globalAlpha = 1;
    if (this.white > 0) {
      x.fillStyle = `rgba(255,255,255,${this.white})`;
      x.fillRect(0, 0, W, H);
    }
    if (this.msg) {
      const w = Math.min(W - 8, 380);
      const h = 40;
      const X = (W - w) / 2;
      const Y = H - h - 6 - this.g.safe.b;
      panel(x, X, Y, w, h, { r: 6 });
      wrap(x, this.msg, w - 18, 9).slice(0, 2).forEach((l, i) => text(x, l, X + 9, Y + 8 + i * 12, { size: 9 }));
      if (this.canCancel) text(x, 'B / Esc: interromper', X + w - 8, Y - 12, { size: 7, align: 'right', color: C.muted });
    }
  }
}
