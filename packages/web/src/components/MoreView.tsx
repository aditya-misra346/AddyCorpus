import React, { useEffect, useState } from 'react';
import { client } from '../lib/client';
import { APP_THEMES, DATA_PALETTES, type AppThemeId, type DataPaletteId } from '../lib/palettes';
import type {
  AppSettings,
  AuditLogItem,
  ChainVerification,
  ExclusionRule,
  ResumeCheckResult,
  Space,
} from '../lib/types';

type MoreTab = 'privacy' | 'proofs' | 'mcp' | 'resume' | 'themes' | 'spaces' | 'ai' | 'terminal';

export const MoreView: React.FC<{
  initialTab?: MoreTab;
  theme: AppThemeId;
  palette: DataPaletteId;
  onChangeTheme: (t: AppThemeId) => void;
  onChangePalette: (p: DataPaletteId) => void;
  onOpenEntry: (id: string) => void;
  onNavigateView: (v: 'brain' | 'tables' | 'waves') => void;
  onRefresh: () => Promise<void>;
}> = ({
  initialTab = 'privacy',
  theme,
  palette,
  onChangeTheme,
  onChangePalette,
  onOpenEntry,
  onNavigateView,
  onRefresh,
}) => {
  const [tab, setTab] = useState<MoreTab>(initialTab);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [security, setSecurity] = useState<Record<string, unknown>>({});
  const [unlocked, setUnlocked] = useState(true);
  const [passInput, setPassInput] = useState('');
  const [exclusions, setExclusions] = useState<ExclusionRule[]>([]);
  const [excPattern, setExcPattern] = useState('');
  const [excType, setExcType] = useState<ExclusionRule['ruleType']>('keyword');
  const [chain, setChain] = useState<ChainVerification | null>(null);
  const [otsResult, setOtsResult] = useState<string>('');
  const [mcpData, setMcpData] = useState<Record<string, unknown>>({});
  const [audit, setAudit] = useState<AuditLogItem[]>([]);
  const [spaces, setSpaces] = useState<Space[]>([]);
  const [spaceExportOut, setSpaceExportOut] = useState('');
  const [resumeInput, setResumeInput] = useState(
    '• Engineered an adaptive unscented Kalman filter reducing submerged pressure sensor thermal drift from 1.4 cm to 0.19 cm.\n• Deployed a North Pier LoRaWAN telemetry buoy with Viton IP68 sealing and 19-day solar autonomy.\n• Built an ultrasonic tide logger achieving 4 mm M2 harmonic accuracy against hydrographic reference.\n• Led a 40-person aerospace propulsion division in Zurich.'
  );
  const [resumeRes, setResumeRes] = useState<ResumeCheckResult | null>(null);

  // Phase 3 Beyond CRT Packet Terminal
  const [termLines, setTermLines] = useState<string[]>([
    'AddyCorpus Packet Terminal v1.0 [Phase 3 · Beyond CRT]',
    'Type `help` for commands (ls, search, open, couple, verify, stats, waves, table, clear).',
  ]);
  const [termCmd, setTermCmd] = useState('');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    void (async () => {
      const [s, exc, ch, mcp, aud, sp] = await Promise.all([
        client.getSettings(),
        client.listExclusions(),
        client.verifyChain(),
        client.getMcpConfigs(),
        client.getAuditLog(),
        client.listSpaces(),
      ]);
      setSettings(s.settings);
      setSecurity(s.security);
      setUnlocked(s.unlocked);
      setExclusions(exc);
      setChain(ch);
      setMcpData(mcp);
      setAudit(aud);
      setSpaces(sp);
    })();
  }, [tab]);

  const runTerminal = async (raw: string) => {
    const cmd = raw.trim();
    if (!cmd) return;
    const [op, ...rest] = cmd.split(/\s+/);
    const arg = rest.join(' ');
    const push = (...lines: string[]) => setTermLines((p) => [...p, `> ${cmd}`, ...lines]);

    if (op === 'clear') {
      setTermLines([]);
      return;
    }
    if (op === 'help') {
      push(
        'Commands:',
        '  help               Show available commands',
        '  ls                 List active folders and entry counts',
        '  search <query>     Run local hybrid semantic search',
        '  open <entryId>     Open entry drawer in AddyCorpus',
        '  couple <a,b>       Inspect semantic intersection between two topics',
        '  verify             Cryptographically verify SHA-256 chain & Merkle root',
        '  stats              Display sealed corpus telemetry',
        '  table | waves      Jump directly to Tables or Waves canvas'
      );
      return;
    }
    if (op === 'ls') {
      const b = await client.getBrain();
      push(...b.folders.map((f) => `  ${f.id.padEnd(14)} ${f.name.padEnd(18)} ${f.entryCount} entries`));
      return;
    }
    if (op === 'search') {
      const hits = await client.searchEntries(arg);
      push(
        ...(hits.length
          ? hits.slice(0, 6).map((h) => `  [${h.id}] ${h.createdAt.slice(0, 10)} · ${h.title} (score ${h.score ?? '-'})`)
          : ['  (no matches)'])
      );
      return;
    }
    if (op === 'open' && arg) {
      onOpenEntry(arg);
      push(`  Opened entry drawer for ${arg}`);
      return;
    }
    if (op === 'couple') {
      const [a = 'thesis', b = 'harbour'] = arg.split(/[,\s]+/).filter(Boolean);
      const hitsA = await client.searchEntries(a);
      const hitsB = await client.searchEntries(b);
      push(
        `  Coupling "${a}" (${hitsA.length} nodes) ⇄ "${b}" (${hitsB.length} nodes)`,
        `  Bridge anchor: ${hitsA[0]?.title ?? '—'} ↔ ${hitsB[0]?.title ?? '—'}`
      );
      return;
    }
    if (op === 'verify') {
      const c = await client.verifyChain();
      push(
        c.valid ? '  [OK] SHA-256 append-only chain verified.' : `  [FAIL] ${c.reason}`,
        `  Versions: ${c.totalVersions} | Merkle Root: ${c.merkleRoot}`
      );
      return;
    }
    if (op === 'stats') {
      const b = await client.getBrain();
      push(`  Entries: ${b.totalEntries} | Notes: ${b.totalNotes} | Folders: ${b.folders.length}`);
      return;
    }
    if (op === 'table') {
      onNavigateView('tables');
      push('  Switched canvas to Tables.');
      return;
    }
    if (op === 'waves') {
      onNavigateView('waves');
      push('  Switched canvas to Waves.');
      return;
    }
    push(`  Unknown command "${op}". Type \`help\`.`);
  };

  return (
    <div className="ac-scroll-view">
      <div className="ac-mono-label">CONTROL CENTER · PRIVACY · PROOFS · MCP · RÉSUMÉ CHECK · TERMINAL</div>
      <h1 className="ac-page-title" style={{ marginTop: 6 }}>More</h1>
      <div className="ac-spectrum-short" />

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 24 }}>
        {(
          [
            ['privacy', 'Privacy & Lock'],
            ['proofs', 'Proofs & Sealing'],
            ['mcp', 'AI Agents (MCP)'],
            ['resume', 'Résumé Check'],
            ['themes', 'Themes & Palettes'],
            ['spaces', 'AddySpaces'],
            ['ai', 'AI & Outbound Log'],
            ['terminal', 'Packet Terminal'],
          ] as Array<[MoreTab, string]>
        ).map(([id, label]) => (
          <button key={id} className={`ac-btn ${tab === id ? 'primary' : ''}`} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      {/* 1. PRIVACY & LOCK */}
      {tab === 'privacy' && (
        <div className="ac-grid-2">
          <div className="ac-card">
            <div className="ac-mono-label" style={{ marginBottom: 10 }}>BIOMETRIC / PASSCODE VAULT LOCK</div>
            <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 0 }}>
              Private entries are encrypted with AES-256-GCM at rest, hidden from the 3D brain & search while locked, and never exposed to MCP agents.
            </p>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <input
                className="ac-input"
                type="password"
                placeholder="Passcode…"
                value={passInput}
                onChange={(e) => setPassInput(e.target.value)}
              />
              <button
                className="ac-btn primary"
                onClick={async () => {
                  if (!passInput) return;
                  await client.lockAction(settings?.lockEnabled ? 'unlock' : 'set_passcode', passInput);
                  setPassInput('');
                  const s = await client.getSettings();
                  setSettings(s.settings);
                  setUnlocked(s.unlocked);
                  await onRefresh();
                }}
              >
                {settings?.lockEnabled ? 'Unlock' : 'Enable Lock'}
              </button>
              {unlocked && settings?.lockEnabled && (
                <button
                  className="ac-btn danger"
                  onClick={async () => {
                    await client.lockAction('lock');
                    setUnlocked(false);
                    await onRefresh();
                  }}
                >
                  Lock Now
                </button>
              )}
            </div>
            <div className="ac-mono-label" style={{ fontSize: 10.5 }}>
              STATUS: {unlocked ? 'UNLOCKED' : 'LOCKED (PRIVATE ENTRIES HIDDEN)'} · FILEVAULT: {String(security.fileVaultStatus ?? 'Checked')}
            </div>
          </div>

          <div className="ac-card">
            <div className="ac-mono-label" style={{ marginBottom: 10 }}>EXCLUSION RULES & GUARDRAILS</div>
            <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
              <select className="ac-select" value={excType} onChange={(e) => setExcType(e.target.value as ExclusionRule['ruleType'])}>
                <option value="keyword">Keyword</option>
                <option value="source">Source</option>
                <option value="folder_path">Folder Path</option>
                <option value="regex">Regex</option>
              </select>
              <input
                className="ac-input"
                style={{ flex: 1 }}
                placeholder="Pattern to exclude…"
                value={excPattern}
                onChange={(e) => setExcPattern(e.target.value)}
              />
              <button
                className="ac-btn primary"
                onClick={async () => {
                  if (!excPattern.trim()) return;
                  await client.addExclusion(excType, excPattern.trim());
                  setExcPattern('');
                  setExclusions(await client.listExclusions());
                }}
              >
                Add
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {exclusions.length === 0 && <div style={{ fontSize: 12, color: 'var(--muted)' }}>No exclusion rules added yet. Auto-redaction & third-party health holdback are active.</div>}
              {exclusions.map((r) => (
                <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 8px', border: '1px solid var(--faint)' }}>
                  <span className="ac-mono-label">{r.ruleType}: {r.pattern}</span>
                  <button
                    className="ac-btn danger"
                    onClick={async () => {
                      await client.deleteExclusion(r.id);
                      setExclusions(await client.listExclusions());
                    }}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 2. PROOFS & SEALING */}
      {tab === 'proofs' && chain && (
        <div className="ac-card" style={{ maxWidth: 780 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <div>
              <div className="ac-mono-label">TAMPER-EVIDENT SHA-256 LEDGER</div>
              <h2 style={{ margin: '6px 0 0', fontSize: 22 }}>
                {chain.valid ? '✓ Entire chain verified intact' : '✕ Chain integrity broken'}
              </h2>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="ac-btn" onClick={async () => setChain(await client.verifyChain())}>
                Re-Verify Chain
              </button>
              <button
                className="ac-btn primary"
                onClick={async () => {
                  const r = await client.anchorOts();
                  setOtsResult(`Anchored 32-byte Merkle root ${r.merkleRoot.slice(0, 16)}… via ${r.calendarUrl} (${r.status})`);
                }}
              >
                Anchor via OpenTimestamps
              </button>
            </div>
          </div>
          <div style={{ fontFamily: 'var(--mono)', fontSize: 11.5, lineHeight: 1.7, color: 'var(--muted)' }}>
            <div>SEALED VERSIONS: {chain.totalVersions}</div>
            <div style={{ wordBreak: 'break-all' }}>HEAD HASH: {chain.headHash}</div>
            <div style={{ wordBreak: 'break-all' }}>MERKLE ROOT: {chain.merkleRoot}</div>
            <div style={{ marginTop: 10 }}>OFFLINE VERIFIER: <code>node scripts/verify-proof.mjs &lt;entry.proof.json&gt;</code></div>
          </div>
          {otsResult && (
            <div style={{ marginTop: 12, padding: 10, border: '1px solid #7CFF6B', color: '#7CFF6B', fontFamily: 'var(--mono)', fontSize: 11.5 }}>
              ● {otsResult}
            </div>
          )}
        </div>
      )}

      {/* 3. MCP AI AGENTS */}
      {tab === 'mcp' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <p style={{ color: 'var(--muted)', margin: 0, fontSize: 14 }}>
            Connect Claude Code, Claude Desktop, Cursor, Windsurf, Antigravity, Codex, or Gemini CLI directly to AddyCorpus’s 26-tool local MCP server — including live UI window control.
          </p>
          <div className="ac-grid-2">
            {Object.entries((mcpData.clients as Record<string, { label: string; configPath?: string; command?: string; config: unknown }>) ?? {}).map(([key, item]) => (
              <div key={key} className="ac-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <strong>{item.label}</strong>
                  <button
                    className="ac-btn"
                    onClick={() => void navigator.clipboard.writeText(JSON.stringify(item.config, null, 2))}
                  >
                    Copy Config
                  </button>
                </div>
                {item.configPath && <div className="ac-mono-label" style={{ fontSize: 10, marginBottom: 8 }}>{item.configPath}</div>}
                {item.command && (
                  <pre style={{ background: 'var(--bg)', padding: 8, border: '1px solid var(--faint)', fontSize: 11, overflowX: 'auto' }}>
                    {item.command}
                  </pre>
                )}
                <pre style={{ background: 'var(--bg)', padding: 10, border: '1px solid var(--faint)', fontSize: 11, overflowX: 'auto', margin: 0 }}>
                  {JSON.stringify(item.config, null, 2)}
                </pre>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. RÉSUMÉ CHECK */}
      {tab === 'resume' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 860 }}>
          <div className="ac-card">
            <div className="ac-mono-label" style={{ marginBottom: 8 }}>VERIFY RÉSUMÉ CLAIMS AGAINST YOUR SEALED RECORD</div>
            <textarea
              className="ac-textarea"
              rows={6}
              style={{ width: '100%', marginBottom: 12 }}
              value={resumeInput}
              onChange={(e) => setResumeInput(e.target.value)}
            />
            <button
              className="ac-btn primary"
              onClick={async () => setResumeRes(await client.checkResume(resumeInput))}
            >
              Verify Item-by-Item
            </button>
          </div>

          {resumeRes && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="ac-mono-label">
                RESULTS: {resumeRes.verifiedCount} VERIFIED · {resumeRes.partialCount} PARTIAL · {resumeRes.unverifiedCount} UNVERIFIED
              </div>
              {resumeRes.claims.map((c, idx) => (
                <div key={idx} className="ac-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
                    <strong style={{ fontSize: 14, lineHeight: 1.4 }}>{c.claim}</strong>
                    <span className={`ac-pill ${c.status === 'verified' ? 'green' : c.status === 'partial' ? 'amber' : 'red'}`}>
                      {c.status} ({c.confidence}%)
                    </span>
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 6 }}>{c.explanation}</div>
                  {c.citations.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                      {c.citations.map((cit) => (
                        <button key={cit.entryId} className="ac-btn" onClick={() => onOpenEntry(cit.entryId)}>
                          {cit.date} · {cit.title.slice(0, 34)}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 5. THEMES & PALETTES */}
      {tab === 'themes' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <div>
            <div className="ac-mono-label" style={{ marginBottom: 10 }}>6 APP THEMES (INCLUDING MINDCORPUS PHASES 1 · 2 · 3)</div>
            <div className="ac-grid-2">
              {APP_THEMES.map((t) => (
                <div
                  key={t.id}
                  className="ac-card"
                  style={{ cursor: 'pointer', borderColor: theme === t.id ? 'var(--ink)' : 'var(--hair)' }}
                  onClick={() => onChangeTheme(t.id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong>{t.label}</strong>
                    <span className="ac-pill">{t.phaseBadge}</span>
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 6 }}>{t.desc}</div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="ac-mono-label" style={{ marginBottom: 10 }}>7 DATA PALETTES</div>
            <div className="ac-grid-2">
              {(Object.entries(DATA_PALETTES) as Array<[DataPaletteId, { name: string; colors: string[] }]>).map(([id, p]) => (
                <div
                  key={id}
                  className="ac-card"
                  style={{ cursor: 'pointer', borderColor: palette === id ? 'var(--ink)' : 'var(--hair)' }}
                  onClick={() => onChangePalette(id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                    <strong>{p.name}</strong>
                    {palette === id && <span className="ac-pill green">ACTIVE</span>}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {p.colors.map((hex, i) => (
                      <span key={i} style={{ width: 22, height: 22, background: hex, display: 'inline-block' }} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 6. ADDYSPACES */}
      {tab === 'spaces' && (
        <div className="ac-grid-2">
          {spaces.map((sp) => (
            <div key={sp.id} className="ac-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{sp.name}</strong>
                <span className="ac-pill">{sp.folderIds.length ? `${sp.folderIds.length} FOLDERS` : 'ALL FOLDERS'}</span>
              </div>
              <p style={{ fontSize: 13, color: 'var(--muted)' }}>{sp.description}</p>
              <button
                className="ac-btn"
                onClick={async () => {
                  const bundle = await client.exportEncryptedSpace(sp.id, 'addycorpus-space-key', 'Aditya');
                  setSpaceExportOut(bundle.slice(0, 260) + '…');
                }}
              >
                Export E2E-Encrypted AddySpace Bundle
              </button>
            </div>
          ))}
          {spaceExportOut && (
            <div className="ac-card" style={{ gridColumn: '1 / -1' }}>
              <div className="ac-mono-label" style={{ marginBottom: 8 }}>E2E AES-256-GCM ENCRYPTED ADDYSPACE PAYLOAD</div>
              <code style={{ fontSize: 11, wordBreak: 'break-all', color: '#2EE6D6' }}>{spaceExportOut}</code>
            </div>
          )}
        </div>
      )}

      {/* 7. AI PROVIDER & OUTBOUND LOG */}
      {tab === 'ai' && settings && (
        <div className="ac-grid-2">
          <div className="ac-card">
            <div className="ac-mono-label" style={{ marginBottom: 10 }}>AI MODE (NO AI MODE BY DEFAULT — 0 NETWORK REQUESTS)</div>
            <select
              className="ac-select"
              style={{ width: '100%', marginBottom: 12 }}
              value={settings.aiProvider}
              onChange={async (e) => {
                const next = await client.updateSettings({ aiProvider: e.target.value as AppSettings['aiProvider'] });
                setSettings(next);
              }}
            >
              <option value="none">No AI Mode (100% Local Offline Code Only)</option>
              <option value="ollama">Local Ollama (http://127.0.0.1:11434)</option>
              <option value="lm_studio">Local LM Studio (http://127.0.0.1:1234)</option>
              <option value="anthropic">BYO Anthropic API Key (Sanitized Outbound)</option>
              <option value="openai">BYO OpenAI API Key (Sanitized Outbound)</option>
              <option value="gemini">BYO Google Gemini API Key (Sanitized Outbound)</option>
            </select>
            <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>
              In <strong>No AI Mode</strong>, AddyCorpus performs zero outbound network requests — hybrid search, folder organization, living-note diffing, tables, waves, and all 6 `"Talk to it"` workflows run entirely locally.
            </div>
          </div>

          <div className="ac-card">
            <div className="ac-mono-label" style={{ marginBottom: 10 }}>AUDIT & OUTBOUND LOG ({audit.length})</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 300, overflowY: 'auto' }}>
              {audit.map((a) => (
                <div key={a.id} style={{ borderBottom: '1px solid var(--faint)', paddingBottom: 6, fontSize: 12 }}>
                  <div className="ac-mono-label" style={{ fontSize: 10 }}>
                    {a.eventType.toUpperCase()} · {a.actor} · {a.createdAt.slice(0, 19).replace('T', ' ')}
                  </div>
                  <div style={{ marginTop: 2 }}>{a.summary}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 8. PHASE 3 PACKET TERMINAL */}
      {tab === 'terminal' && (
        <div className="ac-terminal">
          <div className="ac-terminal-out">
            {termLines.map((line, i) => (
              <div key={i}>{line}</div>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runTerminal(termCmd);
              setTermCmd('');
            }}
            style={{ display: 'flex', gap: 8, borderTop: '1px solid rgba(124,255,107,0.22)', paddingTop: 10 }}
          >
            <span style={{ color: '#7CFF6B' }}>addycorpus $</span>
            <input
              value={termCmd}
              onChange={(e) => setTermCmd(e.target.value)}
              placeholder="help | ls | search kalman | couple thesis,harbour | verify | table | waves"
              style={{
                flex: 1,
                background: 'transparent',
                border: 'none',
                color: '#d6ffe6',
                fontFamily: 'var(--mono)',
                fontSize: 12.5,
                outline: 'none',
              }}
              autoFocus
            />
          </form>
        </div>
      )}
    </div>
  );
};
