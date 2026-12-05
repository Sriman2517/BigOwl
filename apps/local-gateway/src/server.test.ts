import { describe, expect, it, vi } from 'vitest';
import { createServer, type KeyStore } from './server.js';
import type { AIProvider } from './provider.js';

const origin = 'chrome-extension://abcdefghijklmnopabcdefghijklmnop';
const headers = { host: '127.0.0.1:48183', origin, authorization: 'Bearer test-pairing-token', 'content-type': 'application/json' };

describe('local gateway boundary', () => {
  it('requires exact Origin, Host and pairing token; never returns a stored key', async () => {
    let key: string | null = null;
    const keys: KeyStore = { get: async () => key, set: async (value) => { key = value; }, remove: async () => { key = null; } };
    const provider: AIProvider = { models: vi.fn().mockResolvedValue(['gemini-test']), analyze: vi.fn() };
    const app = createServer({ token: 'test-pairing-token', extensionId: 'abcdefghijklmnopabcdefghijklmnop', keys, provider });
    expect((await app.inject({ method: 'GET', url: '/v1/providers', headers: { ...headers, origin: 'https://leetcode.com' } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'GET', url: '/v1/providers', headers: { ...headers, host: 'evil.test' } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'GET', url: '/v1/providers', headers: { ...headers, authorization: 'Bearer wrong' } })).statusCode).toBe(401);
    const serviceWorkerHeaders = { host: headers.host, authorization: headers.authorization };
    expect((await app.inject({ method: 'GET', url: '/v1/providers', headers: serviceWorkerHeaders })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/v1/providers/gemini/validate', headers: { host: headers.host, origin: headers.origin, authorization: headers.authorization } })).statusCode).toBe(401);
    expect((await app.inject({ method: 'PUT', url: '/v1/providers/gemini/credentials', headers, payload: { key: 'x'.repeat(100_000) } })).statusCode).toBe(413);
    const saved = await app.inject({ method: 'PUT', url: '/v1/providers/gemini/credentials', headers, payload: { key: 'test-only-secret-1234567890' } });
    expect(saved.statusCode).toBe(200);
    expect(saved.body).not.toContain('test-only-secret');
    const listed = await app.inject({ method: 'GET', url: '/v1/providers', headers });
    expect(listed.json()).toEqual({ configured: true });
    await app.close();
  });
  it('accepts only AI requests and passes user input to the selected provider', async () => {
    const keys: KeyStore = { get: async () => 'test-key', set: async () => {}, remove: async () => {} };
    const analyze = vi.fn().mockResolvedValue({ review: { approach: { summary: 'One return.' } } });
    const provider: AIProvider = { models: vi.fn().mockResolvedValue(['gemini-test']), analyze };
    const app = createServer({ token: 'test-pairing-token', extensionId: 'abcdefghijklmnopabcdefghijklmnop', keys, provider });
    const request = { source: 'int f(){return 1;}', language: 'cpp', context: 'Return one.', transmissionConsent: true, provider: 'gemini', model: 'gemini-test', maxOutputTokens: 2000 };
    expect((await app.inject({ method: 'POST', url: '/v1/analysis', headers, payload: { request: { ...request, transmissionConsent: false } } })).statusCode).toBe(400);
    const invalid = await app.inject({ method: 'POST', url: '/v1/analysis', headers, payload: { request, staticFacts: {} } });
    expect(invalid.statusCode).toBe(400);
    const response = await app.inject({ method: 'POST', url: '/v1/analysis', headers, payload: { request } });
    expect(response.statusCode).toBe(200);
    expect(analyze).toHaveBeenCalledWith(request, 'test-key');
    expect(response.body).not.toContain('test-key');
    await app.close();
  });
});
