import type { StaticFacts } from '@bigowl/contracts';

let worker: Worker | undefined;
export function analyzeStatic(source: string, signal: AbortSignal): Promise<StaticFacts> {
  if (signal.aborted) return Promise.reject(new DOMException('Cancelled', 'AbortError'));
  worker ??= new Worker(new URL('./staticWorker.ts', import.meta.url), { type: 'module' });
  const current = worker;
  const id = crypto.randomUUID();
  return new Promise<StaticFacts>((resolve, reject) => {
    const timeout = window.setTimeout(() => {
      cleanup();
      current.terminate();
      if (worker === current) worker = undefined;
      reject(new Error('Static parser timed out. Reduce source size and retry.'));
    }, 10_000);
    function cleanup() {
      window.clearTimeout(timeout);
      current.removeEventListener('message', receive);
      current.removeEventListener('error', onError);
      signal.removeEventListener('abort', onAbort);
    }
    function receive(event: MessageEvent<{ id: string; facts?: StaticFacts; error?: string }>) {
      if (event.data.id !== id) return;
      cleanup();
      if (event.data.facts) resolve(event.data.facts);
      else reject(new Error(event.data.error ?? 'Static analysis failed'));
    }
    function onError() {
      cleanup();
      current.terminate();
      if (worker === current) worker = undefined;
      reject(new Error('Static parser worker failed'));
    }
    function onAbort() {
      cleanup();
      current.terminate();
      if (worker === current) worker = undefined;
      reject(new DOMException('Cancelled', 'AbortError'));
    }
    current.addEventListener('message', receive);
    current.addEventListener('error', onError);
    signal.addEventListener('abort', onAbort, { once: true });
    current.postMessage({ id, source, runtimeUrl: browser.runtime.getURL('/web-tree-sitter.wasm'), grammarUrl: browser.runtime.getURL('/tree-sitter-cpp.wasm') });
  });
}
