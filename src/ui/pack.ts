import { deleteList, listItems, listLists, listSuitcases, newId, saveList } from '../db';
import { checkFit } from '../fit';
import { FOLD_TECHNIQUES } from '../folds';
import { planPacking, suggestItems } from '../gemini';
import { distribute } from '../distribute';
import { wearSuggestion } from '../wear';
import type { PackPlan } from '../plan';
import type { PackList } from '../types';
import { field, fmtDims, fmtG, fmtNum, h, itemImg, toneClass } from './dom';

function gauge(label: string, used: number, max: number, unit: string) {
  const pct = max > 0 ? used / max : 0;
  const bar = h('div', { class: 'bar' + (pct > 1 ? ' over' : '') }, h('i', { style: `width:${Math.min(100, pct * 100)}%` }));
  return h('div', {}, h('div', { class: 'top' }, h('span', { class: 'label' }, label),
    h('span', { class: 'mono' }, `${fmtNum(used)} / ${fmtNum(max)} ${unit}`)), bar);
}

export async function mountPack(root: HTMLElement): Promise<void> {
  const [items, cases] = await Promise.all([listItems(), listSuitcases()]);
  let lists = await listLists();
  if (!cases.length || !items.length) {
    root.replaceChildren(h('h2', {}, 'Packen'),
      h('div', { class: 'empty' }, 'Lege zuerst einen Koffer und mindestens ein Teil im Schrank an'));
    return;
  }
  let caseId = cases[0].id;
  const picked = new Set<string>();
  let current: PackList | null = null;
  let plan: PackPlan | null = null;
  let checked: number[] = [];
  const result = h('div', {});
  const distBox = h('div', {});
  const dest = h('input', { type: 'text', placeholder: 'z. B. Lissabon im Mai' });
  const days = h('input', { type: 'number', value: '5', min: '1' });
  const notes = h('input', { type: 'text', placeholder: 'z. B. Geschäftstermin, Wandern (optional)' });
  const laundry = h('input', { type: 'checkbox' });
  const tripMsg = h('p', { class: 'hint' });
  const suggest = h('button', { onclick: async () => {
    suggest.disabled = true; tripMsg.className = 'hint'; tripMsg.textContent = 'Vorschlag wird erstellt …';
    try {
      const r = await suggestItems(items, { destination: dest.value, days: Number(days.value) || 1, notes: notes.value, laundry: laundry.checked });
      picked.clear(); r.itemIds.forEach(id => picked.add(id));
      paintTiles(); invalidate(); check(); tripMsg.textContent = r.reason;
    } catch (e) { tripMsg.className = 'error'; tripMsg.textContent = (e as Error).message; }
    suggest.disabled = false;
  } }, 'Teile vorschlagen');
  const planBox = h('div', {});
  const chips = h('div', { class: 'chips' });
  const nameIn = h('input', { type: 'text', placeholder: 'z. B. Wochenende Berlin' });
  const listMsg = h('p', { class: 'hint' });
  const btn = h('button', { class: 'primary', disabled: true, onclick: makePlan }, 'Packplan erstellen');
  const delBtn = h('button', { class: 'danger', hidden: true, onclick: removeList }, 'Liste löschen');

  const sel_ = h('select', { onchange: (e: Event) => { caseId = (e.target as HTMLSelectElement).value; invalidate(); check(); } },
    ...cases.map(c => h('option', { value: c.id }, c.name)));
  const tileEls = new Map<string, HTMLElement>();
  const tiles = h('div', { class: 'grid' }, ...items.map(i => {
    const t = h('figure', { class: 'tile', 'aria-pressed': 'false', onclick: () => {
      picked.has(i.id) ? picked.delete(i.id) : picked.add(i.id);
      paintTiles(); invalidate(); check();
    } }, h('div', { class: 'thumb' + toneClass(i) }, itemImg(i)),
      h('div', { class: 'name' }, i.name), h('div', { class: 'mono' }, fmtDims(i.foldedDims)), h('div', { class: 'mono' }, fmtG(i.weightG)));
    tileEls.set(i.id, t);
    return t;
  }));
  root.replaceChildren(h('h2', {}, 'Packen'),
    h('p', { class: 'sub' }, 'Wähle Koffer und Teile, dann siehst du sofort, ob es passt'),
    h('h3', {}, 'Reise'),
    h('div', { class: 'row3', style: 'grid-template-columns:2fr 1fr' }, field('Ziel und Zeit', dest), field('Tage', days)),
    field('Hinweise', notes), h('label', { class: 'check' }, laundry, 'Unterwegs waschen (plant nur ca. 6 Tage)'), suggest, tripMsg,
    h('h3', {}, 'Gespeicherte Listen'), chips,
    field('Koffer', sel_), tiles, result, distBox,
    h('div', { class: 'actions' }, btn), planBox,
    h('h3', {}, 'Als Liste speichern'), field('Name', nameIn),
    h('div', { class: 'actions', style: 'margin-top:0' }, h('button', { onclick: saveCurrent }, 'Speichern'), delBtn), listMsg);

  function paintTiles() {
    for (const [id, el] of tileEls) { el.classList.toggle('on', picked.has(id)); el.setAttribute('aria-pressed', String(picked.has(id))); }
  }
  function paintChips() {
    chips.replaceChildren(...(lists.length ? lists.map(l => h('button', { class: 'chip' + (current?.id === l.id ? ' active' : ''), onclick: () => loadList(l) }, l.name))
      : [h('p', { class: 'hint' }, 'Noch keine Liste gespeichert')]));
    delBtn.hidden = !current;
  }
  /** Auswahl oder Koffer geändert: der bisherige Plan passt nicht mehr. */
  function invalidate() { plan = null; checked = []; planBox.replaceChildren(); }
  function loadList(l: PackList) {
    current = l; nameIn.value = l.name;
    if (cases.some(c => c.id === l.suitcaseId)) { caseId = l.suitcaseId; sel_.value = caseId; }
    picked.clear(); for (const id of l.itemIds) if (tileEls.has(id)) picked.add(id);
    plan = l.plan ?? null; checked = [...l.checked];
    paintTiles(); paintChips(); check(); if (plan) renderPlan();
    listMsg.textContent = l.itemIds.length > picked.size ? 'Einige Teile der Liste gibt es nicht mehr im Schrank' : '';
  }
  async function saveCurrent() {
    const name = nameIn.value.trim();
    if (!name) { listMsg.className = 'error'; listMsg.textContent = 'Bitte einen Namen eingeben'; return; }
    if (!picked.size) { listMsg.className = 'error'; listMsg.textContent = 'Wähle zuerst Teile aus'; return; }
    const l: PackList = { id: current?.id ?? newId(), name, suitcaseId: caseId, itemIds: [...picked], plan: plan ?? undefined, checked, updatedAt: Date.now() };
    await saveList(l); current = l; lists = await listLists();
    listMsg.className = 'hint'; listMsg.textContent = 'Liste gespeichert'; paintChips();
  }
  async function removeList() {
    if (!current) return;
    await deleteList(current.id); current = null; lists = await listLists(); nameIn.value = '';
    listMsg.className = 'hint'; listMsg.textContent = 'Liste gelöscht'; paintChips();
  }
  async function persist() {
    if (current) { current = { ...current, plan: plan ?? undefined, checked, updatedAt: Date.now() }; await saveList(current); lists = await listLists(); }
  }

  function currentFit() {
    const sc = cases.find(c => c.id === caseId)!;
    const sel = items.filter(i => picked.has(i.id));
    return { sc, sel, fit: checkFit(sel, sc) };
  }
  function check() {
    distBox.replaceChildren();
    const { sel, fit } = currentFit();
    btn.disabled = !(sel.length && fit.fits);
    if (!sel.length) { result.replaceChildren(h('p', { class: 'hint' }, 'Noch keine Teile gewählt')); return; }
    result.replaceChildren(
      h('div', { class: 'gauge' }, gauge('Volumen', fit.volumeUsedCm3, fit.volumeAvailableCm3, 'cm³'),
        gauge('Gewicht inkl. Koffer', fit.weightG, fit.weightLimitG, 'g')),
      h('p', { class: 'verdict ' + (fit.fits ? 'ok' : 'bad') }, fit.fits ? 'Passt' : 'Passt so nicht'),
      h('div', { class: 'problems' }, ...fit.problems.map(p => h('p', {}, p.message))),
      !fit.fits ? h('div', { class: 'actions' }, h('button', { onclick: wear }, 'Am Reisetag tragen'),
        cases.length > 1 ? h('button', { onclick: spread }, 'Auf alle Koffer verteilen') : '') : '');
  }
  function wear() {
    const { sc, sel } = currentFit();
    const r = wearSuggestion(sel, sc);
    distBox.replaceChildren(h('h3', {}, 'Am Reisetag tragen'), r.worn.length
      ? h('div', { class: 'item-row' },
          h('div', {}, h('div', { style: 'font-weight:500' }, r.worn.map(i => i.name).join(', ')), h('div', { class: 'mono' }, 'Danach passt der Rest in den Koffer')),
          h('button', { onclick: () => {
            const names = r.worn.map(i => i.name).join(', ');
            r.worn.forEach(i => picked.delete(i.id)); paintTiles(); invalidate(); check();
            distBox.replaceChildren(h('p', { class: 'hint' }, `Am Körper: ${names}`));
          } }, 'Übernehmen'))
      : h('p', { class: 'hint' }, 'Kein tragbares Teil (Schuhe, Jacke, Hose, Oberteil) löst das Problem allein'));
  }
  function spread() {
    const { sel } = currentFit();
    const d = distribute(sel, cases);
    distBox.replaceChildren(h('h3', {}, 'Verteilung'),
      ...cases.map(c => { const mine = d.assignments.get(c.id)!; return h('div', { class: 'item-row' },
        h('div', {}, h('div', { style: 'font-weight:500' }, c.name), h('div', { class: 'mono' }, mine.length ? mine.map(i => i.name).join(', ') : 'leer')),
        mine.length ? h('button', { onclick: () => { caseId = c.id; sel_.value = c.id; picked.clear(); mine.forEach(i => picked.add(i.id)); paintTiles(); invalidate(); check(); } }, 'Wählen') : ''); }),
      d.unplaced.length ? h('p', { class: 'error' }, `Passt in keinen Koffer: ${d.unplaced.map(i => i.name).join(', ')}`) : '');
  }
  function renderPlan() {
    if (!plan) return;
    const byId = new Map(items.map(i => [i.id, i]));
    const done = checked.length;
    planBox.replaceChildren(h('h3', {}, `Packplan · ${done} von ${plan.steps.length} gepackt`), h('p', { class: 'sub' }, plan.summary),
      ...plan.steps.map(s => {
        const t = FOLD_TECHNIQUES.find(x => x.id === s.technique);
        const isDone = checked.includes(s.order);
        return h('div', { class: 'step' + (isDone ? ' done' : ''), onclick: async () => {
          checked = isDone ? checked.filter(n => n !== s.order) : [...checked, s.order];
          await persist(); renderPlan();
        } }, h('div', { class: 'n' }, isDone ? '✓' : String(s.order)),
          h('div', {}, h('div', { class: 'tech' }, t?.name ?? s.technique), h('div', { class: 'mono' }, s.placement),
            h('div', { class: 'thumbs' }, ...s.itemIds.filter(id => byId.has(id)).map(id => h('div', { class: 'thumb' + toneClass(byId.get(id)!), title: byId.get(id)!.name }, itemImg(byId.get(id)!, 28)))),
            h('p', { class: 'hint' }, (t?.description ?? '') + (s.note ? ' ' + s.note : ''))));
      }));
  }
  async function makePlan() {
    const { sc, sel, fit } = currentFit();
    if (!fit.fits) return; // nie planen, wenn der Check scheitert
    planBox.replaceChildren(h('p', { class: 'hint' }, 'Plan wird erstellt …'));
    try {
      plan = await planPacking(sel, sc); checked = [];
      await persist(); renderPlan();
    } catch (e) {
      planBox.replaceChildren(h('p', { class: 'error' }, (e as Error).message));
    }
  }
  paintChips(); check();
}
