import { audio } from '../audio';
import type { Game, Scene } from '../game';
import type { Input } from '../engine';
import type { Ctx } from '../gfx/pixel';
import { creatureSprites } from '../gfx/creatures';
import { itemIcon } from '../gfx/tiles';
import { species, DEX_ORDER, STARTERS } from '../data/species';
import { move, STATUS_INFO } from '../data/moves';
import { ITEMS, ITEM_ORDER, SHOP_STOCK, item } from '../data/items';
import { TYPE_INFO } from '../data/types';
import { applyItem, calcStats, displayName, maxHp, xpToNext, type Mon } from '../game/monster';
import { buy, sell, save, swapParty, depositMon, withdrawMon, useBagItem, SAVE_KEY, PARTY_MAX } from '../game/state';
import { C, bar, backButton, button, hpColor, money, panel, statusBadge, text, typeBadge, wrap } from '../ui/ui';

type Rect = [number, number, number, number];

function bgScreen(x: Ctx, g: Game, title: string, accent = '#2a3a8a') {
  const grd = x.createLinearGradient(0, 0, g.W, g.H);
  grd.addColorStop(0, '#141a3e');
  grd.addColorStop(1, '#0a0d22');
  x.fillStyle = grd;
  g.fillScreen(x, x.fillStyle);
  // diagonal stripes
  x.save();
  x.globalAlpha = 0.06;
  x.fillStyle = '#ffffff';
  const off = (g.time / 60) % 24;
  for (let i = -g.H; i < g.W + g.H; i += 24) {
    x.beginPath();
    x.moveTo(i + off, 0);
    x.lineTo(i + off + 10, 0);
    x.lineTo(i + off + 10 - g.H, g.H);
    x.lineTo(i + off - g.H, g.H);
    x.fill();
  }
  x.restore();
  const hg = x.createLinearGradient(0, 0, g.W, 0);
  hg.addColorStop(0, accent);
  hg.addColorStop(1, 'rgba(20,26,62,0)');
  x.fillStyle = hg;
  x.fillRect(0, 0, g.W, 23);
  text(x, title, 8, 6, { size: 11, weight: 700 });
}

/** Common list navigation */
function nav(inp: Input, sel: number, count: number, cols = 1): number {
  if (count <= 0) return 0;
  if (inp.was('down')) sel = Math.min(count - 1, sel + cols);
  if (inp.was('up')) sel = Math.max(0, sel - cols);
  if (cols > 1 && inp.was('right')) sel = Math.min(count - 1, sel + 1);
  if (cols > 1 && inp.was('left')) sel = Math.max(0, sel - 1);
  return sel;
}

function tapRects(inp: Input, rects: Rect[]): number {
  for (let i = 0; i < rects.length; i++) if (inp.tapIn(...rects[i])) return i;
  return -1;
}

// ============================================================
export class StartMenu implements Scene {
  opaque = false;
  sel = 0;
  rects: Rect[] = [];
  items = [
    { id: 'dex', label: 'Caçadex' },
    { id: 'party', label: 'Criaturas' },
    { id: 'bag', label: 'Bolsa' },
    { id: 'save', label: 'Salvar' },
    { id: 'options', label: 'Opções' },
    { id: 'close', label: 'Fechar' },
  ];
  constructor(
    private g: Game,
    _ow: { busy: boolean },
    private onClose: () => void,
  ) {}
  close() {
    this.g.pop(this);
    this.onClose();
  }
  update() {
    const inp = this.g.input;
    const prev = this.sel;
    this.sel = nav(inp, this.sel, this.items.length);
    if (prev !== this.sel) audio.sfx('select');
    let pick = tapRects(inp, this.rects);
    if (inp.was('a')) pick = this.sel;
    if (inp.was('b') || inp.was('start')) {
      audio.sfx('back');
      return this.close();
    }
    if (pick < 0 && inp.anyTap()) {
      audio.sfx('back');
      return this.close();
    }
    if (pick >= 0) {
      this.sel = pick;
      audio.sfx('confirm');
      this.open(this.items[pick].id);
    }
  }
  private async open(id: string) {
    const g = this.g;
    if (id === 'close') return this.close();
    if (id === 'party') g.push(new PartyScene(g, { mode: 'view', onPick: () => {} }));
    if (id === 'bag') g.push(new BagScene(g, { mode: 'field', onClose: () => g.pop() }));
    if (id === 'dex') g.push(new DexScene(g));
    if (id === 'options') g.push(new OptionsScene(g));
    if (id === 'save') {
      save(g.state);
      audio.jingle('item');
      await g.say('Jogo salvo com sucesso!');
    }
  }
  render(x: Ctx) {
    const g = this.g;
    x.fillStyle = 'rgba(5,8,20,0.45)';
    g.fillScreen(x, x.fillStyle);
    const w = Math.min(150, g.W - 20);
    const bh = 22;
    const h = 52 + this.items.length * (bh + 3);
    const X = g.W - w - 6;
    const Y = Math.max(6, (g.H - h) / 2);
    panel(x, X, Y, w, h, { r: 8 });
    const s = g.state;
    text(x, s.name, X + 8, Y + 6, { size: 10, weight: 700, color: C.accent });
    text(x, money(s.money), X + w - 8, Y + 7, { size: 9, align: 'right', weight: 700 });
    const hrs = Math.floor(s.playTime / 3600);
    const mins = Math.floor((s.playTime % 3600) / 60);
    text(x, `Caçadex ${s.caught.length}/${DEX_ORDER.length} · Insígnias ${s.badges}`, X + 8, Y + 20, { size: 7, color: C.muted });
    text(x, `Tempo ${hrs}h${String(mins).padStart(2, '0')}`, X + 8, Y + 30, { size: 7, color: C.muted });
    this.rects = [];
    this.items.forEach((it, i) => {
      const r: Rect = [X + 6, Y + 44 + i * (bh + 3), w - 12, bh];
      this.rects.push(r);
      button(x, ...r, it.label, { selected: i === this.sel, color: it.id === 'close' ? '#5a3a6a' : '#2e3a8a' });
    });
  }
}

// ============================================================
export interface PartyOpts {
  mode: 'view' | 'battle' | 'forced' | 'item';
  activeIndex?: number;
  onPick: (i: number) => void;
  title?: string;
}

export class PartyScene implements Scene {
  opaque = true;
  sel = 0;
  rects: Rect[] = [];
  back: Rect = [0, 0, 0, 0];
  swapFrom = -1;
  constructor(
    private g: Game,
    private opts: PartyOpts,
  ) {
    this.sel = Math.max(0, opts.activeIndex ?? 0);
  }
  get party() {
    return this.g.state.party;
  }
  update() {
    const inp = this.g.input;
    const cols = this.g.screen.portrait ? 1 : 2;
    const prev = this.sel;
    this.sel = nav(inp, this.sel, this.party.length, cols);
    if (prev !== this.sel) audio.sfx('select');
    if (this.opts.mode !== 'forced' && (inp.was('b') || inp.tapIn(...this.back))) {
      audio.sfx('back');
      if (this.swapFrom >= 0) {
        this.swapFrom = -1;
        return;
      }
      if (this.opts.mode === 'view') this.g.pop(this);
      else this.opts.onPick(-1);
      return;
    }
    let pick = tapRects(inp, this.rects);
    if (inp.was('a')) pick = this.sel;
    if (pick >= 0) {
      this.sel = pick;
      audio.sfx('confirm');
      this.choose(pick);
    }
  }
  private async choose(i: number) {
    const g = this.g;
    const mon = this.party[i];
    if (this.swapFrom >= 0) {
      swapParty(g.state, this.swapFrom, i);
      this.swapFrom = -1;
      return;
    }
    if (this.opts.mode === 'item') return this.opts.onPick(i);
    if (this.opts.mode === 'forced') {
      if (mon.hp <= 0) return g.say(`${displayName(mon)} não tem energia para lutar!`);
      return this.opts.onPick(i);
    }
    const opts = this.opts.mode === 'battle' ? ['Enviar', 'Resumo', 'Cancelar'] : ['Resumo', 'Mudar ordem', 'Cancelar'];
    const r = await g.ask(`O que fazer com ${displayName(mon)}?`, opts, 2);
    if (opts[r] === 'Resumo') g.push(new SummaryScene(g, this.party, i));
    else if (opts[r] === 'Mudar ordem') this.swapFrom = i;
    else if (opts[r] === 'Enviar') {
      if (mon.hp <= 0) return g.say(`${displayName(mon)} não tem energia para lutar!`);
      this.opts.onPick(i);
    }
  }
  render(x: Ctx) {
    const g = this.g;
    const title = this.opts.title ?? (this.opts.mode === 'forced' ? 'Escolha a próxima criatura' : this.opts.mode === 'item' ? 'Usar em qual criatura?' : this.swapFrom >= 0 ? 'Trocar com qual?' : 'Sua equipe');
    bgScreen(x, g, title, '#2a6a4a');
    if (this.opts.mode !== 'forced') this.back = backButton(x, g.W);
    const cols = g.screen.portrait ? 1 : 2;
    const rows = Math.ceil(PARTY_MAX / cols);
    const top = 28;
    const ch = Math.min(40, (g.H - top - 6) / rows - 4);
    const cw = (g.W - 12 - (cols - 1) * 6) / cols;
    this.rects = [];
    this.party.forEach((m, i) => {
      const cx = 6 + (i % cols) * (cw + 6);
      const cy = top + Math.floor(i / cols) * (ch + 4);
      const r: Rect = [cx, cy, cw, ch];
      this.rects.push(r);
      const active = i === this.opts.activeIndex && this.opts.mode !== 'view';
      const sel = i === this.sel;
      panel(x, cx, cy, cw, ch, { r: 6, border: sel ? C.accent : this.swapFrom === i ? '#5ee07a' : C.borderSoft, fill: m.hp <= 0 ? 'rgba(60,20,30,0.9)' : active ? 'rgba(30,70,60,0.95)' : undefined, glow: false });
      const ic = creatureSprites(m.species).icon;
      const bob = sel ? Math.sin(g.time / 120) * 1.5 : 0;
      x.drawImage(ic, cx + 3, cy + (ch - 32) / 2 + bob);
      text(x, displayName(m), cx + 38, cy + 4, { size: 9, weight: 700 });
      text(x, `Nv${m.level}`, cx + cw - 6, cy + 4.5, { size: 8, align: 'right', color: C.accent, weight: 700 });
      const mh = maxHp(m);
      const bw = cw - 44 - 26;
      bar(x, cx + 38, cy + ch - 15, bw, 4, m.hp / mh, hpColor(m.hp / mh));
      text(x, `${m.hp}/${mh}`, cx + cw - 6, cy + ch - 17, { size: 7, align: 'right' });
      statusBadge(x, m.status, cx + 38, cy + 15, m.hp <= 0);
      if (this.opts.mode === 'item' && g.state.bag && (this.opts as any).itemHint) void 0;
    });
  }
}

// ============================================================
export class SummaryScene implements Scene {
  opaque = true;
  back: Rect = [0, 0, 0, 0];
  arrows: Rect[] = [];
  constructor(
    private g: Game,
    private list: Mon[],
    private index: number,
  ) {}
  update() {
    const inp = this.g.input;
    if (inp.was('b') || inp.tapIn(...this.back)) {
      audio.sfx('back');
      return this.g.pop(this);
    }
    const n = this.list.length;
    if (inp.was('right') || inp.was('down') || (this.arrows[1] && inp.tapIn(...this.arrows[1]))) {
      this.index = (this.index + 1) % n;
      audio.sfx('select');
    }
    if (inp.was('left') || inp.was('up') || (this.arrows[0] && inp.tapIn(...this.arrows[0]))) {
      this.index = (this.index + n - 1) % n;
      audio.sfx('select');
    }
  }
  render(x: Ctx) {
    const g = this.g;
    const m = this.list[this.index];
    const sp = species(m.species);
    bgScreen(x, g, `Nº${String(sp.dex).padStart(2, '0')} ${sp.name}`, TYPE_INFO[sp.types[0]].dark);
    this.back = backButton(x, g.W);
    const portrait = g.screen.portrait;
    const leftW = portrait ? g.W - 12 : Math.min(150, g.W * 0.4);
    // left card
    const lh = portrait ? 112 : g.H - 34;
    panel(x, 6, 28, leftW, lh, { r: 8 });
    const img = creatureSprites(m.species).front;
    const bob = Math.sin(g.time / 400) * 1;
    x.drawImage(img, 6 + (leftW - 80) / 2, 30 + bob);
    text(x, displayName(m), 12, 28 + 82, { size: 10, weight: 700 });
    text(x, `Nv ${m.level}`, 6 + leftW - 6, 28 + 82, { size: 9, align: 'right', color: C.accent, weight: 700 });
    sp.types.forEach((t, i) => typeBadge(x, t, 12 + i * 38, 28 + 95));
    statusBadge(x, m.status, 6 + leftW - 24, 28 + 95, m.hp <= 0);
    if (!portrait) {
      const lines = wrap(x, sp.entry, leftW - 14, 7);
      lines.slice(0, 6).forEach((l, i) => text(x, l, 12, 28 + 110 + i * 9, { size: 7, color: C.muted }));
      if (sp.evolvesTo) text(x, `Evolui no Nv ${sp.evolveLevel}`, 12, 28 + lh - 14, { size: 7, color: '#8ad0ff' });
    }
    // right side: stats + moves
    const rx = portrait ? 6 : 12 + leftW;
    const ry = portrait ? 28 + lh + 4 : 28;
    const rw = portrait ? g.W - 12 : g.W - rx - 6;
    const st = calcStats(m);
    const mh = maxHp(m);
    const statsH = 70;
    panel(x, rx, ry, rw, statsH, { r: 8 });
    text(x, 'HP', rx + 8, ry + 6, { size: 8, color: C.accent, weight: 700 });
    bar(x, rx + 26, ry + 8, rw - 90, 4, m.hp / mh, hpColor(m.hp / mh));
    text(x, `${m.hp}/${mh}`, rx + rw - 8, ry + 5, { size: 8, align: 'right' });
    const rows: [string, number][] = [['Ataque', st.atk], ['Defesa', st.def], ['At. Esp.', st.spa], ['Def. Esp.', st.spd], ['Velocidade', st.spe]];
    rows.forEach(([n, v], i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const sx = rx + 8 + col * (rw / 2);
      text(x, n, sx, ry + 18 + row * 11, { size: 8, color: C.muted });
      text(x, String(v), sx + rw / 2 - 18, ry + 18 + row * 11, { size: 8, align: 'right', weight: 700 });
    });
    const xp = xpToNext(m);
    text(x, `XP para o próximo nível: ${xp.need - xp.cur}`, rx + 8, ry + statsH - 13, { size: 7, color: '#8ad0ff' });
    bar(x, rx + rw - 70, ry + statsH - 11, 62, 3, xp.cur / xp.need, '#4ac0ff');
    // moves
    const my = ry + statsH + 4;
    const mhgt = Math.min(g.H - my - 6, 4 * 22 + 8);
    panel(x, rx, my, rw, mhgt, { r: 8 });
    m.moves.forEach((ms, i) => {
      const mv = move(ms.id);
      const yy = my + 5 + i * 21;
      typeBadge(x, mv.type, rx + 6, yy + 2, 36);
      text(x, mv.name, rx + 46, yy, { size: 9, weight: 700 });
      const cat = mv.cat === 'fisico' ? 'Físico' : mv.cat === 'especial' ? 'Especial' : 'Status';
      text(x, `${cat} · Poder ${mv.power || '—'} · Prec. ${mv.acc}`, rx + 46, yy + 10, { size: 7, color: C.muted });
      text(x, `PP ${ms.pp}/${mv.pp}`, rx + rw - 8, yy + 2, { size: 8, align: 'right', color: ms.pp === 0 ? C.bad : C.text, weight: 700 });
    });
    if (portrait) {
      const ey = my + mhgt + 4;
      const eh = g.H - ey - 30;
      if (eh > 30) {
        panel(x, rx, ey, rw, eh, { r: 8 });
        const lines = wrap(x, sp.entry, rw - 14, 8);
        lines.slice(0, Math.floor((eh - 18) / 10)).forEach((l, i) => text(x, l, rx + 7, ey + 6 + i * 10, { size: 8, color: C.muted }));
        if (sp.evolvesTo) text(x, `Evolui no Nv ${sp.evolveLevel}`, rx + 7, ey + eh - 13, { size: 8, color: '#8ad0ff' });
      }
    }
    if (this.list.length > 1) {
      this.arrows = [[6, g.H - 22, 22, 18], [g.W - 28, g.H - 22, 22, 18]];
      if (portrait) {
        button(x, ...this.arrows[0], '‹', { size: 10 });
        button(x, ...this.arrows[1], '›', { size: 10 });
      } else {
        this.arrows = [[6, 2, 0, 0], [6, 2, 0, 0]];
      }
    }
  }
}

// ============================================================
type Pocket = 'ball' | 'med' | 'other';
const POCKETS: { id: Pocket; label: string }[] = [
  { id: 'ball', label: 'Esferas' },
  { id: 'med', label: 'Remédios' },
  { id: 'other', label: 'Outros' },
];
function pocketOf(id: string): Pocket {
  const k = item(id).kind;
  return k === 'ball' ? 'ball' : k === 'repel' ? 'other' : 'med';
}

export class BagScene implements Scene {
  opaque = true;
  pocket = 0;
  sel = 0;
  rects: Rect[] = [];
  tabs: Rect[] = [];
  back: Rect = [0, 0, 0, 0];
  constructor(
    private g: Game,
    private opts: { mode: 'field' | 'battle'; onUse?: (itemId: string, target: number) => void; onClose: () => void },
  ) {
    if (opts.mode === 'battle') this.pocket = 0;
  }
  list(): string[] {
    const p = POCKETS[this.pocket].id;
    return ITEM_ORDER.filter((id) => (this.g.state.bag[id] ?? 0) > 0 && pocketOf(id) === p);
  }
  update() {
    const inp = this.g.input;
    if (inp.was('b') || inp.tapIn(...this.back)) {
      audio.sfx('back');
      return this.opts.onClose();
    }
    const t = tapRects(inp, this.tabs);
    if (t >= 0) {
      this.pocket = t;
      this.sel = 0;
      audio.sfx('select');
    }
    if (inp.was('left')) {
      this.pocket = (this.pocket + 2) % 3;
      this.sel = 0;
      audio.sfx('select');
    }
    if (inp.was('right')) {
      this.pocket = (this.pocket + 1) % 3;
      this.sel = 0;
      audio.sfx('select');
    }
    const l = this.list();
    const prev = this.sel;
    this.sel = nav(inp, Math.min(this.sel, l.length - 1), l.length);
    if (prev !== this.sel) audio.sfx('select');
    let pick = tapRects(inp, this.rects);
    if (inp.was('a') && l.length) pick = this.sel;
    if (pick >= 0 && l[pick]) {
      this.sel = pick;
      audio.sfx('confirm');
      this.use(l[pick]);
    }
  }
  private async use(id: string) {
    const g = this.g;
    const it = item(id);
    if (this.opts.mode === 'battle') {
      if (!it.usableInBattle) return g.say('Não pode ser usado em batalha.');
      if (it.kind === 'ball') return this.opts.onUse?.(id, -1);
      const target = await this.pickTarget(id);
      if (target < 0) return;
      return this.opts.onUse?.(id, target);
    }
    // field
    if (it.kind === 'ball') return g.say('Use as Esferas durante uma batalha contra criaturas selvagens.');
    if (it.kind === 'repel') {
      if (!(await g.yesNo(`Usar ${it.name}?`))) return;
      useBagItem(g.state, id);
      g.state.repel = it.steps ?? 100;
      audio.jingle('item');
      return g.say(`Você usou ${it.name}. Criaturas fracas vão te evitar por ${it.steps} passos.`);
    }
    const target = await this.pickTarget(id);
    if (target < 0) return;
    const mon = g.state.party[target];
    const res = applyItem(mon, id);
    if (res.ok) {
      useBagItem(g.state, id);
      audio.sfx('heal');
    }
    await g.say(res.message);
  }
  private pickTarget(itemId: string): Promise<number> {
    return new Promise((res) => {
      const sc = new PartyScene(this.g, { mode: 'item', title: `Usar ${item(itemId).name} em…`, onPick: (i) => { this.g.pop(sc); res(i); } });
      this.g.push(sc);
    });
  }
  render(x: Ctx) {
    const g = this.g;
    bgScreen(x, g, 'Bolsa', '#8a5a2a');
    this.back = backButton(x, g.W);
    text(x, money(g.state.money), g.W - 70, 8, { size: 8, align: 'right', color: C.accent, weight: 700 });
    const tw = (g.W - 12 - 8) / 3;
    this.tabs = [];
    POCKETS.forEach((p, i) => {
      const r: Rect = [6 + i * (tw + 4), 27, tw, 16];
      this.tabs.push(r);
      button(x, ...r, p.label, { selected: i === this.pocket, color: i === this.pocket ? '#8a5a2a' : '#3a2e2a', size: 8 });
    });
    const l = this.list();
    const portrait = g.screen.portrait;
    const descH = 34;
    const listY = 47;
    const listH = g.H - listY - descH - 10;
    const rowH = 20;
    const maxRows = Math.max(1, Math.floor(listH / rowH));
    const start = Math.max(0, Math.min(this.sel - maxRows + 1, l.length - maxRows));
    this.rects = [];
    if (!l.length) text(x, 'Nada aqui ainda.', g.W / 2, listY + 20, { size: 9, align: 'center', color: C.muted });
    l.slice(start, start + maxRows).forEach((id, k) => {
      const i = start + k;
      const r: Rect = [6, listY + k * rowH, g.W - 12, rowH - 2];
      this.rects[i] = r;
      panel(x, ...r, { r: 5, border: i === this.sel ? C.accent : C.borderSoft, glow: false });
      x.drawImage(itemIcon(id), 10, r[1] + 2);
      text(x, item(id).name, 28, r[1] + 4.5, { size: 9, weight: 700 });
      text(x, `x${g.state.bag[id]}`, g.W - 14, r[1] + 4.5, { size: 9, align: 'right' });
    });
    for (let i = 0; i < this.rects.length; i++) if (!this.rects[i]) this.rects[i] = [0, 0, 0, 0];
    const cur = l[this.sel];
    panel(x, 6, g.H - descH - 6, g.W - 12, descH, { r: 6 });
    if (cur) {
      const lines = wrap(x, item(cur).desc + (this.opts.mode === 'battle' && !item(cur).usableInBattle ? ' (fora de batalha)' : ''), g.W - 28, 8);
      lines.slice(0, 3).forEach((ln, i) => text(x, ln, 13, g.H - descH - 1 + i * 10, { size: 8, color: C.muted }));
    }
    void portrait;
  }
}

// ============================================================
export class ShopScene implements Scene {
  opaque = true;
  sel = 0;
  mode: 'buy' | 'sell' = 'buy';
  rects: Rect[] = [];
  back: Rect = [0, 0, 0, 0];
  tabs: Rect[] = [];
  constructor(
    private g: Game,
    private onClose: () => void,
  ) {}
  list(): string[] {
    return this.mode === 'buy' ? SHOP_STOCK : ITEM_ORDER.filter((id) => (this.g.state.bag[id] ?? 0) > 0);
  }
  update() {
    const inp = this.g.input;
    if (inp.was('b') || inp.tapIn(...this.back)) {
      audio.sfx('back');
      return this.onClose();
    }
    const t = tapRects(inp, this.tabs);
    if (t >= 0 || inp.was('left') || inp.was('right')) {
      this.mode = t === 0 ? 'buy' : t === 1 ? 'sell' : this.mode === 'buy' ? 'sell' : 'buy';
      this.sel = 0;
      audio.sfx('select');
    }
    const l = this.list();
    const prev = this.sel;
    this.sel = nav(inp, Math.min(this.sel, Math.max(0, l.length - 1)), l.length);
    if (prev !== this.sel) audio.sfx('select');
    let pick = tapRects(inp, this.rects);
    if (inp.was('a') && l.length) pick = this.sel;
    if (pick >= 0 && l[pick]) {
      this.sel = pick;
      audio.sfx('confirm');
      this.deal(l[pick]);
    }
  }
  private async deal(id: string) {
    const g = this.g;
    const it = item(id);
    const unit = this.mode === 'buy' ? it.price : Math.floor(it.price / 2);
    const maxQ = this.mode === 'buy' ? Math.min(99, Math.floor(g.state.money / it.price)) : g.state.bag[id] ?? 0;
    if (maxQ <= 0) return g.say(this.mode === 'buy' ? 'Você não tem dinheiro suficiente.' : 'Você não tem esse item.');
    const q = await new Promise<number>((res) => {
      const sc = new QtyScene(g, it.name, unit, maxQ, (n) => {
        g.pop(sc);
        res(n);
      });
      g.push(sc);
    });
    if (q <= 0) return;
    const ok = await g.yesNo(`${this.mode === 'buy' ? 'Comprar' : 'Vender'} ${q}x ${it.name} por ${money(unit * q)}?`);
    if (!ok) return;
    const r = this.mode === 'buy' ? buy(g.state, id, q) : sell(g.state, id, q);
    if (r.ok) audio.sfx('buy');
    await g.say(r.message);
    if (r.ok && this.mode === 'buy' && id === 'esfera' && q >= 10) {
      g.state.bag.superesfera = (g.state.bag.superesfera ?? 0) + 1;
      await g.say('Como bônus por comprar 10 Esferas, leve também 1 Super Esfera!');
    }
  }
  render(x: Ctx) {
    const g = this.g;
    bgScreen(x, g, 'Mercado Aurora', '#2a5aa8');
    this.back = backButton(x, g.W, 'Sair');
    text(x, money(g.state.money), g.W - 64, 8, { size: 9, align: 'right', color: C.accent, weight: 700 });
    this.tabs = [[6, 27, 70, 16], [80, 27, 70, 16]];
    button(x, ...this.tabs[0], 'Comprar', { selected: this.mode === 'buy', color: this.mode === 'buy' ? '#2a5aa8' : '#2a2e4a', size: 8 });
    button(x, ...this.tabs[1], 'Vender', { selected: this.mode === 'sell', color: this.mode === 'sell' ? '#2a5aa8' : '#2a2e4a', size: 8 });
    const l = this.list();
    const descH = 30;
    const listY = 47;
    const rowH = 20;
    const maxRows = Math.max(1, Math.floor((g.H - listY - descH - 10) / rowH));
    const start = Math.max(0, Math.min(this.sel - maxRows + 1, l.length - maxRows));
    this.rects = l.map(() => [0, 0, 0, 0] as Rect);
    if (!l.length) text(x, 'Você não tem itens para vender.', g.W / 2, listY + 20, { size: 9, align: 'center', color: C.muted });
    l.slice(start, start + maxRows).forEach((id, k) => {
      const i = start + k;
      const r: Rect = [6, listY + k * rowH, g.W - 12, rowH - 2];
      this.rects[i] = r;
      const it = item(id);
      panel(x, ...r, { r: 5, border: i === this.sel ? C.accent : C.borderSoft, glow: false });
      x.drawImage(itemIcon(id), 10, r[1] + 2);
      text(x, it.name, 28, r[1] + 4.5, { size: 9, weight: 700 });
      const have = g.state.bag[id] ?? 0;
      const price = this.mode === 'buy' ? it.price : Math.floor(it.price / 2);
      text(x, money(price), g.W - 14, r[1] + 4.5, { size: 9, align: 'right', color: this.mode === 'buy' && price > g.state.money ? C.bad : C.accent });
      text(x, `tem ${have}`, g.W - 70, r[1] + 5.5, { size: 7, align: 'right', color: C.muted });
    });
    const cur = l[this.sel];
    panel(x, 6, g.H - descH - 6, g.W - 12, descH, { r: 6 });
    if (cur) wrap(x, item(cur).desc, g.W - 28, 8).slice(0, 2).forEach((ln, i) => text(x, ln, 13, g.H - descH + i * 10, { size: 8, color: C.muted }));
  }
}

export class QtyScene implements Scene {
  opaque = false;
  q = 1;
  rects: Rect[] = [];
  constructor(
    private g: Game,
    private name: string,
    private unit: number,
    private max: number,
    private done: (n: number) => void,
  ) {}
  update() {
    const inp = this.g.input;
    if (inp.was('up') || inp.was('right')) this.q = Math.min(this.max, this.q + (inp.was('right') ? 10 : 1));
    if (inp.was('down') || inp.was('left')) this.q = Math.max(1, this.q - (inp.was('left') ? 10 : 1));
    const t = tapRects(inp, this.rects);
    if (t === 0) this.q = Math.max(1, this.q - 1);
    if (t === 1) this.q = Math.min(this.max, this.q + 1);
    if (t === 2) this.q = Math.min(this.max, this.q + 10);
    if (t === 3 || inp.was('a')) {
      audio.sfx('confirm');
      return this.done(this.q);
    }
    if (t === 4 || inp.was('b')) {
      audio.sfx('back');
      return this.done(0);
    }
    if (t >= 0 && t < 3) audio.sfx('select');
  }
  render(x: Ctx) {
    const g = this.g;
    x.fillStyle = 'rgba(0,0,0,0.5)';
    g.fillScreen(x, x.fillStyle);
    const w = Math.min(220, g.W - 16);
    const h = 84;
    const X = (g.W - w) / 2;
    const Y = (g.H - h) / 2;
    panel(x, X, Y, w, h, { r: 8 });
    text(x, `Quantos ${this.name}?`, X + w / 2, Y + 7, { size: 9, align: 'center', weight: 700 });
    text(x, `x${this.q}`, X + w / 2, Y + 22, { size: 14, align: 'center', weight: 700, color: C.accent });
    text(x, `Total ${money(this.unit * this.q)}`, X + w / 2, Y + 40, { size: 8, align: 'center', color: C.muted });
    const bw = (w - 12 - 16) / 5;
    const labels = ['−1', '+1', '+10', 'OK', 'Sair'];
    this.rects = labels.map((l, i) => {
      const r: Rect = [X + 6 + i * (bw + 4), Y + h - 24, bw, 18];
      button(x, ...r, l, { size: 8, color: i === 3 ? '#2a9a5a' : i === 4 ? '#5a3a6a' : '#2e3a8a' });
      return r;
    });
  }
}

// ============================================================
export class BoxScene implements Scene {
  opaque = true;
  col = 0;
  sel = 0;
  rects: { r: Rect; col: number; i: number }[] = [];
  back: Rect = [0, 0, 0, 0];
  constructor(
    private g: Game,
    private onClose: () => void,
  ) {}
  update() {
    const inp = this.g.input;
    const s = this.g.state;
    if (inp.was('b') || inp.tapIn(...this.back)) {
      audio.sfx('back');
      return this.onClose();
    }
    if (inp.was('left') || inp.was('right')) {
      this.col ^= 1;
      this.sel = 0;
      audio.sfx('select');
    }
    const n = this.col === 0 ? s.party.length : s.box.length;
    const prev = this.sel;
    this.sel = nav(inp, Math.min(this.sel, Math.max(0, n - 1)), n);
    if (prev !== this.sel) audio.sfx('select');
    for (const r of this.rects)
      if (inp.tapIn(...r.r)) {
        this.col = r.col;
        this.sel = r.i;
        this.act();
        return;
      }
    if (inp.was('a') && n) this.act();
  }
  private async act() {
    const g = this.g;
    const s = g.state;
    audio.sfx('confirm');
    if (this.col === 0) {
      const m = s.party[this.sel];
      if (!m) return;
      const r = await g.ask(`${displayName(m)}:`, ['Guardar no PC', 'Resumo', 'Cancelar'], 2);
      if (r === 0) {
        if (!depositMon(s, this.sel)) return g.say('Você precisa ter pelo menos uma criatura na equipe!');
        this.sel = Math.max(0, this.sel - 1);
      } else if (r === 1) g.push(new SummaryScene(g, s.party, this.sel));
    } else {
      const m = s.box[this.sel];
      if (!m) return;
      const r = await g.ask(`${displayName(m)}:`, ['Levar para a equipe', 'Resumo', 'Cancelar'], 2);
      if (r === 0) {
        if (!withdrawMon(s, this.sel)) return g.say('Sua equipe já tem 6 criaturas!');
        this.sel = Math.max(0, this.sel - 1);
      } else if (r === 1) g.push(new SummaryScene(g, s.box, this.sel));
    }
  }
  render(x: Ctx) {
    const g = this.g;
    const s = g.state;
    bgScreen(x, g, 'PC de Criaturas', '#2a7a8a');
    this.back = backButton(x, g.W, 'Desligar');
    const cw = (g.W - 18) / 2;
    this.rects = [];
    const drawCol = (list: Mon[], col: number, X: number, title: string) => {
      panel(x, X, 27, cw, g.H - 33, { r: 6, glow: false, border: this.col === col ? C.accent : C.borderSoft });
      text(x, title, X + 6, 31, { size: 8, weight: 700, color: C.accent });
      const rowH = 18;
      const maxRows = Math.floor((g.H - 50) / rowH);
      const sel = this.col === col ? this.sel : -1;
      const start = Math.max(0, Math.min(sel - maxRows + 1, list.length - maxRows));
      list.slice(Math.max(0, start), Math.max(0, start) + maxRows).forEach((m, k) => {
        const i = Math.max(0, start) + k;
        const r: Rect = [X + 3, 43 + k * rowH, cw - 6, rowH - 2];
        this.rects.push({ r, col, i });
        if (i === sel) {
          x.fillStyle = C.sel;
          x.fillRect(...r);
        }
        x.drawImage(creatureSprites(m.species).icon, r[0], r[1] - 8, 24, 24);
        text(x, displayName(m), r[0] + 26, r[1] + 3, { size: 8, weight: 700, maxW: cw - 60 });
        text(x, `Nv${m.level}`, r[0] + r[2] - 3, r[1] + 3.5, { size: 7, align: 'right', color: C.accent });
      });
      if (!list.length) text(x, 'Vazio', X + cw / 2, 60, { size: 8, align: 'center', color: C.muted });
    };
    drawCol(s.party, 0, 6, `Equipe ${s.party.length}/6`);
    drawCol(s.box, 1, 12 + cw, `PC (${s.box.length})`);
  }
}

// ============================================================
export class DexScene implements Scene {
  opaque = true;
  sel = 0;
  rects: Rect[] = [];
  back: Rect = [0, 0, 0, 0];
  detail = false;
  scroll = 0;
  update() {
    const inp = this.g.input;
    if (inp.was('b') || inp.tapIn(...this.back)) {
      audio.sfx('back');
      if (this.detail) this.detail = false;
      else this.g.pop(this);
      return;
    }
    if (this.detail) {
      if (inp.was('a') || inp.anyTap()) this.detail = false;
      if (inp.was('right') || inp.was('down')) this.sel = (this.sel + 1) % DEX_ORDER.length;
      if (inp.was('left') || inp.was('up')) this.sel = (this.sel + DEX_ORDER.length - 1) % DEX_ORDER.length;
      return;
    }
    const prev = this.sel;
    this.sel = nav(inp, this.sel, DEX_ORDER.length, this.cols());
    if (prev !== this.sel) audio.sfx('select');
    let pick = tapRects(inp, this.rects);
    if (inp.was('a')) pick = this.sel;
    if (pick >= 0 && this.rects[pick]?.[2]) {
      this.sel = pick;
      if (this.g.state.seen.includes(DEX_ORDER[pick])) {
        audio.sfx('confirm');
        this.detail = true;
      } else audio.sfx('bump');
    }
  }
  constructor(private g: Game) {}
  cols() {
    return Math.max(3, Math.floor((this.g.W - 12) / 46));
  }
  render(x: Ctx) {
    const g = this.g;
    const s = g.state;
    bgScreen(x, g, 'Caçadex', '#8a2a3a');
    this.back = backButton(x, g.W);
    text(x, `Vistos ${s.seen.length} · Capturados ${s.caught.length}/${DEX_ORDER.length}`, 8, 26, { size: 8, color: C.muted });
    if (this.detail) return this.renderDetail(x);
    const cols = this.cols();
    const cw = (g.W - 12) / cols;
    const ch = 44;
    const top = 38;
    const rowsVisible = Math.floor((g.H - top) / ch);
    const selRow = Math.floor(this.sel / cols);
    if (selRow < this.scroll) this.scroll = selRow;
    if (selRow >= this.scroll + rowsVisible) this.scroll = selRow - rowsVisible + 1;
    this.rects = DEX_ORDER.map(() => [0, 0, 0, 0] as Rect);
    DEX_ORDER.forEach((id, i) => {
      const row = Math.floor(i / cols) - this.scroll;
      if (row < 0 || row >= rowsVisible) return;
      const X = 6 + (i % cols) * cw;
      const Y = top + row * ch;
      const r: Rect = [X + 1, Y, cw - 2, ch - 3];
      this.rects[i] = r;
      const seen = s.seen.includes(id);
      const caught = s.caught.includes(id);
      panel(x, ...r, { r: 5, glow: false, border: i === this.sel ? C.accent : C.borderSoft });
      const sp = creatureSprites(id);
      if (seen) x.drawImage(sp.icon, X + (cw - 32) / 2, Y + 1);
      else {
        x.globalAlpha = 0.5;
        x.drawImage(sp.dark, X + (cw - 32) / 2, Y + 1, 32, 32);
        x.globalAlpha = 1;
      }
      text(x, String(i + 1).padStart(2, '0'), X + 4, Y + 2, { size: 6, color: C.muted });
      if (caught) {
        x.fillStyle = '#ff4a4a';
        x.beginPath();
        x.arc(X + cw - 7, Y + 5, 2.5, 0, Math.PI * 2);
        x.fill();
      }
      text(x, seen ? species(id).name : '???', X + cw / 2, Y + 32, { size: 7, align: 'center', maxW: cw - 4 });
    });
  }
  private renderDetail(x: Ctx) {
    const g = this.g;
    const id = DEX_ORDER[this.sel];
    const sp = species(id);
    const caught = g.state.caught.includes(id);
    const seen = g.state.seen.includes(id);
    const w = Math.min(g.W - 12, 320);
    const X = (g.W - w) / 2;
    const h = g.H - 44;
    panel(x, X, 38, w, h, { r: 8 });
    const img = creatureSprites(id).front;
    if (seen) x.drawImage(img, X + 6, 42);
    else x.drawImage(creatureSprites(id).dark, X + 6, 42);
    text(x, `Nº${String(sp.dex).padStart(2, '0')} ${seen ? sp.name : '???'}`, X + 92, 46, { size: 11, weight: 700 });
    if (seen) sp.types.forEach((t, i) => typeBadge(x, t, X + 92 + i * 38, 62));
    if (caught) {
      text(x, `Altura ${sp.height}`, X + 92, 76, { size: 8, color: C.muted });
      text(x, `Peso ${sp.weight}`, X + 92, 86, { size: 8, color: C.muted });
      if (sp.evolvesTo) text(x, `Evolui para ${species(sp.evolvesTo).name} no Nv ${sp.evolveLevel}`, X + 92, 96, { size: 7, color: '#8ad0ff', maxW: w - 98 });
      const lines = wrap(x, sp.entry, w - 16, 8);
      lines.forEach((l, i) => text(x, l, X + 8, 126 + i * 10, { size: 8 }));
    } else {
      text(x, seen ? 'Capture esta criatura para ver os dados completos.' : 'Ainda não encontrada.', X + 8, 126, { size: 8, color: C.muted, maxW: w - 16 });
    }
  }
}

// ============================================================
export class OptionsScene implements Scene {
  opaque = true;
  rects: Rect[] = [];
  back: Rect = [0, 0, 0, 0];
  sel = 0;
  constructor(private g: Game) {}
  update() {
    const inp = this.g.input;
    if (inp.was('b') || inp.tapIn(...this.back)) {
      audio.sfx('back');
      this.g.autosave();
      return this.g.pop(this);
    }
    const prev = this.sel;
    this.sel = nav(inp, this.sel, 4);
    if (prev !== this.sel) audio.sfx('select');
    let t = tapRects(inp, this.rects);
    if (inp.was('a')) t = [1, 2, 3, 4][this.sel];
    if (inp.was('left') && this.sel === 0) t = 0;
    if (inp.was('right') && this.sel === 0) t = 1;
    const s = this.g.state;
    if (t === 0) s.volume = Math.max(0, Math.round((s.volume - 0.1) * 10) / 10);
    if (t === 1) s.volume = Math.min(1, Math.round((s.volume + 0.1) * 10) / 10);
    if (t === 0 || t === 1) {
      audio.setVolume(s.volume);
      audio.sfx('select');
    }
    if (t === 2) {
      audio.sfx('confirm');
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
      else document.exitFullscreen?.();
    }
    if (t === 3) this.help();
    if (t === 4) this.erase();
  }
  private async help() {
    await this.g.say('No celular: toque e arraste em qualquer lugar para andar (arraste mais longe para correr). Toque rápido para falar ou interagir. Use o botão MENU no canto.');
    await this.g.say('No computador: setas ou WASD para andar, Shift para correr, Z/Espaço/Enter para confirmar, X/Esc para voltar, M para o menu. Controle de videogame também funciona!');
  }
  private async erase() {
    if (!(await this.g.yesNo('Apagar TODO o progresso salvo? Isso não pode ser desfeito.'))) return;
    if (!(await this.g.yesNo('Tem certeza absoluta?'))) return;
    localStorage.removeItem(SAVE_KEY);
    location.reload();
  }
  render(x: Ctx) {
    const g = this.g;
    bgScreen(x, g, 'Opções', '#4a4a6a');
    this.back = backButton(x, g.W);
    const w = Math.min(g.W - 16, 280);
    const X = (g.W - w) / 2;
    let y = 32;
    panel(x, X, y, w, 28, { r: 6, border: this.sel === 0 ? C.accent : C.borderSoft });
    text(x, 'Volume', X + 8, y + 9, { size: 9, weight: 700 });
    const vx = X + 60;
    const vw = w - 60 - 56;
    bar(x, vx, y + 12, vw, 4, g.state.volume, '#4ac0ff');
    this.rects = [[X + w - 50, y + 5, 20, 18], [X + w - 26, y + 5, 20, 18]];
    button(x, ...this.rects[0], '−', { size: 10 });
    button(x, ...this.rects[1], '+', { size: 10 });
    y += 34;
    const opts = ['Tela cheia', 'Como jogar', 'Apagar jogo salvo'];
    opts.forEach((o, i) => {
      const r: Rect = [X, y + i * 26, w, 22];
      this.rects.push(r);
      button(x, ...r, o, { selected: this.sel === i + 1, color: i === 2 ? '#8a2a3a' : '#2e3a8a' });
    });
    text(x, 'PokeHunter v1.0 · MQZGAMES', g.W / 2, g.H - 14, { size: 7, align: 'center', color: C.muted });
  }
}

// ============================================================
export class MoveForgetScene implements Scene {
  opaque = true;
  sel = 0;
  rects: Rect[] = [];
  back: Rect = [0, 0, 0, 0];
  constructor(
    private g: Game,
    private mon: Mon,
    private newMove: string,
    private done: (slot: number) => void,
  ) {}
  update() {
    const inp = this.g.input;
    if (inp.was('b') || inp.tapIn(...this.back)) {
      audio.sfx('back');
      this.g.pop(this);
      return this.done(-1);
    }
    const prev = this.sel;
    this.sel = nav(inp, this.sel, 4);
    if (prev !== this.sel) audio.sfx('select');
    let t = tapRects(inp, this.rects);
    if (inp.was('a')) t = this.sel;
    if (t >= 0 && t < 4) {
      audio.sfx('confirm');
      this.g.pop(this);
      this.done(t);
    }
  }
  render(x: Ctx) {
    const g = this.g;
    bgScreen(x, g, `Qual golpe ${displayName(this.mon)} vai esquecer?`, '#6a3a8a');
    this.back = backButton(x, g.W, 'Cancelar');
    const w = Math.min(g.W - 12, 320);
    const X = (g.W - w) / 2;
    this.rects = [];
    const row = (id: string, pp: number, y: number, sel: boolean, isNew: boolean) => {
      const mv = move(id);
      panel(x, X, y, w, 26, { r: 6, glow: false, border: sel ? C.accent : isNew ? '#5ee07a' : C.borderSoft });
      typeBadge(x, mv.type, X + 6, y + 4, 36);
      text(x, mv.name, X + 46, y + 3, { size: 9, weight: 700 });
      const cat = mv.cat === 'fisico' ? 'Físico' : mv.cat === 'especial' ? 'Especial' : 'Status';
      text(x, `${cat} · Poder ${mv.power || '—'} · Prec. ${mv.acc} · PP ${pp}/${mv.pp}`, X + 46, y + 14, { size: 7, color: C.muted, maxW: w - 52 });
      if (isNew) text(x, 'NOVO', X + w - 6, y + 3, { size: 7, align: 'right', color: C.good, weight: 700 });
    };
    this.mon.moves.forEach((m, i) => {
      const y = 30 + i * 29;
      this.rects.push([X, y, w, 26]);
      row(m.id, m.pp, y, i === this.sel, false);
    });
    row(this.newMove, move(this.newMove).pp, 30 + 4 * 29 + 6, false, true);
    const d = wrap(x, move(this.newMove).desc, w - 12, 8);
    d.slice(0, 2).forEach((l, i) => text(x, l, X + 6, 30 + 5 * 29 + 6 + i * 10, { size: 8, color: C.muted }));
  }
}

// ============================================================
export class StarterScene implements Scene {
  opaque = false;
  sel = 0;
  rects: Rect[] = [];
  constructor(
    private g: Game,
    private done: (id: string | null) => void,
  ) {}
  update() {
    const inp = this.g.input;
    const prev = this.sel;
    if (inp.was('left') || inp.was('up')) this.sel = (this.sel + 2) % 3;
    if (inp.was('right') || inp.was('down')) this.sel = (this.sel + 1) % 3;
    if (prev !== this.sel) audio.sfx('select');
    let t = tapRects(inp, this.rects);
    if (inp.was('a')) t = this.sel;
    if (inp.was('b')) {
      audio.sfx('back');
      return this.done(null);
    }
    if (t >= 0) {
      this.sel = t;
      audio.sfx('confirm');
      this.done(STARTERS[t]);
    }
  }
  render(x: Ctx) {
    const g = this.g;
    x.fillStyle = 'rgba(5,8,20,0.6)';
    g.fillScreen(x, x.fillStyle);
    const portrait = g.screen.portrait;
    const cw = portrait ? g.W - 20 : Math.min(120, (g.W - 24) / 3);
    const ch = portrait ? Math.min(100, (g.H - 40) / 3 - 5) : Math.min(g.H - 40, 150);
    this.rects = [];
    text(x, 'Escolha sua primeira criatura', g.W / 2, 8, { size: 11, align: 'center', weight: 700, color: C.accent });
    STARTERS.forEach((id, i) => {
      const sp = species(id);
      const X = portrait ? 10 : (g.W - (cw * 3 + 12)) / 2 + i * (cw + 6);
      const Y = portrait ? 26 + i * (ch + 5) : 30;
      const r: Rect = [X, Y, cw, ch];
      this.rects.push(r);
      const sel = i === this.sel;
      panel(x, ...r, { r: 8, border: sel ? C.accent : C.borderSoft, fill: sel ? 'rgba(40,50,100,0.97)' : undefined });
      const img = creatureSprites(id).front;
      const bob = sel ? Math.sin(g.time / 150) * 2 : 0;
      if (portrait) {
        x.drawImage(img, X + 2, Y + (ch - 80) / 2 + bob);
        text(x, sp.name, X + 86, Y + 8, { size: 11, weight: 700 });
        typeBadge(x, sp.types[0], X + 86, Y + 22);
        wrap(x, sp.entry, cw - 92, 7).slice(0, 5).forEach((l, k) => text(x, l, X + 86, Y + 35 + k * 9, { size: 7, color: C.muted }));
      } else {
        x.drawImage(img, X + (cw - 80) / 2, Y + 4 + bob);
        text(x, sp.name, X + cw / 2, Y + 86, { size: 11, align: 'center', weight: 700 });
        typeBadge(x, sp.types[0], X + (cw - 34) / 2, Y + 100);
        wrap(x, sp.entry, cw - 10, 7).slice(0, 4).forEach((l, k) => text(x, l, X + 5, Y + 113 + k * 8, { size: 6.5, color: C.muted }));
      }
    });
    void STATUS_INFO;
  }
}

export { ITEMS };
