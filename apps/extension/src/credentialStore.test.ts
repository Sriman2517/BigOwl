import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { credentialStatus, readCredential, removeCredential, restrictCredentialStorage, saveCredential } from './credentialStore';

function area() {
  const values = new Map<string, unknown>();
  return {
    get: vi.fn(async (key: string) => ({ [key]: values.get(key) })),
    set: vi.fn(async (items: Record<string, unknown>) => { for (const [key, value] of Object.entries(items)) values.set(key, value); }),
    remove: vi.fn(async (key: string) => { values.delete(key); }),
    setAccessLevel: vi.fn(async () => {}),
    values,
  };
}

let session: ReturnType<typeof area>;
let local: ReturnType<typeof area>;
beforeEach(() => {
  session = area(); local = area();
  vi.stubGlobal('browser', { storage: { session, local } });
});
afterEach(() => vi.unstubAllGlobals());

describe('browser-only credentials', () => {
  it('restricts both storage areas and defaults to session-only storage', async () => {
    local.values.set('gatewayPairingToken', 'obsolete');
    await restrictCredentialStorage();
    expect(session.setAccessLevel).toHaveBeenCalledWith({ accessLevel: 'TRUSTED_CONTEXTS' });
    expect(local.setAccessLevel).toHaveBeenCalledWith({ accessLevel: 'TRUSTED_CONTEXTS' });
    expect(local.values.has('gatewayPairingToken')).toBe(false);
    await saveCredential('session-key', false);
    expect(session.values.get('geminiApiKey')).toBe('session-key');
    expect(local.values.has('geminiApiKey')).toBe(false);
    expect(await credentialStatus()).toEqual({ configured: true, remember: false });
  });
  it('replaces a session key with a remembered key, then removes it', async () => {
    await saveCredential('old-key', false);
    await saveCredential('new-key', true);
    expect(await readCredential()).toBe('new-key');
    expect(session.values.has('geminiApiKey')).toBe(false);
    expect(await credentialStatus()).toEqual({ configured: true, remember: true });
    await removeCredential();
    expect(await readCredential()).toBeUndefined();
    expect(local.values.has('geminiApiKey')).toBe(false);
  });
});
