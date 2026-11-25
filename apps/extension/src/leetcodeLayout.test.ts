import { beforeEach, describe, expect, it, vi } from 'vitest';
import { findProblemLayout } from './leetcodeLayout';
import { pageFixture } from './leetcodeDomFixture';

beforeEach(() => { pageFixture(); });

describe('observed LeetCode layout guard', () => {
  it('selects the left pane and leaves the right editor separate', () => {
    const layout = findProblemLayout(document, '/problems/group-anagrams/description/');
    expect(layout?.leftContent.id).toBe('left-content');
    expect(layout?.submissionsButton.querySelector('#submissions_tab')).toBeTruthy();
  });
  it('fails closed on unrelated routes and missing tabs, but accepts compact width', () => {
    expect(findProblemLayout(document, '/contest/')).toBeNull();
    document.getElementById('submissions_tab')?.remove();
    expect(findProblemLayout(document, '/problems/group-anagrams/description/')).toBeNull();
    pageFixture();
    vi.spyOn(document.getElementById('left-bar')!, 'getBoundingClientRect').mockReturnValue({ left: 10, right: 500, width: 490 } as DOMRect);
    expect(findProblemLayout(document, '/problems/group-anagrams/description/')?.availableWidth).toBe(72);
  });
});
