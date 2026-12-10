import React, { useEffect, useState } from 'react';
import { client } from '../lib/client';
import type { WatcherDescriptor } from '../lib/types';

export const AddView: React.FC<{
  backendMode: 'daemon' | 'browser';
  vaultMode: 'demo' | 'personal';
  onSwitchVaultMode: (mode: 'demo' | 'personal') => Promise<void>;
  onRefresh: () => Promise<void>;
}> = ({ backendMode, vaultMode, onSwitchVaultMode, onRefresh }) => {
  const [watchers, setWatchers] = useState<WatcherDescriptor[]>([]);
  const [localToken, setLocalToken] = useState('');
  const [quickTitle, setQuickTitle] = useState('');
  const [quickBody, setQuickBody] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const load = async () => {
    const [w, mcp] = await Promise.all([client.getWatchers(), client.getMcpConfigs()]);
    setWatchers(w);
    setLocalToken(String((mcp as { localToken?: string }).localToken ?? ''));
  };

  useEffect(() => {
    void load();
  }, []);

  const handleToggle = async (w: WatcherDescriptor) => {
    await client.toggleWatcher(w.key, !w.enabled);
    await load();
  };

  const handleFileDrop = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    let total = 0;
    for (const f of Array.from(files)) {
      const text = await f.text();
      const res = await client.importFileText(f.name, text);
      total += res.imported;
    }
    setStatusMsg(`Ingested ${total} sealed entries from ${files.length} file(s).`);
    await onRefresh();
  };

  return (
    <div className="ac-scroll-view">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 14 }}>
        <div>
          <div className="ac-mono-label">BRING-IN HUB · ALL CAPTURE SOURCES OFF BY DEFAULT</div>
          <h1 className="ac-page-title" style={{ marginTop: 6 }}>Add to AddyCorpus</h1>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className={`ac-btn ${vaultMode === 'demo' ? 'primary' : ''}`}
            onClick={() => void onSwitchVaultMode('demo')}
          >
            Sample Corpus (Demo)
          </button>
          <button
            className={`ac-btn ${vaultMode === 'personal' ? 'primary' : ''}`}
            onClick={() => void onSwitchVaultMode('personal')}
          >
            My Personal Local Vault
          </button>
        </div>
      </div>
      <p className="ac-page-sub">
        Runtime: <strong>{backendMode === 'daemon' ? 'Local macOS Daemon (127.0.0.1:4190 · SQLite WAL)' : 'Browser-Local Mode (Run `npm run dev` on your Mac for live filesystem watchers & MCP)'}</strong>.
      </p>
      <div className="ac-spectrum-short" />

      {statusMsg && (
        <div className="ac-card" style={{ marginBottom: 18, borderColor: '#7CFF6B' }}>
          <span style={{ color: '#7CFF6B', fontFamily: 'var(--mono)', fontSize: 12 }}>✓ {statusMsg}</span>
        </div>
      )}

      {/* Quick Sealed Capture + Live Secret Redaction Demo */}
      <div className="ac-grid-2" style={{ marginBottom: 24 }}>
        <div className="ac-card">
          <div className="ac-mono-label" style={{ marginBottom: 10 }}>DIRECT SEALED CAPTURE (AUTO-REDACTS SECRETS)</div>
          <input
            className="ac-input"
            style={{ width: '100%', marginBottom: 8 }}
            placeholder="Title (e.g. Sensor calibration insight)"
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
          />
          <textarea
            className="ac-textarea"
            rows={4}
            style={{ width: '100%', marginBottom: 10 }}
            placeholder="Type or paste a note, chat snippet, or test secret like sk-proj-1234567890abcdefghij..."
            value={quickBody}
            onChange={(e) => setQuickBody(e.target.value)}
          />
          <button
            className="ac-btn primary"
            onClick={async () => {
              if (!quickTitle.trim() && !quickBody.trim()) return;
              const created = await client.createEntry({
                title: quickTitle.trim() || 'Quick Capture',
                content: quickBody.trim(),
                kind: 'note',
              });
              setQuickTitle('');
              setQuickBody('');
              setStatusMsg(
                created
                  ? `Sealed "${created.title}" into SHA-256 chain${created.redactionCount ? ` (${created.redactionCount} secret(s) auto-redacted)` : ''}.`
                  : 'Dropped by your exclusion rules.'
              );
              await onRefresh();
            }}
          >
            Seal Into Local Record
          </button>
        </div>

        {/* Drag & Drop Export Importer */}
        <div className="ac-card">
          <div className="ac-mono-label" style={{ marginBottom: 10 }}>IMPORT EXPORTS & FILES</div>
          <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 0 }}>
            Drop ChatGPT / Claude <code>conversations.json</code>, Claude Code <code>.jsonl</code>, Obsidian <code>.md</code>, Kindle <code>My Clippings.txt</code>, Discord/Slack JSON, or plain text.
          </p>
          <label
            style={{
              display: 'block',
              border: '1px dashed var(--hair)',
              padding: '26px 16px',
              textAlign: 'center',
              cursor: 'pointer',
              marginBottom: 12,
            }}
          >
            <input
              type="file"
              multiple
              accept=".json,.jsonl,.md,.txt,.csv"
              style={{ display: 'none' }}
              onChange={(e) => void handleFileDrop(e.target.files)}
            />
            <span className="ac-mono-label">CLICK TO CHOOSE FILES OR DROP EXPORTS</span>
          </label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <a className="ac-btn" href="https://chatgpt.com/#settings/DataControls" target="_blank" rel="noreferrer">Export ChatGPT ↗</a>
            <a className="ac-btn" href="https://claude.ai/settings/data-privacy-controls" target="_blank" rel="noreferrer">Export Claude ↗</a>
            <a className="ac-btn" href="https://takeout.google.com" target="_blank" rel="noreferrer">Export Gemini ↗</a>
          </div>
        </div>
      </div>

      {/* Live Watchers */}
      <div className="ac-mono-label" style={{ marginBottom: 10 }}>
        LIVE LOCAL WATCHERS (AI CLIs · OBSIDIAN VAULT · MACOS OPT-IN)
      </div>
      <div className="ac-grid-2" style={{ marginBottom: 24 }}>
        {watchers.map((w) => (
          <div key={w.key} className="ac-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <strong style={{ fontSize: 14 }}>{w.label}</strong>
                {w.detected && <span className="ac-pill green">DETECTED</span>}
                <span className="ac-pill">{w.category.toUpperCase()}</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>{w.description}</div>
              <div className="ac-mono-label" style={{ fontSize: 10, marginTop: 4 }}>{w.defaultPath}</div>
            </div>
            <button className={`ac-btn ${w.enabled ? 'primary' : ''}`} onClick={() => void handleToggle(w)}>
              {w.enabled ? 'Recording ●' : 'Off'}
            </button>
          </div>
        ))}
      </div>

      {/* Chrome Extension Pairing */}
      <div className="ac-card">
        <div className="ac-mono-label" style={{ marginBottom: 8 }}>CHROME EXTENSION · LIVE WEB CHAT CAPTURE (CLAUDE · CHATGPT · GEMINI · GROK)</div>
        <p style={{ fontSize: 13, color: 'var(--muted)', marginTop: 0 }}>
          Load unpacked extension from <code>packages/extension/</code> in <code>chrome://extensions</code>, then paste your machine-bound local pairing token below:
        </p>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <code style={{ flex: 1, padding: '8px 10px', background: 'var(--bg)', border: '1px solid var(--hair)', fontSize: 11.5, overflowX: 'auto' }}>
            {localToken}
          </code>
          <button
            className="ac-btn"
            onClick={() => {
              void navigator.clipboard.writeText(localToken);
              setStatusMsg('Copied local extension pairing token.');
            }}
          >
            Copy Token
          </button>
        </div>
      </div>
    </div>
  );
};
