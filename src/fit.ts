import type { Dims, Item, Suitcase } from './types';

export const USABLE_VOLUME_RATIO = 0.85;
export const VACUUM_FACTOR = 0.5;

export interface Problem {
  kind: 'volume' | 'weight' | 'dimension' | 'missing';
  itemId?: string;
  message: string;
}

export interface FitResult {
  fits: boolean;
  volumeUsedCm3: number;
  volumeAvailableCm3: number;
  weightG: number;
  weightLimitG: number;
  problems: Problem[];
}

const vol = (d: Dims) => d.w * d.d * d.h;
const sorted = (d: Dims) => [d.w, d.d, d.h].sort((a, b) => a - b);
const fitsInside = (a: Dims, box: Dims) => {
  const x = sorted(a), y = sorted(box);
  return x.every((v, i) => v <= y[i]);
};
const valid = (d: Dims) => d.w > 0 && d.d > 0 && d.h > 0;

export function checkFit(items: Item[], suitcase: Suitcase): FitResult {
  const problems: Problem[] = [];
  const vacuum = suitcase.aids.some(a => a.kind === 'vacuum_bag');
  let volumeUsed = 0;
  let weight = suitcase.emptyWeightG;

  for (const it of items) {
    if (!valid(it.foldedDims) || !(it.weightG > 0)) {
      problems.push({ kind: 'missing', itemId: it.id, message: `Daten fehlen: ${it.name} braucht Maße und Gewicht.` });
      continue;
    }
    volumeUsed += vol(it.foldedDims) * (vacuum && it.compressible ? VACUUM_FACTOR : 1);
    weight += it.weightG;
    if (!fitsInside(it.foldedDims, suitcase.inner)) {
      problems.push({ kind: 'dimension', itemId: it.id, message: `Abmaße passen nicht: ${it.name} ist in keiner Drehung klein genug für den Koffer.` });
    }
  }

  const volumeAvailable = vol(suitcase.inner) * USABLE_VOLUME_RATIO;
  if (volumeUsed > volumeAvailable) {
    problems.push({ kind: 'volume', message: `Zu viel Volumen: ${Math.round(volumeUsed)} von ${Math.round(volumeAvailable)} cm³.` });
  }
  if (weight > suitcase.maxWeightG) {
    problems.push({ kind: 'weight', message: `Zu schwer: ${weight} g bei ${suitcase.maxWeightG} g Limit.` });
  }

  return {
    fits: problems.length === 0,
    volumeUsedCm3: volumeUsed,
    volumeAvailableCm3: volumeAvailable,
    weightG: weight,
    weightLimitG: suitcase.maxWeightG,
    problems,
  };
}
