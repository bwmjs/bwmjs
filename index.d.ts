import type { Buffer } from 'node:buffer';

export type ImageInput = string | Uint8Array;
export type ImageShape = readonly [height: number, width: number];
export type Bit = 0 | 1 | boolean;
export type BitInput = readonly Bit[] | Uint8Array;

export interface AlgorithmOptions {
  password?: string;
  blockShape?: ImageShape;
  quantizationSteps?: readonly [primary: number, secondary: number];
  fastMode?: boolean;
}

interface OutputOptions extends AlgorithmOptions {
  format?: 'png' | 'jpeg';
  jpegQuality?: number;
}

export interface TextEmbedOptions extends OutputOptions {
  mode?: 'text';
  textEncoding?: 'utf8' | 'python';
}

export interface ImageEmbedOptions extends OutputOptions {
  mode: 'image';
  imageThreshold?: number;
}

export interface BitsEmbedOptions extends OutputOptions {
  mode: 'bits';
}

export type EmbedOptions = TextEmbedOptions | ImageEmbedOptions | BitsEmbedOptions;

export interface EmbedResult<Shape extends number | ImageShape> {
  image: Buffer;
  wmShape: Shape;
}

export function embed(
  carrier: ImageInput, watermark: string, options?: TextEmbedOptions,
): Promise<EmbedResult<number>>;
export function embed(
  carrier: ImageInput, watermark: ImageInput, options: ImageEmbedOptions,
): Promise<EmbedResult<ImageShape>>;
export function embed(
  carrier: ImageInput, watermark: BitInput, options: BitsEmbedOptions,
): Promise<EmbedResult<number>>;

interface BitDecisionOptions extends AlgorithmOptions {
  threshold?: 'auto' | number;
}

export interface TextExtractOptions extends BitDecisionOptions {
  mode?: 'text';
  wmShape: number;
}

export interface ImageExtractOptions extends AlgorithmOptions {
  mode: 'image';
  wmShape: ImageShape;
}

export interface BitsExtractOptions extends BitDecisionOptions {
  mode: 'bits';
  wmShape: number;
}

export type ExtractOptions = TextExtractOptions | ImageExtractOptions | BitsExtractOptions;

export function extract(carrier: ImageInput, options: TextExtractOptions): Promise<string>;
export function extract(carrier: ImageInput, options: ImageExtractOptions): Promise<Buffer>;
export function extract(carrier: ImageInput, options: BitsExtractOptions): Promise<boolean[]>;
export function extract(carrier: ImageInput, options: ExtractOptions): Promise<string | Buffer | boolean[]>;
