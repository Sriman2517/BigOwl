# ADR 0003: Local gateway for Gemini and bundled static analysis

**Status:** accepted for Batch 2.

We keep the provider key in Windows Credential Manager behind a Fastify process bound to `127.0.0.1:48183`. The trusted extension settings page adds, replaces, validates and removes it. The React review UI and LeetCode content script never receive the key. The extension stores a separate random pairing token locally, with Chrome storage limited to trusted extension contexts. The owner explicitly approved this persistence across MV3 service-worker restarts. Its trade-off is that an extension-origin embedded frame can technically access the token; a compromised extension context is outside this guarantee. Never put the provider key in extension storage or logs.

The C++ parser runs in a bundled extension document Web Worker. This avoids blocking the UI and does not assume an MV3 service worker can spawn a dedicated worker. The grammar and runtime WASM ship with the extension; CSP permits WebAssembly compilation but not general JavaScript evaluation. Static findings are conservative and return Unknown when syntax alone cannot justify a bound.

Calling Gemini directly from the browser would expose a long-lived key to extension contexts. A hosted backend adds accounts, infrastructure and privacy cost. A browser-only key model may be reconsidered only if provider policy changes. The gateway is a development companion in Batch 2; packaging and cross-platform credential-store support are release gates.
