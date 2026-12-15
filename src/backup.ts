import { blobToBase64, base64ToBlob } from './blob';
import { listItems, listLists, listSuitcases, saveItem, saveList, saveSuitcase } from './db';
import type { Item, PackList, Suitcase } from './types';

const VERSION = 1;
interface Img { type: string; data: string }
const enc = async (b: Blob): Promise<Img> => ({ type: b.type || 'image/png', data: await blobToBase64(b) });
const dec = (i: Img): Blob => base64ToBlob(i.data, i.type);
const isImg = (x: unknown): x is Img => !!x && typeof (x as Img).data === 'string' && typeof (x as Img).type === 'string';
const isDims = (d: any) => d && [d.w, d.d, d.h].every(n => typeof n === 'number');

/** Backup enthält nur Teile und Koffer – nie den API-Key. */
export async function exportBackup(): Promise<Blob> {
  const [items, suitcases, packlists] = await Promise.all([listItems(), listSuitcases(), listLists()]);
  const data = {
    packlists,
    version: VERSION, exportedAt: new Date().toISOString(),
    items: await Promise.all(items.map(async i => ({ ...i, cutout: i.cutout ? await enc(i.cutout) : undefined }))),
    suitcases: await Promise.all(suitcases.map(async s => ({ ...s, photos: await Promise.all(s.photos.map(enc)) }))),
  };
  try { localStorage.setItem(LAST, String(Date.now())); } catch { /* kein Storage (Tests) */ }
  return new Blob([JSON.stringify(data)], { type: 'application/json' });
}

const LAST = 'last_backup';
type Store = Pick<Storage, 'getItem' | 'setItem'>;
/** Tage seit dem letzten Export, null wenn nie exportiert wurde. */
export function backupAgeDays(now = Date.now(), st: Store = localStorage): number | null {
  const t = Number(st.getItem(LAST));
  return t > 0 ? Math.floor((now - t) / 86400000) : null;
}

/** Führt zusammen: gleiche IDs werden überschrieben, alles andere bleibt. Validiert vollständig, bevor etwas geschrieben wird. */
export async function importBackup(file: Blob): Promise<{ items: number; suitcases: number; packlists: number }> {
  let data: any;
  try { data = JSON.parse(await file.text()); } catch { throw new Error('Backup-Datei ist kein gültiges JSON.'); }
  if (!data || typeof data !== 'object') throw new Error('Backup-Datei ist ungültig.');
  if (data.version !== VERSION) throw new Error(`Backup-Version ${data.version} wird nicht unterstützt.`);
  if (!Array.isArray(data.items) || !Array.isArray(data.suitcases)) throw new Error('Backup ist unvollständig.');

  const items: Item[] = data.items.map((i: any) => {
    if (typeof i?.id !== 'string' || typeof i.name !== 'string' || !isDims(i.foldedDims) || typeof i.weightG !== 'number' || (i.cutout !== undefined && i.cutout !== null && !isImg(i.cutout)))
      throw new Error('Backup enthält ein unvollständiges Teil.');
    return { ...i, cutout: i.cutout ? dec(i.cutout) : undefined };
  });
  const suitcases: Suitcase[] = data.suitcases.map((s: any) => {
    if (typeof s?.id !== 'string' || typeof s.name !== 'string' || !isDims(s.inner) || !Array.isArray(s.photos) || !s.photos.every(isImg) || !Array.isArray(s.aids))
      throw new Error('Backup enthält einen unvollständigen Koffer.');
    return { ...s, photos: s.photos.map(dec) };
  });

  const rawLists = data.packlists ?? [];
  if (!Array.isArray(rawLists)) throw new Error('Backup enthält ungültige Packlisten.');
  const packlists: PackList[] = rawLists.map((l: any) => {
    if (typeof l?.id !== 'string' || typeof l.name !== 'string' || !Array.isArray(l.itemIds) || !Array.isArray(l.checked))
      throw new Error('Backup enthält eine unvollständige Packliste.');
    return l as PackList;
  });

  for (const i of items) await saveItem(i);
  for (const l of packlists) await saveList(l);
  for (const s of suitcases) await saveSuitcase(s);
  return { items: items.length, suitcases: suitcases.length, packlists: packlists.length };
}
