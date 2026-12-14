import { removeBackground } from '@imgly/background-removal';
import { downscale } from './image';

/** Gibt ein PNG mit transparentem Hintergrund zurück. Wirft bei Fehler; die UI nutzt dann das Originalfoto. */
export async function makeCutout(photo: Blob): Promise<Blob> {
  const small = await downscale(photo, 1280);
  return removeBackground(small);
}
