import { deleteItem, listItems, newId, saveItem } from '../db';
import { analyzeGarment, type GarmentGuess } from '../gemini';
import { makeCutout } from '../cutout';
import { downscale } from '../image';
import { field, fmtDims, fmtG, h, icon, imgUrl, numInput } from './dom';
import type { Category, Item } from '../types';

const CATS: [Category, string][] = [['top', 'Oberteil'], ['bottom', 'Hose'], ['outer', 'Jacke oder Pullover'],
  ['shoes', 'Schuhe'], ['underwear', 'Unterwäsche'], ['accessory', 'Zubehör'], ['toiletry', 'Kosmetik'], ['other', 'Sonstiges']];

export function mountCloset(root: HTMLElement): void {
  const status = h('p', { class: 'hint' });
  const grid = h('div', { class: 'grid' });
  const count = h('p', { class: 'sub' });
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => onPick() });
  file.setAttribute('capture', 'environment');
  root.replaceChildren(
    h('div', { class: 'head' }, h('h2', {}, 'Schrank'),
      h('button', { class: 'primary', onclick: () => file.click() }, icon('camera'), 'Teil hinzufügen')),
    count, file, status, grid);

  async function refresh() {
    const items = await listItems();
    count.textContent = items.length ? `${items.length} ${items.length === 1 ? 'Teil' : 'Teile'}` : '';
    grid.replaceChildren(...items.map(i => h('figure', { class: 'tile', onclick: () => edit(i) },
      h('div', { class: 'thumb' }, h('img', { src: imgUrl(i.cutout), alt: i.name })),
      h('div', { class: 'name' }, i.name),
      h('div', { class: 'mono' }, fmtDims(i.foldedDims)),
      h('div', { class: 'mono' }, `${fmtG(i.weightG)}${i.estimated ? ' · geschätzt' : ''}`))));
    if (!items.length) grid.replaceChildren(h('div', { class: 'empty' }, 'Noch nichts im Schrank. Fotografiere dein erstes Teil, der Hintergrund wird entfernt.'));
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
      h('div', { class: 'stage' }, h('img', { src: imgUrl(it.cutout), alt: '' })),
      it.estimated ? h('p', { class: 'hint' }, 'Maße und Gewicht sind KI-Schätzungen, bitte prüfen') : '',
      field('Name', name), field('Marke', brand), field('Kategorie', cat),
      h('h3', {}, 'Packmaß gefaltet'),
      h('div', { class: 'row3' },
        field('Breite (cm)', numInput(it.foldedDims.w, n => (it.foldedDims.w = n))),
        field('Tiefe (cm)', numInput(it.foldedDims.d, n => (it.foldedDims.d = n))),
        field('Höhe (cm)', numInput(it.foldedDims.h, n => (it.foldedDims.h = n)))),
      field('Gewicht (g)', numInput(it.weightG, n => (it.weightG = n))),
      h('label', { class: 'check' }, comp, 'Komprimierbar im Vakuumbeutel'),
      err,
      h('div', { class: 'actions' },
        h('button', { class: 'primary', onclick: async () => {
          if (!it.name.trim()) { err.textContent = 'Name fehlt'; return; }
          it.estimated = false;
          await saveItem(it);
          mountCloset(root);
        } }, 'Speichern'),
        h('button', { onclick: () => mountCloset(root) }, 'Abbrechen'),
        isNew ? '' : h('button', { class: 'danger', onclick: async () => { await deleteItem(it.id); mountCloset(root); } }, 'Löschen')),
    );
  }
  void refresh();
}
