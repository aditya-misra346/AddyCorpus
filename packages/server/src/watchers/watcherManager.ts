import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import chokidar, { type FSWatcher } from 'chokidar';
import type { AddyCorpusDB, SourceType } from '@addycorpus/core';
import { ingestStructuredExport } from '../importers/parsers.js';

export interface WatcherDescriptor {
  key: string;
  label: string;
  category: 'ai_cli' | 'vault' | 'exports' | 'macos';
  sourceType: SourceType;
  defaultPath: string;
  detected: boolean;
  enabled: boolean;
  description: string;
}

export class LocalWatcherManager {
  private activeWatchers = new Map<string, FSWatcher>();
  private getDb: () => AddyCorpusDB;
  private onIngested: (info: { sourceKey: string; entryIds: string[] }) => void;

  constructor(
    getDb: () => AddyCorpusDB,
    onIngested: (info: { sourceKey: string; entryIds: string[] }) => void
  ) {
    this.getDb = getDb;
    this.onIngested = onIngested;
  }

  getDescriptors(): WatcherDescriptor[] {
    const home = os.homedir();
    const settings = this.getDb().getSettings();
    const specs: Array<Omit<WatcherDescriptor, 'detected' | 'enabled'>> = [
      {
        key: 'claude_code',
        label: 'Claude Code',
        category: 'ai_cli',
        sourceType: 'claude_code',
        defaultPath: path.join(home, '.claude', 'projects'),
        description: 'Watches ~/.claude/projects/**/*.jsonl for live local Claude Code sessions',
      },
      {
        key: 'codex',
        label: 'Codex CLI',
        category: 'ai_cli',
        sourceType: 'codex',
        defaultPath: path.join(home, '.codex', 'sessions'),
        description: 'Watches ~/.codex/sessions/**/*.jsonl for live Codex transcripts',
      },
      {
        key: 'antigravity',
        label: 'Antigravity',
        category: 'ai_cli',
        sourceType: 'antigravity',
        defaultPath: path.join(home, '.gemini', 'antigravity', 'brain'),
        description: 'Watches local Antigravity conversation artifacts and logs',
      },
      {
        key: 'gemini_cli',
        label: 'Gemini CLI',
        category: 'ai_cli',
        sourceType: 'gemini_cli',
        defaultPath: path.join(home, '.gemini', 'tmp'),
        description: 'Watches local Gemini CLI session transcripts',
      },
      {
        key: 'lm_studio',
        label: 'LM Studio',
        category: 'ai_cli',
        sourceType: 'lm_studio',
        defaultPath: path.join(home, '.lmstudio', 'conversations'),
        description: 'Watches local LM Studio conversation JSON files',
      },
      {
        key: 'obsidian',
        label: 'Local Markdown / Obsidian Vault',
        category: 'vault',
        sourceType: 'obsidian',
        defaultPath: settings.vaultPath,
        description: 'Live bi-directional Markdown vault sync with [[wikilinks]] & backlinks',
      },
      {
        key: 'downloads_exports',
        label: 'Downloads Export Watcher',
        category: 'exports',
        sourceType: 'export',
        defaultPath: path.join(home, 'Downloads'),
        description: 'Detects ChatGPT, Claude, Gemini, Grok, DeepSeek & Kindle exports dropped in ~/Downloads',
      },
      {
        key: 'apple_notes',
        label: 'Apple Notes (macOS opt-in)',
        category: 'macos',
        sourceType: 'apple_notes',
        defaultPath: path.join(home, 'Library', 'Group Containers', 'group.com.apple.notes'),
        description: 'Off by default. Captures local macOS Notes when macOS Automation permission is granted',
      },
      {
        key: 'voice_memos',
        label: 'Voice Memos (macOS opt-in)',
        category: 'macos',
        sourceType: 'voice_memos',
        defaultPath: path.join(home, 'Library', 'Group Containers', 'group.com.apple.VoiceMemos.shared'),
        description: 'Off by default. Indexes local Voice Memo recordings and metadata',
      },
      {
        key: 'safari',
        label: 'Safari Reading List (macOS opt-in)',
        category: 'macos',
        sourceType: 'safari',
        defaultPath: path.join(home, 'Library', 'Safari', 'Bookmarks.plist'),
        description: 'Off by default. Imports saved Reading List articles on macOS',
      },
    ];

    return specs.map((s) => ({
      ...s,
      detected: fs.existsSync(s.defaultPath),
      enabled: Boolean(settings.watchers[s.key]),
    }));
  }

  toggleWatcher(key: string, enabled: boolean, customPath?: string): WatcherDescriptor | null {
    const db = this.getDb();
    const settings = db.getSettings();
    const nextWatchers = { ...settings.watchers, [key]: enabled };
    db.updateSettings({ watchers: nextWatchers });

    const desc = this.getDescriptors().find((d) => d.key === key);
    if (!desc) return null;

    if (!enabled) {
      const existing = this.activeWatchers.get(key);
      if (existing) {
        void existing.close();
        this.activeWatchers.delete(key);
      }
      return { ...desc, enabled: false };
    }

    const watchPath = customPath ?? desc.defaultPath;
    if (!fs.existsSync(watchPath)) {
      db.logAudit('watcher', 'system', `Watcher "${desc.label}" armed (waiting for path ${watchPath})`);
      return { ...desc, enabled: true };
    }

    this.startFsWatcher(key, desc.sourceType, watchPath);
    db.logAudit('watcher', 'system', `Started live watcher for ${desc.label} at ${watchPath}`);
    return { ...desc, enabled: true };
  }

  private startFsWatcher(sourceKey: string, sourceType: SourceType, targetPath: string): void {
    const prev = this.activeWatchers.get(sourceKey);
    if (prev) void prev.close();

    const watcher = chokidar.watch(targetPath, {
      ignoreInitial: true,
      depth: 3,
      awaitWriteFinish: { stabilityThreshold: 400, pollInterval: 100 },
    });

    const handleFile = (filePath: string) => {
      const ext = path.extname(filePath).toLowerCase();
      if (!['.jsonl', '.json', '.md', '.txt'].includes(ext)) return;
      try {
        const stat = fs.statSync(filePath);
        if (stat.size > 8 * 1024 * 1024) return;
        const content = fs.readFileSync(filePath, 'utf8');
        const hash = crypto.createHash('sha256').update(content).digest('hex');
        const db = this.getDb();
        const cursor = db.getWatcherCursor(sourceKey, filePath);
        if (cursor && cursor.contentHash === hash) return;

        const summary = ingestStructuredExport(db, filePath, content, sourceType);
        db.setWatcherCursor(sourceKey, filePath, stat.size, hash);
        if (summary.entryIds.length > 0) {
          this.onIngested({ sourceKey, entryIds: summary.entryIds });
        }
      } catch {
        // Ignore transient file locks
      }
    };

    watcher.on('add', handleFile);
    watcher.on('change', handleFile);
    this.activeWatchers.set(sourceKey, watcher);
  }

  getSecurityEnvironmentStatus(): {
    platform: string;
    dataDirProtected: boolean;
    spotlightExcluded: boolean;
    fileVaultStatus: string;
    cloudSyncWarning: string | null;
  } {
    const settings = this.getDb().getSettings();
    let fileVaultStatus = 'Unknown';
    if (process.platform === 'darwin') {
      try {
        const out = execFileSync('fdesetup', ['status'], { encoding: 'utf8', timeout: 2000 }).trim();
        fileVaultStatus = out;
      } catch {
        fileVaultStatus = 'Unable to query (non-admin shell)';
      }
    }
    const lowerVault = settings.vaultPath.toLowerCase();
    const cloudSyncWarning =
      lowerVault.includes('icloud') || lowerVault.includes('mobile documents') || lowerVault.includes('dropbox')
        ? 'Selected vault sits inside a cloud-synced folder. Move to ~/.addycorpus/vault for strict local-only isolation.'
        : null;

    return {
      platform: process.platform,
      dataDirProtected: true,
      spotlightExcluded: fs.existsSync(path.join(path.dirname(settings.vaultPath), '.metadata_never_index')),
      fileVaultStatus,
      cloudSyncWarning,
    };
  }

  closeAll(): void {
    for (const w of this.activeWatchers.values()) {
      void w.close();
    }
    this.activeWatchers.clear();
  }
}
