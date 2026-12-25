import { describe, expect, it } from 'vitest';
import { MODELS } from '../src/lib/catalog';
import { NODES, TRAIN, layout } from '../src/lib/system';

describe('Bağlantı haritası', () => {
  it('her aracı bir kez içerir ve CAN numaraları çakışmaz', () => {
    expect(TRAIN.map((n) => n.id).sort()).toEqual(MODELS.filter((m) => m.family !== 'Oyun' || m.id === 'damper-250').map((m) => m.id).sort());
    const ids = TRAIN.map((n) => n.bus).filter((b) => b.startsWith('CAN'));
    expect(new Set(ids).size).toBe(ids.length);
  });
  for (const node of NODES) for (const diagram of node.diagrams) it(`${node.name} · ${diagram.title}: uçlar geçerli`, () => {
    const laid = layout(diagram);
    expect(laid.wires).toHaveLength(diagram.wires.length);
    const ends = diagram.wires.flatMap(([a, b]) => [`${a}>`, `>${b}`]);
    expect(new Set(ends).size).toBe(ends.length);
    for (const block of diagram.blocks) if (block.id !== 'r1') {
      for (const pin of block.left ?? []) expect(ends).toContain(`>${block.id}:${pin}`);
      for (const pin of block.right ?? []) expect(ends).toContain(`${block.id}:${pin}>`);
    }
  });
});
