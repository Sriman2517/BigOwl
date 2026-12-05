# Batch 2 security boundary

- Only the trusted options page accepts the Gemini key. It sends it over authenticated loopback HTTP to the gateway and clears the form value after submission. Windows Credential Manager stores it through `@napi-rs/keyring`; no plaintext fallback is provided.
- The gateway binds IPv4 loopback, checks exact Host, rejects any supplied foreign Origin, requires a 64-character random hex pairing token and exposes only fixed routes. Chrome may omit Origin on privileged extension fetches, so the token is required even when Origin is absent. Network destinations are fixed to Gemini and redirects are rejected.
- The pairing token persists in Chrome local extension storage as approved. `TRUSTED_CONTEXTS` blocks content scripts from reading the storage area. The extension-origin embedded frame is trusted by Chrome and could read it; no Gemini key is stored there.
- The background accepts AI messages only from extension-origin pages and validates payloads with Zod. The content script is restricted to `https://leetcode.com/problems/*` and does not receive credentials, code or provider responses.
- Hybrid review requires explicit selection and consent. No automatic generation, retry, provider switch, telemetry, remote code or code execution occurs. Static mode works offline. Provider responses and code are rendered as React text.
- Chrome CSP permits packaged scripts and `wasm-unsafe-eval` solely for local parser WASM. No `unsafe-eval`, remote scripts or broad network host permission is granted.
- Gateway installation, real Windows keyring behavior, extension-to-gateway fetch headers and real Gemini responses require manual Chrome/Windows verification. Automated tests use fakes and do not consume provider quota.
