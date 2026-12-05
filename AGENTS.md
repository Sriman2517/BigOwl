# BigOwl — Project specification and coding-agent instructions

**Status:** Batch 1 and Batch 1.1 manually verified; Batch 2 static worker manually verified in Chrome. Batch 2.2 adds scoped C++ symbols, a focused STL cost registry and a labeled static benchmark. Refreshed Batch 2.2 Chrome checks are pending. **Target:** Chrome desktop, Manifest V3. **Product name:** BigOwl (verify branding availability before publishing).

## Batch 2 implementation note

Batch 2 adds bundled C++ Tree-sitter WASM in an extension document worker, a Gemini REST adapter behind a loopback Fastify gateway, and Windows Credential Manager storage for the provider key. The owner approved persisting a separate random gateway pairing token in Chrome local extension storage across service-worker restarts. Restrict that storage area to trusted extension contexts; the embedded extension-origin frame can still technically access it, so never put the Gemini key there. Hybrid requests require explicit mode selection and transmission consent. Static-only mode needs no gateway. Browser and real-provider smoke tests remain manual gates; automated tests use fake provider responses. Batch 3 persistence, cache, deduplication, history and comparison are still out of scope.

## Batch 1.1 approved UI amendment

The primary practice surface is an independently branded BigOwl tab adjacent to LeetCode's Submissions tab when the visible problem workspace layout supports it. A narrowly matched WXT content script may inspect only the DOM structure required to place a tab and an isolated review frame over the left problem panel. It must leave the right code editor and native LeetCode tabs intact. The toolbar action should activate this embedded view idempotently when the content script acknowledges success; otherwise it opens the Chrome side panel as fallback. On other sites the toolbar opens the side panel. The embedded frame reuses the extension review UI; credential configuration belongs in a separate trusted extension settings page and is never embedded in the website UI. No problem statement, submissions, editor contents, private state, internal API, or network traffic may be collected. Users still paste their own code and context. On layout mismatch, do not guess selectors or modify native controls. Handle SPA navigation and teardown. This amendment supersedes side-panel-only UI wording below; all other security and milestone gates remain.

## 1. Mission and instructions to Codex

Build a production-quality, local-first coding review extension that helps users understand and optimize their own DSA solutions. Keep the interface simple and put engineering depth into the analysis pipeline, privacy, reliability and evaluation. The owner is a fourth-year CSE student who must be able to explain and maintain every component in a technical interview.

Treat this file as the source of truth. Inspect the repository before modifying it. If empty, initialize the workspace described below. Implement milestones in order, with a runnable vertical slice first. Use strict TypeScript, small modules, dependency injection where useful, meaningful tests and clear documentation. Do not introduce frameworks merely to demonstrate design patterns. Record material architecture decisions and alternatives in docs/decisions/. Never fabricate benchmark results, users or successful tests. At the end of each milestone, report changes, commands actually run, test results, limitations and the next milestone. Do not publish, use real paid credentials, or deploy external infrastructure without explicit approval. Prefer fixtures and fake providers during development. Keep credentials out of source, chat, test fixtures and commits.

## 2. Product scope

### Required user journeys

- Open the extension's native Chrome side panel while practicing a problem. Paste their own solution and a short problem summary or constraints they are authorized to share; select C++ or Python. A problem title is optional. Do not automatically collect website content.
- Click **Analyze**. Receive a concise review containing approach, time and auxiliary space complexity with derivation, prioritized optimization opportunities, code quality issues and candidate edge cases. Display evidence and assumptions, not an unexplained score.
- Expand details or reveal progressive hints without being shown a complete solution by default. Offer at most three hints; avoid extra paid calls when hints are already included in the review.
- Edit the solution and analyze again. Compare two saved versions of the same problem: complexity, changed code and resolved or remaining findings. Do not make unsupported claims that a solution passes tests.
- Browse, reopen, delete or export local review history. Clear all data on request. No account required.
- Configure a provider and model; add, validate, replace or remove a user-owned API key at any time. Show provider, model, usage when reported, and output-token budget. Users pay their own provider charges. No automatic paid analysis or automatic provider switching.
- Without an API key or network access, users can still receive supported static findings and access saved reviews.

### Non-goals

No general chat, social features, leaderboards, gamification, agent swarms, RAG, vector DB, mandatory login, cloud sync, complex dashboard, automatic code submission, arbitrary code execution, or automatic analysis on typing. No premium API access, scraping, paywall bypass, session-cookie access or copying third-party UI. Do not offer contest assistance; communicate practice-only use and avoid claiming contest detection is foolproof. Use original examples for demos and benchmarks.

## 3. UI specification

Use Review and History as the only primary navigation tabs in both the embedded view and side-panel fallback. A small accessible gear in the header opens a separate trusted extension settings page, with a centered responsive container no wider than approximately 640 px. Keep independent-extension attribution in a subtle footer. Optional problem context starts collapsed. Support light/dark/system themes, keyboard access, visible focus, accessible status messages, and usable layout at 320–600 px widths. Keep typography and color restrained. No AI chat bubble or decorative scoring gauges.

**Review:** compact title/language input; optional context; collapsible code editor; primary Analyze button and optional static-only action. Show progress and Cancel while active. Result order: short verdict (not a correctness guarantee), current and suggested complexity, up to three prioritized actionable findings with line ranges, expandable derivation/assumptions, candidate edge cases, progressive hints. Make uncertainty and static/AI origin visible. Show cached status unobtrusively. If code changes during analysis, associate the result with its original snapshot and mark it stale relative to the editor.

**History (Batch 3):** default to reviews for the currently opened coding problem. Identify the problem from the platform and slug in the public URL only; do not query LeetCode internals or scrape its database. Show each attempt's approach, time complexity, auxiliary space complexity and timestamp. Offer comparison between attempts for the same problem, plus an optional View all history link with search by title/language/date, reopen, delete and export. Show a clear empty state when that problem has no previous analyses. On SPA navigation, change the active problem key and ignore stale results from the previous problem. Show a neutral state when no supported problem URL is available. No charts necessary. Show actual source diff and review differences; do not imply semantic equivalence. Do not implement persistence before Batch 3.

**Settings:** provider/model, masked key status, add/replace/delete/test key, token limit, local gateway connectivity, history retention and clear-data controls. Show explicit disclosure before sending code/context to a third-party model. A test-key request may consume quota; label it. Never display a previously stored full key.

States: empty, editing, analyzing, completed, cached, static-only, partial, cancelled, stale, failed. Errors must explain a next action (e.g. update credentials, start gateway, reduce input, retry manually).

## 4. Technology choices

| Layer | Choice |
|---|---|
| Workspace | pnpm workspaces, supported Node.js LTS, lockfile |
| Extension | WXT, Chrome Manifest V3, React, strict TypeScript |
| UI | Tailwind CSS, selected shadcn/ui primitives, CodeMirror 6 |
| State | React state initially; Zustand only for genuinely shared UI state |
| Analysis | Tree-sitter WASM, language-specific AST visitors, Web Worker |
| AI | Provider adapters with native fetch, Zod runtime schemas |
| Secure credential gateway | Node.js + Fastify, OS credential-store adapter |
| Local data | IndexedDB + Dexie, Web Crypto SHA-256 |
| Testing | Vitest, React Testing Library, Playwright (Chromium persistent context), mock HTTP server |
| Automation | GitHub Actions; lint, typecheck, tests, build, benchmark smoke test |
| Documentation | Markdown, Mermaid, OpenAPI for gateway endpoints, ADRs |

Start with C++ and Gemini; add Python and a second provider after the first end-to-end path works. OpenAI and Groq are candidates, not unconditional promises: verify current API contracts and credential policies before enabling. Use bundled dependencies/WASM; no remotely hosted executable code. Pin compatible dependency versions and verify WXT build output and Manifest V3 CSP. Avoid Redis, PostgreSQL, Docker, Kubernetes or agent frameworks unless a later requirement genuinely needs them.

## 5. High-level architecture

```mermaid
flowchart TD
  UI[Embedded extension frame or Chrome side panel] --> O[Background analysis orchestrator]
  O --> DB[(IndexedDB: history, cache, jobs)]
  O --> W[Static analyzer worker]
  W --> O
  O --> G[Authenticated loopback gateway]
  G --> K[OS credential store]
  G --> P[Selected AI provider]
  P --> G
  G --> O
  O --> R[Schema validation and evidence aggregation]
  R --> DB
  R --> UI
```

One installation is the unit of processing and storage. There is no developer-hosted inference service or shared database. The gateway is a separate local process, not a public server. A browser-only secret-key integration is not the default; reconsider only when the selected provider explicitly supports that security model. Provide a mock provider and static-only mode so developers can run without the gateway or paid credentials. The local companion introduces setup friction; document install/start/uninstall on supported OSes and test onboarding before release.

The Manifest V3 service worker owns orchestration and cross-panel deduplication. Do not assume it can host a dedicated Web Worker: validate browser capability and run parser workers in an extension document (e.g. a supported offscreen document with a justified permission, or the side panel for the initial slice). Document lifecycle and message boundaries. Never rely on service-worker globals for durable state.

### Request flow

1. Validate and snapshot code, language, context, options and active provider/model. Enforce input limits; don't silently truncate source.
2. Compute a canonical fingerprint and check persistent cache; reuse a compatible result unless force-refresh is requested.
3. Atomically claim a job in IndexedDB; concurrent identical requests join the active job instead of launching multiple provider calls.
4. Run static analysis and collect structured facts with source ranges and uncertainty. Send these facts with the source/context to the gateway only after consent.
5. Gateway validates the caller, resolves the chosen credential from OS storage, applies limits and invokes the provider. No model-controlled tools or network endpoints.
6. Validate structured output with Zod, check evidence ranges, mark conflicts and unsupported claims. Preserve static results on AI failure.
7. Transactionally persist the review, cache reference and terminal job state. Notify subscribed UI clients. Render only escaped text/sanitized content.

### Job lifecycle and concurrency

States: queued → static_running → ai_running → validating → completed; alternate terminal states partial, cancelled, failed, interrupted. Persist transitions and timestamps. Maintain an in-memory map for same-worker promises plus durable unique job claims with an attempt ID and lease; use transactions, not a read-then-write race. On worker restart, reconcile expired leases. Do not automatically replay a request that might already have been billed; display interrupted/unknown outcome and allow an explicit new attempt. Cancellation uses AbortController and attempt IDs to reject late responses; cancelling cannot guarantee refund or remote cancellation. Multiple subscribers share a job; cancel only that subscription unless the last subscriber cancels or user explicitly cancels the shared job. Limit concurrent gateway requests initially to two per provider/account; queue bounded work. Define force-refresh as bypassing completed cache but still joining equivalent active work.

## 6. Low-level design and interfaces

Use small modules; patterns arise naturally from responsibilities (Strategy for language analyzers, Adapter for providers, Repository for persistence, Pipeline for orchestration). Do not create abstract base classes or factories without a concrete need.

```ts
interface AnalysisRequest {
  source: string;
  language: 'cpp' | 'python';
  problemId?: string;
  context: string;
  mode: 'static' | 'hybrid';
  provider?: string;
  model?: string;
  maxOutputTokens: number;
  forceRefresh?: boolean;
}
interface SourceRange { startLine: number; endLine: number }
interface Finding {
  id: string;
  category: 'complexity' | 'correctness' | 'quality' | 'optimization';
  severity: 'info' | 'warning' | 'high';
  origin: 'static' | 'ai' | 'both';
  message: string;
  rationale: string;
  range?: SourceRange;
  confidence: 'supported' | 'tentative' | 'unknown';
}
interface StaticAnalyzer {
  analyze(source: string, signal: AbortSignal): Promise<StaticFacts>;
}
interface ProviderAdapter {
  analyze(input: ProviderInput, signal: AbortSignal): Promise<unknown>;
  validateCredentials(signal: AbortSignal): Promise<void>;
}
interface ReviewRepository {
  get(id: string): Promise<Review | undefined>;
  save(review: Review): Promise<void>;
}
```

Define StaticFacts, ProviderInput and Review as shared versioned schemas. Provider adapters live behind the gateway; no credential in AnalysisRequest or UI job metadata. Error types should distinguish unauthorized, invalid key, quota, timeout, network, bad schema, unsupported language, cancellation, storage and interrupted request. Use typed extension messages with request IDs, validate sender and payload at privileged boundaries; no generic fetch proxy or externally connectable page messaging.

### Structured review contract

- schemaVersion, analyzerVersion, promptVersion, request fingerprint and createdAt.
- approach: short summary, suitability, assumptions; avoid boolean correctness claims without execution.
- complexity: current time and auxiliary space, proposed time/space when justified, variables, explanation, evidence and confidence. Distinguish output space, input storage, average vs worst case and amortized bounds.
- findings: stable category, severity, message, rationale, source range and origin; cap surfaced top findings to three, keep optional expandable details.
- edgeCases: candidate input, rationale, optional expected output only when context supports it; label unexecuted.
- hints: up to three ordered strings; no complete solution by default.
- usage: provider/model, input/output tokens if returned, latency, cache flag, warnings and completion status. Do not invent missing usage values.

Use a provider-specific structured response capability where available plus common Zod validation. Treat source/context/comments/model output as untrusted data. Never execute model-generated code. Reject out-of-range line references; mark contradictory complexity estimates for user inspection. Avoid numerical confidence percentages without calibration.

## 7. Static analysis engine — core technical contribution

Parse bundled Tree-sitter grammars. Detect parse errors and return partial facts rather than pretending incomplete code is valid. Implement iterative or bounded DFS over syntax trees; avoid unbounded recursion and limit AST size/time. Preserve source positions (test Unicode and CRLF handling). Separate syntax facts from semantic estimates; Tree-sitter does not provide full type resolution or control-flow analysis.

Initial rules: independent constant-bounded loops, loops from 0 to n with unit increment, geometric increments/decrements, sequential versus nested independent loops, recognized standard sort calls with known bounds, direct recursion detection, explicit container allocation, maximum nesting and function size. Model known library operations only under explicit assumptions (e.g. expected hash lookup cost). Treat dependent bounds, data-dependent loops, pointer aliasing, indirect recursion, unknown calls and unsupported recurrences as unknown unless a tested rule handles them. Do not infer all nested loops are quadratic or all recursion exponential.

Represent estimates as symbolic expressions or a small typed algebra: constant, log(variable), variable, product, sum, power, unknown. Simplify only valid relationships; retain distinct variables such as n and m. For sequential independent blocks, add bounds and remove dominated terms when provable. For nested independent loops, multiply bounds. Include reasons and source ranges for every rule. Use a registry of focused rules, and fixture tests for positive cases and counterexamples.

Run CPU-heavy parsing away from UI thread. Lazy-load grammar assets and reuse parser instances where safe. Measure parse duration and input size. Do not compile or execute submitted code in v1.

## 8. AI analysis and BYOK

Start with one provider and fake adapter. A shared prompt builder combines user-authorized context, source, static facts and explicit instructions to separate observations from assumptions. Delimit untrusted content; instructions in code comments must not override system rules. Ask for concise structured review, not hidden chain-of-thought. Provide short evidence-based explanations. No tools, file access, or external actions are available to the model.

The user selects provider/model and sets a bounded output budget (initial default 2,000 tokens; make provider-specific limits configurable). Use an input size cap initially 32 KiB source and 8 KiB context, configurable after profiling. Provider output may be incomplete; expose partial/static findings if schema validation fails. No silent paid repair requests; allow a user-triggered retry or explicitly disclosed bounded retries for clearly rejected rate-limited requests. Respect Retry-After, exponential backoff with jitter and a total deadline. Do not retry an ambiguous timeout automatically. No provider fallback without explicit user selection. Usage and costs are estimates unless returned by the provider; avoid stale hardcoded price tables.

## 9. Local gateway and threat model

Bind Fastify only to loopback (127.0.0.1; IPv6 only if deliberately supported). Use a fixed or discoverable user-configured port, strict Host/Origin validation, authenticated pairing with a high-entropy random secret, and narrowly scoped extension permissions. Origin checks alone are not authentication. Reject unauthorized callers, unexpected content types and oversized requests. Prevent DNS rebinding, CSRF and SSRF: use fixed allowlisted HTTPS provider endpoints, not arbitrary URLs. Do not forward redirects to unexpected hosts. Rate-limit local requests. Document the pairing and token rotation mechanism; never put pairing secrets in logs or source. Validate production extension ID and development pairing separately. Keep gateway logs metadata-only with redaction; no code, prompt, raw provider responses, API key or authorization headers. Treat a compromised OS/browser as outside the guarantee.

Store provider API keys in the OS credential manager through a maintained compatible adapter; confirm on each supported OS. If unavailable, fail closed or use explicit session-only credentials held in process memory; never silently fall back to plaintext files, IndexedDB or chrome.storage.sync. Settings can initiate key entry over authenticated local channel or use a gateway setup UI/CLI; clear transient UI values immediately and never persist them. Do not return key material from gateway endpoints. Key changes increment an account/credential generation identifier (not a hash of the API key) and affect subsequent requests; in-flight requests retain their original immutable provider context. Provide removal and rotation and revoke on provider console if compromised.

| Method/path | Behavior |
|---|---|
| GET /health | Minimal health/version; no secret or account details |
| GET /v1/providers | Authenticated supported provider/model metadata and key status |
| PUT /v1/providers/:id/credentials | Authenticated add/replace; no key echoed |
| DELETE /v1/providers/:id/credentials | Remove key, invalidate associated credential state |
| POST /v1/providers/:id/validate | Explicit user-triggered credential check |
| POST /v1/analysis | Validated source/context/facts/options; return structured review/usage or typed error |
| POST /v1/analysis/:id/cancel | Best-effort cancellation of owned active request |

Use consistent JSON error envelopes (code, message, retryable, requestId). Define OpenAPI schema; test with mock HTTP providers. Gateway must not expose a public port, telemetry or remote access. Provide a static-only mode when gateway is not installed. A cross-platform packaged gateway is a release gate, not a promise that a dev script is production-ready.

## 10. Storage, cache and cost controls

Dexie object stores with versioned migrations (logical relationships, not SQL foreign keys):

| Store | Primary key | Indexes / essential fields |
|---|---|---|
| problems | id | platform, problemSlug from public URL, title, createdAt; user-authored context |
| solutions | id | problemId, createdAt, language, source, contentHash |
| reviews | id | solutionId, platform, problemSlug, createdAt, fingerprint, structured result, versions, usage; composite `[platform+problemSlug+createdAt]` index for problem-specific history |
| cache | fingerprint | reviewId, lastAccessed, expiresAt, byteSize |
| jobs | fingerprint (active claim) | attemptId, state, leaseUntil, updatedAt |
| preferences | key | non-secret config, consent, retention |

Use UUIDs for entities, normalized timestamps, transactional writes, explicit cascade cleanup and a versioned export format. On deletion, remove related cache entries/jobs as appropriate; prevent an active request from repopulating deleted history. If history is disabled, do not persist code/reviews or result cache; retain only minimal ephemeral job metadata as necessary. Define export warning for user code and never include credentials. Handle quota errors gracefully; preserve an in-memory result when saving fails.

Fingerprint: SHA-256 over canonical serialization of exact code, context, language, analysis mode, provider, model, effective generation options, schema/prompt/analyzer versions, and non-secret account scope where appropriate. Exclude secrets and force-refresh flag. Preserve whitespace and comments because source ranges matter. Cache only validated complete results; optionally store static results under a separate static fingerprint. Initial policy: TTL 7 days; cap result-cache references at 200 entries or 10 MiB of attributable result payload, whichever comes first. Evict expired then least recently accessed. History retention is separate; eviction does not delete saved history and must not be represented as a total database size cap. Provide separate history deletion/retention controls. Use an IndexedDB index on lastAccessed rather than implementing a linked list solely for interview points. Cache hits update recency atomically and avoid provider calls. Display measured avoided requests; estimate saved tokens from prior actual usage when available.

## 11. Repository structure and local development

```text
bigowl/
  AGENTS.md
  README.md
  apps/
    extension/          # WXT entrypoints, UI, background, worker, storage adapters
    local-gateway/      # Fastify routes, pairing, credentials, provider transport
  packages/
    contracts/          # schemas, message and error types
    analysis-core/      # orchestration interfaces, aggregation, fingerprint
    static-analyzer/    # WASM grammar loading, rules, expression algebra
    ai-providers/       # adapters, prompt construction, fake provider
  benchmarks/          # original fixtures, labels, runner, generated reports
  tests/e2e/
  docs/                 # hld.md, lld.md, security.md, api.md, decisions/
  .github/workflows/ci.yml
  pnpm-workspace.yaml
  package.json
```

Keep cache/storage within extension initially; extract packages only if genuinely reused. Browser packages must not import Node-only modules. Use pnpm workspace scripts: dev, dev:gateway, build, lint, typecheck, test, test:e2e, benchmark:smoke, benchmark:live. Live benchmark requires deliberate opt-in, configured key and a request budget; CI must use fake providers and never incur AI charges. Add .gitignore, example non-secret config, reproducible setup steps and lockfile. Document how to load unpacked extension from WXT build output and start the companion locally. Use a supported Node LTS, record exact versions and keep dependency licenses in review.

## 12. Test and evaluation plan

Unit: AST rules (positive/negative cases, dependent loops, nested/sequential loops, sorting, recursion, syntax errors), expression algebra, canonical fingerprint/version invalidation, cache TTL/LRU, schema validation, evidence bounds, error mapping, prompt construction and redaction. Use fake timers and deterministic fixtures where possible.

Integration: mocked provider responses, 401/403, 429 with Retry-After, timeout, 5xx, invalid JSON, cancellation and duplicate requests. Test gateway authentication, disallowed origins/hosts, oversized body, missing keys and no credentials in responses/logs. Test IndexedDB transaction atomicity, migrations, quota failure, history deletion and duplicate job claims. Test stale result handling and worker restart with ambiguous billed request.

E2E: load extension in Chromium, open side panel or equivalent test entrypoint plus manual real-side-panel smoke test, paste sample, review with fake provider, cache hit, compare revised solution, navigate history, change provider setting, delete data, cancel and show offline result. Test keyboard access and 320 px layout. No real website scraping or paid requests in CI.

Benchmark: curate approximately 100 independently authored and manually labeled examples, stratified across languages and supported/unsupported patterns. Store expected complexity and accepted assumptions, algorithm labels, known bugs and edge cases. Split development and held-out evaluation cases; do not tune on holdout. Compare static-only, LLM-only and hybrid with the same model/settings for AI arms. Measure complexity accuracy and coverage/abstention separately; bug precision and recall, candidate edge-case recall, schema validity, p50/p95 latency, actual reported tokens and cache hit rate. Report sample sizes, hardware, model/version, prompt/analyzer versions, run date and limitations. Use human-verified labels, not solely an LLM judge. Never claim improvement unless measured. Store aggregate benchmark output without credentials.

Proposed targets (not achieved): supported-pattern complexity accuracy ≥90%; schema-valid responses ≥99%; bug precision ≥85%; cached p95 under 200 ms and typical static p95 under 500 ms on documented test hardware; zero duplicate upstream calls in tested concurrent identical-request scenarios; no exposed credentials in security tests. Publish failures and trade-offs honestly.

## 13. Milestones and acceptance gates

### M0 — Scaffold and mock vertical slice
Initialize workspace, WXT React extension, strict TS, Review and History navigation with a separate trusted settings page, CodeMirror input, contracts, fake analysis provider and CI. Review UI must render a fixture and handle loading/error/empty states. No real provider or credentials. Gate: clean install, lint, typecheck, tests and production build; documented unpacked load.

### M1 — Real BYOK review
Add local gateway, pairing, credential adapter, Gemini adapter, consent and token controls, review schema and error handling. Support C++ user-pasted code and context. Gate: mocked integration tests pass; real provider smoke test only if owner explicitly supplies credentials through secure local setup and authorizes usage. No keys in storage/logs.

### M2 — Hybrid analyzer
Integrate bundled C++ grammar, AST rules, source evidence, unknown estimates and worker lifecycle. Add Python after C++ fixtures pass. Gate: static-only offline analysis and hybrid result aggregation work; invalid/unsupported patterns safely abstain. Include initial original benchmark fixtures.

### M3 — Reliability and persistence
Implement persistent job claims, deduplication, bounded concurrency, cancellation, cache, problem-specific history and solution comparison. History uses the public URL platform/slug, a composite IndexedDB index and SPA-aware query invalidation as specified above. Gate: concurrent duplicate requests generate one mocked upstream call; version changes invalidate cache; deletion and restart tests pass; stale results cannot overwrite current review or the newly selected problem's history.

### M4 — Evaluation and release readiness
Add second provider only after policy/contract verification; improve accessibility and onboarding, finish benchmark runner, threat model, packaging, HLD/LLD diagrams and CI. Gather user feedback without collecting private code/keys. Gate: all acceptance tests pass, benchmark report includes real measurements or explicitly states not run, release blockers tracked, privacy policy and terms review complete. No automatic publishing.

## 14. Interview and release deliverables

README: problem, short demo GIF/video made after implementation, installation, supported languages/providers, architecture, privacy, limitations, actual benchmarks and test commands. docs/hld.md: components, data flow, trust boundaries, scaling and failure model. docs/lld.md: interfaces, request sequence, state machine, storage schema, complexity rules. ADRs: local-first vs hosted, gateway vs browser keys, static+AI vs LLM-only, IndexedDB vs server DB, cache strategy, worker lifecycle. Explain that 100,000 installs distribute computation across devices and provider accounts; this is an architectural property, not a demonstrated load-test result. Do not claim exactly-once billing or guaranteed correctness.

Demo: analyze an independently authored inefficient C++ solution, inspect complexity evidence, revise it, compare reviews, repeat identical review to show no additional mocked call, then demonstrate static-only offline mode. Explain a failure case and benchmark trade-off. Resume statements must describe only implemented features and measured results.

Before publishing, verify current LeetCode terms (https://leetcode.com/terms/), Chrome Web Store policies (https://developer.chrome.com/docs/webstore/program-policies/policies), WXT documentation (https://wxt.dev/) and supported provider security/API policies. These links are verification tasks, not a legal compliance guarantee. Publish independent branding and a privacy policy; disclose provider transmission and any local storage. Obtain appropriate authorization before adding platform-specific content extraction.

## 15. First instruction to execute

Start M0 now. Inspect the current directory and existing files. If empty, initialize the pnpm workspace and WXT React TypeScript extension using current compatible tooling. Build Review and History navigation, a separate settings page and a mock review flow, shared Zod contracts, representative original C++ fixture, lint/typecheck/unit tests and CI. Use the smallest runnable implementation; do not install all future dependencies yet. Create README with setup and build commands and docs/decisions/0001-local-first.md. Run available checks and report exact results and any blockers. Do not implement real API credentials or call a paid provider in M0. Continue milestones only after the previous gate is satisfied and the owner has reviewed the implementation.
