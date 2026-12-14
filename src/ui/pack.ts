import { listItems, listSuitcases } from '../db';
import { checkFit } from '../fit';
import { FOLD_TECHNIQUES } from '../folds';
import { planPacking } from '../gemini';
import { h, imgUrl } from './dom';

export async function mountPack(root: HTMLElement): Promise<void> {
  const [items, cases] = await Promise.all([listItems(), listSuitcases()]);
  if (!cases.length || !items.length) {
    root.replaceChildren(h('h2', {}, 'Packen'), h('p', { class: 'hint' }, 'Lege zuerst mindestens einen Koffer und ein Teil im Schrank an.'));
    return;
  }
  let caseId = cases[0].id;
  const picked = new Set<string>();
  const result = h('div', {});
  const planBox = h('div', {});
  const btn = h('button', { disabled: true, onclick: makePlan }, 'Packplan erstellen');

  const sel = h('select', { onchange: (e: Event) => { caseId = (e.target as HTMLSelectElement).value; check(); } },
    ...cases.map(c => h('option', { value: c.id }, c.name)));
  const tiles = h('div', { class: 'grid' }, ...items.map(i => {
    const cb = h('input', { type: 'checkbox', onchange: () => { cb.checked ? picked.add(i.id) : picked.delete(i.id); check(); } });
    return h('figure', {}, h('img', { src: imgUrl(i.cutout), alt: i.name }), h('figcaption', {}, cb, ' ' + i.name));
  }));
  root.replaceChildren(h('h2', {}, 'Packen'), h('label', {}, 'Koffer', sel), tiles, result, btn, planBox);

  function current() {
    const sc = cases.find(c => c.id === caseId)!;
    const sel = items.filter(i => picked.has(i.id));
    return { sc, sel, fit: checkFit(sel, sc) };
  }
  function check() {
    planBox.replaceChildren();
    const { sel, fit } = current();
    btn.disabled = !(sel.length && fit.fits);
    result.className = fit.fits ? 'ok' : 'bad';
    result.replaceChildren(
      h('p', {}, `Volumen: ${Math.round(fit.volumeUsedCm3)} / ${Math.round(fit.volumeAvailableCm3)} cm³`),
      h('p', {}, `Gewicht: ${fit.weightG} / ${fit.weightLimitG} g (inkl. Koffer)`),
      ...fit.problems.map(p => h('p', { class: 'error' }, p.message)),
      sel.length ? (fit.fits ? h('p', {}, 'Passt.') : h('p', {}, 'Passt so nicht – nimm etwas heraus.')) : h('p', { class: 'hint' }, 'Wähle Teile aus.'));
  }
  async function makePlan() {
    const { sc, sel, fit } = current();
    if (!fit.fits) return; // Anti-Ziel: nie planen, wenn der Check scheitert
    planBox.replaceChildren(h('p', { class: 'hint' }, 'Plan wird erstellt …'));
    try {
      const plan = await planPacking(sel, sc);
      const byId = new Map(sel.map(i => [i.id, i]));
      planBox.replaceChildren(h('p', {}, plan.summary), ...plan.steps.map(s => {
        const t = FOLD_TECHNIQUES.find(x => x.id === s.technique)!;
        return h('div', { class: 'step' },
          h('strong', {}, `${s.order}. ${t.name}`), ' – ' + s.placement,
          h('div', { class: 'grid' }, ...s.itemIds.map(id => h('figure', {}, h('img', { src: imgUrl(byId.get(id)!.cutout) }), h('figcaption', {}, byId.get(id)!.name)))),
          h('p', { class: 'hint' }, t.description + (s.note ? ' ' + s.note : '')));
      }));
    } catch (e) {
      planBox.replaceChildren(h('p', { class: 'error' }, (e as Error).message));
    }
  }
  check();
}
