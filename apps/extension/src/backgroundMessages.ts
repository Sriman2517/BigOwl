import { analysisRequestSchema, z } from '@bigowl/contracts';
import { analyzeAI, AnalysisError } from './analysisOrchestrator';
import { credentialStatus, readCredential, removeCredential, saveCredential } from './credentialStore';
import { AI_ANALYZE, KEY_REMOVE, KEY_SAVE, KEY_STATUS, KEY_VALIDATE } from './extensionMessages';
import { GeminiProvider, ProviderError, type AIProvider } from './provider';
import { diagnosticErrorKind, isCredentialOperation } from './credentialDiagnostics';

const keySaveSchema = z.object({ type: z.literal(KEY_SAVE), key: z.string().trim().min(1).max(512), remember: z.boolean() }).strict();
const emptyMessages = {
  [KEY_STATUS]: z.object({ type: z.literal(KEY_STATUS) }).strict(),
  [KEY_REMOVE]: z.object({ type: z.literal(KEY_REMOVE) }).strict(),
  [KEY_VALIDATE]: z.object({ type: z.literal(KEY_VALIDATE) }).strict(),
};
const analysisMessageSchema = z.object({ type: z.literal(AI_ANALYZE), request: analysisRequestSchema }).strict();
const provider = new GeminiProvider();

type MessageSender = { id?: string; url?: string; origin?: string; frameId?: number; tab?: unknown };

function trustedTopLevelPage(sender: MessageSender, extensionId: string, extensionUrl: string, page: 'options.html' | 'sidepanel.html') {
  return sender.id === extensionId
    && sender.url === `${extensionUrl}${page}`
    && sender.origin === extensionUrl.slice(0, -1)
    && (!sender.tab || sender.frameId === 0);
}

export function trustedEmbeddedSender(sender: MessageSender, extensionId: string, extensionUrl: string) {
  return sender.id === extensionId
    && sender.url === `${extensionUrl}embedded.html`
    && sender.origin === extensionUrl.slice(0, -1)
    && !!sender.tab
    && typeof sender.frameId === 'number' && sender.frameId > 0;
}

export function permittedSender(sender: MessageSender, extensionId: string, extensionUrl: string, type: string) {
  if (sender.id !== extensionId || !sender.url) return false;
  if (isCredentialOperation(type)) return trustedTopLevelPage(sender, extensionId, extensionUrl, 'options.html');
  if (type === AI_ANALYZE) return trustedTopLevelPage(sender, extensionId, extensionUrl, 'sidepanel.html')
    || trustedEmbeddedSender(sender, extensionId, extensionUrl);
  return false;
}

export async function handlePrivilegedMessage(message: unknown, sender: { id?: string; url?: string; tab?: unknown }, selectedProvider: AIProvider = provider): Promise<unknown> {
  if (!message || typeof message !== 'object') return undefined;
  const type = (message as { type?: unknown }).type;
  if (typeof type !== 'string' || !permittedSender(sender, browser.runtime.id, browser.runtime.getURL('/'), type)) return undefined;
  try {
    if (type === KEY_STATUS) {
      if (!emptyMessages[KEY_STATUS].safeParse(message).success) return { ok: false, code: 'invalid_request', message: 'Invalid credential status request.' };
      return { ok: true, ...await credentialStatus() };
    }
    if (type === KEY_SAVE) {
      const parsed = keySaveSchema.safeParse(message);
      if (!parsed.success) return { ok: false, code: 'invalid_request', message: 'Enter a valid Gemini API key.' };
      await saveCredential(parsed.data.key, parsed.data.remember);
      return { ok: true, ...await credentialStatus() };
    }
    if (type === KEY_REMOVE) {
      if (!emptyMessages[KEY_REMOVE].safeParse(message).success) return { ok: false, code: 'invalid_request', message: 'Invalid credential removal request.' };
      await removeCredential(); return { ok: true, configured: false, remember: false };
    }
    if (type === KEY_VALIDATE && !emptyMessages[KEY_VALIDATE].safeParse(message).success) return { ok: false, code: 'invalid_request', message: 'Invalid credential validation request.' };
    const key = await readCredential();
    if (type === KEY_VALIDATE) console.info('[BigOwl] Gemini validation credential state', { present: !!key });
    if (!key) return { ok: false, code: 'invalid_credentials', message: 'Add a Gemini API key in Settings.' };
    if (type === KEY_VALIDATE) return { ok: true, ...await credentialStatus(), models: await selectedProvider.models(key) };
    if (type === AI_ANALYZE) {
      const parsed = analysisMessageSchema.safeParse(message);
      if (!parsed.success) return { ok: false, code: 'invalid_request', message: 'Analysis request is invalid or transmission consent is missing.' };
      const review = await analyzeAI(parsed.data.request, (request) => selectedProvider.analyze(request, key), new AbortController().signal);
      return { ok: true, review };
    }
  } catch (cause) {
    if (cause instanceof ProviderError || cause instanceof AnalysisError) {
      if (isCredentialOperation(type)) console.warn('[BigOwl] credential validation failed', { operation: type, code: cause.code });
      return { ok: false, code: cause.code, message: cause.message };
    }
    if (isCredentialOperation(type)) {
      console.warn('[BigOwl] credential operation failed', { operation: type, errorKind: diagnosticErrorKind(cause) });
      return { ok: false, code: 'storage_unavailable', message: 'Chrome credential storage failed. Check extension storage and retry.' };
    }
    // Unknown extension or fetch errors can contain request details. Never relay them to a review frame.
    return { ok: false, code: 'analysis_failed', message: 'BigOwl request failed. Check Settings and retry.' };
  }
  return undefined;
}
