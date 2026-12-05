# Batch 2.3 dependency notes

`web-tree-sitter` and `tree-sitter-cpp`, their WASM assets, copy script and native-build allowlist entries were removed with the custom analyzer. The remaining gateway uses pinned Fastify 5.12.8 and `@napi-rs/keyring` 2.1.2; the extension keeps WXT, React, Tailwind and CodeMirror. See the workspace manifests and lockfile for exact versions. A complete transitive license and packaged binary review remains a release gate. The gateway currently supports Windows Credential Manager only.
