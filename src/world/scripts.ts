import { audio } from '../audio';
import type { Game } from '../game';
import type { Overworld } from '../scenes/overworld';
import { species, STARTERS } from '../data/species';
import { createMon, displayName } from '../game/monster';
import { addMon, healParty } from '../game/state';
import { startBattle } from '../scenes/battleFlow';
import { BoxScene, ShopScene, StarterScene } from '../scenes/menus';

/** Starter that beats the player's choice. */
export function rivalStarter(g: Game): string {
  const mine = STARTERS.find((id) => g.state.flags['starter_' + id]) ?? 'brasito';
  return { brasito: 'gotim', gotim: 'brotinho', brotinho: 'brasito' }[mine] ?? 'gotim';
}

async function heal(g: Game, ow: Overworld) {
  audio.music(null);
  await g.fade(0.6, 200, '#ffffff');
  await audio.jingleDuck('heal', (ms) => g.sleep(ms));
  healParty(g.state);
  await g.fade(0, 250, '#ffffff');
  audio.music(ow.map.music);
}

type ScriptFn = (g: Game, ow: Overworld, npc?: Overworld['npcs'][number]) => Promise<void>;

const SCRIPTS: Record<string, ScriptFn> = {
  async mae(g, ow) {
    const s = g.state;
    if (!s.flags.starter) {
      await g.say('Mãe: Bom dia, dorminhoco! O Professor Ipê passou aqui cedinho.');
      await g.say('Mãe: Ele disse que hoje você vai receber sua primeira criatura! O laboratório fica a leste da praça.');
      return;
    }
    await g.say('Mãe: Que saudade! Você parece cansado da caçada. Descanse um pouquinho aqui.');
    await heal(g, ow);
    await g.say('Mãe: Pronto! Todas as suas criaturas estão descansadas. Boa caçada, meu bem!');
  },
  async guarda(g) {
    if (!g.state.flags.starter) await g.say('Guarda: A Mata Selvagem fica ao norte. Sem uma criatura é perigoso demais! Fale com o Prof. Ipê no laboratório.');
    else await g.say('Guarda: Boa caçada! Lembre-se: se suas criaturas cansarem, o Centro de Cura atende de graça.');
  },
  async bloqueio(g, ow) {
    const guard = ow.npcs.find((n) => n.def.id === 'guarda');
    if (guard) {
      guard.bubble = 700;
      ow.face(guard, ow.player);
    }
    await g.say('Guarda: Ei, espere! A mata é perigosa sem uma criatura para te proteger. Vá até o laboratório do Prof. Ipê primeiro!');
    await ow.walk(ow.player, ['down']);
  },
  async prof(g) {
    const s = g.state;
    if (!s.flags.starter) {
      await g.say('Prof. Ipê: Olá! Que bom que você veio. Eu sou o Professor Ipê e estudo as criaturas da Mata Selvagem.');
      await g.say('Prof. Ipê: Sobre a mesa estão três Esferas, cada uma com uma criatura rara. Escolha a sua parceira!');
      return;
    }
    const seen = s.seen.length;
    const caught = s.caught.length;
    await g.say(`Prof. Ipê: Vejamos sua Caçadex... ${seen} criaturas vistas e ${caught} capturadas.`);
    if (caught >= 30) await g.say('Prof. Ipê: INCRÍVEL! Você completou a Caçadex! Você é a maior caçadora... ou caçador... que esta vila já viu!');
    else if (caught >= 20) await g.say('Prof. Ipê: Excelente! Você já é uma referência em pesquisa de campo. Continue assim!');
    else if (caught >= 10) await g.say('Prof. Ipê: Muito bem! Algumas criaturas só aparecem à noite ou nas partes mais fundas da mata.');
    else await g.say('Prof. Ipê: Bom começo! Enfraqueça as criaturas e use Esferas para capturá-las. Cada espécie evolui duas vezes!');
  },
  async kai(g) {
    await g.say('Kai: Opa! O professor disse que eu também ganho uma criatura hoje. Pode escolher primeiro, eu sou educado... desta vez.');
  },
  async starterTable(g, ow) {
    const s = g.state;
    if (s.flags.starter) {
      await g.say('São as Esferas de pesquisa do Prof. Ipê. Agora estão vazias.');
      return;
    }
    let chosen: string | null = null;
    while (!chosen) {
      const pick = await new Promise<string | null>((res) => {
        const sc = new StarterScene(g, (id) => {
          g.pop(sc);
          res(id);
        });
        g.push(sc);
      });
      if (!pick) return;
      const sp = species(pick);
      if (await g.yesNo(`Você quer ${sp.name}, a criatura do tipo ${sp.types[0] === 'fogo' ? 'Fogo' : sp.types[0] === 'agua' ? 'Água' : 'Planta'}?`)) chosen = pick;
    }
    const mon = createMon(chosen, 5);
    mon.ot = s.name;
    addMon(s, mon);
    s.flags.starter = true;
    s.flags['starter_' + chosen] = true;
    audio.music(null);
    await audio.jingleDuck('caught', (ms) => g.sleep(ms));
    await g.say(`Você recebeu ${species(chosen).name}!`);
    audio.music(ow.map.music);
    s.bag.esfera = (s.bag.esfera ?? 0) + 5;
    s.bag.pocao = (s.bag.pocao ?? 0) + 3;
    await g.say('Prof. Ipê: Ótima escolha! Leve também estas 5 Esferas, 3 Poções e esta Caçadex. Ela registra cada criatura que você encontrar.');
    await g.say('Prof. Ipê: Na Mata Selvagem, ao norte da vila, vivem dezenas de espécies. Capture todas e traga seus dados para mim!');
    // rival
    const kai = ow.npcs.find((n) => n.def.id === 'kai');
    const rid = rivalStarter(g);
    if (kai) {
      await g.say('Kai: Minha vez! Então eu fico com...');
      await ow.walk(kai, ['left'], 260);
      kai.dir = 'left';
      await g.say(`Kai: ...este aqui! ${species(rid).name}! Ele tem vantagem contra o seu. Hehe.`);
      ow.face(kai, ow.player);
      kai.bubble = 800;
      await g.say('Kai: Vamos testar nossas criaturas agora mesmo! Prepare-se!');
      const res = await startBattle(g, ow, {
        enemies: [createMon(rid, 5)],
        bg: 'lab',
        trainer: { name: 'Kai', title: 'Rival', reward: 300, loseText: 'O quê?! Perdi logo na primeira?!', look: 'rival' },
        noWhiteout: true,
      });
      s.flags.rival1 = true;
      if (res === 'lose') await g.say('Kai: Hah! Eu sabia! Mas não fica triste, foi só a primeira. Vou treinar na Clareira Antiga, te vejo lá!');
      else await g.say('Kai: Tá bom, tá bom... você teve sorte. Vou treinar na Clareira Antiga e na próxima eu ganho!');
      healParty(s);
      await g.say('Prof. Ipê: Que batalha! Deixa eu curar suas criaturas... Pronto!');
      await ow.walk(kai, ['down', 'down', 'down', 'down', 'down', 'down'], 200);
      ow.npcs = ow.npcs.filter((n) => n !== kai);
      g.autosave();
    }
  },
  async enfermeira(g, ow) {
    const yes = await g.yesNo('Enfermeira Clara: Bem-vindo ao Centro de Cura! Quer que eu cuide das suas criaturas?');
    if (!yes) {
      await g.say('Enfermeira Clara: Volte sempre que precisar!');
      return;
    }
    if (!g.state.party.length) {
      await g.say('Enfermeira Clara: Você ainda não tem criaturas! Passe no laboratório do Prof. Ipê.');
      return;
    }
    await g.say('Enfermeira Clara: Certo! Me empreste suas criaturas um instante...');
    await heal(g, ow);
    g.state.lastHeal = { map: 'centro', x: 6, y: 5 };
    g.autosave();
    await g.say('Enfermeira Clara: Prontinho! Suas criaturas estão em plena forma. Boa caçada!');
  },
  async curandeira(g, ow) {
    const yes = await g.yesNo('Curandeira Mel: A mata cansa, não é? Quer que eu cure suas criaturas?');
    if (!yes) return;
    await heal(g, ow);
    await g.say('Curandeira Mel: Pronto! Estou sempre aqui no meio da trilha. Cuide-se!');
  },
  async vendedor(g) {
    const r = await g.ask('Vendedor: Bem-vindo ao Mercado Aurora! Como posso ajudar?', ['Comprar/Vender', 'Nada, obrigado'], 1);
    if (r !== 0) {
      await g.say('Vendedor: Volte sempre!');
      return;
    }
    await new Promise<void>((res) => {
      const sc = new ShopScene(g, () => {
        g.pop(sc);
        res();
      });
      g.push(sc);
    });
    g.autosave();
    await g.say('Vendedor: Obrigado pela preferência!');
  },
  async pc(g) {
    audio.sfx('confirm');
    await g.say('Você ligou o computador. Acessando o sistema de armazenamento de criaturas...');
    await new Promise<void>((res) => {
      const sc = new BoxScene(g, () => {
        g.pop(sc);
        res();
      });
      g.push(sc);
    });
    g.autosave();
  },
  async livros(g) {
    await g.say('"Guia do Caçador, cap. 3: criaturas paralisadas ou dormindo são muito mais fáceis de capturar."');
  },
  async tv(g) {
    await g.say('Está passando um programa sobre a Líder Íris. "A tempestade é serena até que alguém a desafie!"');
  },
  async maquina(g) {
    await g.say('Uma máquina cheia de luzes piscando. Melhor não mexer.');
  },
  async prateleira(g) {
    await g.say('Prateleiras cheias de Esferas e Poções. Para comprar, fale com o vendedor no balcão.');
  },
  async cama(g) {
    await g.say('Sua cama. Ainda está quentinha...');
  },
};

export async function runScript(g: Game, ow: Overworld, id: string, npc?: Overworld['npcs'][number]) {
  const fn = SCRIPTS[id];
  if (fn) return fn(g, ow, npc);
  await g.say(id);
}

export async function trainerBattle(g: Game, ow: Overworld, npc: Overworld['npcs'][number], talked = false) {
  const t = npc.def.trainer!;
  const s = g.state;
  const times = s.defeated[npc.def.id] ?? 0;
  const pfx = `${t.name}: `;
  if (times > 0) {
    if (!talked) return;
    await g.say(pfx + t.after);
    if (!s.party.some((m) => m.hp > 0)) return;
    if (!(await g.yesNo(`${t.name}: Quer uma revanche? Eu treinei bastante!`))) return;
  } else {
    if (!s.party.some((m) => m.hp > 0)) {
      await g.say(pfx + 'Suas criaturas estão exaustas! Cure-as e volte para batalhar.');
      return;
    }
    await g.say(pfx + t.intro);
  }
  const bonus = Math.min(15, times * 3);
  const enemies = t.team.map(([id, lvl]) => {
    let sid = id === 'RIVAL2' ? species(rivalStarter(g)).evolvesTo! : id;
    const L = lvl + bonus;
    let sp = species(sid);
    while (times > 0 && sp.evolvesTo && sp.evolveLevel && L >= sp.evolveLevel + 2) sp = species(sp.evolvesTo);
    sid = sp.id;
    return createMon(sid, L);
  });
  const res = await startBattle(g, ow, {
    enemies,
    bg: t.bg,
    trainer: { name: t.name, title: t.title, reward: t.reward + bonus * 60, loseText: t.lose, look: npc.def.look, music: t.isLeader ? 'gym' : undefined },
  });
  if (res === 'win') {
    s.defeated[npc.def.id] = times + 1;
    if (t.isLeader && !s.flags.badge) {
      s.flags.badge = true;
      s.badges = 1;
      audio.music(null);
      await audio.jingleDuck('badge', (ms) => g.sleep(ms));
      await g.say('Você recebeu a INSÍGNIA AURORA da Líder Íris!');
      await g.say('Íris: Esta insígnia prova que você e suas criaturas confiam umas nas outras. Estou orgulhosa!');
      s.bag.ultraesfera = (s.bag.ultraesfera ?? 0) + 5;
      await g.say('Íris: Leve também estas 5 Ultra Esferas. Na Clareira Antiga vivem criaturas raras que vão precisar delas.');
      await g.say('Parabéns! Você venceu o Ginásio Aurora. Continue caçando para completar a Caçadex com todas as 30 criaturas!');
      audio.music(ow.map.music);
    } else await g.say(pfx + t.after);
    g.autosave();
  }
  void displayName;
}
