import 'fake-indexeddb/auto';
import { describe, it, expect } from 'vitest';
import { saveItem, listItems, deleteItem, saveSuitcase, listSuitcases, newId } from '../src/db';
import type { Item, Suitcase } from '../src/types';

const mkItem = (id = newId()): Item => ({
  id, name: 'Pulli', category: 'top', foldedDims: { w: 30, d: 25, h: 6 },
  weightG: 400, compressible: true, estimated: true, cutout: new Blob(['abc']),
});

describe('db', () => {
  it('saves and lists an item', async () => {
    const i = mkItem();
    await saveItem(i);
    expect((await listItems()).some(x => x.id === i.id)).toBe(true);
  });
  it('overwrites item with same id', async () => {
    const i = mkItem();
    await saveItem(i);
    await saveItem({ ...i, name: 'Neu' });
    const found = (await listItems()).filter(x => x.id === i.id);
    expect(found).toHaveLength(1);
    expect(found[0].name).toBe('Neu');
  });
  it('deletes item', async () => {
    const i = mkItem();
    await saveItem(i);
    await deleteItem(i.id);
    expect((await listItems()).some(x => x.id === i.id)).toBe(false);
  });
  it('round-trips suitcase with photos', async () => {
    const s: Suitcase = {
      id: newId(), name: 'K', inner: { w: 55, d: 35, h: 23 }, maxWeightG: 20000,
      emptyWeightG: 3000, photos: [new Blob(['12345'])], aids: [{ kind: 'vacuum_bag', label: 'V' }],
    };
    await saveSuitcase(s);
    const got = (await listSuitcases()).find(x => x.id === s.id)!;
    expect(got.photos[0].size).toBe(5);
    expect(got.aids[0].kind).toBe('vacuum_bag');
  });
});

import { saveList, listLists, deleteList } from '../src/db';
import type { PackList } from '../src/types';
describe('packlists', () => {
  const l = (id = newId()): PackList => ({ id, name: 'Berlin', suitcaseId: 's', itemIds: ['a', 'b'], checked: [], updatedAt: 1 });
  it('saves, updates and lists a packlist', async () => {
    const x = l(); await saveList(x);
    await saveList({ ...x, checked: [1], plan: { summary: 's', steps: [] } });
    const got = (await listLists()).filter(p => p.id === x.id);
    expect(got).toHaveLength(1);
    expect(got[0].checked).toEqual([1]);
    expect(got[0].plan?.summary).toBe('s');
  });
  it('deletes a packlist', async () => {
    const x = l(); await saveList(x); await deleteList(x.id);
    expect((await listLists()).some(p => p.id === x.id)).toBe(false);
  });
});
