import { aiResponseSchema, analysisRequestSchema, reviewSchema, type AIResponse, type AnalysisRequest, type Review } from '@bigowl/contracts';

export type AIResult = { review: unknown; inputTokens?: number; outputTokens?: number };
export type AIAnalyze = (request: AnalysisRequest) => Promise<AIResult>;

export class AnalysisError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}

function checkedEvidence(response: AIResponse, source: string): { response: AIResponse; warnings: string[] } {
  const lineCount = source.split(/\r\n|\r|\n/).length;
  let removed = 0;
  const findings = response.findings.map((finding) => {
    if (!finding.range || finding.range.endLine <= lineCount) return finding;
    removed++;
    return { ...finding, range: undefined, confidence: 'tentative' as const,
      rationale: `${finding.rationale} The reported line reference was outside the submitted source.` };
  });
  return { response: { ...response, findings }, warnings: removed ? [`Removed ${removed} out-of-range source line reference${removed === 1 ? '' : 's'} from Gemini output.`] : [] };
}

export async function analyzeAI(raw: AnalysisRequest, aiAnalyze: AIAnalyze, signal: AbortSignal): Promise<Review> {
  const request = analysisRequestSchema.parse(raw);
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
  const bytes = new TextEncoder().encode(JSON.stringify({ request, version: 'ai-only-v2' }));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const fingerprint = Array.from(new Uint8Array(digest), (part) => part.toString(16).padStart(2, '0')).join('');
  const result = await aiAnalyze(request);
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
  const parsed = aiResponseSchema.safeParse(result.review);
  if (!parsed.success) throw new AnalysisError('bad_schema', 'Gemini returned an invalid review. No analysis was saved; retry manually.');
  const { response, warnings } = checkedEvidence(parsed.data, request.source);
  const review = reviewSchema.safeParse({
    schemaVersion: 2, analysisVersion: 'ai-only-1', promptVersion: 'ai-only-v2', fingerprint,
    createdAt: new Date().toISOString(), source: request.source, language: request.language,
    title: request.title ?? '', context: request.context, status: 'completed',
    ...response,
    edgeCases: response.edgeCases.map((item) => ({ ...item, executed: false as const })),
    usage: { provider: 'Gemini', model: request.model, cached: false,
      inputTokens: result.inputTokens, outputTokens: result.outputTokens, warnings },
  });
  if (!review.success) throw new AnalysisError('bad_schema', 'Gemini returned invalid review metadata. No analysis was saved; retry manually.');
  return review.data;
}
