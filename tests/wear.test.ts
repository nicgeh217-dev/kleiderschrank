import { describe, it, expect } from 'vitest';
import { wearSuggestion } from '../src/wear';
import { buildSuggestPrompt } from '../src/plan';
import type { Category, Item, Suitcase } from '../src/types';

const b = new Blob(['x']);
const it_ = (id: string, category: Category, g: number, w = 10, d = 10, h = 5): Item => ({ id, name: id, category, foldedDims: { w, d, h }, weightG: g, compressible: false, estimated: false, cutout: b });
const sc = (max: number): Suitcase => ({ id: 's', name: 'K', inner: { w: 55, d: 35, h: 23 }, maxWeightG: max, emptyWeightG: 0, photos: [], aids: [] });

describe('wearSuggestion', () => {
  it('suggests nothing when everything already fits', () => {
    expect(wearSuggestion([it_('a', 'top', 200)], sc(5000))).toEqual({ worn: [], fits: true });
  });
  it('wears the heavy shoes to fix a weight problem', () => {
    const r = wearSuggestion([it_('shoes', 'shoes', 1500), it_('shirt', 'top', 200), it_('socks', 'underwear', 100)], sc(1000));
    expect(r.worn.map(i => i.id)).toEqual(['shoes']);
    expect(r.fits).toBe(true);
  });
  it('stops as soon as it fits and does not wear more than needed', () => {
    const r = wearSuggestion([it_('shoes', 'shoes', 1500), it_('jacket', 'outer', 1000), it_('shirt', 'top', 200)], sc(1300));
    expect(r.worn).toHaveLength(1);
    expect(r.fits).toBe(true);
  });
  it('considers only the heaviest item per category', () => {
    const r = wearSuggestion([it_('s1', 'shoes', 1500), it_('s2', 'shoes', 1400), it_('shirt', 'top', 200)], sc(1600));
    expect(r.worn.map(i => i.id)).toEqual(['s1']);
  });
  it('reports not solvable when only unwearable items are too heavy', () => {
    const r = wearSuggestion([it_('u', 'underwear', 9000)], sc(1000));
    expect(r).toEqual({ worn: [], fits: false });
  });
  it('does not pretend to solve missing data', () => {
    expect(wearSuggestion([it_('shoes', 'shoes', 0)], sc(1000)).fits).toBe(false);
  });
});

describe('buildSuggestPrompt', () => {
  const items = [it_('a', 'top', 200)];
  it('plans for max 6 days and mentions washing when laundry is on', () => {
    const p = buildSuggestPrompt(items, { destination: 'Lissabon', days: 14, laundry: true });
    expect(p).toMatch(/waschen/i);
    expect(p).toContain('6 Tage');
  });
  it('plans for the full trip without laundry', () => {
    const p = buildSuggestPrompt(items, { destination: 'Lissabon', days: 14, laundry: false });
    expect(p).toContain('14 Tage');
    expect(p).not.toMatch(/waschen/i);
  });
});
