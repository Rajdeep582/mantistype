import { useEffect, useRef, useState } from 'react';
import { CloseIcon } from './Icons.tsx';

interface CustomTextModalProps {
  initialText: string;
  onClose: () => void;
  onApply: (text: string) => void;
}

export default function CustomTextModal({ initialText, onClose, onApply }: CustomTextModalProps) {
  const [text, setText] = useState(initialText);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);

  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;

  return (
    <div
      className="kf-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Custom practice text"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <div className="kf-panel w-full max-w-lg p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[15px] font-semibold tracking-tight">Custom Text</h2>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Close"
          >
            <CloseIcon />
          </button>
        </div>

        <textarea
          ref={ref}
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          maxLength={8000}
          placeholder="Paste any paragraph, quote, or code snippet to practice locally…"
          className="w-full rounded-xl border p-3 text-[13.5px] leading-relaxed outline-none resize-none"
          style={{
            background: 'var(--bg)',
            borderColor: 'var(--border)',
            color: 'var(--text)',
            fontFamily: 'var(--font-mono)',
          }}
        />

        <div className="flex items-center justify-between">
          <span
            className="text-[12px]"
            style={{ color: 'var(--text-dim)', fontFamily: 'var(--font-mono)' }}
          >
            {wordCount} words
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg text-[13px] cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={wordCount === 0}
              onClick={() => onApply(text.trim())}
              className="px-4 py-1.5 rounded-lg text-[13px] font-medium cursor-pointer disabled:opacity-40"
              style={{ background: 'var(--accent)', color: 'var(--accent-ink)' }}
            >
              Start Practice
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
