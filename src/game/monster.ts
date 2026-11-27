import { move, type StatusId } from '../data/moves';
import { species, type BaseStats } from '../data/species';
import { item } from '../data/items';

export type Rng = () => number;

export interface MoveSlot {
  id: string;
  pp: number;
}

export interface Mon {
  uid: string;
  species: string;
  nick?: string;
  level: number;
  xp: number;
  hp: number;
  ivs: BaseStats;
  moves: MoveSlot[];
  status: StatusId | null;
  sleepTurns: number;
  ot?: string;
}

export type Stats = BaseStats;

export const MAX_LEVEL = 100;

export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  return Math.floor((4 * level ** 3) / 5);
}

export function calcStats(mon: Pick<Mon, 'species' | 'level' | 'ivs'>): Stats {
  const b = species(mon.species).base;
  const L = mon.level;
  const o = (base: number, iv: number) => Math.floor(((2 * base + iv) * L) / 100) + 5;
  return {
    hp: Math.floor(((2 * b.hp + mon.ivs.hp) * L) / 100) + L + 10,
    atk: o(b.atk, mon.ivs.atk),
    def: o(b.def, mon.ivs.def),
    spa: o(b.spa, mon.ivs.spa),
    spd: o(b.spd, mon.ivs.spd),
    spe: o(b.spe, mon.ivs.spe),
  };
}

export function maxHp(mon: Mon): number {
  return calcStats(mon).hp;
}

export function displayName(mon: Mon): string {
  return mon.nick || species(mon.species).name;
}

let uidCounter = 0;
export function newUid(rng: Rng = Math.random): string {
  uidCounter++;
  return `${Date.now().toString(36)}${uidCounter.toString(36)}${Math.floor(rng() * 1e6).toString(36)}`;
}

/** Moves known at a given level: the last 4 learnset moves at or below the level. */
export function movesAtLevel(speciesId: string, level: number): MoveSlot[] {
  const ls = species(speciesId).learnset.filter(([l]) => l <= level).map(([, m]) => m);
  const unique: string[] = [];
  for (const m of ls) if (!unique.includes(m)) unique.push(m);
  return unique.slice(-4).map((id) => ({ id, pp: move(id).pp }));
}

export function createMon(speciesId: string, level: number, rng: Rng = Math.random, ivs?: Partial<BaseStats>): Mon {
  const iv = () => Math.floor(rng() * 32);
  const fullIvs: BaseStats = { hp: iv(), atk: iv(), def: iv(), spa: iv(), spd: iv(), spe: iv(), ...ivs };
  const mon: Mon = {
    uid: newUid(rng),
    species: speciesId,
    level,
    xp: xpForLevel(level),
    hp: 1,
    ivs: fullIvs,
    moves: movesAtLevel(speciesId, level),
    status: null,
    sleepTurns: 0,
  };
  mon.hp = maxHp(mon);
  return mon;
}

export function healFull(mon: Mon): void {
  mon.hp = maxHp(mon);
  mon.status = null;
  mon.sleepTurns = 0;
  for (const m of mon.moves) m.pp = move(m.id).pp;
}

export interface LevelUpInfo {
  level: number;
  before: Stats;
  after: Stats;
  newMoves: string[];
}

/** Adds XP and returns each level reached with its stat changes and moves to learn. HP grows by the max HP gain. */
export function gainXp(mon: Mon, amount: number): LevelUpInfo[] {
  const out: LevelUpInfo[] = [];
  if (mon.level >= MAX_LEVEL) return out;
  mon.xp += Math.max(0, Math.floor(amount));
  while (mon.level < MAX_LEVEL && mon.xp >= xpForLevel(mon.level + 1)) {
    const before = calcStats(mon);
    mon.level++;
    const after = calcStats(mon);
    if (mon.hp > 0) mon.hp = Math.min(after.hp, mon.hp + (after.hp - before.hp));
    out.push({ level: mon.level, before, after, newMoves: learnableAt(mon.species, mon.level) });
  }
  if (mon.level >= MAX_LEVEL) mon.xp = xpForLevel(MAX_LEVEL);
  return out;
}

export function learnableAt(speciesId: string, level: number): string[] {
  return species(speciesId)
    .learnset.filter(([l]) => l === level)
    .map(([, m]) => m);
}

/** Returns 'learned' if added to a free slot, 'known' if already known, or 'full' if the player must choose. */
export function tryLearn(mon: Mon, moveId: string): 'learned' | 'known' | 'full' {
  if (mon.moves.some((m) => m.id === moveId)) return 'known';
  if (mon.moves.length < 4) {
    mon.moves.push({ id: moveId, pp: move(moveId).pp });
    return 'learned';
  }
  return 'full';
}

export function replaceMove(mon: Mon, slot: number, moveId: string): void {
  mon.moves[slot] = { id: moveId, pp: move(moveId).pp };
}

export function canEvolve(mon: Mon): string | null {
  const s = species(mon.species);
  if (s.evolvesTo && s.evolveLevel && mon.level >= s.evolveLevel && mon.hp > 0) return s.evolvesTo;
  return null;
}

/** Evolves in place, keeping HP damage. Returns moves learnable at the current level by the new form. */
export function evolve(mon: Mon): string[] {
  const to = canEvolve(mon);
  if (!to) return [];
  const before = calcStats(mon);
  mon.species = to;
  const after = calcStats(mon);
  mon.hp = Math.max(1, Math.min(after.hp, mon.hp + (after.hp - before.hp)));
  return learnableAt(to, mon.level);
}

export function xpToNext(mon: Mon): { cur: number; need: number } {
  if (mon.level >= MAX_LEVEL) return { cur: 1, need: 1 };
  const a = xpForLevel(mon.level);
  const b = xpForLevel(mon.level + 1);
  return { cur: mon.xp - a, need: b - a };
}

export type ItemUseResult = { ok: true; message: string } | { ok: false; message: string };

/** Applies a healing/status/pp/revive item outside capture logic. */
export function applyItem(mon: Mon, itemId: string): ItemUseResult {
  const it = item(itemId);
  const name = displayName(mon);
  const mhp = maxHp(mon);
  switch (it.kind) {
    case 'heal': {
      if (mon.hp <= 0) return { ok: false, message: `${name} está desmaiado.` };
      if (mon.hp >= mhp) return { ok: false, message: `O HP de ${name} já está cheio.` };
      const before = mon.hp;
      mon.hp = Math.min(mhp, mon.hp + (it.heal ?? 0));
      return { ok: true, message: `${name} recuperou ${mon.hp - before} HP.` };
    }
    case 'status': {
      if (mon.hp <= 0) return { ok: false, message: `${name} está desmaiado.` };
      if (!mon.status) return { ok: false, message: `Não terá efeito em ${name}.` };
      if (it.cures !== 'all' && !it.cures?.includes(mon.status)) return { ok: false, message: `Não terá efeito em ${name}.` };
      mon.status = null;
      mon.sleepTurns = 0;
      return { ok: true, message: `${name} está curado!` };
    }
    case 'pp': {
      if (mon.hp <= 0) return { ok: false, message: `${name} está desmaiado.` };
      let gained = 0;
      for (const m of mon.moves) {
        const max = move(m.id).pp;
        const add = Math.min(max - m.pp, it.pp ?? 0);
        m.pp += add;
        gained += add;
      }
      if (!gained) return { ok: false, message: `Os PP de ${name} já estão cheios.` };
      return { ok: true, message: `Os PP de ${name} foram restaurados.` };
    }
    case 'revive': {
      if (mon.hp > 0) return { ok: false, message: `${name} não está desmaiado.` };
      mon.hp = Math.max(1, Math.floor(mhp * (it.revive ?? 0.5)));
      mon.status = null;
      return { ok: true, message: `${name} foi reanimado!` };
    }
    default:
      return { ok: false, message: 'Não pode ser usado aqui.' };
  }
}
