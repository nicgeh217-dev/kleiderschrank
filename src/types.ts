import type { PackPlan } from './plan';

export interface Dims { w: number; d: number; h: number }

export type Category =
  | 'top' | 'bottom' | 'outer' | 'shoes'
  | 'underwear' | 'accessory' | 'toiletry' | 'other';

export interface Item {
  id: string;
  name: string;
  brand?: string;
  category: Category;
  foldedDims: Dims;
  weightG: number;
  compressible: boolean;
  estimated: boolean;
  /** Freisteller; fehlt bei Teilen, die ohne Foto angelegt wurden */
  cutout?: Blob;
  /** Helligkeit des Kleidungsstücks; bestimmt den Hintergrund der Kachel */
  tone?: 'dark' | 'light';
  notes?: string;
}

export interface Aid {
  kind: 'vacuum_bag' | 'toiletry_bag' | 'packing_cube' | 'other';
  label: string;
}

export interface Suitcase {
  id: string;
  name: string;
  inner: Dims;
  maxWeightG: number;
  emptyWeightG: number;
  photos: Blob[];
  aids: Aid[];
}

export interface PackList {
  id: string;
  name: string;
  suitcaseId: string;
  itemIds: string[];
  plan?: PackPlan;
  /** order-Nummern der bereits gepackten Plan-Schritte */
  checked: number[];
  updatedAt: number;
}
