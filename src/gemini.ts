import { blobToBase64 } from './blob';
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

async function generate(prompt: string, images: Blob[], s: Settings, search = false): Promise<string> {
  if (!s.apiKey) throw new Error('Gemini-Key fehlt: bitte unter Einstellungen eintragen.');
  const parts: unknown[] = [{ text: prompt }];
  for (const img of images) {
    parts.push({ inline_data: { mime_type: img.type || 'image/jpeg', data: await blobToBase64(img) } });
  }
  let res: Response;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${s.model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': s.apiKey },
      body: JSON.stringify(search
        ? { contents: [{ parts }], tools: [{ google_search: {} }] }
        : { contents: [{ parts }], generationConfig: { responseMimeType: 'application/json' } }),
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

export interface SuitcaseGuess { name: string; inner: Dims; emptyWeightG: number; notes?: string }

export async function analyzeSuitcase(input: { photo?: Blob; modelName?: string }, s: Settings = getSettings()): Promise<SuitcaseGuess> {
  if (!input.photo && !input.modelName?.trim()) throw new Error('Bitte ein Foto oder den Modellnamen angeben.');
  const prompt = `Identifiziere diesen Koffer${input.modelName ? ` (Modell laut Nutzer: ${input.modelName})` : ' anhand des Fotos'} und suche die technischen Daten im Internet (Herstellerseite bevorzugt).
Ich brauche die INNENmaße in cm (w=Breite, d=Tiefe, h=Höhe) und das Leergewicht in Gramm. Nennt der Hersteller nur Außenmaße, ziehe pro Achse ca. 2 cm (Weichschale) bzw. 3 cm (Hartschale) Wandstärke ab und sage das in notes. Findest du das Modell nicht sicher, schätze nach Größe und Bauart und sage das in notes.
Antworte mit JSON: {"name": string, "inner": {"w": number, "d": number, "h": number}, "emptyWeightG": number, "notes": string}`;
  const raw = await generate(prompt, input.photo ? [input.photo] : [], s, true);
  const m = stripFences(raw).match(/\{[\s\S]*\}/);
  let g: Partial<SuitcaseGuess>;
  try { g = JSON.parse(m ? m[0] : ''); } catch { throw new Error('Antwort von Gemini war kein gültiges JSON.'); }
  const d = g.inner;
  if (!g.name || !d || !(d.w > 0) || !(d.d > 0) || !(d.h > 0) || !(Number(g.emptyWeightG) > 0)) {
    throw new Error('Gemini-Antwort unvollständig: bitte Werte manuell eintragen.');
  }
  return g as SuitcaseGuess;
}
