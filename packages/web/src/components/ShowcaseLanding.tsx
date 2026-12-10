import React, { useEffect, useRef, useState } from 'react';
import { BrandConstellation } from './BrandConstellation';
import { MindsightBrain } from './MindsightBrain';
import { LivingWavesCanvas, MiniAnatomicalBrainCanvas } from './ShowcaseVisuals';
import type { DataPaletteId } from '../lib/palettes';
import type { BrainSnapshot } from '../lib/types';

interface ShowcaseLandingProps {
  snapshot: BrainSnapshot | null;
  palette: DataPaletteId;
  onLaunchApp: (stage?: number) => void;
}

const LOEWI_SLIDES = [
  {
    year: 'GRAZ · 1921',
    title: 'An idea came to Otto Loewi at three in the morning.',
    body: 'He wrote it on a slip of paper and went back to sleep. In the morning he could not read his own handwriting. The next night the dream returned — he went straight to the laboratory and proved chemical neurotransmission, winning the 1936 Nobel Prize.',
  },
  {
    year: 'THE GAP',
    title: 'Most of your best thinking dissolves between windows.',
    body: 'Every day your real work splits across Claude Code, Codex, Antigravity, Gemini CLI, Obsidian, web chats, and scattered voice notes. None of those tools remember what you decided in the others three months ago.',
  },
  {
    year: 'CAPTURE · LOCAL ONLY',
    title: 'AddyCorpus gathers everything on your Mac automatically.',
    body: 'Opt-in local watchers index your AI coding sessions, web chats, markdown vaults, and notes into a single SQLite database in ~/.addycorpus. Every connector starts off until you switch it on.',
  },
  {
    year: 'CRYPTOGRAPHIC PROOF',
    title: 'Append-only, SHA-256 hash-chained, verifiable offline forever.',
    body: 'Every entry links to the previous entry hash, seals into a Merkle root, and can be verified years later with a standalone zero-dependency script — proving what you thought and when, with zero cloud required.',
  },
  {
    year: 'TALK TO IT',
    title: 'Your AI drives the whole workspace over MCP.',
    body: 'Ask any assistant to isolate last spring in the 3D brain, build a table of projects by month, draft a source-cited note edit, merge overlapping folders with instant Undo, or audit a résumé claim against your record.',
  },
];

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
    banner: 'Version 2 saved (append-only)',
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

const FEATURE_BLOCKS = [
  {
    kicker: '01 · CAPTURE & PRIVACY',
    title: 'One local vault. Zero cloud.',
    items: [
      { head: 'Opt-in local watchers', copy: 'Claude Code, Codex, Antigravity, Gemini CLI, LM Studio, Obsidian vaults, ChatGPT & Claude exports, and Chrome extension.' },
      { head: 'Pre-disk secret redaction', copy: 'API keys, tokens, JWTs, and private keys are automatically scrubbed before touching SQLite.' },
      { head: 'Third-party health holdback', copy: 'Sensitive entries mentioning someone else’s medical details are quarantined for review before entering your record.' },
      { head: 'Private Vault AES-256-GCM', copy: 'Lock sensitive thoughts behind a passcode-derived PBKDF2 + AES-256-GCM vault with separate search access.' },
    ],
  },
  {
    kicker: '02 · SPATIAL INTELLIGENCE',
    title: 'Brain, Clusters, Tables & Waves.',
    items: [
      { head: '24,000-star radiant connectome', copy: 'Custom WebGL point-cloud brain with smooth 0→100% morph into semantic clusters, lobe filtering, and period scrubbing.' },
      { head: '6-mode Tables & Waves', copy: 'Switch seamlessly across Dot Matrix, Stacked Bars, Streamgraph, Heatmap, Matrix, and Line Charts plus monthly Waves.' },
      { head: 'Living notes & inline diffs', copy: 'Every edit appends a new attributed version. Review AI-proposed source-cited note updates diff by diff.' },
      { head: 'Encrypted AddySpaces', copy: 'Bundle any folder or topic into a password-encrypted portable archive (.addyspace.json) to share locally.' },
    ],
  },
  {
    kicker: '03 · VERIFIABLE PROVENANCE',
    title: 'Cryptographic truth, offline forever.',
    items: [
      { head: 'SHA-256 hash chain', copy: 'Every entry links to the previous hash in SQLite WAL mode. Any post-hoc tampering immediately breaks verification.' },
      { head: 'Merkle roots & OpenTimestamps', copy: 'Generate compact Merkle inclusion proofs and anchor digests without revealing a single word of private prose.' },
      { head: 'Résumé & claim verification', copy: 'Audit any career bullet or project date against your timestamped record to classify Supported, Partial, or Unverified.' },
      { head: '26-tool MCP server', copy: 'Standard stdio Model Context Protocol server lets Claude, Codex, Antigravity, or local LLMs drive your entire UI live.' },
    ],
  },
];

const COMPARISON_ROWS: Array<[string, string, string]> = [
  ['Vault location', '100% local SQLite in ~/.addycorpus', '100% local Markdown folder'],
  ['Automatic capture', 'Claude Code, Codex, Antigravity, Gemini, web chats', 'Manual note creation'],
  ['Organisation', 'Automatic local clustering + AI-driven folder merges', 'Manual folders, tags, and links'],
  ['Spatial view', '24,000-star 3D connectome + cluster morph', '2D force-directed link graph'],
  ['Cryptographic proofs', 'Append-only SHA-256 chain, Merkle & offline verifier', 'Not built in'],
  ['Pre-disk redaction', 'Automatic secret scrubbing & health holdback', 'Not built in'],
  ['AI window control', '26-tool MCP server driving Brain, Tables, Diffs & Undo', 'Community plugins'],
  ['Coexistence', 'Indexes your existing Obsidian vault read-only', 'Stays your Markdown editor'],
];

const QUESTIONS_LIST = [
  {
    q: 'Does AddyCorpus ever send my data to a cloud server?',
    short: 'Never. Everything runs on your machine — SQLite WAL storage, embeddings, secret redaction, hash chaining, and the 3D WebGL renderer.',
    more: 'In the local macOS app, the daemon binds exclusively to 127.0.0.1:4190 and writes only to ~/.addycorpus. When you visit this web preview on Vercel, it runs a self-contained browser engine on a synthetic demo corpus with zero external API calls.',
  },
  {
    q: 'How is an entry proven without trusting AddyCorpus?',
    short: 'Every entry is hashed with SHA-256 over its payload and the previous entry’s hash, sealed into a Merkle root, and verifiable with a standalone offline script.',
    more: 'Run `node scripts/verify-proof.mjs <proof.json>` on any machine years from now — zero npm dependencies, zero servers. Even if AddyCorpus ceased to exist, your cryptographic timestamp proof remains independently verifiable.',
  },
  {
    q: 'What happens if an AI assistant edits one of my notes?',
    short: 'Your original words are never overwritten. Every edit appends an attributed version with a word-level diff and instant Undo.',
    more: 'The entry drawer shows Version 1 (your words) alongside Version 2 (by an agent), with red strikethroughs and blue insertions. Structural actions like merging folders or marking entries "Not mine" push directly onto the reversible undo stack.',
  },
  {
    q: 'Can I keep using Obsidian alongside AddyCorpus?',
    short: 'Yes. Point the Obsidian watcher at your vault directory and AddyCorpus indexes it read-only alongside your AI coding chats and web conversations.',
    more: 'AddyCorpus never modifies your Obsidian Markdown files. It bridges the gap between the notes you intentionally filed and the hundreds of engineering decisions buried inside terminal and browser AI sessions.',
  },
  {
    q: 'How do Claude Code, Codex, or Antigravity talk to my brain?',
    short: 'Via the built-in 26-tool stdio Model Context Protocol (MCP) server included in the repository.',
    more: 'Add the single JSON block from More → MCP Server to your assistant config. Once connected, your AI can search hybrid lexical+vector memory, isolate periods in the 3D brain, open 6-mode tables, propose diffs, and audit résumé claims.',
  },
];

const MCP_TOOL_SPECIMENS = [
  {
    name: 'ui_show_brain',
    desc: 'Isolate a folder and date range directly inside the live 3D connectome window.',
    call: '{ "folderId": "thesis", "startMonth": "2026-03", "endMonth": "2026-05" }',
    result: '{ "ok": true, "litEntries": 240, "periodLocked": "Mar–May 2026" }',
  },
  {
    name: 'ui_show_table',
    desc: 'Render any cross-tabulation across 6 visual forms with instant Undo chip.',
    call: '{ "xAxis": "month", "yAxis": "folder", "chartMode": "dot_matrix" }',
    result: '{ "ok": true, "rows": 8, "cols": 12, "undoActionId": "act_91c2" }',
  },
  {
    name: 'entry_propose_edit',
    desc: 'Append an attributed Version 2 revision with SHA-256 chain link and inline diff.',
    call: '{ "entryId": "ent_harbour_04", "replace": ["4,000", "400"], "author": "agent" }',
    result: '{ "ok": true, "version": 2, "sha256": "9f84a2c1...71e4" }',
  },
  {
    name: 'resume_verify_claims',
    desc: 'Cross-check résumé claims against timestamped entries for grounded verification.',
    call: '{ "claims": ["Built LoRa SX1262 harbour telemetry array in Q2 2026"] }',
    result: '{ "verdict": "supported", "matchingEntries": 14, "earliest": "2026-02-19" }',
  },
];

const LOCAL_CMD = `# Clone and launch your local AddyCorpus daemon on macOS
git clone https://github.com/aditya-misra346/AddyCorpus.git
cd AddyCorpus && npm install && npm run build
npm start            # UI + Daemon on http://127.0.0.1:4190
npm run mcp          # 26-tool stdio MCP server for Claude / Codex / Antigravity`;

type InstrumentTab = 'waves' | 'proofs' | 'privacy' | 'mcp';

export const ShowcaseLanding: React.FC<ShowcaseLandingProps> = ({
  snapshot,
  palette,
  onLaunchApp,
}) => {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef<HTMLDivElement | null>(null);
  const [scrollP, setScrollP] = useState(0);
  const [scrolledPastHero, setScrolledPastHero] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const [heroWords, setHeroWords] = useState(true);
  const [previewStage, setPreviewStage] = useState(1);
  const [autoPlay, setAutoPlay] = useState(false);
  const [instrumentTab, setInstrumentTab] = useState<InstrumentTab>('waves');
  const [selectedTool, setSelectedTool] = useState(0);
  const [expandedQ, setExpandedQ] = useState<Record<number, boolean>>({});
  const [copiedCmd, setCopiedCmd] = useState(false);

  // Zero-rerender GPU scroll-progress bar + hero-bounded scrollP tracking
  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    let raf = 0;
    let lastScrollP = -1;
    let lastSettled = false;

    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const vh = Math.max(1, el.clientHeight);
        const maxScroll = Math.max(1, el.scrollHeight - vh);
        const progress = Math.max(0, Math.min(1, el.scrollTop / maxScroll));

        if (progressRef.current) {
          progressRef.current.style.transform = `scaleX(${progress})`;
        }

        const nextScrollP = Math.max(0, Math.min(1, el.scrollTop / (vh * 1.35)));
        if (Math.abs(nextScrollP - lastScrollP) > 0.002) {
          lastScrollP = nextScrollP;
          setScrollP(nextScrollP);
        }

        const nextSettled = el.scrollTop > vh * 0.72;
        if (nextSettled !== lastSettled) {
          lastSettled = nextSettled;
          setScrolledPastHero(nextSettled);
        }
      });
    };
    onScroll();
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
  const activeTool = MCP_TOOL_SPECIMENS[selectedTool];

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
      {/* 1.5px GPU-COMPOSITED TOP SPECTRUM SCROLL PROGRESS HAIRLINE */}
      <div ref={progressRef} className="ac-scroll-progress" style={{ transform: 'scaleX(0)' }} aria-hidden="true" />

      {/* FIXED MINDCORPUS TOP NAV WITH INTERACTIVE PARTICLE CONSTELLATION WORDMARK */}
      <header className={`ac-showcase-nav ${scrolledPastHero ? 'scrolled' : ''}`}>
        <BrandConstellation
          settled={scrolledPastHero}
          onClick={(e) => {
            e.preventDefault();
            scrollerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
            window.history.replaceState(null, '', '#home');
          }}
        />

        <nav className="ac-showcase-links" aria-label="Primary">
          <a href="#sc-pillars" className="ac-showcase-link" onClick={scrollToSection('sc-pillars')}>Features</a>
          <a href="#sc-talk" className="ac-showcase-link" onClick={scrollToSection('sc-talk')}>Talk to it</a>
          <a href="#sc-instruments" className="ac-showcase-link" onClick={scrollToSection('sc-instruments')}>Instruments</a>
          <a href="#sc-features" className="ac-showcase-link" onClick={scrollToSection('sc-features')}>Architecture</a>
          <a href="#sc-questions" className="ac-showcase-link" onClick={scrollToSection('sc-questions')}>Questions</a>
          <a href="#sc-local" className="ac-showcase-link" onClick={scrollToSection('sc-local')}>Local</a>
          <button className="ac-showcase-outline-btn" onClick={() => onLaunchApp()}>
            Open App
          </button>
        </nav>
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

          {/* MindCorpus signature whisper-thin 1px vertical breathing hairline tick (no template text) */}
          <div
            className="ac-hero-tick"
            aria-hidden="true"
            style={{ opacity: Math.max(0, 0.72 - scrollP * 3.5) }}
          />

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
        {/* 1. STATEMENT + 3-STEP ARCHITECTURAL PIPELINE */}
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
              <div className="ac-ed-col-meta">8 OPT-IN WATCHERS · READ-ONLY</div>
            </div>
            <div className="ac-ed-col">
              <div className="ac-mono-label">02 · SEAL & MAP</div>
              <h3>Watch the brain grow in real time</h3>
              <p>
                Secrets are redacted before hitting disk. Every entry is append-only SHA-256 chained, embedded locally, and mapped into a living 3D brain you can morph into semantic clusters.
              </p>
              <div className="ac-ed-col-meta">SHA-256 CHAIN · AES-256-GCM VAULT</div>
            </div>
            <div className="ac-ed-col">
              <div className="ac-mono-label">03 · TALK TO IT</div>
              <h3>Let your AI drive the window</h3>
              <p>
                Bridge any assistant over the built-in 26-tool MCP server to isolate periods in the 3D brain, build 6-mode tables, draft source-cited living-note diffs, or verify résumé claims.
              </p>
              <div className="ac-ed-col-meta">26 MCP TOOLS · REVERSIBLE UNDO</div>
            </div>
          </div>
        </section>

        {/* 2. AUTHENTIC MINDCORPUS SPLIT-MONOLITH "TALK TO IT" 6-STAGE INTERACTIVE DEMONSTRATION */}
        <section id="sc-talk" className="ac-ed-section ac-reveal">
          <div className="ac-section-head-row">
            <div>
              <div className="ac-ed-kicker">TALK TO IT · 6 LIVE MCP WORKFLOWS</div>
              <h2 className="ac-ed-h2">Your AI, wired directly to the screen.</h2>
            </div>
            <button className="ac-showcase-outline-btn" style={{ padding: '9px 18px' }} onClick={() => onLaunchApp(previewStage)}>
              Launch Stage {previewStage} Live
            </button>
          </div>
          <div className="ac-spectrum-short" />

          {/* Exact mindcorpus.org/#tutorial split-monolith composition: App Window | 20px gap | Your AI | Stage Rail */}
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
                <div style={{ marginTop: 'auto', paddingTop: 12, borderTop: '1px solid var(--faint)', fontSize: 9.5, letterSpacing: '0.09em', color: 'var(--muted)' }}>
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
                  <div className="ac-mini-drawer-scene">
                    <div className="ac-mini-drawer-bg">
                      <MiniAnatomicalBrainCanvas stage={3} dimmed />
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
                  <div className="ac-mini-drawer-scene">
                    <div className="ac-mini-drawer-bg">
                      <MiniAnatomicalBrainCanvas stage={6} dimmed />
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
                  /* STAGES 1, 4, 5: 2,100-POINT SCULPTED ANATOMICAL BRAIN CANVAS + BORDERLESS HUD */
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

                      {/* Mini Spectrogram with Spring bracket on Stage 1 */}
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

            {/* MONOLITH 2: YOUR AI PANEL (SEPARATED BY 20px PURE-BLACK GALLERY GAP) */}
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
              {/* Authentic MindCorpus rounded composer pill with blinking caret & mic icon */}
              <div style={{ padding: '0 16px 16px' }}>
                <button
                  type="button"
                  className="ac-mc-composer-pill"
                  onClick={() => onLaunchApp(previewStage)}
                  title="Open live interactive Your AI panel in Workspace"
                >
                  <span className="ac-mc-caret" />
                  <span className="ac-mc-composer-hint">Try live in Workspace</span>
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

            {/* FAR-RIGHT 34px STAGE RAIL (QUIET NUMBERS + RED-OUTLINED PLAY BUTTON) */}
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

          <div className="ac-mc-demo-caption">
            <span>This is a demonstration on an invented record.</span>
            <span className="ac-mono-label">STAGE 0{previewStage} / 06 · {activeDemo.label.toUpperCase()}</span>
          </div>
        </section>

        {/* 3. INTERACTIVE SCIENTIFIC INSTRUMENTS GALLERY (WAVES · PROOFS · PRIVACY · MCP) */}
        <section id="sc-instruments" className="ac-ed-section ac-reveal">
          <div className="ac-ed-kicker">INSTRUMENTS · LIVE ON-DEVICE TELEMETRY</div>
          <h2 className="ac-ed-h2">Built like a scientific instrument, not a note app.</h2>
          <div className="ac-spectrum-short" />

          <div className="ac-inst-tabs" role="tablist">
            {(
              [
                ['waves', '01 · KNOWLEDGE WAVES'],
                ['proofs', '02 · SHA-256 PROOF CHAIN'],
                ['privacy', '03 · PRE-DISK REDACTION'],
                ['mcp', '04 · 26-TOOL MCP SERVER'],
              ] as Array<[InstrumentTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                role="tab"
                aria-selected={instrumentTab === id}
                className={`ac-inst-tab ${instrumentTab === id ? 'active' : ''}`}
                onClick={() => setInstrumentTab(id)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="ac-inst-panel">
            {instrumentTab === 'waves' && <LivingWavesCanvas />}

            {instrumentTab === 'proofs' && (
              <div className="ac-inst-proofs">
                <div className="ac-mono-label" style={{ color: 'var(--ink)', marginBottom: 16 }}>
                  APPEND-ONLY HASH CHAIN · ZERO-DEPENDENCY OFFLINE VERIFICATION
                </div>
                <div className="ac-proof-chain-grid">
                  {[
                    { seq: '#240', title: 'LoRa SX1262 thermal drift test', prev: '4c9e...b102', hash: '8a1f...d390', ts: '2026-04-12 03:14 UTC' },
                    { seq: '#241', title: 'Harbour sensor budget (v1 sealed)', prev: '8a1f...d390', hash: '3e7b...9c41', ts: '2026-04-14 09:42 UTC' },
                    { seq: '#242', title: 'Harbour sensor budget (v2 agent diff)', prev: '3e7b...9c41', hash: '9f84...71e4', ts: '2026-04-14 09:45 UTC' },
                  ].map((blk) => (
                    <div key={blk.seq} className="ac-proof-block">
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                        <span className="ac-mono-label" style={{ color: 'var(--ink)' }}>ENTRY {blk.seq}</span>
                        <span className="ac-pill green">VERIFIED</span>
                      </div>
                      <div style={{ fontSize: 14.5, fontWeight: 600, marginBottom: 12 }}>{blk.title}</div>
                      <div className="ac-proof-kv">
                        <span>PREV</span><code>{blk.prev}</code>
                      </div>
                      <div className="ac-proof-kv">
                        <span>SHA-256</span><code style={{ color: '#2EE6D6' }}>{blk.hash}</code>
                      </div>
                      <div className="ac-proof-kv">
                        <span>SEALED</span><code>{blk.ts}</code>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="ac-inst-foot">
                  <span>MERKLE ROOT · 0x7c14e9a20b5d...88f1 · OPENTIMESTAMPS READY</span>
                  <code>node scripts/verify-proof.mjs proof.json → VALID</code>
                </div>
              </div>
            )}

            {instrumentTab === 'privacy' && (
              <div className="ac-inst-privacy">
                <div className="ac-mono-label" style={{ color: 'var(--ink)', marginBottom: 16 }}>
                  PRE-INGESTION SCRUBBER · RUNS IN MEMORY BEFORE SQLITE WRITE
                </div>
                <div className="ac-privacy-compare">
                  <div className="ac-privacy-pane">
                    <div className="ac-mono-label" style={{ marginBottom: 10 }}>RAW CAPTURE STREAM (NEVER WRITTEN TO DISK)</div>
                    <pre className="ac-privacy-code">
{`export OPENAI_API_KEY="sk-proj-9K4x...mQ82L"
Authorization: Bearer eyJhbGciOiJIUzI1NiIs...
-----BEGIN OPENSSH PRIVATE KEY-----
Note: Sister's blood panel results came back...`}
                    </pre>
                  </div>
                  <div className="ac-privacy-pane">
                    <div className="ac-mono-label" style={{ marginBottom: 10, color: '#7CFF6B' }}>SEALED RECORD IN ~/.ADDYCORPUS</div>
                    <pre className="ac-privacy-code">
{`export OPENAI_API_KEY="`}<span className="ac-diff-ins">[REDACTED_OPENAI_KEY]</span>{`"
Authorization: Bearer `}<span className="ac-diff-ins">[REDACTED_JWT]</span>{`
`}<span className="ac-diff-ins">[REDACTED_PRIVATE_KEY]</span>{`
`}<span className="ac-diff-del">HELD BACK · THIRD-PARTY HEALTH RULE</span>
                    </pre>
                  </div>
                </div>
              </div>
            )}

            {instrumentTab === 'mcp' && (
              <div className="ac-inst-mcp">
                <div className="ac-mcp-list">
                  {MCP_TOOL_SPECIMENS.map((t, i) => (
                    <button
                      key={t.name}
                      className={`ac-mcp-item ${selectedTool === i ? 'active' : ''}`}
                      onClick={() => setSelectedTool(i)}
                    >
                      <span className="ac-mono-label" style={{ color: selectedTool === i ? 'var(--ink)' : 'var(--muted)' }}>
                        {t.name}
                      </span>
                      <span style={{ fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.45 }}>{t.desc}</span>
                    </button>
                  ))}
                </div>
                <div className="ac-mcp-inspector">
                  <div className="ac-mono-label" style={{ marginBottom: 8 }}>STDIO JSON-RPC · REQUEST</div>
                  <pre className="ac-privacy-code" style={{ marginBottom: 16 }}>
{`tools/call → ${activeTool.name}
${activeTool.call}`}
                  </pre>
                  <div className="ac-mono-label" style={{ marginBottom: 8, color: '#2EE6D6' }}>LIVE DAEMON RESPONSE</div>
                  <pre className="ac-privacy-code">{activeTool.result}</pre>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 4. INTERACTIVE OTTO LOEWI 1921 STORY */}
        <section className="ac-ed-section ac-reveal">
          <div className="ac-ed-split">
            <div>
              <div className="ac-ed-kicker">{slide.year}</div>
              <div className="ac-loewi-index">0{slideIdx + 1}</div>
              <h2 className="ac-ed-h2" style={{ maxWidth: 460 }}>{slide.title}</h2>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 28 }}>
              <p className="ac-ed-story-body">{slide.body}</p>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderTop: '1px solid var(--faint)', paddingTop: 18 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {LOEWI_SLIDES.map((s, idx) => (
                    <button
                      key={s.year}
                      aria-label={`Slide ${idx + 1}`}
                      className={`ac-loewi-pip ${idx === slideIdx ? 'active' : ''}`}
                      onClick={() => setSlideIdx(idx)}
                    />
                  ))}
                </div>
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

        {/* 5. SWISS 2-COLUMN ARCHITECTURE + OBSIDIAN MATRIX */}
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

        {/* 6. AUTHENTIC MINDCORPUS QUESTIONS LAYOUT (DIRECT VISIBLE ANSWER + "+ READ MORE") */}
        <section id="sc-questions" className="ac-ed-section ac-reveal">
          <div className="ac-ed-kicker">QUESTIONS</div>
          <h2 className="ac-ed-h2">Straight answers.</h2>
          <p className="ac-page-sub" style={{ marginBottom: 18 }}>
            Plain statements about how AddyCorpus captures, seals, and stores your record locally.
          </p>
          <div className="ac-spectrum-short" />

          <div style={{ marginTop: 36 }}>
            {QUESTIONS_LIST.map((item, idx) => {
              const isMore = Boolean(expandedQ[idx]);
              return (
                <article key={item.q} className="ac-q-item">
                  <h3 className="ac-q-title">{item.q}</h3>
                  <p className="ac-q-short">{item.short}</p>
                  <div className="ac-q-more-row">
                    <button
                      type="button"
                      className="ac-q-more-btn"
                      aria-expanded={isMore}
                      onClick={() => setExpandedQ((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                    >
                      <span>{isMore ? '−' : '+'}</span>
                      <span>{isMore ? 'Read less' : 'Read more'}</span>
                    </button>
                    {isMore && <p className="ac-q-deep">{item.more}</p>}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* 7. RUN LOCALLY ON DEVICE */}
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
          <div className="ac-credit-bar">
            <span>MADE BY </span>
            <a
              href="https://github.com/aditya-misra346"
              target="_blank"
              rel="noreferrer"
              className="ac-credit-name"
            >
              ADITYA MISRA
            </a>
          </div>
          <div className="ac-ed-footer-links">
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
