import { describe, it, expect, vi, afterEach } from 'vitest';
import { analyzeGarment, planPacking, setFallbackListener } from '../src/gemini';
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

import { analyzeByName } from '../src/gemini';
describe('analyzeByName', () => {
  it('estimates from the name without any image', async () => {
    const f = reply(JSON.stringify({ name: 'Rasierer', category: 'toiletry', foldedDims: { w: 15, d: 8, h: 5 }, weightG: 250, compressible: false }));
    vi.stubGlobal('fetch', f);
    const g = await analyzeByName('Braun Series 7', S);
    expect(g.weightG).toBe(250);
    expect(JSON.stringify(JSON.parse(f.mock.calls[0][1].body))).not.toContain('inline_data');
    expect(JSON.stringify(JSON.parse(f.mock.calls[0][1].body))).toContain('Braun Series 7');
  });
  it('throws without a name', async () => {
    await expect(analyzeByName('  ', S)).rejects.toThrow(/Name/);
  });
});

import { analyzeMultiple } from '../src/gemini';
describe('analyzeMultiple', () => {
  const one = (name: string, box?: number[]) => ({ name, category: 'underwear', foldedDims: { w: 10, d: 8, h: 4 }, weightG: 120, compressible: true, ...(box ? { box } : {}) });
  it('returns every valid item with its box', async () => {
    vi.stubGlobal('fetch', reply(JSON.stringify([one('5 Paar Socken', [100, 50, 400, 300]), one('3 Unterhosen', [500, 500, 900, 900])])));
    const r = await analyzeMultiple(photo, S);
    expect(r).toHaveLength(2);
    expect(r[0].box).toEqual([100, 50, 400, 300]);
  });
  it('accepts an object with an items array and strips fences', async () => {
    vi.stubGlobal('fetch', reply('```json\n' + JSON.stringify({ items: [one('Socken')] }) + '\n```'));
    expect((await analyzeMultiple(photo, S))[0].name).toBe('Socken');
  });
  it('skips invalid entries and ignores a malformed box', async () => {
    vi.stubGlobal('fetch', reply(JSON.stringify([{ name: 'kaputt' }, one('Gürtel', [1, 2, 3])])));
    const r = await analyzeMultiple(photo, S);
    expect(r).toHaveLength(1);
    expect(r[0].box).toBeUndefined();
  });
  it('throws when nothing usable was found', async () => {
    vi.stubGlobal('fetch', reply(JSON.stringify([{ name: 'kaputt' }])));
    await expect(analyzeMultiple(photo, S)).rejects.toThrow(/keine Teile/);
  });
});

import { studioImage } from '../src/gemini';
describe('studioImage', () => {
  it('returns the generated image from inlineData and targets the image model', async () => {
    const f = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: 'ok' }, { inlineData: { mimeType: 'image/png', data: btoa('PNGDATA') } }] } }] }) });
    vi.stubGlobal('fetch', f);
    const b = await studioImage(photo, 'dark', S);
    expect(b.type).toBe('image/png');
    expect(b.size).toBe(7);
    expect(f.mock.calls[0][0]).toContain('image');
  });
  it('throws a clear error when no image comes back', async () => {
    vi.stubGlobal('fetch', reply('nur Text'));
    await expect(studioImage(photo, undefined, S)).rejects.toThrow(/kein Bild/);
  });
  it('throws without api key', async () => {
    await expect(studioImage(photo, undefined, { apiKey: '', model: 'm' })).rejects.toThrow(/Key/);
  });
});

describe('error details', () => {
  it('includes the last tried model and Google message on 429', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 429, json: async () => ({ error: { message: 'Quota exceeded for metric' } }) }));
    await expect(analyzeGarment(photo, S)).rejects.toThrow(/Modell gemini-2.5-flash-lite.*Quota exceeded/);
  });
  it('uses the configured image model', async () => {
    const f = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: btoa('x') } }] } }] }) });
    vi.stubGlobal('fetch', f);
    await studioImage(photo, 'dark', { ...S, imageModel: 'custom-image-model' });
    expect(f.mock.calls[0][0]).toContain('custom-image-model');
  });
});

describe('size reference', () => {
  const guess = { name: 'T', category: 'top', foldedDims: { w: 30, d: 20, h: 3 }, weightG: 200, compressible: true };
  it('tells the model about a bank card in the photo', async () => {
    const f = reply(JSON.stringify(guess)); vi.stubGlobal('fetch', f);
    await analyzeGarment(photo, S, 'card');
    expect(f.mock.calls[0][1].body).toContain('Bankkarte');
  });
  it('tells the model about an A4 sheet in the multi-item prompt', async () => {
    const f = reply(JSON.stringify([guess])); vi.stubGlobal('fetch', f);
    await analyzeMultiple(photo, S, 'a4');
    expect(f.mock.calls[0][1].body).toContain('A4');
  });
  it('adds no reference text by default', async () => {
    const f = reply(JSON.stringify(guess)); vi.stubGlobal('fetch', f);
    await analyzeGarment(photo, S);
    expect(f.mock.calls[0][1].body).not.toContain('Größenreferenz');
  });
});

describe('model fallback', () => {
  const ok = { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: JSON.stringify(guess) }] } }] }) };
  const limit = (status = 429) => ({ ok: false, status, json: async () => ({ error: { message: 'quota' } }) });
  const S2 = { apiKey: 'k', model: 'gemini-2.5-flash' };

  it('retries once on 429 with the lite model and tells the listener', async () => {
    const f = vi.fn().mockResolvedValueOnce(limit()).mockResolvedValueOnce(ok); vi.stubGlobal('fetch', f);
    const seen: string[] = []; setFallbackListener((from, to) => seen.push(`${from}>${to}`));
    const g = await analyzeGarment(photo, S2);
    expect(g.weightG).toBe(400);
    expect(f).toHaveBeenCalledTimes(2);
    expect(f.mock.calls[1][0]).toContain('gemini-2.5-flash-lite');
    expect(seen).toEqual(['gemini-2.5-flash>gemini-2.5-flash-lite']);
    setFallbackListener(null);
  });
  it('also falls back on 503 (overloaded)', async () => {
    const f = vi.fn().mockResolvedValueOnce(limit(503)).mockResolvedValueOnce(ok); vi.stubGlobal('fetch', f);
    await analyzeGarment(photo, S2);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it('gives up with the limit message when the lite model is full too', async () => {
    const f = vi.fn().mockResolvedValue(limit()); vi.stubGlobal('fetch', f);
    await expect(analyzeGarment(photo, S2)).rejects.toThrow(/Limit erreicht \(Modell gemini-2.5-flash-lite\)/);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it('does not retry when the lite model is already selected', async () => {
    const f = vi.fn().mockResolvedValue(limit()); vi.stubGlobal('fetch', f);
    await expect(analyzeGarment(photo, { apiKey: 'k', model: 'gemini-2.5-flash-lite' })).rejects.toThrow(/Limit erreicht/);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it('does not retry on an invalid key', async () => {
    const f = vi.fn().mockResolvedValue(limit(401)); vi.stubGlobal('fetch', f);
    await expect(analyzeGarment(photo, S2)).rejects.toThrow(/Key ungültig/);
    expect(f).toHaveBeenCalledTimes(1);
  });
});
