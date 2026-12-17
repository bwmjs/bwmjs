import { createHash } from 'node:crypto';

const watermarkModes = new Set(['text', 'image', 'bits']);

function deriveSeed(password, purpose) {
  if (password === undefined) return 1;
  return createHash('sha256')
    .update(`bwm:v1:${purpose}\0`)
    .update(password, 'utf8')
    .digest()
    .readUInt32BE(0);
}

export function readOptions(options) {
  if (options === null || typeof options !== 'object' || Array.isArray(options)) {
    throw new TypeError('options must be an object');
  }
  const { password } = options;
  if (password !== undefined && (typeof password !== 'string' || password.length === 0)) {
    throw new TypeError('password must be a nonempty string');
  }
  if (['passwordImg', 'passwordWm', 'randomImg', 'randomWm'].some(name => options[name] !== undefined)) {
    throw new TypeError('Use password to configure the watermark permutations. Direct seeds are internal.');
  }
  const {
    mode = 'text',
    blockShape = [4, 4],
    quantizationSteps = [36, 20],
    fastMode = false,
  } = options;

  if (!watermarkModes.has(mode)) {
    throw new RangeError('mode must be text, image, or bits');
  }
  if (!Array.isArray(blockShape) || blockShape.length !== 2 ||
      ![...blockShape].every(size => Number.isInteger(size) && size >= 2 && size <= 32)) {
    throw new RangeError('blockShape must contain two integers between 2 and 32');
  }
  if (!Array.isArray(quantizationSteps) || quantizationSteps.length !== 2 ||
      ![...quantizationSteps].every(step => Number.isFinite(step) && step >= 0) ||
      quantizationSteps[0] <= 0) {
    throw new RangeError('quantizationSteps must contain a positive primary and nonnegative secondary step');
  }
  if (typeof fastMode !== 'boolean') {
    throw new TypeError('fastMode must be a boolean');
  }

  const [blockHeight, blockWidth] = blockShape;
  const [primaryStep, secondaryStep] = quantizationSteps;
  return {
    mode,
    randomImg: deriveSeed(password, 'image'),
    randomWm: deriveSeed(password, 'watermark'),
    blockHeight, blockWidth,
    primaryStep, secondaryStep: fastMode ? 0 : secondaryStep, fastMode,
  };
}

export function readShape(shape, mode) {
  if (mode !== 'image') {
    if (!Number.isSafeInteger(shape) || shape <= 0) {
      throw new RangeError('wmShape must be a positive bit count in text or bits mode');
    }
    return shape;
  }
  if (!Array.isArray(shape) || shape.length !== 2 ||
      ![...shape].every(size => Number.isSafeInteger(size) && size > 0) ||
      !Number.isSafeInteger(shape[0] * shape[1])) {
    throw new RangeError('wmShape must contain [height, width] in image mode');
  }
  return shape[0] * shape[1];
}
