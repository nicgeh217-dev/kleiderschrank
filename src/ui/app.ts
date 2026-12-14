import { h } from './dom';
import { mountCloset } from './closet';
import { mountSuitcase } from './suitcase';
import { mountPack } from './pack';
import { mountSettings } from './settings';

export function mountApp(root: HTMLElement): void {
  const content = h('main', {});
  const tabs: [string, (el: HTMLElement) => void | Promise<void>][] = [
    ['Schrank', mountCloset], ['Koffer', mountSuitcase], ['Packen', mountPack], ['Einstellungen', mountSettings],
  ];
  const nav = h('nav', {}, ...tabs.map(([label, fn]) => h('button', { class: 'tab', onclick: () => void fn(content) }, label)));
  root.replaceChildren(nav, content);
  mountCloset(content);
}
