import assert from 'node:assert/strict';
import { embed, extract } from 'bwm';
import { carrierPath, save } from './support.js';

const text = 'bwm · 演示';
const settings = { password: 'example-passphrase' };
const { image, wmShape } = await embed(carrierPath(), text, settings);
await save('text-watermarked.png', image);

const recovered = await extract(image, { ...settings, wmShape });
assert.equal(recovered, text);
console.log(recovered);
