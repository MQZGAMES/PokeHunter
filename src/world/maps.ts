import type { Dir } from '../engine';
import { T, TALL_TILES, SOLID_TILES } from '../gfx/tiles';

export type ObjKind =
  | 'tree' | 'pine' | 'darktree' | 'gladetree' | 'bush' | 'rock' | 'sign' | 'lamp' | 'fence' | 'pot' | 'fountain'
  | 'building' | 'furniture';

export interface Obj {
  kind: ObjKind;
  x: number;
  y: number;
  w: number;
  h: number;
  v: number;
  id?: string; // building key or furniture kind
  text?: string; // sign text
  talkThrough?: boolean;
  door?: { x: number; y: number };
}

export interface TrainerDef {
  name: string;
  title: string;
  team: [string, number][];
  reward: number;
  intro: string;
  lose: string;
  after: string;
  bg: string;
  sight: number;
  isLeader?: boolean;
  isRival?: boolean;
}

export interface NpcDef {
  id: string;
  look: string;
  x: number;
  y: number;
  dir: Dir;
  move?: 'static' | 'wander' | 'spin';
  talk?: string; // script id or plain text
  trainer?: TrainerDef;
  hideIf?: string; // flag
  showIf?: string; // flag
}

export interface Warp {
  x: number;
  y: number;
  to: string;
  tx: number;
  ty: number;
  dir: Dir;
  /** door warps play a door sound/fade, edge warps scroll */
  kind: 'door' | 'edge' | 'mat';
}

export interface EncounterTable {
  name: string;
  min: number;
  max: number;
  bg: string;
  list: { id: string; w: number; night?: number }[];
}

export interface MapDef {
  id: string;
  name: string;
  w: number;
  h: number;
  ground: Uint8Array;
  zone: Uint8Array;
  objects: Obj[];
  npcs: NpcDef[];
  warps: Warp[];
  encounters: Record<number, EncounterTable>;
  triggers: { x: number; y: number; w: number; h: number; script: string; unless?: string }[];
  indoor: boolean;
  music: string;
  fill: number; // tile used outside bounds
  healSpot?: { x: number; y: number };
}

class B {
  ground: Uint8Array;
  zone: Uint8Array;
  objects: Obj[] = [];
  npcs: NpcDef[] = [];
  warps: Warp[] = [];
  constructor(public w: number, public h: number, base: T) {
    this.ground = new Uint8Array(w * h).fill(base);
    this.zone = new Uint8Array(w * h);
  }
  in(x: number, y: number) {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }
  set(x: number, y: number, t: T) {
    if (this.in(x, y)) this.ground[y * this.w + x] = t;
  }
  get(x: number, y: number) {
    return this.in(x, y) ? this.ground[y * this.w + x] : -1;
  }
  rect(x: number, y: number, w: number, h: number, t: T) {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, t);
  }
  /** Tall grass patch with an encounter zone */
  grass(x: number, y: number, w: number, h: number, zone: number, t: T = T.Tall) {
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) {
        if (!this.in(i, j)) continue;
        this.set(i, j, t);
        this.zone[j * this.w + i] = zone;
      }
  }
  /** blobby organic patch */
  blobGrass(cx: number, cy: number, rx: number, ry: number, zone: number, t: T = T.Tall, seed = 1) {
    for (let j = Math.floor(cy - ry); j <= cy + ry; j++)
      for (let i = Math.floor(cx - rx); i <= cx + rx; i++) {
        const d = ((i - cx) / rx) ** 2 + ((j - cy) / ry) ** 2;
        const n = Math.sin(i * 1.7 + seed) * Math.cos(j * 1.3 + seed) * 0.25;
        if (d < 1 + n) this.grass(i, j, 1, 1, zone, t);
      }
  }
  blob(cx: number, cy: number, rx: number, ry: number, t: T, seed = 1) {
    for (let j = Math.floor(cy - ry); j <= cy + ry; j++)
      for (let i = Math.floor(cx - rx); i <= cx + rx; i++) {
        const d = ((i - cx) / rx) ** 2 + ((j - cy) / ry) ** 2;
        const n = Math.sin(i * 1.3 + seed) * Math.cos(j * 1.1 + seed) * 0.2;
        if (d < 1 + n) this.set(i, j, t);
      }
  }
  obj(o: Omit<Obj, 'v'> & { v?: number }) {
    this.objects.push({ v: (o.x * 7 + o.y * 13) % 5, ...o });
  }
  tree(x: number, y: number, kind: ObjKind = 'tree') {
    this.obj({ kind, x, y, w: 2, h: 2 });
  }
  /** fill a rect with a grid of 2x2 trees, skipping cells where keep() is true */
  forest(x: number, y: number, w: number, h: number, kind: ObjKind = 'tree', keep?: (x: number, y: number) => boolean) {
    for (let j = y; j + 1 < y + h + 1 && j < y + h; j += 2)
      for (let i = x; i < x + w; i += 2) {
        if (keep && (keep(i, j) || keep(i + 1, j) || keep(i, j + 1) || keep(i + 1, j + 1))) continue;
        this.tree(i, j, kind);
      }
  }
  building(key: string, x: number, y: number, w: number, h: number, doorCol: number, to: string, tx: number, ty: number) {
    const door = { x: x + doorCol, y: y + h - 1 };
    this.obj({ kind: 'building', id: key, x, y, w, h, door });
    if (to) this.warps.push({ x: door.x, y: door.y, to, tx, ty, dir: 'up', kind: 'door' });
  }
  sign(x: number, y: number, text: string) {
    this.obj({ kind: 'sign', x, y, w: 1, h: 1, text });
  }
  furn(id: string, x: number, y: number, w: number, h: number, talkThrough = false) {
    this.obj({ kind: 'furniture', id, x, y, w, h, talkThrough });
  }
  remove(x: number, y: number, w: number, h: number) {
    this.objects = this.objects.filter((o) => o.x + o.w <= x || o.x >= x + w || o.y + o.h <= y || o.y >= y + h);
  }
}

// ---------------- Vila Aurora ----------------
function cidade(): MapDef {
  const b = new B(36, 30, T.Grass);
  // paths
  b.rect(17, 0, 2, 20, T.Path);
  b.rect(5, 8, 25, 2, T.Path);
  b.rect(7, 16, 22, 2, T.Path);
  b.rect(13, 9, 10, 7, T.Pave);
  b.rect(6, 8, 2, 1, T.Path);
  // pond
  b.blob(12.5, 4.6, 3.1, 2.1, T.Water, 2);
  // flowers
  for (const [x, y] of [[3, 10], [4, 10], [3, 11], [10, 11], [11, 11], [30, 10], [31, 10], [31, 11], [21, 19], [22, 19], [13, 19], [14, 19], [9, 26], [10, 26], [25, 26], [26, 26], [31, 18], [32, 18], [32, 19]] as [number, number][])
    b.set(x, y, T.Flowers);
  // border trees
  b.forest(0, 0, 36, 2, 'tree', (x) => x >= 16 && x <= 19);
  b.forest(0, 28, 36, 2);
  b.forest(0, 2, 2, 26);
  b.forest(34, 2, 2, 26);
  // buildings
  b.building('casa', 4, 4, 5, 4, 2, 'casa', 4, 6);
  b.building('lab', 22, 3, 8, 5, 4, 'lab', 6, 9);
  b.building('centro', 5, 12, 7, 4, 3, 'centro', 6, 8);
  b.building('mercado', 23, 12, 6, 4, 3, 'mercado', 5, 7);
  b.building('ginasio', 13, 20, 10, 6, 5, 'ginasio', 6, 13);
  b.building('casa2', 3, 21, 5, 4, 2, '', 0, 0);
  b.building('casa3', 28, 21, 5, 4, 2, '', 0, 0);
  b.rect(18, 26, 1, 1, T.Path);
  b.rect(5, 25, 1, 2, T.Path);
  b.rect(30, 25, 1, 2, T.Path);
  b.rect(5, 26, 26, 1, T.Path);
  b.rect(8, 16, 1, 1, T.Path);
  b.rect(26, 16, 1, 1, T.Path);
  b.rect(26, 8, 1, 1, T.Path);
  b.rect(6, 8, 1, 1, T.Path);
  b.obj({ kind: 'fountain', x: 16, y: 11, w: 4, h: 2 });
  for (const [x, y] of [[15, 7], [20, 7], [12, 15], [23, 15], [16, 19], [20, 19], [10, 10], [25, 10]] as [number, number][])
    b.obj({ kind: 'lamp', x, y, w: 1, h: 1 });
  // fences around home garden
  for (let x = 2; x <= 9; x++) if (x !== 6) b.obj({ kind: 'fence', x, y: 10, w: 1, h: 1 });
  for (const [x, y] of [[9, 4], [9, 5], [31, 5], [32, 5], [11, 20], [24, 20]] as [number, number][]) b.obj({ kind: 'bush', x, y, w: 1, h: 1 });
  b.obj({ kind: 'pot', x: 12, y: 13, w: 1, h: 1 });
  b.obj({ kind: 'pot', x: 22, y: 13, w: 1, h: 1 });
  b.sign(15, 3, 'VILA AURORA\nOnde toda caçada começa.');
  b.sign(20, 2, 'Norte: MATA SELVAGEM\nCuidado: criaturas na grama alta!');
  b.sign(9, 7, 'Casa do Caçador');
  b.sign(21, 7, 'LABORATÓRIO DO PROF. IPÊ');
  b.sign(12, 16, 'CENTRO DE CURA\nCriaturas curadas de graça!');
  b.sign(22, 16, 'MERCADO AURORA\nEsferas, poções e muito mais.');
  b.sign(20, 26, 'GINÁSIO AURORA\nLíder: Íris, a Tempestade Serena.');
  // edge warp north
  for (let x = 16; x <= 19; x++) b.warps.push({ x, y: 0, to: 'mata', tx: x + 4, ty: 62, dir: 'up', kind: 'edge' });
  // NPCs
  b.npcs.push(
    { id: 'guarda', look: 'guard', x: 15, y: 2, dir: 'right', move: 'static', talk: 'guarda' },
    { id: 'menino', look: 'kid', x: 14, y: 17, dir: 'down', move: 'wander', talk: 'Dica de caçador: enfraqueça a criatura antes de lançar a Esfera! Se ela estiver dormindo ou paralisada, fica ainda mais fácil.' },
    { id: 'vovo', look: 'oldman', x: 21, y: 12, dir: 'left', move: 'spin', talk: 'Na Mata Selvagem as criaturas mudam com a hora do dia. À noite, as de Sombra saem para brincar...' },
    { id: 'moca', look: 'girl', x: 28, y: 17, dir: 'left', move: 'wander', talk: 'Quanto mais fundo na mata, mais fortes as criaturas. A Clareira Antiga, bem ao norte, é só para caçadores experientes!' },
    { id: 'garota', look: 'lass', x: 9, y: 19, dir: 'up', move: 'wander', talk: 'Criaturas que vencem batalhas sobem de nível, aprendem golpes novos e até evoluem! Os PP mostram quantas vezes cada golpe ainda pode ser usado.' },
  );
  return finalize({ id: 'cidade', name: 'Vila Aurora', w: b.w, h: b.h, ground: b.ground, zone: b.zone, objects: b.objects, npcs: b.npcs, warps: b.warps, encounters: {}, triggers: [{ x: 16, y: 1, w: 4, h: 1, script: 'bloqueio', unless: 'starter' }], indoor: false, music: 'town', fill: T.Grass });
}

// ---------------- Mata Selvagem ----------------
function mata(): MapDef {
  const W = 44;
  const H = 64;
  const b = new B(W, H, T.Grass);
  // regions ground
  // regions with organic, noisy borders
  const wob = (x: number, y: number) => Math.sin(x * 0.9) * 1.2 + Math.cos(y * 0.7 + x * 0.3) * 1.1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const n = wob(x, y);
      if (y + n >= 17 && y + n < 36) b.set(x, y, T.Forest); // bosque
      if (x + n < 20 && y - n < 30) b.set(x, y, T.Gravel); // encosta (west/north-west)
      if (x - n >= 20 && y + n < 16) b.set(x, y, T.Glade); // clareira (north-east)
    }
  // main path from south entrance going north
  const path: [number, number][] = [];
  const line = (x0: number, y0: number, x1: number, y1: number) => {
    const dx = Math.sign(x1 - x0);
    const dy = Math.sign(y1 - y0);
    let x = x0;
    let y = y0;
    path.push([x, y]);
    while (x !== x1 || y !== y1) {
      if (x !== x1) x += dx;
      else y += dy;
      path.push([x, y]);
    }
  };
  line(21, 63, 21, 54);
  line(21, 54, 12, 54);
  line(12, 54, 12, 44);
  line(12, 44, 24, 44);
  line(24, 44, 24, 36);
  line(24, 36, 16, 36);
  line(16, 36, 16, 26);
  line(16, 26, 26, 26);
  line(26, 26, 26, 18);
  line(26, 18, 30, 18);
  line(30, 18, 30, 8);
  line(16, 30, 9, 30);
  line(9, 30, 9, 12);
  for (const [x, y] of path) b.rect(x, y, 2, 2, T.Path);
  // A: Campina (south)
  b.blobGrass(31, 57, 6, 4, 1, T.Tall, 1);
  b.blobGrass(14, 59, 5, 3, 1, T.Tall, 2);
  b.blobGrass(6, 49, 4, 4, 1, T.Tall, 3);
  b.blobGrass(19, 48, 4, 2.5, 1, T.Tall, 4);
  for (const [x, y] of [[26, 60], [27, 60], [8, 56], [9, 56], [35, 50], [36, 50], [3, 44], [4, 44]] as [number, number][]) b.set(x, y, T.Flowers);
  // ledges across campina (one-way down)
  for (let x = 25; x <= 38; x++) if (x !== 31) b.set(x, 52, T.Ledge);
  for (let x = 2; x <= 10; x++) b.set(x, 54, T.Ledge);
  // B: Lago (east)
  b.blob(36, 40, 5.5, 4, T.Water, 3);
  b.blob(36, 40, 7.2, 5.6, T.Sand, 3);
  b.blob(36, 40, 5.5, 4, T.Water, 3);
  b.blobGrass(30, 38, 3, 3.5, 2, T.Tall, 5);
  b.blobGrass(40, 47, 3, 2, 2, T.Tall, 6);
  b.blobGrass(30, 47, 3.5, 1.8, 2, T.Tall, 7);
  // C: Bosque (forest)
  b.blobGrass(22, 31, 4.5, 3, 3, T.TallDark, 8);
  b.blobGrass(33, 24, 5, 3.5, 3, T.TallDark, 9);
  b.blobGrass(8, 38, 4, 3, 3, T.TallDark, 10);
  // D: Encosta (rocky west/north)
  b.blobGrass(4, 22, 3, 4, 4, T.Tall, 11);
  b.blobGrass(14, 14, 3.5, 3, 4, T.Tall, 12);
  b.blobGrass(5, 6, 3.5, 3, 4, T.Tall, 13);
  // cliffs
  b.rect(2, 16, 6, 2, T.Cliff);
  b.rect(13, 20, 5, 2, T.Cliff);
  b.rect(12, 4, 6, 2, T.Cliff);
  b.rect(10, 9, 3, 1, T.Cliff);
  // E: Clareira (north-east)
  b.blobGrass(37, 9, 5, 4.5, 5, T.TallGlade, 14);
  b.blobGrass(24, 6, 3.5, 3, 5, T.TallGlade, 15);
  b.blob(33, 3, 2.5, 1.5, T.Water, 9);

  // re-stamp the trail so grass patches never cover it
  for (const [x, y] of path)
    for (let j = y; j < y + 2; j++)
      for (let i = x; i < x + 2; i++) {
        if (b.get(i, j) === T.Cliff || b.get(i, j) === T.Ledge) continue;
        b.set(i, j, T.Path);
        b.zone[j * W + i] = 0;
      }
  // paths must be clear
  const isPath = (x: number, y: number) => {
    const t = b.get(x, y);
    return t === T.Path || t === T.Bridge;
  };
  const keepClear = (x: number, y: number) => {
    const t = b.get(x, y);
    return isPath(x, y) || TALL_TILES.has(t) || t === T.Water || t === T.Sand || t === T.Bridge || t === T.Ledge || t === T.Cliff || t === T.Flowers;
  };
  // border forest (leave south entrance)
  b.forest(0, 62, W, 2, 'tree', (x) => x >= 20 && x <= 23);
  b.forest(0, 0, 2, 62, 'pine');
  b.forest(42, 0, 2, 62, 'tree');
  b.forest(0, 0, W, 2, 'pine');
  // scattered trees by region
  const place = (x: number, y: number, kind: ObjKind) => {
    if (x < 2 || y < 2 || x > W - 4 || y > H - 4) return;
    for (let j = y - 1; j <= y + 2; j++) for (let i = x - 1; i <= x + 2; i++) if (keepClear(i, j)) return;
    if (b.objects.some((o) => o.x < x + 2 && o.x + o.w > x && o.y < y + 2 && o.y + o.h > y)) return;
    b.tree(x, y, kind);
  };
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 900; i++) {
    const x = 2 + Math.floor(r() * (W - 5));
    const y = 2 + Math.floor(r() * (H - 5));
    const g = b.get(x, y);
    const dens = g === T.Forest ? 0.85 : g === T.Gravel ? 0.25 : g === T.Glade ? 0.45 : 0.3;
    if (r() > dens) continue;
    const kind: ObjKind = g === T.Forest ? (r() < 0.5 ? 'darktree' : 'pine') : g === T.Gravel ? 'pine' : g === T.Glade ? 'gladetree' : 'tree';
    place(x, y, kind);
  }
  // rocks and bushes
  for (let i = 0; i < 120; i++) {
    const x = 2 + Math.floor(r() * (W - 4));
    const y = 2 + Math.floor(r() * (H - 4));
    const g = b.get(x, y);
    if (keepClear(x, y) || b.objects.some((o) => x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h)) continue;
    // never block next to paths
    let nearPath = false;
    for (let j = y - 1; j <= y + 1; j++) for (let k = x - 1; k <= x + 1; k++) if (isPath(k, j)) nearPath = true;
    if (nearPath) continue;
    if (g === T.Gravel && r() < 0.5) b.obj({ kind: 'rock', x, y, w: 1, h: 1 });
    else if ((g === T.Grass || g === T.Forest) && r() < 0.25) b.obj({ kind: 'bush', x, y, w: 1, h: 1 });
  }
  b.sign(24, 60, 'MATA SELVAGEM\nSul: Vila Aurora');
  b.sign(14, 42, 'Leste: LAGO ESPELHADO');
  b.sign(18, 33, 'BOSQUE SOMBRIO\nCriaturas mais fortes adiante.');
  b.sign(11, 28, 'Oeste: ENCOSTA ROCHOSA');
  b.sign(29, 20, 'Norte: CLAREIRA ANTIGA\nApenas caçadores experientes!');
  for (let x = 20; x <= 23; x++) b.warps.push({ x, y: 63, to: 'cidade', tx: x - 4, ty: 1, dir: 'down', kind: 'edge' });

  const tr = (id: string, look: string, x: number, y: number, dir: Dir, t: TrainerDef): NpcDef => ({ id, look, x, y, dir, move: 'static', trainer: t });
  b.npcs.push(
    tr('lia', 'lass', 17, 57, 'right', { name: 'Lia', title: 'Caçadora', team: [['felpo', 5], ['piulim', 6]], reward: 240, intro: 'Ei! Você é novo por aqui? Vamos ver do que é capaz!', lose: 'Puxa, você é bom!', after: 'Treine na grama alta para ficar mais forte.', bg: 'campina', sight: 4 }),
    tr('teo', 'bugkid', 20, 42, 'down', { name: 'Téo', title: 'Inseteiro', team: [['lagartim', 6], ['casulinho', 7], ['lagartim', 7]], reward: 210, intro: 'Meus insetos são os melhores da mata!', lose: 'Meus bichinhos!', after: 'Lagartim evolui bem rápido, sabia?', bg: 'campina', sight: 3 }),
    tr('nara', 'mystic', 19, 29, 'left', { name: 'Nara', title: 'Mística', team: [['sombrio', 12], ['mentin', 13], ['sombrio', 14]], reward: 520, intro: 'As sombras do bosque me contaram que você viria...', lose: 'As sombras se calaram...', after: 'Golpes Normais não acertam criaturas Sombra.', bg: 'bosque', sight: 4 }),
    tr('bras', 'hiker', 11, 26, 'left', { name: 'Brás', title: 'Montanhista', team: [['pedrisco', 13], ['faisquim', 14], ['pedrisco', 15]], reward: 600, intro: 'Rochas são duras, e eu também!', lose: 'Desmoronei...', after: 'Água e Planta racham qualquer pedra.', bg: 'encosta', sight: 4 }),
    tr('davi', 'ace', 11, 14, 'left', { name: 'Davi', title: 'Caçador Ás', team: [['voltaro', 19], ['ventania', 19], ['rochedo', 21]], reward: 1500, intro: 'Só os melhores chegam até aqui. Prove que merece!', lose: 'Incrível... você é dos bons.', after: 'A Líder Íris do ginásio é muito mais forte que eu.', bg: 'encosta', sight: 5 }),
    tr('lua', 'mystic', 34, 15, 'left', { name: 'Lua', title: 'Mística', team: [['psicana', 24], ['umbrafo', 25]], reward: 1600, intro: 'A Clareira Antiga escolhe quem pode passar.', lose: 'A clareira te aceitou.', after: 'Dizem que criaturas raras vivem na grama desta clareira.', bg: 'clareira', sight: 4 }),
    { id: 'kai2', look: 'rival', x: 32, y: 12, dir: 'left', move: 'static', showIf: 'rival1', trainer: { name: 'Kai', title: 'Rival', team: [['ventania', 22], ['felpudo', 23], ['RIVAL2', 25]], reward: 2000, intro: 'Finalmente! Eu estava treinando aqui na clareira. Vamos ver quem evoluiu mais!', lose: 'De novo?! Tá bom... você é forte mesmo.', after: 'Vou desafiar a Íris antes de você! ...Talvez amanhã.', bg: 'clareira', sight: 2, isRival: true } },
    { id: 'velho', look: 'oldman', x: 25, y: 41, dir: 'left', move: 'spin', talk: 'Este lago é calmo, mas as criaturas daqui adoram atacar viajantes distraídos. Ho ho!' },
    { id: 'curandeira', look: 'nurse', x: 18, y: 37, dir: 'down', move: 'static', talk: 'curandeira' },
  );
  const enc: Record<number, EncounterTable> = {
    1: { name: 'Campina', min: 2, max: 6, bg: 'campina', list: [{ id: 'felpo', w: 30 }, { id: 'piulim', w: 30, night: 15 }, { id: 'lagartim', w: 30 }, { id: 'faisquim', w: 8 }, { id: 'sombrio', w: 0, night: 12 }] },
    2: { name: 'Lago Espelhado', min: 5, max: 10, bg: 'lago', list: [{ id: 'piulim', w: 25 }, { id: 'lagartim', w: 15 }, { id: 'faisquim', w: 20 }, { id: 'mentin', w: 20 }, { id: 'felpo', w: 15 }, { id: 'gotim', w: 3 }, { id: 'sombrio', w: 0, night: 15 }] },
    3: { name: 'Bosque Sombrio', min: 8, max: 15, bg: 'bosque', list: [{ id: 'sombrio', w: 15, night: 40 }, { id: 'mentin', w: 20 }, { id: 'casulinho', w: 15 }, { id: 'lagartim', w: 10 }, { id: 'faisquim', w: 15 }, { id: 'felpo', w: 15 }, { id: 'brotinho', w: 3 }, { id: 'borbolux', w: 2, night: 6 }] },
    4: { name: 'Encosta Rochosa', min: 12, max: 20, bg: 'encosta', list: [{ id: 'pedrisco', w: 35 }, { id: 'faisquim', w: 20 }, { id: 'piulim', w: 15 }, { id: 'ventania', w: 8 }, { id: 'rochedo', w: 5 }, { id: 'brasito', w: 3 }, { id: 'felpudo', w: 8 }] },
    5: { name: 'Clareira Antiga', min: 18, max: 28, bg: 'clareira', list: [{ id: 'psicana', w: 12 }, { id: 'umbrafo', w: 8, night: 25 }, { id: 'voltaro', w: 12 }, { id: 'felpudo', w: 12 }, { id: 'ventania', w: 12 }, { id: 'borbolux', w: 10 }, { id: 'rochedo', w: 10 }, { id: 'marolhao', w: 4 }, { id: 'folhagem', w: 4 }, { id: 'flamarau', w: 4 }, { id: 'mentin', w: 8 }] },
  };
  return finalize({ id: 'mata', name: 'Mata Selvagem', w: W, h: H, ground: b.ground, zone: b.zone, objects: b.objects, npcs: b.npcs, warps: b.warps, encounters: enc, triggers: [], indoor: false, music: 'route', fill: T.Grass });
}

// ---------------- Interiors ----------------
function interior(id: string, name: string, w: number, h: number, floor: T, exitX: number, exitTo: { x: number; y: number }, music: string): B & { meta: { id: string; name: string; music: string } } {
  const b = new B(w, h, floor) as B & { meta: { id: string; name: string; music: string } };
  b.rect(0, 0, w, 2, T.Wall);
  b.set(exitX, h - 1, T.Mat);
  b.warps.push({ x: exitX, y: h - 1, to: 'cidade', tx: exitTo.x, ty: exitTo.y, dir: 'down', kind: 'mat' });
  b.meta = { id, name, music };
  return b;
}

function done(b: B & { meta: { id: string; name: string; music: string } }, heal?: { x: number; y: number }): MapDef {
  return finalize({ id: b.meta.id, name: b.meta.name, w: b.w, h: b.h, ground: b.ground, zone: b.zone, objects: b.objects, npcs: b.npcs, warps: b.warps, encounters: {}, triggers: [], indoor: true, music: b.meta.music, fill: T.Void, healSpot: heal });
}

function casa(): MapDef {
  const b = interior('casa', 'Sua casa', 9, 8, T.Wood, 4, { x: 6, y: 8 }, 'town');
  b.furn('bed', 1, 2, 1, 2);
  b.furn('tv', 3, 1, 1, 2);
  b.furn('table', 5, 3, 2, 1);
  b.furn('plant', 8, 1, 1, 2);
  b.furn('bookshelf', 6, 0, 2, 2);
  b.rect(2, 5, 3, 2, T.Carpet);
  b.npcs.push({ id: 'mae', look: 'mom', x: 6, y: 5, dir: 'left', move: 'static', talk: 'mae' });
  return done(b, { x: 4, y: 6 });
}

function centro(): MapDef {
  const b = interior('centro', 'Centro de Cura', 13, 10, T.Tile, 6, { x: 8, y: 16 }, 'center');
  b.furn('healer', 7, 1, 2, 2);
  for (let x = 3; x <= 9; x++) b.furn('counter', x, 3, 1, 1, true);
  b.furn('pc', 11, 2, 1, 2, true);
  b.furn('plant', 0, 2, 1, 1);
  b.furn('plant', 12, 2, 1, 1);
  b.furn('plant', 0, 8, 1, 1);
  b.furn('plant', 12, 8, 1, 1);
  b.rect(5, 5, 3, 4, T.Carpet);
  b.npcs.push(
    { id: 'enfermeira', look: 'nurse', x: 6, y: 2, dir: 'down', move: 'static', talk: 'enfermeira' },
    { id: 'treinador_c', look: 'hiker', x: 2, y: 6, dir: 'right', move: 'wander', talk: 'O computador no canto guarda as criaturas que não cabem na sua equipe. Você pode carregar até 6!' },
  );
  return done(b, { x: 6, y: 5 });
}

function mercado(): MapDef {
  const b = interior('mercado', 'Mercado Aurora', 11, 9, T.Tile, 5, { x: 26, y: 16 }, 'center');
  for (let y = 3; y <= 4; y++) b.furn('counter', 2, y, 1, 1, true);
  for (let x = 6; x <= 9; x++) b.furn('shelf', x, 2, 1, 2);
  b.furn('shelf', 9, 5, 1, 2);
  b.furn('shelf', 7, 5, 1, 2);
  b.furn('plant', 0, 7, 1, 1);
  b.npcs.push(
    { id: 'vendedor', look: 'clerk', x: 1, y: 3, dir: 'right', move: 'static', talk: 'vendedor' },
    { id: 'cliente', look: 'girl', x: 8, y: 7, dir: 'up', move: 'wander', talk: 'Super Esferas capturam com mais facilidade. E as Ultra, então!' },
  );
  return done(b);
}

function lab(): MapDef {
  const b = interior('lab', 'Laboratório', 13, 11, T.Tile, 6, { x: 26, y: 8 }, 'lab');
  b.furn('bookshelf', 0, 0, 2, 2);
  b.furn('bookshelf', 2, 0, 2, 2);
  b.furn('machine', 9, 0, 2, 2);
  b.furn('machine', 11, 0, 2, 2);
  b.furn('starterTable', 5, 4, 3, 1);
  b.furn('pc', 0, 3, 1, 2);
  b.furn('plant', 12, 9, 1, 1);
  b.furn('plant', 0, 9, 1, 1);
  b.furn('table', 9, 6, 2, 1);
  b.npcs.push(
    { id: 'prof', look: 'prof', x: 6, y: 3, dir: 'down', move: 'static', talk: 'prof' },
    { id: 'kai', look: 'rival', x: 9, y: 4, dir: 'left', move: 'static', talk: 'kai', hideIf: 'rival1' },
    { id: 'assistente', look: 'girl', x: 2, y: 7, dir: 'right', move: 'wander', talk: 'A Caçadex registra cada criatura que você vê e captura. Abra pelo menu!' },
  );
  return done(b);
}

function ginasio(): MapDef {
  const b = interior('ginasio', 'Ginásio Aurora', 13, 15, T.GymFloor, 6, { x: 18, y: 26 }, 'gym');
  b.rect(6, 2, 1, 12, T.Carpet);
  b.furn('statue', 4, 12, 1, 2);
  b.furn('statue', 8, 12, 1, 2);
  for (let x = 0; x < 13; x++) if (x < 5 || x > 7) b.obj({ kind: 'rock', x, y: 9, w: 1, h: 1 });
  for (let x = 0; x < 13; x++) if (x < 2 || x > 4) b.obj({ kind: 'rock', x, y: 5, w: 1, h: 1 });
  b.remove(6, 5, 1, 1);
  b.obj({ kind: 'rock', x: 6, y: 5, w: 1, h: 1 });
  b.npcs.push(
    { id: 'gym1', look: 'guard', x: 4, y: 8, dir: 'right', move: 'static', trainer: { name: 'Rafa', title: 'Aprendiz', team: [['felpudo', 21], ['voltaro', 22]], reward: 900, intro: 'Para chegar à Íris, passe por mim!', lose: 'Você passou!', after: 'A Íris usa criaturas de vários tipos. Prepare-se!', bg: 'ginasio', sight: 4 } },
    { id: 'gym2', look: 'lass', x: 8, y: 4, dir: 'left', move: 'static', trainer: { name: 'Bia', title: 'Aprendiz', team: [['psicana', 23], ['borbolux', 23]], reward: 1000, intro: 'A líder está logo ali. Mas primeiro, eu!', lose: 'Uau! Boa sorte com a Íris.', after: 'Criaturas Sombra são ótimas contra Psíquicas.', bg: 'ginasio', sight: 4 } },
    { id: 'iris', look: 'leader', x: 6, y: 2, dir: 'down', move: 'static', trainer: { name: 'Íris', title: 'Líder', team: [['ventania', 27], ['rochedo', 28], ['umbrafo', 29], ['oraculux', 31]], reward: 4000, intro: 'Sou Íris, líder do Ginásio Aurora. A tempestade é serena até que alguém a desafie. Mostre a força dos seus laços!', lose: 'Que batalha maravilhosa... Você merece a Insígnia Aurora!', after: 'Continue completando sua Caçadex. Ainda há muito a descobrir na mata!', bg: 'ginasio', sight: 0, isLeader: true } },
    { id: 'guia', look: 'oldman', x: 5, y: 13, dir: 'right', move: 'static', talk: 'Ei, futuro campeão! A Íris usa Voador, Pedra, Sombra e Psíquico. Equilibre sua equipe!' },
  );
  return done(b);
}

const DV: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/** Clears objects from NPC tiles, trainer sight lines and warp tiles so nothing is unreachable. */
function finalize(m: MapDef): MapDef {
  const clear: [number, number][] = [];
  for (const n of m.npcs) {
    clear.push([n.x, n.y]);
    if (n.trainer) {
      const [dx, dy] = DV[n.dir];
      for (let i = 1; i <= n.trainer.sight; i++) clear.push([n.x + dx * i, n.y + dy * i]);
    }
  }
  for (const w of m.warps) clear.push([w.x, w.y]);
  m.objects = m.objects.filter((o) => o.kind === 'building' || o.kind === 'furniture' || !clear.some(([x, y]) => x >= o.x && x < o.x + o.w && y >= o.y && y < o.y + o.h));
  return m;
}

export function isSolidTile(t: number): boolean {
  return SOLID_TILES.has(t);
}

let cache: Record<string, MapDef> | null = null;
export function maps(): Record<string, MapDef> {
  if (!cache) {
    const list = [cidade(), mata(), casa(), centro(), mercado(), lab(), ginasio()];
    cache = Object.fromEntries(list.map((m) => [m.id, m]));
  }
  return cache;
}
