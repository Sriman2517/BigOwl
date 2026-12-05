import { bridgeReplySchema, BRIDGE_CHANNEL } from './reviewBridge';
import type { AnalysisRequest } from '@bigowl/contracts';

const nonce = window.location.hash.slice(1);
const parentOrigin = new URL(import.meta.url).origin;
const pending = new Map<string, { action: 'preferences' | 'settings' | 'analyze'; resolve: (value: unknown) => void; reject: (error: Error) => void; timer: ReturnType<typeof setTimeout> }>();

window.addEventListener('message', (event) => {
  if (event.source !== window.parent || event.origin !== parentOrigin) return;
  const parsed = bridgeReplySchema.safeParse(event.data);
  if (!parsed.success || parsed.data.nonce !== nonce) return;
  const slot = pending.get(parsed.data.id);
  if (!slot) return;
  pending.delete(parsed.data.id);
  clearTimeout(slot.timer);
  console.info('[BigOwl] review bridge reply received', { action: slot.action, outcome: parsed.data.ok ? 'ok' : 'error' });
  if (parsed.data.ok) slot.resolve(parsed.data.value);
  else slot.reject(new Error(parsed.data.message ?? 'BigOwl bridge request failed.'));
});

// A browser shim can exist in the sandbox without privileged storage APIs.
export function isSandboxedReview() { return window.location.pathname === '/review.html'; }

export function requestReviewBridge(action: 'preferences' | 'settings' | 'analyze', request?: AnalysisRequest): Promise<unknown> {
  if (!/^[0-9a-f-]{36}$/.test(nonce)) return Promise.reject(new Error('BigOwl review bridge is unavailable.'));
  const id = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { pending.delete(id); console.warn('[BigOwl] review bridge timed out', { action }); reject(new Error('BigOwl review bridge timed out. Reload the problem page and retry.')); }, 60_000);
    pending.set(id, { action, resolve, reject, timer });
    console.info('[BigOwl] review bridge request sent', { action });
    window.parent.postMessage({ channel: BRIDGE_CHANNEL, id, nonce, action, ...(action === 'analyze' ? { request } : {}) }, parentOrigin);
  });
}

export function signalReviewReady() {
  window.parent.postMessage({ type: 'bigowl:ready', nonce }, parentOrigin);
}
