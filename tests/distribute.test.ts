import { describe, it, expect } from 'vitest';
import { distribute } from '../src/distribute';
import { parseSuggestion } from '../src/plan';
import type { Item, Suitcase } from '../src/types';

const b = new Blob(['x']);
const it_ = (id: string, w: number, d: number, h: number, g = 500): Item => ({ id, name: id, category: 'top', foldedDims: { w, d, h }, weightG: g, compressible: false, estimated: false, cutout: b });
const sc = (id: string, w: number, d: number, h: number, max = 20000): Suitcase => ({ id, name: id, inner: { w, d, h }, maxWeightG: max, emptyWeightG: 0, photos: [], aids: [] });

describe('distribute', () => {
  it('puts everything in the first case when it fits', () => {
    const r = distribute([it_('a', 10, 10, 10), it_('b', 10, 10, 10)], [sc('s1', 50, 30, 20), sc('s2', 50, 30, 20)]);
    expect(r.assignments.get('s1')!.map(i => i.id).sort()).toEqual(['a', 'b']);
    expect(r.unplaced).toEqual([]);
  });
  it('spills to the second case when the first is full', () => {
    const big = [it_('a', 30, 30, 10), it_('b', 30, 30, 10), it_('c', 30, 30, 10)];
    const r = distribute(big, [sc('s1', 30, 30, 12), sc('s2', 30, 30, 25)]);
    expect(r.unplaced).toEqual([]);
    expect(r.assignments.get('s2')!.length).toBeGreaterThan(0);
  });
  it('reports items that fit nowhere', () => {
    const r = distribute([it_('huge', 100, 100, 100)], [sc('s1', 50, 30, 20)]);
    expect(r.unplaced.map(i => i.id)).toEqual(['huge']);
  });
  it('respects weight limits per case', () => {
    const r = distribute([it_('a', 5, 5, 5, 8000), it_('b', 5, 5, 5, 8000)], [sc('s1', 50, 30, 20, 10000), sc('s2', 50, 30, 20, 10000)]);
    expect(r.assignments.get('s1')!).toHaveLength(1);
    expect(r.assignments.get('s2')!).toHaveLength(1);
  });
});

describe('parseSuggestion', () => {
  it('accepts valid ids and strips fences', () => {
    const r = parseSuggestion('```json\n{"itemIds":["a"],"reason":"warm"}\n```', ['a', 'b']);
    expect(r.itemIds).toEqual(['a']);
  });
  it('drops unknown ids but keeps valid ones', () => {
    expect(parseSuggestion('{"itemIds":["a","zzz"],"reason":"x"}', ['a']).itemIds).toEqual(['a']);
  });
  it('throws on invalid json or empty result', () => {
    expect(() => parseSuggestion('nope', ['a'])).toThrow(/Vorschlag/);
    expect(() => parseSuggestion('{"itemIds":["zzz"],"reason":"x"}', ['a'])).toThrow(/Vorschlag/);
  });
});
