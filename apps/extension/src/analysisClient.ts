import { reviewSchema, type AnalysisRequest, type ProviderInput } from '@bigowl/contracts';
import { AI_ANALYZE, MODEL_KEY, BUDGET_KEY, type AIAnalyzeReply } from './gatewayClient';
import { analyzeStatic } from './staticClient';

export async function analyzeRequest(request: AnalysisRequest, signal: AbortSignal) {
  const staticFacts = request.language === 'cpp' ? await analyzeStatic(request.source, signal) : {
    schemaVersion: 1 as const, analyzerVersion: 'unsupported-python', language: 'python' as const,
    observations: [{ message: 'Python static analysis is not available in Batch 2.' }], parseErrors: false,
    time: 'Unknown', auxiliarySpace: 'Unknown', confidence: 'unknown' as const, assumptions: [],
  };
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
  const input: ProviderInput = { request, staticFacts };
  const reply = await browser.runtime.sendMessage({ type: AI_ANALYZE, input }) as AIAnalyzeReply;
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
  if (!reply?.ok) throw new Error(reply?.message ?? 'Analysis failed.');
  return reviewSchema.parse(reply.review);
}

export async function loadAnalysisPreferences() {
  const saved = await browser.storage.local.get([MODEL_KEY, BUDGET_KEY]);
  return { model: typeof saved[MODEL_KEY] === 'string' ? saved[MODEL_KEY] as string : '', maxOutputTokens: typeof saved[BUDGET_KEY] === 'number' ? saved[BUDGET_KEY] as number : 2000 };
}
