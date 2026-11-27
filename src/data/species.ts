import type { ElementType } from './types';

export interface BaseStats {
  hp: number;
  atk: number;
  def: number;
  spa: number;
  spd: number;
  spe: number;
}

export type Family =
  | 'lizard'
  | 'turtle'
  | 'sprout'
  | 'fox'
  | 'golem'
  | 'bird'
  | 'bug'
  | 'bunny'
  | 'psy'
  | 'shade';

export interface Species {
  id: string;
  dex: number;
  name: string;
  types: ElementType[];
  base: BaseStats;
  catchRate: number;
  xpYield: number;
  family: Family;
  stage: 1 | 2 | 3;
  evolvesTo?: string;
  evolveLevel?: number;
  learnset: [number, string][];
  /** primary, secondary, accent colors used by the sprite generator */
  colors: [string, string, string];
  height: string;
  weight: string;
  entry: string;
}

type Line = {
  family: Family;
  learnset: [number, string][];
  evo: [number, number];
  catchRates: [number, number, number];
  stages: {
    id: string;
    name: string;
    types: ElementType[];
    base: [number, number, number, number, number, number];
    colors: [string, string, string];
    height: string;
    weight: string;
    entry: string;
  }[];
};

const LINES: Line[] = [
  {
    family: 'lizard',
    evo: [16, 32],
    catchRates: [45, 45, 45],
    learnset: [
      [1, 'arranhao'], [1, 'rosnado'], [5, 'brasa'], [9, 'olhar'], [13, 'rodafogo'], [17, 'mordida'],
      [22, 'fatuo'], [27, 'chamas'], [33, 'pedrada'], [38, 'danca'], [44, 'inferno'],
    ],
    stages: [
      { id: 'brasito', name: 'Brasito', types: ['fogo'], base: [39, 52, 43, 60, 50, 65], colors: ['#ff8a3d', '#ffd27a', '#ffef5a'], height: '0,5 m', weight: '7,9 kg', entry: 'As brânquias de fogo dos lados da cabeça mostram seu humor. Quando está feliz, soltam faíscas douradas.' },
      { id: 'flamarau', name: 'Flamarau', types: ['fogo'], base: [58, 64, 58, 80, 65, 80], colors: ['#f05a2a', '#ffc070', '#ffe04a'], height: '1,1 m', weight: '19 kg', entry: 'Patrulha as colinas à noite. As brânquias crescem como tochas quando sente perigo.' },
      { id: 'pyrodonte', name: 'Pyrodonte', types: ['fogo', 'pedra'], base: [78, 90, 85, 105, 80, 92], colors: ['#c8361e', '#f7a85a', '#ffd23a'], height: '1,8 m', weight: '95 kg', entry: 'Suas placas de rocha vulcânica aguentam lava. As brânquias ardentes acendem fogueiras a metros.' },
    ],
  },
  {
    family: 'turtle',
    evo: [16, 32],
    catchRates: [45, 45, 45],
    learnset: [
      [1, 'investida'], [1, 'rosnado'], [5, 'jato'], [8, 'casco'], [12, 'bolha'], [16, 'mordida'],
      [21, 'pulsoagua'], [26, 'aquacauda'], [31, 'ferrea'], [36, 'surfe'], [43, 'hidro'],
    ],
    stages: [
      { id: 'gotim', name: 'Gotim', types: ['agua'], base: [44, 48, 65, 50, 64, 43], colors: ['#5ab8ff', '#fff0d0', '#ff9ab0'], height: '0,5 m', weight: '9 kg', entry: 'Carrega uma concha que usa como prato, tambor e escudo. Adora boiar de barriga para cima.' },
      { id: 'marolhao', name: 'Marolhão', types: ['agua'], base: [59, 63, 80, 65, 80, 58], colors: ['#3a8ae8', '#ffe8c0', '#ff88a0'], height: '1,0 m', weight: '22 kg', entry: 'Usa a concha afiada como lâmina. A barbatana da cauda o faz nadar contra correntezas.' },
      { id: 'tsunamor', name: 'Tsunamor', types: ['agua'], base: [79, 83, 100, 85, 105, 78], colors: ['#2462c8', '#ffe0b0', '#ff7090'], height: '1,6 m', weight: '86 kg', entry: 'Veste ombreiras de concha e empunha um escudo de nácar. Protege lagos inteiros de invasores.' },
    ],
  },
  {
    family: 'sprout',
    evo: [16, 32],
    catchRates: [45, 45, 45],
    learnset: [
      [1, 'investida'], [1, 'rosnado'], [5, 'absorver'], [9, 'sono'], [13, 'navalha'], [17, 'megadreno'],
      [22, 'fotossintese'], [27, 'gigadreno'], [33, 'laminaverde'], [38, 'calma'], [44, 'tempestfolha'],
    ],
    stages: [
      { id: 'brotinho', name: 'Brotinho', types: ['planta'], base: [45, 49, 49, 65, 65, 45], colors: ['#7ad86a', '#e8f7c0', '#ff8ab0'], height: '0,4 m', weight: '6 kg', entry: 'Toma sol o dia inteiro. A folha da cabeça se fecha quando ele dorme.' },
      { id: 'folhagem', name: 'Folhagem', types: ['planta'], base: [60, 62, 63, 80, 80, 60], colors: ['#4ec05a', '#d8f0a8', '#ff6a9a'], height: '1,0 m', weight: '18 kg', entry: 'O botão na cabeça está quase abrindo. Exala um perfume que acalma quem está perto.' },
      { id: 'silvarca', name: 'Silvarca', types: ['planta', 'psiquico'], base: [80, 82, 83, 100, 100, 80], colors: ['#2e9a42', '#c8e890', '#ff4a8a'], height: '1,9 m', weight: '100 kg', entry: 'A coroa de pétalas canaliza energia mental. Dizem que conversa com as árvores.' },
    ],
  },
  {
    family: 'fox',
    evo: [18, 30],
    catchRates: [190, 90, 45],
    learnset: [
      [1, 'investida'], [1, 'rosnado'], [4, 'choque'], [8, 'rapido'], [12, 'ondatrovao'], [16, 'faisca'],
      [21, 'agilidade'], [26, 'mordida'], [31, 'raio'], [38, 'trovao'],
    ],
    stages: [
      { id: 'faisquim', name: 'Faisquim', types: ['eletrico'], base: [35, 55, 40, 50, 50, 90], colors: ['#ffd84a', '#fff4c0', '#3a3a5a'], height: '0,4 m', weight: '6 kg', entry: 'Acumula eletricidade estática esfregando a cauda na grama. Vive em bandos agitados.' },
      { id: 'voltaro', name: 'Voltaro', types: ['eletrico'], base: [55, 75, 55, 75, 65, 105], colors: ['#ffc21a', '#fff0a0', '#2a2a4a'], height: '0,9 m', weight: '24 kg', entry: 'Corre tão rápido que deixa rastros de faíscas. Seu pelo arrepia antes de tempestades.' },
      { id: 'trovarte', name: 'Trovarte', types: ['eletrico'], base: [70, 90, 65, 110, 80, 125], colors: ['#f0a800', '#ffe880', '#1a1a3a'], height: '1,4 m', weight: '41 kg', entry: 'Invoca raios com um uivo. Nas noites de tempestade, ilumina o céu inteiro.' },
    ],
  },
  {
    family: 'golem',
    evo: [20, 34],
    catchRates: [190, 90, 45],
    learnset: [
      [1, 'investida'], [1, 'endurecer'], [5, 'areia'], [8, 'pedrada'], [13, 'tumba'], [18, 'corpo'],
      [24, 'deslize'], [30, 'ferrea'], [36, 'gume'], [42, 'total'],
    ],
    stages: [
      { id: 'pedrisco', name: 'Pedrisco', types: ['pedra'], base: [40, 80, 100, 30, 30, 20], colors: ['#a89a80', '#d8ccb0', '#5ad0c0'], height: '0,4 m', weight: '20 kg', entry: 'Fica imóvel nas trilhas e é confundido com uma pedra. Quem tropeça nele se arrepende.' },
      { id: 'rochedo', name: 'Rochedo', types: ['pedra'], base: [60, 95, 115, 45, 45, 35], colors: ['#8e806a', '#c8baa0', '#3ac8e0'], height: '1,0 m', weight: '105 kg', entry: 'Rola montanha abaixo sem se machucar. Os cristais em seu corpo crescem com a idade.' },
      { id: 'montanhar', name: 'Montanhar', types: ['pedra'], base: [85, 120, 130, 55, 65, 45], colors: ['#76685a', '#b0a088', '#2ab0ff'], height: '1,7 m', weight: '300 kg', entry: 'Quando bate no peito, o chão treme. Os cristais brilham ao absorver o sol.' },
    ],
  },
  {
    family: 'bird',
    evo: [16, 30],
    catchRates: [255, 120, 45],
    learnset: [
      [1, 'bicada'], [1, 'rosnado'], [5, 'lufada'], [9, 'rapido'], [13, 'areia'], [17, 'asa'],
      [23, 'agilidade'], [29, 'aereo'], [35, 'hiperpresa'], [41, 'bravo'],
    ],
    stages: [
      { id: 'piulim', name: 'Piulim', types: ['normal', 'voador'], base: [40, 45, 40, 35, 35, 56], colors: ['#c89a6a', '#fff0d8', '#ff9a3a'], height: '0,3 m', weight: '1,8 kg', entry: 'Pia sem parar ao amanhecer. Muito comum, mas surpreendentemente corajoso.' },
      { id: 'ventania', name: 'Ventania', types: ['normal', 'voador'], base: [63, 60, 55, 50, 50, 71], colors: ['#a8784a', '#ffe8c8', '#ff7a1a'], height: '1,1 m', weight: '30 kg', entry: 'Defende seu território com rajadas de vento. Enxerga uma presa a quilômetros.' },
      { id: 'tempestrix', name: 'Tempestrix', types: ['normal', 'voador'], base: [83, 85, 75, 65, 70, 101], colors: ['#7e5a3a', '#ffe0b0', '#ff5a1a'], height: '1,5 m', weight: '40 kg', entry: 'Bate as asas e cria tempestades. As penas da crista ficam vermelhas em batalha.' },
    ],
  },
  {
    family: 'bug',
    evo: [7, 12],
    catchRates: [255, 120, 45],
    learnset: [
      [1, 'investida'], [1, 'seda'], [4, 'ferroada'], [7, 'endurecer'], [12, 'confusao'], [14, 'pozinho'],
      [17, 'picada'], [21, 'lufada'], [25, 'sono'], [29, 'zumbido'], [34, 'tesoura'], [40, 'psiquico'],
    ],
    stages: [
      { id: 'lagartim', name: 'Lagartim', types: ['inseto'], base: [45, 30, 35, 20, 20, 45], colors: ['#8ad84a', '#fff07a', '#ff5a5a'], height: '0,3 m', weight: '2,9 kg', entry: 'Come o próprio peso em folhas por dia. As antenas soltam um cheiro que espanta inimigos.' },
      { id: 'casulinho', name: 'Casulinho', types: ['inseto'], base: [50, 20, 55, 25, 25, 30], colors: ['#c8d85a', '#f0f7b0', '#7a8a2a'], height: '0,6 m', weight: '9,9 kg', entry: 'Mal se mexe dentro do casulo, mas por dentro está se transformando a toda velocidade.' },
      { id: 'borbolux', name: 'Borbolux', types: ['inseto', 'voador'], base: [60, 45, 50, 90, 80, 70], colors: ['#9a7aff', '#ffffff', '#ff8ad8'], height: '1,1 m', weight: '32 kg', entry: 'As escamas das asas brilham no escuro. Dançam em bandos em noites de lua cheia.' },
    ],
  },
  {
    family: 'bunny',
    evo: [15, 28],
    catchRates: [255, 127, 60],
    learnset: [
      [1, 'investida'], [1, 'rosnado'], [4, 'rapido'], [8, 'olhar'], [12, 'mordida'], [16, 'hiperpresa'],
      [21, 'danca'], [26, 'corpo'], [31, 'recuperar'], [37, 'total'],
    ],
    stages: [
      { id: 'felpo', name: 'Felpo', types: ['normal'], base: [45, 50, 40, 30, 40, 70], colors: ['#f0e0d0', '#ffb8c8', '#8a6a5a'], height: '0,3 m', weight: '3,5 kg', entry: 'As orelhas enormes captam sons a longas distâncias. Foge pulando em zigue-zague.' },
      { id: 'felpudo', name: 'Felpudo', types: ['normal'], base: [65, 75, 55, 40, 55, 85], colors: ['#e0c8b0', '#ff98b0', '#6a4a3a'], height: '0,8 m', weight: '17 kg', entry: 'Seu chute é capaz de partir troncos. Muito leal ao seu treinador.' },
      { id: 'felpardo', name: 'Felpardo', types: ['normal'], base: [90, 100, 70, 50, 70, 105], colors: ['#c8a888', '#ff7898', '#4a3028'], height: '1,4 m', weight: '45 kg', entry: 'Guardião das clareiras. Sua pelagem macia esconde músculos de aço.' },
    ],
  },
  {
    family: 'psy',
    evo: [18, 30],
    catchRates: [190, 90, 45],
    learnset: [
      [1, 'investida'], [1, 'confusao'], [6, 'hipnose'], [10, 'olhar'], [14, 'psicorraio'], [19, 'calma'],
      [24, 'lambida'], [28, 'psiquico'], [34, 'recuperar'], [40, 'futuro'],
    ],
    stages: [
      { id: 'mentin', name: 'Mentin', types: ['psiquico'], base: [40, 25, 40, 70, 60, 55], colors: ['#ffa8d8', '#ffffff', '#7a5aff'], height: '0,4 m', weight: '4 kg', entry: 'Flutua alguns centímetros acima do chão. Sente as emoções de quem está por perto.' },
      { id: 'psicana', name: 'Psicana', types: ['psiquico'], base: [55, 35, 55, 95, 80, 75], colors: ['#ff88c8', '#fff0ff', '#5a3ae8'], height: '1,0 m', weight: '20 kg', entry: 'A gema em sua testa mostra o futuro próximo. Evita batalhas que sabe que vai perder.' },
      { id: 'oraculux', name: 'Oraculux', types: ['psiquico'], base: [75, 50, 70, 125, 105, 95], colors: ['#e85ab0', '#ffe8ff', '#3a1ac8'], height: '1,5 m', weight: '48 kg', entry: 'Seus três olhos enxergam o passado, o presente e o futuro. Raramente é visto.' },
    ],
  },
  {
    family: 'shade',
    evo: [20, 32],
    catchRates: [190, 90, 45],
    learnset: [
      [1, 'lambida'], [1, 'assustar'], [5, 'furtivo'], [9, 'toxico'], [13, 'mordida'], [18, 'hipnose'],
      [23, 'bolasombra'], [28, 'asa'], [33, 'pulsonoturno'], [39, 'aereo'],
    ],
    stages: [
      { id: 'sombrio', name: 'Sombrio', types: ['sombra'], base: [40, 45, 35, 55, 45, 70], colors: ['#5a4a8a', '#c8b8ff', '#ffe04a'], height: '0,4 m', weight: '0,5 kg', entry: 'Uma nuvem de sombra viva. Só aparece à noite ou em lugares escuros.' },
      { id: 'umbrafo', name: 'Umbrafo', types: ['sombra'], base: [55, 65, 50, 75, 60, 90], colors: ['#43357a', '#b0a0f0', '#ffd02a'], height: '1,0 m', weight: '1,2 kg', entry: 'Imita sombras de outros seres para assustar viajantes. Ri baixinho no escuro.' },
      { id: 'noctarion', name: 'Noctarion', types: ['sombra', 'voador'], base: [75, 85, 70, 100, 80, 110], colors: ['#2e2260', '#9a88e8', '#ffc010'], height: '1,6 m', weight: '40 kg', entry: 'Suas asas engolem a luz. Reina nas noites sem lua da Clareira Antiga.' },
    ],
  },
];

const xpYields = [62, 142, 236];

export const SPECIES: Record<string, Species> = {};
export const DEX_ORDER: string[] = [];

LINES.forEach((line, li) => {
  line.stages.forEach((s, si) => {
    const next = line.stages[si + 1];
    const [hp, atk, def, spa, spd, spe] = s.base;
    SPECIES[s.id] = {
      id: s.id,
      dex: li * 3 + si + 1,
      name: s.name,
      types: s.types,
      base: { hp, atk, def, spa, spd, spe },
      catchRate: line.catchRates[si],
      xpYield: xpYields[si],
      family: line.family,
      stage: (si + 1) as 1 | 2 | 3,
      evolvesTo: next?.id,
      evolveLevel: next ? line.evo[si] : undefined,
      learnset: line.learnset,
      colors: s.colors,
      height: s.height,
      weight: s.weight,
      entry: s.entry,
    };
    DEX_ORDER.push(s.id);
  });
});

export function species(id: string): Species {
  const s = SPECIES[id];
  if (!s) throw new Error(`Unknown species ${id}`);
  return s;
}

export const STARTERS = ['brasito', 'gotim', 'brotinho'];
