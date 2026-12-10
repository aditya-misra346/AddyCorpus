import React from 'react';

export interface StorySlide {
  num: string;
  tag: string;
  caption: string;
  sub: string;
  renderArt: () => React.ReactNode;
}

/**
 * Five bespoke Swiss graphic-design poster illustrations (560x360 viewBox)
 * for the horizontal scroll-snap Otto Loewi story carousel — pure #000/#fff
 * architectural line art with restrained spectrum highlights.
 */
export const STORY_SLIDES: StorySlide[] = [
  {
    num: '01',
    tag: 'GRAZ · 1921',
    caption: 'He woke at 3:00 AM with the proof of chemical neurotransmission.',
    sub: 'Otto Loewi jotted the experiment on a slip of paper and went back to sleep. At dawn he could not read a single word of his own handwriting.',
    renderArt: () => (
      <svg viewBox="0 0 560 340" className="mc-plate-svg" aria-hidden="true">
        <defs>
          <linearGradient id="mcSpec1" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FF5A5F" />
            <stop offset="22%" stopColor="#FF9F1C" />
            <stop offset="45%" stopColor="#7CFF6B" />
            <stop offset="70%" stopColor="#2EE6D6" />
            <stop offset="88%" stopColor="#9B7BFF" />
            <stop offset="100%" stopColor="#FF6BD6" />
          </linearGradient>
        </defs>
        <rect width="560" height="340" fill="#000" />
        {/* Architectural grid hairlines */}
        <line x1="40" y1="48" x2="520" y2="48" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
        <line x1="40" y1="292" x2="520" y2="292" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
        <line x1="210" y1="48" x2="210" y2="292" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />

        {/* Left Swiss clock monolith */}
        <text x="40" y="138" fill="#fff" fontSize="64" fontWeight="700" fontFamily="Helvetica Neue, Inter, sans-serif" letterSpacing="-3">
          03:00
        </text>
        <text x="40" y="166" fill="rgba(255,255,255,0.55)" fontSize="11" fontFamily="Inter, sans-serif" letterSpacing="2">
          EASTER SUNDAY · GRAZ
        </text>
        <circle cx="88" cy="236" r="28" fill="none" stroke="#fff" strokeWidth="1.2" />
        <line x1="88" y1="236" x2="88" y2="216" stroke="#fff" strokeWidth="1.5" />
        <line x1="88" y1="236" x2="105" y2="236" stroke="url(#mcSpec1)" strokeWidth="1.5" />

        {/* Right: The 1921 laboratory slip with dissolving illegible handwriting */}
        <rect x="248" y="76" width="244" height="184" fill="#000" stroke="#fff" strokeWidth="1.2" />
        <line x1="268" y1="114" x2="472" y2="114" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
        <line x1="268" y1="148" x2="472" y2="148" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
        <line x1="268" y1="182" x2="472" y2="182" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
        <line x1="268" y1="216" x2="472" y2="216" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />

        {/* Handwritten ink traces dissolving from crisp to illegible */}
        <path
          d="M 272 110 C 288 94, 298 122, 314 106 S 344 96, 360 112 S 392 92, 412 108 S 442 118, 464 104"
          fill="none"
          stroke="#fff"
          strokeWidth="1.8"
        />
        <path
          d="M 272 146 C 292 132, 308 158, 326 142 S 358 134, 378 150 S 416 136, 444 148"
          fill="none"
          stroke="rgba(255,255,255,0.65)"
          strokeWidth="1.5"
          strokeDasharray="6 4"
        />
        <path
          d="M 272 180 C 296 170, 318 190, 344 176 S 388 188, 424 178"
          fill="none"
          stroke="rgba(255,255,255,0.34)"
          strokeWidth="1.2"
          strokeDasharray="2 5"
        />
        <line x1="268" y1="238" x2="472" y2="238" stroke="url(#mcSpec1)" strokeWidth="2" />
        <text x="268" y="252" fill="rgba(255,255,255,0.55)" fontSize="9.5" fontFamily="Inter, sans-serif" letterSpacing="1.6">
          VAGUSSTOFF · UNREADABLE BY MORNING
        </text>
      </svg>
    ),
  },
  {
    num: '02',
    tag: 'THE NEXT NIGHT',
    caption: 'The dream returned once. Most modern ideas never return.',
    sub: 'Loewi ran straight to his laboratory and won the 1936 Nobel Prize. Today your best thinking vanishes across six disconnected AI windows.',
    renderArt: () => (
      <svg viewBox="0 0 560 340" className="mc-plate-svg" aria-hidden="true">
        <defs>
          <linearGradient id="mcSpec2" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#9B7BFF" />
            <stop offset="50%" stopColor="#2EE6D6" />
            <stop offset="100%" stopColor="#FF5A5F" />
          </linearGradient>
        </defs>
        <rect width="560" height="340" fill="#000" />
        {/* Six drifting disconnected window frames */}
        {[
          { x: 42, y: 52, w: 150, h: 86, label: 'CLAUDE CODE' },
          { x: 212, y: 38, w: 150, h: 86, label: 'CODEX CLI' },
          { x: 378, y: 66, w: 142, h: 86, label: 'ANTIGRAVITY' },
          { x: 64, y: 174, w: 150, h: 86, label: 'OBSIDIAN VAULT' },
          { x: 236, y: 196, w: 146, h: 86, label: 'WEB CHATS' },
          { x: 398, y: 178, w: 126, h: 86, label: 'NOTES' },
        ].map((win, idx) => (
          <g key={win.label}>
            <rect
              x={win.x}
              y={win.y}
              width={win.w}
              height={win.h}
              fill="#000"
              stroke={idx === 0 || idx === 4 ? '#fff' : 'rgba(255,255,255,0.42)'}
              strokeWidth="1"
            />
            <line
              x1={win.x}
              y1={win.y + 22}
              x2={win.x + win.w}
              y2={win.y + 22}
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="1"
            />
            <text
              x={win.x + 10}
              y={win.y + 15}
              fill="#fff"
              fontSize="9"
              fontFamily="Inter, sans-serif"
              letterSpacing="1.4"
            >
              {win.label}
            </text>
            <line x1={win.x + 10} y1={win.y + 42} x2={win.x + win.w - 22} y2={win.y + 42} stroke="rgba(255,255,255,0.26)" strokeWidth="1" />
            <line x1={win.x + 10} y1={win.y + 56} x2={win.x + win.w - 44} y2={win.y + 56} stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
          </g>
        ))}
        {/* Broken dashed cross-links */}
        <line x1="192" y1="95" x2="212" y2="82" stroke="url(#mcSpec2)" strokeWidth="1.2" strokeDasharray="3 3" />
        <line x1="214" y1="215" x2="236" y2="235" stroke="url(#mcSpec2)" strokeWidth="1.2" strokeDasharray="3 3" />
        <line x1="362" y1="95" x2="378" y2="108" stroke="rgba(255,255,255,0.3)" strokeWidth="1" strokeDasharray="3 3" />
        <text x="42" y="314" fill="rgba(255,255,255,0.6)" fontSize="10" fontFamily="Inter, sans-serif" letterSpacing="1.8">
          SIX WINDOWS · ZERO SHARED MEMORY
        </text>
      </svg>
    ),
  },
  {
    num: '03',
    tag: 'LOCAL CAPTURE',
    caption: 'Every source stays off until you turn it on.',
    sub: 'Opt-in watchers index your coding sessions, browser chats, and Obsidian Markdown into one SQLite file in ~/.addycorpus — scrubbing secrets before disk.',
    renderArt: () => (
      <svg viewBox="0 0 560 340" className="mc-plate-svg" aria-hidden="true">
        <defs>
          <linearGradient id="mcSpec3" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#9B7BFF" />
            <stop offset="35%" stopColor="#2EE6D6" />
            <stop offset="70%" stopColor="#FFD166" />
            <stop offset="100%" stopColor="#FF5A5F" />
          </linearGradient>
        </defs>
        <rect width="560" height="340" fill="#000" />
        {/* Left source rows */}
        {['CLAUDE CODE', 'CODEX', 'ANTIGRAVITY', 'GEMINI CLI', 'OBSIDIAN', 'WEB CHATS'].map((src, i) => {
          const y = 58 + i * 42;
          return (
            <g key={src}>
              <text x="40" y={y + 4} fill="#fff" fontSize="10" fontFamily="Inter, sans-serif" letterSpacing="1.4">
                {src}
              </text>
              <line x1="146" y1={y} x2="254" y2="164" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
              <circle cx="146" cy={y} r="2.5" fill="#fff" />
            </g>
          );
        })}

        {/* Redaction Gate */}
        <rect x="254" y="122" width="18" height="84" fill="#000" stroke="url(#mcSpec3)" strokeWidth="1.8" />
        <text x="263" y="226" textAnchor="middle" fill="rgba(255,255,255,0.65)" fontSize="9" fontFamily="Inter, sans-serif" letterSpacing="1.4">
          SCRUB
        </text>
        <line x1="272" y1="164" x2="342" y2="164" stroke="#fff" strokeWidth="1.4" />

        {/* Local ~/.addycorpus Vault Monolith */}
        <rect x="342" y="92" width="176" height="144" fill="#000" stroke="#fff" strokeWidth="1.4" />
        <text x="360" y="124" fill="#fff" fontSize="14" fontWeight="700" fontFamily="Helvetica Neue, Inter, sans-serif">
          ~/.addycorpus
        </text>
        <text x="360" y="146" fill="rgba(255,255,255,0.65)" fontSize="10" fontFamily="Inter, sans-serif" letterSpacing="1.2">
          SQLITE WAL · 127.0.0.1
        </text>
        <line x1="360" y1="166" x2="500" y2="166" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
        <text x="360" y="188" fill="#7CFF6B" fontSize="10" fontFamily="IBM Plex Mono, monospace">
          [REDACTED_API_KEY]
        </text>
        <text x="360" y="210" fill="rgba(255,255,255,0.65)" fontSize="10" fontFamily="IBM Plex Mono, monospace">
          AES-256-GCM VAULT
        </text>
      </svg>
    ),
  },
  {
    num: '04',
    tag: 'CRYPTOGRAPHIC PROOF',
    caption: 'Every thought sealed in an append-only SHA-256 chain.',
    sub: 'Edits append an attributed version with word-level diffs. Export any Merkle proof and verify it offline years from now with zero dependencies.',
    renderArt: () => (
      <svg viewBox="0 0 560 340" className="mc-plate-svg" aria-hidden="true">
        <defs>
          <linearGradient id="mcSpec4" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#4DA3FF" />
            <stop offset="50%" stopColor="#2EE6D6" />
            <stop offset="100%" stopColor="#7CFF6B" />
          </linearGradient>
        </defs>
        <rect width="560" height="340" fill="#000" />
        {/* 3 chained cryptographic ledger blocks */}
        {[
          { x: 40, label: 'VERSION 1 · YOUR WORDS', hash: '3e7b...9c41', body: 'Budget: 4,000 pounds', accent: 'rgba(255,255,255,0.48)' },
          { x: 212, label: 'VERSION 2 · AGENT DIFF', hash: '9f84...71e4', body: '4,000 → 400 pounds', accent: '#fff' },
          { x: 384, label: 'MERKLE ROOT', hash: '0x7c14...88f1', body: 'OFFLINE VALID ✓', accent: '#2EE6D6' },
        ].map((b, i) => (
          <g key={b.label}>
            <rect x={b.x} y="92" width="136" height="142" fill="#000" stroke={b.accent} strokeWidth={i === 1 ? '1.5' : '1'} />
            <text x={b.x + 12} y="116" fill="rgba(255,255,255,0.65)" fontSize="8.5" fontFamily="Inter, sans-serif" letterSpacing="1.2">
              {b.label}
            </text>
            <line x1={b.x + 12} y1="128" x2={b.x + 124} y2="128" stroke="rgba(255,255,255,0.2)" strokeWidth="1" />
            <text x={b.x + 12} y="156" fill="#fff" fontSize="11.5" fontWeight="600" fontFamily="Helvetica Neue, Inter, sans-serif">
              {b.body}
            </text>
            <text x={b.x + 12} y="214" fill={i === 2 ? '#7CFF6B' : 'rgba(255,255,255,0.72)'} fontSize="10" fontFamily="IBM Plex Mono, monospace">
              {b.hash}
            </text>
            {i < 2 && (
              <line x1={b.x + 136} y1="163" x2={b.x + 172} y2="163" stroke="url(#mcSpec4)" strokeWidth="1.8" />
            )}
          </g>
        ))}
        <text x="40" y="294" fill="rgba(255,255,255,0.6)" fontSize="10" fontFamily="Inter, sans-serif" letterSpacing="1.8">
          ZERO CLOUD · VERIFIABLE WITH NODE VERIFY-PROOF.MJS
        </text>
      </svg>
    ),
  },
  {
    num: '05',
    tag: 'TALK TO IT · MCP',
    caption: 'Your AI drives the whole window over Model Context Protocol.',
    sub: '26 local MCP tools let Claude, Codex, or Antigravity filter the 3D brain, build 6-mode tables, propose living-note diffs, and verify résumé claims.',
    renderArt: () => (
      <svg viewBox="0 0 560 340" className="mc-plate-svg" aria-hidden="true">
        <defs>
          <linearGradient id="mcSpec5" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FF5A5F" />
            <stop offset="25%" stopColor="#FFE14D" />
            <stop offset="50%" stopColor="#2EE6D6" />
            <stop offset="75%" stopColor="#4DA3FF" />
            <stop offset="100%" stopColor="#9B7BFF" />
          </linearGradient>
        </defs>
        <rect width="560" height="340" fill="#000" />
        {/* Wireframe of the AddyCorpus 3-pane window */}
        <rect x="44" y="54" width="318" height="224" fill="#000" stroke="#fff" strokeWidth="1.2" />
        <line x1="120" y1="54" x2="120" y2="278" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
        {/* Mini orbital cluster in center pane */}
        <circle cx="242" cy="158" r="56" fill="none" stroke="rgba(255,255,255,0.24)" strokeWidth="1" strokeDasharray="3 4" />
        <circle cx="264" cy="148" r="24" fill="none" stroke="#9B7BFF" strokeWidth="1.6" />
        <circle cx="264" cy="148" r="4" fill="#9B7BFF" />
        <circle cx="212" cy="176" r="3" fill="#2EE6D6" />
        <circle cx="232" cy="128" r="3" fill="#4DA3FF" />
        <circle cx="240" cy="196" r="3" fill="#7CFF6B" />
        <rect x="58" y="72" width="48" height="3" fill="url(#mcSpec5)" />

        {/* Right AI panel connected by MCP bus */}
        <rect x="382" y="54" width="134" height="224" fill="#000" stroke="#fff" strokeWidth="1.2" />
        <text x="396" y="78" fill="#fff" fontSize="11" fontWeight="700" fontFamily="Helvetica Neue, Inter, sans-serif">
          Your AI
        </text>
        <rect x="396" y="96" width="106" height="32" rx="4" fill="#fff" />
        <text x="404" y="116" fill="#000" fontSize="9.5" fontWeight="600" fontFamily="Inter, sans-serif">
          Isolate thesis
        </text>
        <line x1="362" y1="158" x2="382" y2="158" stroke="url(#mcSpec5)" strokeWidth="2" />
        <text x="396" y="160" fill="#2EE6D6" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
          ui_show_brain
        </text>
        <text x="396" y="182" fill="rgba(255,255,255,0.7)" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
          ui_show_table
        </text>
        <text x="396" y="204" fill="rgba(255,255,255,0.7)" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
          folder_merge
        </text>
        <text x="396" y="226" fill="rgba(255,255,255,0.7)" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
          notes_review
        </text>
        <text x="44" y="312" fill="rgba(255,255,255,0.6)" fontSize="10" fontFamily="Inter, sans-serif" letterSpacing="1.8">
          STDIO MCP SERVER · 26 TOOLS · INSTANT UNDO
        </text>
      </svg>
    ),
  },
];
