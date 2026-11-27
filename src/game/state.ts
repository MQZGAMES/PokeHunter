import { healFull, type Mon } from './monster';
import { item } from '../data/items';

export interface GameState {
  version: number;
  name: string;
  money: number;
  party: Mon[];
  box: Mon[];
  bag: Record<string, number>;
  seen: string[];
  caught: string[];
  map: string;
  x: number;
  y: number;
  dir: 'up' | 'down' | 'left' | 'right';
  flags: Record<string, boolean>;
  defeated: Record<string, number>; // trainer id -> times
  repel: number;
  playTime: number; // seconds
  clock: number; // in-game minutes 0..1440
  lastHeal: { map: string; x: number; y: number };
  badges: number;
  volume: number;
}

export const SAVE_KEY = 'pokehunter.save.v1';
export const PARTY_MAX = 6;

export function newGame(name = 'Caçador'): GameState {
  return {
    version: 1,
    name,
    money: 3000,
    party: [],
    box: [],
    bag: {},
    seen: [],
    caught: [],
    map: 'casa',
    x: 4,
    y: 4,
    dir: 'down',
    flags: {},
    defeated: {},
    repel: 0,
    playTime: 0,
    clock: 8 * 60,
    lastHeal: { map: 'centro', x: 5, y: 6 },
    badges: 0,
    volume: 0.6,
  };
}

export function markSeen(s: GameState, id: string) {
  if (!s.seen.includes(id)) s.seen.push(id);
}
export function markCaught(s: GameState, id: string) {
  markSeen(s, id);
  if (!s.caught.includes(id)) s.caught.push(id);
}

/** Adds a creature to the party or, when full, to the storage box. */
export function addMon(s: GameState, mon: Mon): 'party' | 'box' {
  markCaught(s, mon.species);
  if (s.party.length < PARTY_MAX) {
    s.party.push(mon);
    return 'party';
  }
  s.box.push(mon);
  return 'box';
}

export function healParty(s: GameState) {
  for (const m of s.party) healFull(m);
}

export function buy(s: GameState, itemId: string, qty: number): { ok: boolean; message: string } {
  const it = item(itemId);
  const q = Math.max(1, Math.floor(qty));
  const cost = it.price * q;
  if (s.money < cost) return { ok: false, message: 'Você não tem dinheiro suficiente.' };
  s.money -= cost;
  s.bag[itemId] = (s.bag[itemId] ?? 0) + q;
  return { ok: true, message: `Você comprou ${q}x ${it.name} por $${cost}.` };
}

export function sell(s: GameState, itemId: string, qty: number): { ok: boolean; message: string } {
  const have = s.bag[itemId] ?? 0;
  const q = Math.max(1, Math.floor(qty));
  if (have < q) return { ok: false, message: 'Você não tem essa quantidade.' };
  const gain = Math.floor(item(itemId).price / 2) * q;
  s.bag[itemId] = have - q;
  if (!s.bag[itemId]) delete s.bag[itemId];
  s.money += gain;
  return { ok: true, message: `Você vendeu ${q}x ${item(itemId).name} por $${gain}.` };
}

export function useBagItem(s: GameState, itemId: string): boolean {
  if ((s.bag[itemId] ?? 0) <= 0) return false;
  s.bag[itemId]--;
  if (!s.bag[itemId]) delete s.bag[itemId];
  return true;
}

export function swapParty(s: GameState, a: number, b: number) {
  if (a === b || !s.party[a] || !s.party[b]) return;
  [s.party[a], s.party[b]] = [s.party[b], s.party[a]];
}

/** Moves a creature between party and box; keeps at least one creature in the party. */
export function depositMon(s: GameState, partyIndex: number): boolean {
  if (s.party.length <= 1 || !s.party[partyIndex]) return false;
  const [m] = s.party.splice(partyIndex, 1);
  s.box.push(m);
  return true;
}
export function withdrawMon(s: GameState, boxIndex: number): boolean {
  if (s.party.length >= PARTY_MAX || !s.box[boxIndex]) return false;
  const [m] = s.box.splice(boxIndex, 1);
  s.party.push(m);
  return true;
}

/** Whiteout: lose half the money, heal and return to the last healing spot. */
export function whiteout(s: GameState): number {
  const lost = Math.floor(s.money / 2);
  s.money -= lost;
  healParty(s);
  s.map = s.lastHeal.map;
  s.x = s.lastHeal.x;
  s.y = s.lastHeal.y;
  s.dir = 'up';
  return lost;
}

export function save(s: GameState, storage: Pick<Storage, 'setItem'> = localStorage) {
  storage.setItem(SAVE_KEY, JSON.stringify(s));
}

export function load(storage: Pick<Storage, 'getItem'> = localStorage): GameState | null {
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as GameState;
    if (!data || data.version !== 1 || !Array.isArray(data.party)) return null;
    return { ...newGame(), ...data };
  } catch {
    return null;
  }
}
