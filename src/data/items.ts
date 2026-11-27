import type { StatusId } from './moves';

export type ItemKind = 'ball' | 'heal' | 'status' | 'pp' | 'revive' | 'repel';

export interface ItemData {
  id: string;
  name: string;
  kind: ItemKind;
  price: number;
  desc: string;
  ballRate?: number;
  heal?: number; // HP amount; 9999 = full
  cures?: StatusId[] | 'all';
  pp?: number;
  revive?: number; // fraction of max HP
  steps?: number;
  usableInBattle: boolean;
}

const list: ItemData[] = [
  { id: 'esfera', name: 'Esfera', kind: 'ball', price: 200, ballRate: 1, desc: 'Esfera de captura comum.', usableInBattle: true },
  { id: 'superesfera', name: 'Super Esfera', kind: 'ball', price: 600, ballRate: 1.5, desc: 'Esfera melhor. Captura com mais facilidade.', usableInBattle: true },
  { id: 'ultraesfera', name: 'Ultra Esfera', kind: 'ball', price: 1200, ballRate: 2, desc: 'Esfera de alto desempenho.', usableInBattle: true },
  { id: 'pocao', name: 'Poção', kind: 'heal', price: 300, heal: 20, desc: 'Recupera 20 HP de uma criatura.', usableInBattle: true },
  { id: 'superpocao', name: 'Super Poção', kind: 'heal', price: 700, heal: 60, desc: 'Recupera 60 HP de uma criatura.', usableInBattle: true },
  { id: 'hiperpocao', name: 'Hiper Poção', kind: 'heal', price: 1200, heal: 120, desc: 'Recupera 120 HP de uma criatura.', usableInBattle: true },
  { id: 'antidoto', name: 'Antídoto', kind: 'status', price: 100, cures: ['psn'], desc: 'Cura o envenenamento.', usableInBattle: true },
  { id: 'antiqueima', name: 'Pomada', kind: 'status', price: 250, cures: ['brn'], desc: 'Cura queimaduras.', usableInBattle: true },
  { id: 'antipara', name: 'Antiparalisia', kind: 'status', price: 200, cures: ['par'], desc: 'Cura a paralisia.', usableInBattle: true },
  { id: 'despertador', name: 'Despertador', kind: 'status', price: 250, cures: ['slp'], desc: 'Acorda uma criatura que dorme.', usableInBattle: true },
  { id: 'curatotal', name: 'Cura Total', kind: 'status', price: 600, cures: 'all', desc: 'Cura qualquer problema de status.', usableInBattle: true },
  { id: 'eter', name: 'Éter', kind: 'pp', price: 1200, pp: 10, desc: 'Restaura 10 PP de todos os golpes.', usableInBattle: true },
  { id: 'reviver', name: 'Reviver', kind: 'revive', price: 1500, revive: 0.5, desc: 'Reanima uma criatura desmaiada com metade do HP.', usableInBattle: true },
  { id: 'repelente', name: 'Repelente', kind: 'repel', price: 400, steps: 100, desc: 'Afasta criaturas mais fracas por 100 passos.', usableInBattle: false },
];

export const ITEMS: Record<string, ItemData> = Object.fromEntries(list.map((i) => [i.id, i]));
export const ITEM_ORDER = list.map((i) => i.id);
export const SHOP_STOCK = ['esfera', 'superesfera', 'ultraesfera', 'pocao', 'superpocao', 'hiperpocao', 'antidoto', 'antiqueima', 'antipara', 'despertador', 'curatotal', 'eter', 'reviver', 'repelente'];

export function item(id: string): ItemData {
  const i = ITEMS[id];
  if (!i) throw new Error(`Unknown item ${id}`);
  return i;
}
