# BigOwl

BigOwl is an independent Chrome extension that reviews your own practice code with your Gemini API key. On supported LeetCode layouts, a BigOwl tab appears beside Submissions in the left pane; Chrome’s side panel is the fallback. BigOwl does not read LeetCode problem text, submissions, editor state, private APIs or network traffic. Paste your own code and optional context. AI feedback is an estimate, not a correctness or test-passage guarantee.

Batch 2.4 uses **browser-only BYOK**. There is no BigOwl account, gateway, pairing token or companion app. History, caching, request deduplication and comparison remain Batch 3 work after the owner verifies Gemini in Chrome. There is no offline or fake analysis when Gemini is unavailable.

## Build and load on Windows

Use Node.js 22.13+ or 24 and pnpm 11.25.0. From PowerShell in this repository:

```powershell
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select `apps/extension/.output/chrome-mv3`. Reload the extension and the LeetCode tab after each rebuild. No terminal process is needed after building or installing the extension.

## Gemini setup

1. Open BigOwl’s gear to visit its separate Settings page. Create a dedicated API key in [Google AI Studio](https://aistudio.google.com/apikey), restricted to the Gemini API where supported.
2. Paste the key into Settings. Leave **Remember API key on this device** unchecked for session-only storage, or explicitly choose it to keep the key in Chrome extension local storage across restarts. Chrome storage is not an encrypted credential vault; local device or browser-profile access can expose a remembered key. The key is not synced by BigOwl.
3. Select **Add key** or **Replace key**, then **Validate key and list models**. Validation contacts Gemini without generating content and may use quota. Select a listed model and set an output-token budget. You can replace or remove the key at any time.
4. Paste your own code and optional context, check the transmission consent box, and choose **Analyze Solution**. This sends only that user-provided input directly to Gemini using your key and may consume quota. Consent resets after each request. There is no automatic generation, retry or provider switch. Cancellation or timeout may occur after Gemini has consumed quota.

Google [recommends a backend proxy for production client apps](https://aistudio.google.com/docs/api-key#security). BigOwl’s owner chose browser-only BYOK for consumer onboarding and accepts the remaining browser-side key risk. Prefer a dedicated, restricted key; monitor your Gemini usage and revoke a key in Google AI Studio if you suspect exposure.

## Manual Chrome verification

1. Reload the built extension and a LeetCode problem page. Confirm one BigOwl tab beside Submissions. Open it, verify the right editor remains usable, then click each native Description, Editorial, Solutions and Submissions tab while BigOwl is open, including an already-selected tab. Each click should restore native content. Reopen BigOwl repeatedly.
2. Click the toolbar icon on a supported problem: it should activate the embedded review. On another site it should open the side panel. Check the separate centered Settings page and light/dark themes.
3. In the embedded review frame’s DevTools context, evaluate `typeof chrome === 'undefined' || !chrome.storage`; it should be `true` because the review is manifest sandboxed. The wrapper and trusted Settings page remain extension contexts. Confirm the production manifest lists `review.html` under `sandbox.pages` and only `https://generativelanguage.googleapis.com/*` under `host_permissions`.
4. With no key, paste a small original C++ sample, check consent and choose **Analyze Solution**. Expect **Configure API Key** and no fabricated review. Add a test key, validate, select a model, and remove it; check the masked status. Test session-only storage across a browser restart, then optional remembered storage with a separate test key if desired.
5. Only if you authorize a real Gemini request with your own key and quota: analyze one original sample. Check approach, complexity, derivation, code quality, potential issues, edge cases and valid source lines. Verify the request uses the `x-goog-api-key` header and fixed Gemini HTTPS host, never a URL key parameter. Repeat only by choosing Analyze Solution again.

Automated tests use fake responses and do not make paid calls. After a live HTTP 200 response failed Zod validation on assumption arrays and enum values, BigOwl now sends Gemini a JSON response schema derived from the same Zod contract used locally. Reload the unpacked extension and perform one owner-authorized analysis to verify this change in Chrome; provider schema enforcement does not verify complexity claims. A successful live analysis after this change has not yet been observed.

## Architecture and limits

- `apps/extension`: WXT React UI, LeetCode content script, sandboxed review page, narrow trusted wrapper, background Gemini adapter and credential storage.
- `packages/contracts`: shared Zod request, response and review schemas.
- `docs/hld.md`, `docs/lld.md`, `docs/security.md`, `docs/api.md`, `docs/privacy-policy-draft.md` and `docs/decisions/`: design, boundaries and decisions.

The sandboxed embedded review cannot call extension APIs or directly read credential storage. Its wrapper can access extension APIs and is deliberately small; it accepts only validated messages from its own child. The background retrieves keys and calls Gemini. Chrome extension storage does not protect against a compromised browser, malicious extension or local malware. Zod and source-line checks reduce malformed output but cannot verify AI claims. Reviews remain in React memory during this batch. BigOwl is not affiliated with LeetCode and is for authorized practice, not live contest assistance.
