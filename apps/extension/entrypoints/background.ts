import { ACTIVATE_EMBEDDED, routeToolbarClick } from '../src/toolbarRouting';
import { OPEN_SETTINGS } from '../src/settingsMessage';

export default defineBackground(() => {
  void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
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
