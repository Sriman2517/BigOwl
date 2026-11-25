import { describe, expect, it, vi } from 'vitest';
import { isLeetCodeProblemUrl, routeToolbarClick } from './toolbarRouting';

describe('toolbar routing', () => {
  it('recognizes only HTTPS LeetCode problem URLs', () => {
    expect(isLeetCodeProblemUrl('https://leetcode.com/problems/two-sum/')).toBe(true);
    expect(isLeetCodeProblemUrl('https://leetcode.com/problemset/')).toBe(false);
    expect(isLeetCodeProblemUrl('https://other.example/problems/two-sum/')).toBe(false);
  });
  it('opens the side panel immediately on other websites', () => {
    const send = vi.fn();
    const open = vi.fn();
    routeToolbarClick({ id: 12, url: 'https://example.com/' }, send, open);
    expect(send).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledWith(12);
  });
  it('keeps the side panel closed after embedded activation acknowledgment', () => {
    const open = vi.fn();
    routeToolbarClick({ id: 12, url: 'https://leetcode.com/problems/two-sum/' }, (_id, reply) => {
      reply({ type: 'bigowl:activation-ack', activated: true });
    }, open);
    expect(open).not.toHaveBeenCalled();
  });
  it('falls back when the content script rejects or does not acknowledge activation', () => {
    for (const response of [undefined, { type: 'bigowl:activation-ack', activated: false }]) {
      const open = vi.fn();
      routeToolbarClick({ id: 12, url: 'https://leetcode.com/problems/two-sum/' }, (_id, reply) => reply(response), open);
      expect(open).toHaveBeenCalledWith(12);
    }
  });
});
