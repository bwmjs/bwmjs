# bwm

[简体中文](README_zh.md)

Blind image watermarking for Node.js. Embed text, a binary image, or a bit array and recover it from the marked image without the original carrier.

```sh
npm install bwm
```

Requires Node.js 22 or later. This release uses named ES module exports.

## Quick start

```js
import { writeFile } from 'node:fs/promises';
import { embed, extract } from 'bwm';

const settings = { password: 'example-passphrase' };
const { image, wmShape } = await embed('photo.jpg', 'order-4821', settings);

await writeFile('photo-marked.png', image);

const text = await extract('photo-marked.png', { ...settings, wmShape });
console.log(text); // order-4821
```

Keep `wmShape` and the algorithm settings alongside the output image so the extractor can locate and decode the payload.

## API

### embed

`embed(carrier, watermark, options?)` returns a promise for `{ image, wmShape }`. The `image` is an encoded Node.js `Buffer`.

| Parameter | Requirement | Default | Description |
| --- | --- | --- | --- |
| `carrier` | **Required** | — | Source image path, `Buffer`, or `Uint8Array` of encoded bytes. |
| `watermark` | **Required** | — | Text string, image path or encoded image bytes, or an array of booleans or numeric bits. Bits mode also accepts a `Uint8Array`. |
| `options` | Optional | `{}` | Settings for this call. |
| `options.mode` | Optional | `'text'` | Selects `'text'`, `'image'`, or `'bits'`. |
| `options.password` | Optional | Omitted | Nonempty string used to determine the watermark permutations. |
| `options.format` | Optional | `'png'` | `'png'` preserves alpha. `'jpeg'` drops alpha and applies lossy encoding. |
| `options.jpegQuality` | Optional | `95` | Integer JPEG quality from 1 to 100. |
| `options.imageThreshold` | Optional | `128` | In image mode, grayscale values strictly above this integer threshold become ones. |
| `options.textEncoding` | Optional | `'utf8'` | Keeps all UTF-8 bits. Use `'python'` to match the reference packing, which strips leading zero bits. |

### extract

`extract(carrier, options)` returns a promise for a UTF-8 string in text mode, a grayscale PNG buffer in image mode, or a boolean array in bits mode. Gray values in the PNG represent averaged readings.

| Parameter | Requirement | Default | Description |
| --- | --- | --- | --- |
| `carrier` | **Required** | — | Watermarked image path, `Buffer`, or `Uint8Array` of encoded bytes. |
| `options` | **Required** | — | Settings for this call, including `wmShape`. |
| `options.wmShape` | **Required** | — | Value returned by `embed`. A bit count for text or bits, or `[height, width]` for an image watermark. |
| `options.mode` | Optional | `'text'` | Use the mode selected when embedding. |
| `options.password` | Optional | Omitted | Use the same password if one was supplied when embedding. |
| `options.threshold` | Optional | `'auto'` | In text or bits mode, clusters scores or uses the midpoint when all scores are on the same side of 0.5. Pass a number from 0 to 1 for a fixed cutoff. |

Both methods reject payload lengths that are greater than or equal to the number of available blocks. For a carrier of size `width × height`, the block count is:

```text
floor(ceil(height / 2) / blockHeight) × floor(ceil(width / 2) / blockWidth)
```

Leave room for repetition. A 512 × 512 carrier has 4,096 blocks at the default shape. A 16 × 16 logo uses 256 bits, giving each bit 16 repetitions per color channel on that carrier.

## Algorithm and interoperability

The diagrams show the default algorithm. Blocks are numbered in row-major order, starting at zero, with the same numbering across the three YUV channels. [Python reference](https://github.com/guofei9987/blind_watermark)

### Embedding

```mermaid
flowchart TD
    Carrier([Carrier image]) --> Planes["Decode and convert to YUV"]
    Planes --> Blocks["Compute and divide each Haar approximation band into blocks"]
    Blocks --> Spectrum["Apply DCT, permute coefficients, and compute SVD"]

    Watermark([Text, image, or bit payload]) --> Encode["Encode payload as bits and record wmShape"]
    Encode --> Shuffle["Permute the payload bits"]
    Shuffle --> Select["For block i, select bit i modulo the payload bit count"]

    Spectrum --> Quantize["Quantize the two largest singular values to residues of one-quarter of the step for 0 or three-quarters for 1"]
    Select --> Quantize
    Quantize --> Restore["Reconstruct the change in DCT coefficients, undo the permutation, and apply inverse DCT"]
    Restore --> Rebuild["Apply the Haar approximation changes to the YUV planes"]
    Rebuild --> EncodeImage["Convert to RGB and encode as PNG or JPEG"]
    EncodeImage --> Output([Encoded image and wmShape])
    Encode -.-> Output
```

The reconstruction applies only the changes to the approximation band, preserving the three Haar detail bands.

### Extraction

```mermaid
flowchart TD
    Carrier([Watermarked image]) --> Planes["Decode and convert to YUV"]
    Planes --> Blocks["Compute and divide each Haar approximation band into blocks"]
    Blocks --> Spectrum["Apply DCT, repeat the coefficient permutation, and compute SVD"]
    Spectrum --> Read["Read each selected residue as 1 if it exceeds half its step, otherwise 0"]
    Read --> Score["Combine primary and secondary readings with weights 3:1 when both are used"]

    Shape([wmShape]) --> Count["Use the bit count or multiply the watermark height and width"]
    Count --> Average["Group blocks by index modulo the bit count and average the scores across blocks and channels"]
    Score --> Average
    Average --> Restore["Undo the payload permutation"]
    Restore --> Mode{"Payload mode?"}
    Mode -->|Image| Image["Reshape scores to wmShape and scale to 8-bit grayscale"]
    Image --> PNG([PNG buffer])
    Mode -->|Text or bits| Decide["Convert averaged scores to bits using the automatic or fixed threshold"]
    Decide -->|Text| Text([Decoded UTF-8 string])
    Decide -->|Bits| Bits([Boolean array])
```

### Algorithm tuning

Both methods use these defaults. If you adjust them, use the same settings for embedding and extraction.

- `blockShape` defaults to `[4, 4]`. Each dimension in the Haar approximation band can range from 2 to 32.
- `quantizationSteps` defaults to `[36, 20]`. Larger steps can improve tolerance to distortion at the cost of greater image changes. Use a positive primary step and set the secondary step to `0` to use a single singular value.
- `fastMode` defaults to `false`. Enabling it skips coefficient permutation and uses only the largest singular value.

### Python interoperability

For exchange with Python, use the default `[4, 4]` block shape, matching quantization steps, and `textEncoding: 'python'` to match the reference text bit count. See [PNG round trips](#png-round-trips) for the Python settings and bidirectional PNG results.

A crop that changes the block origin or row width can desynchronize extraction. Returning the remaining region to its original coordinates helps only if enough copies of every bit survive. Image reconstruction and the block transforms run synchronously within each async call. Use a worker thread if processing large batches in a latency-sensitive process.

The seeds are reproducible permutations. Extraction can return a candidate payload from an unmarked image or with incorrect settings. Verify the result against an expected payload or an independent authentication mechanism before relying on it for attribution.

## Examples

Run these from the repository with any suitable carrier photo. The scripts write files to `examples/output/`.

```sh
node examples/text.js photo.jpg
node examples/image.js photo.jpg          # generated 16 × 16 logo
node examples/image.js photo.jpg logo.png # your own logo
node examples/bits.js photo.jpg
node examples/jpeg.js photo.jpg
node examples/crop.js photo.jpg
npm test
```

See [Validation](#validation) for the Lena fixture and measured results.

## Validation

### Fixture

The example runs used OpenCV's 512 × 512 Lena sample. The photo is fetched separately and does not ship with the package. [OpenCV sample](https://github.com/opencv/opencv/blob/4.x/samples/data/lena.jpg)

```sh
curl -fL https://raw.githubusercontent.com/opencv/opencv/4.x/samples/data/lena.jpg -o /tmp/bwm-lena.jpg
node examples/jpeg.js /tmp/bwm-lena.jpg
node examples/crop.js /tmp/bwm-lena.jpg
```

The sample SHA-256 was `7de7ed51a1594fff247f4cae2301eceacf5313d6011e37b4a4c8733f7bb72c07`. Measurements used Node.js 25.2.1, Sharp 0.34.5, and libvips 8.17.3.

### PNG round trips

The text, image, and bit examples ran on Lena. The text was recovered exactly, the image example exported a 16 × 16 grayscale recovery, and the custom rectangular-block example recovered all eight bits.

Python interoperability was tested with `blind-watermark` 0.4.4 at commit `322c90dc02d45644692095b34d3a6b735b6edbd8`. Both implementations used the default `[4, 4]` block shape and steps `[36, 20]`. Node used `password: 'bwm 密语'` and `textEncoding: 'python'` for the text case. The image result was compared after thresholding the recovery at 127.

The Python reference takes separate seeds. This adapter derives the matching values from a Node password.

```python
from hashlib import sha256
from blind_watermark import WaterMark

password = 'bwm 密语'

def seed(purpose):
    message = f'bwm:v1:{purpose}\0{password}'.encode('utf-8')
    return int.from_bytes(sha256(message).digest()[:4], 'big')

watermark = WaterMark(password_img=seed('image'), password_wm=seed('watermark'))
```

If the Node password is omitted, use the Python defaults of `1` for both seeds.

| Watermark | Node → Python | Python → Node |
| --- | --- | --- |
| UTF-8 text `bwm · 演示` | Exact | Exact |
| Eight bits `10101100` | Exact | Exact |
| Binary image, 2 × 3 | All six bits | All six bits |

### JPEG recompression

The default algorithm embedded the 64-bit text `bwm-2026` into a PNG. Before recompression, the marked PNG measured **37.90 dB PSNR** against the decoded carrier RGB pixels. Each row below uses a fresh JPEG encoding of that PNG with Sharp's default chroma subsampling.

| JPEG quality | Bit errors | Exact recovery |
| ---: | ---: | :---: |
| 95 | 0 / 64 | Yes |
| 85 | 0 / 64 | Yes |
| 70 | 0 / 64 | Yes |
| 50 | 0 / 64 | Yes |
| 35 | 0 / 64 | Yes |
| 20 | 32 / 64 | No |
| 10 | 20 / 64 | No |

The table measures one carrier, one payload, and one encoder. JPEG quality settings are encoder-specific and these results do not establish a general threshold.

### Right-edge crop

The example removed the rightmost 128 columns and tried extraction from the cropped image and after padding it back to 512 × 512.

| Text payload | Bits | Direct crop | Restored canvas |
| --- | ---: | :---: | :---: |
| `bwm-2026` | 64 | Failed | Failed |
| `bwm-2026!` | 72 | Failed | Exact |

With 64 blocks per row and a 64-bit payload, copies of each bit occupy the same column. The crop deleted every copy of some bits, even though padding recovered their original coordinates. With 72 bits, successive rows start at different points in the payload, so this crop left observations of every bit.

### Automated checks

`npm test` uses a generated fixture and covers odd image dimensions, alpha, UTF-8, Python text packing, password derivation, binary logos, rectangular blocks, fast mode, single-value payloads, bottom cropping, JPEG output, and invalid inputs.

All ten tests passed under Node.js 22.23.5 and 25.2.1. The npm tarball was installed into a separate directory, where a strict TypeScript consumer compiled and ran text, image, and bit calls through the package's named exports on Node.js 22.

## License

[MIT](LICENSE)
