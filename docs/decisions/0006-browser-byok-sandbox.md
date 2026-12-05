# ADR 0006: Browser-only BYOK with sandboxed embedded review

**Status:** accepted for Batch 2.4 by the owner. The prior AI-only gateway implementation is preserved in local Git commit `ce377ee`. No push or publication is authorized.

## Decision

BigOwl calls Gemini directly from the MV3 background using a user-owned API key. Keys default to `chrome.storage.session`, with an optional explicit **Remember API key on this device** choice using `chrome.storage.local`. Both areas are restricted to `TRUSTED_CONTEXTS`. Credential entry remains in the trusted options page. The background alone retrieves keys for provider requests and never returns them to the review UI. The provider interface, Zod contracts and AI-only orchestrator remain.

The embedded React review moves to a manifest sandbox page, which Chrome serves from a unique opaque origin with no extension APIs. A minimal extension-origin wrapper is its parent inside LeetCode. It validates source window, origin, per-frame nonce, action and request schema before forwarding analysis to the background. It supports only preferences, opening Settings and analysis; there is no key-management or arbitrary network action. The content script and LeetCode DOM integration remain placement-only. The side panel directly messages the background.

The manifest requests only `https://generativelanguage.googleapis.com/*` host access for the fixed Gemini REST endpoints. The old Fastify gateway, pairing token, Windows Credential Manager requirement, localhost host permission and OpenAPI definition are removed. Existing users upgrading from the development gateway must enter their Gemini key in Settings; BigOwl cannot migrate a key out of Windows Credential Manager.

## Rationale and alternatives

The local gateway protected the key in the OS credential store, but public users would need Node.js, terminal setup, an extension ID and a pairing token. A developer-hosted proxy would add accounts, infrastructure, cost and code transfer to BigOwl servers. Direct calls from an unsandboxed embedded extension frame would allow its React bundle to read trusted extension storage. The sandbox plus narrow wrapper preserves the current LeetCode UI while keeping the large review bundle without extension APIs.

Google [recommends a backend proxy for production client apps](https://aistudio.google.com/docs/api-key#security). The owner explicitly accepted the browser-only BYOK trade-off for this product. Chrome [documents](https://developer.chrome.com/docs/extensions/reference/manifest/sandbox) that sandbox pages have no extension APIs and communicate through `postMessage`; [storage access levels](https://developer.chrome.com/docs/extensions/reference/api/storage) restrict content scripts but include other trusted extension pages. Thus the wrapper still technically has storage access, even though it contains no key-reading code. Browser-profile access, a compromised browser or local malware remain risks. The UI discloses local persistence and recommends dedicated Gemini-restricted keys. This architecture does not describe browser storage as an encrypted vault.

## Consequences

Onboarding is install, open Settings, enter and validate key, select model, analyze with explicit consent. There is no companion process or developer-funded inference. Session-only keys disappear on browser restart; remembered keys persist locally. Provider requests may consume the user's quota. Live Gemini and sandbox behavior require manual Chrome verification before release. Batch 3 persistence, cache, deduplication, concurrency, cancellation and problem-specific History remain out of scope.
