type Child = Node | string | null | undefined | false;
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, props: Record<string, unknown> = {}, ...kids: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (v !== undefined && v !== null && v !== false) (el as unknown as Record<string, unknown>)[k] = v;
  }
  for (const c of kids) if (c) el.append(c);
  return el;
}
export const imgUrl = (b: Blob) => URL.createObjectURL(b);
export function numInput(value: number, onChange: (n: number) => void, step = 1) {
  return h('input', { type: 'number', value: String(value), step: String(step), min: '0', inputMode: 'decimal',
    oninput: (e: Event) => onChange(Number((e.target as HTMLInputElement).value)) });
}
export const field = (label: string, control: HTMLElement) => h('label', { class: 'field' }, h('span', {}, label), control);

const nf = new Intl.NumberFormat('de-DE');
export const fmtNum = (n: number) => nf.format(Math.round(n));
export const fmtG = (g: number) => `${fmtNum(g)} g`;
export const fmtDims = (d: { w: number; d: number; h: number }) => `${d.w} × ${d.d} × ${d.h} cm`;

// lucide icons, 24 viewBox, stroke 1.5
const ICONS = {
  shirt: '<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>',
  luggage: '<path d="M6 20a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2"/><path d="M8 18V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v14"/><path d="M10 20v2"/><path d="M14 20v2"/>',
  list: '<path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/><path d="M13 6h8"/><path d="M13 12h8"/><path d="M13 18h8"/>',
  sliders: '<path d="M21 4h-7"/><path d="M10 4H3"/><path d="M21 12h-9"/><path d="M8 12H3"/><path d="M21 20h-5"/><path d="M12 20H3"/><path d="M14 2v4"/><path d="M8 10v4"/><path d="M16 18v4"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  camera: '<path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3z"/><circle cx="12" cy="13" r="3"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  package: '<path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
} as const;
export function icon(name: keyof typeof ICONS, size = 18): SVGSVGElement {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', String(size)); s.setAttribute('height', String(size));
  s.setAttribute('fill', 'none'); s.setAttribute('stroke-width', '1.5');
  s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round'); s.setAttribute('aria-hidden', 'true');
  s.innerHTML = ICONS[name];
  return s;
}

/** Freisteller oder, bei Teilen ohne Foto, ein ruhiges Platzhalter-Icon */
export const itemImg = (i: { cutout?: Blob; name: string }, size = 40): Node =>
  i.cutout ? h('img', { src: imgUrl(i.cutout), alt: i.name }) : icon('package', size);

/** Dunkle Kleidung liegt auf hellem Grund, helle auf dunklem */
export const toneClass = (i: { tone?: string }) => (i.tone === 'dark' ? ' g-dark' : i.tone === 'light' ? ' g-light' : '');
