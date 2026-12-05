# BigOwl

BigOwl is an independent Chrome extension for reviewing your own practice code with Gemini. On supported LeetCode layouts, its tab appears beside Submissions in the left pane; Chrome’s side panel remains a fallback. BigOwl reads no LeetCode problem text, submissions, editor state, private APIs or network traffic. Paste your own code and optional context. The review is an AI estimate, not a correctness or test-passage guarantee.

Batch 2.3 uses **AI-only analysis**. There is no offline analysis or mock result when Gemini is unavailable. History, caching, request deduplication and comparison are reserved for Batch 3 after the owner verifies Gemini in Chrome.

## Build and load on Windows

Use Node.js 22 or 24 and pnpm 11.25.0. From PowerShell in the repository:

```powershell
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select `apps/extension/.output/chrome-mv3`. Copy the extension ID shown by Chrome. After each rebuild, reload the extension and the LeetCode tab.

## Gemini setup

The local companion is a development script, not a packaged release. It listens only on `127.0.0.1:48183`. The Gemini API key is kept in Windows Credential Manager through `@napi-rs/keyring`; the extension stores a separate random gateway pairing token in Chrome local storage, restricted to trusted extension contexts. The key is never returned to the extension.

In a PowerShell window, generate a fresh token and start the gateway. Replace the extension ID with the one from `chrome://extensions`. Keep the shell open:

```powershell
$env:BIGOWL_EXTENSION_ID = 'PASTE_32_CHARACTER_EXTENSION_ID'
$env:BIGOWL_GATEWAY_TOKEN = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
Set-Clipboard $env:BIGOWL_GATEWAY_TOKEN
pnpm dev:gateway
```

Open BigOwl’s gear in the extension, paste the token into **Pairing token**, and choose **Connect gateway**. Add your own Gemini API key in that trusted settings page. Choose **Validate key and list models** (a provider model-list request, not content generation), select an available model, and set an output-token budget. The key can be replaced or removed there. If you restart the gateway with a new token, replace the saved pairing token in settings.

Paste your code and optional problem context, check the transmission consent box, then choose **Analyze Solution**. This sends the pasted input through the local gateway to Gemini and may consume quota. Consent resets after a submitted request. There is no automatic request, retry or provider switch. A cancelled or timed-out request may already have consumed quota. Do not use a real key for automated tests.

## Manual Chrome verification

1. Reload the built extension and a LeetCode problem page. Confirm one BigOwl tab beside Submissions; open it and confirm the right code editor remains usable. Click each native Description, Editorial, Solutions and Submissions tab while BigOwl is open, including an already-selected tab; BigOwl should close. Reopen it repeatedly.
2. Click the gray toolbar icon on a supported problem: it should activate the embedded review. On another website, it should open the side panel. Check the separate centered settings page and light/dark themes.
3. With no configured key, paste your own C++ code, check consent, and choose **Analyze Solution**. Expect an actionable **Configure API Key** action and no review. With the gateway stopped, expect a connection error and no review.
4. If you deliberately authorize a provider request with your own key and quota, follow setup above. Validate the key, select a listed model, enter a small original code sample, check consent, and analyze once. Confirm approach, complexity, derivation, code quality, potential issues, edge cases and valid source lines. Inspect actual token usage only if Gemini returns it. Repeat only by choosing Analyze Solution again.

The real Gemini smoke test has **not** been performed by the automated suite and remains an owner verification gate before Batch 3.

## Architecture and limits

- `apps/extension`: WXT React UI, narrow LeetCode content script, typed background messaging and AI result validation.
- `apps/local-gateway`: Fastify loopback API, `AIProvider` interface, Gemini REST adapter and Windows Credential Manager adapter.
- `packages/contracts`: shared Zod request, response and review schemas.
- `docs/hld.md`, `docs/lld.md`, `docs/security.md`, `docs/api.md`, `docs/decisions/0005-ai-only.md`: data flow, security and the simplification decision.

Gemini output is validated for shape; out-of-range source-line references are removed. Neither step proves that a complexity estimate or finding is correct. Results remain in React memory for the current UI session. BigOwl is not affiliated with LeetCode and is intended for authorized practice, not live contest assistance.
