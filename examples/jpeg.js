import { embed, extract } from 'bwm';
import sharp from 'sharp';
import { carrierPath, save } from './support.js';

const carrier = carrierPath();
const text = 'bwm-2026';
const bytes = Buffer.from(text);
const expected = Array.from({ length: 8 * bytes.length }, (_, index) =>
  Boolean((bytes[index >>> 3] >>> (7 - (index % 8))) & 1));
const { image, wmShape } = await embed(carrier, text);
const originalPixels = await sharp(carrier).toColourspace('srgb').removeAlpha().raw().toBuffer();
const markedPixels = await sharp(image).removeAlpha().raw().toBuffer();
const meanSquaredError = originalPixels.reduce(
  (sum, pixel, index) => sum + (pixel - markedPixels[index]) ** 2, 0,
) / originalPixels.length;
console.log('Embedding PSNR (dB)', (10 * Math.log10(255 ** 2 / meanSquaredError)).toFixed(2));
const rows = [];

for (const quality of [95, 85, 70, 50, 35, 20, 10]) {
  const jpeg = await sharp(image).jpeg({ quality }).toBuffer();
  await save(`jpeg-q${quality}.jpg`, jpeg);
  const recovered = await extract(jpeg, { wmShape, mode: 'bits' });
  const errors = recovered.reduce((total, bit, index) => total + Number(bit !== expected[index]), 0);
  rows.push({ quality, errors, totalBits: wmShape, recoveredExactly: errors === 0 });
}
console.table(rows);
