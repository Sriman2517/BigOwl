import { describe, expect, it, vi } from 'vitest';
import type { AnalysisRequest } from '@bigowl/contracts';
import { analyzeAI } from './analysisOrchestrator';

const request: AnalysisRequest = { source: 'int f(){\nreturn 1;\n}', language: 'cpp', context: '', transmissionConsent: true, provider: 'gemini', model: 'gemini-test', maxOutputTokens: 2000 };
const ai = { approach: { summary: 'Returns one.', suitability: 'Unexecuted review.', assumptions: [] },
  suggestedApproach: { summary: 'Keep direct return.', rationale: 'No supported improvement.' },
  codeQuality: { readability: 'Clear.', maintainability: 'Small.' }, optimizationSuggestions: [],
  complexity: { current: { time: 'O(1)', auxiliarySpace: 'O(1)', derivation: 'A single return.', assumptions: [], confidence: 'tentative' } },
  findings: [{ id: 'a', category: 'quality', severity: 'info', message: 'Review the name', rationale: 'It is generic.', range: { startLine: 99, endLine: 99 }, confidence: 'tentative' }],
  edgeCases: [], hints: [] };

describe('AI-only orchestration', () => {
  it('validates output and removes impossible source-line evidence', async () => {
    const review = await analyzeAI(request, async () => ({ review: ai, inputTokens: 20 }), new AbortController().signal);
    expect(review.status).toBe('completed');
    expect(review.complexity.current.time).toBe('O(1)');
    expect(review.findings[0]?.range).toBeUndefined();
    expect(review.usage.warnings[0]).toContain('out-of-range');
    expect(review.usage.inputTokens).toBe(20);
  });
  it('rejects malformed AI output rather than generating a fallback review', async () => {
    await expect(analyzeAI(request, async () => ({ review: {} }), new AbortController().signal)).rejects.toMatchObject({ code: 'bad_schema' });
  });
  it('marks provider-suggested edge cases as unexecuted without asking Gemini to assert execution', async () => {
    const response = { ...ai, suggestedApproach: undefined, edgeCases: [{ candidate: 'Empty input', rationale: 'Check the stated constraints.' }] };
    const review = await analyzeAI(request, async () => ({ review: response }), new AbortController().signal);
    expect(review.suggestedApproach).toBeUndefined();
    expect(review.edgeCases).toEqual([{ candidate: 'Empty input', rationale: 'Check the stated constraints.', executed: false }]);
  });
  it('propagates provider failure without a static or mock review', async () => {
    await expect(analyzeAI(request, async () => { throw new Error('network unavailable'); }, new AbortController().signal)).rejects.toThrow('network unavailable');
  });
  it('does not call the provider after cancellation', async () => {
    const controller = new AbortController(); controller.abort();
    const provider = vi.fn();
    await expect(analyzeAI(request, provider, controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(provider).not.toHaveBeenCalled();
  });
});
