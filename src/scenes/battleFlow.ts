import { audio } from '../audio';
import type { Game } from '../game';
import { Battle, type BattleResult, type TrainerInfo } from '../game/battle';
import { canEvolve, type Mon } from '../game/monster';
import { whiteout } from '../game/state';
import { BattleScene } from './battle';
import { EvolutionScene } from './evolution';
import type { Overworld } from './overworld';

export interface StartOpts {
  enemies: Mon[];
  bg: string;
  trainer?: TrainerInfo & { look: string; music?: string };
  noWhiteout?: boolean;
}

export async function startBattle(g: Game, ow: Overworld, opts: StartOpts): Promise<BattleResult> {
  const s = g.state;
  const prevMusic = ow.map.music;
  const music = opts.trainer?.music ?? (opts.trainer ? 'trainer' : 'battle');
  audio.music(music);
  await ow.battleTransition();
  const battle = new Battle(s.party, opts.enemies, { bag: s.bag, trainer: opts.trainer });
  const scene = new BattleScene(g, battle, { bg: opts.bg, trainer: opts.trainer, night: ow.isNight(), music });
  g.push(scene);
  ow.clearTransition();
  scene.run();
  const result = await scene.done;
  await g.sleep(300);
  await g.fade(1, 350);
  g.pop(scene);
  ow.clearTransition();

  if (result === 'lose') {
    if (opts.noWhiteout) {
      for (const m of s.party) {
        m.hp = Math.max(1, m.hp);
      }
      const { healParty } = await import('../game/state');
      healParty(s);
      await g.fade(0, 300);
      audio.music(prevMusic);
      return result;
    }
    const lost = whiteout(s);
    ow.load(s.map, s.x, s.y, 'up');
    await g.fade(0, 400);
    await g.say(`Você correu de volta para um lugar seguro, protegendo suas criaturas exaustas... e perdeu ${'$' + lost} pelo caminho.`);
    await g.say('Suas criaturas foram curadas. Descanse e tente de novo!');
    g.autosave();
    return result;
  }
  await g.fade(0, 300);
  audio.music(prevMusic);

  // evolutions after battle
  for (const mon of s.party) {
    if (!battle.leveled.has(mon.uid)) continue;
    if (canEvolve(mon)) await evolveFlow(g, mon);
  }
  audio.music(ow.map.music);
  g.autosave();
  return result;
}

export function evolveFlow(g: Game, mon: Mon): Promise<void> {
  return new Promise((res) => {
    const sc = new EvolutionScene(g, mon, () => {
      g.pop(sc);
      res();
    });
    g.push(sc);
    sc.run();
  });
}
