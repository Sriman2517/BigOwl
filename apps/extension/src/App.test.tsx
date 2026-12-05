import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { App } from './App';

vi.mock('./CodeEditor', () => ({ CodeEditor: ({ value, onChange }: { value: string; onChange: (value: string) => void }) => <textarea aria-label="Solution code" value={value} onChange={(event) => onChange(event.target.value)} /> }));
vi.mock('./analysisClient', async () => {
  const { analyzeMock } = await import('./mockAnalysis');
  return { loadAnalysisPreferences: async () => ({ model: '', maxOutputTokens: 2000 }), analyzeRequest: analyzeMock };
});

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  vi.stubGlobal('browser', { storage: { local: { get: vi.fn().mockResolvedValue({}), set: vi.fn().mockResolvedValue(undefined), remove: vi.fn().mockResolvedValue(undefined) } }, runtime: { openOptionsPage: vi.fn().mockResolvedValue(undefined) } });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('side panel', () => {
  it('shows two tabs and a local review without a network call', async () => {
    render(<App />);
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Load example' }));
    fireEvent.click(screen.getByRole('button', { name: 'Analyze locally' }));
    await waitFor(() => expect(screen.getByText('O(n²)')).toBeTruthy());
    expect(screen.getByText(/No code was executed/)).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Solution code' }), { target: { value: 'changed' } });
    expect(screen.getByRole('status').textContent).toMatch(/stale/);
  });
  it('opens History by keyboard and trusted Settings from the header gear', () => {
    const openOptionsPage = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('browser', { runtime: { openOptionsPage } });
    render(<App />);
    const review = screen.getByRole('tab', { name: 'Review' });
    fireEvent.keyDown(review, { key: 'ArrowRight' });
    expect(screen.getByRole('tabpanel', { name: 'History' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open BigOwl settings' }));
    expect(openOptionsPage).toHaveBeenCalledOnce();
    expect(screen.queryByRole('combobox', { name: 'Theme' })).toBeNull();
  });
  it('keeps optional context collapsed until requested and retains typed context', () => {
    render(<App />);
    const summary = screen.getByText('Problem context (optional)');
    const details = summary.closest('details')!;
    expect(details.open).toBe(false);
    fireEvent.click(summary);
    expect(details.open).toBe(true);
    fireEvent.change(screen.getByRole('textbox', { name: 'Problem context' }), { target: { value: 'Use O(n) space' } });
    fireEvent.click(summary);
    expect(details.open).toBe(false);
    fireEvent.click(summary);
    expect(screen.getByRole('textbox', { name: 'Problem context' })).toHaveProperty('value', 'Use O(n) space');
  });
});

describe('trusted settings page', () => {
  it('uses a centered container with settings controls outside primary navigation', () => {
    render(<App settingsOnly />);
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Theme' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Settings' }).closest('.bigowl-settings-container')).toBeTruthy();
  });
});

describe('embedded review', () => {
  it('sends its gear action to the parent without showing settings in the website frame', () => {
    const postMessage = vi.spyOn(window.parent, 'postMessage').mockImplementation(() => {});
    render(<App embedded />);
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Open BigOwl settings' }));
    expect(postMessage).toHaveBeenCalledWith({ type: 'bigowl:open-settings' }, 'https://leetcode.com');
    expect(screen.queryByRole('combobox', { name: 'Theme' })).toBeNull();
    postMessage.mockRestore();
  });
});
