# BigOwl architecture — Batch 2.4

```mermaid
flowchart LR
  LC[LeetCode public layout] --> CS[WXT content script: placement only]
  CS --> WR[Extension wrapper iframe]
  WR --> SB[Sandboxed React review iframe]
  SB <-->|Validated postMessage, no keys| WR
  SP[Chrome side panel] --> BG[MV3 background]
  WR -->|Typed runtime analysis request| BG
  OPT[Trusted Settings page] -->|Key management messages| BG
  BG --> SES[(chrome.storage.session by default)]
  BG --> LOC[(chrome.storage.local if opted in)]
  BG -->|Fixed HTTPS Gemini API| GEM[Gemini]
```

The content script only manages an independent tab and left-pane overlay. It reads no LeetCode content. Native tab clicks close the overlay; the right editor remains outside it. Toolbar activation requires acknowledgment, with Chrome’s side panel as fallback. This Batch 1.1 behavior was previously manually verified and is unchanged in structure.

The embedded React review now runs in `review.html`, declared in Manifest V3 `sandbox.pages`. Chrome gives it a unique opaque origin and no extension APIs. Its parent `embedded.html` is a small extension-origin wrapper that handles theme forwarding, non-secret preferences, Settings opening and validated analysis requests. The website can see only wrapper messages sent to its page, currently `bigowl:ready`; code and AI responses stay between nested frames. The wrapper verifies `event.source`, opaque origin, a per-frame nonce, action schema and request schema. The review verifies its parent origin, nonce and reply ID. The wrapper has extension privileges, so it is kept small and does not read credentials.

The Settings page is a trusted extension page. It sends the entered key only to the background, which stores it in Chrome session storage by default or local storage after explicit opt-in. Both storage areas are restricted to trusted extension contexts. The background checks the sender page exactly, retrieves the key, validates request and consent, and calls fixed Gemini HTTPS endpoints using a header. The `AIProvider` adapter requests `application/json` with `responseJsonSchema` projected from the shared Zod response contract. It still validates the returned JSON locally; the orchestrator removes impossible source-line references. The UI renders text only. No analysis is fabricated on failure.

Browser-only BYOK eliminates the Windows companion and onboarding steps but leaves keys recoverable from a compromised browser profile or trusted extension context. Google recommends a backend proxy for production client apps; the owner accepted this trade-off. No hosted backend or developer-funded inference exists. See [security notes](security.md) and [ADR 0006](decisions/0006-browser-byok-sandbox.md).

Review results exist only in React memory in this batch. UI cancellation hides late results but cannot ensure Gemini did not consume quota. Cache, deduplication, bounded concurrency, durable cancellation, problem-specific History and comparison are reserved for Batch 3. Automated tests use fake providers; real Chrome/Gemini verification remains manual.
