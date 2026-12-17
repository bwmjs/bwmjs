import sharp from 'sharp';

export async function readImage(input) {
  if (typeof input !== 'string' && !(input instanceof Uint8Array)) {
    throw new TypeError('Image input must be a path, Buffer, or Uint8Array');
  }
  const source = sharp(input);
  const metadata = await source.metadata();
  if (metadata.pages > 1) {
    throw new Error('Animated and multi-page images are not supported');
  }
  return source.toColourspace('srgb').raw().toBuffer({ resolveWithObject: true });
}

export function writeImage(data, { width, height, channels }, format, quality) {
  const output = sharp(data, { raw: { width, height, channels } });
  if (format === 'jpeg') {
    return output.removeAlpha().jpeg({ quality }).toBuffer();
  }
  return output.png().toBuffer();
}

// OpenCV's floating-point RGB↔YUV conversion uses a chroma center of 0.5,
// including when the input RGB values are in the range [0, 255].
const chromaCenter = 0.5;

export function imageToYuv({ data, info: { width, height, channels } }) {
  const planes = Array.from({ length: 3 }, () => new Float64Array(width * height));
  const [luma, chromaU, chromaV] = planes;
  for (let pixel = 0; pixel < luma.length; pixel++) {
    const offset = pixel * channels;
    const red = data[offset];
    const green = data[offset + 1];
    const blue = data[offset + 2];
    const brightness = 0.299 * red + 0.587 * green + 0.114 * blue;
    luma[pixel] = brightness;
    chromaU[pixel] = (blue - brightness) * 0.492 + chromaCenter;
    chromaV[pixel] = (red - brightness) * 0.877 + chromaCenter;
  }
  return planes;
}

function toByte(value) {
  return Math.min(255, Math.max(0, Math.round(value)));
}

export function yuvToImage([luma, chromaU, chromaV], { data, info: { channels } }) {
  const output = Buffer.from(data);
  for (let pixel = 0; pixel < luma.length; pixel++) {
    const offset = pixel * channels;
    const u = chromaU[pixel] - chromaCenter;
    const v = chromaV[pixel] - chromaCenter;
    output[offset] = toByte(luma[pixel] + 1.140 * v);
    output[offset + 1] = toByte(luma[pixel] - 0.395 * u - 0.581 * v);
    output[offset + 2] = toByte(luma[pixel] + 2.032 * u);
  }
  return output;
}

export function writeWatermarkImage(scores, [height, width]) {
  const pixels = Buffer.from(scores.map(score => toByte(255 * score)));
  return sharp(pixels, { raw: { width, height, channels: 1 } })
    .toColourspace('b-w')
    .png()
    .toBuffer();
}
