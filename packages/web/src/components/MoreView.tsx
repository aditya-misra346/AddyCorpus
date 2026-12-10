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

const AI_PROVIDERS: Array<[AppSettings['aiProvider'], string]> = [
  ['none', 'No AI Mode (offline)'],
  ['ollama', 'Ollama (local)'],
  ['lm_studio', 'LM Studio (local)'],
  ['anthropic', 'Anthropic'],
  ['openai', 'OpenAI'],
  ['gemini', 'Gemini'],
];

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

  const [termLines, setTermLines] = useState<string[]>([
    'AddyCorpus Packet Terminal [Phase 3]',
    'Commands: help, ls, search <q>, open <id>, couple <a,b>, verify, stats, table, waves, clear',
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
        '  ls                 List active folders and entry counts',
        '  search <query>     Run local hybrid semantic search',
        '  open <entryId>     Open sealed entry drawer',
        '  couple <a,b>       Inspect semantic intersection between two topics',
        '  verify             Verify SHA-256 chain and Merkle root',
        '  stats              Display corpus telemetry',
        '  table | waves      Open Tables or Waves view'
      );
      return;
    }
    if (op === 'ls') {
      const b = await client.getBrain();
      push(...b.folders.map((f) => `  ${f.id.padEnd(14)} ${f.name.padEnd(18)} ${f.entryCount}`));
      return;
    }
    if (op === 'search') {
      const hits = await client.searchEntries(arg);
      push(...(hits.length ? hits.slice(0, 6).map((h) => `  [${h.id}] ${h.createdAt.slice(0, 10)}  ${h.title}`) : ['  (no matches)']));
      return;
    }
    if (op === 'open' && arg) {
      onOpenEntry(arg);
      push(`  Opened ${arg}`);
      return;
    }
    if (op === 'couple') {
      const [a = 'thesis', b = 'harbour'] = arg.split(/[,\s]+/).filter(Boolean);
      const hitsA = await client.searchEntries(a);
      const hitsB = await client.searchEntries(b);
      push(`  "${a}" (${hitsA.length}) <-> "${b}" (${hitsB.length})`, `  Anchor: ${hitsA[0]?.title ?? '-'} / ${hitsB[0]?.title ?? '-'}`);
      return;
    }
    if (op === 'verify') {
      const c = await client.verifyChain();
      push(c.valid ? '  [OK] SHA-256 chain intact.' : `  [FAIL] ${c.reason}`, `  Versions: ${c.totalVersions} | Merkle: ${c.merkleRoot}`);
      return;
    }
    if (op === 'stats') {
      const b = await client.getBrain();
      push(`  Entries: ${b.totalEntries} | Notes: ${b.totalNotes} | Folders: ${b.folders.length}`);
      return;
    }
    if (op === 'table') {
      onNavigateView('tables');
      return;
    }
    if (op === 'waves') {
      onNavigateView('waves');
      return;
    }
    push(`  Unknown command "${op}".`);
  };

  return (
    <div className="ac-scroll-view">
      <div className="ac-mono-label">RECORD SETTINGS & INSTRUMENTS</div>
      <h1 className="ac-page-title" style={{ marginTop: 6 }}>More</h1>
      <div className="ac-spectrum-short" />

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 28, paddingBottom: 18, borderBottom: '1px solid var(--hair)' }}>
        {(
          [
            ['privacy', 'Privacy'],
            ['proofs', 'Proofs'],
            ['mcp', 'AI agents'],
            ['resume', 'Résumé check'],
            ['themes', 'Appearance'],
            ['spaces', 'Spaces'],
            ['ai', 'AI mode'],
            ['terminal', 'Terminal'],
          ] as Array<[MoreTab, string]>
        ).map(([id, label]) => (
          <button key={id} className={`ac-btn ${tab === id ? 'primary' : ''}`} style={{ padding: '5px 11px' }} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'privacy' && (
        <div className="ac-grid-2">
          <div className="ac-card">
            <div className="ac-mono-label" style={{ marginBottom: 12 }}>PRIVATE VAULT LOCK</div>
            <p style={{ fontSize: 13.5, color: 'var(--muted)', marginTop: 0, lineHeight: 1.55 }}>
              Private entries are encrypted with AES-256-GCM at rest, hidden while locked, and excluded from MCP.
            </p>
            <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              <input
                className="ac-input"
                type="password"
                placeholder="Passcode"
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
                {settings?.lockEnabled ? 'Unlock' : 'Set lock'}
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
                  Lock
                </button>
              )}
            </div>
            <div className="ac-mono-label" style={{ fontSize: 10 }}>
              {unlocked ? 'UNLOCKED' : 'LOCKED'} · {String(security.fileVaultStatus ?? 'LOCAL')}
            </div>
          </div>

          <div className="ac-card">
            <div className="ac-mono-label" style={{ marginBottom: 12 }}>EXCLUSION RULES</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              {(['keyword', 'source', 'folder_path', 'regex'] as ExclusionRule['ruleType'][]).map((rt) => (
                <button
                  key={rt}
                  className={`ac-btn ${excType === rt ? 'primary' : ''}`}
                  style={{ padding: '4px 8px', fontSize: 11 }}
                  onClick={() => setExcType(rt)}
                >
                  {rt.replace('_', ' ')}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
              <input
                className="ac-input"
                style={{ flex: 1 }}
                placeholder="Pattern to exclude"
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
              {exclusions.length === 0 && <div style={{ fontSize: 12.5, color: 'var(--muted)' }}>No custom exclusions. Secret redaction and health holdback are active.</div>}
              {exclusions.map((r) => (
                <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 0', borderBottom: '1px solid var(--faint)' }}>
                  <span className="ac-mono-label">{r.ruleType}: {r.pattern}</span>
                  <button
                    className="ac-btn danger"
                    style={{ padding: '3px 8px', fontSize: 11 }}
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

      {tab === 'proofs' && chain && (
        <div className="ac-card" style={{ maxWidth: 760 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16, marginBottom: 18 }}>
            <div>
              <div className="ac-mono-label">APPEND-ONLY SHA-256 LEDGER</div>
              <h2 style={{ margin: '8px 0 0', fontSize: 24, fontWeight: 700, letterSpacing: '-0.02em' }}>
                {chain.valid ? 'Chain verified intact' : 'Chain integrity broken'}
              </h2>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="ac-btn" onClick={async () => setChain(await client.verifyChain())}>
                Verify
              </button>
              <button
                className="ac-btn primary"
                onClick={async () => {
                  const r = await client.anchorOts();
                  setOtsResult(`Anchored 32-byte Merkle root ${r.merkleRoot.slice(0, 16)}… (${r.status})`);
                }}
              >
                Anchor OpenTimestamps
              </button>
            </div>
          </div>
          <div style={{ fontFamily: 'var(--mono)', fontSize: 11.5, lineHeight: 1.8, color: 'var(--muted)' }}>
            <div>VERSIONS: {chain.totalVersions}</div>
            <div style={{ wordBreak: 'break-all' }}>HEAD: {chain.headHash}</div>
            <div style={{ wordBreak: 'break-all' }}>MERKLE: {chain.merkleRoot}</div>
            <div style={{ marginTop: 10 }}>CLI: <code>node scripts/verify-proof.mjs &lt;entry.proof.json&gt;</code></div>
          </div>
          {otsResult && (
            <div style={{ marginTop: 14, padding: '10px 12px', border: '1px solid var(--ink)', fontFamily: 'var(--mono)', fontSize: 11.5 }}>
              {otsResult}
            </div>
          )}
        </div>
      )}

      {tab === 'mcp' && (
        <div className="ac-grid-2">
          {Object.entries((mcpData.clients as Record<string, { label: string; configPath?: string; command?: string; config: unknown }>) ?? {}).map(([key, item]) => (
            <div key={key} className="ac-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <strong style={{ fontSize: 15 }}>{item.label}</strong>
                <button
                  className="ac-btn"
                  style={{ padding: '4px 10px', fontSize: 11.5 }}
                  onClick={() => void navigator.clipboard.writeText(JSON.stringify(item.config, null, 2))}
                >
                  Copy config
                </button>
              </div>
              {item.configPath && <div className="ac-mono-label" style={{ fontSize: 10, marginBottom: 8 }}>{item.configPath}</div>}
              <pre style={{ padding: 12, border: '1px solid var(--faint)', fontSize: 11, overflowX: 'auto', margin: 0, color: 'var(--muted)' }}>
                {JSON.stringify(item.config, null, 2)}
              </pre>
            </div>
          ))}
        </div>
      )}

      {tab === 'resume' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 820 }}>
          <div className="ac-card">
            <div className="ac-mono-label" style={{ marginBottom: 10 }}>VERIFY CLAIMS AGAINST SEALED RECORD</div>
            <textarea
              className="ac-textarea"
              rows={5}
              style={{ width: '100%', marginBottom: 12 }}
              value={resumeInput}
              onChange={(e) => setResumeInput(e.target.value)}
            />
            <button className="ac-btn primary" onClick={async () => setResumeRes(await client.checkResume(resumeInput))}>
              Verify item by item
            </button>
          </div>

          {resumeRes && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="ac-mono-label">
                {resumeRes.verifiedCount} VERIFIED · {resumeRes.partialCount} PARTIAL · {resumeRes.unverifiedCount} UNVERIFIED
              </div>
              {resumeRes.claims.map((c, idx) => (
                <div key={idx} className="ac-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, alignItems: 'flex-start' }}>
                    <strong style={{ fontSize: 14.5, lineHeight: 1.45 }}>{c.claim}</strong>
                    <span className={`ac-pill ${c.status === 'verified' ? 'green' : c.status === 'partial' ? 'amber' : 'red'}`}>
                      {c.status}
                    </span>
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 6 }}>{c.explanation}</div>
                  {c.citations.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                      {c.citations.map((cit) => (
                        <button key={cit.entryId} className="ac-btn" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={() => onOpenEntry(cit.entryId)}>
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

      {tab === 'themes' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 32 }}>
          <div>
            <div className="ac-mono-label" style={{ marginBottom: 12 }}>THEMES</div>
            <div className="ac-grid-2">
              {APP_THEMES.map((t) => (
                <div
                  key={t.id}
                  className="ac-card"
                  style={{ cursor: 'pointer', borderTopColor: theme === t.id ? 'var(--ink)' : 'var(--hair)' }}
                  onClick={() => onChangeTheme(t.id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: 15 }}>{t.label}</strong>
                    <span className="ac-mono-label">{t.phaseBadge}</span>
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--muted)', marginTop: 6 }}>{t.desc}</div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="ac-mono-label" style={{ marginBottom: 12 }}>DATA PALETTES</div>
            <div className="ac-grid-2">
              {(Object.entries(DATA_PALETTES) as Array<[DataPaletteId, { name: string; colors: string[] }]>).map(([id, p]) => (
                <div
                  key={id}
                  className="ac-card"
                  style={{ cursor: 'pointer', borderTopColor: palette === id ? 'var(--ink)' : 'var(--hair)' }}
                  onClick={() => onChangePalette(id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
                    <strong style={{ fontSize: 15 }}>{p.name}</strong>
                    {palette === id && <span className="ac-mono-label" style={{ color: 'var(--ink)' }}>ACTIVE</span>}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {p.colors.map((hex, i) => (
                      <span key={i} style={{ width: 20, height: 20, background: hex, display: 'inline-block' }} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'spaces' && (
        <div className="ac-grid-2">
          {spaces.map((sp) => (
            <div key={sp.id} className="ac-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong style={{ fontSize: 15 }}>{sp.name}</strong>
                <span className="ac-mono-label">{sp.folderIds.length ? `${sp.folderIds.length} FOLDERS` : 'ALL'}</span>
              </div>
              <p style={{ fontSize: 13, color: 'var(--muted)' }}>{sp.description}</p>
              <button
                className="ac-btn"
                onClick={async () => {
                  const bundle = await client.exportEncryptedSpace(sp.id, 'addycorpus-space-key', 'Aditya');
                  setSpaceExportOut(bundle.slice(0, 240) + '…');
                }}
              >
                Export encrypted space
              </button>
            </div>
          ))}
          {spaceExportOut && (
            <div className="ac-card" style={{ gridColumn: '1 / -1' }}>
              <div className="ac-mono-label" style={{ marginBottom: 8 }}>AES-256-GCM ENCRYPTED BUNDLE</div>
              <code style={{ fontSize: 11, wordBreak: 'break-all', color: 'var(--muted)' }}>{spaceExportOut}</code>
            </div>
          )}
        </div>
      )}

      {tab === 'ai' && settings && (
        <div className="ac-grid-2">
          <div className="ac-card">
            <div className="ac-mono-label" style={{ marginBottom: 12 }}>PROVIDER</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
              {AI_PROVIDERS.map(([id, lbl]) => (
                <button
                  key={id}
                  className={`ac-btn ${settings.aiProvider === id ? 'primary' : ''}`}
                  style={{ padding: '5px 10px' }}
                  onClick={async () => {
                    const next = await client.updateSettings({ aiProvider: id });
                    setSettings(next);
                  }}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <div style={{ fontSize: 13, color: 'var(--muted)', lineHeight: 1.55 }}>
              In No AI Mode, zero requests leave your device. Outbound requests from optional providers are sanitized and logged here.
            </div>
          </div>

          <div className="ac-card">
            <div className="ac-mono-label" style={{ marginBottom: 12 }}>AUDIT LOG ({audit.length})</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 300, overflowY: 'auto' }}>
              {audit.map((a) => (
                <div key={a.id} style={{ borderBottom: '1px solid var(--faint)', paddingBottom: 8, fontSize: 12.5 }}>
                  <div className="ac-mono-label" style={{ fontSize: 10 }}>
                    {a.eventType} · {a.actor} · {a.createdAt.slice(0, 19).replace('T', ' ')}
                  </div>
                  <div style={{ marginTop: 3, color: 'var(--muted)' }}>{a.summary}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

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
