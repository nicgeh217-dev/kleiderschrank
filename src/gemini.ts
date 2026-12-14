import { buildPlanPrompt, parsePlan, type PackPlan } from './plan';
import type { Category, Dims, Item, Suitcase } from './types';

export interface Settings { apiKey: string; model: string }
export interface GarmentGuess {
  name: string; brand?: string; category: Category;
  foldedDims: Dims; weightG: number; compressible: boolean;
}

const KEY = 'gemini_api_key';
const MODEL = 'gemini_model';
export const DEFAULT_MODEL = 'gemini-2.5-flash';

export function getSettings(): Settings {
  return { apiKey: localStorage.getItem(KEY) ?? '', model: localStorage.getItem(MODEL) || DEFAULT_MODEL };
}
export function setSettings(s: Settings): void {
  localStorage.setItem(KEY, s.apiKey.trim());
  localStorage.setItem(MODEL, s.model.trim() || DEFAULT_MODEL);
}

async function toBase64(b: Blob): Promise<string> {
  const bytes = new Uint8Array(await b.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

async function generate(prompt: string, images: Blob[], s: Settings): Promise<string> {
  if (!s.apiKey) throw new Error('Gemini-Key fehlt: bitte unter Einstellungen eintragen.');
  const parts: unknown[] = [{ text: prompt }];
  for (const img of images) {
    parts.push({ inline_data: { mime_type: img.type || 'image/jpeg', data: await toBase64(img) } });
  }
  let res: Response;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${s.model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': s.apiKey },
      body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseMimeType: 'application/json' } }),
    });
  } catch { throw new Error('Gemini nicht erreichbar (Netzwerk?).'); }
  if (res.status === 401 || res.status === 403) throw new Error('Gemini-Key ungültig.');
  if (res.status === 429) throw new Error('Gemini-Limit erreicht, bitte später erneut versuchen.');
  if (!res.ok) throw new Error(`Gemini-Fehler (HTTP ${res.status}).`);
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof text !== 'string') throw new Error('Gemini hat keine Antwort geliefert.');
  return text;
}

const stripFences = (t: string) => t.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
const CATEGORIES: Category[] = ['top', 'bottom', 'outer', 'shoes', 'underwear', 'accessory', 'toiletry', 'other'];

export async function analyzeGarment(photo: Blob, s: Settings = getSettings()): Promise<GarmentGuess> {
  const prompt = `Analysiere dieses Kleidungsstück. Erkenne die Marke, falls sichtbar. Schätze das GEFALTETE Packmaß in cm (w=Breite, d=Tiefe, h=Höhe) und das Gewicht in Gramm.
Antworte nur mit JSON: {"name": string, "brand"?: string, "category": one of ${CATEGORIES.join('|')}, "foldedDims": {"w": number, "d": number, "h": number}, "weightG": number, "compressible": boolean}. compressible=true für weiche Stoffe wie Pullover, Jacken, Shirts.`;
  const raw = await generate(prompt, [photo], s);
  let g: Partial<GarmentGuess>;
  try { g = JSON.parse(stripFences(raw)); } catch { throw new Error('Antwort von Gemini war kein gültiges JSON.'); }
  const d = g.foldedDims;
  if (!g.name || !g.category || !d || !(d.w > 0) || !(d.d > 0) || !(d.h > 0) || !(Number(g.weightG) > 0) || typeof g.compressible !== 'boolean') {
    throw new Error('Gemini-Antwort unvollständig: bitte Werte manuell eintragen.');
  }
  if (!CATEGORIES.includes(g.category)) g.category = 'other';
  return g as GarmentGuess;
}

export async function planPacking(items: Item[], suitcase: Suitcase, s: Settings = getSettings()): Promise<PackPlan> {
  const raw = await generate(buildPlanPrompt(items, suitcase), suitcase.photos, s);
  return parsePlan(raw, items.map(i => i.id));
}
