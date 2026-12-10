import React, { useRef, useState } from 'react';
import type { TalkActionResult } from '../lib/types';

export interface ChatMessage {
  id: string;
  role: 'user' | 'ai';
  text: string;
  chip?: string;
  requiresConfirmation?: boolean;
  confirmationPrompt?: string;
}

export const STAGE_PRESETS = [
  { num: 1, title: 'Show thesis, last spring', prompt: 'Show me everything about my thesis from last spring' },
  { num: 2, title: 'Make a table of projects by month', prompt: 'Make a table of projects by month' },
  { num: 3, title: 'Correct 4,000 → 400 pounds', prompt: 'This is wrong, it should say 400 pounds, not 4,000' },
  { num: 4, title: 'Merge Tide logger & Harbour sensor', prompt: 'Tide logger and Harbour sensor are the same project' },
  { num: 5, title: 'Mark conversation as not mine', prompt: "This conversation isn't mine, my brother used my account" },
  { num: 6, title: 'Bring my notes up to date', prompt: 'Bring my notes up to date' },
];

const QUIET_STARTERS = [
  { group: 'SHOW ME', text: 'Show me everything about my thesis from last spring' },
  { group: 'SHOW ME', text: 'Make a table of projects by month' },
  { group: 'FIX IT', text: 'This is wrong, it should say 400 pounds, not 4,000' },
  { group: 'KEEP IT TIDY', text: 'Tide logger and Harbour sensor are the same project' },
  { group: 'KEEP IT TIDY', text: 'Bring my notes up to date' },
];

export const TalkPanel: React.FC<{
  open: boolean;
  messages: ChatMessage[];
  busy: boolean;
  onSend: (message: string, confirmed?: boolean) => Promise<TalkActionResult | void>;
}> = ({ open, messages, busy, onSend }) => {
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);

  if (!open) return null;

  const submit = async (text: string, confirmed = false) => {
    const clean = text.trim();
    if (!clean || busy) return;
    setInput('');
    await onSend(clean, confirmed);
    setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
  };

  return (
    <aside className="ac-ai-panel" aria-label="Your AI">
      <div className="ac-ai-header">
        <span>Your AI</span>
      </div>

      <div className="ac-ai-messages">
        {messages.length === 0 && (
          <div className="ac-quiet-starters">
            {QUIET_STARTERS.map((item, idx) => {
              const showGroup = idx === 0 || QUIET_STARTERS[idx - 1].group !== item.group;
              return (
                <div key={item.text} className="ac-starter-row">
                  {showGroup && <div className="ac-starter-group">{item.group}</div>}
                  <button className="ac-starter-btn" onClick={() => void submit(item.text)}>
                    {item.text}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {messages.map((m) =>
          m.role === 'user' ? (
            <div key={m.id} className="ac-msg-user">
              {m.text}
            </div>
          ) : (
            <div key={m.id} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {m.chip && (
                <div className="ac-msg-chip">
                  <span className="ac-chip-spectrum" />
                  <span>{m.chip}</span>
                </div>
              )}
              <div className="ac-msg-ai" style={{ whiteSpace: 'pre-wrap' }}>
                {m.text.split(/(\*\*[^*]+\*\*)/g).map((seg, i) =>
                  seg.startsWith('**') && seg.endsWith('**') ? (
                    <strong key={i}>{seg.slice(2, -2)}</strong>
                  ) : (
                    <span key={i}>{seg}</span>
                  )
                )}
              </div>
              {m.requiresConfirmation && (
                <div>
                  <button className="ac-btn primary" onClick={() => void submit('Yes', true)}>
                    Yes
                  </button>
                </div>
              )}
            </div>
          )
        )}
        <div ref={endRef} />
      </div>

      <form
        className="ac-ai-input-wrap"
        onSubmit={(e) => {
          e.preventDefault();
          void submit(input);
        }}
      >
        <div className="ac-ai-input-box">
          <input
            className="ac-ai-input"
            placeholder="Ask your record…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <button
            type="submit"
            className={`ac-ai-circle-btn ${input.trim() ? 'ready' : ''}`}
            aria-label={input.trim() ? 'Send' : 'Voice input'}
          >
            {input.trim() ? (
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 10V2M2.5 5.5L6 2l3.5 3.5" />
              </svg>
            ) : (
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round">
                <rect x="4.25" y="1.5" width="3.5" height="5.5" rx="1.75" />
                <path d="M2.5 5.8a3.5 3.5 0 0 0 7 0M6 9.3v1.5" />
              </svg>
            )}
          </button>
        </div>
      </form>
    </aside>
  );
};
