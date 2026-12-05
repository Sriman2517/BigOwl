import { ACTIVATE_EMBEDDED, routeToolbarClick } from '../src/toolbarRouting';
import { OPEN_SETTINGS } from '../src/settingsMessage';
import { AI_ANALYZE, gatewayRequest, type AIAnalyzeMessage, type GatewayReview } from '../src/gatewayClient';
import { providerInputSchema } from '@bigowl/contracts';
import { analyzeHybrid } from '../src/analysisOrchestrator';

export default defineBackground(() => {
  void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
  void browser.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
  browser.runtime.onMessage.addListener((message: unknown, sender, sendResponse: (response: unknown) => void) => {
    if (sender.id !== browser.runtime.id || !sender.url?.startsWith(browser.runtime.getURL('')) || !message || typeof message !== 'object' || (message as { type?: unknown }).type !== AI_ANALYZE) return;
    const parsed = providerInputSchema.safeParse((message as AIAnalyzeMessage).input);
    if (!parsed.success) { sendResponse({ ok: false, code: 'invalid_request', message: 'Analysis request is invalid.' }); return; }
    void analyzeHybrid(parsed.data.request, {
      staticAnalyze: async () => parsed.data.staticFacts,
      aiAnalyze: async (request, facts) => gatewayRequest<GatewayReview>('/v1/analysis', 'POST', { request, staticFacts: facts }),
    }, new AbortController().signal)
      .then((review) => sendResponse({ ok: true, review }))
      .catch((cause: unknown) => sendResponse({ ok: false, code: cause instanceof Error && 'code' in cause ? cause.code : 'gateway_error', message: cause instanceof Error ? cause.message : 'Gateway request failed.' }));
    return true;
  });
  browser.runtime.onMessage.addListener((message: unknown, sender, sendResponse: (response: { opened: boolean }) => void) => {
    if (sender.id !== browser.runtime.id || !sender.tab || !message || typeof message !== 'object' || (message as { type?: unknown }).type !== OPEN_SETTINGS) return;
    void browser.runtime.openOptionsPage()
      .then(() => sendResponse({ opened: true }))
      .catch((error) => {
        console.error('[BigOwl] settings page failed to open', error);
        sendResponse({ opened: false });
      });
    return true;
  });
  browser.action.onClicked.addListener((tab) => {
    const openSidePanel = (tabId: number) => {
      // Call immediately from the toolbar gesture or the activation callback.
      void browser.sidePanel.open({ tabId }).catch((error) => console.error('[BigOwl] side panel fallback failed', error));
    };
    routeToolbarClick(tab, (tabId, reply) => {
      browser.tabs.sendMessage(tabId, { type: ACTIVATE_EMBEDDED }, (response: unknown) => {
        // Read lastError so a missing content script becomes an acknowledged fallback.
        if (browser.runtime.lastError) console.info('[BigOwl] embedded activation unavailable', browser.runtime.lastError.message);
        reply(response);
      });
    }, openSidePanel);
  });
});
