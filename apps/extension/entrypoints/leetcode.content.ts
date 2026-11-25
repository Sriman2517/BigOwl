import { activateEmbeddedReview, startLeetCodeIntegration } from '../src/leetcodeIntegration';
import { ACTIVATE_EMBEDDED, type ActivationAck } from '../src/toolbarRouting';

export default defineContentScript({
  matches: ['https://leetcode.com/problems/*'],
  runAt: 'document_idle',
  main(ctx) {
    console.info('[BigOwl] WXT content script executing', { pathname: location.pathname });
    const global = globalThis as typeof globalThis & { __bigOwlCleanup?: () => void };
    const onMessage = (message: unknown, sender: { id?: string }, sendResponse: (response: ActivationAck) => void) => {
      if (sender.id !== browser.runtime.id || !message || typeof message !== 'object' || (message as { type?: unknown }).type !== ACTIVATE_EMBEDDED) return;
      sendResponse({ type: 'bigowl:activation-ack', activated: activateEmbeddedReview(document) });
    };
    browser.runtime.onMessage.addListener(onMessage);
    let cleanup: (() => void) | undefined;
    const launch = () => {
      try {
        global.__bigOwlCleanup?.();
        cleanup = startLeetCodeIntegration(document, browser.runtime.getURL('/embedded.html'));
        global.__bigOwlCleanup = cleanup;
      } catch (error) {
        console.error('[BigOwl] content script initialization failed', error);
      }
    };
    if (document.body) launch();
    else {
      console.info('[BigOwl] waiting for DOMContentLoaded before mounting');
      document.addEventListener('DOMContentLoaded', launch, { once: true });
    }
    ctx.onInvalidated(() => {
      browser.runtime.onMessage.removeListener(onMessage);
      document.removeEventListener('DOMContentLoaded', launch);
      cleanup?.();
      if (global.__bigOwlCleanup === cleanup) delete global.__bigOwlCleanup;
    });
  },
});
