import { embed, extract } from 'bwm';
import sharp from 'sharp';
import { carrierPath, save } from './support.js';

const rows = [];
for (const text of ['bwm-2026', 'bwm-2026!']) {
  const { image, wmShape } = await embed(carrierPath(), text);
  const { width, height } = await sharp(image).metadata();
  const removed = Math.floor(width / 4);
  const cropped = await sharp(image)
    .extract({ left: 0, top: 0, width: width - removed, height })
    .png()
    .toBuffer();
  const aligned = await sharp(cropped)
    .extend({ top: 0, left: 0, bottom: 0, right: removed, background: '#fff' })
    .png()
    .toBuffer();

  await save(`crop-right-${wmShape}.png`, cropped);
  await save(`crop-right-aligned-${wmShape}.png`, aligned);
  rows.push({
    payloadBits: wmShape,
    directCrop: await extract(cropped, { wmShape }) === text,
    restoredCanvas: await extract(aligned, { wmShape }) === text,
  });
}
console.table(rows);
