import { deleteSuitcase, listSuitcases, newId, saveSuitcase } from '../db';
import { downscale } from '../image';
import { analyzeSuitcase } from '../gemini';
import { field, fmtDims, fmtG, h, icon, imgUrl, numInput } from './dom';
import type { Aid, Suitcase } from '../types';

const MAX_PHOTOS = 6;
const PRESETS = [
  { label: 'Handgepäck 55×40×20', inner: { w: 52, d: 37, h: 17 }, emptyWeightG: 2500, maxWeightG: 8000 },
  { label: 'Kabinentrolley 55×35×23', inner: { w: 50, d: 33, h: 20 }, emptyWeightG: 2800, maxWeightG: 8000 },
  { label: 'Aufgabegepäck M 66×43×26', inner: { w: 62, d: 40, h: 23 }, emptyWeightG: 3300, maxWeightG: 23000 },
  { label: 'Aufgabegepäck L 76×50×30', inner: { w: 72, d: 47, h: 27 }, emptyWeightG: 4000, maxWeightG: 23000 },
];
const AIDS: [Aid['kind'], string][] = [['vacuum_bag', 'Vakuumbeutel'], ['toiletry_bag', 'Kulturtasche'],
  ['packing_cube', 'Packwürfel'], ['other', 'Sonstiges']];

export function mountSuitcase(root: HTMLElement): void {
  const list = h('div', {});
  root.replaceChildren(
    h('div', { class: 'head' }, h('h2', {}, 'Koffer'),
      h('button', { class: 'primary', onclick: () => edit({ id: newId(), name: '', inner: { w: 0, d: 0, h: 0 }, maxWeightG: 0, emptyWeightG: 0, photos: [], aids: [] }, true) },
        icon('plus'), 'Koffer hinzufügen')),
    list);

  async function refresh() {
    const all = await listSuitcases();
    list.replaceChildren(...(all.length ? all.map(s => h('div', { class: 'item-row', onclick: () => edit(s) },
      h('div', {}, h('div', { style: 'font-weight:500' }, s.name), h('div', { class: 'mono' }, `${fmtDims(s.inner)} innen · Limit ${fmtG(s.maxWeightG)}`)),
      icon('luggage', 20))) : [h('div', { class: 'empty' }, 'Noch kein Koffer. Lege einen an, damit der Packassistent rechnen kann.')]));
  }

  function edit(s: Suitcase, isNew = false, hint = '') {
    const it: Suitcase = { ...s, inner: { ...s.inner }, photos: [...s.photos], aids: [...s.aids] };
    const err = h('p', { class: 'error' });
    let exterior: Blob | undefined;
    const model = h('input', { type: 'text', placeholder: 'z. B. Rimowa Essential Cabin' });
    const extStatus = h('p', { class: 'hint' }, hint);
    const extIn = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
      const f = extIn.files?.[0]; extIn.value = '';
      if (!f) return;
      exterior = await downscale(f, 1280); extStatus.textContent = 'Foto gewählt';
    } });
    const detect = h('button', { onclick: async () => {
      err.textContent = ''; extStatus.textContent = 'Koffer wird erkannt und nachgeschlagen …';
      try {
        const g = await analyzeSuitcase({ photo: exterior, modelName: model.value });
        if (!it.name.trim()) it.name = g.name;
        it.inner = g.inner; it.emptyWeightG = g.emptyWeightG;
        edit(it, isNew, `KI-Schätzung: ${g.notes ?? ''} Bitte Maße prüfen und das Gewichtslimit deiner Airline selbst eintragen.`);
      } catch (e) { extStatus.textContent = ''; err.textContent = (e as Error).message; }
    } }, icon('search'), 'Koffer erkennen');
    const photos = h('div', { class: 'photos' });
    const aids = h('div', {});
    const drawPhotos = () => photos.replaceChildren(...it.photos.map((p, idx) =>
      h('figure', { class: 'tile small', onclick: () => { it.photos.splice(idx, 1); drawPhotos(); } },
        h('div', { class: 'thumb' }, h('img', { src: imgUrl(p) })), h('div', { class: 'mono', style: 'margin:4px' }, 'Entfernen'))));
    const drawAids = () => aids.replaceChildren(...it.aids.map((a, idx) =>
      h('div', { class: 'item-row', onclick: () => { it.aids.splice(idx, 1); drawAids(); } },
        h('span', {}, a.label), h('span', { class: 'mono' }, 'Entfernen'))));
    drawPhotos(); drawAids();
    const photoIn = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
      const f = photoIn.files?.[0]; photoIn.value = '';
      if (!f) return;
      if (it.photos.length >= MAX_PHOTOS) { err.textContent = `Maximal ${MAX_PHOTOS} Fotos`; return; }
      it.photos.push(await downscale(f, 1280)); drawPhotos();
    } });
    const kind = h('select', {}, ...AIDS.map(([v, l]) => h('option', { value: v }, l)));
    const label = h('input', { type: 'text', placeholder: 'Bezeichnung' });
    root.replaceChildren(
      h('h2', {}, isNew ? 'Neuer Koffer' : 'Koffer bearbeiten'),
      h('h3', {}, 'Automatisch erkennen'),
      field('Modell (optional)', model),
      h('div', { class: 'actions', style: 'margin-top:8px' },
        h('button', { onclick: () => extIn.click() }, icon('camera'), 'Foto von außen'), detect),
      extIn, extStatus,
      h('h3', {}, 'Vorlage'),
      h('div', { class: 'chips' }, ...PRESETS.map(p => h('button', { class: 'chip', onclick: () => edit({ ...it, name: it.name || p.label, inner: { ...p.inner },
        emptyWeightG: p.emptyWeightG, maxWeightG: it.maxWeightG || p.maxWeightG }, isNew, 'Typische Werte, bitte Innenmaße und das Gewichtslimit deiner Airline prüfen') }, p.label))),
      h('h3', {}, 'Maße'),
      field('Name', h('input', { type: 'text', value: it.name, oninput: (e: Event) => (it.name = (e.target as HTMLInputElement).value) })),
      h('div', { class: 'row3' },
        field('Innen Breite (cm)', numInput(it.inner.w, n => (it.inner.w = n))),
        field('Tiefe (cm)', numInput(it.inner.d, n => (it.inner.d = n))),
        field('Höhe (cm)', numInput(it.inner.h, n => (it.inner.h = n)))),
      h('div', { class: 'row3', style: 'grid-template-columns:1fr 1fr' },
        field('Gewichtslimit (g)', numInput(it.maxWeightG, n => (it.maxWeightG = n))),
        field('Leergewicht (g)', numInput(it.emptyWeightG, n => (it.emptyWeightG = n)))),
      h('h3', {}, 'Fotos vom offenen Koffer (bis zu 6)'), photos,
      h('button', { onclick: () => photoIn.click() }, icon('camera'), 'Foto hinzufügen'), photoIn,
      h('h3', {}, 'Hilfsmittel'), aids,
      h('div', { class: 'row3', style: 'grid-template-columns:1fr 1fr auto;align-items:end' },
        field('Art', kind), field('Bezeichnung', label),
        h('button', { style: 'margin-bottom:12px', onclick: () => {
          if (!label.value.trim()) return;
          it.aids.push({ kind: kind.value as Aid['kind'], label: label.value.trim() }); label.value = ''; drawAids();
        } }, icon('plus'))),
      err,
      h('div', { class: 'actions' },
        h('button', { class: 'primary', onclick: async () => {
          const { w, d, h: hh } = it.inner;
          if (!it.name.trim() || !(w > 0 && d > 0 && hh > 0) || !(it.maxWeightG > 0)) { err.textContent = 'Name, Innenmaße und Gewichtslimit müssen gesetzt sein'; return; }
          await saveSuitcase(it); mountSuitcase(root);
        } }, 'Speichern'),
        h('button', { onclick: () => mountSuitcase(root) }, 'Abbrechen'),
        isNew ? '' : h('button', { class: 'danger', onclick: async () => { await deleteSuitcase(it.id); mountSuitcase(root); } }, 'Löschen')),
    );
  }
  void refresh();
}
