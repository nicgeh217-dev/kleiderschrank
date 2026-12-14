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
  return h('input', { type: 'number', value: String(value), step: String(step), min: '0',
    oninput: (e: Event) => onChange(Number((e.target as HTMLInputElement).value)) });
}
