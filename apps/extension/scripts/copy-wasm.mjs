import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { URL } from 'node:url';

const require = createRequire(import.meta.url);
const destination = new URL('../public/', import.meta.url);
mkdirSync(destination, { recursive: true });
copyFileSync(require.resolve('web-tree-sitter/web-tree-sitter.wasm'), new URL('web-tree-sitter.wasm', destination));
copyFileSync(join(dirname(require.resolve('tree-sitter-cpp/package.json')), 'tree-sitter-cpp.wasm'), new URL('tree-sitter-cpp.wasm', destination));
