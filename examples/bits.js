import assert from 'node:assert/strict';
import { embed, extract } from 'bwm';
import { carrierPath, save } from './support.js';

const bits = [true, false, true, true, false, false, true, false];
const settings = {
  mode: 'bits',
  password: 'example-passphrase',
  blockShape: [6, 4],
  quantizationSteps: [44, 24],
};
const { image, wmShape } = await embed(carrierPath(), bits, settings);
await save('bits-watermarked.png', image);

const recovered = await extract(image, { ...settings, wmShape, threshold: 0.5 });
assert.deepEqual(recovered, bits);
console.log(recovered.map(Number).join(''));
