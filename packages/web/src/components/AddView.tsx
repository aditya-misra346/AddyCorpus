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
    setStatusMsg(`Sealed ${total} entries from ${files.length} file(s).`);
    await onRefresh();
  };

  return (
    <div className="ac-scroll-view">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 14 }}>
        <div>
          <div className="ac-mono-label">BRING-IN HUB · {backendMode === 'daemon' ? 'LOCAL DAEMON' : 'BROWSER LOCAL'}</div>
          <h1 className="ac-page-title" style={{ marginTop: 6 }}>Add</h1>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className={`ac-btn ${vaultMode === 'demo' ? 'primary' : ''}`} onClick={() => void onSwitchVaultMode('demo')}>
            Sample record
          </button>
          <button className={`ac-btn ${vaultMode === 'personal' ? 'primary' : ''}`} onClick={() => void onSwitchVaultMode('personal')}>
            Personal vault
          </button>
        </div>
      </div>
      <div className="ac-spectrum-short" />

      {statusMsg && (
        <div style={{ marginBottom: 20, padding: '10px 14px', border: '1px solid var(--ink)', fontSize: 13 }}>
          {statusMsg}
        </div>
      )}

      <div className="ac-grid-2" style={{ marginBottom: 32 }}>
        <div className="ac-card">
          <div className="ac-mono-label" style={{ marginBottom: 12 }}>SEALED CAPTURE</div>
          <input
            className="ac-input"
            style={{ width: '100%', marginBottom: 10 }}
            placeholder="Title"
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
          />
          <textarea
            className="ac-textarea"
            rows={4}
            style={{ width: '100%', marginBottom: 12 }}
            placeholder="Paste a note or conversation. Keys, tokens, and passwords are redacted before storage."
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
                  ? `Sealed "${created.title}"${created.redactionCount ? ` (${created.redactionCount} secret redacted)` : ''}.`
                  : 'Excluded by rule.'
              );
              await onRefresh();
            }}
          >
            Seal entry
          </button>
        </div>

        <div className="ac-card">
          <div className="ac-mono-label" style={{ marginBottom: 12 }}>IMPORT EXPORTS</div>
          <p style={{ fontSize: 13.5, color: 'var(--muted)', marginTop: 0, lineHeight: 1.55 }}>
            ChatGPT, Claude, Gemini, Claude Code JSONL, Obsidian Markdown, Kindle clippings, Discord, Slack, or text.
          </p>
          <label
            style={{
              display: 'block',
              border: '1px solid var(--hair)',
              padding: '24px 16px',
              textAlign: 'center',
              cursor: 'pointer',
              marginBottom: 14,
            }}
          >
            <input
              type="file"
              multiple
              accept=".json,.jsonl,.md,.txt,.csv"
              style={{ display: 'none' }}
              onChange={(e) => void handleFileDrop(e.target.files)}
            />
            <span className="ac-mono-label">CHOOSE FILES TO IMPORT</span>
          </label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <a className="ac-btn" href="https://chatgpt.com/#settings/DataControls" target="_blank" rel="noreferrer">ChatGPT export</a>
            <a className="ac-btn" href="https://claude.ai/settings/data-privacy-controls" target="_blank" rel="noreferrer">Claude export</a>
            <a className="ac-btn" href="https://takeout.google.com" target="_blank" rel="noreferrer">Google Takeout</a>
          </div>
        </div>
      </div>

      <div className="ac-mono-label" style={{ marginBottom: 12 }}>LIVE LOCAL WATCHERS (OFF BY DEFAULT)</div>
      <div className="ac-grid-2" style={{ marginBottom: 32 }}>
        {watchers.map((w) => (
          <div key={w.key} className="ac-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16 }}>
            <div>
              <div style={{ fontSize: 15, fontWeight: 600 }}>{w.label}</div>
              <div style={{ fontSize: 12.5, color: 'var(--muted)', marginTop: 4, lineHeight: 1.45 }}>{w.description}</div>
              <div className="ac-mono-label" style={{ fontSize: 10, marginTop: 6 }}>{w.defaultPath}</div>
            </div>
            <button className={`ac-btn ${w.enabled ? 'primary' : ''}`} onClick={() => void handleToggle(w)}>
              {w.enabled ? 'On' : 'Off'}
            </button>
          </div>
        ))}
      </div>

      <div className="ac-card">
        <div className="ac-mono-label" style={{ marginBottom: 10 }}>CHROME EXTENSION · WEB CAPTURE</div>
        <p style={{ fontSize: 13.5, color: 'var(--muted)', marginTop: 0 }}>
          Load unpacked from <code>packages/extension/</code> and pair with your local daemon token:
        </p>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <code style={{ flex: 1, padding: '8px 10px', border: '1px solid var(--hair)', fontSize: 11.5, overflowX: 'auto' }}>
            {localToken}
          </code>
          <button
            className="ac-btn"
            onClick={() => {
              void navigator.clipboard.writeText(localToken);
              setStatusMsg('Token copied.');
            }}
          >
            Copy
          </button>
        </div>
      </div>
    </div>
  );
};
