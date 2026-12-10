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

export const ShowcaseLanding: React.FC<ShowcaseLandingProps> = ({
  snapshot,
  palette,
  theme,
  phaseBadge,
  onCyclePhase,
  onLaunchApp,
}) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [scrollP, setScrollP] = useState(0);
  const [slideIdx, setSlideIdx] = useState(0);

  const isLightMode = theme === 'phase2_paper';

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const vh = Math.max(1, el.clientHeight);
        setScrollP(Math.max(0, Math.min(1, el.scrollTop / (vh * 1.4))));
      });
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  const slide = LOEWI_SLIDES[slideIdx];

  return (
    <div ref={scrollerRef} className="ac-showcase-scroll">
      {/* FIXED MINDCORPUS TOP NAV */}
      <header className="ac-showcase-nav">
        <a
          href="#home"
          className="ac-showcase-brand"
          onClick={(e) => {
            e.preventDefault();
            scrollerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        >
          <b>Addy</b>Corpus
        </a>

        <div className="ac-showcase-links">
          <a href="#sc-pillars" className="ac-showcase-link">Overview</a>
          <a href="#sc-features" className="ac-showcase-link">Features</a>
          <a href="#sc-local" className="ac-showcase-link">Local Run</a>
          <button className="ac-showcase-outline-btn" onClick={() => onLaunchApp()}>
            Open App
          </button>
          <button
            className="ac-showcase-phase-btn"
            title="Switch Phase 1 (Black) / Phase 2 (Paper) / Phase 3 (CRT)"
            onClick={onCyclePhase}
          >
            {phaseBadge}
          </button>
        </div>
      </header>

      {/* FULL-BLEED 100SVH STICKY KINETIC 3D BRAIN HERO */}
      <section className="ac-hero-track">
        <div className="ac-hero-sticky">
          <div className="ac-hero-canvas">
            <MindsightBrain
              mode="hero"
              scrollProgress={scrollP}
              snapshot={snapshot}
              palette={palette}
              lightMode={isLightMode}
              morph={0}
              wordsOnBrain={false}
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
            <p className="ac-hero-lead">
              A local-first second brain that builds itself from your AI chats and notes — rendered in 3D, chained with SHA-256, and driven by your AI over MCP.
            </p>
            <div className="ac-hero-actions">
              <button className="ac-btn primary" style={{ padding: '11px 22px', fontSize: 14 }} onClick={() => onLaunchApp()}>
                Open Workspace
              </button>
              <button className="ac-btn" style={{ padding: '11px 18px', fontSize: 14 }} onClick={() => onLaunchApp(1)}>
                Try Live Stage 1
              </button>
            </div>
          </div>

          <div className="ac-hero-meta">
            <span>100% ON-DEVICE · ZERO CLOUD · OPEN SOURCE</span>
          </div>
        </div>
      </section>

      {/* EDITORIAL STORY SECTIONS */}
      <div className="ac-editorial-body">
        {/* 3-Step Architecture Band */}
        <section id="sc-pillars" className="ac-ed-section">
          <div className="ac-ed-kicker">PHASE 1 · LOCAL-FIRST SECOND BRAIN</div>
          <h2 className="ac-ed-h2">An Obsidian you never have to organise.</h2>
          <div className="ac-spectrum-short" />

          <div className="ac-ed-grid-3">
            <div className="ac-ed-col">
              <div className="ac-mono-label">01 · CONNECT</div>
              <h3>Capture where you already think</h3>
              <p>
                Toggle local watchers for Claude Code, Codex, Antigravity, Gemini CLI, LM Studio, Obsidian vaults, or web chats via the Chrome extension. Every source starts off until you enable it.
              </p>
            </div>
            <div className="ac-ed-col">
              <div className="ac-mono-label">02 · SEAL & MAP</div>
              <h3>Watch the brain grow in real time</h3>
              <p>
                Secrets are redacted before persistence. Entries are append-only SHA-256 chained, embedded locally, and mapped onto an anatomical 3D brain you can morph into semantic clusters.
              </p>
            </div>
            <div className="ac-ed-col">
              <div className="ac-mono-label">03 · TALK TO IT</div>
              <h3>Let your AI drive the window</h3>
              <p>
                Connect any assistant through the built-in 26-tool MCP server to isolate periods in the 3D brain, build 6-mode tables, propose cited living-note diffs, or verify résumé claims.
              </p>
            </div>
          </div>
        </section>

        {/* Interactive Otto Loewi 1921 Story */}
        <section className="ac-ed-section">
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

        {/* Swiss 2-Column Feature Architecture */}
        <section id="sc-features" className="ac-ed-section">
          <div className="ac-ed-kicker">ARCHITECTURE</div>
          <h2 className="ac-ed-h2">Built for permanent personal ownership.</h2>
          <div className="ac-spectrum-short" />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 48, marginTop: 32 }}>
            {FEATURE_BLOCKS.map((blk) => (
              <div key={blk.kicker} className="ac-ed-feature-row">
                <div>
                  <div className="ac-mono-label">{blk.kicker}</div>
                  <h3 style={{ margin: '10px 0 0', fontSize: 24, fontWeight: 700, letterSpacing: '-0.025em' }}>
                    {blk.title}
                  </h3>
                </div>
                <div className="ac-grid-2">
                  {blk.items.map((it) => (
                    <div key={it.head}>
                      <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>{it.head}</div>
                      <p style={{ margin: 0, fontSize: 14.5, lineHeight: 1.6, color: 'var(--muted)' }}>
                        {it.copy}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Run Locally On Device */}
        <section id="sc-local" className="ac-ed-section">
          <div className="ac-ed-split">
            <div>
              <div className="ac-ed-kicker">ON YOUR MAC</div>
              <h2 className="ac-ed-h2">Run the full local daemon & MCP server.</h2>
              <p className="ac-page-sub">
                This web deployment runs a full browser-local engine. Clone the repo on macOS to unlock Node 22 SQLite WAL storage, live AI CLI watchers, Obsidian vault sync, Chrome extension capture, and the 26-tool MCP server.
              </p>
              <div style={{ marginTop: 24, display: 'flex', gap: 10 }}>
                <button className="ac-btn primary" style={{ padding: '10px 20px' }} onClick={() => onLaunchApp()}>
                  Launch Interactive Workspace
                </button>
                <a
                  className="ac-btn"
                  style={{ padding: '10px 18px', textDecoration: 'none' }}
                  href="https://github.com/aditya-misra346/AddyCorpus"
                  target="_blank"
                  rel="noreferrer"
                >
                  GitHub Repository
                </a>
              </div>
            </div>
            <pre className="ac-ed-code">
{`git clone https://github.com/aditya-misra346/AddyCorpus.git
cd AddyCorpus
npm install && npm run build
npm start
# Local daemon & UI -> http://127.0.0.1:4190`}
            </pre>
          </div>
        </section>

        <footer className="ac-ed-footer">
          <div className="ac-showcase-brand">
            <b>Addy</b>Corpus
          </div>
          <div style={{ display: 'flex', gap: 20, alignItems: 'center', fontSize: 13 }}>
            <button className="ac-ai-banner-undo" style={{ textDecoration: 'none', fontWeight: 400 }} onClick={() => onLaunchApp()}>
              Workspace
            </button>
            <button className="ac-ai-banner-undo" style={{ textDecoration: 'none', fontWeight: 400 }} onClick={onCyclePhase}>
              Theme: {phaseBadge}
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
