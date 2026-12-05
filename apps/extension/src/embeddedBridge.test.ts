import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BRIDGE_CHANNEL } from './reviewBridge';

const id = '01234567-89ab-4cde-8f01-23456789abcd';
const reviewRequest = { source: 'int f(){return 1;}', language: 'cpp', context: '', transmissionConsent: true, provider: 'gemini', model: 'gemini-test', maxOutputTokens: 2000 };
let sendMessage: ReturnType<typeof vi.fn>;

beforeEach(async () => {
  vi.resetModules();
  document.body.innerHTML = '<iframe id="review" title="BigOwl review"></iframe>';
  sendMessage = vi.fn().mockResolvedValue({ ok: true, review: { status: 'completed' } });
  vi.stubGlobal('browser', { runtime: { getURL: (path: string) => `chrome-extension://example${path}`, sendMessage }, storage: { local: { get: vi.fn().mockResolvedValue({}) } } });
  await import('./embeddedBridge');
});
afterEach(() => { vi.unstubAllGlobals(); document.body.innerHTML = ''; });

describe('embedded wrapper bridge', () => {
  it('rejects website, wrong-origin and unauthorized credential requests', () => {
    const frame = document.querySelector('iframe')!;
    const nonce = new URL(frame.src).hash.slice(1);
    const request = { channel: BRIDGE_CHANNEL, id, nonce, action: 'analyze', request: reviewRequest };
    window.dispatchEvent(new MessageEvent('message', { source: window, origin: 'https://leetcode.com', data: request }));
    window.dispatchEvent(new MessageEvent('message', { source: frame.contentWindow, origin: 'https://evil.example', data: request }));
    window.dispatchEvent(new MessageEvent('message', { source: frame.contentWindow, origin: 'null', data: { channel: BRIDGE_CHANNEL, id, nonce, action: 'key-read' } }));
    window.dispatchEvent(new MessageEvent('message', { source: frame.contentWindow, origin: 'null', data: { ...request, nonce: crypto.randomUUID() } }));
    window.dispatchEvent(new MessageEvent('message', { source: window, origin: 'https://leetcode.com', data: { channel: BRIDGE_CHANNEL, id, nonce, action: 'settings' } }));
    expect(sendMessage).not.toHaveBeenCalled();
  });
  it('forwards settings navigation only from its opaque-origin child', async () => {
    const frame = document.querySelector('iframe')!;
    const nonce = new URL(frame.src).hash.slice(1);
    sendMessage.mockResolvedValue({ opened: true });
    const postMessage = vi.spyOn(frame.contentWindow!, 'postMessage');
    window.dispatchEvent(new MessageEvent('message', { source: frame.contentWindow, origin: 'null', data: { channel: BRIDGE_CHANNEL, id, nonce, action: 'settings' } }));
    await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ type: 'bigowl:open-settings' }));
    expect(postMessage).toHaveBeenCalledWith({ channel: BRIDGE_CHANNEL, id, nonce, ok: true, value: { opened: true } }, '*');
  });
  it('forwards a valid consented analysis only from its sandbox child', async () => {
    const frame = document.querySelector('iframe')!;
    const nonce = new URL(frame.src).hash.slice(1);
    window.dispatchEvent(new MessageEvent('message', { source: frame.contentWindow, origin: 'null', data: { channel: BRIDGE_CHANNEL, id, nonce, action: 'analyze', request: reviewRequest } }));
    await vi.waitFor(() => expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ type: 'bigowl:ai-analyze', request: reviewRequest }));
  });
});
