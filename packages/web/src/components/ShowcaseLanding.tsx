import React, { useEffect, useRef, useState } from 'react';
import { MindsightBrain } from './MindsightBrain';
import type { AppThemeId, DataPaletteId } from '../lib/palettes';
import type { BrainSnapshot } from '../lib/types';

interface ShowcaseLandingProps {
  snapshot: BrainSnapshot | null;
  palette: DataPaletteId;
  theme: AppThemeId;
  phaseBadge: string;
  onCyclePhase: () => void;
  onLaunchApp: (initialStage?: number) => void;
}

const SPECTRUM_FOLDERS = [
  { name: 'Thesis', color: '#9B7BFF', count: 44 },
  { name: 'Harbour sensor', color: '#2EE6D6', count: 27 },
  { name: 'Tide logger', color: '#4DA3FF', count: 28 },
  { name: 'Violin', color: '#FF6BD6', count: 38 },
  { name: 'Sourdough', color: '#FF9F1C', count: 24 },
  { name: 'Running', color: '#7CFF6B', count: 36 },
  { name: 'Reading group', color: '#FFE14D', count: 26 },
  { name: 'Fantasy league', color: '#FF5A5F', count: 19 },
];

const DOT_MATRIX_MONTHS = ['Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct'];
const DOT_MATRIX_DATA: number[][] = [
  [2, 3, 2, 4, 8, 9, 7, 3, 2, 1, 2, 1], // Thesis
  [1, 2, 3, 2, 3, 4, 3, 2, 2, 2, 1, 2], // Harbour sensor
  [2, 1, 2, 3, 4, 3, 3, 2, 3, 2, 2, 1], // Tide logger
  [3, 4, 3, 3, 2, 4, 3, 4, 3, 3, 3, 3], // Violin
  [2, 2, 1, 2, 2, 3, 2, 2, 2, 2, 2, 2], // Sourdough
  [3, 2, 3, 3, 4, 4, 3, 3, 3, 3, 3, 2], // Running
  [2, 3, 2, 2, 2, 2, 3, 2, 2, 2, 2, 2], // Reading group
  [2, 2, 1, 2, 2, 1, 3, 1, 2, 1, 1, 1], // Fantasy league
];

const REVIEW_PREVIEW_ROWS = [
  { title: 'Thesis — Coastal Telemetry Hub', color: '#9B7BFF', status: 'Updated' as const },
  { title: 'Chapter 3 — Sensor Drift & Calibration', color: '#9B7BFF', status: 'Updated' as const },
  { title: 'Harbour sensor overview', color: '#2EE6D6', status: 'Updated' as const },
  { title: 'Harbour hardware BOM & power spread', color: '#2EE6D6', status: 'Updated' as const },
  { title: 'Tide logger calibration', color: '#4DA3FF', status: 'Updated' as const },
  { title: 'Violin setup & luthier maintenance', color: '#FF6BD6', status: 'Still holds' as const },
  { title: 'Country boule master formula', color: '#FF9F1C', status: 'Updated' as const },
  { title: 'Named Idea: Otto Loewi 3 AM capture rule', color: '#FFE14D', status: 'Still holds' as const },
];

const LIVE_DEMO_STAGES = [
  {
    num: 1,
    nav: 'Brain',
    label: 'Show a view',
    prompt: 'Show me everything about my thesis from last spring',
    chip: 'Showing Thesis, last spring in AddyCorpus',
    reply: 'Here it is. 30 entries from March to May are lit in your 3D brain, and the period is set across every view.',
    banner: 'Your AI is showing Thesis, last spring',
  },
  {
    num: 2,
    nav: 'Tables',
    label: 'Make a table',
    prompt: 'Make a table of projects by month',
    chip: 'Building a table in AddyCorpus',
    reply: 'Built Projects by month across 8 folders and 12 months. Switch between 6 visual forms or filter by speaker.',
    banner: 'Your AI is showing a table',
  },
  {
    num: 3,
    nav: 'Brain',
    label: 'Correct an entry',
    prompt: 'This is wrong, it should say 400 pounds, not 4,000',
    chip: 'Correcting the entry in your record',
    reply: 'Sealed Version 2 of Harbour sensor budget (4,000 → 400). Version 1 with your original words stays intact in History.',
    banner: null,
  },
  {
    num: 4,
    nav: 'Brain',
    label: 'One project',
    prompt: 'Tide logger and Harbour sensor are the same project',
    chip: 'Merging two folders in AddyCorpus',
    reply: 'Merged Tide logger into Harbour sensor (55 entries total). One click on Undo restores the tree without moving files.',
    banner: 'Merged "Tide logger" into "Harbour sensor"',
  },
  {
    num: 5,
    nav: 'Brain',
    label: 'Not mine',
    prompt: "This conversation isn't mine, my brother used my account",
    chip: "Marking the conversation as someone else's",
    reply: 'Removed 19 Fantasy league entries from your brain, search index, and notes in one step.',
    banner: 'Removed 19 "Not mine" entries',
  },
  {
    num: 6,
    nav: 'Notes',
    label: 'Bring notes up to date',
    prompt: 'Bring my notes up to date',
    chip: 'Reviewing 12 notes',
    reply: '10 notes updated with line-by-line source citations; 2 still hold. Review each diff and accept or undo.',
    banner: null,
  },
];

const LOEWI_SLIDES = [
  {
    year: 'EASTER SUNDAY · 1921',
    title: 'An illegible note at three in the morning.',
    body: 'Pharmacologist Otto Loewi woke from sleep with the decisive experiment to prove whether nerves communicate electrically or chemically. He scribbled a few words on a scrap of paper beside his bed and went back to sleep.',
  },
  {
    year: 'THE NEXT MORNING',
    title: 'The ink was there. The thought was gone.',
    body: 'At six o’clock he looked at the paper and could not decipher a single word of his own handwriting. All day he sat in his laboratory trying to recall what had felt blindingly obvious three hours earlier.',
  },
  {
    year: 'THE SECOND NIGHT',
    title: 'The dream returned once. He did not wait for morning.',
    body: 'At three the next morning the idea came back. Loewi walked straight to his lab, ran the two-frog-heart perfusion experiment on the spot, discovered Vagusstoff, and won the 1936 Nobel Prize.',
  },
  {
    year: 'WHY ADDYCORPUS EXISTS',
    title: 'Your thinking should never depend on remembering to file it.',
    body: 'Every AI conversation, local note, commit, and half-formed idea is captured on your own device, cryptographically dated, separated from machine text, and organized into a living 3D record you own permanently.',
  },
];

const FEATURE_BLOCKS = [
  {
    kicker: 'CAPTURE',
    title: 'Live local recording',
    items: [
      {
        head: 'AI CLIs & web chats',
        copy: 'Opt-in local watchers for Claude Code, Codex, Antigravity, Gemini CLI, and LM Studio — plus a Manifest V3 Chrome extension for claude.ai, ChatGPT, Gemini, and Grok.',
      },
      {
        head: 'Obsidian coexistence',
        copy: 'Notes stay plain Markdown in your own vault with [[wikilinks]], backlinks, and daily notes. Agent tags and citations live alongside in SQLite without touching your files.',
      },
    ],
  },
  {
    kicker: 'THE RECORD',
    title: 'Sealed, dated, verifiable',
    items: [
      {
        head: 'Append-only SHA-256 chain',
        copy: 'Every entry and revision is chained cryptographically with strict separation between your words, assistant replies, and agent edits. Version 1 is never overwritten.',
      },
      {
        head: 'Offline proofs & OpenTimestamps',
        copy: 'Export portable .proof.json bundles verified offline with zero dependencies, or anchor a 32-byte Merkle root via OpenTimestamps with zero plaintext leaving your Mac.',
      },
    ],
  },
  {
    kicker: 'PRIVACY',
    title: 'On-device by construction',
    items: [
      {
        head: 'Pre-ingestion redaction',
        copy: 'API keys, JWTs, PEM private keys, passwords, and recovery phrases are stripped before hitting disk. Third-party health mentions are held back automatically.',
      },
      {
        head: 'True No AI Mode',
        copy: 'Local hybrid search, clustering, living-note diffs, tables, waves, and résumé verification run completely offline with zero outbound network requests.',
      },
    ],
  },
  {
    kicker: 'AI AGENTS',
    title: '26-tool MCP window control',
    items: [
      {
        head: 'Drive the live interface',
        copy: 'Claude Code, Claude Desktop, Cursor, Windsurf, Codex, Gemini CLI, and Antigravity can isolate brain lobes, build cross-tab tables, diff entries, and review stale notes live.',
      },
      {
        head: 'One-step rollback',
        copy: 'Folder merges, auto-organization, and "Not mine" purges snapshot your tree automatically so any agent mutation reverts in a single click.',
      },
    ],
  },
];

const COMPARISON_ROWS: Array<[string, string, string]> = [
  ['Self-organising folders & 3D spatial brain', 'Built in', 'Manual'],
  ['Live AI CLI & browser chat capture', 'Built in (opt-in)', 'Manual copy'],
  ['Append-only SHA-256 chain & offline proofs', 'Built in', 'No'],
  ['Strict human vs assistant speaker separation', 'Enforced in schema', 'No'],
  ['Plain Markdown files in your own vault', 'Yes (coexists)', 'Yes'],
  ['26-tool MCP server with live window control', 'Built in', 'Community plugins'],
  ['Self-updating cited living files & review diffs', 'Built in', 'No'],
  ['Zero cloud dependency & No AI Mode', 'Default', 'Local files'],
];

const FAQ_ITEMS = [
  {
    q: 'Does any of my data leave my Mac?',
    a: 'Never by default. AddyCorpus runs strictly on 127.0.0.1 with local SQLite WAL storage, local embeddings, and No AI Mode enabled out of the box. Even optional OpenTimestamps anchoring transmits only a 32-byte SHA-256 Merkle root — zero text.',
  },
  {
    q: 'Can I keep using Obsidian alongside AddyCorpus?',
    a: 'Yes. Notes remain clean plain-text .md files with [[wikilinks]], backlinks, and daily notes inside your chosen vault folder. Agent-derived tags, folder trees, and version proofs sit alongside in SQLite without polluting your Markdown.',
  },
  {
    q: 'How do AI assistants control the AddyCorpus window?',
    a: 'AddyCorpus ships a 26-tool Model Context Protocol (MCP) server over stdio that bridges directly to the local daemon WebSocket. Copy the generated config into Claude Code, Claude Desktop, Cursor, Windsurf, Codex, Gemini CLI, or Antigravity to query your record and drive views live.',
  },
  {
    q: 'How does cryptographic verification work offline?',
    a: 'Every entry and revision appends to a SHA-256 hash chain linking previous hashes, timestamps, speaker attribution, and content. Export any entry as a .proof.json bundle and verify it offline with zero dependencies using node scripts/verify-proof.mjs.',
  },
];

const LOCAL_CMD = `git clone https://github.com/aditya-misra346/AddyCorpus.git
cd AddyCorpus
npm install && npm run build
npm start`;

export const ShowcaseLanding: React.FC<ShowcaseLandingProps> = ({
  snapshot,
  palette,
  onLaunchApp,
}) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [scrollP, setScrollP] = useState(0);
  const [pageProgress, setPageProgress] = useState(0);
  const [scrolledPastHero, setScrolledPastHero] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const [heroWords, setHeroWords] = useState(true);
  const [previewStage, setPreviewStage] = useState(1);
  const [autoPlay, setAutoPlay] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [copiedCmd, setCopiedCmd] = useState(false);

  // Scroll tracking for hero choreography, sticky nav glass, and top spectrum progress hairline
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const vh = Math.max(1, el.clientHeight);
        const maxScroll = Math.max(1, el.scrollHeight - vh);
        setScrollP(Math.max(0, Math.min(1, el.scrollTop / (vh * 1.35))));
        setPageProgress(Math.max(0, Math.min(1, el.scrollTop / maxScroll)));
        setScrolledPastHero(el.scrollTop > vh * 0.85);
      });
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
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

  // GPU-only IntersectionObserver scroll reveals + initial hash target support
  useEffect(() => {
    const root = scrollerRef.current;
    if (!root) return;
    const nodes = root.querySelectorAll('.ac-reveal');
    const io = new IntersectionObserver(
      (entries) => {
        for (const ent of entries) {
          if (ent.isIntersecting) {
            ent.target.classList.add('in-view');
            io.unobserve(ent.target);
          }
        }
      },
      { root, threshold: 0.08 }
    );
    nodes.forEach((n) => io.observe(n));

    const hash = window.location.hash.replace('#', '');
    if (hash && hash.startsWith('sc-')) {
      const target = document.getElementById(hash);
      if (target) {
        target.classList.add('in-view');
        const top = target.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop - 68;
        root.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
      }
    }
    return () => io.disconnect();
  }, []);

  const scrollToSection = (id: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    const root = scrollerRef.current;
    const target = document.getElementById(id);
    if (!root || !target) return;
    target.classList.add('in-view');
    const top = target.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop - 68;
    root.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    window.history.replaceState(null, '', `#${id}`);
  };

  const slide = LOEWI_SLIDES[slideIdx];
  const activeDemo = LIVE_DEMO_STAGES.find((s) => s.num === previewStage) ?? LIVE_DEMO_STAGES[0];

  // Dynamic folder list for the live Talk-to-it visual preview (Stages 4 & 5 mutate counts live!)
  const previewFolders =
    previewStage === 4
      ? SPECTRUM_FOLDERS.filter((f) => f.name !== 'Tide logger').map((f) =>
          f.name === 'Harbour sensor' ? { ...f, count: 55 } : f
        )
      : previewStage === 5
        ? SPECTRUM_FOLDERS.filter((f) => f.name !== 'Fantasy league')
        : SPECTRUM_FOLDERS;

  return (
    <div ref={scrollerRef} className="ac-showcase-scroll">
      {/* 1px TOP SPECTRUM SCROLL PROGRESS HAIRLINE */}
      <div className="ac-scroll-progress" style={{ transform: `scaleX(${pageProgress})` }} />

      {/* FIXED MINDCORPUS TOP NAV (seamless dark glass backdrop once scrolled past Hero) */}
      <header className={`ac-showcase-nav ${scrolledPastHero ? 'scrolled' : ''}`}>
        <a
          href="#home"
          className="ac-brand-frame"
          onClick={(e) => {
            e.preventDefault();
            scrollerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        >
          <b>Addy</b>Corpus
        </a>

        <div className="ac-showcase-links">
          <a href="#sc-pillars" className="ac-showcase-link" onClick={scrollToSection('sc-pillars')}>Features</a>
          <a href="#sc-talk" className="ac-showcase-link" onClick={scrollToSection('sc-talk')}>Talk to it</a>
          <a href="#sc-features" className="ac-showcase-link" onClick={scrollToSection('sc-features')}>Architecture</a>
          <a href="#sc-questions" className="ac-showcase-link" onClick={scrollToSection('sc-questions')}>Questions</a>
          <a href="#sc-local" className="ac-showcase-link" onClick={scrollToSection('sc-local')}>Local</a>
          <button className="ac-showcase-outline-btn" onClick={() => onLaunchApp()}>
            Open App
          </button>
        </div>
      </header>

      {/* FULL-BLEED 100SVH STICKY 24,000-STAR RADIANT CONNECTOME HERO (MindsightBrain UNTOUCHED) */}
      <section id="sc-hero" className="ac-hero-track">
        <div className="ac-hero-sticky">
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

          <div className="ac-hero-copy">
            <h1 className="ac-hero-h1">
              Your Mind,
              <br />
              Sealed
              <br />
              Locally.
            </h1>
          </div>

          {/* Quiet scroll indicator that dissolves cleanly as soon as you scroll */}
          <div className="ac-hero-scroll-cue" style={{ opacity: Math.max(0, 0.55 - scrollP * 3) }}>
            <span>SCROLL</span>
            <span className="ac-hero-scroll-line" />
          </div>

          <button
            className="ac-hero-words-dot"
            aria-pressed={heroWords}
            aria-label="Words on the brain"
            title={heroWords ? 'Hide words on the brain' : 'Show words on the brain'}
            onClick={() => setHeroWords((v) => !v)}
          />
        </div>
      </section>

      {/* EDITORIAL STORY SECTIONS */}
      <div className="ac-editorial-body">
        {/* 1. STATEMENT + 3-STEP EDITORIAL BAND */}
        <section id="sc-pillars" className="ac-ed-section ac-reveal">
          <div className="ac-ed-kicker">LOCAL-FIRST SECOND BRAIN · ON YOUR DEVICE</div>
          <h2 className="ac-ed-h2">An Obsidian you never have to organise.</h2>
          <div className="ac-spectrum-short" />

          <div className="ac-ed-grid-3">
            <div className="ac-ed-col">
              <div className="ac-mono-label">01 · CONNECT</div>
              <h3>Capture where you already think</h3>
              <p>
                Opt-in local watchers for Claude Code, Codex, Antigravity, Gemini CLI, LM Studio, Obsidian vaults, and live web chats via the Chrome extension. Every connector stays off until you enable it.
              </p>
            </div>
            <div className="ac-ed-col">
              <div className="ac-mono-label">02 · SEAL & MAP</div>
              <h3>Watch the brain grow in real time</h3>
              <p>
                Secrets are redacted before hitting disk. Every entry is append-only SHA-256 chained, embedded locally, and mapped into a living 3D brain you can morph into semantic clusters.
              </p>
            </div>
            <div className="ac-ed-col">
              <div className="ac-mono-label">03 · TALK TO IT</div>
              <h3>Let your AI drive the window</h3>
              <p>
                Bridge any assistant over the built-in 26-tool MCP server to isolate periods in the 3D brain, build 6-mode tables, draft source-cited living-note diffs, or verify résumé claims.
              </p>
            </div>
          </div>
        </section>

        {/* 2. LIVING VISUAL "TALK TO IT" INTERACTIVE STAGE (EXACT MINDCORPUS #TUTORIAL ENERGY) */}
        <section id="sc-talk" className="ac-ed-section ac-reveal">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 16 }}>
            <div>
              <div className="ac-ed-kicker">TALK TO IT · 6 LIVE MCP WORKFLOWS</div>
              <h2 className="ac-ed-h2">Your AI, wired directly to the screen.</h2>
            </div>
            <button className="ac-btn primary" style={{ padding: '10px 20px' }} onClick={() => onLaunchApp(previewStage)}>
              Launch Stage {previewStage} Live
            </button>
          </div>
          <div className="ac-spectrum-short" />

          <div className="ac-live-frame">
            {/* Left miniature MindCorpus rail */}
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
              <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid var(--hair)', fontSize: 9.5, letterSpacing: '0.09em', color: 'var(--muted)' }}>
                NO AI RUNNING NOW
              </div>
            </div>

            {/* Center Living Visual Stage — renders the ACTUAL visual for each Stage 1..6! */}
            <div className="ac-live-stage">
              {activeDemo.banner && (
                <div className="ac-live-chip">
                  <span>{activeDemo.banner}</span>
                  <span style={{ textDecoration: 'underline', fontWeight: 600 }}>Undo</span>
                </div>
              )}

              {/* STAGE 2: REAL DOT-MATRIX TABLE */}
              {previewStage === 2 ? (
                <div className="ac-mini-table-wrap">
                  <div>
                    <div className="ac-mono-label" style={{ marginBottom: 14, color: 'var(--ink)' }}>
                      TABLE · PROJECTS BY MONTH
                    </div>
                    <div className="ac-mini-table-grid">
                      <div />
                      {DOT_MATRIX_MONTHS.map((m) => (
                        <div key={m} className="ac-mono-label" style={{ fontSize: 9, textAlign: 'center' }}>{m}</div>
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
                  <div className="ac-mini-table-foot">
                    <span>242 ENTRIES · 8 FOLDERS · 12 MONTHS</span>
                    <span>DOT MATRIX · 1 OF 6 FORMS</span>
                  </div>
                </div>
              ) : previewStage === 3 ? (
                /* STAGE 3: REAL APPEND-ONLY ENTRY DIFF DRAWER OVER DIMMED BRAIN */
                <div className="ac-mini-drawer-scene">
                  <div className="ac-mini-drawer-bg" aria-hidden="true">
                    <svg viewBox="0 0 460 230" className="ac-mini-brain-svg">
                      {Array.from({ length: 160 }).map((_, idx) => {
                        const a = (idx * 2.39996) % (Math.PI * 2);
                        const r = Math.sqrt((idx + 0.5) / 160);
                        const cx = 148 + Math.cos(a) * r * 124;
                        const cy = 112 + Math.sin(a) * r * 72;
                        const col = idx % 5 === 0 ? '#2EE6D6' : idx % 3 === 0 ? '#4DA3FF' : '#9B7BFF';
                        return <circle key={idx} cx={cx} cy={cy} r={idx % 5 === 0 ? 2.2 : 1.4} fill={col} opacity={idx % 5 === 0 ? 0.9 : 0.42} />;
                      })}
                    </svg>
                  </div>
                  <div className="ac-mini-drawer-card">
                    <div className="ac-mono-label" style={{ marginBottom: 6 }}>AN ENTRY</div>
                    <div style={{ fontFamily: 'var(--display)', fontSize: 20, fontWeight: 700, letterSpacing: '-0.02em' }}>
                      Harbour sensor budget
                    </div>
                    <div className="ac-mono-label" style={{ fontSize: 10, marginTop: 4, marginBottom: 16 }}>
                      NOTE · 14 APRIL 2026 · YOUR WORDS
                    </div>
                    <div style={{ fontSize: 14, lineHeight: 1.65, padding: '14px 0', borderTop: '1px solid var(--faint)', borderBottom: '1px solid var(--faint)' }}>
                      Hardware quote for the harbour sensor waterproof enclosure, LoRa SX1262 transceiver, and solar MPPT bracket came in at{' '}
                      <span className="ac-diff-del">4,000</span>{' '}
                      <span className="ac-diff-ins">400</span> pounds for phase one fabrication.
                    </div>
                    <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div className="ac-mono-label" style={{ fontSize: 9.5 }}>HISTORY · APPEND-ONLY SHA-256</div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '7px 10px', border: '1px solid var(--ink)' }}>
                        <span><strong>Version 2</strong>, by an agent</span>
                        <span className="ac-mono-label" style={{ fontSize: 10 }}>TODAY</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '7px 10px', border: '1px solid var(--faint)', color: 'var(--muted)' }}>
                        <span>Version 1, your words</span>
                        <span className="ac-mono-label" style={{ fontSize: 10 }}>14 APR 2026</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : previewStage === 6 ? (
                /* STAGE 6: REAL LIVING NOTE REVIEW DRAWER OVER DIMMED BRAIN */
                <div className="ac-mini-drawer-scene">
                  <div className="ac-mini-drawer-bg" aria-hidden="true">
                    <svg viewBox="0 0 460 230" className="ac-mini-brain-svg">
                      {Array.from({ length: 160 }).map((_, idx) => {
                        const a = (idx * 2.39996) % (Math.PI * 2);
                        const r = Math.sqrt((idx + 0.5) / 160);
                        const cx = 148 + Math.cos(a) * r * 124;
                        const cy = 112 + Math.sin(a) * r * 72;
                        const col = idx % 4 === 0 ? '#7CFF6B' : idx % 3 === 0 ? '#4DA3FF' : '#9B7BFF';
                        return <circle key={idx} cx={cx} cy={cy} r={idx % 4 === 0 ? 2.1 : 1.4} fill={col} opacity={0.55} />;
                      })}
                    </svg>
                  </div>
                  <div className="ac-mini-drawer-card">
                    <div className="ac-mono-label" style={{ marginBottom: 4 }}>REVIEW · 12 NOTES REVIEWED</div>
                    <div style={{ fontFamily: 'var(--display)', fontSize: 19, fontWeight: 700, marginBottom: 14 }}>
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
                /* STAGES 1, 4, 5: LIVING CONSTELLATION STAGE + BORDERLESS FOLDERS & SPECTROGRAM */
                <div className="ac-mini-brain-stage">
                  <svg viewBox="0 0 460 230" className="ac-mini-brain-svg" aria-hidden="true">
                    {/* Sculpted miniature point constellation reacting to Stage 1 (Thesis violet), 4 (Cyan merge), 5 (Fantasy removed) */}
                    {Array.from({ length: 220 }).map((_, idx) => {
                      const a = (idx * 2.39996) % (Math.PI * 2);
                      const r = Math.sqrt((idx + 0.5) / 220);
                      const isCereb = idx % 8 === 7;
                      const cx = isCereb ? 142 + Math.cos(a) * r * 58 : 236 + Math.cos(a) * r * 145;
                      const cy = isCereb ? 168 + Math.sin(a) * r * 26 : 104 + Math.sin(a) * r * 78;
                      const isThesis = !isCereb && cx > 292;
                      const isHarbour = !isCereb && cx > 180 && cx <= 292 && cy < 110;
                      const isFantasy = !isCereb && cx > 230 && cy > 135;

                      let col = '#4DA3FF';
                      if (isCereb) col = '#FF6BD6';
                      else if (isThesis) col = '#9B7BFF';
                      else if (isHarbour) col = '#2EE6D6';
                      else if (cx < 175) col = '#FF9F1C';
                      else if (cy > 125) col = '#7CFF6B';

                      let op = 0.28;
                      let rad = 1.6;
                      if (previewStage === 1 && isThesis) {
                        op = 0.98;
                        rad = 2.8;
                      } else if (previewStage === 4 && isHarbour) {
                        op = 0.96;
                        rad = 2.6;
                      } else if (previewStage === 5 && isFantasy) {
                        op = 0.0;
                      } else if (previewStage === 5) {
                        op = 0.72;
                        rad = 1.9;
                      }
                      return <circle key={idx} cx={cx} cy={cy} r={rad} fill={col} opacity={op} />;
                    })}
                  </svg>

                  <div className="ac-mini-hud-row">
                    <div style={{ width: 200, fontSize: 11.5 }}>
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

                    {/* Mini Spectrogram with Spring bracket on Stage 1 */}
                    <div style={{ position: 'relative', width: 136, height: 32, display: 'flex', alignItems: 'flex-end', gap: 2 }}>
                      {Array.from({ length: 34 }).map((_, bi) => {
                        const inSpring = previewStage === 1 && bi >= 11 && bi <= 19;
                        const h = 24 + ((bi * 19 + 7) % 68);
                        return (
                          <span
                            key={bi}
                            style={{
                              flex: 1,
                              height: `${h}%`,
                              background: '#fff',
                              opacity: previewStage === 1 ? (inSpring ? 0.96 : 0.24) : 0.5,
                            }}
                          />
                        );
                      })}
                      {previewStage === 1 && (
                        <span
                          style={{
                            position: 'absolute',
                            left: '31%',
                            width: '28%',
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

            {/* Right Your AI Panel */}
            <div className="ac-live-chat">
              <div className="ac-ai-header" style={{ fontSize: 15 }}>Your AI</div>
              <div style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 13, flex: 1 }}>
                <div className="ac-msg-user" style={{ fontSize: 13.5 }}>{activeDemo.prompt}</div>
                <div className="ac-msg-chip" style={{ fontSize: 12 }}>
                  <span className="ac-chip-spectrum" />
                  <span>{activeDemo.chip}</span>
                </div>
                <div className="ac-msg-ai" style={{ fontSize: 13.5 }}>{activeDemo.reply}</div>
              </div>
              <div style={{ padding: '0 14px 14px' }}>
                <button
                  className="ac-btn"
                  style={{ width: '100%', justifyContent: 'space-between', padding: '9px 12px' }}
                  onClick={() => onLaunchApp(previewStage)}
                >
                  <span>Try this live in Workspace</span>
                  <span className="ac-mono-label">→</span>
                </button>
              </div>
            </div>

            {/* Far-right 34px Stage Rail with Play/Pause */}
            <div className="ac-stage-rail">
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
                style={{ marginTop: 8 }}
                title={autoPlay ? 'Pause walkthrough' : 'Auto-play 6 stages'}
                onClick={() => setAutoPlay((p) => !p)}
              >
                {autoPlay ? '❚❚' : '▶'}
              </button>
            </div>
          </div>
        </section>

        {/* 3. INTERACTIVE OTTO LOEWI 1921 STORY */}
        <section className="ac-ed-section ac-reveal">
          <div className="ac-ed-split">
            <div>
              <div className="ac-ed-kicker">{slide.year}</div>
              <h2 className="ac-ed-h2" style={{ maxWidth: 460 }}>{slide.title}</h2>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 28 }}>
              <p className="ac-ed-story-body">{slide.body}</p>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--faint)', paddingTop: 16 }}>
                <span className="ac-mono-label">
                  {String(slideIdx + 1).padStart(2, '0')} / {String(LOEWI_SLIDES.length).padStart(2, '0')}
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="ac-btn"
                    disabled={slideIdx === 0}
                    style={{ opacity: slideIdx === 0 ? 0.35 : 1 }}
                    onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
                  >
                    Back
                  </button>
                  <button
                    className="ac-btn primary"
                    onClick={() =>
                      slideIdx < LOEWI_SLIDES.length - 1 ? setSlideIdx((i) => i + 1) : onLaunchApp()
                    }
                  >
                    {slideIdx < LOEWI_SLIDES.length - 1 ? 'Next' : 'Open Workspace'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4. SWISS 2-COLUMN ARCHITECTURE */}
        <section id="sc-features" className="ac-ed-section ac-reveal">
          <div className="ac-ed-kicker">ARCHITECTURE</div>
          <h2 className="ac-ed-h2">Built for permanent personal ownership.</h2>
          <div className="ac-spectrum-short" />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 48, marginTop: 36 }}>
            {FEATURE_BLOCKS.map((blk) => (
              <div key={blk.kicker} className="ac-ed-feature-row">
                <div>
                  <div className="ac-mono-label">{blk.kicker}</div>
                  <h3 style={{ margin: '10px 0 0', fontFamily: 'var(--display)', fontSize: 25, fontWeight: 700, letterSpacing: '-0.025em' }}>
                    {blk.title}
                  </h3>
                </div>
                <div className="ac-grid-2">
                  {blk.items.map((it) => (
                    <div key={it.head}>
                      <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>{it.head}</div>
                      <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.62, color: 'var(--muted)' }}>
                        {it.copy}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* AddyCorpus vs Obsidian Architectural Comparison Table */}
          <div style={{ marginTop: 72 }}>
            <div className="ac-mono-label" style={{ marginBottom: 16 }}>DESIGNED TO RUN SIDE BY SIDE</div>
            <table className="ac-compare-table">
              <thead>
                <tr>
                  <th>CAPABILITY</th>
                  <th>ADDYCORPUS</th>
                  <th>OBSIDIAN</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON_ROWS.map(([cap, ac, obs]) => (
                  <tr key={cap}>
                    <td>{cap}</td>
                    <td style={{ color: 'var(--ink)', fontWeight: 600 }}>{ac}</td>
                    <td style={{ color: 'var(--muted)' }}>{obs}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 5. QUESTIONS (EXPANDABLE MINDCORPUS ACCORDION) */}
        <section id="sc-questions" className="ac-ed-section ac-reveal">
          <div className="ac-ed-kicker">QUESTIONS</div>
          <h2 className="ac-ed-h2">Straight answers.</h2>
          <div className="ac-spectrum-short" />

          <div style={{ marginTop: 28 }}>
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="ac-faq-row">
                  <button
                    className="ac-faq-trigger"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                  >
                    <span>{item.q}</span>
                    <span className="ac-mono-label" style={{ fontSize: 16, color: 'var(--ink)' }}>
                      {isOpen ? '−' : '+'}
                    </span>
                  </button>
                  {isOpen && <p className="ac-faq-body">{item.a}</p>}
                </div>
              );
            })}
          </div>
        </section>

        {/* 6. RUN LOCALLY ON DEVICE */}
        <section id="sc-local" className="ac-ed-section ac-reveal">
          <div className="ac-ed-split">
            <div>
              <div className="ac-ed-kicker">ON YOUR MAC</div>
              <h2 className="ac-ed-h2">Run the full local daemon & MCP server.</h2>
              <p className="ac-page-sub">
                Clone on macOS to unlock Node 22 SQLite WAL storage, live AI CLI watchers, Obsidian vault sync, Chrome extension capture, and the 26-tool MCP server.
              </p>
              <div style={{ marginTop: 28, display: 'flex', gap: 10 }}>
                <button className="ac-btn primary" style={{ padding: '11px 22px' }} onClick={() => onLaunchApp()}>
                  Launch Workspace
                </button>
                <a
                  className="ac-btn"
                  style={{ padding: '11px 18px', textDecoration: 'none' }}
                  href="https://github.com/aditya-misra346/AddyCorpus"
                  target="_blank"
                  rel="noreferrer"
                >
                  GitHub Repository
                </a>
              </div>
            </div>

            <div className="ac-ed-code-wrap">
              <div className="ac-ed-code-head">
                <span className="ac-mono-label" style={{ fontSize: 10 }}>MACOS · NODE 22 · ZERO CLOUD</span>
                <button
                  className="ac-btn"
                  style={{ padding: '3px 9px', fontSize: 11 }}
                  onClick={() => {
                    void navigator.clipboard.writeText(LOCAL_CMD);
                    setCopiedCmd(true);
                    setTimeout(() => setCopiedCmd(false), 1800);
                  }}
                >
                  {copiedCmd ? 'Copied' : 'Copy'}
                </button>
              </div>
              <pre className="ac-ed-code">{LOCAL_CMD}</pre>
            </div>
          </div>
        </section>

        <footer className="ac-ed-footer">
          <div className="ac-showcase-brand">
            <b>Addy</b>Corpus
          </div>
          <div style={{ display: 'flex', gap: 24, alignItems: 'center', fontSize: 13 }}>
            <button className="ac-ai-banner-undo" style={{ textDecoration: 'none', fontWeight: 400 }} onClick={() => onLaunchApp()}>
              Open Workspace
            </button>
            <a
              href="https://github.com/aditya-misra346/AddyCorpus"
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--muted)', textDecoration: 'none' }}
            >
              GitHub
            </a>
          </div>
        </footer>
      </div>
    </div>
  );
};
