import React, { useState } from 'react';
import { getPaletteColor, type DataPaletteId } from '../lib/palettes';
import type { NoteReviewItem } from '../lib/types';

interface ReviewDrawerProps {
  reviews: NoteReviewItem[] | null;
  palette: DataPaletteId;
  onClose: () => void;
  onAccept: (reviewId: string) => Promise<void>;
  onUndo: (reviewId: string) => Promise<void>;
  onOpenEntry: (entryId: string) => void;
}

export const ReviewDrawer: React.FC<ReviewDrawerProps> = ({
  reviews,
  palette,
  onClose,
  onAccept,
  onUndo,
  onOpenEntry,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  if (!reviews) return null;

  const updatedCount = reviews.filter((r) => r.status === 'updated' || r.status === 'accepted').length;
  const holdsCount = reviews.filter((r) => r.status === 'still_holds').length;

  return (
    <aside className="ac-drawer" aria-label="Review">
      <div className="ac-drawer-header">
        <div>
          <div className="ac-mono-label" style={{ marginBottom: 6 }}>
            REVIEW · {reviews.length} NOTES REVIEWED
          </div>
          <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>
            {updatedCount} updated · {holdsCount} still hold
          </h2>
          <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 4 }}>
            Every proposed line cites its sealed source entry. Accept or undo any change.
          </div>
        </div>
        <button className="ac-btn" onClick={onClose}>
          Close
        </button>
      </div>

      <div className="ac-drawer-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {reviews.map((rev) => {
          const isOpen = expandedId === rev.id;
          const badgeClass =
            rev.status === 'updated'
              ? 'blue'
              : rev.status === 'still_holds' || rev.status === 'accepted'
                ? 'green'
                : 'amber';
          const badgeLabel =
            rev.status === 'updated'
              ? 'Updated'
              : rev.status === 'still_holds'
                ? 'Still holds'
                : rev.status === 'accepted'
                  ? 'Accepted ✓'
                  : 'Reverted';

          return (
            <div
              key={rev.id}
              style={{
                border: '1px solid var(--hair)',
                background: 'var(--bg)',
                padding: '12px 14px',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  cursor: 'pointer',
                }}
                onClick={() => setExpandedId(isOpen ? null : rev.id)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                  <span
                    className="ac-folder-dot"
                    style={{ background: getPaletteColor(palette, rev.folderColorIdx) }}
                  />
                  <span
                    style={{
                      fontSize: 13.5,
                      fontWeight: 600,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {rev.noteTitle}
                  </span>
                </div>
                <span className={`ac-pill ${badgeClass}`}>{badgeLabel}</span>
              </div>

              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>{rev.summary}</div>

              {isOpen && (
                <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--faint)' }}>
                  <div
                    style={{
                      fontSize: 12,
                      fontFamily: 'var(--mono)',
                      lineHeight: 1.55,
                      whiteSpace: 'pre-wrap',
                      padding: 10,
                      background: 'var(--surface)',
                      border: '1px solid var(--faint)',
                      maxHeight: 220,
                      overflowY: 'auto',
                    }}
                  >
                    {rev.diff.map((tok, i) =>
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
                    )}
                  </div>

                  {rev.citedEntries.length > 0 && (
                    <div style={{ marginTop: 10 }}>
                      <div className="ac-mono-label" style={{ fontSize: 10, marginBottom: 6 }}>
                        CITED SOURCE ENTRIES
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {rev.citedEntries.map((c) => (
                          <button key={c.id} className="ac-btn" onClick={() => onOpenEntry(c.id)}>
                            {c.date} · {c.title.slice(0, 28)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                    {rev.status === 'updated' && (
                      <button className="ac-btn primary" onClick={() => onAccept(rev.id)}>
                        Accept Update
                      </button>
                    )}
                    {rev.status === 'accepted' && (
                      <button className="ac-btn" onClick={() => onUndo(rev.id)}>
                        Undo
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
};
