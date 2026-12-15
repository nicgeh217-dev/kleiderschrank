import { deleteItem, listItems, newId, saveItem } from '../db';
import { analyzeByName, analyzeGarment, analyzeMultiple, getSettings, studioImage, type GarmentGuess, type Reference } from '../gemini';
import { toneOf } from '../tone';
import { makeCutout } from '../cutout';
import { cropBox, downscale, flatten } from '../image';
import { backupAgeDays } from '../backup';
import { field, fmtDims, fmtG, h, icon, itemImg, numInput, toneClass } from './dom';
import type { Category, Item } from '../types';

const CATS: [Category, string][] = [['top', 'Oberteil'], ['bottom', 'Hose'], ['outer', 'Jacke oder Pullover'],
  ['shoes', 'Schuhe'], ['underwear', 'Unterwäsche'], ['accessory', 'Zubehör'], ['toiletry', 'Kosmetik'], ['other', 'Sonstiges']];

type Tpl = { name: string; category: Category; foldedDims: { w: number; d: number; h: number }; weightG: number; compressible: boolean };
const TEMPLATES: Tpl[] = [
  { name: 'Kulturtasche', category: 'toiletry', foldedDims: { w: 25, d: 15, h: 10 }, weightG: 800, compressible: false },
  { name: 'Rasierer', category: 'toiletry', foldedDims: { w: 15, d: 8, h: 5 }, weightG: 250, compressible: false },
  { name: 'Zahnbürste und Zahnpasta', category: 'toiletry', foldedDims: { w: 20, d: 6, h: 4 }, weightG: 120, compressible: false },
  { name: 'Ladegerät und Kabel', category: 'accessory', foldedDims: { w: 12, d: 8, h: 4 }, weightG: 250, compressible: false },
  { name: 'Handtuch', category: 'accessory', foldedDims: { w: 30, d: 20, h: 4 }, weightG: 400, compressible: true },
];

export function mountCloset(root: HTMLElement): void {
  const status = h('p', { class: 'hint' });
  const grid = h('div', { class: 'grid' });
  const count = h('p', { class: 'sub' });
  let cat: Category | 'all' = 'all';
  let query = '';
  const filters = h('div', { class: 'filters' });
  const search = h('input', { type: 'text', placeholder: 'Suchen', oninput: () => { query = search.value.trim().toLowerCase(); void refresh(); } });
  const age = backupAgeDays();
  const banner = (age === null || age >= 30)
    ? h('div', { class: 'banner' }, age === null ? 'Noch kein Backup erstellt. Unter Einstellungen kannst du deine Daten sichern.' : `Letztes Backup vor ${age} Tagen. Unter Einstellungen kannst du ein neues erstellen.`)
    : '';
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => onPick() });
  file.setAttribute('capture', 'environment');
  const multiFile = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => onMulti() });
  multiFile.setAttribute('capture', 'environment');
  let reference: Reference = (localStorage.getItem('ref_object') as Reference) || 'none';
  const refSel = h('select', { onchange: () => { reference = refSel.value as Reference; localStorage.setItem('ref_object', reference); } },
    h('option', { value: 'none' }, 'Keine'), h('option', { value: 'card' }, 'Bankkarte (85,6 × 54 mm)'), h('option', { value: 'a4' }, 'A4-Blatt'));
  refSel.value = reference;
  const multiBtn = h('button', { onclick: () => multiFile.click() }, icon('camera'), 'Mehrere Teile');
  root.replaceChildren(
    h('h2', {}, 'Schrank'),
      h('div', { class: 'actions', style: 'margin:12px 0 16px' },
        h('button', { onclick: () => edit({ id: newId(), name: '', category: 'toiletry', foldedDims: { w: 0, d: 0, h: 0 }, weightG: 0, compressible: false, estimated: false }, true) }, icon('plus'), 'Ohne Foto'),
        h('button', { class: 'primary', onclick: () => file.click() }, icon('camera'), 'Mit Foto'), multiBtn, multiFile),
    field('Größenreferenz im Foto (optional, für genauere Maße)', refSel),
    banner, search, filters, count, file, status, grid);

  async function refresh() {
    const all = await listItems();
    for (const i of all) if (i.cutout && !i.tone) { try { i.tone = await toneOf(i.cutout); if (i.tone) await saveItem(i); } catch { /* ohne Ton bleibt der neutrale Grund */ } }
    const used = CATS.filter(([c]) => all.some(i => i.category === c));
    filters.replaceChildren(...(used.length > 1 ? [['all', 'Alle'] as [Category | 'all', string], ...used] : []).map(([c, l]) =>
      h('button', { class: 'chip' + (cat === c ? ' active' : ''), onclick: () => { cat = c; void refresh(); } }, l)));
    const items = all.filter(i => (cat === 'all' || i.category === cat) && (!query || `${i.name} ${i.brand ?? ''}`.toLowerCase().includes(query)));
    count.textContent = all.length ? (items.length === all.length ? `${all.length} ${all.length === 1 ? 'Teil' : 'Teile'}` : `${items.length} von ${all.length} Teilen`) : '';
    grid.replaceChildren(...items.map(i => h('figure', { class: 'tile', onclick: () => edit(i) },
      h('div', { class: 'thumb' + toneClass(i) }, itemImg(i)),
      h('div', { class: 'name' }, i.name),
      h('div', { class: 'mono' }, fmtDims(i.foldedDims)),
      h('div', { class: 'mono' }, `${fmtG(i.weightG)}${i.estimated ? ' · geschätzt' : ''}`))));
    if (!items.length) grid.replaceChildren(h('div', { class: 'empty' }, all.length ? 'Nichts gefunden' : 'Noch nichts im Schrank. Fotografiere dein erstes Teil, der Hintergrund wird entfernt.'));
  }

  async function onPick() {
    const f = file.files?.[0]; if (!f) return;
    file.value = '';
    status.textContent = 'Bild wird verarbeitet …';
    const small = await downscale(f, 1280);
    let cutout: Blob = small; let note = '';
    let guess: GarmentGuess | null = null;
    const [c, g] = await Promise.allSettled([makeCutout(small), analyzeGarment(small, getSettings(), reference)]);
    if (c.status === 'fulfilled') cutout = c.value; else note += 'Freistellen fehlgeschlagen, Originalfoto wird genutzt. ';
    if (g.status === 'fulfilled') guess = g.value; else note += `${(g.reason as Error).message} Bitte Werte manuell eintragen.`;
    status.textContent = note;
    edit({
      id: newId(), name: guess?.name ?? '', brand: guess?.brand, category: guess?.category ?? 'top',
      foldedDims: guess?.foldedDims ?? { w: 0, d: 0, h: 0 }, weightG: guess?.weightG ?? 0,
      compressible: guess?.compressible ?? false, estimated: !!guess, cutout, tone: await toneOf(cutout).catch(() => undefined),
    }, true);
  }

  async function onMulti() {
    const f = multiFile.files?.[0]; if (!f) return;
    multiFile.value = ''; status.className = 'hint'; status.textContent = 'Teile werden erkannt …';
    try {
      const small = await downscale(f, 1600);
      const guesses = await analyzeMultiple(small, getSettings(), reference);
      const found: Item[] = [];
      for (let k = 0; k < guesses.length; k++) {
        status.textContent = `Freistellen ${k + 1} von ${guesses.length} …`;
        const g = guesses[k];
        let img: Blob | undefined;
        try { img = g.box ? await cropBox(small, g.box) : undefined; if (img) img = await makeCutout(img); } catch { /* Ausschnitt bleibt, wie er ist */ }
        found.push({ id: newId(), name: g.name, brand: g.brand, category: g.category, foldedDims: g.foldedDims,
          weightG: g.weightG, compressible: g.compressible, estimated: true, cutout: img, tone: img ? await toneOf(img).catch(() => undefined) : undefined });
      }
      status.textContent = ''; review(found);
    } catch (e) { status.className = 'error'; status.textContent = (e as Error).message; }
  }

  function review(found: Item[]) {
    const on = new Set(found.map(i => i.id));
    root.replaceChildren(h('h2', {}, 'Erkannte Teile'),
      h('p', { class: 'sub' }, 'Entferne den Haken bei Teilen, die nicht dazugehören. Maße sind Schätzungen und lassen sich später bearbeiten.'),
      ...found.map(i => h('div', { class: 'item-row' },
        h('div', { style: 'display:flex;align-items:center;gap:12px;min-width:0;flex:1' },
          h('input', { type: 'checkbox', checked: true, style: 'width:20px;height:20px;accent-color:var(--accent)', onchange: (e: Event) => {
            (e.target as HTMLInputElement).checked ? on.add(i.id) : on.delete(i.id); } }),
          h('div', { class: 'thumb' + toneClass(i), style: 'width:56px;flex:none;padding:4px' }, itemImg(i, 24)),
          h('div', { style: 'min-width:0' },
            h('input', { type: 'text', value: i.name, style: 'height:36px', oninput: (e: Event) => (i.name = (e.target as HTMLInputElement).value) }),
            h('div', { class: 'mono' }, `${fmtDims(i.foldedDims)} · ${fmtG(i.weightG)}`))))),
      h('div', { class: 'actions' },
        h('button', { class: 'primary', onclick: async () => {
          for (const i of found) if (on.has(i.id) && i.name.trim()) await saveItem(i);
          mountCloset(root);
        } }, 'Ausgewählte speichern'),
        h('button', { onclick: () => mountCloset(root) }, 'Abbrechen')));
  }

  function edit(i: Item, isNew = false, hint = '') {
    const it = { ...i, foldedDims: { ...i.foldedDims } };
    const err = h('p', { class: 'error' });
    const name = h('input', { type: 'text', value: it.name, oninput: (e: Event) => (it.name = (e.target as HTMLInputElement).value) });
    const brand = h('input', { type: 'text', value: it.brand ?? '', oninput: (e: Event) => (it.brand = (e.target as HTMLInputElement).value) });
    const cat = h('select', { onchange: (e: Event) => (it.category = (e.target as HTMLSelectElement).value as Category) },
      ...CATS.map(([v, l]) => h('option', { value: v, selected: v === it.category }, l)));
    const comp = h('input', { type: 'checkbox', checked: it.compressible, onchange: (e: Event) => (it.compressible = (e.target as HTMLInputElement).checked) });
    const reest = h('button', { onclick: async () => {
      err.textContent = ''; reest.disabled = true; reest.textContent = 'Wird geschätzt …';
      try {
        const g = await analyzeGarment(it.cutout!);
        it.foldedDims = g.foldedDims; it.weightG = g.weightG; it.compressible = g.compressible; it.estimated = true;
        edit(it, isNew);
      } catch (e) { reest.disabled = false; reest.textContent = 'Maße neu schätzen'; err.textContent = (e as Error).message; }
    } }, 'Maße neu schätzen');
    const estName = h('button', { onclick: async () => {
      err.textContent = ''; estName.disabled = true; estName.textContent = 'Wird geschätzt …';
      try {
        const g = await analyzeByName(it.name);
        it.foldedDims = g.foldedDims; it.weightG = g.weightG; it.compressible = g.compressible; it.estimated = true;
        if (!it.brand && g.brand) it.brand = g.brand;
        edit(it, isNew);
      } catch (e) { estName.disabled = false; estName.textContent = 'Maße per KI schätzen'; err.textContent = (e as Error).message; }
    } }, 'Maße per KI schätzen');
    const studio = h('button', { onclick: async () => {
      err.textContent = ''; studio.disabled = true; studio.textContent = 'Studio-Bild wird erstellt …';
      try {
        let img = await studioImage(await flatten(it.cutout!), it.tone);
        try { img = await makeCutout(img); } catch { /* Bild bleibt mit seinem Hintergrund */ }
        it.cutout = img; it.tone = await toneOf(img).catch(() => undefined);
        edit(it, isNew, 'Studio-Bild erstellt. Mit Speichern übernimmst du es, mit Abbrechen bleibt das Original.');
      } catch (e) { studio.disabled = false; studio.textContent = 'Studio-Bild (KI)'; err.textContent = (e as Error).message; }
    } }, 'Studio-Bild (KI)');
    const templates = !it.cutout && isNew ? h('div', {}, h('h3', {}, 'Vorlage'),
      h('div', { class: 'chips' }, ...TEMPLATES.map(t => h('button', { class: 'chip', onclick: () =>
        edit({ ...it, ...t, estimated: true, foldedDims: { ...t.foldedDims } }, true) }, t.name)))) : '';
    root.replaceChildren(
      h('h2', {}, isNew ? 'Neues Teil' : 'Teil bearbeiten'),
      h('div', { class: 'stage' + toneClass(it) }, itemImg(it, 64)),
      it.cutout ? studio : '',
      hint ? h('p', { class: 'hint' }, hint) : '',
      templates,
      it.estimated ? h('p', { class: 'hint' }, 'Maße und Gewicht sind KI-Schätzungen, bitte prüfen') : '',
      field('Name', name), field('Marke', brand), field('Kategorie', cat),
      h('h3', {}, 'Packmaß gefaltet'),
      h('div', { class: 'row3' },
        field('Breite (cm)', numInput(it.foldedDims.w, n => (it.foldedDims.w = n))),
        field('Tiefe (cm)', numInput(it.foldedDims.d, n => (it.foldedDims.d = n))),
        field('Höhe (cm)', numInput(it.foldedDims.h, n => (it.foldedDims.h = n)))),
      field('Gewicht (g)', numInput(it.weightG, n => (it.weightG = n))),
      h('label', { class: 'check' }, comp, 'Komprimierbar im Vakuumbeutel'),
      !isNew && it.cutout ? reest : '',
      it.cutout ? '' : estName,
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
