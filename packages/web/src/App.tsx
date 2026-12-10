import React, { useCallback, useEffect, useState } from 'react';
import { AddView } from './components/AddView';
import { CommandPalette } from './components/CommandPalette';
import { EntryDrawer } from './components/EntryDrawer';
import { MindsightBrain } from './components/MindsightBrain';
import { MoreView } from './components/MoreView';
import { NotesView, WriteView } from './components/NotesAndWriteView';
import { ReviewDrawer } from './components/ReviewDrawer';
import { TablesView } from './components/TablesView';
import { TalkPanel } from './components/TalkPanel';
import { WavesView } from './components/WavesView';
import { WordmarkCanvas } from './components/WordmarkCanvas';
import { client } from './lib/client';
import { APP_THEMES, getPaletteColor, type AppThemeId, type DataPaletteId } from './lib/palettes';
import type {
  BrainSnapshot,
  EntryDetail,
  Note,
  NoteReviewItem,
  Space,
  TableAxis,
  TableChartMode,
  TalkActionResult,
  UICommand,
} from './lib/types';

type ActiveView = 'brain' | 'notes' | 'write' | 'add' | 'tables' | 'waves' | 'more';

export const App: React.FC = () => {
  const [backendMode, setBackendMode] = useState<'daemon' | 'browser'>('browser');
  const [vaultMode, setVaultMode] = useState<'demo' | 'personal'>('demo');
  const [view, setView] = useState<ActiveView>('brain');
  const [moreTab, setMoreTab] = useState<'privacy' | 'proofs' | 'mcp' | 'resume' | 'themes' | 'spaces' | 'ai' | 'terminal'>('privacy');

  const [theme, setTheme] = useState<AppThemeId>('phase1_black');
  const [palette, setPalette] = useState<DataPaletteId>('spectrum');
  const [morph, setMorph] = useState<number>(0);
  const [wordsOnBrain, setWordsOnBrain] = useState<boolean>(true);

  const [snapshot, setSnapshot] = useState<BrainSnapshot | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [activeNote, setActiveNote] = useState<Note | null>(null);
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [activeSpaceId, setActiveSpaceId] = useState<string | null>(null);
  const [spaceMenuOpen, setSpaceMenuOpen] = useState(false);

  const [isolatedFolderId, setIsolatedFolderId] = useState<string | null>(null);
  const [timeRange, setTimeRange] = useState<{ startMonth: string; endMonth: string } | null>(null);
  const [highlightedIds, setHighlightedIds] = useState<string[]>([]);

  const [tableConfig, setTableConfig] = useState<{ x: TableAxis; y: TableAxis; mode: TableChartMode }>({
    x: 'month',
    y: 'folder',
    mode: 'dot_matrix',
  });

  const [openEntry, setOpenEntry] = useState<EntryDetail | null>(null);
  const [reviews, setReviews] = useState<NoteReviewItem[] | null>(null);
  const [talkOpen, setTalkOpen] = useState<boolean>(true);
  const [paletteOpen, setPaletteOpen] = useState<boolean>(false);

  const [aiStatus, setAiStatus] = useState<string>('NO AI RUNNING NOW');
  const [aiBusy, setAiBusy] = useState<boolean>(false);
  const [banner, setBanner] = useState<{ text: string; canUndo?: boolean } | null>(null);

  // Sync HTML data-theme attribute
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  const refreshData = useCallback(
    async (spaceOverride?: string | null) => {
      const sp = spaceOverride !== undefined ? spaceOverride : activeSpaceId;
      const [brain, nList, spList] = await Promise.all([
        client.getBrain(sp),
        client.listNotes(),
        client.listSpaces(),
      ]);
      setSnapshot(brain);
      setNotes(nList);
      setSpaces(spList);
      if (!activeNote && nList.length > 0) setActiveNote(nList[0]);
    },
    [activeSpaceId, activeNote]
  );

  // Apply live UI commands from either Your AI panel or external MCP server via WebSocket
  const applyUiCommand = useCallback(
    async (cmd: Pick<UICommand, 'type' | 'payload' | 'undoActionId'>) => {
      setAiBusy(true);
      setAiStatus(`AI · ${cmd.type.replace('_', ' ').toUpperCase()}`);
      setTimeout(() => {
        setAiBusy(false);
        setAiStatus('NO AI RUNNING NOW');
      }, 2400);

      const p = cmd.payload ?? {};
      if (cmd.type === 'show_brain') {
        setView('brain');
        setOpenEntry(null);
        setReviews(null);
        setIsolatedFolderId((p.folderId as string | null) ?? null);
        if (p.startMonth && p.endMonth) {
          setTimeRange({ startMonth: String(p.startMonth), endMonth: String(p.endMonth) });
        } else {
          setTimeRange(null);
        }
        setHighlightedIds(Array.isArray(p.highlightIds) ? (p.highlightIds as string[]) : []);
        if (p.banner) setBanner({ text: String(p.banner), canUndo: Boolean(cmd.undoActionId) });
        await refreshData();
        return;
      }

      if (cmd.type === 'show_table') {
        setTableConfig({
          x: (p.xAxis as TableAxis) ?? 'month',
          y: (p.yAxis as TableAxis) ?? 'folder',
          mode: (p.chartMode as TableChartMode) ?? 'dot_matrix',
        });
        setView('tables');
        setOpenEntry(null);
        setReviews(null);
        setBanner({ text: String(p.banner ?? 'Your AI is showing a table'), canUndo: true });
        return;
      }

      if (cmd.type === 'show_waves') {
        setView('waves');
        setOpenEntry(null);
        setReviews(null);
        if (p.banner) setBanner({ text: String(p.banner), canUndo: true });
        return;
      }

      if (cmd.type === 'open_entry' && p.entryId) {
        const detail = await client.getEntry(String(p.entryId));
        if (detail) {
          setReviews(null);
          setOpenEntry(detail);
        }
        await refreshData();
        return;
      }

      if (cmd.type === 'open_review') {
        setOpenEntry(null);
        const list = Array.isArray(p.reviews)
          ? (p.reviews as NoteReviewItem[])
          : await client.reviewNotes();
        setReviews(list);
        return;
      }

      if (cmd.type === 'pulse_nodes') {
        setView('brain');
        const ids = Array.isArray(p.entryIds) ? (p.entryIds as string[]) : [];
        setHighlightedIds(ids);
        await refreshData();
        return;
      }

      if (cmd.type === 'refresh') {
        if (p.banner) setBanner({ text: String(p.banner), canUndo: Boolean(cmd.undoActionId) });
        await refreshData();
      }
    },
    [refreshData]
  );

  // Boot AddyCorpus client & subscribe to MCP live window commands
  useEffect(() => {
    let unsub = () => {};
    void (async () => {
      const mode = await client.init();
      setBackendMode(mode);
      const s = await client.getSettings();
      setVaultMode(s.settings.mode);
      setTheme(s.settings.theme);
      setPalette(s.settings.palette);
      await refreshData(null);
      unsub = client.onUiCommand((cmd) => {
        void applyUiCommand(cmd);
      });
    })();
    return () => unsub();
  }, []);

  // Report live UI state back to daemon so MCP `ui_get_state` reads real window state
  useEffect(() => {
    client.reportUiState({
      view,
      isolatedFolderId,
      timeRange,
      openEntryId: openEntry?.id ?? null,
      morph,
      wordsOnBrain,
      activeSpaceId,
      theme,
      palette,
    });
  }, [view, isolatedFolderId, timeRange, openEntry, morph, wordsOnBrain, activeSpaceId, theme, palette]);

  // Global keyboard shortcuts (⌘K / ⌥⌘K palette, ⌘` CRT Terminal)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if ((e.metaKey || e.ctrlKey) && e.key === '`') {
        e.preventDefault();
        setMoreTab('terminal');
        setView('more');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleOpenEntry = async (id: string) => {
    const detail = await client.getEntry(id);
    if (detail) {
      setReviews(null);
      setOpenEntry(detail);
    }
  };

  const handleTalkSend = async (message: string, confirmed = false): Promise<TalkActionResult> => {
    setAiBusy(true);
    setAiStatus('YOUR AI · THINKING');
    try {
      const res = await client.talk(message, confirmed);
      if (res.uiCommand) {
        await applyUiCommand(res.uiCommand);
      }
      return res;
    } finally {
      setAiBusy(false);
      setAiStatus('NO AI RUNNING NOW');
    }
  };

  const handleUndoBanner = async () => {
    const u = await client.undo();
    if (!u.undone && view !== 'brain') {
      setView('brain');
    }
    setBanner(null);
    setIsolatedFolderId(null);
    setTimeRange(null);
    setHighlightedIds([]);
    await refreshData();
  };

  const cyclePhaseTheme = () => {
    const order: AppThemeId[] = ['phase1_black', 'phase2_paper', 'phase3_crt'];
    const idx = order.indexOf(theme);
    const next = order[(idx + 1) % order.length];
    setTheme(next);
    void client.updateSettings({ theme: next });
  };

  const currentPhaseBadge = APP_THEMES.find((t) => t.id === theme)?.phaseBadge ?? 'P1';
  const activeSpaceName = spaces.find((s) => s.id === activeSpaceId)?.name ?? 'All Mind';
  const isLightMode = theme === 'phase2_paper';

  const maxBucket = Math.max(1, ...(snapshot?.timeline.map((t) => t.count) ?? [1]));

  return (
    <div className={`ac-shell ${talkOpen ? 'with-ai' : ''}`}>
      {/* LEFT SIDEBAR */}
      <aside className="ac-sidebar">
        <div className="ac-brand-area" onClick={() => setSpaceMenuOpen((v) => !v)} title="Click to switch Spaces / AddySpaces">
          <WordmarkCanvas text="AddyCorpus" palette={palette} lightMode={isLightMode} />
          <div className="ac-space-pill">
            <span>SPACE: {activeSpaceName}</span>
            <span>▾</span>
          </div>
          <div className="ac-spectrum-bar" />
        </div>

        {/* Spaces Popover */}
        {spaceMenuOpen && (
          <div style={{ margin: '8px 14px 0', border: '1px solid var(--hair)', background: 'var(--surface)', padding: 6 }}>
            <div className="ac-mono-label" style={{ fontSize: 9.5, padding: '4px 6px' }}>SWITCH SPACE (NO DATA COPIED)</div>
            {spaces.map((sp) => (
              <div
                key={sp.id}
                className="ac-folder-row"
                style={{ padding: '6px 8px', margin: 0, fontWeight: (activeSpaceId ?? spaces[0]?.id) === sp.id ? 700 : 400 }}
                onClick={async () => {
                  const nextSp = sp.folderIds.length === 0 ? null : sp.id;
                  setActiveSpaceId(nextSp);
                  setSpaceMenuOpen(false);
                  setIsolatedFolderId(null);
                  await refreshData(nextSp);
                }}
              >
                <span>{sp.name}</span>
                <span className="ac-mono-label" style={{ fontSize: 9.5 }}>
                  {sp.folderIds.length ? `${sp.folderIds.length}f` : 'ALL'}
                </span>
              </div>
            ))}
          </div>
        )}

        <button className="ac-search-btn" onClick={() => setPaletteOpen(true)}>
          <span>Ask or search</span>
          <span className="ac-kbd">⌘K</span>
        </button>

        <nav className="ac-nav" aria-label="Primary navigation">
          {(
            [
              ['brain', 'Brain', snapshot?.totalEntries],
              ['notes', 'Notes', notes.length],
              ['write', 'Write', undefined],
              ['add', 'Add', undefined],
              ['tables', 'Tables', undefined],
              ['waves', 'Waves', undefined],
              ['more', 'More', undefined],
            ] as Array<[ActiveView, string, number | undefined]>
          ).map(([id, label, count]) => (
            <button
              key={id}
              className={`ac-nav-item ${view === id ? 'active' : ''}`}
              onClick={() => setView(id)}
            >
              <span>{label}</span>
              {count !== undefined && <span className="ac-nav-badge">{count}</span>}
            </button>
          ))}
        </nav>

        <div className="ac-sidebar-footer">
          <button
            className={`ac-btn ${talkOpen ? 'active' : 'primary'}`}
            style={{ width: '100%', justifyContent: 'center', marginBottom: 4 }}
            onClick={() => setTalkOpen((v) => !v)}
          >
            {talkOpen ? 'Hide Your AI' : 'Open Your AI'}
          </button>
          <div className="ac-status-pulse">
            <span className={`ac-status-dot ${aiBusy ? 'live' : ''}`} />
            <span>{aiStatus}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', opacity: 0.75 }}>
            <span>{backendMode === 'daemon' ? 'LOCAL DAEMON' : 'BROWSER LOCAL'}</span>
            <span>{vaultMode.toUpperCase()}</span>
          </div>
        </div>
      </aside>

      {/* CENTER WORKSPACE */}
      <main className="ac-main">
        {/* Conditional AI Action Banner */}
        {banner && (
          <div className="ac-ai-banner">
            <span className="ac-chip-spectrum" />
            <span>{banner.text}</span>
            {banner.canUndo && (
              <button className="ac-btn primary" style={{ padding: '4px 10px' }} onClick={() => void handleUndoBanner()}>
                Undo
              </button>
            )}
            <button
              className="ac-btn"
              style={{ padding: '4px 8px' }}
              onClick={() => {
                setBanner(null);
                setIsolatedFolderId(null);
                setTimeRange(null);
                setHighlightedIds([]);
              }}
            >
              ×
            </button>
          </div>
        )}

        {/* VIEW: 3D MINDSIGHT BRAIN */}
        {view === 'brain' && (
          <>
            <MindsightBrain
              snapshot={snapshot}
              palette={palette}
              lightMode={isLightMode}
              morph={morph}
              wordsOnBrain={wordsOnBrain}
              isolatedFolderId={isolatedFolderId}
              timeRange={timeRange}
              highlightedIds={highlightedIds}
              onSelectEntry={(id) => void handleOpenEntry(id)}
              onSelectFolder={(fid) => {
                setIsolatedFolderId(fid);
                setHighlightedIds([]);
              }}
            />

            {/* Top-Right Floating Controls */}
            <div className="ac-brain-topbar">
              <div className="ac-morph-box" title="Morph between Anatomical Brain and Tight Semantic Clusters">
                <span>Brain</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={morph}
                  onChange={(e) => setMorph(Number(e.target.value))}
                />
                <span>Clusters</span>
              </div>
              <button
                className={`ac-btn ${wordsOnBrain ? 'active' : ''}`}
                aria-pressed={wordsOnBrain}
                onClick={() => setWordsOnBrain((v) => !v)}
              >
                Words on the brain
              </button>
              {(isolatedFolderId || timeRange || highlightedIds.length > 0) && (
                <button
                  className="ac-btn"
                  onClick={() => {
                    setIsolatedFolderId(null);
                    setTimeRange(null);
                    setHighlightedIds([]);
                    setBanner(null);
                  }}
                >
                  Show All
                </button>
              )}
              <button
                className="ac-phase-pill"
                title="Cycle MindCorpus Phase 1 (Black) / Phase 2 (Paper) / Phase 3 (CRT)"
                onClick={cyclePhaseTheme}
              >
                {currentPhaseBadge}
              </button>
              {!talkOpen && (
                <button className="ac-btn primary" onClick={() => setTalkOpen(true)}>
                  Your AI
                </button>
              )}
            </div>

            {/* Bottom-Left Floating FOLDERS Legend */}
            {snapshot && (
              <div className="ac-folders-legend">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span className="ac-mono-label" style={{ fontSize: 10 }}>
                    FOLDERS ({snapshot.folders.length})
                  </span>
                  {isolatedFolderId && (
                    <button
                      style={{ background: 'none', border: 'none', color: 'var(--muted)', fontSize: 10, cursor: 'pointer', fontFamily: 'var(--mono)' }}
                      onClick={() => setIsolatedFolderId(null)}
                    >
                      CLEAR
                    </button>
                  )}
                </div>
                {snapshot.folders.map((f) => {
                  const isDim = Boolean(isolatedFolderId && isolatedFolderId !== f.id);
                  return (
                    <div
                      key={f.id}
                      className={`ac-folder-row ${isDim ? 'dimmed' : ''}`}
                      onClick={() => {
                        setIsolatedFolderId(isolatedFolderId === f.id ? null : f.id);
                        setHighlightedIds([]);
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <span className="ac-folder-dot" style={{ background: getPaletteColor(palette, f.colorIdx) }} />
                        <span>{f.name}</span>
                      </span>
                      <span className="ac-mono-label" style={{ fontSize: 11 }}>{f.entryCount}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Bottom-Right Floating Mini Activity Timeline */}
            {snapshot && snapshot.timeline.length > 0 && (
              <div className="ac-mini-timeline">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
                  <span className="ac-mono-label" style={{ fontSize: 10 }}>
                    {timeRange ? `${timeRange.startMonth} → ${timeRange.endMonth}` : 'ACTIVITY TIMELINE'}
                  </span>
                  {timeRange && (
                    <button
                      style={{ background: 'none', border: 'none', color: 'var(--muted)', fontSize: 10, cursor: 'pointer', fontFamily: 'var(--mono)' }}
                      onClick={() => setTimeRange(null)}
                    >
                      RESET
                    </button>
                  )}
                </div>
                <div className="ac-timeline-bars">
                  {snapshot.timeline.map((b) => {
                    const h = Math.max(5, Math.round((b.count / maxBucket) * 44));
                    const inRange = !timeRange || (b.month >= timeRange.startMonth && b.month <= timeRange.endMonth);
                    return (
                      <div
                        key={b.month}
                        className="ac-timeline-col"
                        title={`${b.month}: ${b.count} entries (click to filter)`}
                        onClick={() => {
                          if (timeRange && timeRange.startMonth === b.month && timeRange.endMonth === b.month) {
                            setTimeRange(null);
                          } else {
                            setTimeRange({ startMonth: b.month, endMonth: b.month });
                          }
                        }}
                      >
                        <div
                          className={`ac-timeline-bar ${timeRange ? (inRange ? 'active' : 'dimmed') : ''}`}
                          style={{ height: h }}
                        />
                        <span className="ac-timeline-lbl">{b.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}

        {/* VIEW: NOTES */}
        {view === 'notes' && (
          <NotesView
            notes={notes}
            palette={palette}
            onEditNote={(n) => {
              setActiveNote(n);
              setView('write');
            }}
            onNewNote={() => {
              setActiveNote(null);
              setView('write');
            }}
            onRunReview={async () => {
              const list = await client.reviewNotes();
              setReviews(list);
            }}
          />
        )}

        {/* VIEW: WRITE */}
        {view === 'write' && (
          <WriteView
            note={activeNote}
            allNotes={notes}
            folders={snapshot?.folders ?? []}
            onSelectNote={(n) => setActiveNote(n)}
            onSave={async (input) => {
              const saved = await client.saveNote(input);
              setActiveNote(saved);
              await refreshData();
            }}
          />
        )}

        {/* VIEW: ADD (BRING-IN HUB) */}
        {view === 'add' && (
          <AddView
            backendMode={backendMode}
            vaultMode={vaultMode}
            onSwitchVaultMode={async (m) => {
              await client.switchVaultMode(m);
              setVaultMode(m);
              setIsolatedFolderId(null);
              setTimeRange(null);
              await refreshData(null);
            }}
            onRefresh={() => refreshData()}
          />
        )}

        {/* VIEW: TABLES */}
        {view === 'tables' && (
          <TablesView
            palette={palette}
            initialX={tableConfig.x}
            initialY={tableConfig.y}
            initialMode={tableConfig.mode}
          />
        )}

        {/* VIEW: WAVES */}
        {view === 'waves' && <WavesView palette={palette} />}

        {/* VIEW: MORE */}
        {view === 'more' && (
          <MoreView
            initialTab={moreTab}
            theme={theme}
            palette={palette}
            onChangeTheme={(t) => {
              setTheme(t);
              void client.updateSettings({ theme: t });
            }}
            onChangePalette={(p) => {
              setPalette(p);
              void client.updateSettings({ palette: p });
            }}
            onOpenEntry={(id) => void handleOpenEntry(id)}
            onNavigateView={(v) => setView(v)}
            onRefresh={() => refreshData()}
          />
        )}

        {/* SLIDE-OVER DRAWER: AN ENTRY */}
        <EntryDrawer
          entry={openEntry}
          palette={palette}
          onClose={() => setOpenEntry(null)}
          onSaveEdit={async (id, content, summary) => {
            const updated = await client.editEntry(id, content, summary);
            if (updated) setOpenEntry(updated);
            await refreshData();
          }}
          onMarkNotMine={async (id) => {
            await client.markNotMine(id);
            setOpenEntry(null);
            setBanner({ text: 'Removed entry marked "Not mine"', canUndo: true });
            await refreshData();
          }}
          onTogglePrivate={async (id, isPriv) => {
            await client.setEntryPrivate(id, isPriv);
            const updated = await client.getEntry(id);
            setOpenEntry(updated);
            await refreshData();
          }}
          onExportProof={async (id) => {
            const proof = await client.exportProof(id);
            const blob = new Blob([JSON.stringify(proof, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${id}.proof.json`;
            a.click();
            URL.revokeObjectURL(url);
          }}
          onOpenRelated={(rid) => void handleOpenEntry(rid)}
        />

        {/* SLIDE-OVER DRAWER: REVIEW */}
        <ReviewDrawer
          reviews={reviews}
          palette={palette}
          onClose={() => setReviews(null)}
          onAccept={async (reviewId) => {
            const updated = await client.acceptReview(reviewId);
            if (updated) {
              setReviews((prev) => prev?.map((r) => (r.id === reviewId ? updated : r)) ?? null);
              await refreshData();
            }
          }}
          onUndo={async (reviewId) => {
            const updated = await client.undoReview(reviewId);
            if (updated) {
              setReviews((prev) => prev?.map((r) => (r.id === reviewId ? updated : r)) ?? null);
              await refreshData();
            }
          }}
          onOpenEntry={(eid) => void handleOpenEntry(eid)}
        />
      </main>

      {/* RIGHT DOCK: YOUR AI */}
      <TalkPanel open={talkOpen} onClose={() => setTalkOpen(false)} onSend={handleTalkSend} />

      {/* GLOBAL COMMAND PALETTE (⌘K) */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onOpenEntry={(id) => void handleOpenEntry(id)}
        onAskTalk={(q) => {
          setTalkOpen(true);
          void handleTalkSend(q);
        }}
        onRefresh={() => refreshData()}
      />
    </div>
  );
};
