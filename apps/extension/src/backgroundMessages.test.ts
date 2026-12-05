import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handlePrivilegedMessage, permittedSender } from './backgroundMessages';
import { KEY_REMOVE, KEY_SAVE, KEY_STATUS, KEY_VALIDATE, AI_ANALYZE } from './extensionMessages';
import type { AIProvider } from './provider';

const extensionId = 'example';
const origin = 'chrome-extension://example/';
const options = { id: extensionId, url: `${origin}options.html`, origin: 'chrome-extension://example' };
const wrapper = { id: extensionId, url: `${origin}embedded.html`, origin: 'chrome-extension://example', frameId: 2, tab: { id: 7 } };
const website = { id: extensionId, url: 'https://leetcode.com/problems/two-sum/', tab: { id: 1 } };
const sandbox = { id: extensionId, url: `${origin}review.html` };
const ai = { approach: { summary: 'Returns one.', suitability: 'Unexecuted.', assumptions: [] }, suggestedApproach: { summary: 'No change.', rationale: 'No demonstrated benefit.' }, codeQuality: { readability: 'Clear.', maintainability: 'Small.' }, optimizationSuggestions: [], complexity: { current: { time: 'O(1)', auxiliarySpace: 'O(1)', derivation: 'One return.', assumptions: [], confidence: 'tentative' } }, findings: [], edgeCases: [], hints: [] };
const request = { source: 'int f(){return 1;}', language: 'cpp' as const, context: '', transmissionConsent: true, provider: 'gemini' as const, model: 'gemini-test', maxOutputTokens: 2000 };

function area() {
  const values = new Map<string, unknown>();
  return { get: vi.fn(async (key: string) => ({ [key]: values.get(key) })), set: vi.fn(async (items: Record<string, unknown>) => { for (const [key, value] of Object.entries(items)) values.set(key, value); }), remove: vi.fn(async (key: string) => { values.delete(key); }), values };
}
let session: ReturnType<typeof area>;
let local: ReturnType<typeof area>;
let provider: AIProvider;
beforeEach(() => {
  session = area(); local = area();
  vi.stubGlobal('browser', { runtime: { id: extensionId, getURL: () => origin }, storage: { session, local } });
  provider = { models: vi.fn().mockResolvedValue(['gemini-test']), analyze: vi.fn().mockResolvedValue({ review: ai }) };
});
afterEach(() => vi.unstubAllGlobals());

describe('privileged message authorization', () => {
  it('accepts the trusted top-level options page even when Chrome supplies sender.tab', () => {
    const optionsTab = { ...options, origin: 'chrome-extension://example', frameId: 0, tab: { id: 12 } };
    expect(permittedSender(optionsTab, extensionId, origin, KEY_SAVE)).toBe(true);
  });
  it('rejects website content scripts, sandbox pages, spoofed extensions and key commands from the wrapper', async () => {
    for (const sender of [website, sandbox, { id: 'other', url: `${origin}options.html` }]) {
      expect(permittedSender(sender, extensionId, origin, KEY_STATUS)).toBe(false);
      expect(await handlePrivilegedMessage({ type: KEY_STATUS }, sender, provider)).toBeUndefined();
      expect(await handlePrivilegedMessage({ type: AI_ANALYZE, request }, sender, provider)).toBeUndefined();
    }
    expect(await handlePrivilegedMessage({ type: KEY_SAVE, key: 'stolen', remember: true }, wrapper, provider)).toBeUndefined();
    expect(permittedSender({ ...wrapper, origin: 'null' }, extensionId, origin, AI_ANALYZE)).toBe(false);
    expect(permittedSender({ ...wrapper, frameId: 0 }, extensionId, origin, AI_ANALYZE)).toBe(false);
    expect(permittedSender({ ...options, tab: { id: 7 } }, extensionId, origin, KEY_SAVE)).toBe(false);
    expect(provider.analyze).not.toHaveBeenCalled();
    expect(local.values.size).toBe(0);
  });
  it('saves, validates, replaces and removes without returning the key', async () => {
    const first = await handlePrivilegedMessage({ type: KEY_SAVE, key: 'session-secret', remember: false }, options, provider);
    expect(JSON.stringify(first)).not.toContain('session-secret');
    expect(session.values.get('geminiApiKey')).toBe('session-secret');
    const validated = await handlePrivilegedMessage({ type: KEY_VALIDATE }, options, provider);
    expect(validated).toMatchObject({ ok: true, models: ['gemini-test'] });
    expect(JSON.stringify(validated)).not.toContain('session-secret');
    const replaced = await handlePrivilegedMessage({ type: KEY_SAVE, key: 'local-secret', remember: true }, options, provider);
    expect(JSON.stringify(replaced)).not.toContain('local-secret');
    expect(local.values.get('geminiApiKey')).toBe('local-secret');
    expect(await handlePrivilegedMessage({ type: KEY_REMOVE }, options, provider)).toMatchObject({ ok: true, configured: false });
    expect(local.values.has('geminiApiKey')).toBe(false);
  });
  it('requires consent and configured credentials before invoking Gemini', async () => {
    expect(permittedSender(wrapper, extensionId, origin, AI_ANALYZE)).toBe(true);
    expect(await handlePrivilegedMessage({ type: AI_ANALYZE, request }, wrapper, provider)).toMatchObject({ ok: false, code: 'invalid_credentials' });
    await handlePrivilegedMessage({ type: KEY_SAVE, key: 'secret', remember: false }, options, provider);
    expect(await handlePrivilegedMessage({ type: AI_ANALYZE, request: { ...request, transmissionConsent: false } }, wrapper, provider)).toMatchObject({ ok: false, code: 'invalid_request' });
    expect(provider.analyze).not.toHaveBeenCalled();
    const result = await handlePrivilegedMessage({ type: AI_ANALYZE, request }, wrapper, provider);
    expect(result).toMatchObject({ ok: true, review: { status: 'completed' } });
    expect(JSON.stringify(result)).not.toContain('secret');
    expect(provider.analyze).toHaveBeenCalledOnce();
  });
  it('does not relay unexpected provider error text containing a credential', async () => {
    await handlePrivilegedMessage({ type: KEY_SAVE, key: 'secret-from-provider', remember: false }, options, provider);
    provider.analyze = vi.fn().mockRejectedValue(new Error('secret-from-provider'));
    const result = await handlePrivilegedMessage({ type: AI_ANALYZE, request }, wrapper, provider);
    expect(result).toMatchObject({ ok: false, code: 'analysis_failed' });
    expect(JSON.stringify(result)).not.toContain('secret-from-provider');
  });
});
