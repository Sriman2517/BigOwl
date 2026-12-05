# BigOwl low-level design (Batch 2.3)

## Current request sequence

1. `App.tsx` holds user-pasted source and optional context in React state. The user checks consent and chooses **Analyze Solution**. The UI snapshots the inputs and reads the selected model and token budget from extension storage.
2. `analysisRequestSchema` bounds source to 32 KiB, context to 8 KiB, token budget to 256–8192, requires the selected Gemini model, and requires `transmissionConsent: true`. No mode selector exists. The background and gateway reject requests without this flag.
3. `analysisClient.ts` sends a typed `bigowl:ai-analyze` message. The background accepts only extension-origin senders and validates the payload again.
4. `analysisOrchestrator.ts` computes a versioned fingerprint for the snapshot, invokes the fixed gateway route, validates the structured response and removes out-of-range 1-based finding lines. This fingerprint is not a cache key yet.
5. `gatewayClient.ts` reads only the pairing token, sends it to `127.0.0.1:48183`, and maps connection and gateway errors. The gateway reads the Gemini key from Windows Credential Manager and invokes the selected model through `AIProvider`.
6. A complete validated review returns to the UI. Failures display an actionable error and no substitute result. React renders returned strings as text. If the editor changes, the existing review is marked stale.

The current Review status is `completed` only. UI states are idle, analyzing, completed, cancelled and failed. Aborting in the UI prevents a late response from replacing the current result; the background and gateway request may still finish. There is no durable job state or request deduplication in this batch.

## Contracts and trust boundaries

`packages/contracts/src/index.ts` defines `AnalysisRequest`, `AIResponse`, `Review`, complexity, findings, source ranges and gateway input. `AIResponse` includes approach, suggested approach, time and auxiliary-space derivations, optional worst/expected/amortized time, optimization suggestions, code quality, findings, candidate edge cases and hints. Zod verifies shape and limits; it does not verify semantic truth. The orchestrator drops impossible line references and records a warning. Source and comments are delimited as untrusted data in the provider prompt. Gemini has no tools.

The settings page and background are trusted extension contexts. The LeetCode content script only performs UI placement and toolbar acknowledgment; it cannot receive the Gemini key. The embedded extension-origin frame is isolated from LeetCode but can technically access the stored pairing token. The key exists only in the gateway and Windows Credential Manager.

## Batch 3 storage and job design (planned)

IndexedDB stores problems, solutions, reviews, cache entries, active job claims and non-secret preferences. Reviews need the composite `[platform+problemSlug+createdAt]` index for history of the current public-URL problem. SPA navigation changes the active problem key and invalidates old queries; late results must not populate the newly selected problem. History shows approach, time, auxiliary space and timestamp, supports same-problem comparison and an optional View all history link.

Fingerprint exact code/context, language, provider/model, effective options and schema/prompt versions with SHA-256. Exclude secrets and force-refresh. Cache only complete validated reviews. Initial policy: seven-day TTL and 200 entries or 10 MiB of attributable result payload. History retention is separate. Equivalent concurrent requests must claim a single active job transactionally with attempt ID and lease, join subscribers, and make at most one mocked upstream call. Limit gateway concurrency initially to two per provider/account. On service-worker restart, expired ambiguous paid requests become interrupted and require explicit user retry. Cancellation removes a subscriber and rejects late results, without promising a refund. Deletion prevents in-flight work from restoring removed history. These features are not implemented in Batch 2.3.
