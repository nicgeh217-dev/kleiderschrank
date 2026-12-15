import { checkFit } from './fit';
import type { Category, Item, Suitcase } from './types';

const WEARABLE: Category[] = ['shoes', 'outer', 'bottom', 'top'];
const vol = (i: Item) => i.foldedDims.w * i.foldedDims.d * i.foldedDims.h;

/** Welche Teile am Reisetag getragen werden können, damit der Rest in den Koffer passt. */
export function wearSuggestion(items: Item[], suitcase: Suitcase): { worn: Item[]; fits: boolean } {
  let fit = checkFit(items, suitcase);
  if (fit.fits) return { worn: [], fits: true };
  if (fit.problems.some(p => p.kind === 'missing')) return { worn: [], fits: false };
  const byWeight = fit.problems.some(p => p.kind === 'weight');
  const key = (i: Item) => (byWeight ? i.weightG : vol(i));
  const best = new Map<Category, Item>();
  for (const i of items) if (WEARABLE.includes(i.category) && (!best.has(i.category) || key(i) > key(best.get(i.category)!))) best.set(i.category, i);
  const worn: Item[] = [];
  let rest = items;
  for (const c of [...best.values()].sort((a, b) => key(b) - key(a))) {
    worn.push(c); rest = rest.filter(x => x.id !== c.id);
    if ((fit = checkFit(rest, suitcase)).fits) return { worn, fits: true };
  }
  return { worn: [], fits: false };
}
