import { describe, expect, it } from "vitest";
import { chainOf, closeFrom, enter, fromLegacy, graphOf, join, joining, readLayout, writeLayout } from "../src/lib/layout";
import { decode, endOf, overlaps, PRESETS, type Piece } from "../src/lib/track";

const home = { x: 0, y: 0, heading: 0 };
const shape = (pieces: Piece[]) => pieces.map((p) => [p.kind, Math.round(p.start.x), Math.round(p.start.y), Math.round((p.size ?? 0) * 10)].join()).sort();

describe("Serbest hat", () => {
  it("kapalı hatta açık uç kalmaz", () => {
    for (const p of PRESETS) expect(graphOf(chainOf(p.kinds, home)).open).toHaveLength(0);
  });
  it("makasın çıkışına makas, ona da makas bağlanır", () => {
    let pieces = chainOf(["straight", "turnoutLeft"], home);
    for (let i = 0; i < 6; i++) {
      const open = graphOf(pieces).open.filter((o) => o.end === 2).at(-1)!;
      pieces = [...pieces, ...chainOf(["straight", i % 2 ? "turnoutLeft" : "turnoutRight"], open.pose)];
    }
    const graph = graphOf(pieces);
    expect(graph.groups).toBe(1);
    expect(graph.open).toHaveLength(9);
  });
  it("istenen iki ucu bağlar ve sonucu gerçekten kapanır", () => {
    for (const [x, y, deg] of [[2300, 0, 0], [2137, 411, 23], [-900, 1900, 200], [600, -2400, 97.3], [3000, 60, 0]]) {
      const other = chainOf(["straight"], { x, y, heading: (deg * Math.PI) / 180 });
      const pieces = [...chainOf(["straight"], home), ...other], open = graphOf(pieces).open;
      const from = open.find((o) => o.piece === pieces[0].id && o.end === 1)!, to = open.find((o) => o.piece === other[0].id && o.end === 0)!;
      const found = join(pieces, from.pose, to.pose)!;
      expect(found, `${x},${y},${deg}`).toBeTruthy();
      const graph = graphOf([...pieces, ...found.pieces]);
      expect(graph.open).toHaveLength(2);
      expect(graph.groups).toBe(1);
      for (const p of found.pieces) if (p.size !== undefined) expect(p.size).toBeGreaterThanOrEqual(3);
    }
  });
  it("açık hattı temiz kapatır", () => {
    const pieces = chainOf(decode("SSSLLLLRLLL"), home), open = graphOf(pieces).open.find((o) => o.end === 1)!;
    const found = closeFrom(pieces, open)!;
    expect(graphOf([...pieces, ...found.pieces]).open).toHaveLength(0);
    expect(found.clean).toBe(true);
  });
  it("birleşen makas iki hattı tek hatta toplar", () => {
    const line = chainOf(["straight"], home), merge = joining("turnoutRight", endOf("straight", home));
    const graph = graphOf([...line, merge]);
    expect(graph.links.get(merge.id)![1]).toEqual({ piece: line[0].id, end: 1 });
    expect(enter(graph, merge.id, 1, new Set([merge.id])).exit).toBe(0);
    expect(enter(graph, merge.id, 0, new Set([merge.id])).exit).toBe(2);
  });
  it("adres biçimi hattı ve makas konumlarını korur, eski bağlantılar açılır", () => {
    const old = fromLegacy(PRESETS[2].kinds, "6B!SLLITSD");
    expect(old.pieces.filter((p) => p.kind === "turnoutRight")).toHaveLength(1);
    expect(graphOf(old.pieces).open).toHaveLength(1);
    expect(overlaps(old.pieces).size).toBe(0);
    const again = readLayout(writeLayout(old.pieces, old.diverge));
    expect(shape(again.pieces)).toEqual(shape(old.pieces));
    expect(again.diverge.size).toBe(1);
    expect(graphOf(again.pieces).open).toHaveLength(1);
    expect(readLayout("x_1,2:SS_0,0,0:?")).toEqual({ pieces: [], diverge: new Set() });
  });
  it("bin parçalık hatta hızlı kalır", () => {
    const pieces = Array.from({ length: 40 }, (_, i) => chainOf(PRESETS[0].kinds, { x: (i % 8) * 1700, y: Math.floor(i / 8) * 1700, heading: 0 })).flat();
    const t = performance.now();
    expect(graphOf(pieces).groups).toBe(40);
    expect(overlaps(pieces).size).toBe(0);
    expect(performance.now() - t).toBeLessThan(400);
  });
});
