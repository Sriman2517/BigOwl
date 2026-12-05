import { useEffect, useState } from 'react';
import { BUDGET_KEY, MODEL_KEY, PAIRING_KEY, gatewayRequest } from './gatewayClient';

export type Theme = 'system' | 'light' | 'dark';
export function SettingsPanel({ theme, setTheme }: { theme: Theme; setTheme: (theme: Theme) => void }) {
  const [token, setToken] = useState('');
  const [key, setKey] = useState('');
  const [paired, setPaired] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [model, setModel] = useState('');
  const [budget, setBudget] = useState(2000);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function refresh() {
    const result = await gatewayRequest<{ configured: boolean }>('/v1/providers');
    setConfigured(result.configured);
    setPaired(true);
    setStatus(result.configured ? 'Gateway connected. Gemini key is stored in Windows Credential Manager.' : 'Gateway connected. Add your Gemini key below.');
  }
  useEffect(() => {
    void browser.storage.local.get([PAIRING_KEY, MODEL_KEY, BUDGET_KEY]).then((saved) => {
      setPaired(typeof saved[PAIRING_KEY] === 'string');
      setModel(typeof saved[MODEL_KEY] === 'string' ? saved[MODEL_KEY] as string : '');
      setBudget(typeof saved[BUDGET_KEY] === 'number' ? saved[BUDGET_KEY] as number : 2000);
      if (typeof saved[PAIRING_KEY] === 'string') void refresh().catch((cause: unknown) => setStatus(cause instanceof Error ? cause.message : 'Gateway is unavailable.'));
    });
  }, []);
  async function action(work: () => Promise<void>) {
    setBusy(true);
    try { await work(); } catch (cause) { setStatus(cause instanceof Error ? cause.message : 'Request failed.'); }
    finally { setBusy(false); }
  }
  function savePairing() { void action(async () => {
    if (!/^[0-9a-fA-F]{64}$/.test(token)) { setStatus('Pairing token must be 64 random hexadecimal characters.'); return; }
    await browser.storage.local.set({ [PAIRING_KEY]: token });
    setToken('');
    await refresh();
  }); }
  function saveKey() { void action(async () => {
    const entered = key;
    setKey('');
    await gatewayRequest('/v1/providers/gemini/credentials', 'PUT', { key: entered });
    setConfigured(true); setModels([]); setModel('');
    await browser.storage.local.remove(MODEL_KEY);
    setStatus('Key saved in Windows Credential Manager. Validate it to list available models.');
  }); }
  function validate() { void action(async () => {
    const result = await gatewayRequest<{ models: string[] }>('/v1/providers/gemini/validate', 'POST');
    setModels(result.models);
    if (model && !result.models.includes(model)) { setModel(''); await browser.storage.local.remove(MODEL_KEY); }
    setStatus(result.models.length ? 'Key validated. Select an available model.' : 'Key works, but no generateContent models are available.');
  }); }
  function remove() { void action(async () => {
    await gatewayRequest('/v1/providers/gemini/credentials', 'DELETE');
    setConfigured(false); setModels([]); setModel('');
    await browser.storage.local.remove(MODEL_KEY);
    setStatus('Gemini key removed from Windows Credential Manager.');
  }); }
  return <section role="region" id="panel-settings" aria-label="Settings" className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
    <h2 className="text-sm font-semibold">Settings</h2>
    <label className="field-label block">Theme<select aria-label="Theme" value={theme} onChange={(event) => setTheme(event.target.value as Theme)} className="field mt-1"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
    <div className="space-y-2 border-t border-[var(--border)] pt-4">
      <h3 className="text-sm font-semibold">Local gateway</h3>
      <p className="text-xs text-[var(--muted)]">Start the gateway on this PC, then enter its pairing token. The token is stored locally in the extension and restricted to trusted extension contexts.</p>
      <label className="field-label block">Pairing token<input type="password" autoComplete="off" aria-label="Pairing token" value={token} onChange={(event) => setToken(event.target.value)} className="field mt-1" /></label>
      <button className="secondary-button" type="button" disabled={busy} onClick={savePairing}>{paired ? 'Replace pairing token' : 'Connect gateway'}</button>
    </div>
    <div className="space-y-2 border-t border-[var(--border)] pt-4">
      <h3 className="text-sm font-semibold">Gemini</h3>
      <p className="text-xs text-[var(--muted)]">Your API key is sent only to the local gateway and stored in Windows Credential Manager. BigOwl sends your pasted code and optional context to Gemini only after you confirm transmission and click Analyze Solution. Provider usage may incur charges.</p>
      <p className="text-xs">Key status: <strong>{configured ? 'Configured (masked)' : 'Not configured'}</strong></p>
      <label className="field-label block">API key<input type="password" autoComplete="off" aria-label="Gemini API key" value={key} onChange={(event) => setKey(event.target.value)} className="field mt-1" /></label>
      <div className="flex flex-wrap gap-2"><button className="secondary-button" type="button" disabled={busy || !paired || !key} onClick={saveKey}>{configured ? 'Replace key' : 'Add key'}</button><button className="secondary-button" type="button" disabled={busy || !configured} onClick={validate}>Validate key and list models</button><button className="secondary-button" type="button" disabled={busy || !configured} onClick={remove}>Remove key</button></div>
      <p className="text-[11px] text-[var(--muted)]">Validation lists models and does not generate content. It makes a provider API request.</p>
      <label className="field-label block">Model<select aria-label="Gemini model" value={model} onChange={(event) => { setModel(event.target.value); void browser.storage.local.set({ [MODEL_KEY]: event.target.value }); }} className="field mt-1"><option value="">Select after validation</option>{model && !models.includes(model) && <option value={model}>{model} · validate availability</option>}{models.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
      <label className="field-label block">Output token budget<input aria-label="Output token budget" type="number" min={256} max={8192} value={budget} onChange={(event) => { const value = Number(event.target.value); setBudget(value); if (value >= 256 && value <= 8192) void browser.storage.local.set({ [BUDGET_KEY]: value }); }} className="field mt-1" /></label>
    </div>
    <p role="status" aria-live="polite" className="text-xs text-[var(--muted)]">{status}</p>
  </section>;
}
