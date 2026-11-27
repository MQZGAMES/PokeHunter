import { describe, expect, it } from 'vitest';
import { SPECIES, DEX_ORDER, species, STARTERS } from '../src/data/species';
import { MOVES, move } from '../src/data/moves';
import { effectiveness } from '../src/data/types';
import { ITEMS, SHOP_STOCK } from '../src/data/items';
import {
  applyItem, calcStats, canEvolve, createMon, evolve, gainXp, healFull, maxHp, xpForLevel, tryLearn, type Mon,
} from '../src/game/monster';
import { Battle, captureCheck, computeDamage, type BattleEvent } from '../src/game/battle';
import { addMon, buy, newGame, sell, whiteout, load, save, PARTY_MAX } from '../src/game/state';

export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const zero = { atk: 0, def: 0, spa: 0, spd: 0, spe: 0, acc: 0, eva: 0 };

describe('data integrity', () => {
  it('has 30 species in 10 lines of 3 stages', () => {
    expect(DEX_ORDER.length).toBe(30);
    const stage1 = DEX_ORDER.filter((id) => SPECIES[id].stage === 1);
    expect(stage1.length).toBe(10);
    for (const id of stage1) {
      const s2 = species(species(id).evolvesTo!);
      const s3 = species(s2.evolvesTo!);
      expect(s2.stage).toBe(2);
      expect(s3.stage).toBe(3);
      expect(s3.evolvesTo).toBeUndefined();
      expect(species(id).evolveLevel!).toBeLessThan(s2.evolveLevel!);
    }
  });
  it('every learnset move exists and level-1 moves exist', () => {
    for (const s of Object.values(SPECIES)) {
      for (const [, m] of s.learnset) expect(MOVES[m], `${s.id}:${m}`).toBeTruthy();
      expect(s.learnset.some(([l]) => l === 1)).toBe(true);
    }
  });
  it('shop sells only real items with a price', () => {
    for (const id of SHOP_STOCK) expect(ITEMS[id].price).toBeGreaterThan(0);
  });
  it('type chart', () => {
    expect(effectiveness('agua', ['fogo'])).toBe(2);
    expect(effectiveness('fogo', ['agua'])).toBe(0.5);
    expect(effectiveness('eletrico', ['pedra'])).toBe(0);
    expect(effectiveness('pedra', ['fogo', 'voador'])).toBe(4);
    expect(effectiveness('normal', ['sombra'])).toBe(0);
  });
});

describe('monster', () => {
  it('computes stats with the standard formula', () => {
    const m = createMon('brasito', 50, seeded(1), { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 });
    const st = calcStats(m);
    expect(st.hp).toBe(Math.floor(((2 * 39 + 31) * 50) / 100) + 60);
    expect(st.atk).toBe(Math.floor(((2 * 52 + 31) * 50) / 100) + 5);
    expect(m.hp).toBe(st.hp);
  });
  it('starts with up to 4 moves from the learnset', () => {
    const m = createMon('brasito', 5, seeded(2));
    expect(m.moves.map((x) => x.id)).toEqual(['arranhao', 'rosnado', 'brasa']);
    expect(m.moves[2].pp).toBe(move('brasa').pp);
    const high = createMon('brasito', 40, seeded(2));
    expect(high.moves.length).toBe(4);
  });
  it('levels up, learns new moves and evolves twice', () => {
    const m = createMon('brasito', 5, seeded(3));
    const ups = gainXp(m, xpForLevel(9) - m.xp);
    expect(m.level).toBe(9);
    expect(ups.length).toBe(4);
    expect(ups.at(-1)!.newMoves).toEqual(['olhar']);
    expect(tryLearn(m, 'olhar')).toBe('learned');
    expect(m.moves.length).toBe(4);
    expect(tryLearn(m, 'rodafogo')).toBe('full');
    expect(canEvolve(m)).toBeNull();
    gainXp(m, xpForLevel(16) - m.xp);
    expect(canEvolve(m)).toBe('flamarau');
    const hpBefore = maxHp(m);
    evolve(m);
    expect(m.species).toBe('flamarau');
    expect(maxHp(m)).toBeGreaterThan(hpBefore);
    gainXp(m, xpForLevel(32) - m.xp);
    expect(canEvolve(m)).toBe('pyrodonte');
    evolve(m);
    expect(m.species).toBe('pyrodonte');
    expect(canEvolve(m)).toBeNull();
  });
  it('items: potion, status, ether, revive', () => {
    const m = createMon('gotim', 10, seeded(4));
    expect(applyItem(m, 'pocao').ok).toBe(false);
    m.hp = 5;
    expect(applyItem(m, 'pocao').ok).toBe(true);
    expect(m.hp).toBe(Math.min(maxHp(m), 25));
    m.status = 'psn';
    expect(applyItem(m, 'antipara').ok).toBe(false);
    expect(applyItem(m, 'antidoto').ok).toBe(true);
    expect(m.status).toBeNull();
    m.moves[0].pp = 0;
    expect(applyItem(m, 'eter').ok).toBe(true);
    expect(m.moves[0].pp).toBe(10);
    m.hp = 0;
    expect(applyItem(m, 'pocao').ok).toBe(false);
    expect(applyItem(m, 'reviver').ok).toBe(true);
    expect(m.hp).toBe(Math.floor(maxHp(m) / 2));
  });
});

describe('damage and capture', () => {
  it('super effective hits harder and immunity deals 0', () => {
    const a = createMon('gotim', 20, seeded(5));
    const fire = createMon('brasito', 20, seeded(6));
    const grass = createMon('brotinho', 20, seeded(6));
    const r = seeded(7);
    let sFire = 0, sGrass = 0;
    for (let i = 0; i < 200; i++) {
      sFire += computeDamage(a, fire, move('pulsoagua'), zero, zero, r, false).damage;
      sGrass += computeDamage(a, grass, move('pulsoagua'), zero, zero, r, false).damage;
    }
    expect(sFire).toBeGreaterThan(sGrass * 2.5);
    const rock = createMon('pedrisco', 20, seeded(8));
    const fox = createMon('faisquim', 20, seeded(8));
    expect(computeDamage(fox, rock, move('choque'), zero, zero, r).damage).toBe(0);
  });
  it('capture is easier at low HP, with status and better balls', () => {
    const rate = (hpFrac: number, status: Mon['status'], ball: number) => {
      const r = seeded(9);
      let c = 0;
      for (let i = 0; i < 3000; i++) {
        const m = createMon('voltaro', 20, r);
        m.hp = Math.max(1, Math.floor(maxHp(m) * hpFrac));
        m.status = status;
        if (captureCheck(m, ball, r).caught) c++;
      }
      return c / 3000;
    };
    const full = rate(1, null, 1);
    const low = rate(0.05, null, 1);
    const lowSleep = rate(0.05, 'slp', 1);
    const fullUltra = rate(1, null, 2);
    expect(low).toBeGreaterThan(full);
    expect(lowSleep).toBeGreaterThan(low);
    expect(fullUltra).toBeGreaterThan(full);
    expect(full).toBeGreaterThan(0.03);
    // young creatures get a capture bonus
    const young = createMon('felpo', 3, seeded(5));
    const old = createMon('felpo', 20, seeded(5));
    let cy = 0, co = 0;
    const rr = seeded(6);
    for (let i = 0; i < 2000; i++) {
      if (captureCheck(young, 1, rr).caught) cy++;
      if (captureCheck(old, 1, rr).caught) co++;
    }
    expect(cy).toBeGreaterThan(co);
    // starters are hard to catch at full HP
    const m = createMon('brasito', 30, seeded(1));
    let c = 0;
    const r = seeded(11);
    for (let i = 0; i < 1000; i++) if (captureCheck(m, 1, r).caught) c++;
    expect(c / 1000).toBeLessThan(0.15);
  });
});

function drain(b: Battle, ev: BattleEvent[]) {
  // Resolve pending learns by giving up, and force switches by first healthy.
  let guard = 0;
  while (guard++ < 20) {
    if (b.phase === 'learn') ev.push(...b.resolveLearn(-1));
    else if (b.phase === 'forceSwitch') ev.push(...b.forceSwitch(b.party.findIndex((m) => m.hp > 0)));
    else break;
  }
}

describe('battle engine', () => {
  it('wild battle: uses PP, deals damage, wins with XP and money', () => {
    const r = seeded(12);
    const me = createMon('brasito', 12, r);
    const foe = createMon('lagartim', 4, r);
    const bag: Record<string, number> = {};
    const b = new Battle([me], [foe], { rng: r, bag });
    const intro = b.intro();
    expect(intro.some((e) => e.t === 'text' && e.text.includes('selvagem apareceu'))).toBe(true);
    const ppBefore = me.moves[2].pp;
    const all: BattleEvent[] = [];
    let turns = 0;
    while (b.phase !== 'ended' && turns++ < 30) {
      all.push(...b.act({ kind: 'move', slot: 2 }));
      drain(b, all);
    }
    expect(b.result).toBe('win');
    expect(me.moves[2].pp).toBeLessThan(ppBefore);
    expect(all.some((e) => e.t === 'xp')).toBe(true);
    expect(b.moneyEarned).toBeGreaterThan(0);
  });

  it('capture flow removes a ball and returns the caught creature', () => {
    const r = seeded(13);
    const me = createMon('gotim', 15, r);
    const foe = createMon('piulim', 3, r);
    const bag: Record<string, number> = { ultraesfera: 50 };
    const b = new Battle([me], [foe], { rng: r, bag });
    b.intro();
    let n = 0;
    while (b.phase === 'choose' && n++ < 50) {
      b.act({ kind: 'ball', itemId: 'ultraesfera' });
      drain(b, []);
    }
    expect(b.result).toBe('caught');
    expect(b.caught).toBe(foe);
    expect(bag.ultraesfera).toBe(50 - n);
    const s = newGame();
    s.party.push(me);
    expect(addMon(s, foe)).toBe('party');
    expect(s.caught).toContain('piulim');
  });

  it('trainer battle: no running, no balls, multiple foes, reward', () => {
    const r = seeded(14);
    const me = createMon('brotinho', 30, r);
    const foes = [createMon('gotim', 8, r), createMon('pedrisco', 8, r)];
    const bag: Record<string, number> = { esfera: 3 };
    const b = new Battle([me], foes, { rng: r, bag, trainer: { name: 'Lia', title: 'Caçadora', reward: 400, loseText: 'Uau!' } });
    b.intro();
    expect(b.act({ kind: 'run' }).some((e) => e.t === 'text' && e.text.includes('Não dá para fugir'))).toBe(true);
    expect(b.act({ kind: 'ball', itemId: 'esfera' }).length).toBeGreaterThan(0);
    expect(bag.esfera).toBe(3);
    const all: BattleEvent[] = [];
    let turns = 0;
    const grassSlot = () => me.moves.findIndex((m) => m.id === 'gigadreno' || m.id === 'megadreno' || m.id === 'navalha');
    while (b.phase !== 'ended' && turns++ < 40) {
      all.push(...b.act({ kind: 'move', slot: Math.max(0, grassSlot()) }));
      drain(b, all);
    }
    expect(b.result).toBe('win');
    expect(all.filter((e) => e.t === 'send' && e.side === 'enemy').length).toBe(1);
    expect(b.moneyEarned).toBe(400);
  });

  it('forced switch after a faint and loss when all faint', () => {
    const r = seeded(15);
    const weak1 = createMon('lagartim', 2, r);
    const weak2 = createMon('felpo', 2, r);
    const boss = createMon('pyrodonte', 40, r);
    const b = new Battle([weak1, weak2], [boss], { rng: r, bag: {}, trainer: { name: 'X', title: 'Líder', reward: 1, loseText: '' } });
    b.intro();
    b.act({ kind: 'move', slot: 0 });
    expect(b.phase).toBe('forceSwitch');
    b.forceSwitch(1);
    expect(b.pm).toBe(weak2);
    b.act({ kind: 'move', slot: 0 });
    expect(b.result).toBe('lose');
    const s = newGame();
    s.party.push(weak1, weak2);
    s.money = 1000;
    expect(whiteout(s)).toBe(500);
    expect(weak1.hp).toBe(maxHp(weak1));
  });

  it('pending move learn can replace a move', () => {
    const r = seeded(16);
    const me = createMon('brasito', 12, r);
    expect(me.moves.length).toBe(4);
    me.xp = xpForLevel(13) - 1;
    const foe = createMon('lagartim', 2, r);
    const b = new Battle([me], [foe], { rng: r, bag: {} });
    b.intro();
    let guard = 0;
    while (b.phase === 'choose' && guard++ < 10) b.act({ kind: 'move', slot: 2 });
    expect(b.phase).toBe('learn');
    expect(b.pendingLearn[0].moveId).toBe('rodafogo');
    b.resolveLearn(0);
    expect(me.moves[0].id).toBe('rodafogo');
    expect(b.phase).toBe('ended');
    expect(b.result).toBe('win');
  });

  it('struggles when out of PP and status ticks', () => {
    const r = seeded(17);
    const me = createMon('felpo', 20, r);
    for (const m of me.moves) m.pp = 0;
    const foe = createMon('pedrisco', 20, r);
    foe.status = 'psn';
    const b = new Battle([me], [foe], { rng: r, bag: {} });
    b.intro();
    const ev = b.act({ kind: 'move', slot: 0 });
    expect(ev.some((e) => e.t === 'move' && e.moveId === 'desespero')).toBe(true);
    expect(ev.some((e) => e.t === 'statusTick' && e.side === 'enemy')).toBe(true);
  });
});

describe('economy and save', () => {
  it('buy, sell, save, load', () => {
    const s = newGame();
    s.money = 1000;
    expect(buy(s, 'esfera', 3).ok).toBe(true);
    expect(s.money).toBe(400);
    expect(s.bag.esfera).toBe(3);
    expect(buy(s, 'ultraesfera', 1).ok).toBe(false);
    expect(sell(s, 'esfera', 2).ok).toBe(true);
    expect(s.money).toBe(600);
    const mem: Record<string, string> = {};
    save(s, { setItem: (k, v) => (mem[k] = v) });
    const l = load({ getItem: (k) => mem[k] ?? null })!;
    expect(l.money).toBe(600);
    expect(l.bag.esfera).toBe(1);
  });
  it('party overflow goes to the box', () => {
    const s = newGame();
    for (let i = 0; i < PARTY_MAX + 2; i++) addMon(s, createMon('piulim', 3));
    expect(s.party.length).toBe(PARTY_MAX);
    expect(s.box.length).toBe(2);
  });
});

describe('simulated playthrough', () => {
  it('each starter reaches its final form by grinding wild battles', () => {
    for (const starter of STARTERS) {
      const r = seeded(100 + starter.length);
      const me = createMon(starter, 5, r);
      const pool = ['lagartim', 'piulim', 'felpo', 'faisquim', 'pedrisco', 'mentin', 'sombrio'];
      let battles = 0;
      while (me.species !== species(species(starter).evolvesTo!).evolvesTo && battles < 2000) {
        battles++;
        const lvl = Math.max(2, Math.min(28, me.level - 2 + Math.floor(r() * 4)));
        let foeSpecies = pool[Math.floor(r() * pool.length)];
        if (lvl >= species(foeSpecies).evolveLevel!) foeSpecies = species(foeSpecies).evolvesTo!;
        const foe = createMon(foeSpecies, lvl, r);
        const b = new Battle([me], [foe], { rng: r, bag: {} });
        b.intro();
        let turns = 0;
        while (b.phase !== 'ended' && turns++ < 60) {
          // pick the strongest move with PP
          let best = 0, bp = -1;
          me.moves.forEach((m, i) => {
            const mv = move(m.id);
            const p = m.pp > 0 ? mv.power * effectiveness(mv.type, species(foe.species).types) * (species(me.species).types.includes(mv.type) ? 1.5 : 1) : -1;
            if (p > bp) { bp = p; best = i; }
          });
          b.act({ kind: 'move', slot: best });
          if (b.phase === 'learn') {
            // replace the weakest move
            const weakest = me.moves.reduce((w, m, i) => (move(m.id).power < move(me.moves[w].id).power ? i : w), 0);
            b.resolveLearn(move(b.pendingLearn[0].moveId).power > move(me.moves[weakest].id).power ? weakest : -1);
          }
        }
        healFull(me);
        while (canEvolve(me)) evolve(me);
      }
      expect(me.species, starter).toBe(species(species(starter).evolvesTo!).evolvesTo);
      expect(battles, starter).toBeLessThan(400);
    }
  });
});
