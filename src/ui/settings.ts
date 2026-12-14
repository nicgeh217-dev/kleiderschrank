import { getSettings, setSettings } from '../gemini';
import { h } from './dom';

export function mountSettings(root: HTMLElement): void {
  const s = getSettings();
  const key = h('input', { type: 'password', value: s.apiKey, placeholder: 'Gemini API-Key' });
  const model = h('input', { type: 'text', value: s.model });
  const msg = h('p', { class: 'hint' });
  root.replaceChildren(
    h('h2', {}, 'Einstellungen'),
    h('label', {}, 'Gemini API-Key', key),
    h('label', {}, 'Modell', model),
    h('button', { onclick: () => { setSettings({ apiKey: key.value, model: model.value }); msg.textContent = 'Gespeichert (nur auf diesem Gerät).'; } }, 'Speichern'),
    msg,
  );
}
