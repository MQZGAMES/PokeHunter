import { audio } from '../audio';
import { ease } from '../engine';
import type { Game, Scene } from '../game';
import { Battle, type BattleEvent, type Side, type BattleResult } from '../game/battle';
import { displayName, maxHp, xpToNext, type Mon } from '../game/monster';
import { species } from '../data/species';
import { move } from '../data/moves';
import { TYPE_INFO, type ElementType } from '../data/types';
import { creatureSprites } from '../gfx/creatures';
import { ballIcon } from '../gfx/tiles';
import { charFrames } from '../gfx/chars';
import type { Ctx } from '../gfx/pixel';
import { battleBackground, drawPlatform } from './battleBg';
import { C, bar, button, hpColor, panel, statusBadge, text, wrap } from '../ui/ui';
import { PartyScene, BagScene, MoveForgetScene } from './menus';
import { markCaught, markSeen, addMon } from '../game/state';

interface Fx {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
  shape: 'circle' | 'square' | 'leaf' | 'ring' | 'bolt' | 'star' | 'slash' | 'arrow';
  rot: number;
  vr: number;
  grav: number;
}

interface SideView {
  mon: Mon | null;
  hp: number;
  max: number;
  xp: number; // 0..1
  visible: boolean;
  dx: number;
  dy: number;
  scale: number;
  alpha: number;
  white: number; // 0..1 white silhouette blend
  red: number;
  flash: boolean;
  level: number;
  status: Mon['status'];
}

export interface BattleOpts {
  bg: string;
  trainer?: { name: string; title: string; look: string; reward: number; loseText: string };
  night: boolean;
  music: string;
}

type Mode = 'busy' | 'action' | 'moves';

export class BattleScene implements Scene {
  opaque = true;
  fullBleed = true;
  mode: Mode = 'busy';
  sel = 0;
  moveSel = 0;
  msg = '';
  msgShown = 0;
  fx: Fx[] = [];
  shake = 0;
  flashScreen = 0;
  views: Record<Side, SideView>;
  ball: { x: number; y: number; kind: string; rot: number; visible: boolean; open: number } = { x: 0, y: 0, kind: 'esfera', rot: 0, visible: false, open: 0 };
  trainerX = 0;
  trainerVisible = false;
  levelPanel: { name: string; rows: [string, number, number][] } | null = null;
  done!: Promise<BattleResult>;
  private resolveDone!: (r: BattleResult) => void;
  private rects: { r: [number, number, number, number]; id: string }[] = [];
  private waitingAdvance = false;
  private advanceResolve: (() => void) | null = null;
  private introSlide = 1;

  constructor(
    public g: Game,
    public battle: Battle,
    public opts: BattleOpts,
  ) {
    const blank = (): SideView => ({ mon: null, hp: 0, max: 1, xp: 0, visible: false, dx: 0, dy: 0, scale: 1, alpha: 1, white: 0, red: 0, flash: false, level: 1, status: null });
    this.views = { player: blank(), enemy: blank() };
    this.done = new Promise((r) => (this.resolveDone = r));
  }

  // ---------- Layout ----------
  get portrait() {
    return this.g.screen.portrait;
  }
  layout() {
    const W = this.g.W;
    const H = this.g.H;
    const { t, r, b, l } = this.g.safe;
    const panelH = (this.portrait ? Math.max(118, Math.round((H - t - b) * 0.34)) : 62) + b;
    const fieldH = H - panelH;
    const ex = this.portrait ? W * 0.7 : W * 0.7;
    const ey = this.portrait ? fieldH * 0.36 : fieldH * 0.42;
    const px = this.portrait ? W * 0.3 : W * 0.27;
    const py = this.portrait ? fieldH * 0.86 : fieldH * 0.9;
    return { W, H, panelH, fieldH, ex, ey, px, py, t, r, b, l };
  }

  // ---------- Flow ----------
  async run() {
    const b = this.battle;
    const L = this.layout();
    if (this.opts.trainer) {
      this.trainerVisible = true;
      this.trainerX = L.ex;
    }
    // intro slide
    await this.g.tween(700, (t) => (this.introSlide = 1 - ease.outCubic(t)));
    const intro = b.intro();
    await this.play(intro);
    await this.loop();
  }

  private async loop() {
    const b = this.battle;
    for (;;) {
      if (b.phase === 'ended') break;
      if (b.phase === 'learn') {
        await this.handleLearn();
        continue;
      }
      if (b.phase === 'forceSwitch') {
        const idx = await this.pickParty(true);
        await this.play(b.forceSwitch(idx));
        continue;
      }
      // choose
      const action = await this.chooseAction();
      if (!action) continue;
      const ev = b.act(action);
      await this.play(ev);
    }
    await this.finish();
  }

  private async finish() {
    const b = this.battle;
    const s = this.g.state;
    if (b.result === 'caught' && b.caught) {
      const mon = b.caught;
      mon.status = mon.status ?? null;
      const isNew = !s.caught.includes(mon.species);
      const where = addMon(s, mon);
      if (isNew) {
        await this.say(`Os dados de ${species(mon.species).name} foram registrados na Caçadex!`, true);
      }
      if (where === 'box') await this.say(`Sua equipe está cheia. ${displayName(mon)} foi enviado para o PC do Centro de Cura.`, true);
    }
    if (b.moneyEarned) s.money += b.moneyEarned;
    this.resolveDone(b.result ?? 'run');
  }

  private async handleLearn() {
    const b = this.battle;
    const p = b.pendingLearn[0];
    const mon = b.party.find((m) => m.uid === p.uid)!;
    const mv = move(p.moveId);
    await this.say(`${displayName(mon)} quer aprender ${mv.name}.`, true);
    await this.say(`Mas ${displayName(mon)} já conhece quatro golpes.`, true);
    for (;;) {
      const yes = await this.g.yesNo(`Esquecer um golpe para aprender ${mv.name}?`);
      if (yes) {
        const slot = await new Promise<number>((res) => this.g.push(new MoveForgetScene(this.g, mon, p.moveId, res)));
        if (slot >= 0) {
          await this.play(b.resolveLearn(slot));
          return;
        }
      }
      const giveUp = await this.g.yesNo(`Desistir de aprender ${mv.name}?`);
      if (giveUp) {
        await this.play(b.resolveLearn(-1));
        return;
      }
    }
  }

  private pickParty(forced: boolean): Promise<number> {
    return new Promise((res) => {
      const sc = new PartyScene(this.g, {
        mode: forced ? 'forced' : 'battle',
        activeIndex: this.battle.p.index,
        onPick: (i) => {
          this.g.pop(sc);
          res(i);
        },
      });
      this.g.push(sc);
    });
  }

  private chooseAction(): Promise<import('../game/battle').Action | null> {
    return new Promise((res) => {
      this.mode = 'action';
      this.msg = `O que ${displayName(this.battle.pm)} vai fazer?`;
      this.msgShown = 999;
      this.actionResolve = (a) => {
        this.mode = 'busy';
        res(a);
      };
    });
  }
  private actionResolve: ((a: import('../game/battle').Action | null) => void) | null = null;

  // ---------- Input ----------
  update() {
    const inp = this.g.input;
    if (this.waitingAdvance) {
      if (inp.was('a') || inp.was('b') || inp.anyTap()) {
        if (this.msgShown < this.msg.length) this.msgShown = this.msg.length;
        else {
          this.waitingAdvance = false;
          const r = this.advanceResolve;
          this.advanceResolve = null;
          r?.();
        }
      }
      return;
    }
    if (this.mode === 'action') {
      const opts = ['fight', 'bag', 'party', 'run'];
      if (inp.was('left') || inp.was('right')) {
        this.sel ^= 1;
        audio.sfx('select');
      }
      if (inp.was('up') || inp.was('down')) {
        this.sel ^= 2;
        audio.sfx('select');
      }
      let pick: string | null = null;
      for (const r of this.rects) if (inp.tapIn(...r.r)) pick = r.id;
      if (inp.was('a')) pick = opts[this.sel];
      if (pick) this.onAction(pick);
    } else if (this.mode === 'moves') {
      const n = this.battle.pm.moves.length;
      if (inp.was('left') || inp.was('right')) {
        this.moveSel = Math.min(n - 1, this.moveSel ^ 1);
        audio.sfx('select');
      }
      if (inp.was('up') || inp.was('down')) {
        this.moveSel = Math.min(n - 1, this.moveSel ^ 2);
        audio.sfx('select');
      }
      let pick: string | null = null;
      for (const r of this.rects) if (inp.tapIn(...r.r)) pick = r.id;
      if (inp.was('a')) pick = 'm' + this.moveSel;
      if (inp.was('b')) pick = 'back';
      if (pick === 'back') {
        audio.sfx('back');
        this.mode = 'action';
      } else if (pick && pick.startsWith('m')) {
        const i = parseInt(pick.slice(1));
        const ms = this.battle.pm.moves[i];
        if (!ms) return;
        const noPP = this.battle.usableMoves(this.battle.pm).length === 0;
        if (ms.pp <= 0 && !noPP) {
          audio.sfx('bump');
          this.g.toast('Sem PP para este golpe!');
          return;
        }
        audio.sfx('confirm');
        this.actionResolve?.({ kind: 'move', slot: i });
      }
    }
  }

  private async onAction(id: string) {
    audio.sfx('confirm');
    if (id === 'fight') {
      this.mode = 'moves';
      this.moveSel = Math.min(this.moveSel, this.battle.pm.moves.length - 1);
      return;
    }
    if (id === 'run') {
      this.actionResolve?.({ kind: 'run' });
      return;
    }
    if (id === 'party') {
      this.mode = 'busy';
      const idx = await this.pickParty(false);
      if (idx < 0 || idx === this.battle.p.index) {
        if (idx === this.battle.p.index) await this.say(`${displayName(this.battle.pm)} já está em batalha!`, true);
        this.mode = 'action';
        return;
      }
      this.actionResolve?.({ kind: 'switch', index: idx });
      return;
    }
    if (id === 'bag') {
      this.mode = 'busy';
      const r = await new Promise<{ itemId: string; target: number } | null>((res) => {
        const sc = new BagScene(this.g, { mode: 'battle', onUse: (itemId, target) => { this.g.pop(sc); res({ itemId, target }); }, onClose: () => { this.g.pop(sc); res(null); } });
        this.g.push(sc);
      });
      if (!r) {
        this.mode = 'action';
        return;
      }
      const it = r.itemId;
      if (it.endsWith('esfera')) this.actionResolve?.({ kind: 'ball', itemId: it });
      else this.actionResolve?.({ kind: 'item', itemId: it, target: r.target });
    }
  }

  // ---------- Messages ----------
  private say(t: string, wait = false): Promise<void> {
    this.msg = t;
    this.msgShown = 0;
    return new Promise((res) => {
      const start = this.g.time;
      const check = async () => {
        while (this.msgShown < this.msg.length) await this.g.sleep(0);
        if (wait) {
          this.waitingAdvance = true;
          this.advanceResolve = res;
          return;
        }
        // auto advance, tap/A skips
        this.waitingAdvance = true;
        this.advanceResolve = res;
        const len = Math.max(650, Math.min(1400, this.msg.length * 28));
        while (this.waitingAdvance && this.g.time - start < len + this.msg.length * 16) await this.g.sleep(0);
        if (this.waitingAdvance) {
          this.waitingAdvance = false;
          this.advanceResolve = null;
          res();
        }
      };
      check();
    });
  }

  tick(dt: number) {
    if (this.msgShown < this.msg.length) this.msgShown = Math.min(this.msg.length, this.msgShown + dt * 0.07 * (this.g.input.isHeld('a') ? 3 : 1));
    for (const f of this.fx) {
      f.life += dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.vy += f.grav * dt;
      f.rot += f.vr * dt;
    }
    this.fx = this.fx.filter((f) => f.life < f.max);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt);
    if (this.flashScreen > 0) this.flashScreen = Math.max(0, this.flashScreen - dt / 300);
  }

  // ---------- Event playback ----------
  async play(events: BattleEvent[]) {
    for (const e of events) await this.playOne(e);
  }

  private pos(side: Side) {
    const L = this.layout();
    return side === 'player' ? { x: L.px, y: L.py - 40 } : { x: L.ex, y: L.ey - 30 };
  }

  private async playOne(e: BattleEvent) {
    const v = e.t === 'xp' || e.t === 'levelup' || e.t === 'learned' || e.t === 'text' || e.t === 'money' || e.t === 'end' || e.t === 'ball' ? null : this.views[(e as { side: Side }).side];
    switch (e.t) {
      case 'text':
        if (this.levelPanel) {
          await this.say(e.text, true);
          this.levelPanel = null;
        } else await this.say(e.text);
        break;
      case 'send': {
        const sv = this.views[e.side];
        sv.mon = e.mon;
        sv.hp = e.mon.hp;
        sv.max = maxHp(e.mon);
        sv.level = e.mon.level;
        sv.status = e.mon.status;
        const xp = xpToNext(e.mon);
        sv.xp = xp.cur / xp.need;
        if (e.side === 'enemy') markSeen(this.g.state, e.mon.species);
        await this.animSend(e.side);
        audio.cry(species(e.mon.species).dex, species(e.mon.species).stage);
        break;
      }
      case 'withdraw': {
        const sv = this.views[e.side];
        await this.g.tween(300, (t) => {
          sv.red = t;
          sv.scale = 1 - t;
        });
        sv.visible = false;
        sv.red = 0;
        sv.scale = 1;
        break;
      }
      case 'move':
        await this.animMove(e.side, e.moveId);
        break;
      case 'hit': {
        const sv = v!;
        audio.sfx(e.eff > 1 ? 'hitSuper' : e.eff < 1 ? 'hitWeak' : 'hit');
        this.shake = e.eff > 1 || e.crit ? 320 : 160;
        if (e.crit || e.eff > 1) this.flashScreen = 0.6;
        await this.blink(sv);
        await this.animHp(sv, e.hp);
        break;
      }
      case 'hp': {
        const sv = v!;
        if (e.hp > sv.hp) {
          audio.sfx('heal');
          this.burst(this.pos(e.side).x, this.pos(e.side).y, '#8affa8', 14, 'circle', 0.05);
        }
        sv.max = e.maxHp;
        await this.animHp(sv, e.hp);
        break;
      }
      case 'status':
        v!.status = e.status;
        if (e.status) {
          audio.sfx('status');
          this.statusFx(e.side, e.status);
          await this.g.sleep(450);
        }
        break;
      case 'statusTick':
        this.statusFx(e.side, e.status);
        audio.sfx('status');
        await this.g.sleep(500);
        break;
      case 'stat': {
        audio.sfx(e.delta > 0 ? 'stat-up' : 'stat-down');
        const p = this.pos(e.side);
        for (let i = 0; i < 10; i++)
          this.fx.push({ x: p.x - 20 + Math.random() * 40, y: p.y + (e.delta > 0 ? 25 : -25), vx: 0, vy: e.delta > 0 ? -0.06 : 0.06, life: -i * 40, max: 700, color: e.delta > 0 ? '#6ac8ff' : '#ff6a6a', size: 4, shape: 'arrow', rot: e.delta > 0 ? 0 : Math.PI, vr: 0, grav: 0 });
        await this.g.sleep(650);
        break;
      }
      case 'faint': {
        const sv = v!;
        audio.cry(species(sv.mon!.species).dex + 3, 3);
        await this.g.sleep(250);
        audio.sfx('faint');
        await this.g.tween(450, (t) => {
          sv.dy = t * 60;
          sv.alpha = 1 - t;
        });
        sv.visible = false;
        sv.dy = 0;
        sv.alpha = 1;
        break;
      }
      case 'ball':
        await this.animBall(e.ball, e.shakes, e.caught);
        break;
      case 'xp': {
        const pv = this.views.player;
        if (pv.mon && pv.mon.uid === e.uid) {
          const target = e.cur / e.need;
          const from = pv.level < e.level ? 0 : pv.xp;
          if (pv.level === e.level) {
            audio.sfx('xp');
            await this.g.tween(500, (t) => (pv.xp = from + (target - from) * t));
          } else pv.xp = target;
        }
        break;
      }
      case 'levelup': {
        const pv = this.views.player;
        const mon = this.battle.party.find((m) => m.uid === e.uid)!;
        if (pv.mon && pv.mon.uid === e.uid) {
          await this.g.tween(300, (t) => (pv.xp = Math.max(pv.xp, t)));
          pv.level = e.info.level;
          pv.max = e.info.after.hp;
          pv.hp = mon.hp;
          pv.xp = 0;
          this.burst(this.pos('player').x, this.pos('player').y, '#ffe66a', 20, 'star', 0.08);
        }
        await audio.jingleDuck('levelup', (ms) => this.g.sleep(ms));
        const b = e.info.before;
        const a = e.info.after;
        this.levelPanel = {
          name: `${displayName(mon)} • Nv. ${e.info.level}`,
          rows: [['HP', b.hp, a.hp], ['Ataque', b.atk, a.atk], ['Defesa', b.def, a.def], ['At. Esp.', b.spa, a.spa], ['Def. Esp.', b.spd, a.spd], ['Velocidade', b.spe, a.spe]],
        };
        break;
      }
      case 'learned':
        audio.jingle('item');
        break;
      case 'money':
        break;
      case 'end':
        if (e.result === 'win' && this.opts.trainer) {
          audio.music('victory');
          this.trainerVisible = true;
          await this.g.tween(400, (t) => (this.trainerX = this.layout().W + 30 - (this.layout().W + 30 - this.layout().ex) * t));
        } else if (e.result === 'win' || e.result === 'caught') audio.music('victory');
        if (e.result === 'run') audio.sfx('run');
        break;
    }
  }

  private async blink(sv: SideView) {
    for (let i = 0; i < 4; i++) {
      sv.flash = true;
      await this.g.sleep(55);
      sv.flash = false;
      await this.g.sleep(55);
    }
  }

  private async animHp(sv: SideView, to: number) {
    const from = sv.hp;
    const ms = Math.min(900, 250 + Math.abs(to - from) * 12);
    await this.g.tween(ms, (t) => (sv.hp = from + (to - from) * ease.outCubic(t)));
    sv.hp = to;
  }

  private async animSend(side: Side) {
    const sv = this.views[side];
    const p = this.pos(side);
    const L = this.layout();
    if (side === 'enemy' && this.battle.wild) {
      sv.visible = true;
      sv.white = 0;
      sv.scale = 1;
      return;
    }
    // throw a ball, then pop out
    this.ball.visible = true;
    this.ball.kind = 'esfera';
    const sx = side === 'player' ? -10 : L.W + 10;
    const sy = side === 'player' ? L.fieldH * 0.6 : L.ey - 60;
    audio.sfx('throw');
    await this.g.tween(380, (t) => {
      this.ball.x = sx + (p.x - sx) * t;
      this.ball.y = sy + (p.y + 10 - sy) * t - Math.sin(t * Math.PI) * 30;
      this.ball.rot = t * 12;
    });
    this.ball.visible = false;
    audio.sfx('ballOpen');
    this.burst(p.x, p.y + 10, '#ffffff', 16, 'star', 0.09);
    sv.visible = true;
    sv.white = 1;
    await this.g.tween(260, (t) => (sv.scale = 0.2 + 0.8 * ease.outBack(t)));
    await this.g.tween(200, (t) => (sv.white = 1 - t));
    if (side === 'enemy') this.trainerVisible = false;
  }

  private burst(x: number, y: number, color: string, n: number, shape: Fx['shape'], speed: number) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const sp = speed * (0.6 + Math.random() * 0.8);
      this.fx.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0, max: 450 + Math.random() * 200, color, size: 2 + Math.random() * 2.5, shape, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.02, grav: 0 });
    }
  }

  private statusFx(side: Side, st: string) {
    const p = this.pos(side);
    const col = st === 'brn' ? '#ff7a2a' : st === 'psn' ? '#c05aff' : st === 'par' ? '#ffe23a' : '#c8d0ff';
    for (let i = 0; i < 12; i++) {
      this.fx.push({
        x: p.x - 22 + Math.random() * 44, y: p.y + 10 + Math.random() * 20, vx: (Math.random() - 0.5) * 0.02, vy: -0.03 - Math.random() * 0.04,
        life: -i * 30, max: 700, color: col, size: st === 'slp' ? 5 : 3, shape: st === 'par' ? 'bolt' : st === 'slp' ? 'ring' : 'circle', rot: 0, vr: 0, grav: 0,
      });
    }
  }

  private async animMove(side: Side, moveId: string) {
    const mv = move(moveId);
    const me = this.views[side];
    const other: Side = side === 'player' ? 'enemy' : 'player';
    const a = this.pos(side);
    const b = this.pos(other);
    const col = TYPE_INFO[mv.type].color;
    const selfMove = mv.cat === 'status' && (mv.fx?.heal || mv.fx?.stat?.every((s) => s.who === 'self'));
    if (selfMove) {
      audio.sfx('heal');
      for (let i = 0; i < 18; i++) {
        const ang = (i / 18) * Math.PI * 2;
        this.fx.push({ x: a.x + Math.cos(ang) * 30, y: a.y + Math.sin(ang) * 30, vx: -Math.cos(ang) * 0.06, vy: -Math.sin(ang) * 0.06, life: 0, max: 480, color: col, size: 3, shape: 'star', rot: 0, vr: 0.01, grav: 0 });
      }
      await this.g.sleep(500);
      return;
    }
    if (mv.cat === 'fisico') {
      const dir = side === 'player' ? 1 : -1;
      await this.g.tween(130, (t) => {
        me.dx = dir * 18 * t;
        me.dy = -dir * 10 * t;
      });
      this.impact(mv.type, b.x, b.y);
      await this.g.tween(160, (t) => {
        me.dx = dir * 18 * (1 - t);
        me.dy = -dir * 10 * (1 - t);
      });
      await this.g.sleep(120);
      return;
    }
    // special or status at target: projectile
    const n = mv.cat === 'status' ? 8 : 14;
    const dur = 380;
    for (let i = 0; i < n; i++) {
      const delay = i * 22;
      const jitter = () => (Math.random() - 0.5) * 10;
      this.fx.push({
        x: a.x + jitter(), y: a.y + jitter(), vx: (b.x - a.x) / dur, vy: (b.y - a.y) / dur, life: -delay, max: dur, color: col,
        size: 3 + Math.random() * 2, shape: this.shapeFor(mv.type), rot: Math.random() * 6, vr: 0.02, grav: 0,
      });
    }
    audio.sfx('throw');
    await this.g.sleep(dur + n * 10);
    this.impact(mv.type, b.x, b.y);
    await this.g.sleep(200);
  }

  private shapeFor(t: ElementType): Fx['shape'] {
    return t === 'planta' ? 'leaf' : t === 'eletrico' ? 'bolt' : t === 'psiquico' ? 'ring' : t === 'pedra' ? 'square' : t === 'voador' ? 'slash' : t === 'normal' ? 'star' : 'circle';
  }

  private impact(t: ElementType, x: number, y: number) {
    const col = TYPE_INFO[t].color;
    if (t === 'pedra') {
      for (let i = 0; i < 8; i++) this.fx.push({ x: x - 25 + Math.random() * 50, y: y - 70 - Math.random() * 30, vx: 0, vy: 0.05, life: -i * 30, max: 700, color: i % 2 ? '#a88a5a' : '#7a6440', size: 5 + Math.random() * 4, shape: 'square', rot: Math.random() * 3, vr: 0.01, grav: 0.0006 });
    } else if (t === 'eletrico') {
      this.flashScreen = 0.5;
      for (let i = 0; i < 6; i++) this.fx.push({ x: x - 25 + Math.random() * 50, y: y - 20 + Math.random() * 40, vx: 0, vy: 0, life: -i * 40, max: 300, color: '#fff27a', size: 10, shape: 'bolt', rot: Math.random() * 6, vr: 0, grav: 0 });
    } else if (t === 'psiquico') {
      for (let i = 0; i < 4; i++) this.fx.push({ x, y, vx: 0, vy: 0, life: -i * 90, max: 600, color: col, size: 6, shape: 'ring', rot: 0, vr: 0, grav: 0 });
    } else if (t === 'voador' || t === 'inseto') {
      for (let i = 0; i < 3; i++) this.fx.push({ x: x - 10 + i * 10, y, vx: 0, vy: 0, life: -i * 60, max: 320, color: t === 'voador' ? '#ffffff' : col, size: 22, shape: 'slash', rot: -0.8, vr: 0, grav: 0 });
    } else if (t === 'fogo') {
      for (let i = 0; i < 18; i++) this.fx.push({ x: x - 20 + Math.random() * 40, y: y + 15, vx: (Math.random() - 0.5) * 0.03, vy: -0.05 - Math.random() * 0.06, life: -i * 15, max: 600, color: i % 3 ? '#ff7a2a' : '#ffe04a', size: 3 + Math.random() * 3, shape: 'circle', rot: 0, vr: 0, grav: 0 });
    } else if (t === 'agua') {
      for (let i = 0; i < 16; i++) this.fx.push({ x, y, vx: (Math.random() - 0.5) * 0.12, vy: -0.08 - Math.random() * 0.05, life: 0, max: 600, color: i % 2 ? '#8ad0ff' : '#4aa3ff', size: 2.5 + Math.random() * 2, shape: 'circle', rot: 0, vr: 0, grav: 0.0003 });
    } else if (t === 'sombra') {
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2;
        this.fx.push({ x: x + Math.cos(a) * 30, y: y + Math.sin(a) * 30, vx: -Math.cos(a) * 0.07, vy: -Math.sin(a) * 0.07, life: 0, max: 430, color: i % 2 ? '#6a4aaa' : '#2a1a4a', size: 5, shape: 'circle', rot: 0, vr: 0, grav: 0 });
      }
    } else if (t === 'planta') {
      this.burst(x, y, col, 14, 'leaf', 0.08);
    } else {
      this.burst(x, y, '#ffffff', 10, 'star', 0.1);
      this.fx.push({ x, y, vx: 0, vy: 0, life: 0, max: 220, color: '#ffffff', size: 16, shape: 'star', rot: 0, vr: 0, grav: 0 });
    }
  }

  private async animBall(kind: string, shakes: number, caught: boolean) {
    const L = this.layout();
    const ev = this.views.enemy;
    const p = this.pos('enemy');
    this.ball.visible = true;
    this.ball.kind = kind;
    this.ball.open = 0;
    const sx = L.px - 20;
    const sy = L.py - 50;
    audio.sfx('throw');
    await this.g.tween(520, (t) => {
      this.ball.x = sx + (p.x - sx) * t;
      this.ball.y = sy + (p.y - 30 - sy) * t - Math.sin(t * Math.PI) * 50;
      this.ball.rot = t * 18;
    });
    audio.sfx('ballOpen');
    this.ball.open = 1;
    this.burst(p.x, p.y - 30, '#ffffff', 14, 'star', 0.08);
    await this.g.tween(400, (t) => {
      ev.red = t;
      ev.scale = 1 - t;
      ev.dy = -30 * t;
    });
    ev.visible = false;
    ev.scale = 1;
    ev.dy = 0;
    ev.red = 0;
    this.ball.open = 0;
    // drop to ground with bounces
    const groundY = p.y + 26;
    const y0 = this.ball.y;
    await this.g.tween(420, (t) => {
      const b = Math.abs(Math.cos(t * Math.PI * 1.5)) * (1 - t);
      this.ball.y = y0 + (groundY - y0) * ease.inCubic(Math.min(1, t * 1.6)) - b * 12 * (t > 0.6 ? 1 : 0);
    });
    this.ball.y = groundY;
    this.ball.rot = 0;
    await this.g.sleep(350);
    for (let i = 0; i < shakes; i++) {
      audio.sfx('shake');
      await this.g.tween(420, (t) => (this.ball.rot = Math.sin(t * Math.PI * 2) * 0.45));
      this.ball.rot = 0;
      await this.g.sleep(380);
    }
    if (caught) {
      audio.sfx('click');
      for (let i = 0; i < 3; i++) this.fx.push({ x: this.ball.x, y: this.ball.y - 4, vx: (i - 1) * 0.04, vy: -0.06, life: 0, max: 700, color: '#ffe66a', size: 4, shape: 'star', rot: 0, vr: 0.01, grav: 0.00015 });
      await this.g.sleep(300);
      markCaught(this.g.state, this.battle.em.species);
      audio.music(null);
      await audio.jingleDuck('caught', (ms) => this.g.sleep(ms));
    } else {
      audio.sfx('ballOpen');
      this.ball.visible = false;
      this.burst(p.x, groundY - 10, '#ffffff', 12, 'star', 0.08);
      ev.visible = true;
      ev.red = 1;
      await this.g.tween(300, (t) => {
        ev.scale = t;
        ev.red = 1 - t;
      });
    }
  }

  // ---------- Render ----------
  render(x: Ctx) {
    const L = this.layout();
    const night = this.opts.night;
    const sh = this.shake > 0 ? Math.sin(this.g.time / 18) * 2.5 * (this.shake / 300) : 0;
    x.save();
    x.translate(sh, 0);
    x.drawImage(battleBackground(this.opts.bg, L.W, L.fieldH, night), 0, 0);
    this.drawAmbient(x, L.W, L.fieldH);
    const slide = this.introSlide;
    // platforms
    drawPlatform(x, L.ex + slide * L.W * 0.8, L.ey + 6, 52, 13, this.opts.bg, night);
    drawPlatform(x, L.px - slide * L.W * 0.8, L.py + 4, 64, 15, this.opts.bg, night);
    // trainer sprite (enemy side)
    if (this.trainerVisible && this.opts.trainer) {
      const tf = charFrames(this.opts.trainer.look).down[0];
      x.drawImage(tf, this.trainerX + slide * L.W * 0.8 + 18, L.ey - 44, 32, 48);
    }
    if (slide > 0.01 && !this.views.player.visible) {
      const pf = charFrames('player').up[0];
      x.drawImage(pf, L.px - 16 - slide * L.W * 0.8, L.py - 44, 32, 48);
    }
    this.drawMon(x, 'enemy', L.ex + slide * L.W * 0.8, L.ey + 8);
    this.drawMon(x, 'player', L.px, L.py + 6);
    // ball
    if (this.ball.visible) {
      const img = ballIcon(this.ball.kind, 12);
      x.save();
      x.translate(this.ball.x, this.ball.y);
      x.rotate(this.ball.rot);
      x.drawImage(img, -6, -6);
      x.restore();
    }
    this.drawFx(x);
    x.restore();
    if (this.flashScreen > 0) {
      x.fillStyle = `rgba(255,255,255,${this.flashScreen * 0.7})`;
      x.fillRect(0, 0, L.W, L.H);
    }
    this.drawInfo(x, L);
    this.drawPanel(x, L);
    if (this.levelPanel) this.drawLevelPanel(x, L);
  }

  private drawAmbient(x: Ctx, W: number, H: number) {
    const t = this.g.time;
    const bg = this.opts.bg;
    if (bg === 'clareira' || this.opts.night) {
      for (let i = 0; i < 14; i++) {
        const px = (i * 53 + t * 0.008 * (1 + (i % 3))) % W;
        const py = H * 0.2 + ((i * 37) % (H * 0.6)) + Math.sin(t / 700 + i) * 6;
        x.globalAlpha = 0.4 + 0.4 * Math.sin(t / 400 + i);
        x.fillStyle = bg === 'clareira' ? '#f0d0ff' : '#e8ff8a';
        x.fillRect(px, py, 1.5, 1.5);
      }
      x.globalAlpha = 1;
    } else if (!['ginasio', 'lab', 'bosque'].includes(bg)) {
      for (let i = 0; i < 3; i++) {
        const cx = ((t * 0.004 * (i + 1) + i * 150) % (W + 80)) - 40;
        const cy = 14 + i * 12;
        x.fillStyle = 'rgba(255,255,255,0.75)';
        x.beginPath();
        x.ellipse(cx, cy, 16, 4.5, 0, 0, Math.PI * 2);
        x.ellipse(cx + 8, cy - 3, 9, 4, 0, 0, Math.PI * 2);
        x.fill();
      }
    }
  }

  private drawMon(x: Ctx, side: Side, cx: number, baseY: number) {
    const v = this.views[side];
    if (!v.visible || !v.mon) return;
    const sp = creatureSprites(v.mon.species);
    const img = side === 'player' ? sp.back : sp.front;
    const breathe = Math.sin(this.g.time / (side === 'player' ? 420 : 380));
    const s = v.scale;
    const w = img.width * s;
    const h = (img.height + breathe) * s;
    const dx = cx - w / 2 + v.dx;
    const dy = baseY - h + v.dy;
    x.save();
    x.globalAlpha = v.alpha;
    // shadow
    x.fillStyle = 'rgba(0,0,0,0.2)';
    x.beginPath();
    x.ellipse(cx + v.dx, baseY - 2, (img.width * 0.32) * s, 4 * s, 0, 0, Math.PI * 2);
    x.fill();
    if (!v.flash) {
      x.drawImage(img, Math.round(dx * 4) / 4, Math.round(dy * 4) / 4, w, h);
      if (v.white > 0) {
        x.globalAlpha = v.alpha * v.white;
        x.drawImage(whiteOf(img), dx, dy, w, h);
      }
      if (v.red > 0) {
        x.globalAlpha = v.alpha * v.red;
        x.drawImage(redOf(img), dx, dy, w, h);
      }
    }
    x.restore();
  }

  private drawFx(x: Ctx) {
    for (const f of this.fx) {
      if (f.life < 0) continue;
      const k = f.life / f.max;
      x.save();
      x.globalAlpha = Math.max(0, 1 - k * k);
      x.translate(f.x, f.y);
      x.rotate(f.rot);
      x.fillStyle = f.color;
      x.strokeStyle = f.color;
      const glowy = f.shape !== 'square' && f.color !== '#2a1a4a' && f.color !== '#6a4aaa';
      if (glowy) {
        x.globalCompositeOperation = 'lighter';
        const r = Math.max(4, f.size * 2.2);
        const gr = x.createRadialGradient(0, 0, 0, 0, 0, r);
        gr.addColorStop(0, f.color + '88');
        gr.addColorStop(1, f.color + '00');
        x.fillStyle = gr;
        x.fillRect(-r, -r, r * 2, r * 2);
        x.fillStyle = f.color;
      }
      switch (f.shape) {
        case 'circle':
          x.beginPath();
          x.arc(0, 0, f.size * (1 - k * 0.5), 0, Math.PI * 2);
          x.fill();
          break;
        case 'square':
          x.fillRect(-f.size / 2, -f.size / 2, f.size, f.size);
          x.fillStyle = 'rgba(255,255,255,0.4)';
          x.fillRect(-f.size / 2, -f.size / 2, f.size, 1);
          break;
        case 'leaf':
          x.beginPath();
          x.ellipse(0, 0, f.size * 1.3, f.size * 0.6, 0, 0, Math.PI * 2);
          x.fill();
          break;
        case 'ring':
          x.lineWidth = 1.5;
          x.beginPath();
          x.arc(0, 0, f.size + k * 26, 0, Math.PI * 2);
          x.stroke();
          break;
        case 'bolt':
          x.lineWidth = 1.5;
          x.beginPath();
          x.moveTo(-f.size / 2, -f.size);
          x.lineTo(f.size / 3, -f.size / 4);
          x.lineTo(-f.size / 3, f.size / 4);
          x.lineTo(f.size / 2, f.size);
          x.stroke();
          break;
        case 'star':
          x.beginPath();
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4;
            const r = i % 2 ? f.size * 0.4 : f.size;
            x.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          }
          x.fill();
          break;
        case 'slash':
          x.lineWidth = 2;
          x.beginPath();
          x.moveTo(-f.size / 2 * (1 - k), -f.size / 2);
          x.lineTo(f.size / 2, f.size / 2 * (0.2 + k));
          x.stroke();
          break;
        case 'arrow':
          x.beginPath();
          x.moveTo(0, -f.size);
          x.lineTo(f.size, 0);
          x.lineTo(f.size * 0.4, 0);
          x.lineTo(f.size * 0.4, f.size);
          x.lineTo(-f.size * 0.4, f.size);
          x.lineTo(-f.size * 0.4, 0);
          x.lineTo(-f.size, 0);
          x.fill();
          break;
      }
      x.restore();
    }
  }

  private drawInfo(x: Ctx, L: ReturnType<BattleScene['layout']>) {
    const e = this.views.enemy;
    const p = this.views.player;
    const slide = this.introSlide;
    if (e.mon && e.visible) {
      const w = Math.min(118, L.W * 0.46);
      const X = 6 + L.l - slide * 140;
      const Y = 6 + L.t;
      panel(x, X, Y, w, 30, { r: 6 });
      text(x, displayName(e.mon), X + 7, Y + 4, { size: 9, weight: 700 });
      text(x, `Nv${e.level}`, X + w - 7, Y + 4.5, { size: 8, align: 'right', color: C.accent, weight: 700 });
      if (this.battle.wild && this.g.state.caught.includes(e.mon.species)) {
        x.drawImage(ballIcon('esfera', 7), X + w - 36, Y + 5);
      }
      text(x, 'HP', X + 7, Y + 17, { size: 7, color: C.accent, weight: 700 });
      bar(x, X + 20, Y + 18.5, w - 48, 4, e.hp / e.max, hpColor(e.hp / e.max));
      statusBadge(x, e.status, X + w - 25, Y + 16.5);
    }
    if (p.mon && p.visible) {
      const w = Math.min(128, L.W * 0.5);
      const X = L.W - w - 6 - L.r + slide * 140;
      const Y = L.fieldH - (this.portrait ? 44 : 42);
      panel(x, X, Y, w, 38, { r: 6 });
      text(x, displayName(p.mon), X + 7, Y + 4, { size: 9, weight: 700 });
      text(x, `Nv${p.level}`, X + w - 7, Y + 4.5, { size: 8, align: 'right', color: C.accent, weight: 700 });
      text(x, 'HP', X + 7, Y + 16, { size: 7, color: C.accent, weight: 700 });
      bar(x, X + 20, Y + 17.5, w - 48, 4, p.hp / p.max, hpColor(p.hp / p.max));
      statusBadge(x, p.status, X + w - 25, Y + 15.5);
      text(x, `${Math.ceil(p.hp)}/${p.max}`, X + w - 7, Y + 24, { size: 7, align: 'right' });
      text(x, 'XP', X + 7, Y + 30, { size: 6, color: '#6ac8ff', weight: 700 });
      bar(x, X + 20, Y + 31.5, w - 28, 2.5, p.xp, '#4ac0ff');
    }
  }

  private drawPanel(x: Ctx, L: ReturnType<BattleScene['layout']>) {
    const Y = L.fieldH;
    // panel background
    const g = x.createLinearGradient(0, Y, 0, L.H);
    g.addColorStop(0, '#1c2350');
    g.addColorStop(1, '#0e1230');
    x.fillStyle = g;
    x.fillRect(0, Y, L.W, L.panelH);
    x.fillStyle = C.border;
    x.fillRect(0, Y, L.W, 1);
    this.rects = [];
    const pad = 5;
    if (this.mode === 'moves') {
      this.drawMoves(x, L);
      return;
    }
    const showActions = this.mode === 'action';
    const x0 = L.l + pad;
    const innerW = L.W - L.l - L.r - pad * 2;
    // message area
    let msgW = innerW;
    let msgH = L.panelH - L.b - pad * 2;
    if (showActions) {
      if (this.portrait) msgH = 30;
      else msgW = innerW * 0.5;
    }
    panel(x, x0, Y + pad, msgW, msgH, { r: 6, glow: false });
    const lines = wrap(x, this.msg.slice(0, Math.floor(this.msgShown)), msgW - 14, 9);
    lines.slice(0, this.portrait ? 4 : 3).forEach((l, i) => text(x, l, x0 + 7, Y + pad + 6 + i * 11.5, { size: 9 }));
    if (this.waitingAdvance && this.msgShown >= this.msg.length) {
      const bob = Math.sin(this.g.time / 150) * 1.2;
      x.fillStyle = C.accent;
      x.beginPath();
      x.moveTo(x0 + msgW - 12, Y + pad + msgH - 9 + bob);
      x.lineTo(x0 + msgW - 6, Y + pad + msgH - 9 + bob);
      x.lineTo(x0 + msgW - 9, Y + pad + msgH - 5 + bob);
      x.fill();
    }
    if (showActions) {
      const labels: [string, string, string][] = [['fight', 'LUTAR', '#c8402a'], ['bag', 'BOLSA', '#c8902a'], ['party', 'EQUIPE', '#2a9a5a'], ['run', 'FUGIR', '#3a6ac8']];
      let ax: number, ay: number, aw: number, ah: number;
      if (this.portrait) {
        ax = x0;
        ay = Y + pad + msgH + 4;
        aw = innerW;
        ah = L.H - L.b - ay - pad;
      } else {
        ax = x0 + msgW + 4;
        ay = Y + pad;
        aw = innerW - msgW - 4;
        ah = msgH;
      }
      const bw = (aw - 4) / 2;
      const bh = (ah - 4) / 2;
      labels.forEach(([id, lab, col], i) => {
        const bx = ax + (i % 2) * (bw + 4);
        const by = ay + Math.floor(i / 2) * (bh + 4);
        const disabled = id === 'run' && !this.battle.wild;
        button(x, bx, by, bw, bh, lab, { selected: this.sel === i, color: col, size: this.portrait ? 11 : 9, disabled });
        this.rects.push({ r: [bx, by, bw, bh], id });
      });
    }
  }

  private drawMoves(x: Ctx, L: ReturnType<BattleScene['layout']>) {
    const pad = 5;
    const Y = L.fieldH;
    const mon = this.battle.pm;
    const backW = 44;
    const x0 = L.l + pad;
    const innerW = L.W - L.l - L.r - pad * 2;
    const aw = innerW - (this.portrait ? 0 : backW + 4);
    const topH = (this.portrait ? L.panelH - pad * 2 - 22 : L.panelH - pad * 2) - L.b;
    const bw = (aw - 4) / 2;
    const bh = (topH - 4) / 2;
    for (let i = 0; i < 4; i++) {
      const bx = x0 + (i % 2) * (bw + 4);
      const by = Y + pad + Math.floor(i / 2) * (bh + 4);
      const ms = mon.moves[i];
      if (!ms) {
        button(x, bx, by, bw, bh, '—', { disabled: true });
        continue;
      }
      const mv = move(ms.id);
      const info = TYPE_INFO[mv.type];
      const maxPP = mv.pp;
      const low = ms.pp === 0;
      button(x, bx, by, bw, bh, mv.name, { selected: this.moveSel === i, color: info.dark, size: this.portrait ? 10 : 9, sub: `${info.name} · PP ${ms.pp}/${maxPP}`, disabled: low });
      this.rects.push({ r: [bx, by, bw, bh], id: 'm' + i });
    }
    if (this.portrait) {
      const by = Y + L.panelH - L.b - pad - 20;
      const sm = mon.moves[this.moveSel];
      if (sm) {
        const mv = move(sm.id);
        const cat = mv.cat === 'fisico' ? 'Físico' : mv.cat === 'especial' ? 'Especial' : 'Status';
        text(x, `${cat} · Poder ${mv.power || '—'} · Precisão ${mv.acc}`, x0 + 2, by + 5, { size: 7, color: C.muted, maxW: innerW - 60 });
      }
      const bxp = L.W - L.r - pad - 56;
      button(x, bxp, by, 56, 20, '‹ Voltar', { color: '#5a3a6a', size: 8 });
      this.rects.push({ r: [bxp, by, 56, 20], id: 'back' });
    } else {
      const bx = L.W - L.r - pad - backW;
      button(x, bx, Y + pad, backW, topH, '‹', { color: '#5a3a6a', size: 12, sub: 'Voltar' });
      this.rects.push({ r: [bx, Y + pad, backW, topH], id: 'back' });
    }
  }

  private drawLevelPanel(x: Ctx, L: ReturnType<BattleScene['layout']>) {
    const lp = this.levelPanel!;
    const w = 128;
    const h = 16 + lp.rows.length * 11 + 4;
    const X = L.W - w - 6 - L.r;
    const Y = Math.max(4 + L.t, L.fieldH - h - 50);
    panel(x, X, Y, w, h, { r: 6 });
    text(x, lp.name, X + 7, Y + 4, { size: 8, weight: 700, color: C.accent, maxW: w - 12 });
    lp.rows.forEach(([n, a, b], i) => {
      const yy = Y + 16 + i * 11;
      text(x, n, X + 7, yy, { size: 8 });
      text(x, `${a}`, X + 82, yy, { size: 8, align: 'right', color: C.muted });
      text(x, `+${b - a}`, X + w - 7, yy, { size: 8, align: 'right', color: C.good, weight: 700 });
    });
  }
}

const whiteCache = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
const redCache = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
function tinted(src: HTMLCanvasElement, color: string, cache: WeakMap<HTMLCanvasElement, HTMLCanvasElement>) {
  let c = cache.get(src);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const x = c.getContext('2d')!;
  x.drawImage(src, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = color;
  x.fillRect(0, 0, c.width, c.height);
  cache.set(src, c);
  return c;
}
function whiteOf(src: HTMLCanvasElement) {
  return tinted(src, '#ffffff', whiteCache);
}
function redOf(src: HTMLCanvasElement) {
  return tinted(src, '#ff3a5a', redCache);
}

