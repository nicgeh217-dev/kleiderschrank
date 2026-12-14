import { listItems, listSuitcases } from '../db';
import { checkFit } from '../fit';
import { FOLD_TECHNIQUES } from '../folds';
import { planPacking } from '../gemini';
import { fmtDims, fmtG, fmtNum, h, imgUrl } from './dom';

function gauge(label: string, used: number, max: number, unit: string) {
  const pct = max > 0 ? used / max : 0;
  const bar = h('div', { class: 'bar' + (pct > 1 ? ' over' : '') }, h('i', { style: `width:${Math.min(100, pct * 100)}%` }));
  return h('div', {}, h('div', { class: 'top' }, h('span', { class: 'label' }, label),
    h('span', { class: 'mono' }, `${fmtNum(used)} / ${fmtNum(max)} ${unit}`)), bar);
}

export async function mountPack(root: HTMLElement): Promise<void> {
  const [items, cases] = await Promise.all([listItems(), listSuitcases()]);
  if (!cases.length || !items.length) {
    root.replaceChildren(h('h2', {}, 'Packen'),
      h('div', { class: 'empty' }, 'Lege zuerst einen Koffer und mindestens ein Teil im Schrank an'));
    return;
  }
  let caseId = cases[0].id;
  const picked = new Set<string>();
  const result = h('div', {});
  const planBox = h('div', {});
  const btn = h('button', { class: 'primary', disabled: true, onclick: makePlan }, 'Packplan erstellen');

  const sel = h('select', { onchange: (e: Event) => { caseId = (e.target as HTMLSelectElement).value; check(); } },
    ...cases.map(c => h('option', { value: c.id }, c.name)));
  const tiles = h('div', { class: 'grid' }, ...items.map(i => {
    const t = h('figure', { class: 'tile', 'aria-pressed': 'false', onclick: () => {
      picked.has(i.id) ? picked.delete(i.id) : picked.add(i.id);
      t.classList.toggle('on', picked.has(i.id)); t.setAttribute('aria-pressed', String(picked.has(i.id)));
      check();
    } }, h('div', { class: 'thumb' }, h('img', { src: imgUrl(i.cutout), alt: '' })),
      h('div', { class: 'name' }, i.name), h('div', { class: 'mono' }, fmtDims(i.foldedDims)), h('div', { class: 'mono' }, fmtG(i.weightG)));
    return t;
  }));
  root.replaceChildren(h('h2', {}, 'Packen'),
    h('p', { class: 'sub' }, 'Wähle Koffer und Teile, dann siehst du sofort, ob es passt'),
    h('label', { class: 'field' }, h('span', {}, 'Koffer'), sel), tiles, result, h('div', { class: 'actions' }, btn), planBox);

  function current() {
    const sc = cases.find(c => c.id === caseId)!;
    const sel = items.filter(i => picked.has(i.id));
    return { sc, sel, fit: checkFit(sel, sc) };
  }
  function check() {
    planBox.replaceChildren();
    const { sel, fit } = current();
    btn.disabled = !(sel.length && fit.fits);
    if (!sel.length) { result.replaceChildren(h('p', { class: 'hint' }, 'Noch keine Teile gewählt')); return; }
    result.replaceChildren(
      h('div', { class: 'gauge' }, gauge('Volumen', fit.volumeUsedCm3, fit.volumeAvailableCm3, 'cm³'),
        gauge('Gewicht inkl. Koffer', fit.weightG, fit.weightLimitG, 'g')),
      h('p', { class: 'verdict ' + (fit.fits ? 'ok' : 'bad') }, fit.fits ? 'Passt' : 'Passt so nicht'),
      h('div', { class: 'problems' }, ...fit.problems.map(p => h('p', {}, p.message))));
  }
  async function makePlan() {
    const { sc, sel, fit } = current();
    if (!fit.fits) return; // nie planen, wenn der Check scheitert
    planBox.replaceChildren(h('p', { class: 'hint' }, 'Plan wird erstellt …'));
    try {
      const plan = await planPacking(sel, sc);
      const byId = new Map(sel.map(i => [i.id, i]));
      planBox.replaceChildren(h('h3', {}, 'Packplan'), h('p', { class: 'sub' }, plan.summary), ...plan.steps.map(s => {
        const t = FOLD_TECHNIQUES.find(x => x.id === s.technique)!;
        return h('div', { class: 'step' }, h('div', { class: 'n' }, String(s.order)),
          h('div', {}, h('div', { class: 'tech' }, t.name), h('div', { class: 'mono' }, s.placement),
            h('div', { class: 'thumbs' }, ...s.itemIds.map(id => h('div', { class: 'thumb', title: byId.get(id)!.name }, h('img', { src: imgUrl(byId.get(id)!.cutout), alt: byId.get(id)!.name })))),
            h('p', { class: 'hint' }, t.description + (s.note ? ' ' + s.note : ''))));
      }));
    } catch (e) {
      planBox.replaceChildren(h('p', { class: 'error' }, (e as Error).message));
    }
  }
  check();
}
