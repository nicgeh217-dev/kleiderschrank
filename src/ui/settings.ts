import { getSettings, setSettings } from '../gemini';
import { exportBackup, importBackup } from '../backup';
import { field, h, icon } from './dom';

export function mountSettings(root: HTMLElement): void {
  const s = getSettings();
  const key = h('input', { type: 'password', value: s.apiKey, placeholder: 'Gemini API-Key', autocomplete: 'off' });
  const model = h('input', { type: 'text', value: s.model });
  const imgModel = h('input', { type: 'text', value: s.imageModel ?? '' });
  const msg = h('p', { class: 'hint' });
  const bmsg = h('p', { class: 'hint' });
  const pick = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const f = pick.files?.[0]; pick.value = '';
    if (!f) return;
    try { const r = await importBackup(f); bmsg.className = 'hint'; bmsg.textContent = `Importiert: ${r.items} Teile, ${r.suitcases} Koffer, ${r.packlists} Listen`; }
    catch (e) { bmsg.className = 'error'; bmsg.textContent = (e as Error).message; }
  } });
  root.replaceChildren(
    h('h2', {}, 'Einstellungen'),
    h('p', { class: 'sub' }, 'Dein Key und deine Daten bleiben auf diesem Gerät'),
    field('Gemini API-Key', key), field('Modell (Text und Erkennung)', model), field('Bildmodell (Studio-Bild)', imgModel),
    h('button', { class: 'primary', onclick: () => { setSettings({ apiKey: key.value, model: model.value, imageModel: imgModel.value }); msg.textContent = 'Gespeichert'; } }, 'Speichern'),
    msg,
    h('h3', {}, 'Backup'),
    h('p', { class: 'hint' }, 'Sichert Teile, Koffer, Listen und Fotos als Datei, ohne API-Key. Beim Import werden gleiche Einträge überschrieben, alles andere bleibt.'),
    h('div', { class: 'actions' },
      h('button', { onclick: async () => {
        const url = URL.createObjectURL(await exportBackup());
        const a = h('a', { href: url, download: `kleiderschrank-backup-${new Date().toISOString().slice(0, 10)}.json` });
        document.body.append(a); a.click(); a.remove(); URL.revokeObjectURL(url);
        bmsg.className = 'hint'; bmsg.textContent = 'Backup liegt in deinen Downloads';
      } }, icon('download'), 'Exportieren'),
      h('button', { onclick: () => pick.click() }, icon('upload'), 'Importieren')),
    pick, bmsg,
  );
}
