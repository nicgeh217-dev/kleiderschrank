import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { Item, PackList, Suitcase } from './types';

interface Schema extends DBSchema {
  items: { key: string; value: Item };
  suitcases: { key: string; value: Suitcase };
  packlists: { key: string; value: PackList };
}

let dbp: Promise<IDBPDatabase<Schema>> | null = null;
const db = () =>
  (dbp ??= openDB<Schema>('kleiderschrank', 2, {
    upgrade(d, oldVersion) {
      if (oldVersion < 1) {
        d.createObjectStore('items', { keyPath: 'id' });
        d.createObjectStore('suitcases', { keyPath: 'id' });
      }
      if (oldVersion < 2) d.createObjectStore('packlists', { keyPath: 'id' });
    },
  }));

export const newId = (): string => crypto.randomUUID();

export const saveItem = async (i: Item) => { await (await db()).put('items', i); };
export const listItems = async () => (await db()).getAll('items');
export const deleteItem = async (id: string) => { await (await db()).delete('items', id); };

export const saveSuitcase = async (s: Suitcase) => { await (await db()).put('suitcases', s); };
export const listSuitcases = async () => (await db()).getAll('suitcases');
export const deleteSuitcase = async (id: string) => { await (await db()).delete('suitcases', id); };

export const saveList = async (l: PackList) => { await (await db()).put('packlists', l); };
export const listLists = async () => (await db()).getAll('packlists');
export const deleteList = async (id: string) => { await (await db()).delete('packlists', id); };
