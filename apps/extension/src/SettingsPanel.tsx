import { useEffect, useState } from 'react';
import { BUDGET_KEY, KEY_REMOVE, KEY_SAVE, KEY_STATUS, KEY_VALIDATE, MODEL_KEY, type KeyReply } from './extensionMessages';
import { diagnosticErrorKind } from './credentialDiagnostics';

export type Theme = 'system' | 'light' | 'dark';
export function SettingsPanel({ theme, setTheme }: { theme: Theme; setTheme: (theme: Theme) => void }) {
  const [key, setKey] = useState('');
  const [remember, setRemember] = useState(false);
  const [configured, setConfigured] = useState(false);
  const [models, setModels] = useState<string[]>([]);
  const [model, setModel] = useState('');
  const [budget, setBudget] = useState(2000);
  const [savedBudget, setSavedBudget] = useState(2000);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void Promise.all([browser.storage.local.get([MODEL_KEY, BUDGET_KEY]), browser.runtime.sendMessage({ type: KEY_STATUS }) as Promise<KeyReply>])
      .then(([saved, reply]) => {
        setModel(typeof saved[MODEL_KEY] === 'string' ? saved[MODEL_KEY] as string : '');
        const configuredBudget = typeof saved[BUDGET_KEY] === 'number' ? saved[BUDGET_KEY] as number : 2000;
        setBudget(configuredBudget); setSavedBudget(configuredBudget);
        if (reply.ok) { setConfigured(reply.configured); setRemember(reply.remember); }
      }).catch((cause: unknown) => {
        console.warn('[BigOwl] settings status request failed', { errorKind: diagnosticErrorKind(cause) });
        setStatus('Cannot read BigOwl settings. Reload the extension and retry.');
      });
  }, []);
  async function action(work: () => Promise<void>) {
    setBusy(true);
    try { await work(); } catch (cause) { setStatus(cause instanceof Error ? cause.message : 'Request failed.'); }
    finally { setBusy(false); }
  }
  async function send(type: string, extra?: Record<string, unknown>): Promise<Extract<KeyReply, { ok: true }>> {
    console.info('[BigOwl] settings credential request sent', { operation: type });
    let reply: KeyReply | undefined;
    try { reply = await browser.runtime.sendMessage({ type, ...extra }) as KeyReply | undefined; }
    catch (cause) {
      console.warn('[BigOwl] settings credential transport failed', { operation: type, errorKind: diagnosticErrorKind(cause) });
      throw new Error('Cannot reach BigOwl background. Reload the extension and retry.');
    }
    console.info('[BigOwl] settings credential reply received', { operation: type, outcome: reply?.ok === true ? 'ok' : reply?.ok === false ? 'rejected' : 'missing' });
    if (!reply) throw new Error('BigOwl background did not respond. Reload the extension and retry.');
    if (!reply.ok) throw new Error(reply.message);
    return reply;
  }
  function saveKey() { void action(async () => {
    const entered = key.trim();
    const reply = await send(KEY_SAVE, { key: entered, remember });
    if (!reply.configured) throw new Error('BigOwl could not confirm the saved key. Retry or reload Settings.');
    setKey('');
    setConfigured(reply.configured); setRemember(reply.remember); setModels([]); setModel('');
    await browser.storage.local.remove(MODEL_KEY);
    setStatus(remember ? 'Key saved on this device. Validate it to list models.' : 'Key saved for this browser session. Validate it to list models.');
  }); }
  function validate() { void action(async () => {
    const reply = await send(KEY_VALIDATE);
    const available = reply.models ?? [];
    setModels(available);
    if (model && !available.includes(model)) { setModel(''); await browser.storage.local.remove(MODEL_KEY); }
    setStatus(available.length ? 'Key validated. Select an available model.' : 'Key works, but no generateContent models are available.');
  }); }
  function remove() { void action(async () => {
    await send(KEY_REMOVE);
    setConfigured(false); setRemember(false); setModels([]); setModel(''); setKey('');
    await browser.storage.local.remove(MODEL_KEY);
    setStatus('Gemini API key removed from BigOwl storage.');
  }); }
  return <section role="region" id="panel-settings" aria-label="Settings" className="space-y-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
    <h2 className="text-sm font-semibold">Settings</h2>
    <label className="field-label block">Theme<select aria-label="Theme" value={theme} onChange={(event) => setTheme(event.target.value as Theme)} className="field mt-1"><option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option></select></label>
    <div className="space-y-2 border-t border-[var(--border)] pt-4">
      <h3 className="text-sm font-semibold">Gemini</h3>
      <p className="text-xs text-[var(--muted)]">Get your own key from <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer" className="text-[var(--accent)] underline">Google AI Studio</a>. Use a dedicated key restricted to the Gemini API. Your pasted code and optional context go directly to Gemini only after you confirm transmission and click Analyze Solution. Provider usage may incur charges.</p>
      <p className="text-xs">Key status: <strong>{configured ? 'Configured (masked)' : 'Not configured'}</strong></p>
      <label className="field-label block">API key<input type="password" autoComplete="off" aria-label="Gemini API key" value={key} onChange={(event) => setKey(event.target.value)} className="field mt-1" /></label>
      <label className="flex items-start gap-2 text-xs"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} /><span>Remember API key on this device. This stores it in Chrome extension local storage across browser restarts. Chrome storage is not an encrypted credential vault; anyone with access to this browser profile or device may be able to recover it. Leave unchecked for session-only storage.</span></label>
      <div className="flex flex-wrap gap-2"><button className="secondary-button" type="button" disabled={busy || !key.trim()} onClick={saveKey}>{configured ? 'Replace key' : 'Add key'}</button><button className="secondary-button" type="button" disabled={busy || !configured} onClick={validate}>Validate key and list models</button><button className="secondary-button" type="button" disabled={busy || !configured} onClick={remove}>Remove key</button></div>
      <p className="text-[11px] text-[var(--muted)]">Validation contacts Gemini to list available models without generating content. It may use provider quota.</p>
      <label className="field-label block">Model<select aria-label="Gemini model" value={model} onChange={(event) => { setModel(event.target.value); void browser.storage.local.set({ [MODEL_KEY]: event.target.value }); }} className="field mt-1"><option value="">Select after validation</option>{model && !models.includes(model) && <option value={model}>{model} · validate availability</option>}{models.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
      <label className="field-label block">Output token budget<input aria-label="Output token budget" type="number" min={256} max={8192} aria-invalid={!Number.isInteger(budget) || budget < 256 || budget > 8192} value={budget} onChange={(event) => { const value = Number(event.target.value); setBudget(value); if (Number.isInteger(value) && value >= 256 && value <= 8192) void browser.storage.local.set({ [BUDGET_KEY]: value }).then(() => { setSavedBudget(value); console.info('[BigOwl] output budget saved', { maxOutputTokens: value }); }).catch((cause: unknown) => { console.warn('[BigOwl] output budget save failed', { errorKind: diagnosticErrorKind(cause) }); setStatus('Output budget could not be saved. Retry or reload Settings.'); }); }} className="field mt-1" /></label>
      {(!Number.isInteger(budget) || budget < 256 || budget > 8192) && <p role="alert" className="text-xs text-[var(--muted)]">This value was not saved. Enter 256–8192 tokens; analysis will use the last saved budget ({savedBudget}).</p>}
    </div>
    <p role="status" aria-live="polite" className="text-xs text-[var(--muted)]">{status}</p>
  </section>;
}
