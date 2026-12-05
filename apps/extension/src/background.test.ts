import { afterEach, describe, expect, it, vi } from 'vitest';
import { OPEN_SETTINGS } from './settingsMessage';

type Listener = (message: unknown, sender: object, sendResponse: (value: unknown) => void) => boolean | undefined;

async function startBackground() {
  vi.resetModules();
  let listener: Listener | undefined;
  const openOptionsPage = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('browser', {
    runtime: {
      id: 'example', getURL: (path: string) => `chrome-extension://example${path}`,
      openOptionsPage, onMessage: { addListener: (callback: Listener) => { listener = callback; } },
    },
    sidePanel: { setPanelBehavior: vi.fn().mockResolvedValue(undefined) },
    action: { onClicked: { addListener: vi.fn() } },
    storage: {
      session: { setAccessLevel: vi.fn().mockResolvedValue(undefined) },
      local: { setAccessLevel: vi.fn().mockResolvedValue(undefined), remove: vi.fn().mockResolvedValue(undefined) },
    },
  });
  vi.stubGlobal('defineBackground', (setup: () => void) => setup());
  await import('../entrypoints/background');
  if (!listener) throw new Error('Background listener was not registered');
  return { listener, openOptionsPage };
}

afterEach(() => vi.unstubAllGlobals());

describe('embedded settings navigation', () => {
  it('opens options for the trusted wrapper iframe inside a LeetCode tab', async () => {
    const { listener, openOptionsPage } = await startBackground();
    const reply = vi.fn();
    const sender = { id: 'example', url: 'chrome-extension://example/embedded.html', origin: 'chrome-extension://example', frameId: 2, tab: { id: 7 } };
    expect(listener({ type: OPEN_SETTINGS }, sender, reply)).toBe(true);
    await vi.waitFor(() => expect(openOptionsPage).toHaveBeenCalledOnce());
    expect(reply).toHaveBeenCalledWith({ opened: true });
  }, 15_000);

  it('rejects website, sandbox and spoofed settings requests', async () => {
    const { listener, openOptionsPage } = await startBackground();
    const reply = vi.fn();
    const senders = [
      { id: 'example', url: 'https://leetcode.com/problems/two-sum/', origin: 'https://leetcode.com', frameId: 0, tab: { id: 7 } },
      { id: 'example', url: 'chrome-extension://example/review.html', origin: 'null', frameId: 3, tab: { id: 7 } },
      { id: 'other', url: 'chrome-extension://example/embedded.html', origin: 'chrome-extension://example', frameId: 2, tab: { id: 7 } },
      { id: 'example', url: 'chrome-extension://example/embedded.html', origin: 'null', frameId: 2, tab: { id: 7 } },
    ];
    for (const sender of senders) expect(listener({ type: OPEN_SETTINGS }, sender, reply)).toBeUndefined();
    expect(openOptionsPage).not.toHaveBeenCalled();
    expect(reply).not.toHaveBeenCalled();
  });
});
