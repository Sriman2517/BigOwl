import { reviewSchema, type AnalysisRequest } from '@bigowl/contracts';
import { AI_ANALYZE, MODEL_KEY, BUDGET_KEY, type AIAnalyzeReply } from './extensionMessages';
import { isSandboxedReview, requestReviewBridge } from './reviewBridgeClient';
import { bridgePreferencesSchema } from './reviewBridge';

export class AnalysisClientError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}

export async function analyzeRequest(request: AnalysisRequest, signal: AbortSignal) {
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
  console.info('[BigOwl] analysis dispatch started', { route: isSandboxedReview() ? 'bridge' : 'sidepanel' });
  const reply = (isSandboxedReview() ? await requestReviewBridge('analyze', request) : await browser.runtime.sendMessage({ type: AI_ANALYZE, request })) as AIAnalyzeReply;
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
  if (!reply?.ok) throw new AnalysisClientError(reply?.code ?? 'analysis_failed', reply?.message ?? 'Analysis failed.');
  return reviewSchema.parse(reply.review);
}

export async function loadAnalysisPreferences() {
  if (isSandboxedReview()) {
    console.info('[BigOwl] analysis preferences requested', { route: 'bridge' });
    const preferences = bridgePreferencesSchema.parse(await requestReviewBridge('preferences'));
    console.info('[BigOwl] analysis preferences received', { route: 'bridge', modelConfigured: !!preferences.model, budgetValid: true });
    return preferences;
  }
  console.info('[BigOwl] analysis preferences requested', { route: 'sidepanel' });
  const saved = await browser.storage.local.get([MODEL_KEY, BUDGET_KEY]);
  const preferences = { model: typeof saved[MODEL_KEY] === 'string' ? saved[MODEL_KEY] as string : '', maxOutputTokens: typeof saved[BUDGET_KEY] === 'number' ? saved[BUDGET_KEY] as number : 2000 };
  console.info('[BigOwl] analysis preferences received', { route: 'sidepanel', modelConfigured: !!preferences.model, budgetValid: Number.isInteger(preferences.maxOutputTokens) && preferences.maxOutputTokens >= 256 && preferences.maxOutputTokens <= 8192 });
  return preferences;
}
