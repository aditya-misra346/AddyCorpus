import React, { useEffect, useState } from 'react';
import { client } from '../lib/client';
import type { Entry } from '../lib/types';

export const CommandPalette: React.FC<{
  open: boolean;
  onClose: () => void;
  onOpenEntry: (id: string) => void;
  onAskTalk: (q: string) => void;
  onRefresh: () => Promise<void>;
}> = ({ open, onClose, onOpenEntry, onAskTalk, onRefresh }) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Entry[]>([]);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!open) return;
    setNotice('');
    const t = setTimeout(() => {
      if (!query.startsWith('note ') && !query.startsWith('new note ')) {
        void client.searchEntries(query).then((r) => setResults(r.slice(0, 8)));
      }
    }, 120);
    return () => clearTimeout(t);
  }, [query, open]);

  if (!open) return null;

  const handleEnter = async () => {
    const q = query.trim();
    if (!q) return;
    if (q.toLowerCase().startsWith('note ')) {
      const text = q.slice(5).trim();
      await client.appendDaily(text);
      await onRefresh();
      setNotice('Appended to today’s Daily Note ✓');
      setQuery('');
      setTimeout(onClose, 650);
      return;
    }
    if (q.toLowerCase().startsWith('new note ')) {
      const title = q.slice(9).trim();
      await client.saveNote({ title, content: `# ${title}\n\n`, noteType: 'note' });
      await onRefresh();
      setNotice(`Created "${title}.md" ✓`);
      setQuery('');
      setTimeout(onClose, 650);
      return;
    }
    onAskTalk(q);
    onClose();
  };

  return (
    <div className="ac-modal-backdrop" onClick={onClose}>
      <div className="ac-palette" onClick={(e) => e.stopPropagation()}>
        <input
          className="ac-palette-input"
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') onClose();
            if (e.key === 'Enter') void handleEnter();
          }}
          placeholder="Ask or search…  (`note <text>` · `new note <title>` · Enter to ask Your AI)"
        />
        {notice && (
          <div style={{ padding: '10px 18px', color: '#7CFF6B', fontFamily: 'var(--mono)', fontSize: 12 }}>
            {notice}
          </div>
        )}
        <div className="ac-palette-list">
          {results.map((r) => (
            <div
              key={r.id}
              className="ac-palette-item"
              onClick={() => {
                onOpenEntry(r.id);
                onClose();
              }}
            >
              <div>
                <div style={{ fontWeight: 600 }}>{r.title}</div>
                <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>
                  {r.content.slice(0, 96)}…
                </div>
              </div>
              <span className="ac-mono-label" style={{ fontSize: 10 }}>
                {r.folderName ?? r.kind} · {r.createdAt.slice(0, 10)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
