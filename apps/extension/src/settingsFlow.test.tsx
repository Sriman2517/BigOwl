import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SettingsPanel } from './SettingsPanel';
import { KEY_SAVE } from './extensionMessages';

type Listener = (message: unknown, sender: object, sendResponse: (value: unknown) => void) => boolean | undefined;

function area() {
  const values = new Map<string, unknown>();
  return {
    values,
    get: vi.fn(async (keys: string | string[]) => Object.fromEntries((Array.isArray(keys) ? keys : [keys]).map((key) => [key, values.get(key)]))),
    set: vi.fn(async (items: Record<string, unknown>) => { for (const [key, value] of Object.entries(items)) values.set(key, value); }),
    remove: vi.fn(async (key: string) => { values.delete(key); }),
    setAccessLevel: vi.fn(async () => {}),
  };
}

async function setup() {
  vi.resetModules();
  const session = area();
  const local = area();
  let listener: Listener | undefined;
  const sender = { id: 'example', url: 'chrome-extension://example/options.html', origin: 'chrome-extension://example', frameId: 0, tab: { id: 12 } };
  const sendMessage = vi.fn((message: unknown) => new Promise<unknown>((resolve) => {
    if (!listener || listener(message, sender, resolve) !== true) resolve(undefined);
  }));
  const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ models: [{ name: 'models/gemini-test', supportedGenerationMethods: ['generateContent'] }] }), { status: 200 }));
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('browser', {
    runtime: { id: 'example', getURL: (path: string) => `chrome-extension://example${path}`, sendMessage,
      onMessage: { addListener: (callback: Listener) => { listener = callback; } } },
    sidePanel: { setPanelBehavior: vi.fn().mockResolvedValue(undefined) },
    action: { onClicked: { addListener: vi.fn() } },
    storage: { session, local },
  });
  vi.stubGlobal('defineBackground', (start: () => void) => start());
  await import('../entrypoints/background');
  return { session, local, sendMessage, fetchMock };
}

afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Settings to background to storage', () => {
  it('saves a dummy session key, receives status and validates with a mocked provider', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    const { session, local, sendMessage, fetchMock } = await setup();
    render(<SettingsPanel theme="light" setTheme={vi.fn()} />);
    const input = screen.getByLabelText('Gemini API key') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'dummy-test-key' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add key' }));
    await waitFor(() => expect(screen.getByText('Configured (masked)')).toBeTruthy());
    expect(session.values.get('geminiApiKey')).toBe('dummy-test-key');
    expect(input.value).toBe('');
    expect(sendMessage.mock.calls.some(([message]) => (message as { type?: string }).type === KEY_SAVE)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Validate key and list models' }));
    await waitFor(() => expect(screen.getByRole('option', { name: 'gemini-test' })).toBeTruthy());
    expect(fetchMock).toHaveBeenCalledOnce();
    fireEvent.change(screen.getByRole('combobox', { name: 'Gemini model' }), { target: { value: 'gemini-test' } });
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Output token budget' }), { target: { value: '1024' } });
    await waitFor(() => expect(local.values.get('geminiModel')).toBe('gemini-test'));
    await waitFor(() => expect(local.values.get('maxOutputTokens')).toBe(1024));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Output token budget' }), { target: { value: '20000' } });
    expect(screen.getByRole('alert').textContent).toContain('last saved budget (1024)');
    expect(local.values.get('maxOutputTokens')).toBe(1024);
    expect(JSON.stringify(info.mock.calls)).not.toContain('dummy-test-key');
  }, 15_000);

  it('retains the typed key when Chrome storage rejects the write', async () => {
    const { session } = await setup();
    session.set.mockRejectedValueOnce(new Error('test storage failure'));
    render(<SettingsPanel theme="light" setTheme={vi.fn()} />);
    const input = screen.getByLabelText('Gemini API key') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'dummy-test-key' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add key' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('storage failed'));
    expect(input.value).toBe('dummy-test-key');
    expect(session.values.has('geminiApiKey')).toBe(false);
    expect(screen.getByText('Not configured')).toBeTruthy();
  }, 15_000);
});
