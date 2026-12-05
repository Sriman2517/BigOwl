const API_KEY = 'geminiApiKey';

export async function restrictCredentialStorage() {
  await Promise.all([
    browser.storage.session.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }),
    browser.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }),
  ]);
  await browser.storage.local.remove('gatewayPairingToken');
}

export async function credentialStatus() {
  const [session, local] = await Promise.all([
    browser.storage.session.get(API_KEY), browser.storage.local.get(API_KEY),
  ]);
  const sessionKey = session[API_KEY];
  const localKey = local[API_KEY];
  return { configured: typeof sessionKey === 'string' || typeof localKey === 'string', remember: typeof localKey === 'string' };
}

export async function readCredential(): Promise<string | undefined> {
  const session = await browser.storage.session.get(API_KEY);
  if (typeof session[API_KEY] === 'string') {
    console.info('[BigOwl] credential retrieved', { present: !!session[API_KEY], source: 'session', trimmed: session[API_KEY] === session[API_KEY].trim() });
    return session[API_KEY];
  }
  const local = await browser.storage.local.get(API_KEY);
  const stored = typeof local[API_KEY] === 'string' ? local[API_KEY] : undefined;
  console.info('[BigOwl] credential retrieved', { present: !!stored, source: stored ? 'local' : 'none', trimmed: stored ? stored === stored.trim() : true });
  return stored;
}

export async function saveCredential(key: string, remember: boolean) {
  console.info('[BigOwl] credential storage write started', { destination: remember ? 'local' : 'session' });
  await Promise.all([browser.storage.session.remove(API_KEY), browser.storage.local.remove(API_KEY)]);
  if (remember) await browser.storage.local.set({ [API_KEY]: key });
  else await browser.storage.session.set({ [API_KEY]: key });
  console.info('[BigOwl] credential storage write completed', { destination: remember ? 'local' : 'session' });
}

export async function removeCredential() {
  await Promise.all([browser.storage.session.remove(API_KEY), browser.storage.local.remove(API_KEY)]);
}
