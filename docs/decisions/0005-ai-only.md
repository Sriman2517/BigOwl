# ADR 0005: AI-only code analysis

**Status:** accepted for Batch 2.3 by the owner. The clean pre-refactor checkpoint is Git commit `4d9d28f`.

This record describes the Batch 2.3 architecture at the time. The gateway and its onboarding trade-offs below were superseded by [ADR 0006](0006-browser-byok-sandbox.md).

The custom Tree-sitter complexity analyzer had substantial rule, scope and STL-cost maintenance requirements. Its 51-case development fixture score did not demonstrate enough user benefit to justify continuing that architecture. BigOwl now asks the selected Gemini model to review explicitly supplied code and context. There is one Analyze Solution action with per-request transmission consent. The response is schema validated and line ranges are checked, while all semantic findings remain unverified estimates.

This removes WASM assets, parser and worker code, symbolic algebra, static-only/hybrid modes, disagreement logic, offline review fallback and their production dependencies. Provider failure yields an actionable error rather than a synthetic analysis. The independent LeetCode tab, side-panel fallback, settings page and provider interface remain. The local gateway was subsequently superseded by [ADR 0006](0006-browser-byok-sandbox.md).

Trade-offs at the time of Batch 2.3: users needed a configured key, running gateway and network for analysis; provider usage may cost money; AI complexity claims can be wrong. Zod and line-range checks reduce malformed presentation but cannot establish correctness. We retain source evidence, assumptions, clear uncertainty and an explicit user action. We will evaluate real Gemini output only after the owner authorizes and performs Chrome smoke tests. Batch 3 cache, deduplication, concurrency, cancellation and problem-specific history remain planned, not implemented.
