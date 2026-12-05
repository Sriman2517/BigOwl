# BigOwl architecture (Batch 2.2)

```mermaid
flowchart LR
  LC[LeetCode public DOM] --> CS[WXT content script]
  CS --> TAB[Shadow DOM BigOwl tab]
  TAB --> FRAME[Extension-origin embedded frame]
  FRAME --> UI[Shared React Review UI]
  SP[Chrome side panel fallback] --> UI
  UI --> W[Extension document Web Worker]
  W --> WASM[Bundled Tree-sitter C++ WASM]
  UI --> ORCH[Analysis orchestrator]
  ORCH --> BG[MV3 background message boundary]
  BG --> GW[Authenticated 127.0.0.1 gateway]
  GW --> KM[Windows Credential Manager]
  GW --> GEM[Gemini REST API]
  SETTINGS[Trusted options page] --> GW
```

The content script only places and manages the BigOwl tab and frame. It reads no LeetCode content. Native tab clicks close the frame; the right editor remains outside its bounds. The toolbar action uses acknowledgment-based activation and opens Chrome’s side panel if activation fails or the site is unsupported. Batch 1.1 manual Chrome checks covered this behavior; Batch 2 has not changed the content script.

The shared UI snapshots user-pasted source and context and sends source to a bundled worker, which loads local WASM and traverses C++ syntax. Batch 2.2 separates scoped symbol/type and size-alias resolution, a centralized STL cost registry, symbolic bound composition, and the analyzer's bounded traversal and evidence reporting. Known loop initialization, condition and progress are checked before costs are multiplied. Local container growth is bounded by enclosing loops. Hash operations distinguish expected from collision worst case; vector and string append use amortized sequence bounds. Unsupported calls, changed bounds, unknown key/element costs and custom comparison work abstain. Source observations stay in expandable evidence; the complexity card presents the inference and its assumptions. Details and evaluation are in [static analyzer design](static-analyzer.md) and [benchmark results](static-benchmark.md).

In hybrid mode the user selects Gemini and consents to transmission. The UI sends a validated request and static facts through a typed message to the background service worker. The background orchestrates static-only or hybrid aggregation and calls only the fixed local gateway URL; it never receives the API key. The gateway authenticates the pairing token and supplied Origin, reads the key from Windows Credential Manager, calls only the fixed Gemini HTTPS endpoint, validates structured JSON and returns a review. The background cross-checks AI complexity against supported static estimates. A static Unknown never replaces an AI result; the review marks that AI estimate as not statically verified. Provider failure yields static findings.

Chrome may omit Origin on a privileged extension service-worker fetch. The gateway accepts that only with a valid pairing token, while rejecting every supplied foreign Origin and Host. Results stay in React memory; no history, cache, durable jobs or comparison exists in Batch 2. Cancellation stops local worker work and discards late UI results, but cannot guarantee that an already sent Gemini request was not billed. The gateway has a 45-second provider deadline and does not automatically retry.

The worker runs in an extension document, not the MV3 service worker. The manifest allows packaged scripts and `wasm-unsafe-eval`, required by Chrome for WebAssembly. The Tree-sitter package contains Emscripten `eval` branches in its JS bundle; CSP does not permit them, and the shipped WASM exports do not use them. The owner manually verified the Batch 2 static worker in Chrome; Batch 2.2 inference changes require a new manual smoke test. Automated tests parse using the exact WASM bytes copied into the extension package, but do not replace that browser check.

## Planned problem-specific History (Batch 3)

History will derive platform and slug from the public problem URL. A composite IndexedDB index `[platform+problemSlug+createdAt]` will serve attempts for the current problem, showing approach, time, auxiliary space and timestamp. Users can compare same-problem attempts or choose View all history. An empty state will explain when no reviews exist. SPA route changes must invalidate the old problem query. No LeetCode internal API or scraped database is involved. Persistence and comparison are not part of Batch 2.
