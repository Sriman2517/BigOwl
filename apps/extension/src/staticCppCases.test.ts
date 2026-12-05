import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { Language, Parser } from 'web-tree-sitter';
import { analyzeCpp } from './staticAnalyzer';
import { staticCppCases } from '../../../benchmarks/staticCppCases';

let parser: Parser;
beforeAll(async () => {
  const runtime = resolve('apps/extension/public/web-tree-sitter.wasm');
  const grammar = resolve('apps/extension/public/tree-sitter-cpp.wasm');
  await Parser.init({ locateFile: () => runtime });
  parser = new Parser();
  parser.setLanguage(await Language.load(new Uint8Array(readFileSync(grammar))));
});

describe('original labeled C++ static fixtures using packaged WASM', () => {
  it('uses the same WASM bytes shipped by the extension build', () => {
    expect(readFileSync(resolve('apps/extension/public/web-tree-sitter.wasm'))).toEqual(readFileSync(resolve('apps/extension/node_modules/web-tree-sitter/web-tree-sitter.wasm')));
    expect(readFileSync(resolve('apps/extension/public/tree-sitter-cpp.wasm'))).toEqual(readFileSync(resolve('apps/extension/node_modules/tree-sitter-cpp/tree-sitter-cpp.wasm')));
  });
  it.each(staticCppCases)('$id', (item) => {
    const facts = analyzeCpp(item.source, parser);
    if (item.supported) {
      expect(facts.time, facts.derivation).toBe(item.expectedTime);
      expect(facts.auxiliarySpace, facts.assumptions?.join('; ')).toBe(item.expectedSpace);
      if (item.expectedWorst) expect(facts.worstCaseTime).toBe(item.expectedWorst);
    } else {
      expect(facts.time, facts.derivation).toBe('Unknown');
      if (item.expectedSpace === 'Unknown') expect(facts.auxiliarySpace, facts.assumptions?.join('; ')).toBe('Unknown');
    }
    expect(facts.parseErrors).toBe(false);
  });
});
