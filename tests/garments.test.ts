import { describe, expect, it } from 'vitest';
import { pool, predict, softmax, type Heads } from '../services/garments';

describe('garment heads', () => {
  it('pools CLS and mean patch tokens', () => {
    // 3 tokens x 2 dims: CLS = [1, 2], patches [3, 4] and [5, 6]
    expect(pool([1, 2, 3, 4, 5, 6], 3, 2)).toEqual([1, 2, 4, 5]);
  });
  it('softmax sums to 1', () => {
    expect(softmax([1, 2, 3]).reduce((a, b) => a + b, 0)).toBeCloseTo(1);
  });
  const heads: Heads = {
    dim: 2,
    category: { labels: ['Bottoms', 'Tops'], W: [[-5, 0], [5, 0]], b: [0, 0] },
    type: { labels: ['Jeans', 'Shirt', 'T-Shirt'], W: [[0, 0], [0, 5], [0, -5]], b: [0, 0, 0] },
    categoryOfType: { Jeans: 'Bottoms', Shirt: 'Tops', 'T-Shirt': 'Tops' },
    unsureBelow: 0.7,
  };
  it('takes the best type inside the predicted category', () => {
    expect(predict(heads, [1, -1])).toMatchObject({ category: 'Tops', type: 'T-Shirt' });
    expect(predict(heads, [-1, 1])).toMatchObject({ category: 'Bottoms', type: 'Jeans' });
  });
  it('files unsure items as Unknown', () => {
    expect(predict(heads, [0.05, 0]).category).toBe('Unknown');
  });
});
