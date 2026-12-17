import assert from 'node:assert/strict';
import test from 'node:test';
import { embed, extract } from 'bwm';
import sharp from 'sharp';
import { readOptions } from '../src/options.js';

const width = 137;
const height = 129;
const rgba = Buffer.alloc(width * height * 4);
for (let y = 0; y < height; y++) {
  for (let x = 0; x < width; x++) {
    const index = (y * width + x) * 4;
    rgba[index] = 50 + ((x * 5 + y) % 150);
    rgba[index + 1] = 50 + ((x + y * 3) % 150);
    rgba[index + 2] = 50 + ((x * 2 + y * 2) % 150);
    rgba[index + 3] = (x + y) % 256;
  }
}
const carrier = await sharp(rgba, { raw: { width, height, channels: 4 } }).png().toBuffer();

test('recovers UTF-8 text and preserves dimensions and alpha on odd-sized images', async () => {
  const message = '\0你好 🌊';
  const options = { password: 'alpha-round-trip' };
  const { image, wmShape } = await embed(carrier, message, options);
  assert.equal(wmShape, Buffer.byteLength(message) * 8);
  assert.equal(await extract(image, { ...options, wmShape }), message);
  const { data, info } = await sharp(image).raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.width, width);
  assert.equal(info.height, height);
  assert.equal(info.channels, 4);
  for (let index = 3; index < data.length; index += 4) {
    assert.equal(data[index], rgba[index]);
  }
});

test('recovers Python-style text packing with the returned bit count', async () => {
  const { image, wmShape } = await embed(carrier, 'hello', { textEncoding: 'python' });
  assert.equal(wmShape, 39);
  assert.equal(await extract(image, { wmShape }), 'hello');
});

test('derives stable image and watermark seeds from one UTF-8 password', async () => {
  const message = 'bwm';
  const { image, wmShape } = await embed(carrier, message, { password: 'bwm 密语' });
  assert.equal(await extract(image, { wmShape, password: 'bwm 密语' }), message);
  const { randomImg, randomWm } = readOptions({ password: 'bwm 密语' });
  assert.deepEqual([randomImg, randomWm], [711155453, 303727065]);
});

test('uses the reference default seeds and rejects direct seed options', async () => {
  const { randomImg, randomWm } = readOptions({});
  assert.deepEqual([randomImg, randomWm], [1, 1]);
  for (const option of ['passwordImg', 'passwordWm', 'randomImg', 'randomWm']) {
    await assert.rejects(embed(carrier, 'bwm', { [option]: 0 }), /Use password/);
    await assert.rejects(extract(carrier, { wmShape: 24, [option]: 0 }), /Use password/);
  }
});

test('round-trips an image watermark as a single-channel PNG', async () => {
  const pixels = Buffer.from([0, 255, 0, 255, 0, 255]);
  const mark = await sharp(pixels, { raw: { width: 3, height: 2, channels: 1 } })
    .png().toBuffer();
  const { image, wmShape } = await embed(carrier, mark, { mode: 'image' });
  assert.deepEqual(wmShape, [2, 3]);
  const recovered = await extract(image, { mode: 'image', wmShape });
  const { data, info } = await sharp(recovered).greyscale().raw().toBuffer({ resolveWithObject: true });
  assert.equal(info.width, 3);
  assert.equal(info.height, 2);
  assert.deepEqual(Array.from(data, value => value > 127), Array.from(pixels, Boolean));
});

test('supports rectangular blocks, custom strengths, and the fast path', async () => {
  const mark = [true, false, false, true, true, false, true];
  for (const options of [
    { mode: 'bits', blockShape: [3, 5], quantizationSteps: [48, 28] },
    { mode: 'bits', blockShape: [5, 3], quantizationSteps: [48, 0], fastMode: true },
  ]) {
    const { image, wmShape } = await embed(carrier, mark, options);
    assert.deepEqual(await extract(image, { ...options, wmShape }), mark);
  }
});

test('keeps the full-width blocks readable after cropping the bottom', async () => {
  const mark = 'bwm';
  const { image, wmShape } = await embed(carrier, mark);
  const cropped = await sharp(image)
    .extract({ left: 0, top: 0, width, height: 96 })
    .png()
    .toBuffer();
  assert.equal(await extract(cropped, { wmShape }), mark);
});

test('can recover a bit payload containing only one bit value', async () => {
  for (const bit of [false, true]) {
    const mark = Array(7).fill(bit);
    const { image, wmShape } = await embed(carrier, mark, { mode: 'bits' });
    assert.deepEqual(await extract(image, { mode: 'bits', wmShape }), mark);
  }
});

test('writes a JPEG when selected', async () => {
  const mark = [1, 0, 1, 0, 0, 1];
  const options = { mode: 'bits', format: 'jpeg', jpegQuality: 100, quantizationSteps: [90, 32] };
  const { image, wmShape } = await embed(carrier, mark, options);
  assert.equal((await sharp(image).metadata()).format, 'jpeg');
  assert.deepEqual(await extract(image, { ...options, wmShape }), mark.map(Boolean));
});

test('rejects invalid parameters, empty watermarks, and payloads beyond capacity', async () => {
  await assert.rejects(embed(carrier, ''), /at least one bit/);
  await assert.rejects(embed(carrier, [2], { mode: 'bits' }), /watermark bit/);
  await assert.rejects(embed(carrier, new Uint8Array(272), { mode: 'bits' }), /272 blocks/);
  await assert.rejects(embed(carrier, 'bwm', { password: '' }), /nonempty string/);
  await assert.rejects(embed(carrier, 'bwm', { blockShape: Array(2) }), /blockShape/);
  await assert.rejects(extract(carrier), /wmShape/);
  await assert.rejects(extract(carrier, { wmShape: 0 }), /wmShape/);
  await assert.rejects(extract(carrier, { wmShape: 1, threshold: 2 }), /threshold/);
});
