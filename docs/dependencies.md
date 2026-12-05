# Batch 2.4 dependency notes

The Windows Fastify gateway, `@napi-rs/keyring`, pairing token and localhost permission were removed from the public-release path. The Gemini REST adapter moved into the extension background; it uses native `fetch` and existing shared Zod contracts, with no provider SDK. The extension retains WXT, React, Tailwind and CodeMirror. The old Tree-sitter WASM assets and parser had already been removed in Batch 2.3. See package manifests and `pnpm-lock.yaml` for pinned versions. A complete transitive license and packaged extension review remains a release gate.
