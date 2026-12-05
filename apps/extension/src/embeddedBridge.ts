import { bridgeRequestSchema, BRIDGE_CHANNEL, isReviewMessageSource } from './reviewBridge';
import { AI_ANALYZE, BUDGET_KEY, MODEL_KEY } from './extensionMessages';
import { OPEN_SETTINGS } from './settingsMessage';
import { diagnosticErrorKind } from './credentialDiagnostics';

const child = document.getElementById('review') as HTMLIFrameElement | null;
if (!child) throw new Error('BigOwl review frame is missing');
document.documentElement.style.cssText = 'width:100%;height:100%;margin:0;overflow:hidden';
document.body.style.cssText = 'width:100%;height:100%;margin:0;overflow:hidden';
child.style.cssText = 'display:block;width:100%;height:100%;border:0';
const nonce = crypto.randomUUID();
child.src = `${browser.runtime.getURL('/review.html')}#${nonce}`;
let childReady = false;
let pageDark = false;

function sendTheme() {
  if (childReady) child!.contentWindow?.postMessage({ type: 'bigowl:theme', dark: pageDark }, '*');
}

window.addEventListener('message', (event) => {
  if (event.source === window.parent && event.origin === 'https://leetcode.com') {
    if (event.data?.type === 'bigowl:theme' && typeof event.data.dark === 'boolean') {
      pageDark = event.data.dark;
      sendTheme();
    }
    return;
  }
  if (!isReviewMessageSource(event, child.contentWindow)) return;
  if (event.data?.type === 'bigowl:ready' && event.data.nonce === nonce) {
    childReady = true;
    window.parent.postMessage({ type: 'bigowl:ready' }, 'https://leetcode.com');
    sendTheme();
    return;
  }
  const parsed = bridgeRequestSchema.safeParse(event.data);
  if (!parsed.success || parsed.data.nonce !== nonce) return;
  const request = parsed.data;
  const reply = (value: unknown) => child.contentWindow?.postMessage({ channel: BRIDGE_CHANNEL, id: request.id, nonce, ok: true, value }, '*');
  const fail = (cause: unknown) => {
    console.warn('[BigOwl] embedded bridge request failed', { action: request.action, errorKind: diagnosticErrorKind(cause) });
    child.contentWindow?.postMessage({ channel: BRIDGE_CHANNEL, id: request.id, nonce, ok: false, code: 'bridge_failed', message: 'BigOwl could not complete the request. Reload the extension and retry.' }, '*');
  };
  console.info('[BigOwl] embedded bridge request accepted', { action: request.action });
  void (async () => {
    if (request.action === 'preferences') {
      const saved = await browser.storage.local.get([MODEL_KEY, BUDGET_KEY]);
      const preferences = { model: typeof saved[MODEL_KEY] === 'string' ? saved[MODEL_KEY] : '', maxOutputTokens: typeof saved[BUDGET_KEY] === 'number' ? saved[BUDGET_KEY] : 2000 };
      console.info('[BigOwl] embedded bridge preferences loaded', { modelConfigured: !!preferences.model, budgetValid: Number.isInteger(preferences.maxOutputTokens) && preferences.maxOutputTokens >= 256 && preferences.maxOutputTokens <= 8192 });
      reply(preferences);
    } else if (request.action === 'settings') {
      reply(await browser.runtime.sendMessage({ type: OPEN_SETTINGS }));
    } else {
      reply(await browser.runtime.sendMessage({ type: AI_ANALYZE, request: request.request }));
    }
  })().catch(fail);
});
