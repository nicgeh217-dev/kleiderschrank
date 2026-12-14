import { deleteSuitcase, listSuitcases, newId, saveSuitcase } from '../db';
import { downscale } from '../image';
import { h, imgUrl, numInput } from './dom';
import type { Aid, Suitcase } from '../types';

const AIDS: [Aid['kind'], string][] = [['vacuum_bag', 'Vakuumbeutel'], ['toiletry_bag', 'Kulturtasche'],
  ['packing_cube', 'Packwürfel'], ['other', 'Sonstiges']];

export function mountSuitcase(root: HTMLElement): void {
  const list = h('div', {});
  root.replaceChildren(h('h2', {}, 'Koffer'),
    h('button', { onclick: () => edit({ id: newId(), name: '', inner: { w: 0, d: 0, h: 0 }, maxWeightG: 0, emptyWeightG: 0, photos: [], aids: [] }, true) }, 'Koffer hinzufügen'),
    list);

  async function refresh() {
    const all = await listSuitcases();
    list.replaceChildren(...(all.length ? all.map(s => h('p', { class: 'row', onclick: () => edit(s) },
      `${s.name} – ${s.inner.w}×${s.inner.d}×${s.inner.h} cm, ${s.maxWeightG} g`)) : [h('p', { class: 'hint' }, 'Noch kein Koffer.')]));
  }

  function edit(s: Suitcase, isNew = false) {
    const it: Suitcase = { ...s, inner: { ...s.inner }, photos: [...s.photos], aids: [...s.aids] };
    const err = h('p', { class: 'error' });
    const photos = h('div', { class: 'grid' });
    const aids = h('div', {});
    const drawPhotos = () => photos.replaceChildren(...it.photos.map((p, idx) =>
      h('figure', { onclick: () => { it.photos.splice(idx, 1); drawPhotos(); } }, h('img', { src: imgUrl(p) }), h('figcaption', {}, 'entfernen'))));
    const drawAids = () => aids.replaceChildren(...it.aids.map((a, idx) =>
      h('p', { class: 'row', onclick: () => { it.aids.splice(idx, 1); drawAids(); } }, `${a.label} (${a.kind}) – entfernen`)));
    drawPhotos(); drawAids();
    const photoIn = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async () => {
      const f = photoIn.files?.[0]; photoIn.value = '';
      if (!f) return;
      if (it.photos.length >= 2) { err.textContent = 'Maximal 2 Fotos.'; return; }
      it.photos.push(await downscale(f, 1280)); drawPhotos();
    } });
    const kind = h('select', {}, ...AIDS.map(([v, l]) => h('option', { value: v }, l)));
    const label = h('input', { type: 'text', placeholder: 'Bezeichnung' });
    root.replaceChildren(
      h('h2', {}, isNew ? 'Neuer Koffer' : 'Koffer bearbeiten'),
      h('label', {}, 'Name', h('input', { type: 'text', value: it.name, oninput: (e: Event) => (it.name = (e.target as HTMLInputElement).value) })),
      h('label', {}, 'Innenmaß Breite (cm)', numInput(it.inner.w, n => (it.inner.w = n))),
      h('label', {}, 'Tiefe', numInput(it.inner.d, n => (it.inner.d = n))),
      h('label', {}, 'Höhe', numInput(it.inner.h, n => (it.inner.h = n))),
      h('label', {}, 'Gewichtslimit gesamt (g)', numInput(it.maxWeightG, n => (it.maxWeightG = n))),
      h('label', {}, 'Leergewicht Koffer (g)', numInput(it.emptyWeightG, n => (it.emptyWeightG = n))),
      h('h3', {}, 'Fotos vom offenen Koffer (max. 2)'), photos,
      h('button', { class: 'secondary', onclick: () => photoIn.click() }, 'Foto hinzufügen'), photoIn,
      h('h3', {}, 'Hilfsmittel'), aids, kind, label,
      h('button', { class: 'secondary', onclick: () => {
        if (!label.value.trim()) return;
        it.aids.push({ kind: kind.value as Aid['kind'], label: label.value.trim() }); label.value = ''; drawAids();
      } }, 'Hilfsmittel hinzufügen'),
      err,
      h('button', { onclick: async () => {
        const { w, d, h: hh } = it.inner;
        if (!it.name.trim() || !(w > 0 && d > 0 && hh > 0) || !(it.maxWeightG > 0)) { err.textContent = 'Name, Innenmaße und Gewichtslimit müssen gesetzt (> 0) sein.'; return; }
        await saveSuitcase(it); mountSuitcase(root);
      } }, 'Speichern'),
      h('button', { class: 'secondary', onclick: () => mountSuitcase(root) }, 'Abbrechen'),
      isNew ? '' : h('button', { class: 'danger', onclick: async () => { await deleteSuitcase(it.id); mountSuitcase(root); } }, 'Löschen'),
    );
  }
  void refresh();
}
