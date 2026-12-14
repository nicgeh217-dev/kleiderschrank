import { describe, it, expect } from 'vitest';
import { parsePlan, buildPlanPrompt } from '../src/plan';
import { FOLD_TECHNIQUES } from '../src/folds';
import type { Item, Suitcase } from '../src/types';

const item = (id: string, name: string): Item => ({
  id, name, category: 'top', foldedDims: { w: 30, d: 20, h: 4 }, weightG: 250,
  compressible: true, estimated: false, cutout: new Blob(['x']),
});
const suitcase: Suitcase = {
  id: 's', name: 'Hartschale', inner: { w: 55, d: 35, h: 23 }, maxWeightG: 20000,
  emptyWeightG: 3000, photos: [], aids: [{ kind: 'vacuum_bag', label: 'Vakuumbeutel groß' }],
};
const good = { summary: 'ok', steps: [{ order: 1, itemIds: ['a'], technique: 'roll', placement: 'unten links' }] };

describe('parsePlan', () => {
  it('strips ```json fences', () => {
    const p = parsePlan('```json\n' + JSON.stringify(good) + '\n```', ['a']);
    expect(p.steps).toHaveLength(1);
  });
  it('accepts valid plan', () => {
    expect(parsePlan(JSON.stringify(good), ['a']).summary).toBe('ok');
  });
  it('throws on invalid JSON', () => {
    expect(() => parsePlan('not json', ['a'])).toThrow(/Plan/);
  });
  it('throws when a step references unknown itemId', () => {
    expect(() => parsePlan(JSON.stringify(good), ['zzz'])).toThrow(/unbekannt/i);
  });
  it('throws when technique id is not in FOLD_TECHNIQUES', () => {
    const bad = { ...good, steps: [{ ...good.steps[0], technique: 'magic' }] };
    expect(() => parsePlan(JSON.stringify(bad), ['a'])).toThrow(/Falttechnik/);
  });
});

describe('buildPlanPrompt', () => {
  it('includes every item name, its dims and the suitcase aids', () => {
    const p = buildPlanPrompt([item('a', 'Blaues Hemd'), item('b', 'Chino')], suitcase);
    expect(p).toContain('Blaues Hemd');
    expect(p).toContain('Chino');
    expect(p).toContain('30');
    expect(p).toContain('Vakuumbeutel groß');
    for (const t of FOLD_TECHNIQUES) expect(p).toContain(t.id);
  });
});
