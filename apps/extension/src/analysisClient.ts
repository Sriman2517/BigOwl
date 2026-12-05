import { reviewSchema, type AnalysisRequest } from '@bigowl/contracts';
import { AI_ANALYZE, MODEL_KEY, BUDGET_KEY, type AIAnalyzeReply } from './gatewayClient';

export class AnalysisClientError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}

export async function analyzeRequest(request: AnalysisRequest, signal: AbortSignal) {
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
  const reply = await browser.runtime.sendMessage({ type: AI_ANALYZE, request }) as AIAnalyzeReply;
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
  if (!reply?.ok) throw new AnalysisClientError(reply?.code ?? 'analysis_failed', reply?.message ?? 'Analysis failed.');
  return reviewSchema.parse(reply.review);
}

export async function loadAnalysisPreferences() {
  const saved = await browser.storage.local.get([MODEL_KEY, BUDGET_KEY]);
  return { model: typeof saved[MODEL_KEY] === 'string' ? saved[MODEL_KEY] as string : '', maxOutputTokens: typeof saved[BUDGET_KEY] === 'number' ? saved[BUDGET_KEY] as number : 2000 };
}
