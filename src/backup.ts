import { blobToBase64, base64ToBlob } from './blob';
import { listItems, listSuitcases, saveItem, saveSuitcase } from './db';
import type { Item, Suitcase } from './types';

const VERSION = 1;
interface Img { type: string; data: string }
const enc = async (b: Blob): Promise<Img> => ({ type: b.type || 'image/png', data: await blobToBase64(b) });
const dec = (i: Img): Blob => base64ToBlob(i.data, i.type);
const isImg = (x: unknown): x is Img => !!x && typeof (x as Img).data === 'string' && typeof (x as Img).type === 'string';
const isDims = (d: any) => d && [d.w, d.d, d.h].every(n => typeof n === 'number');

/** Backup enthält nur Teile und Koffer – nie den API-Key. */
export async function exportBackup(): Promise<Blob> {
  const [items, suitcases] = await Promise.all([listItems(), listSuitcases()]);
  const data = {
    version: VERSION, exportedAt: new Date().toISOString(),
    items: await Promise.all(items.map(async i => ({ ...i, cutout: await enc(i.cutout) }))),
    suitcases: await Promise.all(suitcases.map(async s => ({ ...s, photos: await Promise.all(s.photos.map(enc)) }))),
  };
  return new Blob([JSON.stringify(data)], { type: 'application/json' });
}

/** Führt zusammen: gleiche IDs werden überschrieben, alles andere bleibt. Validiert vollständig, bevor etwas geschrieben wird. */
export async function importBackup(file: Blob): Promise<{ items: number; suitcases: number }> {
  let data: any;
  try { data = JSON.parse(await file.text()); } catch { throw new Error('Backup-Datei ist kein gültiges JSON.'); }
  if (!data || typeof data !== 'object') throw new Error('Backup-Datei ist ungültig.');
  if (data.version !== VERSION) throw new Error(`Backup-Version ${data.version} wird nicht unterstützt.`);
  if (!Array.isArray(data.items) || !Array.isArray(data.suitcases)) throw new Error('Backup ist unvollständig.');

  const items: Item[] = data.items.map((i: any) => {
    if (typeof i?.id !== 'string' || typeof i.name !== 'string' || !isDims(i.foldedDims) || typeof i.weightG !== 'number' || !isImg(i.cutout))
      throw new Error('Backup enthält ein unvollständiges Teil.');
    return { ...i, cutout: dec(i.cutout) };
  });
  const suitcases: Suitcase[] = data.suitcases.map((s: any) => {
    if (typeof s?.id !== 'string' || typeof s.name !== 'string' || !isDims(s.inner) || !Array.isArray(s.photos) || !s.photos.every(isImg) || !Array.isArray(s.aids))
      throw new Error('Backup enthält einen unvollständigen Koffer.');
    return { ...s, photos: s.photos.map(dec) };
  });

  for (const i of items) await saveItem(i);
  for (const s of suitcases) await saveSuitcase(s);
  return { items: items.length, suitcases: suitcases.length };
}
