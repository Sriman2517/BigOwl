import { analysisRequestSchema, reviewSchema, type AnalysisRequest, type Review } from '@bigowl/contracts';
import { demoSource } from './fixture';

// This deliberately recognizes one authored fixture. Other input receives an abstaining demo response.
export async function analyzeMock(raw: AnalysisRequest, signal: AbortSignal): Promise<Review> {
  const request = analysisRequestSchema.parse(raw);
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => { signal.removeEventListener('abort', onAbort); resolve(); }, 450);
    function onAbort() { clearTimeout(timer); reject(new DOMException('Cancelled', 'AbortError')); }
    signal.addEventListener('abort', onAbort, { once: true });
    if (signal.aborted) onAbort();
  });

  const known = request.language === 'cpp' && request.source.trim() === demoSource.trim();
  const review: Review = {
    schemaVersion: 1,
    analyzerVersion: 'mock-1',
    promptVersion: 'mock-1',
    fingerprint: 'demo-only',
    createdAt: new Date().toISOString(),
    source: request.source,
    language: request.language,
    title: request.title?.trim() || 'Untitled practice problem',
    context: request.context,
    status: 'completed',
    approach: known
      ? { summary: 'Compares each element with later elements.', suitability: 'A direct duplicate search, demonstrated on the included fixture only.', assumptions: ['values is an array of n integers.'] }
      : { summary: 'No approach inferred for this input.', suitability: 'This is a mock result. Real analysis is not implemented.', assumptions: [] },
    complexity: {
      current: known
        ? { time: 'O(n²)', auxiliarySpace: 'O(1)', derivation: 'The outer loop visits each index. The inner loop checks the remaining indexes, giving n(n−1)/2 comparisons in the worst case.', assumptions: ['Worst case: no early duplicate is found.', 'Input array storage is excluded.'], confidence: 'supported' }
        : { time: 'Unknown', auxiliarySpace: 'Unknown', derivation: 'The mock provider has no rules for arbitrary input.', assumptions: [], confidence: 'unknown' },
      ...(known ? { suggested: { time: 'O(n) expected', auxiliarySpace: 'O(n)', derivation: 'A hash set could check and insert each value once, assuming expected constant-time hash operations.', assumptions: ['Expected hash-table operation cost; worst case differs.'], confidence: 'tentative' as const } } : {}),
    },
    findings: known ? [{ id: 'quadratic-pairs', category: 'optimization', severity: 'warning', origin: 'static', message: 'Consider tracking previously seen values.', rationale: 'The nested scan can inspect every pair; a hash set trades extra memory for expected linear time.', range: { startLine: 5, endLine: 8 }, confidence: 'supported' }] : [],
    edgeCases: known ? [{ candidate: 'Empty array', rationale: 'The loops should do no comparisons.', executed: false }, { candidate: 'Duplicate at the last two positions', rationale: 'Exercises late detection.', executed: false }] : [],
    hints: known ? ['What information from earlier positions would avoid rescanning them?', 'Consider a set of values already visited.'] : [],
    usage: { provider: 'Local mock', model: 'fixture-v1', cached: false, warnings: ['Demo only. No code was executed and no AI provider was contacted.'] },
  };
  return reviewSchema.parse(review);
}
