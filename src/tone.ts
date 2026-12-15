export type Tone = 'dark' | 'light';

/** Alpha-gewichtete mittlere Helligkeit (0-1) der sichtbaren Pixel; -1 wenn nichts sichtbar ist. */
export function meanLuminance(rgba: Uint8ClampedArray): number {
  let sum = 0, n = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 16) continue;
    sum += (0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]) / 255;
    n++;
  }
  return n ? sum / n : -1;
}

/** Tone des Kleidungsstücks: dunkle Teile bekommen einen hellen Hintergrund und umgekehrt. */
export const toneFor = (lum: number): Tone | undefined => (lum < 0 ? undefined : lum < 0.45 ? 'dark' : 'light');

export async function toneOf(img: Blob): Promise<Tone | undefined> {
  const bmp = await createImageBitmap(img);
  const c = document.createElement('canvas'); c.width = 48; c.height = 48;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bmp, 0, 0, 48, 48); bmp.close();
  return toneFor(meanLuminance(ctx.getImageData(0, 0, 48, 48).data));
}
