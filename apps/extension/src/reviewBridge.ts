import { analysisRequestSchema, z } from '@bigowl/contracts';

export const BRIDGE_CHANNEL = 'bigowl:review-bridge-v1';
const id = z.string().uuid();
const nonce = z.string().uuid();

export const bridgeRequestSchema = z.discriminatedUnion('action', [
  z.object({ channel: z.literal(BRIDGE_CHANNEL), id, nonce, action: z.literal('preferences') }).strict(),
  z.object({ channel: z.literal(BRIDGE_CHANNEL), id, nonce, action: z.literal('settings') }).strict(),
  z.object({ channel: z.literal(BRIDGE_CHANNEL), id, nonce, action: z.literal('analyze'), request: analysisRequestSchema }).strict(),
]);

export const bridgeReplySchema = z.object({
  channel: z.literal(BRIDGE_CHANNEL), id, nonce, ok: z.boolean(), value: z.unknown().optional(),
  code: z.string().optional(), message: z.string().optional(),
}).strict();

export const bridgePreferencesSchema = z.object({
  model: z.string(), maxOutputTokens: z.number().int().min(256).max(8192),
}).strict();

export function isReviewMessageSource(event: Pick<MessageEvent, 'source' | 'origin'>, frame: Window | null) {
  return event.source === frame && event.origin === 'null';
}
