import type { AnalysisRequest, Review } from '@bigowl/contracts';

const BASE = 'http://127.0.0.1:48183';
export const PAIRING_KEY = 'gatewayPairingToken';
export const MODEL_KEY = 'geminiModel';
export const BUDGET_KEY = 'maxOutputTokens';

export class GatewayError extends Error {
  constructor(readonly code: string, message: string) { super(message); }
}

export async function gatewayRequest<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const saved = await browser.storage.local.get(PAIRING_KEY);
  const token = saved[PAIRING_KEY];
  if (typeof token !== 'string' || token.length < 32) throw new GatewayError('not_paired', 'Connect the local gateway in Settings.');
  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch { throw new GatewayError('network', 'Local gateway is unavailable. Start it and retry.'); }
  const payload = await response.json().catch(() => null) as { code?: string; message?: string } | null;
  if (!response.ok) throw new GatewayError(payload?.code ?? 'gateway_error', payload?.message ?? 'Local gateway request failed.');
  if (!payload || typeof payload !== 'object') throw new GatewayError('bad_schema', 'Local gateway returned an invalid response. Restart it and retry manually.');
  return payload as T;
}

export type GatewayReview = { review: unknown; inputTokens?: number; outputTokens?: number };
export const AI_ANALYZE = 'bigowl:ai-analyze' as const;
export type AIAnalyzeMessage = { type: typeof AI_ANALYZE; request: AnalysisRequest };
export type AIAnalyzeReply = { ok: true; review: Review } | { ok: false; code: string; message: string };
