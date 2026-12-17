import { embed, extract } from 'bwm';
import sharp from 'sharp';
import { carrierPath, save } from './support.js';

const size = 16;
const pixels = Buffer.alloc(size * size);
for (let row = 0; row < size; row++) {
  for (let column = 0; column < size; column++) {
    const stroke = Math.abs(row - column) < 2 || Math.abs(row + column - size + 1) < 2;
    pixels[row * size + column] = stroke ? 255 : 0;
  }
}
const generatedLogo = await sharp(pixels, {
  raw: { width: size, height: size, channels: 1 },
}).png().toBuffer();
const logo = process.argv[3] ?? generatedLogo;
const settings = { mode: 'image' };
const { image, wmShape } = await embed(carrierPath(), logo, settings);
const recovered = await extract(image, { ...settings, wmShape });

await save('logo-watermarked.png', image);
await save('logo-extracted.png', recovered);
console.log('Recovered logo dimensions [height, width]', wmShape);
