import { Language, Parser } from 'web-tree-sitter';
import { analyzeCpp } from './staticAnalyzer';

let parserPromise: Promise<Parser> | undefined;
function getParser(runtimeUrl: string, grammarUrl: string) {
  parserPromise ??= (async () => {
    await Parser.init({ locateFile: () => runtimeUrl });
    const parser = new Parser();
    parser.setLanguage(await Language.load(grammarUrl));
    return parser;
  })();
  return parserPromise;
}

self.onmessage = async (event: MessageEvent<{ id: string; source: string; runtimeUrl: string; grammarUrl: string }>) => {
  const { id, source, runtimeUrl, grammarUrl } = event.data;
  try {
    const facts = analyzeCpp(source, await getParser(runtimeUrl, grammarUrl));
    self.postMessage({ id, facts });
  } catch {
    self.postMessage({ id, error: 'The bundled C++ parser could not analyze this input.' });
  }
};
