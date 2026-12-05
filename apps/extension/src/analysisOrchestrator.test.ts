import { describe, expect, it, vi } from 'vitest';
import type { AnalysisRequest, StaticFacts } from '@bigowl/contracts';
import { analyzeHybrid } from './analysisOrchestrator';

const request: AnalysisRequest = { source: 'int f(int n){for(int i=0;i<n;i++){} return 0;}', language: 'cpp', context: '', mode: 'hybrid', model: 'gemini-test', maxOutputTokens: 2000 };
const facts: StaticFacts = { schemaVersion: 1, analyzerVersion: 'test', language: 'cpp', observations: [{ message: 'Linear loop.', range: { startLine: 1, endLine: 1 } }], parseErrors: false, time: 'O(n)', auxiliarySpace: 'O(1)', confidence: 'supported', assumptions: [] };
const ai = { approach: { summary: 'Scans n items.', suitability: 'Unexecuted review.', assumptions: [] }, suggestedApproach: { summary: 'Consider one pass.', rationale: 'May reduce repeated work.' }, codeQuality: { readability: 'Names could be clearer.', maintainability: 'Small function.' }, optimizationSuggestions: ['Avoid repeated scans.'], complexity: { current: { time: 'O(n²)', auxiliarySpace: 'O(1)', derivation: 'AI estimate.', assumptions: [], confidence: 'tentative' } }, findings: [{ id: 'a', category: 'quality', severity: 'info', origin: 'ai', message: 'Clarify name', rationale: 'Readability.', range: { startLine: 99, endLine: 99 }, confidence: 'tentative' }], edgeCases: [], hints: [] };

describe('analysis orchestration', () => {
  it('flags static and AI disagreements and rejects out-of-range line evidence', async () => {
    const review = await analyzeHybrid(request, { staticAnalyze: async () => facts, aiAnalyze: async () => ({ review: ai }) }, new AbortController().signal);
    expect(review.usage.warnings.join(' ')).toContain('disagrees');
    expect(review.findings.find((finding) => finding.id === 'a')?.range).toBeUndefined();
  });
  it('returns static findings on unavailable provider or malformed response', async () => {
    const failed = await analyzeHybrid(request, { staticAnalyze: async () => facts, aiAnalyze: async () => { throw new Error('network'); } }, new AbortController().signal);
    expect(failed.status).toBe('partial');
    expect(failed.complexity.current.time).toBe('O(n)');
    const malformed = await analyzeHybrid(request, { staticAnalyze: async () => facts, aiAnalyze: async () => ({ review: {} }) }, new AbortController().signal);
    expect(malformed.status).toBe('partial');
  });
  it('does not call Gemini in static mode', async () => {
    const aiAnalyze = vi.fn();
    const review = await analyzeHybrid({ ...request, mode: 'static' }, { staticAnalyze: async () => facts, aiAnalyze }, new AbortController().signal);
    expect(review.status).toBe('static-only');
    expect(aiAnalyze).not.toHaveBeenCalled();
  });
  it('keeps supported static bounds prominent and syntax details expandable', async () => {
    const hashFacts: StaticFacts = { ...facts, time: 'O(n) expected', worstCaseTime: 'O(n²)', auxiliarySpace: 'O(n)', variables: [{ symbol: 'n', meaning: 'nums.size()' }], derivation: 'One scan with expected constant hash work.' };
    const review = await analyzeHybrid({ ...request, mode: 'static' }, { staticAnalyze: async () => hashFacts, aiAnalyze: vi.fn() }, new AbortController().signal);
    expect(review.complexity.current).toMatchObject({ time: 'O(n) expected', worstCaseTime: 'O(n²)', auxiliarySpace: 'O(n)' });
    expect(review.staticEvidence).toEqual(hashFacts.observations);
    expect(review.findings).toEqual([]);
  });
  it('keeps a justified AI estimate when the static rule abstains', async () => {
    const unknown: StaticFacts = { ...facts, time: 'Unknown', auxiliarySpace: 'Unknown', confidence: 'unknown', derivation: 'Unsupported loop' };
    const review = await analyzeHybrid(request, { staticAnalyze: async () => unknown, aiAnalyze: async () => ({ review: ai }) }, new AbortController().signal);
    expect(review.status).toBe('completed');
    expect(review.complexity.current.time).toBe('O(n²)');
    expect(review.findings.every((finding) => finding.origin === 'ai')).toBe(true);
    expect(review.usage.warnings.join(' ')).toContain('not statically verified');
  });
});
