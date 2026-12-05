import { describe, expect, it } from 'vitest';
import { add, constant, format, logarithm, multiply, variable } from './complexityAlgebra';

describe('symbolic bound composition', () => {
  it('keeps independent sequential variables', () => expect(format(add(variable('n'), variable('m')))).toBe('O(n + m)'));
  it('multiplies nested bounds and simplifies dominated sequential work', () => {
    expect(format(multiply(variable('n'), variable('m')))).toBe('O(n * m)');
    expect(format(add(variable('n'), multiply(variable('n'), logarithm('n'))))).toBe('O(n log n)');
    expect(format(add(constant(), variable('n')))).toBe('O(n)');
  });
  it('retains distinct terms when neither dominates', () => {
    expect(format(add(multiply(variable('n'), variable('m')), variable('k')))).toBe('O(n * m + k)');
  });
});
