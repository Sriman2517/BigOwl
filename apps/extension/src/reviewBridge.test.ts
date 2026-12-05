import { describe, expect, it } from 'vitest';
import { bridgePreferencesSchema, bridgeRequestSchema, isReviewMessageSource, BRIDGE_CHANNEL } from './reviewBridge';

const id = '01234567-89ab-4cde-8f01-23456789abcd';
const nonce = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

describe('sandbox review bridge boundary', () => {
  it('accepts only the mounted opaque-origin child window', () => {
    const frame = {} as Window;
    expect(isReviewMessageSource({ source: frame, origin: 'null' }, frame)).toBe(true);
    expect(isReviewMessageSource({ source: frame, origin: 'https://leetcode.com' }, frame)).toBe(false);
    expect(isReviewMessageSource({ source: window, origin: 'null' }, frame)).toBe(false);
  });
  it('limits bridge actions and rejects malformed or unconsented analysis', () => {
    expect(bridgeRequestSchema.safeParse({ channel: BRIDGE_CHANNEL, id, nonce, action: 'preferences' }).success).toBe(true);
    expect(bridgeRequestSchema.safeParse({ channel: BRIDGE_CHANNEL, id, nonce, action: 'key-read' }).success).toBe(false);
    expect(bridgeRequestSchema.safeParse({ channel: BRIDGE_CHANNEL, id, nonce, action: 'analyze', request: { source: 'int x;', language: 'cpp', context: '', transmissionConsent: false, provider: 'gemini', model: 'gemini-test', maxOutputTokens: 2000 } }).success).toBe(false);
    expect(bridgeRequestSchema.safeParse({ channel: BRIDGE_CHANNEL, id, nonce, action: 'settings', key: 'secret' }).success).toBe(false);
  });
  it('accepts only non-sensitive review preferences', () => {
    expect(bridgePreferencesSchema.safeParse({ model: 'gemini-test', maxOutputTokens: 1024 }).success).toBe(true);
    expect(bridgePreferencesSchema.safeParse({ model: 'gemini-test', maxOutputTokens: 1024, geminiApiKey: 'secret' }).success).toBe(false);
    expect(bridgePreferencesSchema.safeParse({ model: 'gemini-test', maxOutputTokens: '1024' }).success).toBe(false);
  });
});
