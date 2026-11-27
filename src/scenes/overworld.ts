import type { Dir } from '../engine';
import { ease } from '../engine';
import { audio } from '../audio';
import type { Game, Scene } from '../game';
import { canvas, ctx2d, hash, type Ctx } from '../gfx/pixel';
import {
  T, TS, TALL_TILES, VARIANTS, tileImage, drawEdges, treeSprite, bushSprite, rockSprite, signSprite, lampSprite, fenceSprite,
  flowerPotSprite, fountainSprite, buildingSprite, furnitureSprite, type BuildingStyle,
} from '../gfx/tiles';
import { charFrames } from '../gfx/chars';
import { maps, isSolidTile, type MapDef, type NpcDef, type Obj } from '../world/maps';
import { createMon, type Mon } from '../game/monster';
import { species } from '../data/species';
import { runScript, trainerBattle } from '../world/scripts';
import { C, text, panel, measure } from '../ui/ui';

export const DV: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

const BUILDINGS: Record<string, BuildingStyle> = {
  casa: { roof: '#d8503a', wall: '#f4e6cc', trim: '#8a5a3a', door: '#8a5a3a', emblem: 'none' },
  casa2: { roof: '#4a8ad0', wall: '#f0e8d8', trim: '#5a4a6a', door: '#6a5a7a', emblem: 'none' },
  casa3: { roof: '#5ab06a', wall: '#f6ecd6', trim: '#6a5a3a', door: '#7a5a3a', emblem: 'none' },
  centro: { roof: '#ff6a8a', wall: '#fff4f4', trim: '#c84a6a', door: '#ff8aa8', emblem: 'heart' },
  mercado: { roof: '#3a8ae8', wall: '#eef4ff', trim: '#2a5aa8', door: '#5aa0ff', emblem: 'ball' },
  lab: { roof: '#8a9ab0', wall: '#f4f6fa', trim: '#5a6a80', door: '#4ab0a0', emblem: 'flask' },
  ginasio: { roof: '#7a4ad8', wall: '#ece4ff', trim: '#4a2a8a', door: '#ffc83a', emblem: 'badge' },
};

interface Actor {
  x: number;
  y: number;
  px: number;
  py: number;
  dir: Dir;
  moving: boolean;
  from: [number, number];
  to: [number, number];
  t: number;
  dur: number;
  anim: number;
  stepFoot: number;
  hop: number;
  look: string;
}

interface NpcRt extends Actor {
  def: NpcDef;
  home: [number, number];
  wait: number;
  bubble: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
  size: number;
  kind: 'dust' | 'leaf' | 'firefly' | 'grass' | 'sparkle';
}

const groundCache = new Map<string, HTMLCanvasElement[]>();

function renderGround(m: MapDef): HTMLCanvasElement[] {
  const c = groundCache.get(m.id);
  if (c) return c;
  const frames: HTMLCanvasElement[] = [];
  const get = (x: number, y: number) => (x < 0 || y < 0 || x >= m.w || y >= m.h ? m.fill : m.ground[y * m.w + x]);
  for (let f = 0; f < 4; f++) {
    const cv = canvas(m.w * TS, m.h * TS);
    const x = ctx2d(cv);
    for (let j = 0; j < m.h; j++)
      for (let i = 0; i < m.w; i++) {
        const t = get(i, j);
        const v = Math.floor(hash(i, j, 99) * VARIANTS);
        x.drawImage(tileImage(t, v, f + ((i + j) % 2)), i * TS, j * TS);
        drawEdges(x, i * TS, j * TS, t, { n: get(i, j - 1), s: get(i, j + 1), e: get(i + 1, j), w: get(i - 1, j) }, v, f);
      }
    frames.push(cv);
  }
  groundCache.set(m.id, frames);
  return frames;
}

function objSprite(o: Obj): HTMLCanvasElement | null {
  switch (o.kind) {
    case 'tree':
      return treeSprite('round', o.v);
    case 'pine':
      return treeSprite('pine', o.v);
    case 'darktree':
      return treeSprite('dark', o.v);
    case 'gladetree':
      return treeSprite('glade', o.v);
    case 'bush':
      return bushSprite();
    case 'rock':
      return rockSprite(o.v);
    case 'sign':
      return signSprite();
    case 'lamp':
      return lampSprite();
    case 'fence':
      return fenceSprite();
    case 'pot':
      return flowerPotSprite();
    case 'fountain':
      return fountainSprite();
    case 'building':
      return buildingSprite(o.id!, o.w, o.h, o.door ? o.door.x - o.x : 0, BUILDINGS[o.id!] ?? BUILDINGS.casa);
    case 'furniture':
      return furnitureSprite(o.id!);
  }
  return null;
}

export class Overworld implements Scene {
  opaque = true;
  fullBleed = true;
  map!: MapDef;
  ground: HTMLCanvasElement[] = [];
  player!: Actor;
  npcs: NpcRt[] = [];
  camX = 0;
  camY = 0;
  busy = false;
  particles: Particle[] = [];
  banner: { text: string; t: number } | null = null;
  menuRect: [number, number, number, number] = [0, 0, 0, 0];
  private holdT = 0;
  private objSolid = new Set<number>();
  private battleFx = 0;
  stepsSinceBattle = 0;

  constructor(public g: Game) {}

  // ------------- Loading -------------
  load(mapId: string, x: number, y: number, dir: Dir) {
    const m = maps()[mapId];
    this.map = m;
    this.ground = renderGround(m);
    this.g.state.map = mapId;
    this.g.state.x = x;
    this.g.state.y = y;
    this.g.state.dir = dir;
    this.player = this.mkActor(x, y, dir, 'player');
    this.objSolid.clear();
    for (const o of m.objects) for (let j = o.y; j < o.y + o.h; j++) for (let i = o.x; i < o.x + o.w; i++) this.objSolid.add(j * m.w + i);
    this.spawnNpcs();
    this.particles = [];
    this.updateCamera(true);
    audio.music(m.music);
    if (m.healSpot) this.g.state.lastHeal = { map: m.id, x: m.healSpot.x, y: m.healSpot.y };
  }

  spawnNpcs() {
    const f = this.g.state.flags;
    this.npcs = this.map.npcs
      .filter((n) => (!n.hideIf || !f[n.hideIf]) && (!n.showIf || f[n.showIf]))
      .map((n) => ({ ...this.mkActor(n.x, n.y, n.dir, n.look), def: n, home: [n.x, n.y] as [number, number], wait: 1000 + Math.random() * 2000, bubble: 0 }));
  }

  private mkActor(x: number, y: number, dir: Dir, look: string): Actor {
    return { x, y, px: x * TS, py: y * TS, dir, moving: false, from: [x, y], to: [x, y], t: 0, dur: 200, anim: 0, stepFoot: 0, hop: 0, look };
  }

  // ------------- Collision -------------
  tileAt(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.map.w || y >= this.map.h) return -1;
    return this.map.ground[y * this.map.w + x];
  }
  objAt(x: number, y: number): Obj | undefined {
    return this.map.objects.find((o) => x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h);
  }
  npcAt(x: number, y: number): NpcRt | undefined {
    return this.npcs.find((n) => (n.x === x && n.y === y) || (n.moving && n.to[0] === x && n.to[1] === y));
  }
  blocked(x: number, y: number, self?: Actor): boolean {
    const t = this.tileAt(x, y);
    if (t < 0) return !this.map.warps.some((w) => w.x === x && w.y === y);
    if (isSolidTile(t)) return true;
    if (this.objSolid.has(y * this.map.w + x)) {
      // doors are walkable
      const o = this.objAt(x, y);
      if (!(o?.door && o.door.x === x && o.door.y === y)) return true;
    }
    const n = this.npcAt(x, y);
    if (n && n !== self) return true;
    if (self !== this.player && this.player.x === x && this.player.y === y) return true;
    if (self !== this.player && this.player.moving && this.player.to[0] === x && this.player.to[1] === y) return true;
    return false;
  }

  // ------------- Movement -------------
  private startMove(a: Actor, dir: Dir, dur: number): boolean {
    a.dir = dir;
    const [dx, dy] = DV[dir];
    const nx = a.x + dx;
    const ny = a.y + dy;
    const t = this.tileAt(nx, ny);
    if (t === T.Ledge) {
      if (dir !== 'down' || this.blocked(nx, ny + 1, a)) return false;
      a.moving = true;
      a.from = [a.x, a.y];
      a.to = [nx, ny + 1];
      a.t = 0;
      a.dur = dur * 2;
      a.hop = 1;
      if (a === this.player) audio.sfx('ledge');
      return true;
    }
    if (this.blocked(nx, ny, a)) return false;
    a.moving = true;
    a.from = [a.x, a.y];
    a.to = [nx, ny];
    a.t = 0;
    a.dur = dur;
    a.hop = 0;
    return true;
  }

  private stepActor(a: Actor, dt: number): boolean {
    if (!a.moving) return false;
    a.t += dt;
    const k = Math.min(1, a.t / a.dur);
    a.px = (a.from[0] + (a.to[0] - a.from[0]) * k) * TS;
    a.py = (a.from[1] + (a.to[1] - a.from[1]) * k) * TS;
    a.anim += dt;
    if (k >= 1) {
      a.moving = false;
      a.x = a.to[0];
      a.y = a.to[1];
      a.px = a.x * TS;
      a.py = a.y * TS;
      a.stepFoot ^= 1;
      a.hop = 0;
      return true;
    }
    return false;
  }

  /** Move an actor through a list of directions (used by scripts). */
  async walk(a: Actor, dirs: Dir[], dur = 220) {
    for (const d of dirs) {
      if (!this.startMove(a, d, dur)) {
        a.dir = d;
        continue;
      }
      while (a.moving) await this.g.sleep(0);
    }
  }

  // ------------- Update -------------
  update(dt: number) {
    const inp = this.g.input;
    this.g.state.playTime += dt / 1000;
    if (this.busy) return;

    // menu
    const [mx, my, mw, mh] = this.menuRect;
    if (inp.was('start') || inp.tapIn(mx - 4, my - 4, mw + 8, mh + 8)) {
      audio.sfx('confirm');
      this.openMenu();
      return;
    }

    const p = this.player;
    if (!p.moving) {
      const jd = inp.joyDir();
      const kd = inp.heldDir();
      const dir = kd ?? jd?.dir ?? null;
      const run = inp.isHeld('run') || inp.isHeld('b') || (jd !== null && jd.mag > 0.92);
      if (dir) {
        if (dir !== p.dir && !jd && this.holdT === 0) {
          p.dir = dir;
          this.holdT = 1;
        } else {
          this.holdT += dt;
          if (jd || this.holdT > 70 || dir === p.dir) {
            if (!this.startMove(p, dir, run ? 115 : 205)) {
              p.dir = dir;
              if (this.g.time % 400 < 20) audio.sfx('bump');
            }
          }
        }
      } else this.holdT = 0;

      if (!p.moving && (inp.was('a') || inp.anyTap())) {
        this.interact();
        return;
      }
    }
    if (this.stepActor(p, dt)) this.onStep();
  }

  tick(dt: number) {
    if (!this.map) return;
    // scripted player movement while a cutscene runs
    if (this.busy && this.player.moving) this.stepActor(this.player, dt);
    // npc wandering
    for (const n of this.npcs) {
      this.stepActor(n, dt);
      if (n.bubble > 0) n.bubble -= dt;
      if (this.busy || n.moving) continue;
      n.wait -= dt;
      if (n.wait > 0) continue;
      n.wait = 1200 + Math.random() * 2600;
      if (n.def.move === 'wander') {
        const dirs: Dir[] = ['up', 'down', 'left', 'right'];
        const d = dirs[Math.floor(Math.random() * 4)];
        const [dx, dy] = DV[d];
        const nx = n.x + dx;
        const ny = n.y + dy;
        if (Math.abs(nx - n.home[0]) <= 2 && Math.abs(ny - n.home[1]) <= 2 && !TALL_TILES.has(this.tileAt(nx, ny)) && !this.isWarp(nx, ny)) this.startMove(n, d, 300);
        else n.dir = d;
      } else if (n.def.move === 'spin') {
        const dirs: Dir[] = ['up', 'down', 'left', 'right'];
        n.dir = dirs[Math.floor(Math.random() * 4)];
      }
    }
    // in-game clock: 1 real second = 1 game minute (full day in 24 minutes)
    if (!this.busy) this.g.state.clock = (this.g.state.clock + dt / 1000) % 1440;
    this.updateCamera(false);
    this.tickParticles(dt);
    if (this.banner) this.banner.t += dt;
  }

  private isWarp(x: number, y: number) {
    return this.map.warps.some((w) => w.x === x && w.y === y);
  }

  updateCamera(snap: boolean) {
    const W = this.g.W;
    const H = this.g.H;
    const mw = this.map.w * TS;
    const mh = this.map.h * TS;
    let cx = this.player.px + 8 - W / 2;
    let cy = this.player.py + 8 - H / 2;
    cx = mw <= W ? (mw - W) / 2 : Math.max(0, Math.min(mw - W, cx));
    cy = mh <= H ? (mh - H) / 2 : Math.max(0, Math.min(mh - H, cy));
    const S = this.g.screen.S;
    if (snap) {
      this.camX = cx;
      this.camY = cy;
    } else {
      this.camX = cx;
      this.camY = cy;
    }
    this.camX = Math.round(this.camX * S) / S;
    this.camY = Math.round(this.camY * S) / S;
  }

  // ------------- Step events -------------
  private async onStep() {
    const p = this.player;
    const s = this.g.state;
    s.x = p.x;
    s.y = p.y;
    s.dir = p.dir;
    const t = this.tileAt(p.x, p.y);
    if (TALL_TILES.has(t)) {
      audio.sfx('grass');
      for (let i = 0; i < 4; i++)
        this.particles.push({ x: p.px + 4 + Math.random() * 8, y: p.py + 10, vx: (Math.random() - 0.5) * 0.04, vy: -0.03 - Math.random() * 0.03, life: 0, max: 350, color: '#7fdc78', size: 1.5, kind: 'grass' });
    } else if (this.map.indoor === false && Math.random() < 0.3) {
      this.particles.push({ x: p.px + 8, y: p.py + 15, vx: 0, vy: -0.005, life: 0, max: 300, color: 'rgba(230,220,190,0.6)', size: 2, kind: 'dust' });
    }
    if (s.repel > 0) {
      s.repel--;
      if (s.repel === 0) this.g.toast('O efeito do Repelente acabou.');
    }
    // warps
    const w = this.map.warps.find((w) => w.x === p.x && w.y === p.y);
    if (w) {
      await this.warp(w.to, w.tx, w.ty, w.dir, w.kind);
      return;
    }
    // triggers
    const tr = this.map.triggers.find((r) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h && !(r.unless && s.flags[r.unless]));
    if (tr) {
      await this.runBusy(() => runScript(this.g, this, tr.script));
      return;
    }
    // trainers
    if (await this.checkTrainers()) return;
    // encounters
    this.stepsSinceBattle++;
    if (TALL_TILES.has(t)) {
      const zone = this.map.zone[p.y * this.map.w + p.x];
      const table = this.map.encounters[zone];
      if (table && this.stepsSinceBattle > 2 && Math.random() < 1 / 9) {
        const mon = this.rollWild(zone);
        if (mon) {
          const lead = s.party.find((m) => m.hp > 0);
          if (s.repel > 0 && lead && mon.level < lead.level) return;
          await this.runBusy(() => this.wildBattle(mon, table.bg));
        }
      }
    }
  }

  isNight(): boolean {
    const c = this.g.state.clock;
    return c >= 19 * 60 || c < 5 * 60;
  }

  rollWild(zone: number): Mon | null {
    const table = this.map.encounters[zone];
    if (!table) return null;
    const night = this.isNight();
    const weights = table.list.map((e) => (night && e.night !== undefined ? e.night : e.w));
    const total = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * total;
    let id = table.list[0].id;
    for (let i = 0; i < weights.length; i++) {
      r -= weights[i];
      if (r < 0) {
        id = table.list[i].id;
        break;
      }
    }
    const lvl = table.min + Math.floor(Math.random() * (table.max - table.min + 1));
    // wild stage-1 creatures past their evolution level appear evolved
    let sp = species(id);
    while (sp.evolvesTo && sp.evolveLevel && lvl >= sp.evolveLevel + 4) sp = species(sp.evolvesTo);
    return createMon(sp.id, lvl);
  }

  async runBusy(fn: () => Promise<void>) {
    this.busy = true;
    try {
      await fn();
    } finally {
      this.busy = false;
      this.g.input.clearAll();
    }
  }

  async wildBattle(mon: Mon, bg: string) {
    const { startBattle } = await import('./battleFlow');
    this.stepsSinceBattle = 0;
    await startBattle(this.g, this, { enemies: [mon], bg });
  }

  async checkTrainers(): Promise<boolean> {
    const s = this.g.state;
    for (const n of this.npcs) {
      const tdef = n.def.trainer;
      if (!tdef || tdef.sight <= 0 || s.defeated[n.def.id]) continue;
      const [dx, dy] = DV[n.dir];
      for (let i = 1; i <= tdef.sight; i++) {
        const tx = n.x + dx * i;
        const ty = n.y + dy * i;
        if (tx === this.player.x && ty === this.player.y) {
          await this.runBusy(async () => {
            n.bubble = 900;
            audio.sfx('spot');
            audio.music(null);
            await this.g.sleep(800);
            const steps: Dir[] = [];
            for (let k = 1; k < i; k++) steps.push(n.dir);
            await this.walk(n, steps, 200);
            this.face(this.player, n);
            await trainerBattle(this.g, this, n);
          });
          return true;
        }
        if (this.blocked(tx, ty, n) && !(tx === this.player.x && ty === this.player.y)) break;
      }
    }
    return false;
  }

  face(a: Actor, target: { x: number; y: number }) {
    const dx = target.x - a.x;
    const dy = target.y - a.y;
    a.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
  }

  async warp(to: string, x: number, y: number, dir: Dir, kind: string) {
    await this.runBusy(async () => {
      if (kind === 'door' || kind === 'mat') audio.sfx('door');
      await this.g.fade(1, kind === 'edge' ? 220 : 260);
      this.load(to, x, y, dir);
      this.g.autosave();
      this.showBanner();
      await this.g.fade(0, 260);
    });
  }

  showBanner() {
    this.banner = { text: this.map.name, t: 0 };
  }

  // ------------- Interaction -------------
  private async interact() {
    const p = this.player;
    const [dx, dy] = DV[p.dir];
    let tx = p.x + dx;
    let ty = p.y + dy;
    let n = this.npcAt(tx, ty);
    const o = this.objAt(tx, ty);
    if (!n && o?.talkThrough) {
      const n2 = this.npcAt(tx + dx, ty + dy);
      if (n2) {
        n = n2;
        tx += dx;
        ty += dy;
      }
    }
    if (n) {
      await this.runBusy(async () => {
        audio.sfx('select');
        if (n.def.move !== 'static' || n.def.trainer || true) this.face(n, p);
        if (n.def.trainer) await trainerBattle(this.g, this, n, true);
        else if (n.def.talk) await runScript(this.g, this, n.def.talk, n);
      });
      return;
    }
    if (o) {
      await this.runBusy(async () => {
        if (o.kind === 'sign' && o.text) {
          audio.sfx('select');
          await this.g.say(o.text);
        } else if (o.kind === 'furniture') {
          const scripts: Record<string, string> = { starterTable: 'starterTable', pc: 'pc', bookshelf: 'livros', tv: 'tv', healer: 'maquina', machine: 'maquina', shelf: 'prateleira', bed: 'cama' };
          const sc = scripts[o.id!];
          if (sc) await runScript(this.g, this, sc);
        } else if (o.kind === 'building' && !(o.door && o.door.x === tx && o.door.y === ty)) {
          // locked houses
        } else if (o.kind === 'building' && o.door && !this.map.warps.some((w) => w.x === o.door!.x && w.y === o.door!.y)) {
          await this.g.say('A porta está trancada.');
        } else if (o.kind === 'fountain') await this.g.say('Uma fonte de água cristalina. Dizem que dá sorte nas caçadas!');
      });
    }
  }

  openMenu() {
    import('./menus').then(({ StartMenu }) => {
      this.busy = true;
      const m = new StartMenu(this.g, this, () => {
        this.busy = false;
      });
      this.g.push(m);
    });
  }

  // ------------- Particles -------------
  private tickParticles(dt: number) {
    const night = this.lightLevel().dark > 0.25;
    if (!this.map.indoor) {
      const viewTiles = (this.g.W * this.g.H) / 256;
      if (night && this.particles.filter((q) => q.kind === 'firefly').length < viewTiles / 18) {
        this.particles.push({ x: this.camX + Math.random() * this.g.W, y: this.camY + Math.random() * this.g.H, vx: (Math.random() - 0.5) * 0.01, vy: (Math.random() - 0.5) * 0.01, life: 0, max: 4000 + Math.random() * 3000, color: '#e8ff8a', size: 1.2, kind: 'firefly' });
      }
      const pt = this.tileAt(this.player.x, this.player.y);
      const forest = pt === T.Forest || pt === T.TallDark || pt === T.Glade || pt === T.TallGlade;
      if (forest && Math.random() < dt / 500) {
        this.particles.push({ x: this.camX + Math.random() * this.g.W, y: this.camY - 4, vx: 0.01 + Math.random() * 0.01, vy: 0.02 + Math.random() * 0.01, life: 0, max: 6000, color: pt === T.Glade || pt === T.TallGlade ? '#e0b8ff' : '#8ad86a', size: 1.6, kind: 'leaf' });
      }
    }
    for (const q of this.particles) {
      q.life += dt;
      q.x += q.vx * dt + (q.kind === 'leaf' ? Math.sin(q.life / 300) * 0.15 : 0);
      q.y += q.vy * dt;
      if (q.kind === 'firefly') {
        q.vx += (Math.random() - 0.5) * 0.002;
        q.vy += (Math.random() - 0.5) * 0.002;
        q.vx *= 0.98;
        q.vy *= 0.98;
      }
    }
    this.particles = this.particles.filter((q) => q.life < q.max);
  }

  // ------------- Lighting -------------
  lightLevel(): { dark: number; tint: string } {
    if (this.map.indoor) return { dark: 0, tint: '#ffffff' };
    const m = this.g.state.clock / 60;
    // keyframes: hour -> [r,g,b] multiply color
    const keys: [number, [number, number, number]][] = [
      [0, [70, 80, 150]], [4.5, [70, 80, 150]], [6, [255, 190, 200]], [7.5, [255, 255, 255]], [16.5, [255, 255, 255]],
      [18, [255, 190, 140]], [19.5, [120, 100, 170]], [21, [70, 80, 150]], [24, [70, 80, 150]],
    ];
    let a = keys[0];
    let b = keys[1];
    for (let i = 0; i < keys.length - 1; i++)
      if (m >= keys[i][0] && m < keys[i + 1][0]) {
        a = keys[i];
        b = keys[i + 1];
      }
    const t = (m - a[0]) / (b[0] - a[0] || 1);
    const c = a[1].map((v, i) => Math.round(v + (b[1][i] - v) * t));
    const dark = 1 - (c[0] + c[1] + c[2]) / 765;
    return { dark, tint: `rgb(${c[0]},${c[1]},${c[2]})` };
  }

  // ------------- Render -------------
  render(x: Ctx) {
    const W = this.g.W;
    const H = this.g.H;
    const cx = this.camX;
    const cy = this.camY;
    const frame = Math.floor(this.g.time / 280) % 4;
    x.fillStyle = this.map.indoor ? '#0b0e1c' : '#2e7e3e';
    x.fillRect(0, 0, W, H);
    // ground
    const g = this.ground[frame];
    const sx = Math.max(0, Math.floor(cx));
    const sy = Math.max(0, Math.floor(cy));
    const sw = Math.min(g.width - sx, Math.ceil(W) + 2);
    const sh = Math.min(g.height - sy, Math.ceil(H) + 2);
    if (sw > 0 && sh > 0) x.drawImage(g, sx, sy, sw, sh, sx - cx, sy - cy, sw, sh);

    // drawables sorted by bottom y
    type D = { y: number; draw: () => void };
    const list: D[] = [];
    const vx0 = cx - 48;
    const vx1 = cx + W + 48;
    const vy0 = cy - 48;
    const vy1 = cy + H + 64;
    for (const o of this.map.objects) {
      const ox = o.x * TS;
      const oy = o.y * TS;
      if (ox + o.w * TS < vx0 || ox > vx1 || oy + o.h * TS < vy0 || oy > vy1) continue;
      const spr = objSprite(o);
      if (!spr) continue;
      const bottom = (o.y + o.h) * TS;
      const dx = ox + (o.w * TS - spr.width) / 2 - cx;
      const dy = bottom - spr.height - cy + (o.kind === 'tree' || o.kind === 'pine' || o.kind === 'darktree' || o.kind === 'gladetree' ? 2 : 0);
      list.push({
        y: bottom - (o.kind === 'furniture' && o.talkThrough ? 8 : 0),
        draw: () => {
          if (o.kind !== 'building' && o.kind !== 'furniture' && o.kind !== 'fence') {
            x.fillStyle = 'rgba(10,30,20,0.25)';
            x.beginPath();
            x.ellipse(ox + (o.w * TS) / 2 - cx, bottom - 3 - cy, (o.w * TS) / 2.4, 3.5, 0, 0, Math.PI * 2);
            x.fill();
          }
          x.drawImage(spr, Math.round(dx), Math.round(dy));
          if (o.kind === 'fountain') this.drawFountainSpray(x, ox + (o.w * TS) / 2 - cx, dy + 4);
        },
      });
    }
    const actors: Actor[] = [...this.npcs, this.player];
    for (const a of actors) {
      list.push({ y: a.py + TS + 0.5, draw: () => this.drawActor(x, a) });
    }
    list.sort((a, b) => a.y - b.y);
    for (const d of list) d.draw();

    // grass overlay on actors standing in tall grass
    for (const a of actors) {
      const tx = Math.round(a.px / TS);
      const ty = Math.round(a.py / TS);
      const t = this.tileAt(tx, ty);
      if (TALL_TILES.has(t) && !a.moving) {
        const v = Math.floor(hash(tx, ty, 99) * VARIANTS);
        const img = tileImage(t, v, frame + ((tx + ty) % 2));
        x.drawImage(img, 0, 9, 16, 7, tx * TS - cx, ty * TS + 9 - cy, 16, 7);
      } else if (a.moving && TALL_TILES.has(this.tileAt(a.to[0], a.to[1]))) {
        const k = Math.min(1, a.t / a.dur);
        if (k > 0.5) {
          const v = Math.floor(hash(a.to[0], a.to[1], 99) * VARIANTS);
          x.drawImage(tileImage(this.tileAt(a.to[0], a.to[1]), v, frame), 0, 11, 16, 5, a.to[0] * TS - cx, a.to[1] * TS + 11 - cy, 16, 5);
        }
      }
    }

    // particles below lighting
    for (const q of this.particles) {
      if (q.kind === 'firefly') continue;
      const a = 1 - q.life / q.max;
      x.globalAlpha = Math.max(0, a);
      x.fillStyle = q.color;
      x.fillRect(q.x - cx, q.y - cy, q.size, q.size);
    }
    x.globalAlpha = 1;

    this.drawLighting(x);

    for (const q of this.particles) {
      if (q.kind !== 'firefly') continue;
      const a = Math.sin((q.life / q.max) * Math.PI) * (0.6 + 0.4 * Math.sin(q.life / 200));
      x.globalAlpha = Math.max(0, a);
      const gr = x.createRadialGradient(q.x - cx, q.y - cy, 0, q.x - cx, q.y - cy, 4);
      gr.addColorStop(0, 'rgba(230,255,140,0.9)');
      gr.addColorStop(1, 'rgba(230,255,140,0)');
      x.fillStyle = gr;
      x.fillRect(q.x - cx - 4, q.y - cy - 4, 8, 8);
    }
    x.globalAlpha = 1;

    // exclamation bubbles
    for (const n of this.npcs)
      if (n.bubble > 0) {
        const bx = n.px - cx + 8;
        const by = n.py - cy - 16 - Math.min(4, (900 - n.bubble) / 30);
        panel(x, bx - 5, by - 4, 10, 12, { r: 3, fill: '#ffffff', border: '#3a3a5a', glow: false });
        text(x, '!', bx, by - 2, { size: 9, align: 'center', color: '#e8403a', weight: 700, shadow: false });
      }

    this.drawHud(x);
    if (this.battleFx > 0) this.drawBattleTransition(x, this.battleFx);
  }

  private drawFountainSpray(x: Ctx, cx: number, top: number) {
    const t = this.g.time / 120;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + t * 0.2;
      const r = 4 + ((t + i * 3) % 6);
      x.fillStyle = 'rgba(200,235,255,0.8)';
      x.fillRect(cx + Math.cos(a) * r, top + 6 + Math.sin(a) * r * 0.4 - ((t * 2 + i) % 4), 1, 1);
    }
  }

  private drawActor(x: Ctx, a: Actor) {
    const frames = charFrames(a.look)[a.dir];
    let f = 0;
    if (a.moving) {
      const k = a.t / a.dur;
      f = k > 0.25 && k < 0.75 ? 1 + a.stepFoot : 0;
    }
    const hop = a.hop ? -Math.sin(Math.min(1, a.t / a.dur) * Math.PI) * 8 : 0;
    const dx = Math.round((a.px - this.camX) * this.g.screen.S) / this.g.screen.S;
    const dy = Math.round((a.py - this.camY) * this.g.screen.S) / this.g.screen.S;
    x.fillStyle = 'rgba(10,20,30,0.3)';
    x.beginPath();
    x.ellipse(dx + 8, dy + 14.5, 5.5, 2.2, 0, 0, Math.PI * 2);
    x.fill();
    x.drawImage(frames[f], dx, dy - 9 + hop);
  }

  private drawLighting(x: Ctx) {
    const { dark, tint } = this.lightLevel();
    if (dark < 0.02) return;
    const W = this.g.W;
    const H = this.g.H;
    x.save();
    x.globalCompositeOperation = 'multiply';
    x.fillStyle = tint;
    x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'lighter';
    const glow = (gx: number, gy: number, r: number, col: string, a: number) => {
      const gr = x.createRadialGradient(gx, gy, 0, gx, gy, r);
      gr.addColorStop(0, col.replace('A', String(a)));
      gr.addColorStop(1, col.replace('A', '0'));
      x.fillStyle = gr;
      x.fillRect(gx - r, gy - r, r * 2, r * 2);
    };
    const k = Math.min(1, dark * 1.8);
    for (const o of this.map.objects) {
      const ox = o.x * TS - this.camX;
      const oy = o.y * TS - this.camY;
      if (ox < -60 || oy < -60 || ox > W + 60 || oy > H + 60) continue;
      if (o.kind === 'lamp') {
        const fl = 0.9 + Math.sin(this.g.time / 90 + o.x) * 0.05;
        glow(ox + 8, oy - 10, 40, 'rgba(255,200,110,A)', 0.55 * k * fl);
        glow(ox + 8, oy - 10, 8, 'rgba(255,240,200,A)', 0.8 * k);
      } else if (o.kind === 'building') {
        const roofH = Math.floor((o.h * 16 + 8) * 0.5);
        const top = (o.y + o.h) * TS - (o.h * 16 + 8) - this.camY;
        for (let wx = 8; wx < o.w * 16 - 16; wx += 24) {
          const doorX = (o.door?.x ?? 0) - o.x;
          if (Math.abs(wx + 6 - (doorX * 16 + 8)) < 16) continue;
          glow(ox + wx + 6, top + roofH + 13, 18, 'rgba(255,210,120,A)', 0.45 * k);
        }
      }
    }
    // player lantern glow at night
    glow(this.player.px - this.camX + 8, this.player.py - this.camY + 6, 34, 'rgba(255,230,180,A)', 0.18 * k);
    x.restore();
  }

  private drawHud(x: Ctx) {
    const W = this.g.W;
    // menu button
    const label = 'MENU';
    const w = measure(x, label, 8, 700) + 18;
    const sf = this.g.safe;
    this.menuRect = [W - w - 6 - sf.r, 6 + sf.t, w, 18];
    panel(x, this.menuRect[0], this.menuRect[1], this.menuRect[2], this.menuRect[3], { r: 8 });
    for (let i = 0; i < 3; i++) {
      x.fillStyle = C.accent;
      x.fillRect(this.menuRect[0] + 6, this.menuRect[1] + 6 + i * 2.5, 5, 1.2);
    }
    text(x, label, this.menuRect[0] + 14, this.menuRect[1] + 4.5, { size: 8, weight: 700 });
    // clock
    if (!this.map.indoor) {
      const c = Math.floor(this.g.state.clock);
      const hh = String(Math.floor(c / 60)).padStart(2, '0');
      const mm = String(c % 60).padStart(2, '0');
      const night = this.isNight();
      const s = `${night ? '☾' : '☀'} ${hh}:${mm}`;
      const cw = measure(x, s, 8, 700) + 12;
      panel(x, 6 + sf.l, 6 + sf.t, cw, 18, { r: 9 });
      text(x, s, 12 + sf.l, 10 + sf.t, { size: 8, weight: 700, color: night ? '#b8c4ff' : C.accent });
    }
    // area banner
    if (this.banner && this.banner.t < 2600) {
      const t = this.banner.t;
      const k = t < 300 ? ease.outCubic(t / 300) : t > 2200 ? 1 - (t - 2200) / 400 : 1;
      const bw = measure(x, this.banner.text, 11, 700) + 30;
      const by = 30 + sf.t - (1 - k) * 30;
      x.globalAlpha = Math.max(0, k);
      panel(x, (W - bw) / 2, by, bw, 22, { r: 4 });
      text(x, this.banner.text, W / 2, by + 5, { size: 11, align: 'center', weight: 700, color: C.accent });
      x.globalAlpha = 1;
    }
    // joystick ring (subtle)
    const j = this.g.input.joy;
    if (j.active && j.moved && !this.busy) {
      x.globalAlpha = 0.22;
      x.strokeStyle = '#ffffff';
      x.lineWidth = 1.5;
      x.beginPath();
      x.arc(j.ox, j.oy, 26, 0, Math.PI * 2);
      x.stroke();
      x.globalAlpha = 0.35;
      x.fillStyle = '#ffffff';
      x.beginPath();
      x.arc(j.x, j.y, 9, 0, Math.PI * 2);
      x.fill();
      x.globalAlpha = 1;
    }
  }

  // ------------- Battle transition -------------
  async battleTransition() {
    audio.sfx('encounter');
    for (let i = 0; i < 3; i++) {
      await this.g.fade(0.7, 70, '#ffffff');
      await this.g.fade(0, 70, '#ffffff');
    }
    this.battleFx = 0.001;
    await this.g.tween(650, (t) => (this.battleFx = t));
  }
  clearTransition() {
    this.battleFx = 0;
  }

  private drawBattleTransition(x: Ctx, t: number) {
    const W = this.g.W;
    const H = this.g.H;
    const n = 12;
    x.fillStyle = '#0b0e1c';
    for (let i = 0; i < n; i++) {
      const h = H / n;
      const k = Math.max(0, Math.min(1, t * 1.6 - (i % 2 ? 0.1 : 0) - (i / n) * 0.5));
      const w = W * ease.inOut(k);
      if (i % 2) x.fillRect(W - w, i * h, w, h + 0.5);
      else x.fillRect(0, i * h, w, h + 0.5);
    }
  }
}
