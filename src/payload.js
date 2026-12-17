import { readImage } from './image.js';
import { RandomState } from './random.js';

export async function encodeWatermark(watermark, mode, options) {
  if (mode === 'image') {
    const { imageThreshold = 128 } = options;
    if (!Number.isInteger(imageThreshold) || imageThreshold < 0 || imageThreshold > 255) {
      throw new RangeError('imageThreshold must be an integer between 0 and 255');
    }
    const { data, info: { height, width, channels } } = await readImage(watermark);
    const bits = Uint8Array.from({ length: height * width }, (_, index) => {
      const offset = index * channels;
      const gray = Math.round(0.299 * data[offset] + 0.587 * data[offset + 1] + 0.114 * data[offset + 2]);
      return Number(gray > imageThreshold);
    });
    return { bits, wmShape: [height, width] };
  }
  if (mode === 'bits') {
    if (!Array.isArray(watermark) && !(watermark instanceof Uint8Array)) {
      throw new TypeError('A bit watermark must be an array of booleans, zeros, and ones');
    }
    const bits = Uint8Array.from(watermark, bit => {
      if (bit !== 0 && bit !== 1 && bit !== false && bit !== true) {
        throw new TypeError('Every watermark bit must be a boolean, 0, or 1');
      }
      return Number(bit);
    });
    return { bits, wmShape: bits.length };
  }

  if (typeof watermark !== 'string') {
    throw new TypeError('A text watermark must be a string');
  }
  const { textEncoding = 'utf8' } = options;
  if (textEncoding !== 'utf8' && textEncoding !== 'python') {
    throw new RangeError('textEncoding must be utf8 or python');
  }
  const bytes = Buffer.from(watermark, 'utf8');
  let bits = Uint8Array.from({ length: bytes.length * 8 }, (_, index) =>
    (bytes[index >>> 3] >>> (7 - (index % 8))) & 1);
  if (textEncoding === 'python' && bits.length > 0) {
    const firstOne = bits.indexOf(1);
    bits = bits.subarray(firstOne < 0 ? bits.length - 1 : firstOne);
  }
  return { bits, wmShape: bits.length };
}

export function unshuffleScores(scores, seed) {
  const order = Uint32Array.from(scores, (_, index) => index);
  new RandomState(seed).shuffle(order);
  const restored = new Float64Array(scores.length);
  for (let index = 0; index < scores.length; index++) {
    restored[order[index]] = scores[index];
  }
  return restored;
}

export function automaticThreshold(scores) {
  let lower = 1;
  let upper = 0;
  for (const score of scores) {
    lower = Math.min(lower, score);
    upper = Math.max(upper, score);
  }
  // A payload containing a single bit value need not form two clusters.
  if (upper <= 0.5 || lower > 0.5) return 0.5;

  let threshold = (lower + upper) / 2;
  for (let iteration = 0; iteration < 300; iteration++) {
    let lowerSum = 0;
    let upperSum = 0;
    let lowerCount = 0;
    for (const score of scores) {
      if (score <= threshold) {
        lowerSum += score;
        lowerCount++;
      } else {
        upperSum += score;
      }
    }
    const nextThreshold = (lowerSum / lowerCount + upperSum / (scores.length - lowerCount)) / 2;
    if (Math.abs(nextThreshold - threshold) < 1e-6) return nextThreshold;
    threshold = nextThreshold;
  }
  return threshold;
}

export function decodeText(bits) {
  const bytes = Buffer.alloc(Math.ceil(bits.length / 8));
  // Python stores the bit string as an integer, which removes leading zero bits.
  const padding = bytes.length * 8 - bits.length;
  for (let index = 0; index < bits.length; index++) {
    const position = padding + index;
    if (bits[index]) bytes[position >>> 3] |= 1 << (7 - (position % 8));
  }
  return bytes.toString('utf8');
}
