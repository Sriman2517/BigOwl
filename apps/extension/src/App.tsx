import { useEffect, useRef, useState } from 'react';
import { analysisRequestSchema, type Language, type Review } from '@bigowl/contracts';
import { CodeEditor } from './CodeEditor';
import { demoContext, demoSource } from './fixture';
import { analyzeRequest, loadAnalysisPreferences } from './analysisClient';
import { OPEN_SETTINGS } from './settingsMessage';
import { SettingsPanel, type Theme } from './SettingsPanel';

type Tab = 'review' | 'history';

function currentTheme(theme: Theme, systemDark: boolean) { return theme === 'dark' || (theme === 'system' && systemDark); }

interface AppProps { embedded?: boolean; settingsOnly?: boolean; pageDark?: boolean }

export function App({ embedded = false, settingsOnly = false, pageDark }: AppProps) {
  const [tab, setTab] = useState<Tab>('review');
  const [title, setTitle] = useState('');
  const [language, setLanguage] = useState<Language>('cpp');
  const [context, setContext] = useState('');
  const [source, setSource] = useState('');
  const [theme, setTheme] = useState<Theme>('system');
  const [systemDark, setSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  const [mode, setMode] = useState<'static' | 'hybrid'>('static');
  const [consent, setConsent] = useState(false);
  const [review, setReview] = useState<Review | null>(null);
  const [state, setState] = useState<'idle' | 'analyzing' | 'completed' | 'cancelled' | 'failed'>('idle');
  const [error, setError] = useState('');
  const [shownHints, setShownHints] = useState(0);
  const [snapshot, setSnapshot] = useState('');
  const abort = useRef<AbortController | null>(null);
  const requestNumber = useRef(0);
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = () => setSystemDark(media.matches);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, []);
  const dark = currentTheme(theme, pageDark ?? systemDark);
  const visibleTabs: Tab[] = ['review', 'history'];

  const currentSnapshot = JSON.stringify({ title, language, context, source });
  const stale = !!review && snapshot !== currentSnapshot;

  async function analyze() {
    if (mode === 'hybrid' && !consent) { setError('Confirm provider transmission before hybrid analysis.'); setState('failed'); return; }
    let preferences: Awaited<ReturnType<typeof loadAnalysisPreferences>>;
    try { preferences = await loadAnalysisPreferences(); }
    catch { setError('Cannot load local preferences. Reload the extension and retry.'); setState('failed'); return; }
    const parsed = analysisRequestSchema.safeParse({
      title, language, context, source, mode, provider: mode === 'hybrid' ? 'gemini' : undefined, model: preferences.model || undefined, maxOutputTokens: preferences.maxOutputTokens,
    });
    if (!parsed.success) {
      setError('Check source code (up to 32 KiB), context (up to 8 KiB), and token budget (256–8192), then retry.');
      setState('failed');
      return;
    }
    const controller = new AbortController();
    if (mode === 'hybrid') setConsent(false);
    abort.current = controller;
    const id = ++requestNumber.current;
    setSnapshot(currentSnapshot);
    setState('analyzing');
    setError('');
    setShownHints(0);
    setReview(null);
    try {
      const result = await analyzeRequest(parsed.data, controller.signal);
      if (id !== requestNumber.current) return;
      setReview(result);
      setState('completed');
    } catch (cause) {
      if (id !== requestNumber.current) return;
      if (cause instanceof DOMException && cause.name === 'AbortError') setState('cancelled');
      else { setError(cause instanceof Error ? cause.message : 'Analysis failed. Check the input and retry.'); setState('failed'); }
    } finally { if (id === requestNumber.current) abort.current = null; }
  }

  function cancel() { abort.current?.abort(); }
  function openSettings() {
    if (embedded) window.parent.postMessage({ type: OPEN_SETTINGS }, 'https://leetcode.com');
    else void browser.runtime.openOptionsPage().catch((cause) => console.error('[BigOwl] settings page failed to open', cause));
  }
  function loadExample() { setTitle('Contains duplicate'); setLanguage('cpp'); setContext(demoContext); setSource(demoSource); setTab('review'); }
  function chooseTab(next: Tab) { setTab(next); }
  function tabKeys(event: React.KeyboardEvent<HTMLButtonElement>, index: number) {
    const next = event.key === 'ArrowRight' ? (index + 1) % visibleTabs.length : event.key === 'ArrowLeft' ? (index + visibleTabs.length - 1) % visibleTabs.length : -1;
    if (next >= 0) { event.preventDefault(); chooseTab(visibleTabs[next]!); tabs.current[next]?.focus(); }
  }

  return <main data-theme={dark ? 'dark' : 'light'} data-embedded={embedded} className={`bigowl-root bg-[var(--page)] px-4 pb-8 pt-5 text-[var(--text)] ${embedded ? 'h-screen w-full min-w-0 max-w-full overflow-x-hidden overflow-y-auto' : 'min-h-screen'}`}>
    <div className={settingsOnly ? 'bigowl-settings-container' : 'w-full'}>
    <header className="mb-5 flex items-center justify-between gap-3">
      <h1 className="text-xl font-semibold tracking-tight">BigOwl</h1>
      {!settingsOnly && <button type="button" onClick={openSettings} aria-label="Open BigOwl settings" title="Open BigOwl settings" className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--muted)] hover:bg-[var(--surface2)] hover:text-[var(--text)]"><svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M10.4 2h3.2l.5 2.3a8 8 0 0 1 1.7.7l2-1.3 2.3 2.3-1.3 2a8 8 0 0 1 .7 1.7L22 10.4v3.2l-2.3.5a8 8 0 0 1-.7 1.7l1.3 2-2.3 2.3-2-1.3a8 8 0 0 1-1.7.7L13.6 22h-3.2l-.5-2.3a8 8 0 0 1-1.7-.7l-2 1.3-2.3-2.3 1.3-2a8 8 0 0 1-.7-1.7L2 13.6v-3.2l2.3-.5A8 8 0 0 1 5 8.2l-1.3-2L6 3.9l2 1.3a8 8 0 0 1 1.7-.7L10.4 2Z"/><circle cx="12" cy="12" r="3"/></svg></button>}
    </header>
    {!settingsOnly && <div role="tablist" aria-label="BigOwl sections" className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-[var(--surface2)] p-1">
      {visibleTabs.map((item, index) => <button key={item} ref={(element) => { tabs.current[index] = element; }} role="tab" id={`tab-${item}`} aria-controls={`panel-${item}`} aria-selected={tab === item} tabIndex={tab === item ? 0 : -1} onKeyDown={(event) => tabKeys(event, index)} onClick={() => chooseTab(item)} className={`rounded-md px-2 py-2 text-sm font-medium transition-colors ${tab === item ? 'bg-[var(--surface)] text-[var(--text)] shadow-sm' : 'text-[var(--muted)] hover:text-[var(--text)]'}`}>{item.charAt(0).toUpperCase() + item.slice(1)}</button>)}
    </div>}
    {!settingsOnly && tab === 'review' && <section role="tabpanel" id="panel-review" aria-labelledby="tab-review" className="space-y-4">
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">Your solution</h2><button type="button" onClick={loadExample} className="text-xs font-medium text-[var(--accent)] hover:underline">Load example</button></div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
          <label className="field-label min-w-0">Problem title <span className="font-normal text-[var(--muted)]">(optional)</span><input aria-label="Problem title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} placeholder="e.g. Contains duplicate" className="field mt-1" /></label>
          <label className="field-label">Language<select aria-label="Language" value={language} onChange={(event) => setLanguage(event.target.value as Language)} className="field mt-1"><option value="cpp">C++</option><option value="python">Python</option></select></label>
        </div>
        <details className="mt-4"><summary className="cursor-pointer text-xs font-semibold text-[var(--text)]">Problem context (optional)</summary><textarea aria-label="Problem context" value={context} onChange={(event) => setContext(event.target.value)} rows={3} placeholder="Summarize the task and constraints you can share" className="field mt-2 resize-y" /></details>
        <details open className="mt-4"><summary className="cursor-pointer text-xs font-semibold text-[var(--text)]">Solution code</summary><div className="mt-2"><CodeEditor value={source} onChange={setSource} language={language} dark={dark} /></div></details>
        <p className="mt-2 text-[11px] leading-4 text-[var(--muted)]">Paste only your own practice code. No page content is collected.</p>
        <label className="field-label mt-3 block">Analysis mode<select aria-label="Analysis mode" value={mode} onChange={(event) => { setMode(event.target.value as 'static' | 'hybrid'); setConsent(false); }} className="field mt-1"><option value="static">Static only · offline</option><option value="hybrid">Static + Gemini</option></select></label>
        {mode === 'hybrid' && <label className="mt-3 flex items-start gap-2 text-xs leading-5"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-1" /><span>I authorize sending my pasted code, optional problem context, and static findings to Gemini through my local gateway. Provider usage may incur charges.</span></label>}
        <div className="mt-4 flex gap-2"><button type="button" disabled={state === 'analyzing'} onClick={() => void analyze()} className="primary-button flex-1">{state === 'analyzing' ? 'Analyzing…' : mode === 'static' ? 'Analyze locally' : 'Analyze with Gemini'}</button>{state === 'analyzing' && <button type="button" onClick={cancel} className="secondary-button">Cancel</button>}</div>
      </div>
      <div role="status" aria-live="polite" className="text-xs text-[var(--muted)]">{state === 'analyzing' ? 'Analyzing code… Cancel stops local work; a submitted provider request may still be billed.' : state === 'cancelled' ? 'Review cancelled. You can analyze again.' : state === 'failed' ? error : review ? stale ? 'Result is stale: your editor has changed since this review.' : `${review.status === 'partial' ? 'Partial review' : review.status === 'static-only' ? 'Static review' : 'Hybrid review'} ready.` : 'Add code or load the example to begin.'}</div>
      {review && <article className="space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2"><h2 className="text-sm font-semibold">Review</h2><span className="text-[11px] text-[var(--muted)]">{review.status} · no execution</span></div>
        <p className="text-sm leading-5">{review.approach.summary}</p><p className="text-xs text-[var(--muted)]">{review.approach.suitability}</p>
        {review.suggestedApproach && <p className="text-xs"><strong>Suggested approach:</strong> {review.suggestedApproach.summary} <span className="text-[var(--muted)]">{review.suggestedApproach.rationale}</span></p>}
        <div className="grid grid-cols-2 gap-2"><div className="metric"><span>Current time</span><strong>{review.complexity.current.time}</strong></div><div className="metric"><span>Auxiliary space</span><strong>{review.complexity.current.auxiliarySpace}</strong></div></div>
        {review.complexity.current.worstCaseTime && <p className="text-xs">Worst-case time: <strong>{review.complexity.current.worstCaseTime}</strong></p>}
        {review.complexity.current.time === 'Unknown' && <p className="text-xs text-[var(--muted)]">The static analyzer cannot justify a time bound for this pattern.</p>}
        {review.usage.warnings.length > 0 && <p className="rounded-md border border-[var(--border)] p-2 text-xs text-[var(--muted)]">{review.usage.warnings.join(' ')}</p>}
        {review.usage.provider !== 'none' && <p className="text-[11px] text-[var(--muted)]">{review.usage.provider} · {review.usage.model}{review.usage.inputTokens === undefined ? '' : ` · ${review.usage.inputTokens} input tokens`}{review.usage.outputTokens === undefined ? '' : ` · ${review.usage.outputTokens} output tokens`}</p>}
        {review.complexity.suggested && <p className="text-xs">Possible trade-off: <strong>{review.complexity.suggested.time}</strong> time, <strong>{review.complexity.suggested.auxiliarySpace}</strong> space.</p>}
        {review.optimizationSuggestions && review.optimizationSuggestions.length > 0 && <section className="text-xs"><h3 className="section-heading">Optimization ideas</h3><ol className="list-decimal space-y-1 pl-4">{review.optimizationSuggestions.map((item) => <li key={item}>{item}</li>)}</ol></section>}
        {review.codeQuality && <details className="text-xs"><summary className="cursor-pointer font-medium">Code quality</summary><p className="mt-1 text-[var(--muted)]">Readability: {review.codeQuality.readability}</p><p className="text-[var(--muted)]">Maintainability: {review.codeQuality.maintainability}</p></details>}
        <details className="text-xs"><summary className="cursor-pointer font-medium">Derivation and assumptions</summary><p className="mt-2 leading-5 text-[var(--muted)]">{review.complexity.current.derivation}</p>{review.complexity.current.variables && <ul className="mt-1 list-disc pl-4 text-[var(--muted)]">{review.complexity.current.variables.map((item) => <li key={item.symbol}>{item.symbol} = {item.meaning}</li>)}</ul>}<ul className="mt-1 list-disc pl-4 text-[var(--muted)]">{review.complexity.current.assumptions.map((item) => <li key={item}>{item}</li>)}</ul></details>
        {review.staticEvidence && review.staticEvidence.length > 0 && <details className="text-xs"><summary className="cursor-pointer font-medium">Static syntax evidence ({review.staticEvidence.length})</summary><ul className="mt-2 list-disc space-y-1 pl-4 text-[var(--muted)]">{review.staticEvidence.map((item, index) => <li key={`${index}-${item.message}`}>{item.message}{item.range ? ` (L${item.range.startLine}–${item.range.endLine})` : ''}</li>)}</ul></details>}
        {review.findings.length > 0 && <section><h3 className="section-heading">Priority finding</h3>{review.findings.slice(0, 3).map((finding) => <div key={finding.id} className="rounded-lg border border-[var(--border)] p-3 text-xs"><div className="flex justify-between gap-2"><strong>{finding.message}</strong><span className="shrink-0 text-[var(--muted)]">{finding.range ? `L${finding.range.startLine}–${finding.range.endLine}` : ''}</span></div><p className="mt-1 leading-5 text-[var(--muted)]">{finding.rationale}</p><p className="mt-1 text-[11px] text-[var(--muted)]">{finding.origin} · {finding.confidence}</p></div>)}</section>}
        {review.findings.length > 3 && <details className="text-xs"><summary className="cursor-pointer font-medium">More evidence ({review.findings.length - 3})</summary><ul className="mt-2 list-disc space-y-1 pl-4 text-[var(--muted)]">{review.findings.slice(3).map((finding) => <li key={finding.id}>{finding.message}{finding.range ? ` (L${finding.range.startLine}–${finding.range.endLine})` : ''} · {finding.origin}</li>)}</ul></details>}
        {review.edgeCases.length > 0 && <section><h3 className="section-heading">Candidate edge cases · unexecuted</h3><ul className="list-disc space-y-1 pl-4 text-xs text-[var(--muted)]">{review.edgeCases.map((item) => <li key={item.candidate}><strong>{item.candidate}:</strong> {item.rationale}</li>)}</ul></section>}
        {review.hints.length > 0 && <section><h3 className="section-heading">Hints</h3><ol className="list-decimal space-y-1 pl-4 text-xs">{review.hints.slice(0, shownHints).map((hint) => <li key={hint}>{hint}</li>)}</ol>{shownHints < review.hints.length && <button type="button" onClick={() => setShownHints(shownHints + 1)} className="mt-2 text-xs font-medium text-[var(--accent)]">Reveal next hint</button>}</section>}
      </article>}
    </section>}
    {!settingsOnly && tab === 'history' && <section role="tabpanel" id="panel-history" aria-labelledby="tab-history" className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"><h2 className="text-sm font-semibold">History</h2><p className="mt-2 text-sm leading-6 text-[var(--muted)]">Saved reviews and version comparison arrive in Batch 3. No review history is stored yet.</p></section>}
    {settingsOnly && <SettingsPanel theme={theme} setTheme={setTheme} />}
    <footer className="mt-8 border-t border-[var(--border)] pt-3 text-[11px] leading-4 text-[var(--muted)]">Independent extension · not affiliated with LeetCode.</footer>
    </div>
  </main>;
}
