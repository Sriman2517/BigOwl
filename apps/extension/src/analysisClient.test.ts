import { afterEach, describe, expect, it, vi } from 'vitest';
import { analyzeRequest, loadAnalysisPreferences } from './analysisClient';
import { isSandboxedReview } from './reviewBridgeClient';
import { BRIDGE_CHANNEL } from './reviewBridge';
import { handlePrivilegedMessage } from './backgroundMessages';
import type { AIProvider } from './provider';

const bridge = vi.hoisted(() => vi.fn());
vi.mock('./reviewBridgeClient', async (importOriginal) => ({
  ...await importOriginal<typeof import('./reviewBridgeClient')>(),
  requestReviewBridge: bridge,
}));

const request = { source: 'int f(){return 1;}', language: 'cpp' as const, context: '', transmissionConsent: true as const, provider: 'gemini' as const, model: 'gemini-test', maxOutputTokens: 1024 };
const review = {
  schemaVersion: 2, analysisVersion: 'test', promptVersion: 'test', fingerprint: 'test', createdAt: '2026-01-01T00:00:00.000Z',
  source: request.source, language: request.language, title: '', context: '', status: 'completed',
  approach: { summary: 'Returns one.', suitability: 'Unexecuted.', assumptions: [] },
  complexity: { current: { time: 'O(1)', auxiliarySpace: 'O(1)', derivation: 'One return.', assumptions: [], confidence: 'tentative' } },
  findings: [], edgeCases: [], hints: [], usage: { provider: 'Gemini', model: 'gemini-test', cached: false, warnings: [] },
};

afterEach(() => { bridge.mockReset(); vi.unstubAllGlobals(); window.history.replaceState({}, '', '/'); document.body.innerHTML = ''; });

describe('analysis client routing', () => {
  it('gets non-sensitive preferences and dispatches analysis through the bridge in review.html even when a browser shim exists', async () => {
    window.history.replaceState({}, '', '/review.html');
    const storageGet = vi.fn(() => { throw new TypeError('storage unavailable in sandbox'); });
    const sendMessage = vi.fn();
    vi.stubGlobal('browser', { storage: { local: { get: storageGet } }, runtime: { sendMessage } });
    bridge.mockImplementation(async (action: string) => action === 'preferences'
      ? { model: 'gemini-test', maxOutputTokens: 1024 }
      : { ok: true, review });

    expect(isSandboxedReview()).toBe(true);
    expect(await loadAnalysisPreferences()).toEqual({ model: 'gemini-test', maxOutputTokens: 1024 });
    expect(await analyzeRequest(request, new AbortController().signal)).toEqual(review);
    expect(bridge.mock.calls.map(([action]) => action)).toEqual(['preferences', 'analyze']);
    expect(storageGet).not.toHaveBeenCalled();
    expect(sendMessage).not.toHaveBeenCalled();
  });

  it('retrieves saved configuration and dispatches a consented sandbox review through the trusted wrapper and background', async () => {
    window.history.replaceState({}, '', '/review.html');
    document.body.innerHTML = '<iframe id="review" title="BigOwl review"></iframe>';
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const values = new Map<string, unknown>([['geminiModel', 'gemini-test'], ['maxOutputTokens', 1024]]);
    const localGet = vi.fn(async (keys: string | string[]) => Object.fromEntries((Array.isArray(keys) ? keys : [keys]).map((key) => [key, values.get(key)])));
    const sessionGet = vi.fn(async (key: string) => ({ [key]: key === 'geminiApiKey' ? 'dummy-private-key' : undefined }));
    const provider: AIProvider = { models: vi.fn().mockResolvedValue(['gemini-test']), analyze: vi.fn().mockResolvedValue({ review: {
      approach: { summary: 'Returns one.', suitability: 'Unexecuted.', assumptions: [] },
      suggestedApproach: { summary: 'No change.', rationale: 'No supported improvement.' },
      codeQuality: { readability: 'Clear.', maintainability: 'Small.' }, optimizationSuggestions: [],
      complexity: { current: { time: 'O(1)', auxiliarySpace: 'O(1)', derivation: 'One return.', assumptions: [], confidence: 'tentative' } },
      findings: [], edgeCases: [], hints: [],
    } }) };
    const sender = { id: 'example', url: 'chrome-extension://example/embedded.html', origin: 'chrome-extension://example', frameId: 2, tab: { id: 7 } };
    const sendMessage = vi.fn((message: unknown) => handlePrivilegedMessage(message, sender, provider));
    vi.stubGlobal('browser', { runtime: { id: 'example', getURL: (path: string) => `chrome-extension://example${path}`, sendMessage },
      storage: { local: { get: localGet }, session: { get: sessionGet } } });
    await import('./embeddedBridge');
    const frame = document.querySelector('iframe')!;
    const nonce = new URL(frame.src).hash.slice(1);
    const responses: unknown[] = [];
    bridge.mockImplementation((action: string, analysis?: typeof request) => new Promise((resolve, reject) => {
      const id = crypto.randomUUID();
      const post = vi.spyOn(frame.contentWindow!, 'postMessage').mockImplementation((message: unknown) => {
        if (!message || typeof message !== 'object' || !('id' in message) || message.id !== id) return;
        post.mockRestore();
        responses.push(message);
        if ('ok' in message && message.ok && 'value' in message) resolve(message.value);
        else reject(new Error('Bridge rejected the request'));
      });
      window.dispatchEvent(new MessageEvent('message', { source: frame.contentWindow, origin: 'null', data: {
        channel: BRIDGE_CHANNEL, id, nonce, action, ...(action === 'analyze' ? { request: analysis } : {}),
      } }));
    }));

    const preferences = await loadAnalysisPreferences();
    expect(preferences).toEqual({ model: 'gemini-test', maxOutputTokens: 1024 });
    const result = await analyzeRequest({ ...request, ...preferences }, new AbortController().signal);
    expect(result.status).toBe('completed');
    expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ type: 'bigowl:ai-analyze', request: { ...request, ...preferences } });
    expect(provider.analyze).toHaveBeenCalledOnce();
    expect(responses).toHaveLength(2);
    expect(JSON.stringify(responses)).not.toContain('dummy-private-key');
    expect(JSON.stringify(info.mock.calls)).not.toContain('dummy-private-key');
    expect(localGet).toHaveBeenCalledWith(['geminiModel', 'maxOutputTokens']);
    info.mockRestore();
  });

  it('keeps the trusted side-panel preference and analysis path', async () => {
    window.history.replaceState({}, '', '/sidepanel.html');
    const storageGet = vi.fn().mockResolvedValue({ geminiModel: 'gemini-test', maxOutputTokens: 1024 });
    const sendMessage = vi.fn().mockResolvedValue({ ok: true, review });
    vi.stubGlobal('browser', { storage: { local: { get: storageGet } }, runtime: { sendMessage } });
    expect(isSandboxedReview()).toBe(false);
    expect(await loadAnalysisPreferences()).toEqual({ model: 'gemini-test', maxOutputTokens: 1024 });
    expect(await analyzeRequest(request, new AbortController().signal)).toEqual(review);
    expect(storageGet).toHaveBeenCalledExactlyOnceWith(['geminiModel', 'maxOutputTokens']);
    expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ type: 'bigowl:ai-analyze', request });
    expect(bridge).not.toHaveBeenCalled();
  });
});
