import { checkFit } from './fit';
import type { Item, Suitcase } from './types';

export interface Distribution { assignments: Map<string, Item[]>; unplaced: Item[] }

const vol = (i: Item) => i.foldedDims.w * i.foldedDims.d * i.foldedDims.h;

/** First-Fit-Decreasing: große Teile zuerst, jedes in den ersten Koffer, in den es laut Fit-Check noch passt. */
export function distribute(items: Item[], suitcases: Suitcase[]): Distribution {
  const assignments = new Map(suitcases.map(s => [s.id, [] as Item[]]));
  const unplaced: Item[] = [];
  for (const item of [...items].sort((a, b) => vol(b) - vol(a))) {
    const home = suitcases.find(s => checkFit([...assignments.get(s.id)!, item], s).fits);
    if (home) assignments.get(home.id)!.push(item); else unplaced.push(item);
  }
  return { assignments, unplaced };
}
