import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Language, Parser } from 'web-tree-sitter';
import { analyzeCpp } from '../src/staticAnalyzer';
import { staticCppCases } from '../../../benchmarks/staticCppCases';

const runtime = resolve('apps/extension/public/web-tree-sitter.wasm');
const grammar = resolve('apps/extension/public/tree-sitter-cpp.wasm');
await Parser.init({ locateFile: () => runtime });
const parser = new Parser();
parser.setLanguage(await Language.load(new Uint8Array(readFileSync(grammar))));

const results = staticCppCases.map((item) => {
  const start = performance.now();
  const facts = analyzeCpp(item.source, parser);
  const latencyMs = performance.now() - start;
  const attempted = facts.time !== 'Unknown';
  const correct = attempted && facts.time === item.expectedTime && facts.auxiliarySpace === item.expectedSpace && (!item.expectedWorst || facts.worstCaseTime === item.expectedWorst);
  return { id: item.id, supported: item.supported, expectedTime: item.expectedTime, actualTime: facts.time, expectedSpace: item.expectedSpace, actualSpace: facts.auxiliarySpace, expectedWorst: item.expectedWorst, actualWorst: facts.worstCaseTime, attempted, correct, latencyMs: Number(latencyMs.toFixed(3)) };
});
const attempted = results.filter((item) => item.attempted).length;
const correct = results.filter((item) => item.correct).length;
const latencies = results.map((item) => item.latencyMs).sort((a, b) => a - b);
const percentile = (fraction: number) => latencies[Math.min(latencies.length - 1, Math.ceil(fraction * latencies.length) - 1)];
const summary = {
  total: results.length,
  supported: results.filter((item) => item.supported).length,
  correct,
  unknown: results.length - attempted,
  incorrect: attempted - correct,
  accuracyAmongAttempted: attempted ? Number((correct / attempted).toFixed(3)) : 0,
  coverage: Number((attempted / results.length).toFixed(3)),
  latencyMs: { p50: percentile(0.5), p95: percentile(0.95) },
  runtime: { node: process.version, platform: process.platform, arch: process.arch },
};
console.log(JSON.stringify({ summary, results }, null, 2));
