import React, { useRef, useState } from 'react';
import { Mic, ArrowUp } from 'lucide-react';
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
            title={input.trim() ? 'Send' : 'Ask Your AI'}
          >
            {input.trim() ? <ArrowUp size={13} strokeWidth={2.2} /> : <Mic size={13} strokeWidth={1.8} />}
          </button>
        </div>
      </form>
    </aside>
  );
};
