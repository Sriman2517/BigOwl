# BigOwl

BigOwl is an independent Chrome extension for reviewing your own practice code. On supported LeetCode layouts, its tab appears beside Submissions and shows the review in the left pane; the Chrome side panel remains a fallback. It reads no LeetCode problem text, submissions, code editor state, private APIs, or network traffic. You paste code and context yourself.

Batch 2 adds local C++ Tree-sitter analysis and optional Gemini review through a loopback gateway. Static analysis works without a key or network. History, caching, persistent jobs and comparison remain for Batch 3. No code is compiled or executed; findings are estimates, not correctness guarantees.

## Windows setup

Use Node.js 22 or 24 and pnpm 11.25.0. From PowerShell in this repository:

```powershell
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

Open `chrome://extensions`, enable Developer mode, choose **Load unpacked**, and select `apps/extension/.output/chrome-mv3`. Copy the extension ID displayed by Chrome. Reload the extension and LeetCode tab after rebuilding.

For offline static analysis, open a LeetCode problem or the toolbar side panel, paste your own C++ source, leave **Static only · offline** selected and click **Analyze locally**. The worker loads `web-tree-sitter.wasm` and `tree-sitter-cpp.wasm` from the extension package; no remote executable code is loaded.

## Optional Gemini gateway

The local companion is a development script, not a packaged release. Its API key stays in Windows Credential Manager through `@napi-rs/keyring`. The extension stores a separate random gateway pairing token in Chrome local extension storage, restricted to trusted extension contexts. The token is not the Gemini key. The gateway binds only `127.0.0.1:48183` and checks Host, extension ID, supplied Origin and pairing token.

In a PowerShell window, generate a fresh token and start the gateway. Replace the extension ID with the one shown in `chrome://extensions`. Keep this shell open:

```powershell
$env:BIGOWL_EXTENSION_ID = 'PASTE_32_CHARACTER_EXTENSION_ID'
$env:BIGOWL_GATEWAY_TOKEN = [Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
Set-Clipboard $env:BIGOWL_GATEWAY_TOKEN
pnpm dev:gateway
```

Open BigOwl’s gear, paste the clipboard token into **Pairing token**, then click **Connect gateway**. Add your own Gemini key in the trusted settings page. Click **Validate key and list models** (a model-list request, no content generation), select an available model and set the output token budget. BigOwl never displays a saved key. Removing the key deletes its Windows Credential Manager entry. If you start a new gateway shell with a new token, replace the paired token in settings.

Hybrid analysis is explicitly opt-in: select **Static + Gemini**, check the transmission disclosure, then click **Analyze with Gemini**. This sends the pasted source, optional context and static facts to Gemini through the gateway and may consume provider quota. No provider call is made automatically. Provider failure leaves the static result visible with an error. A cancelled or timed-out request may already have consumed quota; there is no automatic retry or provider switch. Do not enter a real key merely to run automated tests.

## Manual Chrome checks

1. Reload the built extension and a LeetCode problem. Confirm one BigOwl tab beside Submissions. Open it, analyze a simple C++ loop and inspect complexity and source lines. Verify Description, Editorial, Solutions and Submissions still dismiss BigOwl, including clicking a previously selected native tab. Reopen BigOwl and verify the right editor works.
2. Confirm the gray toolbar icon activates the embedded review on a supported problem. On another site it should open the side panel. Repeat static analysis there.
3. With the gateway stopped, confirm static analysis still works. Select hybrid with consent and confirm a visible partial result and gateway error.
4. If you choose to test Gemini with your own key and quota, follow gateway setup, validate the key, choose a listed model and run one explicit hybrid analysis. Check that usage appears only when Gemini supplies it. Test invalid key and remove/re-add in settings. This manual paid smoke test was not performed by project tests.
5. Repeat in light and dark themes and a narrow window. Check that the gear opens the separate centered settings tab. Inspect Chrome’s console if worker or gateway loading fails.

## Architecture and limits

- `apps/extension`: WXT React UI, LeetCode content script, browser worker and background messaging.
- `apps/local-gateway`: Fastify loopback API, Gemini REST adapter and Windows Credential Manager adapter.
- `packages/contracts`: shared versioned Zod contracts.
- `docs/hld.md`, `docs/security.md`, `docs/decisions/0003-hybrid-gateway.md`: data flow and security choices.

The Batch 2.2 C++ analyzer uses bundled Tree-sitter syntax, scoped size aliases and a focused STL operation registry. It supports validated additive and multiplicative `for` loops, independent nested and sequential bounds, simple linear recursion, narrow binary-search, two-pointer and sliding-window forms, whole-range sort, and common operations on vector, hash/ordered maps and sets, stack, queue, deque, priority queue and string. It defines size variables, shows source-line evidence and assumptions, and separates expected or amortized time from justified worst-case bounds. Unknown calls, dependent or changing bounds, unrecognized recurrences, unresolved containers, custom comparator/hash costs and variable-size key/element costs return **Unknown**. Sorting auxiliary space is implementation-dependent. Python static analysis is not implemented. Gemini output is schema validated and disagreements with supported static facts are flagged; a static Unknown does not replace an AI estimate. Neither path proves correctness or optimality. Results are in memory for the current UI session only. BigOwl is not affiliated with LeetCode and is intended for authorized practice, not live contest assistance.

The [static analyzer design](docs/static-analyzer.md) explains the rules and limitations. The [51-case benchmark and exact manual Chrome examples](docs/static-benchmark.md) report actual local results and the pending browser smoke check. Run the local benchmark with `pnpm exec tsx apps/extension/scripts/runStatic.ts`; it makes no provider request.
