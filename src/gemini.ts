import { base64ToBlob, blobToBase64 } from './blob';
import { buildPlanPrompt, buildSuggestPrompt, parsePlan, parseSuggestion, type Trip, type PackPlan, type Suggestion } from './plan';
import type { Category, Dims, Item, Suitcase } from './types';

export interface Settings { apiKey: string; model: string; imageModel?: string }
export interface GarmentGuess {
  name: string; brand?: string; category: Category;
  foldedDims: Dims; weightG: number; compressible: boolean;
}

const KEY = 'gemini_api_key';
const MODEL = 'gemini_model';
const IMG_MODEL = 'gemini_image_model';
export const DEFAULT_MODEL = 'gemini-2.5-flash';

export function getSettings(): Settings {
  return { apiKey: localStorage.getItem(KEY) ?? '', model: localStorage.getItem(MODEL) || DEFAULT_MODEL, imageModel: localStorage.getItem(IMG_MODEL) || IMAGE_MODEL };
}
export function setSettings(s: Settings): void {
  localStorage.setItem(KEY, s.apiKey.trim());
  localStorage.setItem(MODEL, s.model.trim() || DEFAULT_MODEL);
  localStorage.setItem(IMG_MODEL, s.imageModel?.trim() || IMAGE_MODEL);
}

export const FALLBACK_MODEL = 'gemini-2.5-flash-lite';
class LimitError extends Error {}
type FallbackListener = (from: string, to: string) => void;
let onFallback: FallbackListener | null = null;
/** Die Oberfläche wird informiert, wenn auf das sparsamere Modell ausgewichen wird. */
export function setFallbackListener(fn: FallbackListener | null): void { onFallback = fn; }

async function callGemini(model: string, body: unknown, s: Settings): Promise<any> {
  if (!s.apiKey) throw new Error('Gemini-Key fehlt: bitte unter Einstellungen eintragen.');
  let res: Response;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': s.apiKey }, body: JSON.stringify(body),
    });
  } catch { throw new Error('Gemini nicht erreichbar (Netzwerk?).'); }
  if (res.status === 401 || res.status === 403) throw new Error('Gemini-Key ungültig.');
  let detail = '';
  if (!res.ok) { try { detail = String((await res.json())?.error?.message ?? '').slice(0, 200); } catch { /* keine Details */ } }
  const why = detail ? ` Google sagt: ${detail}` : '';
  if (res.status === 429 || res.status === 503) throw new LimitError(`Gemini-Limit erreicht (Modell ${model}). Warte eine Minute oder prüfe dein Kontingent.${why}`);
  if (!res.ok) throw new Error(`Gemini-Fehler (HTTP ${res.status}).${why}`);
  return res.json();
}

async function generate(prompt: string, images: Blob[], s: Settings, search = false): Promise<string> {
  const parts: unknown[] = [{ text: prompt }];
  for (const img of images) parts.push({ inline_data: { mime_type: img.type || 'image/jpeg', data: await blobToBase64(img) } });
  const body = search
    ? { contents: [{ parts }], tools: [{ google_search: {} }] }
    : { contents: [{ parts }], generationConfig: { responseMimeType: 'application/json' } };
  let data: any;
  try { data = await callGemini(s.model, body, s); } catch (e) {
    if (!(e instanceof LimitError) || s.model === FALLBACK_MODEL) throw e;
    onFallback?.(s.model, FALLBACK_MODEL);
    data = await callGemini(FALLBACK_MODEL, body, s);
  }
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof text !== 'string') throw new Error('Gemini hat keine Antwort geliefert.');
  return text;
}

export const IMAGE_MODEL = 'gemini-2.5-flash-image';

/** Stellt ein Teil als glattes, flach ausgelegtes Produktfoto auf neutralem Grund dar. */
export async function studioImage(photo: Blob, tone: 'dark' | 'light' | undefined, s: Settings = getSettings()): Promise<Blob> {
  const bg = tone === 'dark' ? 'hellen beigen' : tone === 'light' ? 'dunklen anthrazitfarbenen' : 'neutralen hellgrauen';
  const prompt = `Zeige genau dieses Kleidungsstück glatt und faltenfrei, flach ausgelegt und zentriert, als sauberes Produktfoto auf einfarbigem ${bg} Hintergrund. Behalte Farbe, Schnitt, Logos, Prints und Details exakt bei und erfinde nichts dazu. Keine weiteren Gegenstände, kein Mensch.`;
  const data = await callGemini(s.imageModel || IMAGE_MODEL, {
    contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: photo.type || 'image/png', data: await blobToBase64(photo) } }] }],
    generationConfig: { responseModalities: ['IMAGE', 'TEXT'] },
  }, s);
  const parts: any[] = data?.candidates?.[0]?.content?.parts ?? [];
  const img = parts.map(p => p.inlineData ?? p.inline_data).find(Boolean);
  if (!img?.data) throw new Error('Gemini hat kein Bild geliefert, bitte später erneut versuchen.');
  return base64ToBlob(img.data, img.mimeType ?? img.mime_type ?? 'image/png');
}

const stripFences = (t: string) => t.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
const CATEGORIES: Category[] = ['top', 'bottom', 'outer', 'shoes', 'underwear', 'accessory', 'toiletry', 'other'];

export type Reference = 'none' | 'card' | 'a4';
const refText = (r: Reference) => r === 'card' ? '\nGrößenreferenz: Im Foto liegt eine Bankkarte (85,6 × 54 mm) neben dem Teil, nutze sie, um die Maße genauer zu bestimmen.'
  : r === 'a4' ? '\nGrößenreferenz: Im Foto liegt ein A4-Blatt (297 × 210 mm) neben dem Teil, nutze es, um die Maße genauer zu bestimmen.' : '';

const GUESS_FORMAT = `Antworte nur mit JSON: {"name": string, "brand"?: string, "category": one of ${CATEGORIES.join('|')}, "foldedDims": {"w": number, "d": number, "h": number}, "weightG": number, "compressible": boolean}. compressible=true für weiche Stoffe wie Pullover, Jacken, Shirts.`;

export async function analyzeByName(name: string, s: Settings = getSettings()): Promise<GarmentGuess> {
  if (!name.trim()) throw new Error('Bitte zuerst einen Namen eingeben.');
  return parseGuess(await generate(`Schätze für den Gegenstand "${name.trim()}" (Reisegepäck) das Packmaß in cm (w=Breite, d=Tiefe, h=Höhe) und das Gewicht in Gramm. Nimm typische Werte des Modells, falls es ein bekanntes ist. ${GUESS_FORMAT}`, [], s));
}

export async function analyzeGarment(photo: Blob, s: Settings = getSettings(), ref: Reference = 'none'): Promise<GarmentGuess> {
  const prompt = `Analysiere dieses Kleidungsstück. Erkenne die Marke, falls sichtbar. Schätze das GEFALTETE Packmaß in cm (w=Breite, d=Tiefe, h=Höhe) und das Gewicht in Gramm.
${GUESS_FORMAT}${refText(ref)}`;
  return parseGuess(await generate(prompt, [photo], s));
}

function validGuess(g: any): GarmentGuess | null {
  const d = g?.foldedDims;
  if (!g?.name || !g.category || !d || !(d.w > 0) || !(d.d > 0) || !(d.h > 0) || !(Number(g.weightG) > 0) || typeof g.compressible !== 'boolean') return null;
  if (!CATEGORIES.includes(g.category)) g.category = 'other';
  return g as GarmentGuess;
}

function parseGuess(raw: string): GarmentGuess {
  let g: unknown;
  try { g = JSON.parse(stripFences(raw)); } catch { throw new Error('Antwort von Gemini war kein gültiges JSON.'); }
  const v = validGuess(g);
  if (!v) throw new Error('Gemini-Antwort unvollständig: bitte Werte manuell eintragen.');
  return v;
}

/** box = [ymin, xmin, ymax, xmax], normalisiert auf 0-1000 */
export type Box = [number, number, number, number];
export type MultiGuess = GarmentGuess & { box?: Box };

export async function analyzeMultiple(photo: Blob, s: Settings = getSettings(), ref: Reference = 'none'): Promise<MultiGuess[]> {
  const prompt = `Erkenne ALLE einzelnen Kleidungsstücke und Gegenstände auf diesem Foto. Gleichartige Kleinteile (Socken, Unterwäsche, gleiche T-Shirts) fasse zu EINEM Eintrag zusammen, mit Anzahl im Namen (z. B. "5 Paar Socken") und dem Gesamt-Packmaß und -Gewicht dieses Stapels. Schätze das GEFALTETE Packmaß in cm und das Gewicht in Gramm.
Antworte nur mit einem JSON-Array. Jedes Element: {"name": string, "brand"?: string, "category": one of ${CATEGORIES.join('|')}, "foldedDims": {"w": number, "d": number, "h": number}, "weightG": number, "compressible": boolean, "box": [ymin, xmin, ymax, xmax]} wobei box den Eintrag im Foto umschließt, normiert auf 0-1000.${refText(ref)}`;
  let data: any;
  try { data = JSON.parse(stripFences(await generate(prompt, [photo], s))); } catch (e) {
    if ((e as Error).message.startsWith('Gemini')) throw e;
    throw new Error('Antwort von Gemini war kein gültiges JSON.');
  }
  const list: unknown[] = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];
  const out: MultiGuess[] = [];
  for (const raw of list as any[]) {
    const g = validGuess(raw) as MultiGuess | null;
    if (!g) continue;
    const b = raw.box;
    if (Array.isArray(b) && b.length === 4 && b.every((n: unknown) => typeof n === 'number')) g.box = b as Box; else delete g.box;
    out.push(g);
  }
  if (!out.length) throw new Error('Gemini hat keine Teile auf dem Foto erkannt.');
  return out;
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

export async function suggestItems(items: Item[], trip: Trip, s: Settings = getSettings()): Promise<Suggestion> {
  return parseSuggestion(await generate(buildSuggestPrompt(items, trip), [], s), items.map(i => i.id));
}
