import { describe, it, expect } from 'vitest';
import { meanLuminance, toneFor } from '../src/tone';

const px = (...p: [number, number, number, number][]) => new Uint8ClampedArray(p.flat());
describe('tone', () => {
  it('black garment is dark, white garment is light', () => {
    expect(toneFor(meanLuminance(px([0, 0, 0, 255], [10, 10, 10, 255])))).toBe('dark');
    expect(toneFor(meanLuminance(px([250, 250, 250, 255])))).toBe('light');
  });
  it('ignores transparent pixels', () => {
    const lum = meanLuminance(px([0, 0, 0, 255], [255, 255, 255, 0], [255, 255, 255, 0]));
    expect(lum).toBeLessThan(0.05);
  });
  it('returns undefined tone for a fully transparent image', () => {
    expect(toneFor(meanLuminance(px([0, 0, 0, 0])))).toBeUndefined();
  });
});
