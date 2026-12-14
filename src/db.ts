import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Item, Suitcase } from './types';

interface Schema extends DBSchema {
  items: { key: string; value: Item };
  suitcases: { key: string; value: Suitcase };
}

let dbp: Promise<IDBPDatabase<Schema>> | null = null;
const db = () =>
  (dbp ??= openDB<Schema>('kleiderschrank', 1, {
    upgrade(d) {
      d.createObjectStore('items', { keyPath: 'id' });
      d.createObjectStore('suitcases', { keyPath: 'id' });
    },
  }));

export const newId = (): string => crypto.randomUUID();

export const saveItem = async (i: Item) => { await (await db()).put('items', i); };
export const listItems = async () => (await db()).getAll('items');
export const deleteItem = async (id: string) => { await (await db()).delete('items', id); };

export const saveSuitcase = async (s: Suitcase) => { await (await db()).put('suitcases', s); };
export const listSuitcases = async () => (await db()).getAll('suitcases');
export const deleteSuitcase = async (id: string) => { await (await db()).delete('suitcases', id); };
