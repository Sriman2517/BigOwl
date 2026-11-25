import { describe, expect, it } from 'vitest';
import { analyzeMock } from './mockAnalysis';
import { demoContext, demoSource } from './fixture';

const base = { source: demoSource, language: 'cpp' as const, context: demoContext, mode: 'hybrid' as const, maxOutputTokens: 2000 };

describe('mock review', () => {
  it('returns a labeled finding for the original fixture', async () => {
    const review = await analyzeMock(base, new AbortController().signal);
    expect(review.complexity.current.time).toBe('O(n²)');
    expect(review.findings[0]?.range).toEqual({ startLine: 5, endLine: 8 });
    expect(review.usage.provider).toBe('Local mock');
  });
  it('abstains on arbitrary input', async () => {
    const review = await analyzeMock({ ...base, source: 'int main() {}' }, new AbortController().signal);
    expect(review.complexity.current.time).toBe('Unknown');
    expect(review.findings).toHaveLength(0);
  });
  it('can be cancelled', async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(analyzeMock(base, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });
});
