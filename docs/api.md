# Extension message contracts — Batch 2.4

BigOwl has no local HTTP gateway or public server API. Internal runtime messages are accepted only from the exact extension pages listed below. Website content scripts and the sandboxed review cannot call credential operations.

| Message | Allowed sender | Input | Reply |
|---|---|---|---|
| `bigowl:key-status` | `options.html` | type only | configured and remember booleans |
| `bigowl:key-save` | `options.html` | key and remember boolean | configured and remember booleans; never key |
| `bigowl:key-remove` | `options.html` | type only | configured false |
| `bigowl:key-validate` | `options.html` | type only | model names and key status; never key |
| `bigowl:ai-analyze` | `sidepanel.html`, `embedded.html` wrapper | Zod `AnalysisRequest` with consent | validated `Review` or typed error; never key |
| `bigowl:open-settings` | `embedded.html` wrapper | type only | opened boolean |

The sandboxed `review.html` uses a separate `postMessage` bridge to its direct wrapper parent. Its only actions are `preferences`, `settings` and `analyze`. Each request includes UUID ID and per-frame nonce. The wrapper checks child window identity, opaque origin and strict Zod schema before calling a runtime API. The website receives no code or result through this bridge. No generic fetch or key-read action exists.

The background invokes only Gemini `GET /v1beta/models` and `POST /v1beta/models/{model}:generateContent` at `https://generativelanguage.googleapis.com`. API keys travel in the `x-goog-api-key` header, not a URL. The selected model and saved output budget are sent unchanged. BigOwl currently accepts 256–8192 output tokens; an out-of-range Settings entry is visibly marked unsaved, so analysis uses the last saved value. Generation examines all non-thought text parts in order and requires a completed `STOP` candidate plus a Zod-valid review. Response errors distinguish invalid credentials, model/configuration rejection, rate limits, network/timeout/provider failures, empty or truncated results, safety blocks, invalid JSON and schema failures. No silent retry occurs. Diagnostics include the selected model, actual output budget, HTTP status, candidate/part counts and types, finish category, text length, token counts and sanitized validation issue paths/codes. They never include keys, headers, code or response text.
