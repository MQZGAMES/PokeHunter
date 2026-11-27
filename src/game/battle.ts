import { move, STAT_NAMES, STATUS_INFO, type MoveData, type StatKey, type StatusId } from '../data/moves';
import { species } from '../data/species';
import { effectiveness, type ElementType } from '../data/types';
import { item } from '../data/items';
import {
  applyItem,
  calcStats,
  displayName,
  gainXp,
  maxHp,
  tryLearn,
  replaceMove,
  xpToNext,
  type LevelUpInfo,
  type Mon,
  type Rng,
  type Stats,
} from './monster';

export type Side = 'player' | 'enemy';

export type BattleEvent =
  | { t: 'text'; text: string }
  | { t: 'send'; side: Side; mon: Mon }
  | { t: 'withdraw'; side: Side }
  | { t: 'move'; side: Side; moveId: string }
  | { t: 'hit'; side: Side; hp: number; maxHp: number; eff: number; crit: boolean; damage: number; moveType: ElementType }
  | { t: 'hp'; side: Side; hp: number; maxHp: number }
  | { t: 'status'; side: Side; status: StatusId | null }
  | { t: 'statusTick'; side: Side; status: StatusId }
  | { t: 'stat'; side: Side; key: StatKey; delta: number }
  | { t: 'faint'; side: Side }
  | { t: 'ball'; ball: string; shakes: number; caught: boolean }
  | { t: 'xp'; uid: string; amount: number; cur: number; need: number; level: number }
  | { t: 'levelup'; uid: string; info: LevelUpInfo }
  | { t: 'learned'; uid: string; moveId: string }
  | { t: 'money'; amount: number }
  | { t: 'end'; result: BattleResult };

export type BattleResult = 'win' | 'lose' | 'caught' | 'run';
export type Phase = 'choose' | 'forceSwitch' | 'learn' | 'ended';

export interface TrainerInfo {
  name: string;
  title: string;
  reward: number;
  loseText: string;
}

export type Action =
  | { kind: 'move'; slot: number }
  | { kind: 'switch'; index: number }
  | { kind: 'item'; itemId: string; target: number }
  | { kind: 'ball'; itemId: string }
  | { kind: 'run' };

type Stages = Record<StatKey, number>;
const zeroStages = (): Stages => ({ atk: 0, def: 0, spa: 0, spd: 0, spe: 0, acc: 0, eva: 0 });

interface Active {
  index: number;
  stages: Stages;
  flinch: boolean;
}

export interface BattleOptions {
  rng?: Rng;
  trainer?: TrainerInfo;
  bag: Record<string, number>;
}

export function stageMult(s: number): number {
  return s >= 0 ? (2 + s) / 2 : 2 / (2 - s);
}
export function accMult(s: number): number {
  return s >= 0 ? (3 + s) / 3 : 3 / (3 - s);
}

export interface DamageResult {
  damage: number;
  eff: number;
  crit: boolean;
}

export function computeDamage(
  attacker: Mon,
  defender: Mon,
  mv: MoveData,
  aStages: Stages,
  dStages: Stages,
  rng: Rng,
  forceCrit?: boolean,
): DamageResult {
  const a = calcStats(attacker);
  const d = calcStats(defender);
  const physical = mv.cat === 'fisico';
  const eff = mv.id === 'desespero' ? 1 : effectiveness(mv.type, species(defender.species).types);
  if (eff === 0) return { damage: 0, eff, crit: false };
  const critChance = mv.fx?.highCrit ? 1 / 8 : 1 / 16;
  const crit = forceCrit ?? rng() < critChance;
  let aStage = physical ? aStages.atk : aStages.spa;
  let dStage = physical ? dStages.def : dStages.spd;
  if (crit) {
    aStage = Math.max(0, aStage);
    dStage = Math.min(0, dStage);
  }
  let atk = (physical ? a.atk : a.spa) * stageMult(aStage);
  const def = (physical ? d.def : d.spd) * stageMult(dStage);
  if (physical && attacker.status === 'brn') atk *= 0.5;
  const base = Math.floor(Math.floor((Math.floor((2 * attacker.level) / 5 + 2) * mv.power * atk) / def) / 50) + 2;
  const stab = species(attacker.species).types.includes(mv.type) && mv.id !== 'desespero' ? 1.5 : 1;
  const rand = 0.85 + rng() * 0.15;
  const damage = Math.max(1, Math.floor(base * stab * eff * (crit ? 1.5 : 1) * rand));
  return { damage, eff, crit };
}

/** Gen 3 style capture. Returns number of shakes (0-3) and whether it was caught. */
export function captureCheck(target: Mon, ballRate: number, rng: Rng): { shakes: number; caught: boolean } {
  const M = maxHp(target);
  const H = Math.max(1, target.hp);
  const rate = species(target.species).catchRate;
  const statusBonus = target.status === 'slp' ? 2 : target.status ? 1.5 : 1;
  // modern low-level bonus: young creatures are easier to catch
  const lowBonus = target.level < 13 ? (36 - 2 * target.level) / 10 : 1;
  const a = Math.floor((((3 * M - 2 * H) * rate * ballRate) / (3 * M)) * statusBonus * lowBonus);
  if (a >= 255) return { shakes: 3, caught: true };
  const b = Math.floor(1048560 / Math.sqrt(Math.sqrt(16711680 / Math.max(1, a))));
  let shakes = 0;
  for (let i = 0; i < 4; i++) {
    if (Math.floor(rng() * 65536) < b) shakes++;
    else break;
  }
  return { shakes: Math.min(3, shakes), caught: shakes === 4 };
}

export class Battle {
  readonly rng: Rng;
  readonly trainer?: TrainerInfo;
  readonly wild: boolean;
  phase: Phase = 'choose';
  result: BattleResult | null = null;
  p: Active;
  e: Active;
  runAttempts = 0;
  participants = new Set<string>();
  pendingLearn: { uid: string; moveId: string }[] = [];
  caught: Mon | null = null;
  moneyEarned = 0;
  /** uids that leveled up in this battle (for evolution checks) */
  leveled = new Set<string>();
  private enemyFaintHandled = false;

  constructor(
    public party: Mon[],
    public enemies: Mon[],
    private opts: BattleOptions,
  ) {
    this.rng = opts.rng ?? Math.random;
    this.trainer = opts.trainer;
    this.wild = !opts.trainer;
    const first = party.findIndex((m) => m.hp > 0);
    if (first < 0) throw new Error('No healthy party member');
    this.p = { index: first, stages: zeroStages(), flinch: false };
    this.e = { index: 0, stages: zeroStages(), flinch: false };
    this.participants.add(party[first].uid);
  }

  get bag() {
    return this.opts.bag;
  }
  get pm(): Mon {
    return this.party[this.p.index];
  }
  get em(): Mon {
    return this.enemies[this.e.index];
  }

  label(side: Side, _cap = true): string {
    const mon = side === 'player' ? this.pm : this.em;
    const n = displayName(mon);
    if (side === 'player') return n;
    return this.wild ? `${n} selvagem` : `${n} inimigo`;
  }

  intro(): BattleEvent[] {
    const ev: BattleEvent[] = [];
    if (this.wild) {
      ev.push({ t: 'send', side: 'enemy', mon: this.em });
      ev.push({ t: 'text', text: `Um ${displayName(this.em)} selvagem apareceu!` });
    } else {
      ev.push({ t: 'text', text: `${this.trainer!.title} ${this.trainer!.name} quer batalhar!` });
      ev.push({ t: 'text', text: `${this.trainer!.name} enviou ${displayName(this.em)}!` });
      ev.push({ t: 'send', side: 'enemy', mon: this.em });
    }
    ev.push({ t: 'text', text: `Vai, ${displayName(this.pm)}!` });
    ev.push({ t: 'send', side: 'player', mon: this.pm });
    return ev;
  }

  usableMoves(mon: Mon): number[] {
    return mon.moves.map((m, i) => (m.pp > 0 ? i : -1)).filter((i) => i >= 0);
  }

  /** Player chooses an action during the 'choose' phase. */
  act(action: Action): BattleEvent[] {
    if (this.phase !== 'choose') return [];
    const ev: BattleEvent[] = [];
    const enemyMoveSlot = this.chooseEnemyMove();

    // Non-move actions happen first
    if (action.kind === 'run') {
      if (!this.wild) {
        ev.push({ t: 'text', text: 'Não dá para fugir de uma batalha contra treinador!' });
        return ev;
      }
      this.runAttempts++;
      const ps = this.effSpeed('player');
      const es = this.effSpeed('enemy');
      const odds = Math.floor((ps * 128) / Math.max(1, es)) + 30 * this.runAttempts;
      if (ps >= es || Math.floor(this.rng() * 256) < odds) {
        ev.push({ t: 'text', text: 'Você fugiu com segurança!' });
        this.finish('run', ev);
        return ev;
      }
      ev.push({ t: 'text', text: 'Não conseguiu fugir!' });
      this.enemyTurnOnly(enemyMoveSlot, ev);
      this.endTurn(ev);
      return ev;
    }

    if (action.kind === 'switch') {
      const target = this.party[action.index];
      if (!target || target.hp <= 0 || action.index === this.p.index) return [];
      ev.push({ t: 'text', text: `Volte, ${displayName(this.pm)}!` });
      ev.push({ t: 'withdraw', side: 'player' });
      this.p = { index: action.index, stages: zeroStages(), flinch: false };
      this.participants.add(this.pm.uid);
      ev.push({ t: 'text', text: `Vai, ${displayName(this.pm)}!` });
      ev.push({ t: 'send', side: 'player', mon: this.pm });
      this.enemyTurnOnly(enemyMoveSlot, ev);
      this.endTurn(ev);
      return ev;
    }

    if (action.kind === 'item') {
      const target = this.party[action.target];
      if (!target || (this.bag[action.itemId] ?? 0) <= 0) return [];
      const res = applyItem(target, action.itemId);
      if (!res.ok) {
        ev.push({ t: 'text', text: res.message });
        return ev;
      }
      this.bag[action.itemId]--;
      if (target.hp > 0) this.fainted.delete(target.uid);
      ev.push({ t: 'text', text: `Você usou ${item(action.itemId).name}.` });
      ev.push({ t: 'text', text: res.message });
      if (action.target === this.p.index) {
        ev.push({ t: 'hp', side: 'player', hp: this.pm.hp, maxHp: maxHp(this.pm) });
        ev.push({ t: 'status', side: 'player', status: this.pm.status });
      }
      this.enemyTurnOnly(enemyMoveSlot, ev);
      this.endTurn(ev);
      return ev;
    }

    if (action.kind === 'ball') {
      if ((this.bag[action.itemId] ?? 0) <= 0) return [];
      if (!this.wild) {
        ev.push({ t: 'text', text: 'O treinador bloqueou a esfera! Não roube criaturas dos outros!' });
        return ev;
      }
      this.bag[action.itemId]--;
      const it = item(action.itemId);
      ev.push({ t: 'text', text: `Você lançou uma ${it.name}!` });
      const { shakes, caught } = captureCheck(this.em, it.ballRate ?? 1, this.rng);
      ev.push({ t: 'ball', ball: action.itemId, shakes, caught });
      if (caught) {
        ev.push({ t: 'text', text: `Pronto! ${displayName(this.em)} foi capturado!` });
        this.caught = this.em;
        this.awardXp(ev);
        this.finish('caught', ev);
        return ev;
      }
      const msgs = ['Ah, não! Ele escapou!', 'Ahh! Parecia que ia dar certo!', 'Argh! Quase!', 'Puxa! Foi por pouco!'];
      ev.push({ t: 'text', text: msgs[shakes] });
      this.enemyTurnOnly(enemyMoveSlot, ev);
      this.endTurn(ev);
      return ev;
    }

    // Move vs move
    const pSlot = this.usableMoves(this.pm).length === 0 ? -1 : action.slot;
    if (pSlot >= 0 && this.pm.moves[pSlot]?.pp <= 0) return [];
    const pMove = pSlot < 0 ? move('desespero') : move(this.pm.moves[pSlot].id);
    const eMove = enemyMoveSlot < 0 ? move('desespero') : move(this.em.moves[enemyMoveSlot].id);
    const pPri = pMove.priority ?? 0;
    const ePri = eMove.priority ?? 0;
    let playerFirst: boolean;
    if (pPri !== ePri) playerFirst = pPri > ePri;
    else {
      const ps = this.effSpeed('player');
      const es = this.effSpeed('enemy');
      playerFirst = ps === es ? this.rng() < 0.5 : ps > es;
    }
    const order: [Side, number][] = playerFirst
      ? [['player', pSlot], ['enemy', enemyMoveSlot]]
      : [['enemy', enemyMoveSlot], ['player', pSlot]];
    for (let i = 0; i < order.length; i++) {
      const [side, slot] = order[i];
      const self = side === 'player' ? this.pm : this.em;
      const other = side === 'player' ? this.em : this.pm;
      if (self.hp <= 0 || other.hp <= 0) break;
      this.useMove(side, slot, ev, i === 0);
    }
    this.endTurn(ev);
    return ev;
  }

  private enemyTurnOnly(slot: number, ev: BattleEvent[]) {
    if (this.em.hp > 0 && this.pm.hp > 0) this.useMove('enemy', slot, ev, false);
  }

  effSpeed(side: Side): number {
    const mon = side === 'player' ? this.pm : this.em;
    const act = side === 'player' ? this.p : this.e;
    let s = calcStats(mon).spe * stageMult(act.stages.spe);
    if (mon.status === 'par') s *= 0.5;
    return s;
  }

  chooseEnemyMove(): number {
    const mon = this.em;
    const usable = this.usableMoves(mon);
    if (!usable.length) return -1;
    if (this.wild) return usable[Math.floor(this.rng() * usable.length)];
    // Trainer AI: score each move
    let best = usable[0];
    let bestScore = -Infinity;
    const target = this.pm;
    for (const i of usable) {
      const mv = move(mon.moves[i].id);
      let score: number;
      if (mv.cat !== 'status') {
        const eff = effectiveness(mv.type, species(target.species).types);
        const stab = species(mon.species).types.includes(mv.type) ? 1.5 : 1;
        const a = calcStats(mon);
        const ratio = mv.cat === 'fisico' ? a.atk : a.spa;
        score = mv.power * eff * stab * (mv.acc / 100) * (ratio / 50);
      } else if (mv.fx?.heal) {
        score = mon.hp < maxHp(mon) * 0.45 ? 200 : -10;
      } else if (mv.fx?.status) {
        score = target.status ? -10 : 45;
      } else {
        const st = mv.fx?.stat?.[0];
        const stages = st?.who === 'self' ? this.e.stages : this.p.stages;
        score = st && Math.abs(stages[st.key]) < 2 ? 30 : -5;
      }
      score *= 0.75 + this.rng() * 0.5;
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    return best;
  }

  private useMove(side: Side, slot: number, ev: BattleEvent[], first: boolean) {
    const selfAct = side === 'player' ? this.p : this.e;
    const otherAct = side === 'player' ? this.e : this.p;
    const self = side === 'player' ? this.pm : this.em;
    const other = side === 'player' ? this.em : this.pm;
    const otherSide: Side = side === 'player' ? 'enemy' : 'player';
    const name = this.label(side);

    if (selfAct.flinch) {
      selfAct.flinch = false;
      ev.push({ t: 'text', text: `${name} se assustou e não conseguiu agir!` });
      return;
    }
    if (self.status === 'slp') {
      if (self.sleepTurns > 0) {
        self.sleepTurns--;
        ev.push({ t: 'statusTick', side, status: 'slp' });
        ev.push({ t: 'text', text: `${name} está dormindo profundamente.` });
        return;
      }
      self.status = null;
      ev.push({ t: 'status', side, status: null });
      ev.push({ t: 'text', text: `${name} acordou!` });
    }
    if (self.status === 'par' && this.rng() < 0.25) {
      ev.push({ t: 'statusTick', side, status: 'par' });
      ev.push({ t: 'text', text: `${name} está paralisado! Não consegue se mover!` });
      return;
    }

    let mv: MoveData;
    if (slot < 0) {
      mv = move('desespero');
      ev.push({ t: 'text', text: `${name} não tem mais PP!` });
    } else {
      const ms = self.moves[slot];
      ms.pp = Math.max(0, ms.pp - 1);
      mv = move(ms.id);
    }
    ev.push({ t: 'text', text: `${name} usou ${mv.name}!` });
    ev.push({ t: 'move', side, moveId: mv.id });

    // Self-targeting status moves
    const selfOnly = mv.cat === 'status' && (mv.fx?.heal || mv.fx?.stat?.every((s) => s.who === 'self'));
    if (!selfOnly && !mv.fx?.neverMiss) {
      const hitChance = (mv.acc / 100) * accMult(Math.max(-6, Math.min(6, selfAct.stages.acc - otherAct.stages.eva)));
      if (this.rng() >= hitChance) {
        ev.push({ t: 'text', text: `${name} errou o ataque!` });
        return;
      }
    }

    if (mv.cat !== 'status') {
      const res = computeDamage(self, other, mv, selfAct.stages, otherAct.stages, this.rng);
      if (res.eff === 0) {
        ev.push({ t: 'text', text: `Não afeta ${this.label(otherSide, false)}...` });
        return;
      }
      const dealt = Math.min(other.hp, res.damage);
      other.hp -= dealt;
      ev.push({ t: 'hit', side: otherSide, hp: other.hp, maxHp: maxHp(other), eff: res.eff, crit: res.crit, damage: dealt, moveType: mv.type });
      if (res.crit) ev.push({ t: 'text', text: 'Um golpe crítico!' });
      if (res.eff > 1) ev.push({ t: 'text', text: 'É super eficaz!' });
      else if (res.eff < 1) ev.push({ t: 'text', text: 'Não é muito eficaz...' });

      if (mv.fx?.drain && dealt > 0 && self.hp > 0) {
        const heal = Math.max(1, Math.floor(dealt * mv.fx.drain));
        self.hp = Math.min(maxHp(self), self.hp + heal);
        ev.push({ t: 'hp', side, hp: self.hp, maxHp: maxHp(self) });
        ev.push({ t: 'text', text: `${this.label(otherSide)} teve a energia drenada!` });
      }
      if (mv.fx?.recoil && dealt > 0) {
        const rec = Math.max(1, Math.floor(dealt * mv.fx.recoil));
        self.hp = Math.max(0, self.hp - rec);
        ev.push({ t: 'hp', side, hp: self.hp, maxHp: maxHp(self) });
        ev.push({ t: 'text', text: `${name} sofreu dano de recuo!` });
      }
      if (other.hp <= 0) {
        this.faint(otherSide, ev);
      } else {
        if (mv.fx?.status && this.rng() < mv.fx.status.chance) this.inflict(otherSide, mv.fx.status.id, ev, false);
        if (mv.fx?.flinch && first && this.rng() < mv.fx.flinch) otherAct.flinch = true;
        if (mv.fx?.stat) for (const st of mv.fx.stat) if (st.chance === undefined || this.rng() < st.chance) this.changeStat(st.who === 'self' ? side : otherSide, st.key, st.delta, ev);
      }
      if (self.hp <= 0) this.faint(side, ev);
      return;
    }

    // Status moves
    let did = false;
    if (mv.fx?.heal) {
      const mhp = maxHp(self);
      if (self.hp >= mhp) {
        ev.push({ t: 'text', text: `O HP de ${name} já está cheio!` });
        return;
      }
      self.hp = Math.min(mhp, self.hp + Math.floor(mhp * mv.fx.heal));
      ev.push({ t: 'hp', side, hp: self.hp, maxHp: mhp });
      ev.push({ t: 'text', text: `${name} recuperou HP!` });
      did = true;
    }
    if (mv.fx?.status) did = this.inflict(otherSide, mv.fx.status.id, ev, true) || did;
    if (mv.fx?.stat) for (const st of mv.fx.stat) did = this.changeStat(st.who === 'self' ? side : otherSide, st.key, st.delta, ev) || did;
    if (!did && !mv.fx?.heal && !mv.fx?.status && !mv.fx?.stat) ev.push({ t: 'text', text: 'Mas não aconteceu nada!' });
  }

  private inflict(side: Side, id: StatusId, ev: BattleEvent[], announceFail: boolean): boolean {
    const mon = side === 'player' ? this.pm : this.em;
    const types = species(mon.species).types;
    const immune = (id === 'brn' && types.includes('fogo')) || (id === 'par' && types.includes('eletrico')) || (id === 'psn' && types.includes('sombra'));
    if (mon.status || immune || mon.hp <= 0) {
      if (announceFail) ev.push({ t: 'text', text: mon.status ? `${this.label(side)} já está ${STATUS_INFO[mon.status].name}!` : 'Não teve efeito!' });
      return false;
    }
    mon.status = id;
    if (id === 'slp') mon.sleepTurns = 1 + Math.floor(this.rng() * 3);
    ev.push({ t: 'status', side, status: id });
    const verbs: Record<StatusId, string> = { brn: 'foi queimado!', psn: 'foi envenenado!', par: 'está paralisado! Pode não conseguir agir!', slp: 'adormeceu!' };
    ev.push({ t: 'text', text: `${this.label(side)} ${verbs[id]}` });
    return true;
  }

  private changeStat(side: Side, key: StatKey, delta: number, ev: BattleEvent[]): boolean {
    const act = side === 'player' ? this.p : this.e;
    const cur = act.stages[key];
    const next = Math.max(-6, Math.min(6, cur + delta));
    const name = this.label(side);
    if (next === cur) {
      ev.push({ t: 'text', text: `${STAT_NAMES[key]} de ${name} não pode ${delta > 0 ? 'subir' : 'cair'} mais!` });
      return false;
    }
    act.stages[key] = next;
    ev.push({ t: 'stat', side, key, delta });
    const amt = Math.abs(delta) >= 2 ? (delta > 0 ? 'subiu muito' : 'caiu muito') : delta > 0 ? 'subiu' : 'caiu';
    ev.push({ t: 'text', text: `${STAT_NAMES[key]} de ${name} ${amt}!` });
    return true;
  }

  private fainted = new Set<string>();

  private faint(side: Side, ev: BattleEvent[]) {
    const mon = side === 'player' ? this.pm : this.em;
    if (this.fainted.has(mon.uid)) return;
    this.fainted.add(mon.uid);
    mon.hp = 0;
    mon.status = null;
    ev.push({ t: 'faint', side });
    ev.push({ t: 'text', text: `${this.label(side)} desmaiou!` });
  }

  private endTurn(ev: BattleEvent[]) {
    if (this.phase === 'ended') return;
    this.p.flinch = false;
    this.e.flinch = false;
    for (const side of ['player', 'enemy'] as Side[]) {
      const mon = side === 'player' ? this.pm : this.em;
      if (mon.hp <= 0) continue;
      if (mon.status === 'brn' || mon.status === 'psn') {
        const mhp = maxHp(mon);
        const dmg = Math.max(1, Math.floor(mhp / (mon.status === 'brn' ? 16 : 8)));
        mon.hp = Math.max(0, mon.hp - dmg);
        ev.push({ t: 'statusTick', side, status: mon.status });
        ev.push({ t: 'hp', side, hp: mon.hp, maxHp: mhp });
        ev.push({ t: 'text', text: `${this.label(side)} sofre com ${mon.status === 'brn' ? 'a queimadura' : 'o veneno'}!` });
        if (mon.hp <= 0) this.faint(side, ev);
      }
    }
    this.resolve(ev);
  }

  /** After a turn, award XP / handle faints / decide next phase. */
  private resolve(ev: BattleEvent[]) {
    if (this.em.hp <= 0 && !this.enemyFaintHandled) {
      this.enemyFaintHandled = true;
      this.awardXp(ev);
      if (this.pendingLearn.length) {
        this.phase = 'learn';
        return;
      }
    }
    this.continueAfterLearn(ev);
  }

  private continueAfterLearn(ev: BattleEvent[]) {
    const playerAlive = this.party.some((m) => m.hp > 0);
    if (this.em.hp <= 0) {
      const next = this.enemies.findIndex((m) => m.hp > 0);
      if (next < 0) {
        if (!playerAlive) return this.lose(ev);
        if (this.trainer) {
          ev.push({ t: 'text', text: `Você derrotou ${this.trainer.title} ${this.trainer.name}!` });
          ev.push({ t: 'text', text: `${this.trainer.name}: "${this.trainer.loseText}"` });
          this.moneyEarned += this.trainer.reward;
          ev.push({ t: 'money', amount: this.trainer.reward });
          ev.push({ t: 'text', text: `Você recebeu $${this.trainer.reward} pela vitória!` });
        } else {
          const coins = Math.max(5, Math.floor(this.em.level * 4));
          this.moneyEarned += coins;
          ev.push({ t: 'money', amount: coins });
          ev.push({ t: 'text', text: `Você encontrou $${coins} no chão!` });
        }
        return this.finish('win', ev);
      }
      if (!playerAlive) return this.lose(ev);
      this.e = { index: next, stages: zeroStages(), flinch: false };
      this.enemyFaintHandled = false;
      this.participants = new Set(this.pm.hp > 0 ? [this.pm.uid] : []);
      ev.push({ t: 'text', text: `${this.trainer!.name} vai enviar ${displayName(this.em)}!` });
      ev.push({ t: 'send', side: 'enemy', mon: this.em });
    }
    if (this.pm.hp <= 0) {
      if (!playerAlive) return this.lose(ev);
      this.phase = 'forceSwitch';
      return;
    }
    this.phase = 'choose';
  }

  private lose(ev: BattleEvent[]) {
    ev.push({ t: 'text', text: 'Você não tem mais criaturas em condições de lutar!' });
    ev.push({ t: 'text', text: 'Tudo ficou escuro...' });
    this.finish('lose', ev);
  }

  /** XP formula: base yield * level / 5, x1.5 for trainers; participants get full, the rest of the team half. */
  private awardXp(ev: BattleEvent[]) {
    const foe = this.em;
    const base = (species(foe.species).xpYield * foe.level) / 5;
    const mult = this.trainer ? 1.5 : 1;
    const total = Math.max(1, Math.floor(base * mult));
    const order = [this.pm, ...this.party.filter((m) => m !== this.pm)];
    for (const mon of order) {
      if (mon.hp <= 0) continue;
      const part = this.participants.has(mon.uid);
      const amount = part ? total : Math.floor(total / 2);
      if (amount <= 0) continue;
      const ups = gainXp(mon, amount);
      const xp = xpToNext(mon);
      ev.push({ t: 'text', text: part ? `${displayName(mon)} ganhou ${amount} pontos de XP!` : `${displayName(mon)} ganhou ${amount} de XP compartilhado.` });
      ev.push({ t: 'xp', uid: mon.uid, amount, cur: xp.cur, need: xp.need, level: mon.level });
      for (const u of ups) {
        this.leveled.add(mon.uid);
        ev.push({ t: 'levelup', uid: mon.uid, info: u });
        ev.push({ t: 'text', text: `${displayName(mon)} subiu para o nível ${u.level}!` });
        if (mon === this.pm) ev.push({ t: 'hp', side: 'player', hp: mon.hp, maxHp: u.after.hp });
        for (const m of u.newMoves) {
          const r = tryLearn(mon, m);
          if (r === 'learned') {
            ev.push({ t: 'learned', uid: mon.uid, moveId: m });
            ev.push({ t: 'text', text: `${displayName(mon)} aprendeu ${move(m).name}!` });
          } else if (r === 'full') this.pendingLearn.push({ uid: mon.uid, moveId: m });
        }
      }
    }
  }

  /** Resolve the first pending move-learn: slot 0-3 replaces that move, -1 gives up. */
  resolveLearn(slot: number): BattleEvent[] {
    const ev: BattleEvent[] = [];
    const p = this.pendingLearn.shift();
    if (!p) return ev;
    const mon = this.party.find((m) => m.uid === p.uid);
    if (mon) {
      if (slot >= 0 && slot < mon.moves.length) {
        const old = move(mon.moves[slot].id).name;
        replaceMove(mon, slot, p.moveId);
        ev.push({ t: 'text', text: `1, 2 e... Puf! ${displayName(mon)} esqueceu ${old}...` });
        ev.push({ t: 'learned', uid: mon.uid, moveId: p.moveId });
        ev.push({ t: 'text', text: `...e aprendeu ${move(p.moveId).name}!` });
      } else {
        ev.push({ t: 'text', text: `${displayName(mon)} não aprendeu ${move(p.moveId).name}.` });
      }
    }
    if (this.pendingLearn.length) return ev;
    if (this.result) {
      this.phase = 'ended';
      return ev;
    }
    this.continueAfterLearn(ev);
    return ev;
  }

  /** Player must pick a replacement after a faint. */
  forceSwitch(index: number): BattleEvent[] {
    if (this.phase !== 'forceSwitch') return [];
    const t = this.party[index];
    if (!t || t.hp <= 0) return [];
    this.p = { index, stages: zeroStages(), flinch: false };
    this.participants.add(t.uid);
    this.phase = 'choose';
    return [
      { t: 'text', text: `Vai, ${displayName(t)}!` },
      { t: 'send', side: 'player', mon: t },
    ];
  }

  private finish(result: BattleResult, ev: BattleEvent[]) {
    this.result = result;
    ev.push({ t: 'end', result });
    // A capture can still have pending move learns to resolve
    this.phase = this.pendingLearn.length ? 'learn' : 'ended';
  }

  /** Stats for UI (e.g. summary) */
  statsOf(mon: Mon): Stats {
    return calcStats(mon);
  }
}
