import 'fake-indexeddb/auto';
import { describe, it, expect, vi } from 'vitest';
import { exportBackup, importBackup } from '../src/backup';
import { saveItem, listItems, saveSuitcase, listSuitcases, deleteItem } from '../src/db';
import type { Item, Suitcase } from '../src/types';

const item: Item = { id: 'bk1', name: 'Pulli', category: 'top', foldedDims: { w: 30, d: 25, h: 6 }, weightG: 400,
  compressible: true, estimated: false, cutout: new Blob(['hello'], { type: 'image/png' }) };
const sc: Suitcase = { id: 'bks', name: 'K', inner: { w: 55, d: 35, h: 23 }, maxWeightG: 20000, emptyWeightG: 3000,
  photos: [new Blob(['12345'], { type: 'image/jpeg' })], aids: [{ kind: 'vacuum_bag', label: 'V' }] };

describe('backup', () => {
  it('round-trips items and suitcases including images', async () => {
    await saveItem(item); await saveSuitcase(sc);
    const file = await exportBackup();
    await deleteItem('bk1');
    const r = await importBackup(file);
    expect(r).toEqual({ items: expect.any(Number), suitcases: expect.any(Number), packlists: expect.any(Number) });
    const got = (await listItems()).find(i => i.id === 'bk1')!;
    expect(got.cutout?.size).toBe(5);
    expect(got.cutout?.type).toBe('image/png');
    expect((await listSuitcases()).find(s => s.id === 'bks')!.photos[0].size).toBe(5);
  });
  it('never contains the api key', async () => {
    vi.stubGlobal('localStorage', { getItem: () => 'SECRET123', setItem() {} });
    const text = await (await exportBackup()).text();
    expect(text).not.toContain('SECRET123');
  });
  it('rejects invalid json', async () => {
    await expect(importBackup(new Blob(['nope']))).rejects.toThrow(/Backup/);
  });
  it('rejects unknown version', async () => {
    await expect(importBackup(new Blob([JSON.stringify({ version: 99, items: [], suitcases: [] })]))).rejects.toThrow(/Version/);
  });
  it('rejects entries missing required fields without importing anything', async () => {
    const before = (await listItems()).length;
    const bad = { version: 1, items: [{ id: 'x' }], suitcases: [] };
    await expect(importBackup(new Blob([JSON.stringify(bad)]))).rejects.toThrow(/Backup/);
    expect((await listItems()).length).toBe(before);
  });
});

import { backupAgeDays } from '../src/backup';
import { saveList, listLists } from '../src/db';
describe('backup with packlists', () => {
  it('round-trips packlists', async () => {
    await saveList({ id: 'pl1', name: 'Rom', suitcaseId: 'bks', itemIds: ['bk1'], checked: [2], updatedAt: 5 });
    const file = await exportBackup();
    await importBackup(file);
    expect((await listLists()).find(p => p.id === 'pl1')?.checked).toEqual([2]);
  });
  it('imports old backups without packlists field', async () => {
    const old = { version: 1, items: [], suitcases: [] };
    await expect(importBackup(new Blob([JSON.stringify(old)]))).resolves.toBeTruthy();
  });
  it('rejects malformed packlist without importing', async () => {
    const bad = { version: 1, items: [], suitcases: [], packlists: [{ id: 'x' }] };
    await expect(importBackup(new Blob([JSON.stringify(bad)]))).rejects.toThrow(/Backup/);
  });
  it('backupAgeDays returns null without export and days after', () => {
    const mem: Record<string, string> = {};
    const st = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; } };
    expect(backupAgeDays(Date.now(), st)).toBeNull();
    mem['last_backup'] = String(Date.now() - 3 * 86400000);
    expect(backupAgeDays(Date.now(), st)).toBe(3);
  });
});

describe('items without photo', () => {
  it('round-trips an item that has no cutout', async () => {
    const { cutout, ...bare } = item; void cutout;
    await saveItem({ ...bare, id: 'nophoto', name: 'Rasierer' } as Item);
    const file = await exportBackup();
    await deleteItem('nophoto');
    await importBackup(file);
    const got = (await listItems()).find(i => i.id === 'nophoto')!;
    expect(got.cutout?.size).toBeUndefined();
    expect(got.name).toBe('Rasierer');
  });
});
