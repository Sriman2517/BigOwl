import Fastify from 'fastify';
import { gatewayAnalysisSchema } from '@bigowl/contracts';
import { GeminiProvider, ProviderError, type AIProvider } from './provider.js';

export interface KeyStore { get(): Promise<string | null>; set(key: string): Promise<void>; remove(): Promise<void> }
export function windowsKeyStore(): KeyStore {
  if (process.platform !== 'win32') throw new Error('This gateway currently supports Windows Credential Manager only.');
  const entry = import('@napi-rs/keyring').then(({ AsyncEntry }) => new AsyncEntry('BigOwl Gemini API', 'default'));
  return { get: async () => (await entry).getPassword(), set: async (key) => (await entry).setPassword(key), remove: async () => { await (await entry).deletePassword(); } };
}

export function createServer(config: { token: string; extensionId: string; keys: KeyStore; provider: AIProvider }) {
  const app = Fastify({ logger: false, bodyLimit: 96 * 1024 });
  const origin = `chrome-extension://${config.extensionId}`;
  app.addHook('onRequest', async (request, reply) => {
    // Chrome extension service-worker fetch may omit Origin with host permission.
    // Reject every supplied foreign Origin; the bearer token authenticates absent-Origin requests.
    if (request.headers.host !== '127.0.0.1:48183' || (request.headers.origin !== undefined && request.headers.origin !== origin) || (request.method === 'OPTIONS' && request.headers.origin !== origin)) {
      reply.code(403).send({ code: 'forbidden', message: 'Caller origin or host rejected.' }); return;
    }
    reply.header('Access-Control-Allow-Origin', origin).header('Vary', 'Origin');
    if (request.method === 'OPTIONS') {
      reply.header('Access-Control-Allow-Methods', 'GET,PUT,POST,DELETE,OPTIONS').header('Access-Control-Allow-Headers', 'Authorization,Content-Type').code(204).send(); return;
    }
    if (request.headers.authorization !== `Bearer ${config.token}`) {
      reply.code(401).send({ code: 'unauthorized', message: 'Pairing token rejected.' });
    }
  });
  app.setErrorHandler((error, _request, reply) => {
    const status = error instanceof Error && 'statusCode' in error ? error.statusCode : undefined;
    if (error instanceof ProviderError) reply.code(error.status).send({ code: error.code, message: error.message });
    else if (status === 400 || status === 413) reply.code(status).send({ code: 'invalid_request', message: 'Request body is invalid or too large.' });
    else reply.code(500).send({ code: 'gateway_error', message: 'Local gateway failed. Check its setup and retry.' });
  });
  app.get('/health', async () => ({ status: 'ready', version: 1 }));
  app.get('/v1/providers', async () => {
    const key = await config.keys.get();
    return { configured: !!key };
  });
  app.put('/v1/providers/gemini/credentials', async (request, reply) => {
    const key = (request.body as { key?: unknown } | null)?.key;
    if (typeof key !== 'string' || key.length < 20 || key.length > 512) return reply.code(400).send({ code: 'invalid_key', message: 'Enter a valid API key format.' });
    await config.keys.set(key);
    return { configured: true };
  });
  app.delete('/v1/providers/gemini/credentials', async () => { await config.keys.remove(); return { configured: false }; });
  app.post('/v1/providers/gemini/validate', async () => {
    const key = await config.keys.get();
    if (!key) throw new ProviderError('invalid_credentials', 'Add a Gemini key in Settings.', 401);
    return { models: await config.provider.models(key) };
  });
  app.post('/v1/analysis', async (request, reply) => {
    const parsed = gatewayAnalysisSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ code: 'invalid_request', message: 'Analysis request is invalid.' });
    const key = await config.keys.get();
    if (!key) throw new ProviderError('invalid_credentials', 'Add a Gemini key in Settings.', 401);
    const models = await config.provider.models(key);
    if (!models.includes(parsed.data.request.model ?? '')) throw new ProviderError('model_unavailable', 'Selected model is unavailable for this key.', 400);
    return config.provider.analyze(parsed.data.request, key);
  });
  return app;
}

if (process.argv[1]?.endsWith('server.ts')) {
  const token = process.env.BIGOWL_GATEWAY_TOKEN;
  const extensionId = process.env.BIGOWL_EXTENSION_ID;
  if (!token || !/^[0-9a-fA-F]{64}$/.test(token) || !extensionId || !/^[a-p]{32}$/.test(extensionId)) throw new Error('Set BIGOWL_GATEWAY_TOKEN (64 random hex characters) and BIGOWL_EXTENSION_ID (Chrome extension ID).');
  const app = createServer({ token, extensionId, keys: windowsKeyStore(), provider: new GeminiProvider() });
  await app.listen({ host: '127.0.0.1', port: 48183 });
  process.stdout.write('BigOwl gateway listening on 127.0.0.1:48183\n');
}
