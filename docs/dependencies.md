# Batch 2 dependency check

Package manifests inspected in the installed workspace on 2026-11-25:

| Package | Pinned version | Declared license | Use |
|---|---:|---|---|
| web-tree-sitter | 0.27.2 | MIT | Browser WASM parser runtime |
| tree-sitter-cpp | 0.23.4 | MIT | Bundled C++ grammar WASM |
| Fastify | 5.12.8 | MIT | Loopback gateway |
| @napi-rs/keyring | 2.1.2 | MIT | Windows Credential Manager adapter |

The workspace lockfile pins transitive versions. Tree-sitter native package build scripts are disabled because BigOwl uses only bundled WASM; esbuild's install script is allowed for the development toolchain. The gateway is currently Windows-only. A full transitive license and packaged binary review remains a release gate.
