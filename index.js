import { processWatermark } from './src/core.js';
import { imageToYuv, readImage, writeImage, writeWatermarkImage, yuvToImage } from './src/image.js';
import { readOptions, readShape } from './src/options.js';
import { automaticThreshold, decodeText, encodeWatermark, unshuffleScores } from './src/payload.js';
import { RandomState } from './src/random.js';

export async function embed(carrier, watermark, options = {}) {
  const settings = readOptions(options);
  const { format = 'png', jpegQuality = 95 } = options;
  if (format !== 'png' && format !== 'jpeg') {
    throw new RangeError('format must be png or jpeg');
  }
  if (format === 'jpeg' && (!Number.isInteger(jpegQuality) || jpegQuality < 1 || jpegQuality > 100)) {
    throw new RangeError('jpegQuality must be an integer between 1 and 100');
  }

  const { bits, wmShape } = await encodeWatermark(watermark, settings.mode, options);
  if (bits.length === 0) throw new RangeError('Watermark must contain at least one bit');
  new RandomState(settings.randomWm).shuffle(bits);
  const decoded = await readImage(carrier);
  const planes = imageToYuv(decoded);
  processWatermark(planes, decoded.info, settings, bits.length, bits);
  const image = await writeImage(yuvToImage(planes, decoded), decoded.info, format, jpegQuality);
  return { image, wmShape };
}

export async function extract(carrier, options = {}) {
  const settings = readOptions(options);
  const { wmShape, threshold = 'auto' } = options;
  const bitCount = readShape(wmShape, settings.mode);
  const imageShape = settings.mode === 'image' ? [...wmShape] : undefined;
  if (settings.mode !== 'image' && threshold !== 'auto' &&
      (!Number.isFinite(threshold) || threshold < 0 || threshold > 1)) {
    throw new RangeError('threshold must be auto or a number between 0 and 1');
  }

  const decoded = await readImage(carrier);
  const scores = processWatermark(imageToYuv(decoded), decoded.info, settings, bitCount);
  const restored = unshuffleScores(scores, settings.randomWm);
  if (imageShape) return writeWatermarkImage(restored, imageShape);

  const cutoff = threshold === 'auto' ? automaticThreshold(scores) : threshold;
  const bits = Array.from(restored, score => score > cutoff);
  return settings.mode === 'bits' ? bits : decodeText(bits);
}
