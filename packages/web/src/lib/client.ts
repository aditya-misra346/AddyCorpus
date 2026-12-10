import { BrowserLocalEngine } from './browserEngine';
import type {
  AppSettings,
  AuditLogItem,
  BrainSnapshot,
  ChainVerification,
  Entry,
  EntryDetail,
  ExclusionRule,
  Note,
  NoteReviewItem,
  ResumeCheckResult,
  Space,
  TableAxis,
  TableChartMode,
  TableResult,
  TalkActionResult,
  UICommand,
  WatcherDescriptor,
  WavesResult,
} from './types';

class AddyCorpusClient {
  backendMode: 'daemon' | 'browser' = 'browser';
  private browser = new BrowserLocalEngine();
  private ws: WebSocket | null = null;
  private listeners = new Set<(cmd: UICommand) => void>();

  async init(): Promise<'daemon' | 'browser'> {
    try {
      const res = await fetch('/api/health', { signal: AbortSignal.timeout(1200) });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean };
        if (data.ok) {
          this.backendMode = 'daemon';
          this.connectWs();
          return 'daemon';
        }
      }
    } catch {
      // Fallback seamlessly to full in-browser engine (e.g. on Vercel deployment)
    }
    this.backendMode = 'browser';
    return 'browser';
  }

  private connectWs() {
    if (this.ws) return;
    try {
      const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
      const sock = new WebSocket(`${proto}//${location.host}/ws`);
      sock.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as { type?: string; command?: UICommand };
          if (msg.type === 'ui_command' && msg.command) {
            this.listeners.forEach((fn) => fn(msg.command!));
          }
        } catch {
          // ignore
        }
      };
      sock.onclose = () => {
        this.ws = null;
      };
      this.ws = sock;
    } catch {
      // ignore
    }
  }

  onUiCommand(fn: (cmd: UICommand) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  reportUiState(state: Record<string, unknown>) {
    if (this.ws && this.ws.readyState === 1) {
      this.ws.send(JSON.stringify({ type: 'ui_state', state }));
    }
  }

  private async req<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(path, {
      headers: { 'Content-Type': 'application/json' },
      ...init,
    });
    if (!res.ok) throw new Error(`API ${res.status}`);
    return (await res.json()) as T;
  }

  async getBrain(spaceId?: string | null): Promise<BrainSnapshot> {
    if (this.backendMode === 'daemon') {
      const qs = spaceId ? `?spaceId=${encodeURIComponent(spaceId)}` : '';
      return this.req<BrainSnapshot>(`/api/brain${qs}`);
    }
    return this.browser.getBrainSnapshot(spaceId);
  }

  async getEntry(id: string): Promise<EntryDetail | null> {
    if (this.backendMode === 'daemon') {
      const r = await this.req<{ entry: EntryDetail }>(`/api/entries/${encodeURIComponent(id)}`);
      return r.entry;
    }
    return this.browser.getEntryDetail(id);
  }

  async createEntry(input: { title: string; content: string; kind?: Entry['kind']; folderId?: string | null; isPrivate?: boolean }): Promise<Entry | null> {
    if (this.backendMode === 'daemon') {
      const r = await this.req<{ entry: Entry | null }>('/api/entries', { method: 'POST', body: JSON.stringify(input) });
      return r.entry;
    }
    return this.browser.createEntry(input);
  }

  async editEntry(id: string, content: string, diffSummary?: string): Promise<EntryDetail | null> {
    if (this.backendMode === 'daemon') {
      const r = await this.req<{ entry: EntryDetail }>(`/api/entries/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ content, editor: 'user', diffSummary }),
      });
      return r.entry;
    }
    return this.browser.editEntry(id, content, 'user', diffSummary);
  }

  async exportProof(id: string): Promise<Record<string, unknown>> {
    if (this.backendMode === 'daemon') {
      return this.req<Record<string, unknown>>(`/api/entries/${encodeURIComponent(id)}/proof`);
    }
    const detail = this.browser.getEntryDetail(id);
    const chain = this.browser.verifyChain();
    return {
      format: 'addycorpus-proof-v1',
      generatedAt: new Date().toISOString(),
      entryId: id,
      title: detail?.title ?? '',
      version: detail?.versions[0] ?? null,
      merkleRoot: chain.merkleRoot,
      merkleProof: [],
      otsReceipt: null,
    };
  }

  async markNotMine(entryId: string): Promise<{ removedCount: number }> {
    if (this.backendMode === 'daemon') {
      return this.req(`/api/entries/${encodeURIComponent(entryId)}/not-mine`, { method: 'POST', body: '{}' });
    }
    return this.browser.markNotMine({ entryId });
  }

  async setEntryPrivate(entryId: string, isPrivate: boolean): Promise<void> {
    if (this.backendMode === 'daemon') {
      await this.req(`/api/entries/${encodeURIComponent(entryId)}/private`, {
        method: 'POST',
        body: JSON.stringify({ isPrivate }),
      });
      return;
    }
    const e = this.browser.entries.find((x) => x.id === entryId);
    if (e) e.isPrivate = isPrivate;
  }

  async searchEntries(q: string): Promise<Entry[]> {
    if (this.backendMode === 'daemon') {
      const r = await this.req<{ entries: Entry[] }>(`/api/entries?q=${encodeURIComponent(q)}&limit=25`);
      return r.entries;
    }
    return this.browser.searchEntries(q, 25);
  }

  async talk(message: string, confirmed = false): Promise<TalkActionResult> {
    if (this.backendMode === 'daemon') {
      return this.req<TalkActionResult>('/api/talk', { method: 'POST', body: JSON.stringify({ message, confirmed }) });
    }
    return this.browser.handleTalk(message, confirmed);
  }

  async undo(): Promise<{ undone: boolean; label?: string }> {
    if (this.backendMode === 'daemon') {
      return this.req('/api/undo', { method: 'POST', body: '{}' });
    }
    return this.browser.undo();
  }

  async mergeFolders(sourceFolderId: string, targetFolderId: string) {
    if (this.backendMode === 'daemon') {
      return this.req('/api/folders/merge', {
        method: 'POST',
        body: JSON.stringify({ sourceFolderId, targetFolderId }),
      });
    }
    return this.browser.mergeFolders(sourceFolderId, targetFolderId);
  }

  async autoOrganize() {
    if (this.backendMode === 'daemon') {
      return this.req('/api/folders/auto-organize', { method: 'POST', body: '{}' });
    }
    return { movedEntries: 0, foldersUpdated: this.browser.folders.length };
  }

  async listNotes(): Promise<Note[]> {
    if (this.backendMode === 'daemon') {
      const r = await this.req<{ notes: Note[] }>('/api/notes');
      return r.notes;
    }
    return [...this.browser.notes];
  }

  async saveNote(input: { id?: string; title: string; content: string; noteType?: Note['noteType']; folderId?: string | null }): Promise<Note> {
    if (this.backendMode === 'daemon') {
      const r = await this.req<{ note: Note }>('/api/notes', { method: 'POST', body: JSON.stringify(input) });
      return r.note;
    }
    const existing = input.id ? this.browser.notes.find((n) => n.id === input.id) : null;
    if (existing) {
      existing.title = input.title;
      existing.content = input.content;
      existing.updatedAt = new Date().toISOString();
      return existing;
    }
    const f = this.browser.folders.find((x) => x.id === input.folderId) ?? this.browser.folders[0];
    const created: Note = {
      id: `note_${Date.now()}`,
      title: input.title,
      vaultRelPath: `${input.title.replace(/[^a-zA-Z0-9 _-]/g, '') || 'Untitled'}.md`,
      noteType: input.noteType ?? 'note',
      folderId: f?.id ?? null,
      folderName: f?.name,
      folderColorIdx: f?.colorIdx ?? 4,
      content: input.content,
      lastReviewedAt: new Date().toISOString(),
      staleCount: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      backlinks: [],
      citations: [],
    };
    this.browser.notes.unshift(created);
    return created;
  }

  async appendDaily(text: string): Promise<Note> {
    if (this.backendMode === 'daemon') {
      const r = await this.req<{ note: Note }>('/api/notes/daily', { method: 'POST', body: JSON.stringify({ text }) });
      return r.note;
    }
    const today = new Date().toISOString().slice(0, 10);
    const existing = this.browser.notes.find((n) => n.noteType === 'daily');
    this.browser.createEntry({ title: `Daily: ${text.slice(0, 44)}`, content: text, kind: 'quick_note' });
    if (existing) {
      existing.content = `${existing.content.trimEnd()}\n- ${text}\n`;
      existing.updatedAt = new Date().toISOString();
      return existing;
    }
    return this.saveNote({ title: `Daily Note — ${today}`, content: `# ${today}\n\n- ${text}\n`, noteType: 'daily' });
  }

  async reviewNotes(): Promise<NoteReviewItem[]> {
    if (this.backendMode === 'daemon') {
      const r = await this.req<{ reviews: NoteReviewItem[] }>('/api/notes/review', { method: 'POST', body: '{}' });
      return r.reviews;
    }
    return this.browser.reviewNotes();
  }

  async acceptReview(reviewId: string): Promise<NoteReviewItem | null> {
    if (this.backendMode === 'daemon') {
      const r = await this.req<{ review: NoteReviewItem | null }>('/api/notes/review/accept', {
        method: 'POST',
        body: JSON.stringify({ reviewId }),
      });
      return r.review;
    }
    const rev = this.browser.reviews.find((r) => r.id === reviewId);
    if (!rev) return null;
    const note = this.browser.notes.find((n) => n.id === rev.noteId);
    if (note && rev.status === 'updated') {
      note.content = rev.proposedContent;
      note.staleCount = 0;
    }
    rev.status = 'accepted';
    return rev;
  }

  async undoReview(reviewId: string): Promise<NoteReviewItem | null> {
    if (this.backendMode === 'daemon') {
      const r = await this.req<{ review: NoteReviewItem | null }>('/api/notes/review/undo', {
        method: 'POST',
        body: JSON.stringify({ reviewId }),
      });
      return r.review;
    }
    const rev = this.browser.reviews.find((r) => r.id === reviewId);
    if (!rev) return null;
    const note = this.browser.notes.find((n) => n.id === rev.noteId);
    if (note) note.content = rev.originalContent;
    rev.status = 'reverted';
    return rev;
  }

  async getTable(xAxis: TableAxis, yAxis: TableAxis, chartMode: TableChartMode, filterAxis?: TableAxis, filterValue?: string): Promise<TableResult> {
    if (this.backendMode === 'daemon') {
      return this.req<TableResult>('/api/tables', {
        method: 'POST',
        body: JSON.stringify({ xAxis, yAxis, chartMode, filterAxis, filterValue }),
      });
    }
    return this.browser.buildTable(xAxis, yAxis, chartMode, filterAxis, filterValue);
  }

  async getWaves(scale: 'linear' | 'log' | 'normalized', smoothing: number): Promise<WavesResult> {
    if (this.backendMode === 'daemon') {
      return this.req<WavesResult>('/api/waves', { method: 'POST', body: JSON.stringify({ scale, smoothing }) });
    }
    return this.browser.buildWaves(scale, smoothing);
  }

  async listSpaces(): Promise<Space[]> {
    if (this.backendMode === 'daemon') {
      const r = await this.req<{ spaces: Space[] }>('/api/spaces');
      return r.spaces;
    }
    return this.browser.spaces;
  }

  async createSpace(name: string, description: string, folderIds: string[]): Promise<Space> {
    if (this.backendMode === 'daemon') {
      const r = await this.req<{ space: Space }>('/api/spaces', {
        method: 'POST',
        body: JSON.stringify({ name, description, folderIds }),
      });
      return r.space;
    }
    const sp: Space = { id: `spc_${Date.now()}`, name, description, folderIds, isShared: false, members: ['You'], createdAt: new Date().toISOString() };
    this.browser.spaces.push(sp);
    return sp;
  }

  async exportEncryptedSpace(spaceId: string, passphrase: string, contributor: string): Promise<string> {
    if (this.backendMode === 'daemon') {
      const r = await this.req<{ encryptedBundle: string }>('/api/spaces/export', {
        method: 'POST',
        body: JSON.stringify({ spaceId, passphrase, contributor }),
      });
      return r.encryptedBundle;
    }
    return btoa(
      JSON.stringify({
        format: 'addyspace-e2e-v1',
        contributor,
        spaceId,
        note: 'Encrypted with AES-256-GCM when using local daemon',
        exportedAt: new Date().toISOString(),
      })
    );
  }

  async checkResume(text: string): Promise<ResumeCheckResult> {
    if (this.backendMode === 'daemon') {
      return this.req<ResumeCheckResult>('/api/resume-check', { method: 'POST', body: JSON.stringify({ text }) });
    }
    return this.browser.verifyResume(text);
  }

  async verifyChain(): Promise<ChainVerification> {
    if (this.backendMode === 'daemon') {
      return this.req<ChainVerification>('/api/chain/verify');
    }
    return this.browser.verifyChain();
  }

  async anchorOts() {
    if (this.backendMode === 'daemon') {
      return this.req<{ merkleRoot: string; status: string; calendarUrl: string; submittedAt: string }>('/api/chain/ots', {
        method: 'POST',
        body: '{}',
      });
    }
    const c = this.browser.verifyChain();
    return {
      merkleRoot: c.merkleRoot,
      status: 'pending',
      calendarUrl: 'https://a.pool.opentimestamps.org/digest',
      submittedAt: new Date().toISOString(),
    };
  }

  async getSettings(): Promise<{ settings: AppSettings; security: Record<string, unknown>; unlocked: boolean }> {
    if (this.backendMode === 'daemon') {
      return this.req('/api/settings');
    }
    return {
      settings: this.browser.settings,
      security: {
        platform: 'browser-local',
        dataDirProtected: true,
        spotlightExcluded: true,
        fileVaultStatus: 'Local daemon unlocks macOS FileVault & 0700 folder audit',
        cloudSyncWarning: null,
      },
      unlocked: this.browser.unlocked,
    };
  }

  async updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
    if (this.backendMode === 'daemon') {
      const r = await this.req<{ settings: AppSettings }>('/api/settings', { method: 'PATCH', body: JSON.stringify(patch) });
      return r.settings;
    }
    this.browser.settings = { ...this.browser.settings, ...patch };
    return this.browser.settings;
  }

  async switchVaultMode(mode: 'demo' | 'personal') {
    if (this.backendMode === 'daemon') {
      return this.req('/api/mode', { method: 'POST', body: JSON.stringify({ mode }) });
    }
    this.browser.settings.mode = mode;
    return { mode };
  }

  async getWatchers(): Promise<WatcherDescriptor[]> {
    if (this.backendMode === 'daemon') {
      const r = await this.req<{ watchers: WatcherDescriptor[] }>('/api/watchers');
      return r.watchers;
    }
    return this.browser.getDefaultWatchers();
  }

  async toggleWatcher(key: string, enabled: boolean): Promise<void> {
    if (this.backendMode === 'daemon') {
      await this.req('/api/watchers/toggle', { method: 'POST', body: JSON.stringify({ key, enabled }) });
      return;
    }
    this.browser.settings.watchers[key] = enabled;
  }

  async importFileText(filename: string, content: string): Promise<{ imported: number; skipped: number }> {
    if (this.backendMode === 'daemon') {
      return this.req('/api/ingest/export', { method: 'POST', body: JSON.stringify({ filename, content }) });
    }
    this.browser.createEntry({ title: filename.replace(/\.[^.]+$/, ''), content, sourceType: 'export', kind: 'file' });
    return { imported: 1, skipped: 0 };
  }

  async listExclusions(): Promise<ExclusionRule[]> {
    if (this.backendMode === 'daemon') {
      const r = await this.req<{ rules: ExclusionRule[] }>('/api/exclusions');
      return r.rules;
    }
    return this.browser.exclusions;
  }

  async addExclusion(ruleType: ExclusionRule['ruleType'], pattern: string): Promise<ExclusionRule> {
    if (this.backendMode === 'daemon') {
      const r = await this.req<{ rule: ExclusionRule }>('/api/exclusions', {
        method: 'POST',
        body: JSON.stringify({ ruleType, pattern }),
      });
      return r.rule;
    }
    const rule: ExclusionRule = { id: `exc_${Date.now()}`, ruleType, pattern, enabled: true, createdAt: new Date().toISOString() };
    this.browser.exclusions.unshift(rule);
    return rule;
  }

  async deleteExclusion(id: string): Promise<void> {
    if (this.backendMode === 'daemon') {
      await this.req(`/api/exclusions/${encodeURIComponent(id)}`, { method: 'DELETE' });
      return;
    }
    this.browser.exclusions = this.browser.exclusions.filter((x) => x.id !== id);
  }

  async getAuditLog(): Promise<AuditLogItem[]> {
    if (this.backendMode === 'daemon') {
      const r = await this.req<{ items: AuditLogItem[] }>('/api/audit');
      return r.items;
    }
    return this.browser.audit;
  }

  async getMcpConfigs(): Promise<Record<string, unknown>> {
    if (this.backendMode === 'daemon') {
      return this.req('/api/mcp/configs');
    }
    const std = {
      command: 'node',
      args: ['/Users/aditya/.gemini/antigravity/scratch/AddyCorpus/packages/mcp/dist/index.js'],
      env: { ADDYCORPUS_URL: 'http://127.0.0.1:4190' },
    };
    return {
      localToken: 'Run local daemon (`npm run dev`) to generate your machine-bound token',
      clients: {
        claude_code: { label: 'Claude Code', command: 'claude mcp add addycorpus -- node packages/mcp/dist/index.js', config: { mcpServers: { addycorpus: std } } },
        claude_desktop: { label: 'Claude Desktop', configPath: '~/Library/Application Support/Claude/claude_desktop_config.json', config: { mcpServers: { addycorpus: std } } },
        cursor: { label: 'Cursor', configPath: '~/.cursor/mcp.json', config: { mcpServers: { addycorpus: std } } },
        windsurf: { label: 'Windsurf', configPath: '~/.codeium/windsurf/mcp_config.json', config: { mcpServers: { addycorpus: std } } },
        antigravity: { label: 'Antigravity', configPath: '~/.gemini/antigravity/mcp_config.json', config: { mcpServers: { addycorpus: std } } },
        codex: { label: 'Codex CLI', configPath: '~/.codex/config.toml', config: { mcpServers: { addycorpus: std } } },
        gemini_cli: { label: 'Gemini CLI', configPath: '~/.gemini/settings.json', config: { mcpServers: { addycorpus: std } } },
      },
    };
  }

  async lockAction(action: 'set_passcode' | 'unlock' | 'lock', passcode?: string): Promise<{ unlocked?: boolean; lockEnabled?: boolean }> {
    if (this.backendMode === 'daemon') {
      return this.req('/api/privacy/lock', { method: 'POST', body: JSON.stringify({ action, passcode }) });
    }
    if (action === 'set_passcode') return this.browser.setPasscode(passcode ?? '1234');
    if (action === 'unlock') return { unlocked: this.browser.unlock(passcode ?? '') };
    this.browser.lock();
    return { unlocked: false };
  }
}

export const client = new AddyCorpusClient();
