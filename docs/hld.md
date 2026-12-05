# BigOwl architecture (Batch 2.3)

```mermaid
flowchart LR
  LC[LeetCode public layout DOM] --> CS[WXT content script]
  CS --> TAB[Isolated BigOwl tab and frame]
  TAB --> UI[Shared React Review UI]
  SP[Chrome side panel fallback] --> UI
  UI --> BG[MV3 background: request and response validation]
  BG --> GW[Authenticated 127.0.0.1 gateway]
  GW --> KM[Windows Credential Manager]
  GW --> GEM[Selected Gemini model]
  SETTINGS[Trusted options page] --> GW
```

The content script only manages the injected tab and frame. It reads no LeetCode content. Native tab clicks close the frame, and the right editor stays outside its bounds. Toolbar activation requires an acknowledgment; a failed or unsupported activation opens Chrome’s side panel. Batch 1.1 was manually verified in Chrome and this integration is unchanged by Batch 2.3.

The shared UI snapshots user-pasted source and context only after explicit transmission consent. A typed message reaches the background service worker, which checks sender origin and validates the request with Zod. The background calls only the fixed loopback gateway URL. The gateway authenticates its pairing token, Host and supplied Origin, obtains the Gemini key from Windows Credential Manager, checks the selected model and calls Gemini’s fixed HTTPS endpoint. The provider adapter requests JSON output and validates its shape. The background validates again, removes line references outside the submitted source, and returns a review for React text rendering. There is no local fallback analysis or fabricated review on failure.

The gateway key never reaches the UI or content script. The gateway pairing token persists in trusted extension storage by owner approval; an extension-origin embedded frame can technically read it. Chrome may omit Origin on a privileged extension fetch, so the gateway requires the bearer token even when Origin is absent and rejects any supplied foreign Origin. No generic fetch proxy, network interception, automatic paid retry, or remote code execution exists.

Results are currently in React memory. A UI cancellation discards late responses but cannot ensure Gemini did not consume quota. Gateway requests have a 45-second provider deadline. There is no durable cache, job claim, history or comparison yet. The planned IndexedDB cache, deduplication, bounded concurrency, cancellation and problem-specific History are described in `AGENTS.md` and `docs/lld.md`; they remain Batch 3 work.

The previous bundled Tree-sitter parser, WASM assets and analysis worker were removed under [ADR 0005](decisions/0005-ai-only.md). The manifest no longer asks for the WebAssembly CSP exception. Automated tests use fake provider responses; live Chrome and Gemini verification remain manual gates.
