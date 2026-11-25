export const ACTIVATE_EMBEDDED = 'bigowl:activate-embedded';

export interface ActivationAck {
  type: 'bigowl:activation-ack';
  activated: boolean;
}

export function isLeetCodeProblemUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname === 'leetcode.com' && /^\/problems\/[^/]+(?:\/|$)/.test(parsed.pathname);
  } catch {
    return false;
  }
}

export function routeToolbarClick(
  tab: { id?: number; url?: string },
  sendActivation: (tabId: number, reply: (response: unknown) => void) => void,
  openSidePanel: (tabId: number) => void,
): void {
  const tabId = tab.id;
  if (tabId === undefined) return;
  if (!isLeetCodeProblemUrl(tab.url)) {
    openSidePanel(tabId);
    return;
  }
  try {
    sendActivation(tabId, (response) => {
      const ack = response as Partial<ActivationAck> | undefined;
      if (ack?.type !== 'bigowl:activation-ack' || ack.activated !== true) openSidePanel(tabId);
    });
  } catch {
    openSidePanel(tabId);
  }
}
