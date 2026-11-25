import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { activateEmbeddedReview, startLeetCodeIntegration } from './leetcodeIntegration';
import { pageFixture } from './leetcodeDomFixture';

let cleanup: (() => void) | undefined;
const path = '/problems/group-anagrams/description/';
const embeddedUrl = 'chrome-extension://example/embedded.html';

beforeEach(() => { history.replaceState({}, '', path); pageFixture(); });
afterEach(() => { cleanup?.(); cleanup = undefined; });

describe('LeetCode integration lifecycle', () => {
  it('shows review over the left pane, then restores native content on tab click', () => {
    cleanup = startLeetCodeIntegration(document, embeddedUrl);
    const tab = document.querySelector('#bigowl-extension-tab') as HTMLElement;
    const panel = document.getElementById('bigowl-extension-panel')!;
    const button = tab.shadowRoot?.querySelector('button') as HTMLButtonElement;
    expect(tab.previousElementSibling?.querySelector('#submissions_tab')).toBeTruthy();
    expect(panel.parentElement?.id).toBe('layout');
    expect(panel.parentElement?.lastElementChild).toBe(panel);
    expect(panel.style.top).toBe('36px');
    expect(panel.style.width).toBe('626px');
    expect(document.getElementById('native-editor')?.parentElement?.id).toBe('layout');
    button.click();
    expect(panel.hidden).toBe(false);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(panel.querySelector('iframe')?.src).toBe(embeddedUrl);
    (document.getElementById('description_tab') as HTMLElement).click();
    expect(panel.hidden).toBe(true);
    expect(document.getElementById('native-description')).toBeTruthy();
    button.click();
    expect(panel.hidden).toBe(false);
  });
  it('avoids duplicate tabs and cleans up after SPA rerender and route exit', async () => {
    cleanup = startLeetCodeIntegration(document, embeddedUrl);
    const duplicateCleanup = startLeetCodeIntegration(document, embeddedUrl);
    expect(document.querySelectorAll('#bigowl-extension-tab')).toHaveLength(1);
    duplicateCleanup();
    pageFixture();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(document.querySelectorAll('#bigowl-extension-tab')).toHaveLength(1);
    history.replaceState({}, '', '/contest/');
    window.dispatchEvent(new Event('popstate'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(document.querySelector('#bigowl-extension-tab')).toBeNull();
    expect(document.querySelector('#bigowl-extension-panel')).toBeNull();
  });
  it('mounts a compact tab and restores overflow styles on teardown', () => {
    const bar = document.getElementById('left-bar')!;
    vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue({ width: 440 } as DOMRect);
    const tabs = document.getElementById('left-tabs')!;
    cleanup = startLeetCodeIntegration(document, embeddedUrl);
    const tab = document.getElementById('bigowl-extension-tab')!;
    expect(tab.dataset.compact).toBe('true');
    expect(tabs.style.overflowX).toBe('auto');
    expect(document.getElementById('native-editor')).toBeTruthy();
    cleanup();
    cleanup = undefined;
    expect(tabs.style.overflowX).toBe('');
    expect(document.getElementById('bigowl-extension-tab')).toBeNull();
  });
  it('sends theme only after the embedded React page reports ready', () => {
    cleanup = startLeetCodeIntegration(document, embeddedUrl);
    const frame = document.querySelector<HTMLIFrameElement>('#bigowl-extension-panel iframe')!;
    const send = vi.spyOn(frame.contentWindow!, 'postMessage');
    const button = document.querySelector<HTMLElement>('#bigowl-extension-tab')!.shadowRoot!.querySelector('button')!;
    button.click();
    expect(send).not.toHaveBeenCalled();
    window.dispatchEvent(new MessageEvent('message', {
      source: frame.contentWindow,
      origin: 'chrome-extension://example',
      data: { type: 'bigowl:ready' },
    }));
    expect(send).toHaveBeenCalledWith({ type: 'bigowl:theme', dark: false }, 'chrome-extension://example');
  });
  it('routes Settings only from its own embedded frame through the extension runtime', async () => {
    const sendMessage = vi.fn().mockResolvedValue({ opened: true });
    vi.stubGlobal('browser', { runtime: { sendMessage } });
    try {
      cleanup = startLeetCodeIntegration(document, embeddedUrl);
      const frame = document.querySelector<HTMLIFrameElement>('#bigowl-extension-panel iframe')!;
      const request = (origin: string, source: MessageEventSource | null) => window.dispatchEvent(new MessageEvent('message', {
        source, origin, data: { type: 'bigowl:open-settings' },
      }));
      request('https://leetcode.com', frame.contentWindow);
      request('chrome-extension://example', window);
      expect(sendMessage).not.toHaveBeenCalled();
      request('chrome-extension://example', frame.contentWindow);
      expect(sendMessage).toHaveBeenCalledExactlyOnceWith({ type: 'bigowl:open-settings' });
      await Promise.resolve();
    } finally {
      vi.unstubAllGlobals();
    }
  });
  it('opens on mouse press and stays open when FlexLayout replaces the tab node', async () => {
    cleanup = startLeetCodeIntegration(document, embeddedUrl);
    const oldTab = document.getElementById('bigowl-extension-tab')!;
    const button = oldTab.shadowRoot!.querySelector('button')!;
    button.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true, button: 0 }));
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, button: 0, detail: 1 }));
    expect(document.getElementById('bigowl-extension-panel')?.hidden).toBe(false);
    pageFixture();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(document.getElementById('bigowl-extension-tab')).not.toBe(oldTab);
    expect(document.getElementById('bigowl-extension-panel')?.hidden).toBe(false);
    (document.getElementById('description_tab') as HTMLElement).click();
    expect(document.getElementById('bigowl-extension-panel')?.hidden).toBe(true);
  });
  it('activates the mounted review idempotently for a toolbar message', () => {
    expect(activateEmbeddedReview(document)).toBe(false);
    cleanup = startLeetCodeIntegration(document, embeddedUrl);
    const panel = document.getElementById('bigowl-extension-panel')!;
    vi.spyOn(panel, 'getBoundingClientRect').mockReturnValue({ width: 626, height: 600 } as DOMRect);
    expect(activateEmbeddedReview(document)).toBe(true);
    expect(panel.hidden).toBe(false);
    expect(activateEmbeddedReview(document)).toBe(true);
    expect(panel.hidden).toBe(false);
  });
  it.each(['description', 'editorial', 'solutions', 'submissions'])('closes on pointerdown of an already-selected %s tab without swallowing native input', (nativeTab) => {
    const native = document.getElementById(`${nativeTab}_tab`)!;
    document.querySelector('.flexlayout__tab_button--selected')?.classList.remove('flexlayout__tab_button--selected');
    native.closest('.flexlayout__tab_button')?.classList.add('flexlayout__tab_button--selected');
    const nativeHandler = vi.fn();
    native.addEventListener('pointerdown', nativeHandler);
    cleanup = startLeetCodeIntegration(document, embeddedUrl);
    const bigowl = document.querySelector<HTMLElement>('#bigowl-extension-tab')!.shadowRoot!.querySelector('button')!;
    const panel = document.getElementById('bigowl-extension-panel')!;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      bigowl.click();
      expect(panel.hidden).toBe(false);
      expect(bigowl.getAttribute('aria-pressed')).toBe('true');
      native.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, composed: true, button: 0 }));
      expect(panel.hidden).toBe(true);
      expect(bigowl.getAttribute('aria-pressed')).toBe('false');
    }
    expect(nativeHandler).toHaveBeenCalledTimes(2);
    expect(document.getElementById('native-editor')).toBeTruthy();
  });
});
