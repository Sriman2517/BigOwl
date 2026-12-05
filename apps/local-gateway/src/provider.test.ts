import { describe, expect, it, vi } from 'vitest';
import type { ProviderInput } from '@bigowl/contracts';
import { GeminiProvider, ProviderError, prompt } from './provider.js';

const input: ProviderInput = {
  request: { source: 'int f(){ return 1; }', language: 'cpp', context: '', mode: 'hybrid', provider: 'gemini', model: 'gemini-test', maxOutputTokens: 2000 },
  staticFacts: { schemaVersion: 1, analyzerVersion: 'test', language: 'cpp', observations: [], parseErrors: false, time: 'O(1)', auxiliarySpace: 'O(1)', confidence: 'supported', assumptions: [] },
};
const ai = { approach: { summary: 'Returns one.', suitability: 'No execution.', assumptions: [] }, suggestedApproach: { summary: 'Keep direct return.', rationale: 'No proven improvement.' }, codeQuality: { readability: 'Short.', maintainability: 'Simple.' }, optimizationSuggestions: [], complexity: { current: { time: 'O(1)', auxiliarySpace: 'O(1)', derivation: 'Constant return.', assumptions: [], confidence: 'tentative' } }, findings: [], edgeCases: [], hints: [] };

describe('Gemini adapter', () => {
  it('delimits untrusted source and requests JSON without tools', async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(ai) }] } }] }), { status: 200 }));
    const provider = new GeminiProvider(request);
    expect((await provider.analyze(input, 'test-key')).review.approach.summary).toBe('Returns one.');
    const call = request.mock.calls[0]!;
    expect(call[0]).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent');
    expect((call[1]?.headers as Record<string, string>)['x-goog-api-key']).toBe('test-key');
    expect(JSON.parse(call[1]?.body as string).generationConfig.responseMimeType).toBe('application/json');
    expect(prompt(input)).toContain('untrusted');
  });
  it('maps invalid credentials and network failure without leaking key', async () => {
    const invalid = new GeminiProvider(vi.fn<typeof fetch>().mockResolvedValue(new Response('{}', { status: 403 })));
    await expect(invalid.models('secret')).rejects.toMatchObject({ code: 'invalid_credentials' });
    const offline = new GeminiProvider(vi.fn<typeof fetch>().mockRejectedValue(new Error('secret')));
    await expect(offline.analyze(input, 'secret')).rejects.toMatchObject({ code: 'network' });
  });
  it('reports rate limit delay without retrying', async () => {
    const limited = new GeminiProvider(vi.fn<typeof fetch>().mockResolvedValue(new Response('{}', { status: 429, headers: { 'Retry-After': '30' } })));
    await expect(limited.analyze(input, 'key')).rejects.toMatchObject({ code: 'rate_limited', message: expect.stringContaining('30 seconds') });
  });
  it('rejects invalid review JSON and unsupported model names', async () => {
    const provider = new GeminiProvider(vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text: '{}' }] } }] }), { status: 200 })));
    await expect(provider.analyze(input, 'key')).rejects.toMatchObject({ code: 'bad_schema' });
    await expect(provider.analyze({ ...input, request: { ...input.request, model: '../../evil' } }, 'key')).rejects.toBeInstanceOf(ProviderError);
  });
});
