# ADR 0003: Local credential gateway for Gemini

**Status:** historical Batch 2/2.3 decision, superseded by [ADR 0006](0006-browser-byok-sandbox.md) for Batch 2.4.

The provider key stays in Windows Credential Manager behind a Fastify process bound to `127.0.0.1:48183`. The trusted extension settings page adds, replaces, validates and removes it. The React review UI and LeetCode content script never receive the key. The extension stores a separate random pairing token locally, with Chrome storage limited to trusted extension contexts. The owner explicitly approved this persistence across MV3 service-worker restarts. An extension-origin embedded frame can technically access the token, but never the provider key.

Calling Gemini directly from the browser would expose a long-lived key to extension contexts. A hosted backend adds accounts, infrastructure and privacy cost. The gateway is a Windows development companion for now; packaging and cross-platform credential support remain release gates. The former bundled static worker and hybrid result aggregation were removed in Batch 2.3.
