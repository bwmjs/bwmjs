import { RandomState } from './random.js';
import { BlockTransform, addHaarChange, haarApproximation } from './transform.js';

function quantizedValue(value, step, bit) {
  return value - (value % step) + (0.25 + 0.5 * bit) * step;
}

function readBit(value, step) {
  return Number(value % step > step * 0.5);
}

export function processWatermark(planes, { width, height }, settings, bitCount, bits) {
  const { blockHeight, blockWidth, randomImg, primaryStep, secondaryStep, fastMode } = settings;
  const stride = Math.ceil(width / 2);
  const columns = Math.floor(stride / blockWidth);
  const rows = Math.floor(Math.ceil(height / 2) / blockHeight);
  const capacity = rows * columns;
  if (bitCount >= capacity) {
    throw new RangeError(
      `Watermark has ${bitCount} bits, but must be shorter than the carrier's ${capacity} blocks`,
    );
  }

  const transform = new BlockTransform(blockHeight, blockWidth);
  const random = new RandomState(randomImg);
  const order = Uint16Array.from({ length: blockHeight * blockWidth }, (_, index) => index);
  const samples = new Float64Array(order.length);
  const approximations = planes.map(plane => haarApproximation(plane, width, height));
  const scores = bits ? undefined : new Float64Array(bitCount);
  const counts = bits ? undefined : new Uint32Array(bitCount);

  for (let index = 0; index < capacity; index++) {
    if (!fastMode) random.orderByRandomValue(order, samples);
    const row = Math.floor(index / columns) * blockHeight;
    const column = (index % columns) * blockWidth;
    const bitIndex = index % bitCount;

    for (let channel = 0; channel < planes.length; channel++) {
      const decomposition = transform.analyze(approximations[channel], stride, row, column, order);
      const [primary, secondary] = decomposition.diagonal;
      if (bits) {
        const bit = bits[bitIndex];
        const primaryChange = quantizedValue(primary, primaryStep, bit) - primary;
        const secondaryChange = secondaryStep ? quantizedValue(secondary, secondaryStep, bit) - secondary : 0;
        const changes = transform.reconstructChange(decomposition, primaryChange, secondaryChange, order);
        for (let blockRow = 0; blockRow < blockHeight; blockRow++) {
          for (let blockColumn = 0; blockColumn < blockWidth; blockColumn++) {
            addHaarChange(planes[channel], width, height, row + blockRow, column + blockColumn,
              changes.get(blockRow, blockColumn));
          }
        }
      } else {
        const primaryBit = readBit(primary, primaryStep);
        const score = secondaryStep ? (3 * primaryBit + readBit(secondary, secondaryStep)) / 4 : primaryBit;
        scores[bitIndex] += score;
        counts[bitIndex]++;
      }
    }
  }
  return scores?.map((score, index) => score / counts[index]);
}
