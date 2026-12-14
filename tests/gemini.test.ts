import { describe, it, expect, vi, afterEach } from 'vitest';
import { analyzeGarment, planPacking } from '../src/gemini';
import type { Item, Suitcase } from '../src/types';

const S = { apiKey: 'k', model: 'm' };
const reply = (text: string, status = 200) =>
  vi.fn().mockResolvedValue({ ok: status === 200, status, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) });
const guess = { name: 'Pulli', brand: 'Nike', category: 'top', foldedDims: { w: 30, d: 25, h: 6 }, weightG: 400, compressible: true };
const photo = new Blob(['img'], { type: 'image/jpeg' });

afterEach(() => vi.unstubAllGlobals());

describe('analyzeGarment', () => {
  it('parses guess from candidates', async () => {
    vi.stubGlobal('fetch', reply(JSON.stringify(guess)));
    const g = await analyzeGarment(photo, S);
    expect(g.weightG).toBe(400);
    expect(g.foldedDims.w).toBe(30);
  });
  it('strips code fences', async () => {
    vi.stubGlobal('fetch', reply('```json\n' + JSON.stringify(guess) + '\n```'));
    expect((await analyzeGarment(photo, S)).name).toBe('Pulli');
  });
  it('throws clear error without api key', async () => {
    vi.stubGlobal('fetch', reply('{}'));
    await expect(analyzeGarment(photo, { apiKey: '', model: 'm' })).rejects.toThrow(/Key/);
  });
  it('maps 401 to Key-ungültig and 429 to Limit erreicht', async () => {
    vi.stubGlobal('fetch', reply('', 401));
    await expect(analyzeGarment(photo, S)).rejects.toThrow(/Key ungültig/);
    vi.stubGlobal('fetch', reply('', 429));
    await expect(analyzeGarment(photo, S)).rejects.toThrow(/Limit erreicht/);
  });
  it('throws on malformed guess (missing weightG)', async () => {
    const { weightG, ...rest } = guess; void weightG;
    vi.stubGlobal('fetch', reply(JSON.stringify(rest)));
    await expect(analyzeGarment(photo, S)).rejects.toThrow(/unvollständig/);
  });
});

describe('planPacking', () => {
  it('sends suitcase photos as inline_data and returns parsed plan', async () => {
    const f = reply(JSON.stringify({ summary: 'x', steps: [{ order: 1, itemIds: ['a'], technique: 'roll', placement: 'links' }] }));
    vi.stubGlobal('fetch', f);
    const item: Item = { id: 'a', name: 'T', category: 'top', foldedDims: { w: 1, d: 1, h: 1 }, weightG: 1, compressible: false, estimated: false, cutout: photo };
    const sc: Suitcase = { id: 's', name: 'K', inner: { w: 55, d: 35, h: 23 }, maxWeightG: 1, emptyWeightG: 0, photos: [photo], aids: [] };
    const plan = await planPacking([item], sc, S);
    expect(plan.steps[0].technique).toBe('roll');
    const body = JSON.parse(f.mock.calls[0][1].body);
    expect(JSON.stringify(body)).toContain('inline_data');
  });
});

import { analyzeSuitcase } from '../src/gemini';
describe('analyzeSuitcase', () => {
  const sc = { name: 'Rimowa Essential Cabin', inner: { w: 53, d: 36, h: 19 }, emptyWeightG: 3200, notes: 'Außenmaß 55x40x20 abzgl. Wand' };
  it('uses google_search grounding and no json mime type', async () => {
    const f = reply(JSON.stringify(sc));
    vi.stubGlobal('fetch', f);
    const r = await analyzeSuitcase({ modelName: 'Rimowa Essential Cabin' }, S);
    expect(r.inner.w).toBe(53);
    const body = JSON.parse(f.mock.calls[0][1].body);
    expect(JSON.stringify(body.tools)).toContain('google_search');
    expect(body.generationConfig?.responseMimeType).toBeUndefined();
  });
  it('extracts JSON embedded in prose', async () => {
    vi.stubGlobal('fetch', reply('Hier die Daten:\n```json\n' + JSON.stringify(sc) + '\n```\nQuelle: Hersteller'));
    expect((await analyzeSuitcase({ modelName: 'x' }, S)).emptyWeightG).toBe(3200);
  });
  it('throws without photo and model name', async () => {
    await expect(analyzeSuitcase({}, S)).rejects.toThrow(/Foto|Modell/);
  });
  it('throws on incomplete answer', async () => {
    vi.stubGlobal('fetch', reply(JSON.stringify({ name: 'x' })));
    await expect(analyzeSuitcase({ modelName: 'x' }, S)).rejects.toThrow(/unvollständig/);
  });
});
