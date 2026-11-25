import { useEffect, useRef } from 'react';
import { EditorView, basicSetup } from 'codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { python } from '@codemirror/lang-python';
import type { Language } from '@bigowl/contracts';

interface Props {
  value: string;
  onChange: (value: string) => void;
  language: Language;
  dark: boolean;
}

export function CodeEditor({ value, onChange, language, dark }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);

  useEffect(() => {
    if (!host.current) return;
    const editor = new EditorView({
      doc: value,
      parent: host.current,
      extensions: [
        basicSetup,
        EditorView.contentAttributes.of({ 'aria-label': 'Solution code' }),
        language === 'cpp' ? cpp() : python(),
        EditorView.theme({
          '&': { backgroundColor: dark ? '#171c27' : '#ffffff', color: dark ? '#eef0f5' : '#19202c', fontSize: '12px' },
          '.cm-content': { minHeight: '150px', fontFamily: 'ui-monospace, SFMono-Regular, Consolas, monospace' },
          '.cm-gutters': { backgroundColor: dark ? '#171c27' : '#ffffff', color: dark ? '#8790a0' : '#687385', border: 'none' },
          '&.cm-focused': { outline: '2px solid #587aee' },
        }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onChange(update.state.doc.toString());
        }),
      ],
    });
    view.current = editor;
    return () => { editor.destroy(); view.current = null; };
    // Language/theme changes recreate the editor; value is synchronized below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language, dark, onChange]);

  useEffect(() => {
    const editor = view.current;
    if (!editor || editor.state.doc.toString() === value) return;
    editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: value } });
  }, [value]);

  return <div ref={host} aria-label="Solution code" className="editor-host overflow-hidden rounded-lg border border-[var(--border)]" />;
}
