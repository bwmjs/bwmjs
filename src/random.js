// NumPy RandomState uses scalar-seeded MT19937. The two sampling methods
// below match random_sample() and the bounded integers used by shuffle().
export class RandomState {
  #state = new Uint32Array(624);
  #position = 624;

  constructor(seed) {
    this.#state[0] = seed;
    for (let index = 1; index < this.#state.length; index++) {
      const previous = this.#state[index - 1];
      this.#state[index] = Math.imul(1812433253, previous ^ (previous >>> 30)) + index;
    }
  }

  #nextInteger() {
    const state = this.#state;
    if (this.#position === state.length) {
      for (let index = 0; index < state.length; index++) {
        const adjacent = (state[index] & 0x80000000) | (state[(index + 1) % 624] & 0x7fffffff);
        state[index] = state[(index + 397) % 624] ^ (adjacent >>> 1) ^
          ((adjacent & 1) * 0x9908b0df);
      }
      this.#position = 0;
    }
    let value = state[this.#position++];
    value ^= value >>> 11;
    value ^= (value << 7) & 0x9d2c5680;
    value ^= (value << 15) & 0xefc60000;
    return (value ^ (value >>> 18)) >>> 0;
  }

  #nextFloat() {
    const high = this.#nextInteger() >>> 5;
    const low = this.#nextInteger() >>> 6;
    return (high * 67108864 + low) / 9007199254740992;
  }

  #boundedInteger(maximum) {
    const mask = 0xffffffff >>> Math.clz32(maximum);
    let sample;
    do {
      sample = (this.#nextInteger() & mask) >>> 0;
    } while (sample > maximum);
    return sample;
  }

  orderByRandomValue(order, samples) {
    for (let index = 0; index < order.length; index++) {
      order[index] = index;
      samples[index] = this.#nextFloat();
    }
    order.sort((left, right) => samples[left] - samples[right]);
  }

  shuffle(values) {
    for (let index = values.length - 1; index > 0; index--) {
      const target = this.#boundedInteger(index);
      const value = values[index];
      values[index] = values[target];
      values[target] = value;
    }
  }
}
