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

const PRESET_STAGES = [
  { num: 1, label: 'Thesis · Spring', prompt: 'Show me everything about my thesis from last spring' },
  { num: 2, label: 'Projects Table', prompt: 'Make a table of projects by month' },
  { num: 3, label: 'Fix 4,000 → 400', prompt: 'This is wrong, it should say 400 pounds, not 4,000' },
  { num: 4, label: 'Merge Projects', prompt: 'Tide logger and Harbour sensor are the same project' },
  { num: 5, label: 'Not Mine', prompt: "This conversation isn't mine, my brother used my account" },
  { num: 6, label: 'Review Notes', prompt: 'Bring my notes up to date' },
];

export const TalkPanel: React.FC<{
  open: boolean;
  onClose: () => void;
  onSend: (message: string, confirmed?: boolean) => Promise<TalkActionResult>;
}> = ({ open, onClose, onSend }) => {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'ai',
      text: 'Your AI is bridged directly to your local AddyCorpus window. Try any of the 6 MindCorpus workflows above or ask anything about your sealed record.',
    },
  ]);
  const endRef = useRef<HTMLDivElement | null>(null);

  if (!open) return null;

  const submit = async (text: string, confirmed = false) => {
    const clean = text.trim();
    if (!clean || busy) return;
    setBusy(true);
    setMessages((prev) => [...prev, { id: `u_${Date.now()}`, role: 'user', text: clean }]);
    setInput('');
    try {
      const res = await onSend(clean, confirmed);
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          role: 'ai',
          text: res.reply,
          chip: res.chipText,
          requiresConfirmation: res.requiresConfirmation,
          confirmationPrompt: res.confirmationPrompt,
        },
      ]);
    } finally {
      setBusy(false);
      setTimeout(() => endRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    }
  };

  return (
    <aside className="ac-ai-panel" aria-label="Your AI">
      <div className="ac-ai-header">
        <div>
          <div style={{ fontWeight: 700, fontSize: 15, letterSpacing: '-0.02em' }}>Your AI</div>
          <div className="ac-mono-label" style={{ fontSize: 10, marginTop: 2 }}>
            TALK TO YOUR RECORD · LIVE WINDOW CONTROL
          </div>
        </div>
        <button className="ac-btn" onClick={onClose}>
          Hide
        </button>
      </div>

      {/* MindCorpus 6-stage interactive presets */}
      <div className="ac-ai-stages">
        {PRESET_STAGES.map((st) => (
          <button
            key={st.num}
            className="ac-stage-pill"
            onClick={() => void submit(st.prompt)}
            title={st.prompt}
          >
            {st.num} · {st.label}
          </button>
        ))}
      </div>

      <div className="ac-ai-messages">
        {messages.map((m) =>
          m.role === 'user' ? (
            <div key={m.id} className="ac-msg-user">
              {m.text}
            </div>
          ) : (
            <div key={m.id} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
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
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="ac-btn primary"
                    onClick={() => void submit('Yes', true)}
                  >
                    Yes, proceed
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
        <input
          className="ac-ai-input"
          placeholder="Ask, filter, fix, merge, or review…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
        />
        <button type="submit" className="ac-btn primary" style={{ borderRadius: 999, padding: '0 16px' }}>
          Send
        </button>
      </form>
    </aside>
  );
};
