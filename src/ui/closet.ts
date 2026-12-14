import { deleteItem, listItems, newId, saveItem } from '../db';
import { analyzeGarment, type GarmentGuess } from '../gemini';
import { makeCutout } from '../cutout';
import { downscale } from '../image';
import { h, imgUrl, numInput } from './dom';
import type { Category, Item } from '../types';

const CATS: [Category, string][] = [['top', 'Oberteil'], ['bottom', 'Hose'], ['outer', 'Jacke/Pullover'],
  ['shoes', 'Schuhe'], ['underwear', 'Unterwäsche'], ['accessory', 'Zubehör'], ['toiletry', 'Kosmetik'], ['other', 'Sonstiges']];

export function mountCloset(root: HTMLElement): void {
  const status = h('p', { class: 'hint' });
  const grid = h('div', { class: 'grid' });
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => onPick() });
  file.setAttribute('capture', 'environment');
  root.replaceChildren(h('h2', {}, 'Schrank'),
    h('button', { onclick: () => file.click() }, 'Teil hinzufügen'), file, status, grid);

  async function refresh() {
    const items = await listItems();
    grid.replaceChildren(...items.map(i => h('figure', { onclick: () => edit(i) },
      h('img', { src: imgUrl(i.cutout), alt: i.name }), h('figcaption', {}, i.name + (i.estimated ? ' ~' : '')))));
    if (!items.length) grid.replaceChildren(h('p', { class: 'hint' }, 'Noch nichts im Schrank.'));
  }

  async function onPick() {
    const f = file.files?.[0]; if (!f) return;
    file.value = '';
    status.textContent = 'Bild wird verarbeitet …';
    const small = await downscale(f, 1280);
    let cutout: Blob = small; let note = '';
    let guess: GarmentGuess | null = null;
    const [c, g] = await Promise.allSettled([makeCutout(small), analyzeGarment(small)]);
    if (c.status === 'fulfilled') cutout = c.value; else note += 'Freistellen fehlgeschlagen, Originalfoto wird genutzt. ';
    if (g.status === 'fulfilled') guess = g.value; else note += `${(g.reason as Error).message} Bitte Werte manuell eintragen.`;
    status.textContent = note;
    edit({
      id: newId(), name: guess?.name ?? '', brand: guess?.brand, category: guess?.category ?? 'top',
      foldedDims: guess?.foldedDims ?? { w: 0, d: 0, h: 0 }, weightG: guess?.weightG ?? 0,
      compressible: guess?.compressible ?? false, estimated: !!guess, cutout,
    }, true);
  }

  function edit(i: Item, isNew = false) {
    const it = { ...i, foldedDims: { ...i.foldedDims } };
    const err = h('p', { class: 'error' });
    const name = h('input', { type: 'text', value: it.name, oninput: (e: Event) => (it.name = (e.target as HTMLInputElement).value) });
    const brand = h('input', { type: 'text', value: it.brand ?? '', oninput: (e: Event) => (it.brand = (e.target as HTMLInputElement).value) });
    const cat = h('select', { onchange: (e: Event) => (it.category = (e.target as HTMLSelectElement).value as Category) },
      ...CATS.map(([v, l]) => h('option', { value: v, selected: v === it.category }, l)));
    const comp = h('input', { type: 'checkbox', checked: it.compressible, onchange: (e: Event) => (it.compressible = (e.target as HTMLInputElement).checked) });
    root.replaceChildren(
      h('h2', {}, isNew ? 'Neues Teil' : 'Teil bearbeiten'),
      h('img', { class: 'preview', src: imgUrl(it.cutout) }),
      it.estimated ? h('p', { class: 'hint' }, 'Werte sind KI-Schätzungen – bitte prüfen.') : '',
      h('label', {}, 'Name', name), h('label', {}, 'Marke', brand), h('label', {}, 'Kategorie', cat),
      h('label', {}, 'Packmaß gefaltet (cm) Breite', numInput(it.foldedDims.w, n => (it.foldedDims.w = n))),
      h('label', {}, 'Tiefe', numInput(it.foldedDims.d, n => (it.foldedDims.d = n))),
      h('label', {}, 'Höhe', numInput(it.foldedDims.h, n => (it.foldedDims.h = n))),
      h('label', {}, 'Gewicht (g)', numInput(it.weightG, n => (it.weightG = n))),
      h('label', {}, comp, ' komprimierbar (Vakuumbeutel)'),
      err,
      h('button', { onclick: async () => {
        if (!it.name.trim()) { err.textContent = 'Name fehlt.'; return; }
        it.estimated = false;
        await saveItem(it);
        mountCloset(root);
      } }, 'Speichern'),
      h('button', { class: 'secondary', onclick: () => mountCloset(root) }, 'Abbrechen'),
      isNew ? '' : h('button', { class: 'danger', onclick: async () => { await deleteItem(it.id); mountCloset(root); } }, 'Löschen'),
    );
  }
  void refresh();
}
