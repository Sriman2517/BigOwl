import { afterEach, describe, expect, it, vi } from 'vitest';
import { gatewayRequest } from './gatewayClient';

afterEach(() => { vi.unstubAllGlobals(); });

describe('trusted gateway client', () => {
  it('requires pairing before making a request', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('browser', { storage: { local: { get: vi.fn().mockResolvedValue({}) } } });
    vi.stubGlobal('fetch', fetchMock);
    await expect(gatewayRequest('/v1/providers')).rejects.toMatchObject({ code: 'not_paired' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('maps unavailable gateway and malformed success response to actionable errors', async () => {
    vi.stubGlobal('browser', { storage: { local: { get: vi.fn().mockResolvedValue({ gatewayPairingToken: 'a'.repeat(64) }) } } });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    await expect(gatewayRequest('/v1/providers')).rejects.toMatchObject({ code: 'network' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('not JSON', { status: 200 })));
    await expect(gatewayRequest('/v1/providers')).rejects.toMatchObject({ code: 'bad_schema' });
  });
});
