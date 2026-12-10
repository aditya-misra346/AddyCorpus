import React, { useEffect, useRef, useState } from 'react';
import { BrandConstellation } from './BrandConstellation';
import { STORY_SLIDES } from './LoewiStoryPlates';
import { MindsightBrain } from './MindsightBrain';
import { MiniAnatomicalBrainCanvas } from './ShowcaseVisuals';
import '../showcase.css';
import type { DataPaletteId } from '../lib/palettes';
import type { BrainSnapshot } from '../lib/types';

interface ShowcaseLandingProps {
  snapshot: BrainSnapshot | null;
  palette: DataPaletteId;
  onLaunchApp: (stage?: number) => void;
}

const SPECTRUM_FOLDERS = [
  { name: 'Thesis', color: '#9B7BFF', count: 45 },
  { name: 'Harbour sensor', color: '#2EE6D6', count: 32 },
  { name: 'Tide logger', color: '#4DA3FF', count: 23 },
  { name: 'Violin', color: '#FFD166', count: 41 },
  { name: 'Sourdough', color: '#FF9F1C', count: 25 },
  { name: 'Running', color: '#7CFF6B', count: 35 },
  { name: 'Reading group', color: '#FF6BD6', count: 27 },
  { name: 'Fantasy league', color: '#FF5A5F', count: 14 },
];

const DOT_MATRIX_MONTHS = ['Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct'];
const DOT_MATRIX_DATA: number[][] = [
  [2, 3, 2, 4, 6, 7, 7, 3, 2, 1, 2, 1],
  [1, 2, 3, 2, 3, 4, 3, 2, 2, 2, 1, 2],
  [2, 1, 2, 3, 4, 3, 2, 3, 2, 2, 2, 2],
  [3, 4, 3, 3, 2, 4, 3, 4, 3, 3, 2, 3],
  [2, 2, 1, 2, 2, 3, 2, 2, 3, 2, 2, 2],
  [3, 3, 2, 3, 4, 4, 3, 2, 3, 3, 2, 3],
  [2, 3, 2, 2, 2, 2, 3, 2, 2, 3, 2, 2],
  [2, 2, 1, 2, 2, 2, 3, 1, 2, 2, 1, 1],
];

const REVIEW_PREVIEW_ROWS = [
  { title: 'Thesis: Chapter 3 methodology & telemetry', status: 'Updated', color: '#9B7BFF' },
  { title: 'Harbour sensor phase-1 bill of materials', status: 'Updated', color: '#2EE6D6' },
  { title: 'Tide logger solar power budget', status: 'Updated', color: '#4DA3FF' },
  { title: 'Violin setup & luthier maintenance', status: 'Still holds', color: '#FFD166' },
  { title: 'Named Idea: Otto Loewi 3 AM capture rule', status: 'Still holds', color: '#FF6BD6' },
];

const LIVE_DEMO_STAGES = [
  {
    num: 1,
    label: 'Isolate a topic & season',
    nav: 'Brain',
    prompt: 'Show me everything about my thesis from last spring',
    chip: 'Showing your thesis, last spring, in AddyCorpus',
    reply: 'Here it is. 240 entries from March to May are lit, and the period is set for every view.',
    banner: null,
  },
  {
    num: 2,
    label: 'Build a visual table',
    nav: 'Tables',
    prompt: 'Make a table of projects by month',
    chip: 'Building a table in AddyCorpus',
    reply: 'Built Projects by month across 8 folders and 12 months. Switch between 6 visual forms or filter by speaker.',
    banner: 'Your AI is showing a table',
  },
  {
    num: 3,
    label: 'Append-only diff correction',
    nav: 'Brain',
    prompt: 'Wait — the budget in my harbour sensor note should be 400, not 4,000',
    chip: 'Fixing a typo in an entry',
    reply: 'Updated Harbour sensor budget as Version 2 (by an agent). Your original Version 1 remains sealed in the SHA-256 chain.',
    banner: 'Version 2 saved',
  },
  {
    num: 4,
    label: 'Merge overlapping folders',
    nav: 'Brain',
    prompt: 'Tide logger and Harbour sensor are the same project. Merge them',
    chip: 'Merging two folders',
    reply: 'Merged "Tide logger" into "Harbour sensor" (55 entries combined). Undo is live in the banner.',
    banner: 'Merged "Tide logger" into "Harbour sensor"',
  },
  {
    num: 5,
    label: 'Filter out non-yours entries',
    nav: 'Brain',
    prompt: "The fantasy league stuff isn't mine — that was my brother using my laptop",
    chip: 'Marking entries as not yours',
    reply: 'Marked 14 entries in Fantasy league as Not mine and removed them from your active folders and brain.',
    banner: 'Marked 14 entries as not mine',
  },
  {
    num: 6,
    label: 'Review all living notes',
    nav: 'Notes',
    prompt: 'Review all my notes against recent entries',
    chip: 'Reviewing 12 notes against recent entries',
    reply: 'Reviewed 12 notes: 10 have proposed source-cited updates, 2 still hold. Review each diff before accepting.',
    banner: null,
  },
];

const WHY_GRID = [
  {
    title: 'Opt-in local watchers',
    body: 'Indexes Claude Code, Codex, Antigravity, Gemini CLI, LM Studio, Obsidian vaults, and live web chats. Every watcher starts off until you enable it.',
  },
  {
    title: 'Redacted before disk',
    body: 'API keys, tokens, JWTs, and private keys are scrubbed in memory before touching SQLite. Third-party health mentions are held back for review.',
  },
  {
    title: 'A brain you can steer',
    body: 'Explore 24,000 connectome stars, morph smoothly into semantic clusters, isolate any folder, or scrub across twelve months of activity.',
  },
  {
    title: 'Tables, Waves & living notes',
    body: 'Switch across Dot Matrix, Stacked Bars, Streamgraph, Heatmap, Matrix, and Line charts. Review source-cited AI note diffs before accepting.',
  },
  {
    title: 'Verifiable offline forever',
    body: 'Every entry links into an append-only SHA-256 hash chain and Merkle root verifiable years later with a standalone zero-dependency script.',
  },
  {
    title: '26-tool local MCP server',
    body: 'Let Claude, Codex, Antigravity, or local models drive the live window, merge folders with Undo, and verify résumé claims against your record.',
  },
];

const COMPARISON_ROWS: Array<[string, string, string]> = [
  ['Vault location', 'Local Markdown folder', '100% local SQLite in ~/.addycorpus'],
  ['Automatic capture', 'Manual note creation', 'Claude Code, Codex, Antigravity, Gemini & web chats'],
  ['Organisation', 'Manual folders, tags & links', 'Automatic clustering + AI folder merges'],
  ['Spatial view', '2D force-directed link graph', '24,000-star 3D connectome + cluster morph'],
  ['Cryptographic proofs', 'Not built in', 'Append-only SHA-256 chain & offline verifier'],
  ['Pre-disk redaction', 'Not built in', 'Automatic secret scrubbing & health holdback'],
  ['AI window control', 'Community plugins', '26-tool MCP server driving Brain, Tables & Diffs'],
  ['Coexistence', 'Stays your Markdown editor', 'Indexes your existing Obsidian vault read-only'],
];

const FAQ_GRID = [
  {
    q: 'Does AddyCorpus ever send my data to a cloud server?',
    a: 'Never. Storage, embeddings, secret redaction, SHA-256 hash chaining, and the 3D WebGL renderer all run locally on your machine. The daemon binds strictly to 127.0.0.1:4190.',
  },
  {
    q: 'How is an entry proven without trusting AddyCorpus?',
    a: 'Every entry hashes its payload with the previous entry hash, seals into a Merkle root, and verifies offline with node scripts/verify-proof.mjs — zero servers, zero dependencies.',
  },
  {
    q: 'What happens if an AI edits one of my notes?',
    a: 'Your original words are never overwritten. Edits append an attributed Version 2 with inline red/blue diffs, and structural actions like folder merges stay one click away from Undo.',
  },
  {
    q: 'Can I keep using Obsidian alongside AddyCorpus?',
    a: 'Yes. Point the Obsidian watcher at your vault and AddyCorpus indexes it read-only alongside your AI coding chats and web conversations, without touching your Markdown files.',
  },
];

const LOCAL_CMD = `git clone https://github.com/aditya-misra346/AddyCorpus.git
cd AddyCorpus
npm install && npm run build
npm start        # Local UI + daemon on 127.0.0.1:4190
npm run mcp      # 26-tool stdio MCP server`;

const TOC_ITEMS: Array<{ title: string; sub: string; href: string; action?: 'app' }> = [
  { title: 'Features', sub: 'Opt-in watchers, redaction, proofs, and Obsidian side by side.', href: '#sc-features' },
  { title: 'Talk to it', sub: 'Six live MCP workflows driving the brain, tables, and diffs.', href: '#sc-talk' },
  { title: 'The story', sub: 'Otto Loewi in 1921, and why modern ideas dissolve between windows.', href: '#sc-story' },
  { title: 'Questions', sub: 'Plain answers about local privacy, proofs, and AI edits.', href: '#sc-questions' },
  { title: 'Run locally', sub: 'Launch the Node 22 SQLite daemon and MCP server on macOS.', href: '#sc-local' },
  { title: 'Open Workspace', sub: 'Enter the full interactive AddyCorpus app in your browser.', href: '#app', action: 'app' },
];

export const ShowcaseLanding: React.FC<ShowcaseLandingProps> = ({
  snapshot,
  palette,
  onLaunchApp,
}) => {
  const storyTrackRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef<HTMLDivElement | null>(null);
  const [scrollP, setScrollP] = useState(0);
  const [scrolledPastHero, setScrolledPastHero] = useState(false);
  const [heroWords, setHeroWords] = useState(true);
  const [storyIdx, setStoryIdx] = useState(0);
  const [previewStage, setPreviewStage] = useState(1);
  const [autoPlay, setAutoPlay] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  // Zero-rerender GPU scroll-progress bar + hero-bounded scrollP tracking
  useEffect(() => {
    let raf = 0;
    let lastHeroP = -1;
    let lastSettled = false;

    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const vh = Math.max(1, window.innerHeight);
        const y = window.scrollY;
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
        const progress = Math.max(0, Math.min(1, y / maxScroll));

        if (progressRef.current) {
          progressRef.current.style.transform = `scaleX(${progress})`;
        }

        // Only update hero WebGL scrollP while hero is in view (0 React re-renders below fold)
        const nextHeroP = y <= vh * 1.05 ? Math.max(0, Math.min(1, y / vh)) : 1;
        if (Math.abs(nextHeroP - lastHeroP) > 0.002) {
          lastHeroP = nextHeroP;
          setScrollP(nextHeroP);
        }

        const nextSettled = y > vh * 0.55;
        if (nextSettled !== lastSettled) {
          lastSettled = nextSettled;
          setScrolledPastHero(nextSettled);
        }
      });
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  // Optional auto-stepping inside the interactive "Talk to it" showcase frame
  useEffect(() => {
    if (!autoPlay) return;
    const id = setInterval(() => {
      setPreviewStage((s) => (s >= 6 ? 1 : s + 1));
    }, 3400);
    return () => clearInterval(id);
  }, [autoPlay]);

  // Honor initial #sc-* hash cleanly on mount
  useEffect(() => {
    const hash = window.location.hash.replace('#', '');
    if (hash && hash.startsWith('sc-')) {
      const el = document.getElementById(hash);
      if (el) el.scrollIntoView({ behavior: 'auto', block: 'start' });
    }
  }, []);

  const scrollToId = (id: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.history.replaceState(null, '', `#${id}`);
  };

  const scrollStoryTo = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(STORY_SLIDES.length - 1, nextIdx));
    setStoryIdx(clamped);
    const track = storyTrackRef.current;
    if (!track) return;
    const card = track.children[clamped] as HTMLElement | undefined;
    if (card) {
      track.scrollTo({ left: card.offsetLeft, behavior: 'smooth' });
    }
  };

  const handleStoryScroll = () => {
    const track = storyTrackRef.current;
    if (!track) return;
    const step = 584; // 560px plate + 24px gap
    const idx = Math.round(track.scrollLeft / step);
    setStoryIdx(Math.max(0, Math.min(STORY_SLIDES.length - 1, idx)));
  };

  const activeDemo = LIVE_DEMO_STAGES.find((s) => s.num === previewStage) ?? LIVE_DEMO_STAGES[0];
  const previewFolders =
    previewStage === 4
      ? SPECTRUM_FOLDERS.filter((f) => f.name !== 'Tide logger').map((f) =>
          f.name === 'Harbour sensor' ? { ...f, count: 55 } : f
        )
      : previewStage === 5
        ? SPECTRUM_FOLDERS.filter((f) => f.name !== 'Fantasy league')
        : SPECTRUM_FOLDERS;

  return (
    <div className="mc-page">
      {/* 2px GPU-COMPOSITED TOP SPECTRUM SCROLL PROGRESS BAR */}
      <div ref={progressRef} className="mc-scroll-progress" aria-hidden="true" />

      {/* FIXED MINDCORPUS TOP NAV — pure mix-blend-mode: difference, zero glass blur, zero light mode */}
      <header className="mc-nav">
        <BrandConstellation
          settled={scrolledPastHero}
          onClick={(e) => {
            e.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
            window.history.replaceState(null, '', '#home');
          }}
        />

        <nav className="mc-nav-links" aria-label="Primary">
          <a href="#sc-features" className="mc-nav-link" onClick={scrollToId('sc-features')}>Features</a>
          <a href="#sc-talk" className="mc-nav-link" onClick={scrollToId('sc-talk')}>Talk to it</a>
          <a href="#sc-questions" className="mc-nav-link" onClick={scrollToId('sc-questions')}>Questions</a>
          <a href="#sc-local" className="mc-nav-link" onClick={scrollToId('sc-local')}>Local</a>
          <button className="mc-nav-cta" onClick={() => onLaunchApp()}>
            Open App
          </button>
        </nav>
      </header>

      {/* FULL-BLEED STICKY 24,000-STAR RADIANT CONNECTOME HERO (MindsightBrain.tsx 100% UNTOUCHED) */}
      <section id="sc-hero" className="mc-hero-track">
        <div className="mc-hero-sticky">
          <div className="ac-hero-canvas">
            <MindsightBrain
              mode="hero"
              scrollProgress={scrollP}
              snapshot={snapshot}
              palette={palette}
              lightMode={false}
              morph={0}
              wordsOnBrain={heroWords}
              isolatedFolderId={null}
              timeRange={null}
              highlightedIds={[]}
            />
          </div>

          <div className="mc-hero-copy">
            <div className="mc-label mc-hero-kicker">LOCAL-FIRST SECOND BRAIN · ON YOUR DEVICE</div>
            <h1 className="mc-hero-h1">
              Your Mind,
              <br />
              Sealed
              <br />
              Locally.
            </h1>
            <div className="mc-hero-qual">
              Runs 100% on your Mac. Zero cloud. Verifiable offline.
            </div>
          </div>

          <div
            className="ac-hero-tick"
            aria-hidden="true"
            style={{ opacity: Math.max(0, 0.72 - scrollP * 3.5) }}
          />

          <div className="mc-hero-controls">
            <a href="#sc-overview" className="mc-hero-skip" onClick={scrollToId('sc-overview')}>
              Skip
            </a>
            <button
              className="mc-hero-words-dot"
              aria-pressed={heroWords}
              aria-label="Words on the brain"
              title={heroWords ? 'Hide words on the brain' : 'Show words on the brain'}
              onClick={() => setHeroWords((v) => !v)}
            />
          </div>
        </div>
      </section>

      {/* MAIN EDITORIAL FLOW */}
      <main className="mc-main">
        {/* 1. APP OVERVIEW + 3 OPEN STEPS (PURE #000/#FFF, 1px SOLID #FFF TOP RULES, ZERO BOXES) */}
        <section id="sc-overview" className="mc-wrap mc-sec mc-sec-first">
          <h2 className="mc-hm-line">
            AddyCorpus is an app that builds a second brain from your own record, and organises it for you.
          </h2>

          <div className="mc-hm-steps">
            <div className="mc-step">
              <h3>Connect your record</h3>
              <p>
                Switch on local watchers for Claude Code, Codex, Antigravity, Gemini CLI, Obsidian, and web chats. Every source stays off until you enable it.
              </p>
              <a href="#sc-features" className="mc-under-link" onClick={scrollToId('sc-features')}>
                See features
              </a>
            </div>

            <div className="mc-step">
              <h3>Watch the brain grow</h3>
              <p>
                Secrets are redacted before hitting SQLite. Entries seal into an append-only SHA-256 chain and map into a 3D brain you can morph into clusters.
              </p>
              <a href="#sc-local" className="mc-under-link" onClick={scrollToId('sc-local')}>
                Run locally
              </a>
            </div>

            <div className="mc-step">
              <h3>Talk to it over MCP</h3>
              <p>
                Let any AI assistant drive the window directly — isolating periods in the brain, building tables, proposing note diffs, or verifying résumé claims.
              </p>
              <a href="#sc-talk" className="mc-under-link" onClick={scrollToId('sc-talk')}>
                See the walkthrough
              </a>
            </div>
          </div>

          <details className="mc-more">
            <summary>Read more</summary>
            <p>
              Everything stays inside a single local directory (<code>~/.addycorpus</code>) using Node 22 SQLite WAL storage and local embeddings. Sensitive thoughts can be locked inside a PBKDF2 + AES-256-GCM Private Vault, and any folder can be exported as an encrypted <code>.addyspace.json</code> archive.
            </p>
          </details>
        </section>

        {/* 2. OTTO LOEWI HORIZONTAL SCROLL-SNAP POSTER GALLERY (560px BESPOKE SWISS PLATES) */}
        <section id="sc-story" className="mc-wrap mc-sec mc-rule-top">
          <div className="mc-story-head">
            <div>
              <div className="mc-label">STORY</div>
              <h2 className="mc-story-h2">He lost an experiment in his own handwriting.</h2>
            </div>
            <div className="mc-story-controls">
              <span className="mc-label">
                {String(storyIdx + 1).padStart(2, '0')} / {String(STORY_SLIDES.length).padStart(2, '0')}
              </span>
              <button
                type="button"
                className="mc-hair-btn"
                disabled={storyIdx === 0}
                onClick={() => scrollStoryTo(storyIdx - 1)}
              >
                Back
              </button>
              <button
                type="button"
                className="mc-hair-btn"
                disabled={storyIdx === STORY_SLIDES.length - 1}
                onClick={() => scrollStoryTo(storyIdx + 1)}
              >
                Next
              </button>
            </div>
          </div>

          <div
            ref={storyTrackRef}
            className="mc-story-slides"
            onScroll={handleStoryScroll}
          >
            {STORY_SLIDES.map((s) => (
              <figure key={s.num} className="mc-story-slide">
                <div className="mc-plate-frame">{s.renderArt()}</div>
                <figcaption className="mc-plate-cap">
                  <div className="mc-label">{s.num} · {s.tag}</div>
                  <h3>{s.caption}</h3>
                  <p>{s.sub}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        {/* 3. PURE MINDCORPUS SPLIT-MONOLITH "TALK TO IT" 6-STAGE INTERACTIVE DEMONSTRATION */}
        <section id="sc-talk" className="mc-wrap mc-sec mc-rule-top">
          <div className="mc-label">TALK TO IT</div>
          <h2 className="mc-story-h2">Your AI, wired directly to the screen.</h2>

          <div className="ac-mc-split">
            {/* MONOLITH 1: APP WINDOW */}
            <div className="ac-mc-app-monolith">
              <div className="ac-live-rail">
                <div className="ac-wordmark" style={{ fontSize: 16 }}>
                  <b>Addy</b>Corpus
                </div>
                <div className="ac-spectrum-dash" />
                <div className="ac-live-search">
                  <span>Ask or search</span>
                  <span className="ac-kbd">⌘K</span>
                </div>
                {['Brain', 'Notes', 'Write', 'Add', 'Tables', 'Waves', 'More'].map((item, idx) => (
                  <div
                    key={item}
                    className={`ac-nav-item ${activeDemo.nav === item ? 'active' : ''} ${idx === 3 ? 'gap-above' : ''}`}
                    style={{ fontSize: 13.5, cursor: 'pointer' }}
                    onClick={() => onLaunchApp(previewStage)}
                  >
                    {item}
                  </div>
                ))}
                <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid var(--faint)', fontSize: 9.5, letterSpacing: '0.09em', color: 'rgba(255,255,255,0.55)' }}>
                  NO AI RUNNING NOW
                </div>
              </div>

              <div className="ac-live-stage">
                {activeDemo.banner && (
                  <div className="ac-live-chip">
                    <span>{activeDemo.banner}</span>
                    <span style={{ textDecoration: 'underline', fontWeight: 600 }}>Undo</span>
                  </div>
                )}

                {previewStage === 2 ? (
                  <div className="ac-mini-table-wrap">
                    <div>
                      <div className="mc-label" style={{ marginBottom: 14 }}>
                        TABLE · PROJECTS BY MONTH
                      </div>
                      <div className="ac-mini-table-grid">
                        <div />
                        {DOT_MATRIX_MONTHS.map((m) => (
                          <div key={m} className="mc-label" style={{ fontSize: 9, textAlign: 'center', opacity: 0.7 }}>{m}</div>
                        ))}
                        {SPECTRUM_FOLDERS.map((f, rIdx) => (
                          <React.Fragment key={f.name}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, paddingRight: 8, whiteSpace: 'nowrap' }}>
                              <span className="ac-folder-dot" style={{ width: 6, height: 6, background: f.color }} />
                              <span>{f.name}</span>
                            </div>
                            {DOT_MATRIX_DATA[rIdx].map((val, cIdx) => (
                              <div key={cIdx} style={{ display: 'flex', flexWrap: 'wrap', gap: 1.5, justifyContent: 'center', alignItems: 'center', padding: '4px 0' }}>
                                {Array.from({ length: Math.min(val, 6) }).map((_, di) => (
                                  <span key={di} style={{ width: 3.5, height: 3.5, borderRadius: '50%', background: f.color }} />
                                ))}
                              </div>
                            ))}
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : previewStage === 3 ? (
                  <div className="ac-mini-drawer-scene">
                    <div className="ac-mini-drawer-bg">
                      <MiniAnatomicalBrainCanvas stage={3} dimmed />
                    </div>
                    <div className="ac-mini-drawer-card">
                      <div className="mc-label" style={{ marginBottom: 6, opacity: 0.7 }}>AN ENTRY</div>
                      <div style={{ fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>
                        Harbour sensor budget
                      </div>
                      <div className="mc-label" style={{ fontSize: 10, marginTop: 4, marginBottom: 16, opacity: 0.6 }}>
                        NOTE · 14 APRIL 2026 · YOUR WORDS
                      </div>
                      <div style={{ fontSize: 14, lineHeight: 1.65, padding: '14px 0', borderTop: '1px solid var(--faint)', borderBottom: '1px solid var(--faint)' }}>
                        Hardware quote for the harbour sensor waterproof enclosure, LoRa SX1262 transceiver, and solar MPPT bracket came in at{' '}
                        <span className="ac-diff-del">4,000</span>{' '}
                        <span className="ac-diff-ins">400</span> pounds for phase one fabrication.
                      </div>
                      <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div className="mc-label" style={{ fontSize: 9.5, opacity: 0.65 }}>HISTORY · APPEND-ONLY SHA-256</div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '7px 10px', border: '1px solid #fff' }}>
                          <span><strong>Version 2</strong>, by an agent</span>
                          <span className="mc-label" style={{ fontSize: 10 }}>TODAY</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '7px 10px', border: '1px solid rgba(255,255,255,0.22)', opacity: 0.7 }}>
                          <span>Version 1, your words</span>
                          <span className="mc-label" style={{ fontSize: 10 }}>14 APR 2026</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : previewStage === 6 ? (
                  <div className="ac-mini-drawer-scene">
                    <div className="ac-mini-drawer-bg">
                      <MiniAnatomicalBrainCanvas stage={6} dimmed />
                    </div>
                    <div className="ac-mini-drawer-card">
                      <div className="mc-label" style={{ marginBottom: 4, opacity: 0.7 }}>REVIEW · 12 NOTES REVIEWED</div>
                      <div style={{ fontSize: 19, fontWeight: 700, marginBottom: 14 }}>
                        10 updated · 2 still hold
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        {REVIEW_PREVIEW_ROWS.map((row) => (
                          <div
                            key={row.title}
                            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '7px 0', borderTop: '1px solid var(--faint)', fontSize: 12.5 }}
                          >
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                              <span className="ac-folder-dot" style={{ width: 7, height: 7, flexShrink: 0, background: row.color }} />
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.title}</span>
                            </span>
                            <span className={`ac-pill ${row.status === 'Updated' ? 'blue' : 'green'}`}>
                              {row.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="ac-mini-brain-stage">
                    <div className="ac-mini-brain-viewport">
                      <MiniAnatomicalBrainCanvas stage={previewStage} />
                    </div>

                    <div className="ac-mini-hud-row">
                      <div style={{ width: 204, fontSize: 11.5 }}>
                        <div className="ac-folders-head" style={{ marginBottom: 5 }}>
                          <span>FOLDERS</span>
                          <span>{previewFolders.length}</span>
                        </div>
                        {previewFolders.map((f) => {
                          const activeRow =
                            (previewStage === 1 && f.name === 'Thesis') ||
                            (previewStage === 4 && f.name === 'Harbour sensor') ||
                            previewStage === 5;
                          return (
                            <div key={f.name} style={{ display: 'flex', alignItems: 'center', gap: 7, height: 19, opacity: activeRow ? 1 : 0.36 }}>
                              <span className="ac-folder-dot" style={{ width: 6.5, height: 6.5, background: f.color }} />
                              <span>{f.name}</span>
                              <span className="ac-folder-count" style={{ fontSize: 11 }}>{f.count}</span>
                            </div>
                          );
                        })}
                      </div>

                      <div style={{ position: 'relative', width: 152, height: 34, display: 'flex', alignItems: 'flex-end', gap: 2 }}>
                        {Array.from({ length: 38 }).map((_, bi) => {
                          const inSpring = previewStage === 1 && bi >= 13 && bi <= 22;
                          const h = 24 + ((bi * 19 + 7) % 70);
                          return (
                            <span
                              key={bi}
                              style={{
                                flex: 1,
                                height: `${h}%`,
                                background: '#fff',
                                opacity: previewStage === 1 ? (inSpring ? 0.96 : 0.24) : 0.46,
                              }}
                            />
                          );
                        })}
                        {previewStage === 1 && (
                          <span
                            style={{
                              position: 'absolute',
                              left: '33%',
                              width: '27%',
                              top: 0,
                              bottom: -1,
                              border: '1px solid #fff',
                              pointerEvents: 'none',
                            }}
                          />
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* MONOLITH 2: YOUR AI PANEL */}
            <div className="ac-mc-ai-monolith">
              <div className="ac-ai-header" style={{ fontSize: 15 }}>Your AI</div>
              <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14, flex: 1 }}>
                <div className="ac-msg-user" style={{ fontSize: 13.5 }}>{activeDemo.prompt}</div>
                <div className="ac-msg-chip" style={{ fontSize: 12 }}>
                  <span className="ac-chip-spectrum" />
                  <span>{activeDemo.chip}</span>
                </div>
                <div className="ac-msg-ai" style={{ fontSize: 13.5 }}>{activeDemo.reply}</div>
              </div>
              <div style={{ padding: '0 16px 16px' }}>
                <button
                  type="button"
                  className="ac-mc-composer-pill"
                  onClick={() => onLaunchApp(previewStage)}
                  title="Open live Workspace"
                >
                  <span className="ac-mc-caret" />
                  <span className="ac-mc-mic" aria-hidden="true">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <rect x="9" y="2" width="6" height="12" rx="3" />
                      <path d="M5 10a7 7 0 0 0 14 0" />
                      <line x1="12" y1="17" x2="12" y2="22" />
                    </svg>
                  </span>
                </button>
              </div>
            </div>

            {/* FAR-RIGHT STAGE RAIL */}
            <div className="ac-mc-stage-rail">
              {LIVE_DEMO_STAGES.map((st) => (
                <button
                  key={st.num}
                  className={`ac-stage-box ${previewStage === st.num ? 'active' : ''}`}
                  onClick={() => {
                    setAutoPlay(false);
                    setPreviewStage(st.num);
                  }}
                  title={`${st.num} · ${st.label}`}
                >
                  {st.num}
                </button>
              ))}
              <button
                className={`ac-stage-box accent-border ${autoPlay ? 'active' : ''}`}
                style={{ marginTop: 10 }}
                title={autoPlay ? 'Pause walkthrough' : 'Auto-play 6 stages'}
                onClick={() => setAutoPlay((p) => !p)}
              >
                {autoPlay ? '❚❚' : '▶'}
              </button>
            </div>
          </div>

          <div className="mc-demo-foot">
            <span>This is a demonstration on an invented record.</span>
            <button type="button" className="mc-under-link-btn" onClick={() => onLaunchApp(previewStage)}>
              Open interactive workspace →
            </button>
          </div>
        </section>

        {/* 4. OBSIDIAN POSITIONING: 3x2 OPEN TYPOGRAPHIC GRID + HIGH-CONTRAST COMPARISON TABLE */}
        <section id="sc-features" className="mc-wrap mc-sec mc-rule-top">
          <h2 className="mc-hm-line">An Obsidian you never have to organise.</h2>

          <div className="mc-why-grid">
            {WHY_GRID.map((item) => (
              <div key={item.title} className="mc-why-cell">
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </div>
            ))}
          </div>

          <div className="mc-vs-wrap">
            <div className="mc-label" style={{ marginBottom: 18 }}>DESIGNED TO RUN SIDE BY SIDE</div>
            <table className="mc-vs-table">
              <thead>
                <tr>
                  <th>Capability</th>
                  <th>Obsidian</th>
                  <th>AddyCorpus</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON_ROWS.map(([cap, obs, ac]) => (
                  <tr key={cap}>
                    <td>{cap}</td>
                    <td className="mc-vs-muted">{obs}</td>
                    <td className="mc-vs-strong">{ac}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 5. COMPACT 2x2 OPEN FAQ GRID (PURE MINDCORPUS .faq-list) */}
        <section id="sc-questions" className="mc-wrap mc-sec mc-rule-top">
          <div className="mc-label">QUESTIONS</div>
          <h2 className="mc-hm-line" style={{ marginTop: 12 }}>Straight answers.</h2>

          <dl className="mc-faq-grid">
            {FAQ_GRID.map((item) => (
              <div key={item.q} className="mc-faq-cell">
                <dt>{item.q}</dt>
                <dd>{item.a}</dd>
              </div>
            ))}
          </dl>

          <details className="mc-more">
            <summary>How do Claude Code, Codex, and Antigravity connect over MCP?</summary>
            <p>
              Add the single stdio server block from <strong>More → MCP Server</strong> to your assistant configuration. Once connected, your AI can query hybrid lexical + vector memory, isolate periods in the 3D brain, render 6-mode tables, propose attributed diffs, and run offline résumé claim checks.
            </p>
          </details>
        </section>

        {/* 6. RUN LOCALLY ON MACOS (ZERO HORIZONTAL CLIPPING) */}
        <section id="sc-local" className="mc-wrap mc-sec mc-rule-top">
          <div className="mc-local-grid">
            <div>
              <div className="mc-label">ON YOUR MAC</div>
              <h2 className="mc-hm-line" style={{ marginTop: 12 }}>
                Run the local daemon and 26-tool MCP server on device.
              </h2>
              <p className="mc-local-copy">
                Clone on macOS with Node 22 to unlock SQLite WAL storage, live AI CLI watchers, Obsidian vault sync, and the Chrome web-capture extension.
              </p>
              <div className="mc-local-actions">
                <button className="mc-solid-btn" onClick={() => onLaunchApp()}>
                  Open Workspace
                </button>
                <a
                  className="mc-hair-btn"
                  href="https://github.com/aditya-misra346/AddyCorpus"
                  target="_blank"
                  rel="noreferrer"
                >
                  GitHub Repository
                </a>
              </div>
            </div>

            <div className="mc-code-monolith">
              <div className="mc-code-head">
                <span className="mc-label">MACOS · NODE 22 · ZERO CLOUD</span>
                <button
                  type="button"
                  className="mc-under-link-btn"
                  style={{ fontSize: 12 }}
                  onClick={() => {
                    void navigator.clipboard.writeText(LOCAL_CMD);
                    setCopiedCmd(true);
                    setTimeout(() => setCopiedCmd(false), 1800);
                  }}
                >
                  {copiedCmd ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="mc-code-pre">{LOCAL_CMD}</pre>
            </div>
          </div>
        </section>

        {/* 7. MONUMENTAL CLOSING STATEMENT + FULL-WIDTH SPECTRUM-HOVER CTA (MINDCORPUS .paid FINALE) */}
        <section className="mc-finale">
          <h2 className="mc-finale-h2">
            The second brain that <em>builds itself.</em>
          </h2>

          <button type="button" className="mc-finale-cta" onClick={() => onLaunchApp()}>
            <span className="mc-label">OPEN WORKSPACE</span>
            <span className="mc-finale-cta-go">Launch AddyCorpus →</span>
          </button>
        </section>

        {/* 8. TWO-COLUMN CONTENTS INDEX (MINDCORPUS .toc WITH SPECTRUM HOVER HEADINGS) */}
        <section className="mc-wrap mc-toc-sec">
          <div className="mc-label">CONTENTS</div>
          <ol className="mc-toc-grid">
            {TOC_ITEMS.map((item) => (
              <li key={item.title} className="mc-toc-item">
                {item.action === 'app' ? (
                  <button type="button" className="mc-toc-link" onClick={() => onLaunchApp()}>
                    <div>
                      <h3>{item.title}</h3>
                      <p>{item.sub}</p>
                    </div>
                    <span className="mc-toc-arrow" aria-hidden="true">→</span>
                  </button>
                ) : (
                  <a
                    href={item.href}
                    className="mc-toc-link"
                    onClick={scrollToId(item.href.replace('#', ''))}
                  >
                    <div>
                      <h3>{item.title}</h3>
                      <p>{item.sub}</p>
                    </div>
                    <span className="mc-toc-arrow" aria-hidden="true">→</span>
                  </a>
                )}
              </li>
            ))}
          </ol>
        </section>
      </main>

      {/* FULL-BLEED 3-COLUMN MINDCORPUS FOOTER (PERFECTLY ALIGNED TO --gut) */}
      <footer className="mc-footer">
        <div className="mc-footer-switches">
          <button type="button" className="mc-footer-sq" onClick={() => onLaunchApp(1)} title="Brain stage">1</button>
          <button type="button" className="mc-footer-sq" onClick={() => onLaunchApp(2)} title="Tables stage">2</button>
          <button type="button" className="mc-footer-sq" onClick={() => onLaunchApp(6)} title="Review stage">3</button>
        </div>
        <div className="mc-footer-mid">
          <span>MADE BY </span>
          <a
            href="https://github.com/aditya-misra346"
            target="_blank"
            rel="noreferrer"
            className="mc-credit-name"
          >
            ADITYA MISRA
          </a>
          <span className="mc-footer-sep">·</span>
          <span>100% LOCAL-FIRST · ZERO CLOUD</span>
        </div>
        <div className="mc-footer-right">
          <a
            href="https://github.com/aditya-misra346/AddyCorpus"
            target="_blank"
            rel="noreferrer"
          >
            GITHUB
          </a>
        </div>
      </footer>
    </div>
  );
};
