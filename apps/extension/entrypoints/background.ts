import { ACTIVATE_EMBEDDED, routeToolbarClick } from '../src/toolbarRouting';
import { OPEN_SETTINGS } from '../src/settingsMessage';
import { handlePrivilegedMessage, permittedSender, trustedEmbeddedSender } from '../src/backgroundMessages';
import { restrictCredentialStorage } from '../src/credentialStore';
import { diagnosticErrorKind, isCredentialOperation } from '../src/credentialDiagnostics';
import { AI_ANALYZE } from '../src/extensionMessages';

export default defineBackground(() => {
  void browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
  const storageReady = restrictCredentialStorage().then(() => {
    console.info('[BigOwl] credential storage access restricted');
    return true;
  }, (cause: unknown) => {
    console.error('[BigOwl] credential storage initialization failed', { errorKind: diagnosticErrorKind(cause) });
    return false;
  });
  browser.runtime.onMessage.addListener((message: unknown, sender, sendResponse: (response: unknown) => void) => {
    if (!message || typeof message !== 'object') return;
    const type = (message as { type?: unknown }).type;
    if (type === OPEN_SETTINGS) {
      const wrapper = trustedEmbeddedSender(sender, browser.runtime.id, browser.runtime.getURL('/'));
      if (!wrapper) return;
      void browser.runtime.openOptionsPage().then(() => sendResponse({ opened: true })).catch(() => sendResponse({ opened: false }));
      return true;
    }
    const extensionUrl = browser.runtime.getURL('/');
    const authorized = typeof type === 'string' && permittedSender(sender, browser.runtime.id, extensionUrl, type);
    if (type === AI_ANALYZE) console.info('[BigOwl] analysis message received', { authorized, fromEmbeddedWrapper: trustedEmbeddedSender(sender, browser.runtime.id, extensionUrl) });
    if (isCredentialOperation(type)) console.info('[BigOwl] credential message received', {
      operation: type, authorized,
      idMatches: sender.id === browser.runtime.id,
      urlMatches: sender.url === `${extensionUrl}options.html`,
      originMatches: sender.origin === extensionUrl.slice(0, -1),
      frameId: sender.frameId ?? null,
      tabAttached: !!sender.tab,
    });
    if (!authorized) return;
    void storageReady.then(async (ready) => {
      if (!ready) return { ok: false, code: 'storage_unavailable', message: 'Chrome credential storage is unavailable. Reload BigOwl and retry.' };
      return handlePrivilegedMessage(message, sender);
    }).then((response) => {
      if (isCredentialOperation(type)) console.info('[BigOwl] credential message replied', { operation: type, outcome: response && typeof response === 'object' && 'ok' in response && response.ok === true ? 'ok' : 'error' });
      if (type === AI_ANALYZE) console.info('[BigOwl] analysis message replied', { outcome: response && typeof response === 'object' && 'ok' in response && response.ok === true ? 'ok' : 'error' });
      sendResponse(response ?? { ok: false, code: 'invalid_request', message: 'BigOwl could not process this request.' });
    }).catch((cause: unknown) => {
      console.error('[BigOwl] background message failed', { operation: isCredentialOperation(type) ? type : type === AI_ANALYZE ? 'ai-analyze' : 'other', errorKind: diagnosticErrorKind(cause) });
      sendResponse({ ok: false, code: 'storage_unavailable', message: 'Chrome credential storage is unavailable. Reload BigOwl and retry.' });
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
