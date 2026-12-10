import React, { useMemo, useState } from 'react';
import { getPaletteColor, type DataPaletteId } from '../lib/palettes';
import type { Folder, Note, NoteType } from '../lib/types';

export const NotesView: React.FC<{
  notes: Note[];
  palette: DataPaletteId;
  onEditNote: (note: Note) => void;
  onNewNote: () => void;
  onRunReview: () => Promise<void>;
}> = ({ notes, palette, onEditNote, onNewNote, onRunReview }) => {
  const [filterType, setFilterType] = useState<'all' | NoteType>('all');
  const [reviewing, setReviewing] = useState(false);

  const filtered = filterType === 'all' ? notes : notes.filter((n) => n.noteType === filterType);
  const staleTotal = notes.filter((n) => n.staleCount > 0).length;

  return (
    <div className="ac-scroll-view">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <div className="ac-mono-label">PLAIN MARKDOWN VAULT · LIVING FILES & HUBS</div>
          <h1 className="ac-page-title" style={{ marginTop: 6 }}>Notes</h1>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className="ac-btn primary"
            disabled={reviewing}
            onClick={async () => {
              setReviewing(true);
              try {
                await onRunReview();
              } finally {
                setReviewing(false);
              }
            }}
          >
            {reviewing ? 'Reviewing…' : `Review Stale Notes (${staleTotal})`}
          </button>
          <button className="ac-btn" onClick={onNewNote}>
            + New Markdown Note
          </button>
        </div>
      </div>
      <div className="ac-spectrum-short" />

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 20 }}>
        {(
          [
            ['all', 'All'],
            ['living_doc', 'Living Docs'],
            ['living_spread', 'Living Spreads'],
            ['hub', 'Topic Hubs'],
            ['idea', 'Named Ideas'],
            ['belief', 'Beliefs'],
            ['daily', 'Daily Notes'],
          ] as Array<['all' | NoteType, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            className={`ac-btn ${filterType === id ? 'primary' : ''}`}
            onClick={() => setFilterType(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="ac-grid-2">
        {filtered.map((n) => (
          <div
            key={n.id}
            className="ac-card"
            style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 10 }}
            onClick={() => onEditNote(n)}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                <span
                  className="ac-folder-dot"
                  style={{ background: getPaletteColor(palette, n.folderColorIdx ?? 4) }}
                />
                <span className="ac-mono-label" style={{ fontSize: 10 }}>
                  {n.noteType.replace('_', ' ')} · {n.folderName ?? 'Vault'}
                </span>
              </span>
              {n.staleCount > 0 ? (
                <span className="ac-pill blue">{n.staleCount} NEW ENTRIES</span>
              ) : (
                <span className="ac-pill green">UP TO DATE</span>
              )}
            </div>
            <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: '-0.015em' }}>{n.title}</div>
            <div style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.5 }}>
              {n.content.replace(/^#.*$/m, '').trim().slice(0, 150)}…
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 'auto', paddingTop: 8, borderTop: '1px solid var(--faint)' }}>
              <span className="ac-mono-label" style={{ fontSize: 10 }}>{n.vaultRelPath}</span>
              <span className="ac-mono-label" style={{ fontSize: 10 }}>
                {n.backlinks.length} backlinks · {n.citations.length} citations
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const WriteView: React.FC<{
  note: Note | null;
  allNotes: Note[];
  folders: Folder[];
  onSave: (input: { id?: string; title: string; content: string; noteType: NoteType; folderId: string | null }) => Promise<void>;
  onSelectNote: (note: Note) => void;
}> = ({ note, allNotes, folders, onSave, onSelectNote }) => {
  const [title, setTitle] = useState(note?.title ?? 'Untitled Note');
  const [content, setContent] = useState(note?.content ?? '# Untitled Note\n\n');
  const [noteType, setNoteType] = useState<NoteType>(note?.noteType ?? 'living_doc');
  const [folderId, setFolderId] = useState<string>(note?.folderId ?? folders[0]?.id ?? '');
  const [savedNotice, setSavedNotice] = useState('');

  React.useEffect(() => {
    if (note) {
      setTitle(note.title);
      setContent(note.content);
      setNoteType(note.noteType);
      setFolderId(note.folderId ?? folders[0]?.id ?? '');
    }
  }, [note, folders]);

  // Live [[ wikilink autocomplete detection
  const wikiMatch = content.match(/\[\[([^\]]*)$/);
  const suggestions = useMemo(() => {
    if (!wikiMatch) return [];
    const q = wikiMatch[1].toLowerCase();
    return allNotes.filter((n) => n.title.toLowerCase().includes(q)).slice(0, 6);
  }, [wikiMatch, allNotes]);

  const insertWikilink = (targetTitle: string) => {
    setContent((prev) => prev.replace(/\[\[([^\]]*)$/, `[[${targetTitle}]]`));
  };

  return (
    <div className="ac-scroll-view">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div className="ac-mono-label">DIRECT VAULT MARKDOWN · OBSIDIAN COEXISTENCE</div>
          <h1 className="ac-page-title" style={{ marginTop: 6 }}>Write</h1>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {savedNotice && <span className="ac-pill green">{savedNotice}</span>}
          <button
            className="ac-btn primary"
            onClick={async () => {
              await onSave({ id: note?.id, title, content, noteType, folderId: folderId || null });
              setSavedNotice('Saved to vault .md ✓');
              setTimeout(() => setSavedNotice(''), 2400);
            }}
          >
            Save to Vault (.md)
          </button>
        </div>
      </div>
      <div className="ac-spectrum-short" />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 260px', gap: 20 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 10 }}>
            <input
              className="ac-input"
              style={{ flex: 1, fontSize: 16, fontWeight: 700 }}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Note title…"
            />
            <select className="ac-select" value={noteType} onChange={(e) => setNoteType(e.target.value as NoteType)}>
              <option value="note">Markdown Note</option>
              <option value="living_doc">Living Doc</option>
              <option value="living_spread">Living Spread</option>
              <option value="hub">Topic Hub</option>
              <option value="idea">Named Idea</option>
              <option value="belief">Belief</option>
              <option value="daily">Daily Note</option>
            </select>
            <select className="ac-select" value={folderId} onChange={(e) => setFolderId(e.target.value)}>
              {folders.map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          </div>

          <div style={{ position: 'relative' }}>
            <textarea
              className="ac-textarea"
              rows={18}
              style={{ width: '100%' }}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write plain Markdown… Type [[ to link any note in your vault."
            />
            {suggestions.length > 0 && (
              <div
                style={{
                  position: 'absolute',
                  left: 14,
                  bottom: 14,
                  background: 'var(--surface)',
                  border: '1px solid var(--ink)',
                  minWidth: 280,
                  zIndex: 10,
                }}
              >
                <div className="ac-mono-label" style={{ padding: '6px 10px', borderBottom: '1px solid var(--faint)', fontSize: 10 }}>
                  WIKILINK AUTOCOMPLETE ([[)
                </div>
                {suggestions.map((s) => (
                  <div
                    key={s.id}
                    className="ac-palette-item"
                    style={{ padding: '8px 10px' }}
                    onClick={() => insertWikilink(s.title)}
                  >
                    <span>[[{s.title}]]</span>
                    <span className="ac-mono-label" style={{ fontSize: 9.5 }}>{s.noteType}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Backlinks & Vault Switcher */}
        <div className="ac-card" style={{ alignSelf: 'start' }}>
          <div className="ac-mono-label" style={{ marginBottom: 10 }}>
            BACKLINKS ({note?.backlinks.length ?? 0})
          </div>
          {note?.backlinks.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 16 }}>
              {note.backlinks.map((bl) => (
                <span key={bl} className="ac-pill">[[{bl}]]</span>
              ))}
            </div>
          ) : (
            <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 16 }}>
              No incoming wikilinks yet. Type <code>[[</code> in any note to connect.
            </div>
          )}

          <div className="ac-mono-label" style={{ marginBottom: 10 }}>
            VAULT NOTES
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 320, overflowY: 'auto' }}>
            {allNotes.map((n) => (
              <button
                key={n.id}
                className={`ac-btn ${note?.id === n.id ? 'primary' : ''}`}
                style={{ justifyContent: 'flex-start', textAlign: 'left' }}
                onClick={() => onSelectNote(n)}
              >
                {n.title}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
