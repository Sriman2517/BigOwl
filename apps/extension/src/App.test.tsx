import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';
import { AnalysisClientError } from './analysisClient';

const analyzeMock = vi.hoisted(() => vi.fn());
const bridgeMock = vi.hoisted(() => vi.fn().mockResolvedValue({ opened: true }));
vi.mock('./reviewBridgeClient', () => ({ requestReviewBridge: bridgeMock, isSandboxedReview: () => false }));
vi.mock('./CodeEditor', () => ({ CodeEditor: ({ value, onChange }: { value: string; onChange: (value: string) => void }) => <textarea aria-label="Solution code" value={value} onChange={(event) => onChange(event.target.value)} /> }));
vi.mock('./analysisClient', () => ({
  AnalysisClientError: class extends Error { constructor(readonly code: string, message: string) { super(message); } },
  loadAnalysisPreferences: async () => ({ model: 'gemini-test', maxOutputTokens: 2000 }), analyzeRequest: analyzeMock,
}));

const review = {
  status: 'completed', approach: { summary: 'Reviews a loop.', suitability: 'Unexecuted.', assumptions: [] },
  complexity: { current: { time: 'O(n)', auxiliarySpace: 'O(1)', derivation: 'One pass.', assumptions: [], confidence: 'tentative' } },
  findings: [], edgeCases: [], hints: [], usage: { provider: 'Gemini', model: 'gemini-test', cached: false, warnings: [] },
};

beforeEach(() => {
  analyzeMock.mockReset(); analyzeMock.mockResolvedValue(review);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  vi.stubGlobal('browser', { storage: { local: { get: vi.fn().mockResolvedValue({}), set: vi.fn().mockResolvedValue(undefined), remove: vi.fn().mockResolvedValue(undefined) } }, runtime: { openOptionsPage: vi.fn().mockResolvedValue(undefined), sendMessage: vi.fn().mockResolvedValue({ ok: true, configured: false, remember: false }) } });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('AI-only review UI', () => {
  it('requires explicit transmission consent and shows a real provider response', async () => {
    render(<App />);
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    expect(screen.queryByRole('combobox', { name: 'Analysis mode' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Load example' }));
    fireEvent.click(screen.getByRole('button', { name: 'Analyze Solution' }));
    expect(analyzeMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Analyze Solution' }));
    await waitFor(() => expect(screen.getByText('O(n)')).toBeTruthy());
    expect(analyzeMock).toHaveBeenCalledOnce();
    expect(screen.getByRole('checkbox')).toHaveProperty('checked', false);
    fireEvent.change(screen.getByRole('textbox', { name: 'Solution code' }), { target: { value: 'changed' } });
    expect(screen.getByRole('status').textContent).toMatch(/stale/);
  });
  it('shows Configure API Key and no review when credentials are absent', async () => {
    analyzeMock.mockRejectedValue(new AnalysisClientError('invalid_credentials', 'Add a Gemini key in Settings.'));
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Load example' }));
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Analyze Solution' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Configure API Key' })).toBeTruthy());
    expect(screen.queryByRole('article')).toBeNull();
  });
  it('shows an actionable provider network error without a fake result', async () => {
    analyzeMock.mockRejectedValue(new AnalysisClientError('network', 'Cannot reach Gemini. Check the network and retry manually.'));
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Load example' }));
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Analyze Solution' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Check the network'));
    expect(screen.queryByRole('article')).toBeNull();
  });
  it('opens History by keyboard and trusted Settings from the header gear', () => {
    const openOptionsPage = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('browser', { runtime: { openOptionsPage } });
    render(<App />);
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Review' }), { key: 'ArrowRight' });
    expect(screen.getByRole('tabpanel', { name: 'History' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open BigOwl settings' }));
    expect(openOptionsPage).toHaveBeenCalledOnce();
  });
  it('keeps optional context collapsed until requested', () => {
    render(<App />);
    const summary = screen.getByText('Problem context (optional)');
    const details = summary.closest('details')!;
    expect(details.open).toBe(false);
    fireEvent.click(summary);
    fireEvent.change(screen.getByRole('textbox', { name: 'Problem context' }), { target: { value: 'Original constraints' } });
    fireEvent.click(summary); fireEvent.click(summary);
    expect(screen.getByRole('textbox', { name: 'Problem context' })).toHaveProperty('value', 'Original constraints');
  });
});

describe('trusted and embedded settings', () => {
  it('keeps settings in a centered separate page', () => {
    render(<App settingsOnly />);
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.getByRole('region', { name: 'Settings' }).closest('.bigowl-settings-container')).toBeTruthy();
  });
  it('routes the embedded gear through the review bridge', () => {
    bridgeMock.mockClear();
    render(<App embedded />);
    fireEvent.click(screen.getByRole('button', { name: 'Open BigOwl settings' }));
    expect(bridgeMock).toHaveBeenCalledWith('settings');
  });
});
