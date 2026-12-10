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
          <div className="ac-mono-label">PLAIN MARKDOWN VAULT</div>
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
            {reviewing ? 'Reviewing…' : `Review notes (${staleTotal})`}
          </button>
          <button className="ac-btn" onClick={onNewNote}>
            New note
          </button>
        </div>
      </div>
      <div className="ac-spectrum-short" />

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 28, paddingBottom: 18, borderBottom: '1px solid var(--hair)' }}>
        {(
          [
            ['all', 'All'],
            ['living_doc', 'Living docs'],
            ['living_spread', 'Living spreads'],
            ['hub', 'Hubs'],
            ['idea', 'Ideas'],
            ['belief', 'Beliefs'],
            ['daily', 'Daily'],
          ] as Array<['all' | NoteType, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            className={`ac-btn ${filterType === id ? 'primary' : ''}`}
            style={{ padding: '5px 10px' }}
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
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span
                  className="ac-folder-dot"
                  style={{ background: getPaletteColor(palette, n.folderColorIdx ?? 4) }}
                />
                <span className="ac-mono-label" style={{ fontSize: 10 }}>
                  {n.noteType.replace('_', ' ')} · {n.folderName ?? 'Vault'}
                </span>
              </span>
              {n.staleCount > 0 && (
                <span className="ac-mono-label" style={{ fontSize: 10, color: '#4da3ff' }}>
                  {n.staleCount} NEW
                </span>
              )}
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.25 }}>{n.title}</div>
            <div style={{ fontSize: 13.5, color: 'var(--muted)', lineHeight: 1.55 }}>
              {n.content.replace(/^#.*$/m, '').trim().slice(0, 145)}…
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 'auto', paddingTop: 10 }}>
              <span className="ac-mono-label" style={{ fontSize: 10 }}>{n.vaultRelPath}</span>
              <span className="ac-mono-label" style={{ fontSize: 10 }}>
                {n.backlinks.length} links
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

const NOTE_TYPES: Array<[NoteType, string]> = [
  ['note', 'Note'],
  ['living_doc', 'Living doc'],
  ['living_spread', 'Spread'],
  ['hub', 'Hub'],
  ['idea', 'Idea'],
  ['belief', 'Belief'],
  ['daily', 'Daily'],
];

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
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div className="ac-mono-label">DIRECT VAULT MARKDOWN</div>
          <h1 className="ac-page-title" style={{ marginTop: 6 }}>Write</h1>
        </div>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          {savedNotice && <span className="ac-mono-label" style={{ color: '#7cff6b' }}>{savedNotice}</span>}
          <button
            className="ac-btn primary"
            onClick={async () => {
              await onSave({ id: note?.id, title, content, noteType, folderId: folderId || null });
              setSavedNotice('SAVED TO VAULT');
              setTimeout(() => setSavedNotice(''), 2200);
            }}
          >
            Save markdown
          </button>
        </div>
      </div>
      <div className="ac-spectrum-short" />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 240px', gap: 32 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <input
            className="ac-input"
            style={{ width: '100%', fontSize: 20, fontWeight: 700, border: 'none', borderBottom: '1px solid var(--hair)', padding: '8px 0' }}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title"
          />

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {NOTE_TYPES.map(([tId, lbl]) => (
              <button
                key={tId}
                className={`ac-btn ${noteType === tId ? 'primary' : ''}`}
                style={{ padding: '4px 9px', fontSize: 11.5 }}
                onClick={() => setNoteType(tId)}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {folders.map((f) => (
              <button
                key={f.id}
                className={`ac-btn ${folderId === f.id ? 'active' : ''}`}
                style={{ padding: '4px 9px', fontSize: 11.5 }}
                onClick={() => setFolderId(f.id)}
              >
                {f.name}
              </button>
            ))}
          </div>

          <div style={{ position: 'relative' }}>
            <textarea
              className="ac-textarea"
              rows={18}
              style={{ width: '100%' }}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write plain Markdown. Type [[ to link any note in your vault."
            />
            {suggestions.length > 0 && (
              <div
                style={{
                  position: 'absolute',
                  left: 14,
                  bottom: 14,
                  background: 'var(--bg)',
                  border: '1px solid var(--ink)',
                  minWidth: 280,
                  zIndex: 10,
                }}
              >
                <div className="ac-mono-label" style={{ padding: '6px 10px', borderBottom: '1px solid var(--faint)', fontSize: 10 }}>
                  LINK NOTE
                </div>
                {suggestions.map((s) => (
                  <div
                    key={s.id}
                    className="ac-palette-item"
                    style={{ padding: '8px 10px' }}
                    onClick={() => insertWikilink(s.title)}
                  >
                    <span>[[{s.title}]]</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div style={{ borderLeft: '1px solid var(--hair)', paddingLeft: 20 }}>
          <div className="ac-mono-label" style={{ marginBottom: 10 }}>
            BACKLINKS ({note?.backlinks.length ?? 0})
          </div>
          {note?.backlinks.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 24 }}>
              {note.backlinks.map((bl) => (
                <div key={bl} style={{ fontSize: 13, color: 'var(--ink)' }}>[[{bl}]]</div>
              ))}
            </div>
          ) : (
            <div style={{ fontSize: 12.5, color: 'var(--muted)', marginBottom: 24 }}>None yet.</div>
          )}

          <div className="ac-mono-label" style={{ marginBottom: 10 }}>
            VAULT
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 360, overflowY: 'auto' }}>
            {allNotes.map((n) => (
              <button
                key={n.id}
                className={`ac-nav-item ${note?.id === n.id ? 'active' : ''}`}
                style={{ fontSize: 13, padding: '5px 0 5px 10px' }}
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
