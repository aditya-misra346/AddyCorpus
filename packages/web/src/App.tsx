import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import { CommandPalette } from './components/CommandPalette';
import { EntryDrawer } from './components/EntryDrawer';
import { MindsightBrain } from './components/MindsightBrain';
import { MiniTimelineCanvas } from './components/MiniTimelineCanvas';
import { ReviewDrawer } from './components/ReviewDrawer';
import { ShowcaseLanding } from './components/ShowcaseLanding';
import { STAGE_PRESETS, TalkPanel, type ChatMessage } from './components/TalkPanel';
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

// Lazy-load non-initial views for instantaneous first paint & tight bundle splitting
const AddView = lazy(() => import('./components/AddView').then((m) => ({ default: m.AddView })));
const MoreView = lazy(() => import('./components/MoreView').then((m) => ({ default: m.MoreView })));
const NotesView = lazy(() => import('./components/NotesAndWriteView').then((m) => ({ default: m.NotesView })));
const WriteView = lazy(() => import('./components/NotesAndWriteView').then((m) => ({ default: m.WriteView })));
const TablesView = lazy(() => import('./components/TablesView').then((m) => ({ default: m.TablesView })));
const WavesView = lazy(() => import('./components/WavesView').then((m) => ({ default: m.WavesView })));

type ActiveView = 'brain' | 'notes' | 'write' | 'add' | 'tables' | 'waves' | 'more';

export const App: React.FC = () => {
  const [backendMode, setBackendMode] = useState<'daemon' | 'browser'>('browser');
  const [vaultMode, setVaultMode] = useState<'demo' | 'personal'>('demo');
  // Open on the full-bleed MindCorpus-caliber Showcase by default on web (or #home);
  // jump straight into Workspace when #app is in URL or when running directly on 127.0.0.1 daemon
  const [surface, setSurface] = useState<'showcase' | 'workspace'>(() => {
    if (window.location.hash === '#app') return 'workspace';
    if (window.location.hash === '#home') return 'showcase';
    return window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost'
      ? 'workspace'
      : 'showcase';
  });
  const [view, setView] = useState<ActiveView>('brain');
  const [moreTab, setMoreTab] = useState<'privacy' | 'proofs' | 'mcp' | 'resume' | 'themes' | 'spaces' | 'ai' | 'terminal'>('privacy');

  const [theme, setTheme] = useState<AppThemeId>('phase1_black');
  const [palette, setPalette] = useState<DataPaletteId>('spectrum');
  const [morph, setMorph] = useState<number>(0);
  const [wordsOnBrain, setWordsOnBrain] = useState<boolean>(false);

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
  const [activeStage, setActiveStage] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [paletteOpen, setPaletteOpen] = useState<boolean>(false);

  const [aiStatus, setAiStatus] = useState<string>('NO AI RUNNING NOW');
  const [aiBusy, setAiBusy] = useState<boolean>(false);
  const [banner, setBanner] = useState<{ text: string; canUndo?: boolean } | null>(null);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('data-surface', surface);
    return () => {
      document.documentElement.removeAttribute('data-surface');
    };
  }, [surface]);

  useEffect(() => {
    const onHashChange = () => {
      const h = window.location.hash;
      if (h === '#app') setSurface('workspace');
      else if (h === '#home' || h.startsWith('#sc-') || h === '') setSurface('showcase');
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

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

  const applyUiCommand = useCallback(
    async (cmd: Pick<UICommand, 'type' | 'payload' | 'undoActionId'>) => {
      setAiBusy(true);
      setAiStatus(`AI · ${cmd.type.replace('_', ' ').toUpperCase()}`);
      setTimeout(() => {
        setAiBusy(false);
        setAiStatus('NO AI RUNNING NOW');
      }, 2200);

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

  useEffect(() => {
    let unsub = () => {};
    void (async () => {
      const mode = await client.init();
      setBackendMode(mode);
      const s = await client.getSettings();
      setVaultMode(s.settings.mode);
      const savedTheme = APP_THEMES.some((t) => t.id === s.settings.theme)
        ? s.settings.theme
        : 'phase1_black';
      setTheme(savedTheme);
      setPalette(s.settings.palette);
      await refreshData(null);
      unsub = client.onUiCommand((cmd) => {
        void applyUiCommand(cmd);
      });
    })();
    return () => unsub();
  }, []);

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
    setTalkOpen(true);
    setAiBusy(true);
    setAiStatus('YOUR AI RUNNING');
    setMessages((prev) => [...prev, { id: `u_${Date.now()}`, role: 'user', text: message }]);
    try {
      const res = await client.talk(message, confirmed);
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
      if (res.uiCommand) {
        await applyUiCommand(res.uiCommand);
      }
      return res;
    } finally {
      setAiBusy(false);
      setAiStatus('NO AI RUNNING NOW');
    }
  };

  const triggerStage = async (stageNum: number) => {
    const st = STAGE_PRESETS.find((s) => s.num === stageNum);
    if (!st) return;
    setActiveStage(stageNum);
    setMessages([]);
    await handleTalkSend(st.prompt, false);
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
    setActiveStage(null);
    await refreshData();
  };

  const cyclePhaseTheme = () => {
    const order: AppThemeId[] = ['phase1_black', 'phase3_crt', 'deep_midnight'];
    const idx = order.indexOf(theme);
    const next = order[(idx + 1) % order.length];
    setTheme(next);
    void client.updateSettings({ theme: next });
  };

  const currentPhaseBadge = APP_THEMES.find((t) => t.id === theme)?.phaseBadge ?? 'P1';

  if (surface === 'showcase') {
    return (
      <ShowcaseLanding
        snapshot={snapshot}
        palette={palette}
        onLaunchApp={(stageNum) => {
          setSurface('workspace');
          window.history.replaceState(null, '', '#app');
          if (stageNum) {
            setTimeout(() => void triggerStage(stageNum), 120);
          }
        }}
      />
    );
  }

  return (
    <div className={`ac-shell ${talkOpen ? 'with-ai' : ''}`}>
      {/* LEFT 170px MINDCORPUS SIDEBAR */}
      <aside className="ac-sidebar">
        <div
          className="ac-brand-area"
          onClick={() => setSpaceMenuOpen((v) => !v)}
          title="Switch Space"
        >
          <div className="ac-wordmark">
            <b>Addy</b>Corpus
          </div>
          <div className="ac-spectrum-dash" />
        </div>

        {spaceMenuOpen && (
          <div
            style={{
              position: 'absolute',
              top: 56,
              left: 14,
              width: 204,
              border: '1px solid var(--ink)',
              background: 'var(--bg)',
              padding: 10,
              zIndex: 80,
              boxShadow: '0 16px 40px rgba(0, 0, 0, 0.85)',
            }}
          >
            <div className="ac-mono-label" style={{ fontSize: 9.5, marginBottom: 8 }}>
              SPACES
            </div>
            {spaces.map((sp) => (
              <div
                key={sp.id}
                style={{
                  padding: '6px 4px',
                  fontSize: 12.5,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  fontWeight: (activeSpaceId ?? spaces[0]?.id) === sp.id ? 700 : 400,
                }}
                onClick={async () => {
                  const nextSp = sp.folderIds.length === 0 ? null : sp.id;
                  setActiveSpaceId(nextSp);
                  setSpaceMenuOpen(false);
                  setIsolatedFolderId(null);
                  await refreshData(nextSp);
                }}
              >
                {sp.name}
              </div>
            ))}
            <div
              style={{
                marginTop: 8,
                paddingTop: 8,
                borderTop: '1px solid var(--faint)',
                color: 'var(--muted)',
                fontSize: 12.5,
                cursor: 'pointer',
              }}
              onClick={() => {
                setSpaceMenuOpen(false);
                setSurface('showcase');
                window.history.replaceState(null, '', '#home');
              }}
            >
              ← Overview site
            </div>
          </div>
        )}

        <button className="ac-search-btn" onClick={() => setPaletteOpen(true)}>
          <span>Ask or search</span>
          <span className="ac-kbd">⌘K</span>
        </button>

        <nav className="ac-nav" aria-label="Primary navigation">
          {(
            [
              ['brain', 'Brain', false],
              ['notes', 'Notes', false],
              ['write', 'Write', false],
              ['add', 'Add', true],
              ['tables', 'Tables', false],
              ['waves', 'Waves', false],
              ['more', 'More', false],
            ] as Array<[ActiveView, string, boolean]>
          ).map(([id, label, gap]) => (
            <button
              key={id}
              className={`ac-nav-item ${view === id ? 'active' : ''} ${gap ? 'gap-above' : ''}`}
              onClick={() => setView(id)}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="ac-sidebar-footer">
          <div className="ac-sidebar-status">
            {aiBusy && <span className="ac-status-dot" />}
            <span>{aiStatus}</span>
          </div>
          <a
            href="https://github.com/aditya-misra346"
            target="_blank"
            rel="noreferrer"
            className="ac-sidebar-credit"
          >
            Made by <span>Aditya Misra</span>
          </a>
        </div>
      </aside>

      {/* CENTER WORKSPACE */}
      <main className="ac-main">
        {banner && (
          <div className="ac-ai-banner">
            <span>{banner.text}</span>
            <button className="ac-ai-banner-undo" onClick={() => void handleUndoBanner()}>
              {banner.canUndo ? 'Undo' : 'Clear'}
            </button>
          </div>
        )}

        {view === 'brain' && (
          <>
            <MindsightBrain
              snapshot={snapshot}
              palette={palette}
              lightMode={false}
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

            {snapshot && (
              <div className="ac-folders-legend">
                <div className="ac-folders-head">
                  <span>FOLDERS</span>
                  <span>{snapshot.folders.length}</span>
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
                      <span
                        className="ac-folder-dot"
                        style={{
                          background: getPaletteColor(palette, f.colorIdx),
                          opacity: isDim ? 0.72 : 1,
                        }}
                      />
                      <span className="ac-folder-name">{f.name}</span>
                      <span className="ac-folder-count">{f.entryCount}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {snapshot && snapshot.timeline.length > 0 && (
              <MiniTimelineCanvas
                timeline={snapshot.timeline}
                timeRange={timeRange}
                lightMode={false}
                onSelectMonth={(m) => {
                  if (timeRange && timeRange.startMonth === m && timeRange.endMonth === m) {
                    setTimeRange(null);
                  } else {
                    setTimeRange({ startMonth: m, endMonth: m });
                  }
                }}
              />
            )}
          </>
        )}

        <Suspense fallback={null}>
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

          {view === 'tables' && (
            <TablesView
              palette={palette}
              initialX={tableConfig.x}
              initialY={tableConfig.y}
              initialMode={tableConfig.mode}
            />
          )}

          {view === 'waves' && <WavesView palette={palette} />}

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
        </Suspense>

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

      <TalkPanel open={talkOpen} messages={messages} busy={aiBusy} onSend={handleTalkSend} />

      <div className="ac-stage-rail" aria-label="Workflow stages and display controls">
        {STAGE_PRESETS.map((st) => (
          <button
            key={st.num}
            className={`ac-stage-box ${activeStage === st.num ? 'active' : ''}`}
            title={`${st.num} · ${st.title}`}
            aria-current={activeStage === st.num ? 'step' : undefined}
            onClick={() => void triggerStage(st.num)}
          >
            {st.num}
          </button>
        ))}
        <button
          className={`ac-stage-box accent-border ${talkOpen ? '' : 'active'}`}
          style={{ marginTop: 8 }}
          title={talkOpen ? 'Hide Your AI' : 'Show Your AI'}
          onClick={() => setTalkOpen((v) => !v)}
        >
          {talkOpen ? '›' : '‹'}
        </button>

        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <button
            className={`ac-stage-box ${morph > 0.5 ? 'active' : ''}`}
            title={morph > 0.5 ? 'Anatomical brain' : 'Semantic clusters'}
            onClick={() => setMorph((m) => (m > 0.5 ? 0 : 1))}
          >
            {morph > 0.5 ? 'B' : 'C'}
          </button>
          <button
            className="ac-words-dot"
            aria-pressed={wordsOnBrain}
            aria-label="Words on the brain"
            title={wordsOnBrain ? 'Hide words on the brain' : 'Show words on the brain'}
            onClick={() => setWordsOnBrain((v) => !v)}
          />
          <button
            className="ac-stage-box active"
            title="Cycle dark themes (P1 Pure Black / P3 Beyond CRT / S2 Deep Midnight)"
            onClick={cyclePhaseTheme}
          >
            {currentPhaseBadge}
          </button>
        </div>
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onOpenEntry={(id) => void handleOpenEntry(id)}
        onAskTalk={(q) => void handleTalkSend(q)}
        onRefresh={() => refreshData()}
      />
    </div>
  );
};
