import { describe, expect, it } from 'vitest';
import { maps, isSolidTile, type MapDef } from '../src/world/maps';
import { T } from '../src/gfx/tiles';
import { SPECIES } from '../src/data/species';

function walkable(m: MapDef) {
  const solid = new Set<number>();
  for (const o of m.objects)
    for (let j = o.y; j < o.y + o.h; j++)
      for (let i = o.x; i < o.x + o.w; i++) {
        if (o.door && o.door.x === i && o.door.y === j) continue;
        solid.add(j * m.w + i);
      }
  const npc = new Set(m.npcs.map((n) => n.y * m.w + n.x));
  return (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= m.w || y >= m.h) return false;
    const t = m.ground[y * m.w + x];
    if (isSolidTile(t)) return false;
    if (solid.has(y * m.w + x) || npc.has(y * m.w + x)) return false;
    return true;
  };
}

/** BFS honoring one-way ledges (only jump down over them). */
function reach(m: MapDef, sx: number, sy: number): Set<number> {
  const ok = walkable(m);
  const seen = new Set<number>([sy * m.w + sx]);
  const q: [number, number][] = [[sx, sy]];
  while (q.length) {
    const [x, y] = q.shift()!;
    for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
      let nx = x + dx;
      let ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h) continue;
      if (m.ground[ny * m.w + nx] === T.Ledge) {
        if (dy !== 1) continue;
        ny += 1;
      }
      if (!ok(nx, ny)) continue;
      const k = ny * m.w + nx;
      if (seen.has(k)) continue;
      seen.add(k);
      q.push([nx, ny]);
    }
  }
  return seen;
}

const near = (m: MapDef, r: Set<number>, x: number, y: number, through = false) =>
  [[0, 1], [0, -1], [1, 0], [-1, 0]].some(([dx, dy]) => r.has((y + dy) * m.w + x + dx) || (through && r.has((y + dy * 2) * m.w + x + dx * 2)));

describe('world reachability', () => {
  const M = maps();
  const entries: Record<string, [number, number]> = {
    cidade: [6, 8], mata: [21, 62], casa: [4, 6], centro: [6, 8], mercado: [5, 7], lab: [6, 9], ginasio: [6, 13],
  };

  for (const [id, [sx, sy]] of Object.entries(entries)) {
    it(`${id}: warps, NPCs and encounter zones are reachable`, () => {
      const m = M[id];
      const r = reach(m, sx, sy);
      for (const w of m.warps) expect(r.has(w.y * m.w + w.x) || near(m, r, w.x, w.y), `${id} warp ${w.x},${w.y}`).toBe(true);
      for (const n of m.npcs) expect(near(m, r, n.x, n.y, true), `${id} npc ${n.id}`).toBe(true);
      const zones = new Set(Object.keys(m.encounters).map(Number));
      for (const z of zones) {
        let found = false;
        for (const k of r) if (m.zone[k] === z) found = true;
        expect(found, `${id} zone ${z}`).toBe(true);
      }
    });
  }

  it('the trail from the south entrance reaches the far glade (zone 5) and back', () => {
    const m = M.mata;
    const r = reach(m, 21, 62);
    expect(r.has(8 * m.w + 30)).toBe(true);
    // From the glade, the exit must be reachable too (ledges are one-way)
    const back = reach(m, 30, 8);
    expect(back.has(63 * m.w + 21)).toBe(true);
  });

  it('every encounter references real species and sane levels', () => {
    for (const m of Object.values(M))
      for (const t of Object.values(m.encounters)) {
        expect(t.min).toBeLessThanOrEqual(t.max);
        for (const e of t.list) expect(SPECIES[e.id], e.id).toBeTruthy();
      }
  });

  it('all 10 evolution lines can be found in the wild', () => {
    const fams = new Set<string>();
    for (const m of Object.values(M)) for (const t of Object.values(m.encounters)) for (const e of t.list) fams.add(SPECIES[e.id].family);
    expect(fams.size).toBe(10);
  });

  it('no NPC stands on a solid tile or object', () => {
    for (const m of Object.values(M))
      for (const n of m.npcs) {
        expect(isSolidTile(m.ground[n.y * m.w + n.x]), `${m.id}:${n.id} tile`).toBe(false);
        const o = m.objects.find((o) => n.x >= o.x && n.x < o.x + o.w && n.y >= o.y && n.y < o.y + o.h);
        expect(o, `${m.id}:${n.id} on ${o?.kind}`).toBeUndefined();
      }
  });

  it('trainers have valid teams', () => {
    for (const m of Object.values(M))
      for (const n of m.npcs)
        if (n.trainer) for (const [sp] of n.trainer.team) expect(sp === 'RIVAL2' || !!SPECIES[sp], `${n.id}:${sp}`).toBe(true);
  });
});
