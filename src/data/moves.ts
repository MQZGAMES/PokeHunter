import type { ElementType } from './types';

export type StatKey = 'atk' | 'def' | 'spa' | 'spd' | 'spe' | 'acc' | 'eva';
export type StatusId = 'brn' | 'psn' | 'par' | 'slp';
export type Category = 'fisico' | 'especial' | 'status';

export interface MoveEffect {
  /** stat change applied to target (negative) or self */
  stat?: { who: 'self' | 'target'; key: StatKey; delta: number; chance?: number }[];
  status?: { id: StatusId; chance: number };
  heal?: number; // fraction of max HP for self
  drain?: number; // fraction of damage dealt
  recoil?: number; // fraction of damage dealt
  flinch?: number; // chance
  highCrit?: boolean;
  neverMiss?: boolean;
}

export interface MoveData {
  id: string;
  name: string;
  type: ElementType;
  cat: Category;
  power: number;
  acc: number; // 0-100
  pp: number;
  priority?: number;
  fx?: MoveEffect;
  desc: string;
}

const M = (
  id: string,
  name: string,
  type: ElementType,
  cat: Category,
  power: number,
  acc: number,
  pp: number,
  desc: string,
  fx?: MoveEffect,
  priority = 0,
): MoveData => ({ id, name, type, cat, power, acc, pp, desc, fx, priority });

const list: MoveData[] = [
  // Normal
  M('investida', 'Investida', 'normal', 'fisico', 40, 100, 35, 'Avança com o corpo todo contra o alvo.'),
  M('arranhao', 'Arranhão', 'normal', 'fisico', 40, 100, 35, 'Arranha o alvo com garras afiadas.'),
  M('rosnado', 'Rosnado', 'normal', 'status', 0, 100, 40, 'Rosna de forma fofa. Reduz o Ataque do alvo.', { stat: [{ who: 'target', key: 'atk', delta: -1 }] }),
  M('olhar', 'Olhar Firme', 'normal', 'status', 0, 100, 30, 'Encara o alvo. Reduz a Defesa dele.', { stat: [{ who: 'target', key: 'def', delta: -1 }] }),
  M('rapido', 'Ataque Rápido', 'normal', 'fisico', 40, 100, 30, 'Ataca antes de todos.', undefined, 1),
  M('corpo', 'Golpe de Corpo', 'normal', 'fisico', 85, 100, 15, 'Pode paralisar o alvo.', { status: { id: 'par', chance: 0.3 } }),
  M('total', 'Investida Total', 'normal', 'fisico', 120, 100, 15, 'Ataque devastador, mas causa dano a quem usa.', { recoil: 1 / 3 }),
  M('recuperar', 'Recuperar', 'normal', 'status', 0, 100, 10, 'Recupera metade do HP máximo.', { heal: 0.5, neverMiss: true }),
  M('danca', 'Dança Feroz', 'normal', 'status', 0, 100, 20, 'Dança de batalha. Aumenta muito o Ataque.', { stat: [{ who: 'self', key: 'atk', delta: 2 }], neverMiss: true }),
  M('hiperpresa', 'Hiper Presa', 'normal', 'fisico', 80, 90, 15, 'Mordida poderosa. Pode assustar o alvo.', { flinch: 0.1 }),
  M('areia', 'Jogar Areia', 'normal', 'status', 0, 100, 15, 'Reduz a Precisão do alvo.', { stat: [{ who: 'target', key: 'acc', delta: -1 }] }),
  // Fogo
  M('brasa', 'Brasa', 'fogo', 'especial', 40, 100, 25, 'Pequenas chamas. Pode queimar.', { status: { id: 'brn', chance: 0.1 } }),
  M('rodafogo', 'Roda de Fogo', 'fogo', 'fisico', 60, 100, 25, 'Gira envolto em fogo. Pode queimar.', { status: { id: 'brn', chance: 0.1 } }),
  M('chamas', 'Lança-Chamas', 'fogo', 'especial', 90, 100, 15, 'Jato de fogo intenso. Pode queimar.', { status: { id: 'brn', chance: 0.1 } }),
  M('inferno', 'Inferno', 'fogo', 'especial', 120, 85, 5, 'Explosão de fogo colossal. Pode queimar.', { status: { id: 'brn', chance: 0.3 } }),
  M('fatuo', 'Fogo-Fátuo', 'fogo', 'status', 0, 85, 15, 'Chamas fantasmas que queimam o alvo.', { status: { id: 'brn', chance: 1 } }),
  // Água
  M('jato', "Jato d'Água", 'agua', 'especial', 40, 100, 25, 'Esguicha água no alvo.'),
  M('bolha', 'Bolhas', 'agua', 'especial', 40, 100, 30, 'Bolhas que podem reduzir a Velocidade.', { stat: [{ who: 'target', key: 'spe', delta: -1, chance: 0.1 }] }),
  M('pulsoagua', "Pulso d'Água", 'agua', 'especial', 60, 100, 20, 'Onda pulsante de água.'),
  M('aquacauda', 'Aqua-Cauda', 'agua', 'fisico', 90, 90, 10, 'Golpeia com a cauda como uma onda.'),
  M('surfe', 'Surfe', 'agua', 'especial', 90, 100, 15, 'Uma onda enorme atinge o alvo.'),
  M('hidro', 'Hidrocanhão', 'agua', 'especial', 110, 80, 5, 'Rajada de água altíssima pressão.'),
  M('casco', 'Recolher', 'agua', 'status', 0, 100, 40, 'Recolhe-se no casco. Aumenta a Defesa.', { stat: [{ who: 'self', key: 'def', delta: 1 }], neverMiss: true }),
  // Planta
  M('absorver', 'Absorver', 'planta', 'especial', 20, 100, 25, 'Drena energia e recupera HP.', { drain: 0.5 }),
  M('megadreno', 'Megadreno', 'planta', 'especial', 40, 100, 15, 'Drena muita energia e recupera HP.', { drain: 0.5 }),
  M('gigadreno', 'Gigadreno', 'planta', 'especial', 75, 100, 10, 'Drena energia vital e recupera HP.', { drain: 0.5 }),
  M('navalha', 'Folha Navalha', 'planta', 'fisico', 55, 95, 25, 'Folhas cortantes. Acerto crítico fácil.', { highCrit: true }),
  M('sono', 'Pó do Sono', 'planta', 'status', 0, 75, 15, 'Pó que faz o alvo dormir.', { status: { id: 'slp', chance: 1 } }),
  M('laminaverde', 'Lâmina Verde', 'planta', 'fisico', 90, 100, 15, 'Golpe com uma lâmina de folhas.', { highCrit: true }),
  M('tempestfolha', 'Tempestade Verde', 'planta', 'especial', 110, 90, 5, 'Tempestade de folhas afiadas.'),
  M('fotossintese', 'Fotossíntese', 'planta', 'status', 0, 100, 5, 'Absorve luz e recupera metade do HP.', { heal: 0.5, neverMiss: true }),
  // Elétrico
  M('choque', 'Choque', 'eletrico', 'especial', 40, 100, 30, 'Descarga elétrica. Pode paralisar.', { status: { id: 'par', chance: 0.1 } }),
  M('faisca', 'Faísca', 'eletrico', 'fisico', 65, 100, 20, 'Investida elétrica. Pode paralisar.', { status: { id: 'par', chance: 0.3 } }),
  M('ondatrovao', 'Onda Trovão', 'eletrico', 'status', 0, 90, 20, 'Onda que paralisa o alvo.', { status: { id: 'par', chance: 1 } }),
  M('raio', 'Raio', 'eletrico', 'especial', 90, 100, 15, 'Raio poderoso. Pode paralisar.', { status: { id: 'par', chance: 0.1 } }),
  M('trovao', 'Trovão', 'eletrico', 'especial', 110, 70, 10, 'Trovão violento. Pode paralisar.', { status: { id: 'par', chance: 0.3 } }),
  // Pedra
  M('pedrada', 'Pedrada', 'pedra', 'fisico', 50, 90, 15, 'Arremessa uma pedra no alvo.'),
  M('tumba', 'Tumba de Rochas', 'pedra', 'fisico', 60, 95, 15, 'Prende o alvo e reduz a Velocidade.', { stat: [{ who: 'target', key: 'spe', delta: -1 }] }),
  M('deslize', 'Deslizamento', 'pedra', 'fisico', 75, 90, 10, 'Avalanche de pedras. Pode assustar.', { flinch: 0.3 }),
  M('gume', 'Gume de Pedra', 'pedra', 'fisico', 100, 80, 5, 'Pedras afiadas. Acerto crítico fácil.', { highCrit: true }),
  M('endurecer', 'Endurecer', 'pedra', 'status', 0, 100, 30, 'Endurece o corpo. Aumenta a Defesa.', { stat: [{ who: 'self', key: 'def', delta: 1 }], neverMiss: true }),
  M('ferrea', 'Defesa Férrea', 'pedra', 'status', 0, 100, 15, 'Corpo de ferro. Aumenta muito a Defesa.', { stat: [{ who: 'self', key: 'def', delta: 2 }], neverMiss: true }),
  // Voador
  M('bicada', 'Bicada', 'voador', 'fisico', 35, 100, 35, 'Bica o alvo com força.'),
  M('lufada', 'Lufada', 'voador', 'especial', 40, 100, 35, 'Rajada de vento contra o alvo.'),
  M('asa', 'Asa Cortante', 'voador', 'fisico', 60, 100, 35, 'Golpeia com as asas abertas.'),
  M('aereo', 'Golpe Aéreo', 'voador', 'fisico', 75, 100, 20, 'Ataque veloz que nunca erra.', { neverMiss: true }),
  M('bravo', 'Voo Bravo', 'voador', 'fisico', 120, 100, 15, 'Mergulho suicida. Causa dano a quem usa.', { recoil: 1 / 3 }),
  M('agilidade', 'Agilidade', 'voador', 'status', 0, 100, 30, 'Relaxa o corpo. Aumenta muito a Velocidade.', { stat: [{ who: 'self', key: 'spe', delta: 2 }], neverMiss: true }),
  // Inseto
  M('ferroada', 'Ferroada', 'inseto', 'fisico', 15, 100, 35, 'Ferrão venenoso. Pode envenenar.', { status: { id: 'psn', chance: 0.3 } }),
  M('seda', 'Fio de Seda', 'inseto', 'status', 0, 95, 40, 'Enrola o alvo. Reduz muito a Velocidade.', { stat: [{ who: 'target', key: 'spe', delta: -2 }] }),
  M('picada', 'Picada', 'inseto', 'fisico', 60, 100, 20, 'Morde o alvo com mandíbulas.'),
  M('zumbido', 'Zumbido', 'inseto', 'especial', 90, 100, 10, 'Onda sonora que pode reduzir a Def. Esp.', { stat: [{ who: 'target', key: 'spd', delta: -1, chance: 0.1 }] }),
  M('tesoura', 'Tesoura X', 'inseto', 'fisico', 80, 100, 15, 'Corta em X com garras.'),
  M('pozinho', 'Pó Tóxico', 'inseto', 'status', 0, 75, 35, 'Pó que envenena o alvo.', { status: { id: 'psn', chance: 1 } }),
  // Psíquico
  M('confusao', 'Confusão', 'psiquico', 'especial', 50, 100, 25, 'Ataque mental. Pode assustar.', { flinch: 0.1 }),
  M('psicorraio', 'Psicorraio', 'psiquico', 'especial', 65, 100, 20, 'Raio psíquico estranho.'),
  M('psiquico', 'Psíquico', 'psiquico', 'especial', 90, 100, 10, 'Força mental. Pode reduzir a Def. Esp.', { stat: [{ who: 'target', key: 'spd', delta: -1, chance: 0.1 }] }),
  M('hipnose', 'Hipnose', 'psiquico', 'status', 0, 60, 20, 'Hipnotiza o alvo, que adormece.', { status: { id: 'slp', chance: 1 } }),
  M('calma', 'Mente Calma', 'psiquico', 'status', 0, 100, 20, 'Aumenta Ataque Esp. e Def. Esp.', { stat: [{ who: 'self', key: 'spa', delta: 1 }, { who: 'self', key: 'spd', delta: 1 }], neverMiss: true }),
  M('futuro', 'Visão Astral', 'psiquico', 'especial', 120, 90, 5, 'Golpe mental do além.'),
  // Sombra
  M('lambida', 'Lambida', 'sombra', 'fisico', 30, 100, 30, 'Lambida gélida. Pode paralisar.', { status: { id: 'par', chance: 0.3 } }),
  M('mordida', 'Mordida', 'sombra', 'fisico', 60, 100, 25, 'Mordida traiçoeira. Pode assustar.', { flinch: 0.3 }),
  M('furtivo', 'Golpe Furtivo', 'sombra', 'fisico', 40, 100, 30, 'Ataca antes de todos, pelas sombras.', undefined, 1),
  M('bolasombra', 'Bola Sombria', 'sombra', 'especial', 80, 100, 15, 'Esfera de sombras. Pode reduzir a Def. Esp.', { stat: [{ who: 'target', key: 'spd', delta: -1, chance: 0.2 }] }),
  M('pulsonoturno', 'Pulso Noturno', 'sombra', 'especial', 85, 95, 10, 'Onda de escuridão. Pode assustar.', { flinch: 0.2 }),
  M('toxico', 'Tóxico', 'sombra', 'status', 0, 90, 10, 'Veneno sombrio que envenena o alvo.', { status: { id: 'psn', chance: 1 } }),
  M('assustar', 'Olhar Sinistro', 'sombra', 'status', 0, 100, 20, 'Reduz muito a Velocidade do alvo.', { stat: [{ who: 'target', key: 'spe', delta: -2 }] }),
  // Struggle
  M('desespero', 'Desespero', 'normal', 'fisico', 50, 100, 1, 'Usado sem PP. Fere quem usa.', { recoil: 1 / 4, neverMiss: true }),
];

export const MOVES: Record<string, MoveData> = Object.fromEntries(list.map((m) => [m.id, m]));

export function move(id: string): MoveData {
  const m = MOVES[id];
  if (!m) throw new Error(`Unknown move ${id}`);
  return m;
}

export const STATUS_INFO: Record<StatusId, { short: string; name: string; color: string }> = {
  brn: { short: 'QMD', name: 'queimado', color: '#ff6a3a' },
  psn: { short: 'ENV', name: 'envenenado', color: '#b25adb' },
  par: { short: 'PAR', name: 'paralisado', color: '#e8c628' },
  slp: { short: 'DRM', name: 'dormindo', color: '#8a96b0' },
};

export const STAT_NAMES: Record<StatKey, string> = {
  atk: 'Ataque',
  def: 'Defesa',
  spa: 'Ataque Esp.',
  spd: 'Defesa Esp.',
  spe: 'Velocidade',
  acc: 'Precisão',
  eva: 'Evasão',
};
