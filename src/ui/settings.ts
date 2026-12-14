import { getSettings, setSettings } from '../gemini';
import { h } from './dom';
import { exportBackup, importBackup } from '../backup';

export function mountSettings(root: HTMLElement): void {
  const s = getSettings();
  const key = h('input', { type: 'password', value: s.apiKey, placeholder: 'Gemini API-Key' });
  const model = h('input', { type: 'text', value: s.model });
  const msg = h('p', { class: 'hint' });
  const bmsg = h('p', { class: 'hint' });
  const pick = h('input', { type: 'file', accept: '.json,application/json', hidden: true, onchange: async () => {
    const f = pick.files?.[0]; pick.value = '';
    if (!f) return;
    try { const r = await importBackup(f); bmsg.className = 'hint'; bmsg.textContent = `Importiert: ${r.items} Teile, ${r.suitcases} Koffer.`; }
    catch (e) { bmsg.className = 'error'; bmsg.textContent = (e as Error).message; }
  } });
  root.replaceChildren(
    h('h2', {}, 'Einstellungen'),
    h('label', {}, 'Gemini API-Key', key),
    h('label', {}, 'Modell', model),
    h('button', { onclick: () => { setSettings({ apiKey: key.value, model: model.value }); msg.textContent = 'Gespeichert (nur auf diesem Gerät).'; } }, 'Speichern'),
    msg,
    h('h3', {}, 'Backup'),
    h('p', { class: 'hint' }, 'Sichert Teile, Koffer und Fotos als Datei (ohne API-Key). Beim Import werden gleiche Einträge überschrieben, alles andere bleibt.'),
    h('button', { onclick: async () => {
      const url = URL.createObjectURL(await exportBackup());
      const a = h('a', { href: url, download: `kleiderschrank-backup-${new Date().toISOString().slice(0, 10)}.json` });
      document.body.append(a); a.click(); a.remove(); URL.revokeObjectURL(url);
      bmsg.textContent = 'Backup erstellt – Datei liegt in deinen Downloads.';
    } }, 'Backup exportieren'),
    h('button', { class: 'secondary', onclick: () => pick.click() }, 'Backup importieren'),
    pick, bmsg,
  );
}
