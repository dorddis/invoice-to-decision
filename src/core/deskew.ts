/** Largest tilt we look for, in degrees. */
const MAX_TILT = 5;

/**
 * Finds how far a scanned page is tilted. When text rows are level, ink piles up in some pixel rows
 * and leaves others empty, so the straight angle is the one where row totals differ the most.
 */
export function findSkew(canvas: HTMLCanvasElement): number {
  const width = 600;
  const scale = width / canvas.width;
  const height = Math.round(canvas.height * scale);
  const small = document.createElement('canvas');
  small.width = width;
  small.height = height;
  const ctx = small.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(canvas, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);
  const ink: [number, number][] = [];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 1]! < 140) ink.push([x - width / 2, y]);

  const sharpness = (degrees: number) => {
    const slope = Math.tan((degrees * Math.PI) / 180);
    const rows = new Float64Array(height * 2);
    for (const [x, y] of ink) rows[Math.round(y + x * slope + height / 2)]! += 1;
    let score = 0;
    for (let i = 1; i < rows.length; i++) score += (rows[i]! - rows[i - 1]!) ** 2;
    return score;
  };
  const best = (from: number, to: number, step: number) => {
    let angle = 0;
    let top = -1;
    for (let a = from; a <= to + 1e-9; a += step) {
      const score = sharpness(a);
      if (score > top) [top, angle] = [score, a];
    }
    return angle;
  };
  const coarse = best(-MAX_TILT, MAX_TILT, 0.5);
  const fine = best(coarse - 0.5, coarse + 0.5, 0.1);
  return Math.abs(fine) < 0.15 ? 0 : Math.round(fine * 10) / 10;
}

export function rotated(source: HTMLCanvasElement, degrees: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((degrees * Math.PI) / 180);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return canvas;
}
