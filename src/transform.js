import { Matrix, SingularValueDecomposition } from 'ml-matrix';

export function haarApproximation(plane, width, height) {
  const columns = Math.ceil(width / 2);
  const rows = Math.ceil(height / 2);
  const approximation = new Float64Array(columns * rows);

  for (let row = 0; row < height; row += 2) {
    const top = row * width;
    const bottom = top + width;
    for (let column = 0; column < width; column += 2) {
      let total = plane[top + column];
      if (column + 1 < width) total += plane[top + column + 1];
      if (row + 1 < height) {
        total += plane[bottom + column];
        if (column + 1 < width) total += plane[bottom + column + 1];
      }
      approximation[(row / 2) * columns + column / 2] = total * 0.5;
    }
  }
  return approximation;
}

// A change of Δ in Haar's LL coefficient adds Δ/2 to each of its four
// pixels. Applying that change directly preserves all three detail bands.
export function addHaarChange(plane, width, height, row, column, change) {
  const top = 2 * row;
  const left = 2 * column;
  for (let y = top; y < Math.min(top + 2, height); y++) {
    for (let x = left; x < Math.min(left + 2, width); x++) {
      plane[y * width + x] += change * 0.5;
    }
  }
}

function cosineBasis(size) {
  return new Matrix(Array.from({ length: size }, (_, frequency) => {
    const normalization = Math.sqrt((frequency === 0 ? 1 : 2) / size);
    return Array.from({ length: size }, (_, sample) =>
      normalization * Math.cos(Math.PI * frequency * (sample + 0.5) / size));
  }));
}

export class BlockTransform {
  constructor(height, width) {
    this.height = height;
    this.width = width;
    this.verticalBasis = cosineBasis(height);
    this.horizontalBasis = cosineBasis(width);
    this.inverseVerticalBasis = this.verticalBasis.transpose();
    this.forwardHorizontalBasis = this.horizontalBasis.transpose();
  }

  analyze(approximation, stride, originRow, originColumn, order) {
    const block = new Matrix(this.height, this.width);
    for (let row = 0; row < this.height; row++) {
      for (let column = 0; column < this.width; column++) {
        block.set(row, column, approximation[(originRow + row) * stride + originColumn + column]);
      }
    }

    const coefficients = this.verticalBasis.mmul(block).mmul(this.forwardHorizontalBasis);
    const flattened = coefficients.to1DArray();
    const ordered = Array.from(order, index => flattened[index]);
    return new SingularValueDecomposition(
      Matrix.from1DArray(this.height, this.width, ordered),
      { autoTranspose: true },
    );
  }

  reconstructChange(decomposition, primaryChange, secondaryChange, order) {
    const left = decomposition.leftSingularVectors;
    const right = decomposition.rightSingularVectors;
    const coefficients = new Float64Array(order.length);
    for (let index = 0; index < order.length; index++) {
      const row = Math.floor(index / this.width);
      const column = index % this.width;
      coefficients[order[index]] = left.get(row, 0) * primaryChange * right.get(column, 0) +
        left.get(row, 1) * secondaryChange * right.get(column, 1);
    }
    return this.inverseVerticalBasis
      .mmul(Matrix.from1DArray(this.height, this.width, coefficients))
      .mmul(this.horizontalBasis);
  }
}
