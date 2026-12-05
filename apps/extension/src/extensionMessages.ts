import type { AnalysisRequest, Review } from '@bigowl/contracts';

export const MODEL_KEY = 'geminiModel';
export const BUDGET_KEY = 'maxOutputTokens';
export const AI_ANALYZE = 'bigowl:ai-analyze' as const;
export const KEY_STATUS = 'bigowl:key-status' as const;
export const KEY_SAVE = 'bigowl:key-save' as const;
export const KEY_REMOVE = 'bigowl:key-remove' as const;
export const KEY_VALIDATE = 'bigowl:key-validate' as const;
export type AIAnalyzeReply = { ok: true; review: Review } | { ok: false; code: string; message: string };
export type KeyReply = { ok: true; configured: boolean; remember: boolean; models?: string[] } | { ok: false; code: string; message: string };
export type AIAnalyzeMessage = { type: typeof AI_ANALYZE; request: AnalysisRequest };
