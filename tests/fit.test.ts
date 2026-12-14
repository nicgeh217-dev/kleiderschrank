import { describe, it, expect } from 'vitest';
import { checkFit } from '../src/fit';
import type { Item, Suitcase } from '../src/types';

const blob = new Blob(['x']);
const item = (o: Partial<Item> = {}): Item => ({
  id: 'i' + Math.random(), name: 'Shirt', category: 'top',
  foldedDims: { w: 30, d: 20, h: 3 }, weightG: 200,
  compressible: false, estimated: false, cutout: blob, ...o,
});
const suitcase = (o: Partial<Suitcase> = {}): Suitcase => ({
  id: 's', name: 'Koffer', inner: { w: 55, d: 35, h: 23 },
  maxWeightG: 20000, emptyWeightG: 3000, photos: [], aids: [], ...o,
});

describe('checkFit', () => {
  it('fits when volume and weight within limits', () => {
    const r = checkFit([item(), item(), item()], suitcase());
    expect(r.fits).toBe(true);
    expect(r.problems).toEqual([]);
  });
  it('reports volume problem', () => {
    const big = item({ foldedDims: { w: 50, d: 30, h: 15 } });
    const r = checkFit([big, big], suitcase());
    expect(r.fits).toBe(false);
    expect(r.problems.some(p => p.kind === 'volume')).toBe(true);
  });
  it('reports weight problem', () => {
    const r = checkFit([item({ weightG: 18000 })], suitcase());
    expect(r.fits).toBe(false);
    expect(r.problems.some(p => p.kind === 'weight')).toBe(true);
  });
  it('vacuum bag halves volume of compressible items only', () => {
    const c = item({ compressible: true, foldedDims: { w: 10, d: 10, h: 10 } });
    const n = item({ compressible: false, foldedDims: { w: 10, d: 10, h: 10 } });
    const r = checkFit([c, n], suitcase({ aids: [{ kind: 'vacuum_bag', label: 'V' }] }));
    expect(r.volumeUsedCm3).toBe(1500);
  });
  it('item too big in every rotation', () => {
    const shoe = item({ foldedDims: { w: 40, d: 10, h: 10 } });
    const r = checkFit([shoe], suitcase({ inner: { w: 35, d: 30, h: 20 } }));
    const p = r.problems.find(p => p.kind === 'dimension');
    expect(p?.itemId).toBe(shoe.id);
    expect(r.fits).toBe(false);
  });
  it('item rotation allowed', () => {
    const x = item({ foldedDims: { w: 30, d: 10, h: 20 } });
    const r = checkFit([x], suitcase({ inner: { w: 20, d: 30, h: 10 } }));
    expect(r.problems.some(p => p.kind === 'dimension')).toBe(false);
  });
  it('missing data', () => {
    const r1 = checkFit([item({ weightG: 0 })], suitcase());
    const r2 = checkFit([item({ foldedDims: { w: 0, d: 10, h: 10 } })], suitcase());
    for (const r of [r1, r2]) {
      expect(r.fits).toBe(false);
      expect(r.problems.some(p => p.kind === 'missing')).toBe(true);
    }
  });
});
