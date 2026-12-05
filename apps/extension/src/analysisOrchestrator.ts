import { aiResponseSchema, analysisRequestSchema, reviewSchema, type AIResponse, type AnalysisRequest, type Review, type StaticFacts } from '@bigowl/contracts';

export type AIResult = { review: unknown; inputTokens?: number; outputTokens?: number };
export type AnalysisDependencies = {
  staticAnalyze: (source: string, signal: AbortSignal) => Promise<StaticFacts>;
  aiAnalyze: (request: AnalysisRequest, facts: StaticFacts) => Promise<AIResult>;
};

function validEvidence(response: AIResponse, lines: number): AIResponse {
  return { ...response, findings: response.findings.map((finding) => {
    if (!finding.range || finding.range.endLine <= lines) return finding;
    return { ...finding, range: undefined, confidence: 'tentative' as const, rationale: `${finding.rationale} Line reference was outside the submitted source.` };
  }) };
}

function staticReview(request: AnalysisRequest, facts: StaticFacts, fingerprint: string, warnings: string[]): Review {
  const observations = facts.observations;
  const confidence = facts.confidence ?? 'unknown';
  return reviewSchema.parse({
    schemaVersion: 1, analyzerVersion: facts.analyzerVersion, promptVersion: 'batch2-v1', fingerprint, createdAt: new Date().toISOString(),
    source: request.source, language: request.language, title: request.title ?? '', context: request.context, status: 'static-only',
    approach: { summary: 'Static syntax review only; no execution or correctness check.', suitability: 'The analyzer reports supported C++ patterns and abstains on unsupported behavior.', assumptions: facts.assumptions ?? [] },
    complexity: { current: { time: facts.time ?? 'Unknown', worstCaseTime: facts.worstCaseTime, auxiliarySpace: facts.auxiliarySpace ?? 'Unknown', spaceConfidence: facts.spaceConfidence, variables: facts.variables, derivation: facts.derivation ?? 'No supported pattern found.', assumptions: facts.assumptions ?? [], confidence } },
    findings: confidence === 'unknown' ? [{ id: 'static-uncertain', category: 'complexity', severity: 'info', origin: 'static', message: 'Complexity estimate is uncertain.', rationale: 'One or more bounds or operation costs could not be justified from syntax alone.', confidence: 'unknown' }] : [],
    staticEvidence: observations,
    edgeCases: [], hints: [], usage: { provider: 'none', model: '', cached: false, warnings },
  });
}

export async function analyzeHybrid(raw: AnalysisRequest, dependencies: AnalysisDependencies, signal: AbortSignal): Promise<Review> {
  const request = analysisRequestSchema.parse(raw);
  const bytes = new TextEncoder().encode(JSON.stringify({ request, version: 'batch2-v1' }));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const fingerprint = Array.from(new Uint8Array(digest), (part) => part.toString(16).padStart(2, '0')).join('');
  const facts = request.language === 'cpp' ? await dependencies.staticAnalyze(request.source, signal) : {
    schemaVersion: 1 as const, analyzerVersion: 'unsupported-python', language: 'python' as const,
    observations: [{ message: 'Python static analysis is not available in Batch 2.' }], parseErrors: false,
    time: 'Unknown', auxiliarySpace: 'Unknown', confidence: 'unknown' as const, assumptions: [],
  };
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
  const base = staticReview(request, facts, fingerprint, request.mode === 'static' ? [] : ['AI analysis was not used.']);
  if (request.mode === 'static') return base;
  try {
    const result = await dependencies.aiAnalyze(request, facts);
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    const parsed = aiResponseSchema.safeParse(result.review);
    if (!parsed.success) throw new Error('AI response did not match the review schema.');
    const ai = validEvidence(parsed.data, request.source.split(/\r\n|\r|\n/).length);
    const warnings: string[] = [];
    const supportedTime = facts.confidence === 'supported' && facts.time && facts.time !== 'Unknown';
    const supportedSpace = facts.confidence === 'supported' && facts.auxiliarySpace && facts.auxiliarySpace !== 'Unknown';
    if (!supportedTime) warnings.push('Static time analysis abstained; the AI estimate is not statically verified.');
    if (supportedTime && ai.complexity.current.time !== facts.time) warnings.push(`AI time ${ai.complexity.current.time} disagrees with static ${facts.time}; inspect assumptions.`);
    if (supportedSpace && ai.complexity.current.auxiliarySpace !== facts.auxiliarySpace) warnings.push(`AI space ${ai.complexity.current.auxiliarySpace} disagrees with static ${facts.auxiliarySpace}; inspect assumptions.`);
    return reviewSchema.parse({ ...base, status: 'completed', approach: ai.approach, suggestedApproach: ai.suggestedApproach, codeQuality: ai.codeQuality, optimizationSuggestions: ai.optimizationSuggestions, complexity: { ...ai.complexity, current: { ...ai.complexity.current, worstCaseTime: ai.complexity.current.worstCaseTime ?? (supportedTime && ai.complexity.current.time === facts.time ? facts.worstCaseTime : undefined), variables: ai.complexity.current.variables ?? facts.variables } },
      findings: ai.findings, edgeCases: ai.edgeCases, hints: ai.hints,
      usage: { provider: 'Gemini', model: request.model ?? '', cached: false, inputTokens: result.inputTokens, outputTokens: result.outputTokens, warnings },
    });
  } catch (cause) {
    if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
    const message = cause instanceof Error ? cause.message : 'AI analysis failed.';
    return reviewSchema.parse({ ...base, status: 'partial', usage: { ...base.usage, warnings: [message, 'Static findings are shown. Retry AI manually from Settings or Review.'] } });
  }
}
