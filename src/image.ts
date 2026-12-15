export async function downscale(file: Blob, maxEdge = 1280): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxEdge / Math.max(bmp.width, bmp.height));
  if (scale === 1) { bmp.close(); return file; }
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return new Promise((res, rej) =>
    canvas.toBlob(b => (b ? res(b) : rej(new Error('Bild konnte nicht verkleinert werden.'))), 'image/jpeg', 0.9));
}

/** Schneidet eine Box (ymin, xmin, ymax, xmax; 0-1000) mit etwas Rand aus dem Foto aus. */
export async function cropBox(photo: Blob, box: [number, number, number, number], pad = 0.04): Promise<Blob> {
  const bmp = await createImageBitmap(photo);
  const [y0, x0, y1, x1] = box.map(v => Math.min(1000, Math.max(0, v)) / 1000);
  const x = Math.max(0, (x0 - pad) * bmp.width), y = Math.max(0, (y0 - pad) * bmp.height);
  const w = Math.max(8, Math.min(bmp.width - x, (x1 - x0 + 2 * pad) * bmp.width));
  const h = Math.max(8, Math.min(bmp.height - y, (y1 - y0 + 2 * pad) * bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w); canvas.height = Math.round(h);
  canvas.getContext('2d')!.drawImage(bmp, x, y, w, h, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return new Promise((res, rej) => canvas.toBlob(b => (b ? res(b) : rej(new Error('Ausschnitt fehlgeschlagen.'))), 'image/png'));
}

const toPng = (c: HTMLCanvasElement, type = 'image/png') =>
  new Promise<Blob>((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('Bild konnte nicht aufbereitet werden.'))), type, 0.92));

/** Mildert Knitter und hebt Schatten leicht an: weichgezeichnete Kopie wird nur über den sichtbaren Stoff gelegt. */
export async function polish(png: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(png);
  const mk = () => { const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; return c; };
  const soft = mk(); const sc = soft.getContext('2d')!; sc.filter = 'blur(3px)'; sc.drawImage(bmp, 0, 0);
  const mid = mk(); const m = mid.getContext('2d')!;
  m.drawImage(bmp, 0, 0); m.globalCompositeOperation = 'source-atop'; m.globalAlpha = 0.4; m.drawImage(soft, 0, 0);
  const fin = mk(); const f = fin.getContext('2d')!; f.filter = 'brightness(1.08) contrast(0.94) saturate(1.05)'; f.drawImage(mid, 0, 0);
  bmp.close();
  return toPng(fin);
}

/** Legt ein transparentes Bild auf eine Hintergrundfarbe, z. B. bevor es an die KI geht. */
export async function flatten(png: Blob, color = '#808080'): Promise<Blob> {
  const bmp = await createImageBitmap(png);
  const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
  const x = c.getContext('2d')!; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0);
  bmp.close();
  return toPng(c, 'image/jpeg');
}
