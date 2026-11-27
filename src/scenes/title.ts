import { audio } from '../audio';
import type { Game, Scene } from '../game';
import type { Ctx } from '../gfx/pixel';
import { creatureSprites } from '../gfx/creatures';
import { load, newGame } from '../game/state';
import { C, button, text, font } from '../ui/ui';
import { Overworld } from './overworld';

export class TitleScene implements Scene {
  opaque = true;
  fullBleed = true;
  t = 0;
  sel = 0;
  rects: [number, number, number, number][] = [];
  started = false;
  hasSave = !!load();
  stars = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random() * 0.6, s: Math.random() }));
  constructor(private g: Game) {}

  tick(dt: number) {
    this.t += dt;
  }

  update() {
    const inp = this.g.input;
    const opts = this.options();
    if (!this.started) {
      if (inp.was('a') || inp.was('start') || inp.anyTap()) {
        this.started = true;
        audio.unlock();
        audio.music('title');
        audio.sfx('confirm');
      }
      return;
    }
    if (inp.was('up') || inp.was('down')) {
      this.sel = (this.sel + 1) % opts.length;
      audio.sfx('select');
    }
    let pick = -1;
    this.rects.forEach((r, i) => {
      if (inp.tapIn(...r)) pick = i;
    });
    if (inp.was('a')) pick = this.sel;
    if (pick >= 0) {
      audio.sfx('confirm');
      this.choose(opts[pick].id);
    }
  }

  options() {
    return this.hasSave ? [{ id: 'continue', label: 'Continuar' }, { id: 'new', label: 'Novo jogo' }] : [{ id: 'new', label: 'Novo jogo' }];
  }

  private async choose(id: string) {
    const g = this.g;
    if (id === 'new' && this.hasSave) {
      if (!(await g.yesNo('Começar um novo jogo? O progresso salvo será substituído quando você salvar.'))) return;
    }
    g.state = id === 'continue' ? load()! : newGame();
    audio.setVolume(g.state.volume);
    await g.fade(1, 500);
    g.pop(this);
    const ow = new Overworld(g);
    g.push(ow);
    ow.load(g.state.map, g.state.x, g.state.y, g.state.dir);
    if (id === 'new') {
      await g.fade(0, 600);
      ow.busy = true;
      await g.say('Bem-vindo a Vila Aurora! Aqui, pessoas e criaturas vivem lado a lado.');
      await g.say('Hoje é o grande dia: você vai receber sua primeira criatura e começar sua jornada como caçador!');
      await g.say('Dica: toque e arraste em qualquer lugar da tela para andar. Toque rápido para conversar. No PC, use as setas e Z.');
      ow.busy = false;
      ow.showBanner();
    } else {
      ow.showBanner();
      await g.fade(0, 500);
    }
  }

  render(x: Ctx) {
    const g = this.g;
    const W = g.W;
    const H = g.H;
    const t = this.t;
    const sky = x.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#1a1650');
    sky.addColorStop(0.55, '#5a3a8a');
    sky.addColorStop(1, '#ff9a6a');
    x.fillStyle = sky;
    x.fillRect(0, 0, W, H);
    for (const s of this.stars) {
      x.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t / 900 + s.s * 10));
      x.fillStyle = '#ffffff';
      x.fillRect(s.x * W, s.y * H, s.s > 0.8 ? 1.5 : 1, s.s > 0.8 ? 1.5 : 1);
    }
    x.globalAlpha = 1;
    // sun
    const sg = x.createRadialGradient(W / 2, H * 0.78, 0, W / 2, H * 0.78, H * 0.5);
    sg.addColorStop(0, 'rgba(255,220,150,0.9)');
    sg.addColorStop(1, 'rgba(255,220,150,0)');
    x.fillStyle = sg;
    x.fillRect(0, 0, W, H);
    // parallax hills
    const hill = (base: number, amp: number, col: string, speed: number, f: number) => {
      x.fillStyle = col;
      x.beginPath();
      x.moveTo(0, H);
      for (let i = 0; i <= W + 4; i += 4) x.lineTo(i, base - Math.sin((i + t * speed) * f) * amp - Math.sin((i + t * speed) * f * 2.3) * amp * 0.4);
      x.lineTo(W, H);
      x.fill();
    };
    hill(H * 0.72, 10, '#3a2a6a', 0.004, 0.02);
    hill(H * 0.8, 8, '#2a2a5a', 0.008, 0.03);
    hill(H * 0.9, 6, '#1a1a3e', 0.015, 0.025);
    // starters
    const ids = ['brasito', 'gotim', 'brotinho'];
    const n = ids.length;
    const spacing = Math.min(84, W / 3.2);
    ids.forEach((id, i) => {
      const img = creatureSprites(id).front;
      const bob = Math.sin(t / 300 + i * 1.7) * 3;
      const cx = W / 2 + (i - (n - 1) / 2) * spacing;
      x.fillStyle = 'rgba(0,0,0,0.25)';
      x.beginPath();
      x.ellipse(cx, H * 0.86, 20, 4, 0, 0, Math.PI * 2);
      x.fill();
      x.drawImage(img, Math.round(cx - 40), Math.round(H * 0.86 - 78 + bob));
    });
    // logo
    const ly = Math.max(H * 0.14, this.g.safe.t + 14) + Math.sin(t / 700) * 2;
    const size = Math.min(40, W / 7);
    x.font = font(size, 900);
    x.textAlign = 'center';
    x.textBaseline = 'top';
    x.lineJoin = 'round';
    x.strokeStyle = '#1a1030';
    x.lineWidth = 6;
    x.strokeText('PokeHunter', W / 2, ly);
    const lg = x.createLinearGradient(0, ly, 0, ly + size);
    lg.addColorStop(0, '#fff6a0');
    lg.addColorStop(0.5, '#ffc83a');
    lg.addColorStop(1, '#ff7a2a');
    x.fillStyle = lg;
    x.fillText('PokeHunter', W / 2, ly);
    text(x, 'CAPTURE · TREINE · EVOLUA', W / 2, ly + size + 4, { size: 8, align: 'center', color: '#ffe8c0', weight: 700 });
    if (!this.started) {
      const a = 0.5 + 0.5 * Math.sin(t / 300);
      x.globalAlpha = a;
      text(x, 'Toque ou pressione Enter para começar', W / 2, H * 0.55, { size: 9, align: 'center', weight: 700 });
      x.globalAlpha = 1;
    } else {
      const opts = this.options();
      const bw = 120;
      this.rects = opts.map((o, i) => {
        const r: [number, number, number, number] = [(W - bw) / 2, H * 0.44 + i * 26, bw, 22];
        button(x, ...r, o.label, { selected: i === this.sel, color: i === this.sel ? '#c8502a' : '#3a2a6a' });
        return r;
      });
    }
    text(x, '© MQZGAMES · v1.0', W / 2, H - 12 - this.g.safe.b, { size: 7, align: 'center', color: C.muted });
  }
}
