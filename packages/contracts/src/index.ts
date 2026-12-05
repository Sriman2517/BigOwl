import { z } from 'zod';

export const languageSchema = z.enum(['cpp', 'python']);
export const sourceRangeSchema = z.object({
  startLine: z.number().int().positive(),
  endLine: z.number().int().positive(),
}).refine((range) => range.endLine >= range.startLine);

export const analysisRequestSchema = z.strictObject({
  source: z.string().min(1).max(32 * 1024),
  language: languageSchema,
  problemId: z.string().optional(),
  title: z.string().max(120).optional(),
  context: z.string().max(8 * 1024),
  transmissionConsent: z.literal(true),
  provider: z.literal('gemini'),
  model: z.string().min(1),
  maxOutputTokens: z.number().int().min(256).max(8192),
  forceRefresh: z.boolean().optional(),
});

export const findingSchema = z.object({
  id: z.string(),
  category: z.enum(['complexity', 'correctness', 'quality', 'optimization']),
  severity: z.enum(['info', 'warning', 'high']),
  message: z.string(),
  rationale: z.string(),
  range: sourceRangeSchema.optional(),
  confidence: z.enum(['supported', 'tentative', 'unknown']),
});

export const complexitySchema = z.object({
  time: z.string(),
  worstCaseTime: z.string().optional(),
  expectedTime: z.string().optional(),
  amortizedTime: z.string().optional(),
  auxiliarySpace: z.string(),
  spaceConfidence: z.enum(['supported', 'tentative', 'unknown']).optional(),
  variables: z.array(z.object({ symbol: z.string(), meaning: z.string() })).optional(),
  derivation: z.string(),
  assumptions: z.array(z.string()),
  confidence: z.enum(['supported', 'tentative', 'unknown']),
});

export const reviewSchema = z.object({
  schemaVersion: z.literal(2),
  analysisVersion: z.string(),
  promptVersion: z.string(),
  fingerprint: z.string(),
  createdAt: z.string().datetime(),
  source: z.string(),
  language: languageSchema,
  title: z.string(),
  context: z.string(),
  status: z.literal('completed'),
  approach: z.object({ summary: z.string(), suitability: z.string(), assumptions: z.array(z.string()) }),
  suggestedApproach: z.object({ summary: z.string(), rationale: z.string() }).optional(),
  codeQuality: z.object({ readability: z.string(), maintainability: z.string() }).optional(),
  optimizationSuggestions: z.array(z.string()).max(3).optional(),
  complexity: z.object({ current: complexitySchema, suggested: complexitySchema.optional() }),
  findings: z.array(findingSchema),
  edgeCases: z.array(z.object({ candidate: z.string(), rationale: z.string(), executed: z.literal(false) })),
  hints: z.array(z.string()).max(3),
  usage: z.object({
    provider: z.string(),
    model: z.string(),
    inputTokens: z.number().int().nonnegative().optional(),
    outputTokens: z.number().int().nonnegative().optional(),
    latencyMs: z.number().nonnegative().optional(),
    cached: z.boolean(),
    warnings: z.array(z.string()),
  }),
});

export const aiResponseSchema = z.object({
  approach: z.object({ summary: z.string().min(1), suitability: z.string(), assumptions: z.array(z.string()).max(8) }),
  suggestedApproach: z.object({ summary: z.string(), rationale: z.string() }),
  codeQuality: z.object({ readability: z.string(), maintainability: z.string() }),
  optimizationSuggestions: z.array(z.string()).max(3),
  complexity: z.object({
    current: complexitySchema,
    suggested: complexitySchema.optional(),
  }),
  findings: z.array(findingSchema).max(8),
  edgeCases: z.array(z.object({ candidate: z.string(), rationale: z.string(), executed: z.literal(false) })).max(8),
  hints: z.array(z.string()).max(3),
});

export const gatewayAnalysisSchema = z.strictObject({
  request: analysisRequestSchema,
});

export type AnalysisRequest = z.infer<typeof analysisRequestSchema>;
export type Finding = z.infer<typeof findingSchema>;
export type Review = z.infer<typeof reviewSchema>;
export type Language = z.infer<typeof languageSchema>;
export type SourceRange = z.infer<typeof sourceRangeSchema>;
export type AIResponse = z.infer<typeof aiResponseSchema>;
