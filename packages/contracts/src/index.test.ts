import { describe, expect, it } from 'vitest';
import { aiResponseSchema, analysisRequestSchema, reviewSchema, sourceRangeSchema } from './index';

const request = { source: 'int f(){return 1;}', language: 'cpp', context: '', transmissionConsent: true, provider: 'gemini', model: 'gemini-test', maxOutputTokens: 2000 };

describe('shared AI contracts', () => {
  it('rejects oversized source instead of truncating it', () => {
    expect(analysisRequestSchema.safeParse({ ...request, source: 'x'.repeat(32 * 1024 + 1) }).success).toBe(false);
  });
  it('rejects removed analysis modes and unselected models', () => {
    expect(analysisRequestSchema.safeParse({ ...request, mode: 'static' }).success).toBe(false);
    expect(analysisRequestSchema.safeParse({ ...request, model: '' }).success).toBe(false);
    expect(analysisRequestSchema.safeParse({ ...request, provider: 'other' }).success).toBe(false);
    expect(analysisRequestSchema.safeParse({ ...request, transmissionConsent: false }).success).toBe(false);
  });
  it('rejects reversed evidence ranges', () => {
    expect(sourceRangeSchema.safeParse({ startLine: 8, endLine: 5 }).success).toBe(false);
  });
  it('rejects reviews with more than three hints', () => {
    const minimal = { schemaVersion: 2, analysisVersion: 'test', promptVersion: 'test', fingerprint: 'test', createdAt: new Date().toISOString(), source: 'x', language: 'cpp', title: 'T', context: '', status: 'completed', approach: { summary: '', suitability: '', assumptions: [] }, complexity: { current: { time: 'Unknown', auxiliarySpace: 'Unknown', derivation: '', assumptions: [], confidence: 'unknown' } }, findings: [], edgeCases: [], hints: ['a', 'b', 'c', 'd'], usage: { provider: 'Gemini', model: 'test', cached: false, warnings: [] } };
    expect(reviewSchema.safeParse(minimal).success).toBe(false);
  });
  it('requires useful review fields without forcing a suggested approach', () => {
    const value = { approach: { summary: 'Scan.', suitability: 'Unknown.', assumptions: [] }, complexity: { current: { time: 'Unknown', auxiliarySpace: 'Unknown', derivation: 'Insufficient evidence.', assumptions: [], confidence: 'unknown' } }, findings: [], edgeCases: [], hints: [] };
    expect(aiResponseSchema.safeParse(value).success).toBe(false);
    expect(aiResponseSchema.safeParse({ ...value, codeQuality: { readability: 'Readable.', maintainability: 'Unknown.' }, optimizationSuggestions: [] }).success).toBe(true);
  });
  it('rejects the eight field-shape and enum issues observed in a parsed Gemini review', () => {
    const malformed = {
      approach: { summary: 'Scans the vector.', suitability: 'Unverified.', assumptions: 'Hashing is expected constant time' },
      codeQuality: { readability: 'Readable.', maintainability: 'Small.' }, optimizationSuggestions: [],
      complexity: {
        current: { time: 'O(n)', auxiliarySpace: 'O(n)', derivation: 'One scan.', assumptions: 'None', confidence: 'high' },
        suggested: { time: 'O(n)', auxiliarySpace: 'O(n)', derivation: 'Same approach.', assumptions: 'None', confidence: 'medium' },
      },
      findings: [{ id: 'f1', category: 'performance', severity: 'medium', message: 'Check lookup.', rationale: 'Expected constant time.', confidence: 'tentative' }],
      edgeCases: [], hints: [],
    };
    const parsed = aiResponseSchema.safeParse(malformed);
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    expect(parsed.error.issues.map(({ path, code }) => ({ path: path.join('.'), code }))).toEqual([
      { path: 'approach.assumptions', code: 'invalid_type' },
      { path: 'approach.assumptions', code: 'too_big' },
      { path: 'complexity.current.assumptions', code: 'invalid_type' },
      { path: 'complexity.current.confidence', code: 'invalid_value' },
      { path: 'complexity.suggested.assumptions', code: 'invalid_type' },
      { path: 'complexity.suggested.confidence', code: 'invalid_value' },
      { path: 'findings.0.category', code: 'invalid_value' },
      { path: 'findings.0.severity', code: 'invalid_value' },
    ]);
  });
});
