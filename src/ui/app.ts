import { h, icon } from './dom';
import { mountCloset } from './closet';
import { mountSuitcase } from './suitcase';
import { mountPack } from './pack';
import { mountSettings } from './settings';

export function mountApp(root: HTMLElement): void {
  let content = h('main', {});
  const tabs = [
    { label: 'Schrank', icon: 'shirt', mount: mountCloset },
    { label: 'Koffer', icon: 'luggage', mount: mountSuitcase },
    { label: 'Packen', icon: 'list', mount: mountPack },
    { label: 'Einstellungen', icon: 'sliders', mount: mountSettings },
  ] as const;
  const buttons = tabs.map((t, i) => h('button', { class: 'tab', onclick: () => select(i) }, icon(t.icon, 22), t.label));
  function select(i: number) {
    buttons.forEach((b, j) => b.classList.toggle('active', i === j));
    const fresh = content.cloneNode(false) as HTMLElement; // restart entrance animation
    content.replaceWith(fresh); void tabs[i].mount(fresh); content = fresh;
  }
  root.replaceChildren(h('nav', {}, h('div', { class: 'inner' }, ...buttons)), content);
  select(0);
}
