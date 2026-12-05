import { describe, expect, it } from 'vitest';
import { aiResponseSchema, analysisRequestSchema, reviewSchema, sourceRangeSchema } from './index';

describe('shared contracts', () => {
  it('rejects oversized source instead of truncating it', () => {
    expect(analysisRequestSchema.safeParse({ source: 'x'.repeat(32 * 1024 + 1), language: 'cpp', context: '', mode: 'hybrid', maxOutputTokens: 2000 }).success).toBe(false);
  });
  it('rejects reversed evidence ranges', () => {
    expect(sourceRangeSchema.safeParse({ startLine: 8, endLine: 5 }).success).toBe(false);
  });
  it('rejects reviews with more than three hints', () => {
    const minimal = { schemaVersion: 1, analyzerVersion: 'test', promptVersion: 'test', fingerprint: 'test', createdAt: new Date().toISOString(), source: 'x', language: 'cpp', title: 'T', context: '', status: 'completed', approach: { summary: '', suitability: '', assumptions: [] }, complexity: { current: { time: 'Unknown', auxiliarySpace: 'Unknown', derivation: '', assumptions: [], confidence: 'unknown' } }, findings: [], edgeCases: [], hints: ['a', 'b', 'c', 'd'], usage: { provider: 'mock', model: 'mock', cached: false, warnings: [] } };
    expect(reviewSchema.safeParse(minimal).success).toBe(false);
  });
  it('requires suggested approach, code quality and optimization fields in AI output', () => {
    const value = { approach: { summary: 'Scan.', suitability: 'Unknown.', assumptions: [] }, complexity: { current: { time: 'Unknown', auxiliarySpace: 'Unknown', derivation: 'Insufficient evidence.', assumptions: [], confidence: 'unknown' } }, findings: [], edgeCases: [], hints: [] };
    expect(aiResponseSchema.safeParse(value).success).toBe(false);
    expect(aiResponseSchema.safeParse({ ...value, suggestedApproach: { summary: 'Unknown', rationale: 'No constraints.' }, codeQuality: { readability: 'Readable.', maintainability: 'Unknown.' }, optimizationSuggestions: [] }).success).toBe(true);
  });
});
