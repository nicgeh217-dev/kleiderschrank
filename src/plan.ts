import { FOLD_TECHNIQUES } from './folds';
import type { Item, Suitcase } from './types';

export interface PlanStep {
  order: number;
  itemIds: string[];
  technique: string;
  placement: string;
  note?: string;
}
export interface PackPlan { summary: string; steps: PlanStep[] }

export function buildPlanPrompt(items: Item[], suitcase: Suitcase): string {
  const list = items.map(i =>
    `- id=${i.id}; ${i.name}${i.brand ? ` (${i.brand})` : ''}; Kategorie ${i.category}; gefaltet ${i.foldedDims.w}x${i.foldedDims.d}x${i.foldedDims.h} cm; ${i.weightG} g; komprimierbar: ${i.compressible ? 'ja' : 'nein'}`).join('\n');
  const aids = suitcase.aids.length ? suitcase.aids.map(a => `${a.kind}: ${a.label}`).join('; ') : 'keine';
  const tech = FOLD_TECHNIQUES.map(t => `- ${t.id}: ${t.name} – ${t.description}`).join('\n');
  return `Du bist ein Pack-Experte. Erstelle einen Packplan für den Koffer "${suitcase.name}" (Innenmaße ${suitcase.inner.w}x${suitcase.inner.d}x${suitcase.inner.h} cm, Limit ${suitcase.maxWeightG} g).
Hilfsmittel: ${aids}.

Packliste:
${list}

Erlaubte Falttechniken (nur diese IDs verwenden):
${tech}

Regeln: Schweres und Flaches nach unten, Schuhe an den Rand und als Hohlraum nutzen, Kleinteile in Lücken, Kosmetik/Elektronik gut erreichbar.
Antworte AUSSCHLIESSLICH mit JSON im Format {"summary": string, "steps": [{"order": number, "itemIds": string[], "technique": string, "placement": string, "note"?: string}]}. Jede id aus der Packliste soll vorkommen.`;
}

export function parsePlan(raw: string, validItemIds: string[]): PackPlan {
  const text = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new Error('Plan konnte nicht gelesen werden (kein gültiges JSON).'); }
  const p = data as Partial<PackPlan>;
  if (!p || typeof p.summary !== 'string' || !Array.isArray(p.steps)) {
    throw new Error('Plan ist unvollständig (summary/steps fehlen).');
  }
  const techIds = new Set(FOLD_TECHNIQUES.map(t => t.id));
  const ids = new Set(validItemIds);
  for (const s of p.steps) {
    if (!Array.isArray(s?.itemIds) || typeof s.technique !== 'string' || typeof s.placement !== 'string' || typeof s.order !== 'number') {
      throw new Error('Plan-Schritt ist unvollständig.');
    }
    if (!techIds.has(s.technique)) throw new Error(`Unbekannte Falttechnik im Plan: ${s.technique}`);
    for (const id of s.itemIds) if (!ids.has(id)) throw new Error(`Plan verweist auf unbekanntes Teil: ${id}`);
  }
  return { summary: p.summary, steps: [...p.steps].sort((a, b) => a.order - b.order) };
}

export interface Suggestion { itemIds: string[]; reason: string }

export function parseSuggestion(raw: string, validItemIds: string[]): Suggestion {
  const text = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let d: Partial<Suggestion>;
  try { d = JSON.parse(text); } catch { throw new Error('Vorschlag konnte nicht gelesen werden (kein gültiges JSON).'); }
  const ok = new Set(validItemIds);
  const ids = Array.isArray(d.itemIds) ? d.itemIds.filter(id => ok.has(id)) : [];
  if (!ids.length) throw new Error('Vorschlag enthält keine Teile aus deinem Schrank.');
  return { itemIds: ids, reason: typeof d.reason === 'string' ? d.reason : '' };
}

export interface Trip { destination: string; days: number; notes?: string; laundry?: boolean }
export const LAUNDRY_CYCLE_DAYS = 6;

export function buildSuggestPrompt(items: Item[], trip: Trip): string {
  const list = items.map(i => `- id=${i.id}; ${i.name}${i.brand ? ` (${i.brand})` : ''}; ${i.category}; ${i.weightG} g`).join('\n');
  const days = trip.laundry ? Math.min(trip.days, LAUNDRY_CYCLE_DAYS) : trip.days;
  const wash = trip.laundry ? ` Unterwegs kann gewaschen werden, plane deshalb nur Kleidung für ${days} Tage und nenne in reason, an welchem Tag gewaschen wird.` : '';
  return `Plane die Kleidung für eine Reise: Ziel ${trip.destination || 'unbekannt'}, ${days} Tage${trip.notes ? `, Hinweise: ${trip.notes}` : ''}. Berücksichtige das typische Wetter zur Reisezeit, nutze nur Teile aus dieser Liste und packe sparsam (kombinierbar).${wash}
Schrank:
${list}
Antworte nur mit JSON: {"itemIds": string[], "reason": string}`;
}
