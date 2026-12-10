import React, { useState } from 'react';
import { diffWordsLocal } from '../lib/browserEngine';
import { getPaletteColor, type DataPaletteId } from '../lib/palettes';
import type { EntryDetail } from '../lib/types';

interface EntryDrawerProps {
  entry: EntryDetail | null;
  palette: DataPaletteId;
  showDiffInitially?: boolean;
  onClose: () => void;
  onSaveEdit: (entryId: string, content: string, summary: string) => Promise<void>;
  onMarkNotMine: (entryId: string) => Promise<void>;
  onTogglePrivate: (entryId: string, isPrivate: boolean) => Promise<void>;
  onExportProof: (entryId: string) => Promise<void>;
  onOpenRelated: (entryId: string) => void;
}

export const EntryDrawer: React.FC<EntryDrawerProps> = ({
  entry,
  palette,
  showDiffInitially = true,
  onClose,
  onSaveEdit,
  onMarkNotMine,
  onTogglePrivate,
  onExportProof,
  onOpenRelated,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [showDiff, setShowDiff] = useState(showDiffInitially);
  const [selectedVerIdx, setSelectedVerIdx] = useState(0);

  if (!entry) return null;

  const versions = entry.versions ?? [];
  const activeVer = versions[selectedVerIdx] ?? versions[0];
  const prevVer = versions[selectedVerIdx + 1];
  const hasDiff = Boolean(prevVer && activeVer);
  const diffTokens = hasDiff ? diffWordsLocal(prevVer.content, activeVer.content) : [];

  const speakerLabel =
    entry.speaker === 'human'
      ? 'YOUR WORDS'
      : entry.speaker === 'assistant'
        ? 'ASSISTANT'
        : entry.speaker === 'other'
          ? 'OTHER SPEAKER'
          : 'AGENT DERIVED';

  const dateFormatted = new Date(entry.createdAt)
    .toLocaleDateString('en-GB', { day: '2-digit', month: 'long', year: 'numeric' })
    .toUpperCase();

  return (
    <aside className="ac-drawer" aria-label="An entry">
      <div className="ac-drawer-header">
        <div>
          <div className="ac-mono-label" style={{ marginBottom: 6 }}>
            AN ENTRY
          </div>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>{entry.title}</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8, alignItems: 'center' }}>
            <span
              className="ac-folder-dot"
              style={{ background: getPaletteColor(palette, entry.folderColorIdx ?? 4) }}
            />
            <span className="ac-mono-label" style={{ fontSize: 10 }}>
              {entry.kind.replace('_', ' ').toUpperCase()} · {dateFormatted}
            </span>
            <span className="ac-pill">{speakerLabel}</span>
            {entry.isPrivate && <span className="ac-pill amber">PRIVATE</span>}
            {entry.redactionCount > 0 && (
              <span className="ac-pill green">{entry.redactionCount} SECRET REDACTED</span>
            )}
          </div>
        </div>
        <button className="ac-btn" onClick={onClose}>
          Close
        </button>
      </div>

      <div className="ac-drawer-body">
        {/* Action Bar */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 18 }}>
          {!editing ? (
            <button
              className="ac-btn primary"
              onClick={() => {
                setDraft(entry.content);
                setEditing(true);
              }}
            >
              Edit (Append v{entry.currentVersion + 1})
            </button>
          ) : (
            <>
              <button
                className="ac-btn primary"
                onClick={async () => {
                  await onSaveEdit(entry.id, draft, 'Manual revision by user');
                  setEditing(false);
                  setSelectedVerIdx(0);
                  setShowDiff(true);
                }}
              >
                Seal Version {entry.currentVersion + 1}
              </button>
              <button className="ac-btn" onClick={() => setEditing(false)}>
                Cancel
              </button>
            </>
          )}
          {hasDiff && !editing && (
            <button className={`ac-btn ${showDiff ? 'active' : ''}`} onClick={() => setShowDiff(!showDiff)}>
              {showDiff ? 'Hide Diff' : 'Show Diff'}
            </button>
          )}
          <button className="ac-btn" onClick={() => onExportProof(entry.id)}>
            Export Proof
          </button>
          <button className="ac-btn" onClick={() => onTogglePrivate(entry.id, !entry.isPrivate)}>
            {entry.isPrivate ? 'Make Normal' : 'Mark Private'}
          </button>
          <button className="ac-btn danger" onClick={() => onMarkNotMine(entry.id)}>
            Not mine
          </button>
        </div>

        {/* Body / Diff / Editor */}
        {editing ? (
          <textarea
            className="ac-textarea"
            rows={8}
            style={{ width: '100%' }}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
        ) : (
          <div
            style={{
              padding: 16,
              background: 'var(--bg)',
              border: '1px solid var(--hair)',
              fontSize: 14,
              lineHeight: 1.65,
              whiteSpace: 'pre-wrap',
            }}
          >
            {hasDiff && showDiff
              ? diffTokens.map((tok, i) =>
                  tok.type === 'del' ? (
                    <span key={i} className="ac-diff-del">
                      {tok.text}
                    </span>
                  ) : tok.type === 'ins' ? (
                    <span key={i} className="ac-diff-ins">
                      {tok.text}
                    </span>
                  ) : (
                    <span key={i}>{tok.text}</span>
                  )
                )
              : activeVer?.content ?? entry.content}
          </div>
        )}

        {/* Cryptographic Seal Box */}
        <div
          style={{
            marginTop: 18,
            padding: '10px 12px',
            border: '1px solid var(--faint)',
            background: 'var(--bg)',
            fontFamily: 'var(--mono)',
            fontSize: 10.5,
            color: 'var(--muted)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
            <span style={{ color: '#7CFF6B' }}>● SEALED SHA-256 CHAIN</span>
            <span>SOURCE: {entry.sourceType.toUpperCase()}</span>
          </div>
          <div style={{ wordBreak: 'break-all' }}>HASH: {activeVer?.entryHash ?? entry.entryHash}</div>
        </div>

        {/* Append-Only Version History */}
        <div style={{ marginTop: 22 }}>
          <div className="ac-mono-label" style={{ marginBottom: 10 }}>
            HISTORY ({versions.length} {versions.length === 1 ? 'VERSION' : 'VERSIONS'} · APPEND-ONLY)
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {versions.map((v, idx) => {
              const who =
                v.editor === 'user'
                  ? 'your words'
                  : v.editor.startsWith('agent')
                    ? `by an agent (${v.editor.replace('agent:', '')})`
                    : v.editor;
              const vDate = new Date(v.createdAt).toLocaleDateString('en-GB', {
                day: '2-digit',
                month: 'long',
                year: 'numeric',
              });
              return (
                <div
                  key={v.id}
                  onClick={() => setSelectedVerIdx(idx)}
                  style={{
                    padding: '10px 12px',
                    border: `1px solid ${selectedVerIdx === idx ? 'var(--ink)' : 'var(--faint)'}`,
                    background: selectedVerIdx === idx ? 'var(--elevated)' : 'var(--bg)',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 600 }}>
                    <span>
                      Version {v.versionNum}, {who}
                    </span>
                    <span className="ac-mono-label" style={{ fontSize: 10 }}>
                      {vDate}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 3 }}>{v.diffSummary}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Tags & Related */}
        {entry.tags.length > 0 && (
          <div style={{ marginTop: 20 }}>
            <div className="ac-mono-label" style={{ marginBottom: 8 }}>
              TAGS
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {entry.tags.map((t) => (
                <span key={t} className="ac-pill">
                  #{t}
                </span>
              ))}
            </div>
          </div>
        )}

        {entry.relatedIds && entry.relatedIds.length > 0 && (
          <div style={{ marginTop: 20 }}>
            <div className="ac-mono-label" style={{ marginBottom: 8 }}>
              CONNECTED ENTRIES
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {entry.relatedIds.map((rid) => (
                <button key={rid} className="ac-btn" onClick={() => onOpenRelated(rid)}>
                  {rid}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
