# bwm

[English](README.md)

面向 Node.js 的图像盲水印库。支持嵌入文字、二值图像和比特数组。提取时只需提供带水印的图像和嵌入参数，无需原图。

```sh
npm install bwm
```

需要 Node.js 22 或更高版本。使用 ES 模块的具名导入。

## 快速开始

```js
import { writeFile } from 'node:fs/promises';
import { embed, extract } from 'bwm';

const settings = { password: 'example-passphrase' };
const { image, wmShape } = await embed('photo.jpg', 'order-4821', settings);

await writeFile('photo-marked.png', image);

const text = await extract('photo-marked.png', { ...settings, wmShape });
console.log(text); // order-4821
```

保存结果图片时，请一并记录 `wmShape` 和嵌入参数，供提取时使用。

## API

### embed

`embed(carrier, watermark, options?)` 返回一个 Promise，结果为 `{ image, wmShape }`。其中 `image` 是装有编码后图像的 Node.js `Buffer`。

| 参数 | 是否必选 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `carrier` | **必选** | — | 原图路径，或装有编码后图像的 `Buffer`、`Uint8Array`。 |
| `watermark` | **必选** | — | 文字字符串、图像路径或编码后的图像字节，也可以传由布尔值或数字 0、1 组成的比特数组。比特模式也接受 `Uint8Array`。 |
| `options` | 可选 | `{}` | 本次调用的配置。 |
| `options.mode` | 可选 | `'text'` | 水印模式，可选 `'text'`、`'image'` 或 `'bits'`。 |
| `options.password` | 可选 | 省略 | 用于确定水印排列的非空字符串。 |
| `options.format` | 可选 | `'png'` | `'png'` 保留透明通道。`'jpeg'` 使用有损编码并丢弃透明通道。 |
| `options.jpegQuality` | 可选 | `95` | JPEG 质量，取 1 至 100 的整数。 |
| `options.imageThreshold` | 可选 | `128` | 图像模式的二值化阈值。灰度值严格大于该整数的像素记为 1。 |
| `options.textEncoding` | 可选 | `'utf8'` | 保留全部 UTF-8 比特。`'python'` 模式沿用参考实现的打包方式，去掉开头的 0 比特。 |

### extract

`extract(carrier, options)` 返回一个 Promise。文字模式返回 UTF-8 字符串，图像模式返回灰度 PNG 缓冲区，比特模式返回布尔值数组。PNG 的灰度值反映各位置的平均读数。

| 参数 | 是否必选 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `carrier` | **必选** | — | 带水印的图像路径，或装有编码后图像的 `Buffer`、`Uint8Array`。 |
| `options` | **必选** | — | 本次调用的配置，需包含 `wmShape`。 |
| `options.wmShape` | **必选** | — | `embed` 返回的值。文字和比特水印使用比特数，图像水印使用水印图本身的 `[高度, 宽度]`。 |
| `options.mode` | 可选 | `'text'` | 与嵌入时使用的模式一致。 |
| `options.password` | 可选 | 省略 | 嵌入时传了口令，提取时应使用同一个口令。 |
| `options.threshold` | 可选 | `'auto'` | 文字和比特模式默认对读数进行聚类。所有读数都在 0.5 的同一侧时，以 0.5 为阈值。也可传 0 至 1 之间的数字作为固定阈值。 |

两个方法都要求水印比特数小于可用块数。对于宽度为 `width`、高度为 `height` 的载体图，可用块数为

```text
floor(ceil(height / 2) / blockHeight) × floor(ceil(width / 2) / blockWidth)
```

水印越短，每个比特能重复写入的次数越多。按默认分块，512 × 512 的载体图有 4,096 个块。16 × 16 的水印图占 256 比特，每个比特在每个颜色通道中写入 16 次。

## 算法与互通

以下流程图展示默认算法。图像块按行从左到右编号，从 0 开始。三个 YUV 通道共用同一套编号。 [Python 参考实现](https://github.com/guofei9987/blind_watermark)

### 嵌入流程

```mermaid
flowchart TD
    Carrier(["载体图像"]) --> Planes["解码并转换为 YUV"]
    Planes --> Blocks["计算各通道的 Haar 低频子带并分块"]
    Blocks --> Spectrum["执行 DCT，重排系数，再计算 SVD"]

    Watermark(["文字、图像或比特水印"]) --> Encode["将水印编码为比特并记录 wmShape"]
    Encode --> Shuffle["重排水印比特"]
    Shuffle --> Select["块编号对水印比特数取模，得到要写入的比特位置"]

    Spectrum --> Quantize["量化最大的两个奇异值。写入 0 时余数为步长的四分之一，写入 1 时为四分之三"]
    Select --> Quantize
    Quantize --> Restore["重建 DCT 系数的变化量，撤销重排并执行逆 DCT"]
    Restore --> Rebuild["将 Haar 低频子带的变化量应用到 YUV 通道"]
    Rebuild --> EncodeImage["转换为 RGB 并编码为 PNG 或 JPEG"]
    EncodeImage --> Output(["编码后的图像和 wmShape"])
    Encode -.-> Output
```

重建时只应用低频子带的变化量，从而保留三个 Haar 细节子带。

### 提取流程

```mermaid
flowchart TD
    Carrier(["带水印的图像"]) --> Planes["解码并转换为 YUV"]
    Planes --> Blocks["计算各通道的 Haar 低频子带并分块"]
    Blocks --> Spectrum["执行 DCT，按嵌入时的顺序重排系数，再计算 SVD"]
    Spectrum --> Read["读取奇异值的余数。大于半个步长记为 1，其余记为 0"]
    Read --> Score["使用两个奇异值时，按 3 比 1 加权合并读数"]

    Shape(["wmShape"]) --> Count["直接读取比特数，或用水印图的高度乘以宽度"]
    Count --> Average["块编号对比特数取模后分组，对组内各块和通道的读数取平均"]
    Score --> Average
    Average --> Restore["恢复水印的比特顺序"]
    Restore --> Mode{"水印模式"}
    Mode -->|图像| Image["按 wmShape 重排读数并缩放为 8 位灰度"]
    Image --> PNG(["PNG 缓冲区"])
    Mode -->|文字或比特| Decide["用自动或固定阈值判定比特"]
    Decide -->|文字| Text(["解码后的 UTF-8 字符串"])
    Decide -->|比特| Bits(["布尔值数组"])
```

### 算法调参

两个方法共用以下默认值。调整时，嵌入和提取应使用相同的设置。

- `blockShape` 默认为 `[4, 4]`，表示 Haar 低频子带上块的高度和宽度。每个维度可取 2 至 32。
- `quantizationSteps` 默认为 `[36, 20]`。增大步长可以提高对失真的容忍度，但也可能让图像变化更明显。第一项须为正数，第二项设为 `0` 时只使用最大的奇异值。
- `fastMode` 默认为 `false`。开启后跳过块内系数重排，只使用最大的奇异值。

### Python 互通

与 Python 版本互通时，使用默认的 `[4, 4]` 分块和相同的量化步长。文字水印可用 `textEncoding: 'python'` 匹配参考实现的比特数。Python 侧的配置和双向测试结果见 [PNG 往返测试](#png-往返测试)。

裁剪改变块网格的起点或每行块数时，提取可能失去同步。将裁剪区域放回原坐标有助于恢复对齐，前提是每个比特仍有足够的副本。图像重建和分块变换在异步方法中同步执行。对延迟敏感的服务可以在线程中处理大批图片，例如使用 Node.js 的 worker threads。

排列由可复现的随机种子控制。未加水印的图片或错误的参数也可能让提取器返回候选结果。用于溯源时，应将结果与预期内容核对，或通过独立的认证机制验证。

## 示例

在仓库根目录执行以下命令，并传入一张尺寸足够的载体图。脚本将结果写到 `examples/output/`。

```sh
node examples/text.js photo.jpg
node examples/image.js photo.jpg          # 使用脚本生成的 16 × 16 标志
node examples/image.js photo.jpg logo.png # 使用自己的标志
node examples/bits.js photo.jpg
node examples/jpeg.js photo.jpg
node examples/crop.js photo.jpg
npm test
```

## 验证

### 测试图片

示例使用 OpenCV 的 512 × 512 Lena 样图。样图需单独下载。 [OpenCV 样图](https://github.com/opencv/opencv/blob/4.x/samples/data/lena.jpg)

```sh
curl -fL https://raw.githubusercontent.com/opencv/opencv/4.x/samples/data/lena.jpg -o /tmp/bwm-lena.jpg
node examples/jpeg.js /tmp/bwm-lena.jpg
node examples/crop.js /tmp/bwm-lena.jpg
```

样图的 SHA-256 为 `7de7ed51a1594fff247f4cae2301eceacf5313d6011e37b4a4c8733f7bb72c07`。测试环境为 Node.js 25.2.1、Sharp 0.34.5 和 libvips 8.17.3。

### PNG 往返测试

在 Lena 样图上，文字示例完整恢复了原文，图像示例输出了 16 × 16 的灰度水印，自定义矩形分块示例恢复了全部 8 个比特。

Python 互通测试使用 `blind-watermark` 0.4.4，提交为 `322c90dc02d45644692095b34d3a6b735b6edbd8`。两侧均使用默认的 `[4, 4]` 分块和 `[36, 20]` 量化步长。Node 侧使用 `password: 'bwm 密语'`，文字测试使用 `textEncoding: 'python'`。图像水印的恢复结果以 127 为阈值二值化后比较。

Python 参考实现接受两个种子。可用以下代码从 Node 侧的口令派生对应的值。

```python
from hashlib import sha256
from blind_watermark import WaterMark

password = 'bwm 密语'

def seed(purpose):
    message = f'bwm:v1:{purpose}\0{password}'.encode('utf-8')
    return int.from_bytes(sha256(message).digest()[:4], 'big')

watermark = WaterMark(password_img=seed('image'), password_wm=seed('watermark'))
```

如果 Node 侧省略了口令，Python 侧的两个种子均用默认值 `1`。

| 水印 | Node → Python | Python → Node |
| --- | --- | --- |
| UTF-8 文字 `bwm · 演示` | 完整恢复 | 完整恢复 |
| 8 比特 `10101100` | 全部恢复 | 全部恢复 |
| 2 × 3 二值图像 | 6 个比特均恢复 | 6 个比特均恢复 |

### JPEG 重压缩

使用默认算法将 64 比特的文字 `bwm-2026` 嵌入 Lena，输出 PNG。重压缩前，带水印图像相对于解码后载体图 RGB 像素的 PSNR 为 **37.90 dB**。表中每个质量档都从同一张 PNG 独立编码，并使用 Sharp 默认的色度子采样设置。

| JPEG 质量 | 错误比特 | 完整恢复 |
| ---: | ---: | :---: |
| 95 | 0 / 64 | 是 |
| 85 | 0 / 64 | 是 |
| 70 | 0 / 64 | 是 |
| 50 | 0 / 64 | 是 |
| 35 | 0 / 64 | 是 |
| 20 | 32 / 64 | 否 |
| 10 | 20 / 64 | 否 |

这些结果只对应一张载体图、一段水印和一个编码器。JPEG 质量参数的实际含义随编码器而变，其他场景的恢复阈值需要单独验证。

### 右侧裁剪

裁掉图片最右边的 128 列像素，分别尝试直接提取，以及补回 512 × 512 的画布后提取。

| 文字水印 | 比特数 | 直接提取 | 补回画布后提取 |
| --- | ---: | :---: | :---: |
| `bwm-2026` | 64 | 失败 | 失败 |
| `bwm-2026!` | 72 | 失败 | 完整恢复 |

每行有 64 个块时，64 比特水印的每个比特始终写在同一列块里。裁剪删掉了某些比特的全部副本，补边只能恢复块坐标。72 比特水印在每行的起点不同，因此本次裁剪后每个比特仍有读数可用。

### 自动化测试

`npm test` 使用生成的测试图片，覆盖奇数图像尺寸、透明通道、UTF-8、Python 文字打包、口令派生、二值图像、矩形分块、快速模式、全 0 或全 1 水印、底部裁剪、JPEG 输出和无效输入。

10 项测试在 Node.js 22.23.5 和 25.2.1 上均通过。另将 npm 打包产物安装到独立目录，在 Node.js 22 上验证了具名导入，并以 TypeScript 严格模式编译和运行了文字、图像和比特水印调用。

## 许可证

[MIT](LICENSE)
