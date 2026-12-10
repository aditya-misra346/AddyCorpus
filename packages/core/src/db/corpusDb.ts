import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  GENESIS_HASH,
  computeMerkleProof,
  computeMerkleRoot,
  computeVersionHash,
  submitOpenTimestampsDigest,
} from '../crypto/chain.js';
import {
  decryptPayload,
  detectThirdPartyHealth,
  encryptPayload,
  hashPasscode,
  redactSecrets,
  sanitizeForOutbound,
  verifyPasscode,
} from '../privacy/redactor.js';
import {
  computeLocalEmbedding,
  computeSpatialCoordinates,
  cosineSimilarity,
  decodeEmbedding,
  diffWords,
  encodeEmbedding,
  extractTopKeywords,
  tokenize,
} from '../search/embeddings.js';
import { SAMPLE_FOLDERS, generateSampleEntries, generateSampleNotes } from '../seed/sampleCorpus.js';
import type {
  AppSettings,
  AuditLogItem,
  BrainSnapshot,
  ChainVerification,
  Entry,
  EntryDetail,
  EntryKind,
  EntryVersion,
  ExclusionRule,
  Folder,
  Note,
  NoteCitation,
  NoteReviewItem,
  NoteType,
  ProofBundle,
  ResumeCheckResult,
  ResumeClaimResult,
  SourceType,
  Space,
  SpeakerType,
  TableAxis,
  TableChartMode,
  TableQuery,
  TableResult,
  TagSchema,
  TimelineBucket,
  WavesQuery,
  WavesResult,
} from '../types.js';

export interface CreateEntryInput {
  id?: string;
  kind?: EntryKind;
  title: string;
  content: string;
  sourceType?: SourceType;
  sourceUri?: string;
  threadId?: string | null;
  folderId?: string | null;
  speaker?: SpeakerType;
  editor?: string;
  createdAt?: string;
  tags?: string[];
  isPrivate?: boolean;
}

export interface TalkActionResult {
  reply: string;
  chipText: string;
  actionType: string;
  requiresConfirmation?: boolean;
  confirmationPrompt?: string;
  uiCommand?: {
    type:
      | 'show_brain'
      | 'show_table'
      | 'show_waves'
      | 'open_entry'
      | 'open_review'
      | 'pulse_nodes'
      | 'banner'
      | 'refresh';
    payload: Record<string, unknown>;
    undoActionId?: string;
  };
  data?: unknown;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function ensureProtectedDataDir(baseDir?: string): string {
  const dir = baseDir ?? path.join(os.homedir(), '.addycorpus');
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  try {
    fs.chmodSync(dir, 0o700);
  } catch {
    // Ignore chmod error on non-POSIX filesystems
  }
  const neverIndex = path.join(dir, '.metadata_never_index');
  if (!fs.existsSync(neverIndex)) {
    fs.writeFileSync(neverIndex, '', { mode: 0o600 });
  }
  const vaultDir = path.join(dir, 'vault');
  fs.mkdirSync(vaultDir, { recursive: true, mode: 0o700 });
  return dir;
}

export class AddyCorpusDB {
  readonly dbPath: string;
  readonly vaultPath: string;
  private db: DatabaseSync;
  private hasFts5 = false;
  private unlockedPasscode: string | null = null;
  private pendingReviews = new Map<string, NoteReviewItem>();
  private lastUndoAction: {
    id: string;
    label: string;
    kind: 'folder_snapshot' | 'view_only' | 'note_review' | 'not_mine';
    payload: Record<string, unknown>;
  } | null = null;

  constructor(dbPath: string, vaultPath?: string) {
    this.dbPath = dbPath;
    if (dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(dbPath), { recursive: true, mode: 0o700 });
    }
    this.vaultPath =
      vaultPath ??
      (dbPath === ':memory:'
        ? path.join(os.tmpdir(), `addycorpus-vault-${crypto.randomBytes(4).toString('hex')}`)
        : path.join(path.dirname(dbPath), 'vault'));
    fs.mkdirSync(this.vaultPath, { recursive: true });

    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initSchema();
  }

  close(): void {
    this.db.close();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS kv_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS folders (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        color_idx INTEGER NOT NULL DEFAULT 0,
        parent_id TEXT,
        description TEXT NOT NULL DEFAULT '',
        is_archived INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS folder_snapshots (
        id TEXT PRIMARY KEY,
        reason TEXT NOT NULL,
        snapshot_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS entries (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL DEFAULT 'note',
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        source_type TEXT NOT NULL DEFAULT 'manual',
        source_uri TEXT NOT NULL DEFAULT '',
        thread_id TEXT,
        folder_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        is_private INTEGER NOT NULL DEFAULT 0,
        is_not_mine INTEGER NOT NULL DEFAULT 0,
        is_health_holdback INTEGER NOT NULL DEFAULT 0,
        speaker TEXT NOT NULL DEFAULT 'human',
        editor TEXT NOT NULL DEFAULT 'user',
        current_version INTEGER NOT NULL DEFAULT 1,
        entry_hash TEXT NOT NULL,
        embedding BLOB,
        brain_x REAL NOT NULL DEFAULT 0,
        brain_y REAL NOT NULL DEFAULT 0,
        brain_z REAL NOT NULL DEFAULT 0,
        cluster_x REAL NOT NULL DEFAULT 0,
        cluster_y REAL NOT NULL DEFAULT 0,
        cluster_z REAL NOT NULL DEFAULT 0,
        region TEXT NOT NULL DEFAULT 'cortex',
        redaction_count INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS entry_versions (
        seq INTEGER PRIMARY KEY AUTOINCREMENT,
        id TEXT UNIQUE NOT NULL,
        entry_id TEXT NOT NULL,
        version_num INTEGER NOT NULL,
        content TEXT NOT NULL,
        speaker TEXT NOT NULL,
        editor TEXT NOT NULL,
        diff_summary TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        prev_hash TEXT NOT NULL,
        entry_hash TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS entry_tags (
        entry_id TEXT NOT NULL,
        tag TEXT NOT NULL,
        schema_id TEXT NOT NULL DEFAULT 'default',
        PRIMARY KEY (entry_id, tag)
      );

      CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        vault_rel_path TEXT NOT NULL,
        note_type TEXT NOT NULL DEFAULT 'note',
        folder_id TEXT,
        content TEXT NOT NULL,
        last_reviewed_at TEXT NOT NULL,
        stale_count INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS note_citations (
        id TEXT PRIMARY KEY,
        note_id TEXT NOT NULL,
        line_num INTEGER NOT NULL,
        entry_id TEXT NOT NULL,
        entry_title TEXT NOT NULL,
        entry_version INTEGER NOT NULL DEFAULT 1,
        excerpt TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS spaces (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        folder_ids_json TEXT NOT NULL DEFAULT '[]',
        is_shared INTEGER NOT NULL DEFAULT 0,
        members_json TEXT NOT NULL DEFAULT '["You"]',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS tag_schemas (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        tags_json TEXT NOT NULL DEFAULT '[]',
        accuracy_score REAL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS exclusion_rules (
        id TEXT PRIMARY KEY,
        rule_type TEXT NOT NULL,
        pattern TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS watcher_cursors (
        source_key TEXT NOT NULL,
        file_path TEXT NOT NULL,
        byte_offset INTEGER NOT NULL DEFAULT 0,
        content_hash TEXT NOT NULL DEFAULT '',
        updated_at TEXT NOT NULL,
        PRIMARY KEY (source_key, file_path)
      );

      CREATE TABLE IF NOT EXISTS ots_receipts (
        id TEXT PRIMARY KEY,
        merkle_root TEXT NOT NULL,
        calendar_url TEXT NOT NULL,
        status TEXT NOT NULL,
        receipt_b64 TEXT NOT NULL,
        submitted_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS audit_log (
        id TEXT PRIMARY KEY,
        event_type TEXT NOT NULL,
        actor TEXT NOT NULL,
        summary TEXT NOT NULL,
        details_json TEXT NOT NULL DEFAULT '{}',
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_entries_folder ON entries(folder_id);
      CREATE INDEX IF NOT EXISTS idx_entries_created ON entries(created_at);
      CREATE INDEX IF NOT EXISTS idx_versions_entry ON entry_versions(entry_id);
    `);

    try {
      this.db.exec(`
        CREATE VIRTUAL TABLE IF NOT EXISTS entries_fts USING fts5(
          entry_id UNINDEXED,
          title,
          content
        );
      `);
      this.hasFts5 = true;
    } catch {
      this.hasFts5 = false;
    }

    // Ensure default settings and default tag schema exist
    const countSchemas = this.db.prepare('SELECT COUNT(*) as c FROM tag_schemas').get() as { c: number };
    if (countSchemas.c === 0) {
      this.createTagSchema(
        'Default MindCorpus Schema',
        'Built-in cross-domain concepts, projects, and action signals',
        ['research', 'hardware', 'firmware', 'analysis', 'practice', 'training', 'seminar', 'decision', 'budget', 'calibration']
      );
      this.createTagSchema(
        'Research & Claims',
        'Academic verification schema separating claims, methods, evidence, and open questions',
        ['claim', 'evidence', 'methodology', 'ablation', 'citation', 'open-question']
      );
    }

    const countSpaces = this.db.prepare('SELECT COUNT(*) as c FROM spaces').get() as { c: number };
    if (countSpaces.c === 0) {
      this.createSpace('All Mind', 'Your complete local record across every folder', [], false, ['You']);
    }
  }

  // -------------------- SETTINGS & SECURITY --------------------

  getSettings(): AppSettings {
    const defaults: AppSettings = {
      mode: this.dbPath.includes('demo') ? 'demo' : 'personal',
      theme: 'phase1_black',
      palette: 'spectrum',
      aiProvider: 'none',
      aiModel: '',
      aiEndpoint: 'http://127.0.0.1:11434',
      vaultPath: this.vaultPath,
      otsEnabled: false,
      lockEnabled: false,
      redactionEnabled: true,
      healthHoldbackEnabled: true,
      watchers: {
        claude_code: false,
        codex: false,
        antigravity: false,
        gemini_cli: false,
        lm_studio: false,
        obsidian: false,
        downloads_exports: false,
        apple_notes: false,
        voice_memos: false,
        calendar: false,
        reminders: false,
        safari: false,
      },
    };
    const row = this.db.prepare("SELECT value FROM kv_settings WHERE key = 'app_settings'").get() as
      | { value: string }
      | undefined;
    if (!row) return defaults;
    try {
      const parsed = JSON.parse(row.value) as Partial<AppSettings>;
      return {
        ...defaults,
        ...parsed,
        watchers: { ...defaults.watchers, ...(parsed.watchers ?? {}) },
      };
    } catch {
      return defaults;
    }
  }

  updateSettings(patch: Partial<AppSettings>): AppSettings {
    const current = this.getSettings();
    const next: AppSettings = {
      ...current,
      ...patch,
      watchers: { ...current.watchers, ...(patch.watchers ?? {}) },
    };
    this.db
      .prepare("INSERT OR REPLACE INTO kv_settings (key, value) VALUES ('app_settings', ?)")
      .run(JSON.stringify(next));
    return next;
  }

  setPasscode(passcode: string): { lockEnabled: boolean } {
    const { hash, salt } = hashPasscode(passcode);
    this.db
      .prepare("INSERT OR REPLACE INTO kv_settings (key, value) VALUES ('lock_creds', ?)")
      .run(JSON.stringify({ hash, salt }));
    this.unlockedPasscode = passcode;
    this.updateSettings({ lockEnabled: true });
    return { lockEnabled: true };
  }

  unlockWithPasscode(passcode: string): boolean {
    const row = this.db.prepare("SELECT value FROM kv_settings WHERE key = 'lock_creds'").get() as
      | { value: string }
      | undefined;
    if (!row) {
      this.unlockedPasscode = passcode;
      return true;
    }
    const { hash, salt } = JSON.parse(row.value) as { hash: string; salt: string };
    const ok = verifyPasscode(passcode, hash, salt);
    if (ok) this.unlockedPasscode = passcode;
    return ok;
  }

  lockPrivateVault(): void {
    this.unlockedPasscode = null;
  }

  isUnlocked(): boolean {
    const settings = this.getSettings();
    if (!settings.lockEnabled) return true;
    return this.unlockedPasscode !== null;
  }

  // -------------------- AUDIT LOG --------------------

  logAudit(
    eventType: AuditLogItem['eventType'],
    actor: string,
    summary: string,
    details: Record<string, unknown> = {}
  ): void {
    const id = `aud_${crypto.randomBytes(6).toString('hex')}`;
    this.db
      .prepare(
        `INSERT INTO audit_log (id, event_type, actor, summary, details_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(id, eventType, actor, summary, JSON.stringify(details), new Date().toISOString());
  }

  getAuditLog(limit = 60, eventType?: string): AuditLogItem[] {
    const rows = eventType
      ? (this.db
          .prepare('SELECT * FROM audit_log WHERE event_type = ? ORDER BY created_at DESC LIMIT ?')
          .all(eventType, limit) as Record<string, unknown>[])
      : (this.db
          .prepare('SELECT * FROM audit_log ORDER BY created_at DESC LIMIT ?')
          .all(limit) as Record<string, unknown>[]);
    return rows.map((r) => ({
      id: String(r.id),
      eventType: String(r.event_type) as AuditLogItem['eventType'],
      actor: String(r.actor),
      summary: String(r.summary),
      details: JSON.parse(String(r.details_json || '{}')) as Record<string, unknown>,
      createdAt: String(r.created_at),
    }));
  }

  // -------------------- EXCLUSION RULES --------------------

  listExclusionRules(): ExclusionRule[] {
    const rows = this.db.prepare('SELECT * FROM exclusion_rules ORDER BY created_at DESC').all() as Record<
      string,
      unknown
    >[];
    return rows.map((r) => ({
      id: String(r.id),
      ruleType: String(r.rule_type) as ExclusionRule['ruleType'],
      pattern: String(r.pattern),
      enabled: Boolean(r.enabled),
      createdAt: String(r.created_at),
    }));
  }

  addExclusionRule(ruleType: ExclusionRule['ruleType'], pattern: string): ExclusionRule {
    const id = `exc_${crypto.randomBytes(5).toString('hex')}`;
    const createdAt = new Date().toISOString();
    this.db
      .prepare(
        'INSERT INTO exclusion_rules (id, rule_type, pattern, enabled, created_at) VALUES (?, ?, ?, 1, ?)'
      )
      .run(id, ruleType, pattern, createdAt);
    this.logAudit('redaction', 'user', `Added exclusion rule (${ruleType}: ${pattern})`, { ruleType, pattern });
    return { id, ruleType, pattern, enabled: true, createdAt };
  }

  deleteExclusionRule(id: string): void {
    this.db.prepare('DELETE FROM exclusion_rules WHERE id = ?').run(id);
  }

  isExcluded(input: { sourceType?: string; sourceUri?: string; title?: string; content?: string }): boolean {
    const rules = this.listExclusionRules().filter((r) => r.enabled);
    const hay = `${input.title ?? ''} ${input.content ?? ''}`.toLowerCase();
    for (const rule of rules) {
      const p = rule.pattern.toLowerCase();
      if (rule.ruleType === 'source' && (input.sourceType ?? '').toLowerCase() === p) return true;
      if (rule.ruleType === 'folder_path' && (input.sourceUri ?? '').toLowerCase().includes(p)) return true;
      if (rule.ruleType === 'keyword' && hay.includes(p)) return true;
      if (rule.ruleType === 'regex') {
        try {
          if (new RegExp(rule.pattern, 'i').test(hay)) return true;
        } catch {
          // ignore malformed regex
        }
      }
    }
    return false;
  }

  // -------------------- FOLDERS & SNAPSHOT ROLLBACK --------------------

  listFolders(includeArchived = false): Folder[] {
    const where = includeArchived ? '' : 'WHERE f.is_archived = 0';
    const rows = this.db
      .prepare(
        `SELECT f.*,
          (SELECT COUNT(*) FROM entries e WHERE e.folder_id = f.id AND e.is_not_mine = 0) AS entry_count
         FROM folders f
         ${where}
         ORDER BY entry_count DESC, f.name ASC`
      )
      .all() as Record<string, unknown>[];
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      colorIdx: Number(r.color_idx),
      parentId: r.parent_id ? String(r.parent_id) : null,
      description: String(r.description ?? ''),
      isArchived: Boolean(r.is_archived),
      entryCount: Number(r.entry_count ?? 0),
      createdAt: String(r.created_at),
    }));
  }

  createFolder(name: string, colorIdx?: number, description = '', idOverride?: string): Folder {
    const existing = this.listFolders(true);
    const id = idOverride ?? `fld_${crypto.randomBytes(5).toString('hex')}`;
    const cIdx = colorIdx ?? existing.length % 8;
    const createdAt = new Date().toISOString();
    this.db
      .prepare(
        `INSERT OR IGNORE INTO folders (id, name, color_idx, parent_id, description, is_archived, created_at)
         VALUES (?, ?, ?, NULL, ?, 0, ?)`
      )
      .run(id, name, cIdx, description, createdAt);
    return (
      this.listFolders(true).find((f) => f.id === id) ?? {
        id,
        name,
        colorIdx: cIdx,
        parentId: null,
        description,
        isArchived: false,
        entryCount: 0,
        createdAt,
      }
    );
  }

  updateFolder(id: string, patch: { name?: string; colorIdx?: number; description?: string }): Folder | null {
    const cur = this.listFolders(true).find((f) => f.id === id);
    if (!cur) return null;
    this.db
      .prepare('UPDATE folders SET name = ?, color_idx = ?, description = ? WHERE id = ?')
      .run(patch.name ?? cur.name, patch.colorIdx ?? cur.colorIdx, patch.description ?? cur.description, id);
    return this.listFolders(true).find((f) => f.id === id) ?? null;
  }

  saveFolderSnapshot(reason: string): string {
    const snapId = `snap_${crypto.randomBytes(5).toString('hex')}`;
    const folders = this.db.prepare('SELECT * FROM folders').all();
    const assignments = this.db.prepare('SELECT id, folder_id FROM entries').all();
    const noteAssignments = this.db.prepare('SELECT id, folder_id FROM notes').all();
    this.db
      .prepare('INSERT INTO folder_snapshots (id, reason, snapshot_json, created_at) VALUES (?, ?, ?, ?)')
      .run(snapId, reason, JSON.stringify({ folders, assignments, noteAssignments }), new Date().toISOString());
    return snapId;
  }

  restoreFolderSnapshot(snapshotId?: string): { restored: boolean; reason?: string } {
    const row = snapshotId
      ? (this.db.prepare('SELECT * FROM folder_snapshots WHERE id = ?').get(snapshotId) as
          | Record<string, unknown>
          | undefined)
      : (this.db.prepare('SELECT * FROM folder_snapshots ORDER BY created_at DESC LIMIT 1').get() as
          | Record<string, unknown>
          | undefined);
    if (!row) return { restored: false };
    const snap = JSON.parse(String(row.snapshot_json)) as {
      folders: Array<Record<string, unknown>>;
      assignments: Array<{ id: string; folder_id: string | null }>;
      noteAssignments: Array<{ id: string; folder_id: string | null }>;
    };

    this.db.exec('BEGIN');
    try {
      this.db.exec('DELETE FROM folders');
      const insF = this.db.prepare(
        `INSERT INTO folders (id, name, color_idx, parent_id, description, is_archived, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      );
      for (const f of snap.folders) {
        insF.run(
          String(f.id),
          String(f.name),
          Number(f.color_idx),
          f.parent_id ? String(f.parent_id) : null,
          String(f.description ?? ''),
          Number(f.is_archived ?? 0),
          String(f.created_at)
        );
      }
      const updE = this.db.prepare('UPDATE entries SET folder_id = ? WHERE id = ?');
      for (const a of snap.assignments) {
        updE.run(a.folder_id, a.id);
      }
      const updN = this.db.prepare('UPDATE notes SET folder_id = ? WHERE id = ?');
      for (const n of snap.noteAssignments) {
        updN.run(n.folder_id, n.id);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    this.recomputeAllSpatialCoordinates();
    return { restored: true, reason: String(row.reason) };
  }

  mergeFolders(
    sourceFolderId: string,
    targetFolderId: string
  ): { mergedCount: number; snapshotId: string; targetFolder: Folder | null } {
    const snapId = this.saveFolderSnapshot(`Merge ${sourceFolderId} into ${targetFolderId}`);
    const countRow = this.db
      .prepare('SELECT COUNT(*) as c FROM entries WHERE folder_id = ? AND is_not_mine = 0')
      .get(sourceFolderId) as { c: number };
    this.db.prepare('UPDATE entries SET folder_id = ? WHERE folder_id = ?').run(targetFolderId, sourceFolderId);
    this.db.prepare('UPDATE notes SET folder_id = ? WHERE folder_id = ?').run(targetFolderId, sourceFolderId);
    this.db.prepare('UPDATE folders SET is_archived = 1 WHERE id = ?').run(sourceFolderId);
    this.recomputeAllSpatialCoordinates();

    this.lastUndoAction = {
      id: snapId,
      label: `Merged folders`,
      kind: 'folder_snapshot',
      payload: { snapshotId: snapId },
    };
    return {
      mergedCount: countRow.c,
      snapshotId: snapId,
      targetFolder: this.listFolders(false).find((f) => f.id === targetFolderId) ?? null,
    };
  }

  // -------------------- ENTRIES & APPEND-ONLY CHAIN --------------------

  private getHeadHash(): string {
    const row = this.db
      .prepare('SELECT entry_hash FROM entry_versions ORDER BY seq DESC LIMIT 1')
      .get() as { entry_hash: string } | undefined;
    return row?.entry_hash ?? GENESIS_HASH;
  }

  private getFolderColor(folderId: string | null): number {
    if (!folderId) return 4;
    const row = this.db.prepare('SELECT color_idx FROM folders WHERE id = ?').get(folderId) as
      | { color_idx: number }
      | undefined;
    return row?.color_idx ?? 4;
  }

  private inferFolderId(text: string): string | null {
    const folders = this.listFolders(false);
    if (folders.length === 0) return null;
    const qEmb = computeLocalEmbedding(text);
    let bestId: string | null = folders[0].id;
    let bestScore = -1;
    for (const f of folders) {
      const fEmb = computeLocalEmbedding(`${f.name} ${f.description}`);
      const score = cosineSimilarity(qEmb, fEmb);
      if (score > bestScore) {
        bestScore = score;
        bestId = f.id;
      }
    }
    return bestId;
  }

  createEntry(input: CreateEntryInput): Entry | null {
    if (
      this.isExcluded({
        sourceType: input.sourceType,
        sourceUri: input.sourceUri,
        title: input.title,
        content: input.content,
      })
    ) {
      return null;
    }

    const settings = this.getSettings();
    const redTitle = redactSecrets(input.title, settings.redactionEnabled);
    const redBody = redactSecrets(input.content, settings.redactionEnabled);
    const totalRedactions = redTitle.redactionCount + redBody.redactionCount;

    if (totalRedactions > 0) {
      this.logAudit('redaction', input.editor ?? 'ingest', `Redacted ${totalRedactions} secret(s) before storage`, {
        matches: [...redTitle.matches, ...redBody.matches],
      });
    }

    const isHealthHoldback =
      settings.healthHoldbackEnabled && detectThirdPartyHealth(`${redTitle.sanitized} ${redBody.sanitized}`);

    const id = input.id ?? `ent_${crypto.randomBytes(6).toString('hex')}`;
    const kind: EntryKind = input.kind ?? 'note';
    const sourceType: SourceType = input.sourceType ?? 'manual';
    const speaker: SpeakerType = input.speaker ?? 'human';
    const editor = input.editor ?? 'user';
    const createdAt = input.createdAt ?? new Date().toISOString();
    const folderId = isHealthHoldback ? null : input.folderId ?? this.inferFolderId(`${redTitle.sanitized} ${redBody.sanitized}`);
    const isPrivate = Boolean(input.isPrivate);

    // Optional AES-256-GCM encryption for private entries when passcode is unlocked
    const storedContent =
      isPrivate && this.unlockedPasscode
        ? encryptPayload(redBody.sanitized, this.unlockedPasscode)
        : redBody.sanitized;

    const prevHash = this.getHeadHash();
    const entryHash = computeVersionHash({
      prevHash,
      entryId: id,
      versionNum: 1,
      createdAt,
      speaker,
      editor,
      content: storedContent,
    });

    const emb = computeLocalEmbedding(`${redTitle.sanitized} ${redBody.sanitized}`);
    const colorIdx = this.getFolderColor(folderId);
    const spatial = computeSpatialCoordinates({
      id,
      kind,
      colorIdx,
      createdAtMs: Date.parse(createdAt) || Date.now(),
      embedding: emb,
    });

    this.db
      .prepare(
        `INSERT INTO entries (
          id, kind, title, content, source_type, source_uri, thread_id, folder_id,
          created_at, updated_at, is_private, is_not_mine, is_health_holdback,
          speaker, editor, current_version, entry_hash, embedding,
          brain_x, brain_y, brain_z, cluster_x, cluster_y, cluster_z, region, redaction_count
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        kind,
        redTitle.sanitized,
        storedContent,
        sourceType,
        input.sourceUri ?? '',
        input.threadId ?? null,
        folderId,
        createdAt,
        createdAt,
        isPrivate ? 1 : 0,
        isHealthHoldback ? 1 : 0,
        speaker,
        editor,
        entryHash,
        encodeEmbedding(emb),
        spatial.brainPos[0],
        spatial.brainPos[1],
        spatial.brainPos[2],
        spatial.clusterPos[0],
        spatial.clusterPos[1],
        spatial.clusterPos[2],
        spatial.region,
        totalRedactions
      );

    const verId = `ver_${crypto.randomBytes(6).toString('hex')}`;
    this.db
      .prepare(
        `INSERT INTO entry_versions (id, entry_id, version_num, content, speaker, editor, diff_summary, created_at, prev_hash, entry_hash)
         VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(verId, id, storedContent, speaker, editor, 'Initial sealed entry', createdAt, prevHash, entryHash);

    if (!isPrivate && this.hasFts5) {
      this.db
        .prepare('INSERT INTO entries_fts (entry_id, title, content) VALUES (?, ?, ?)')
        .run(id, redTitle.sanitized, redBody.sanitized);
    }

    const tags = input.tags ?? extractTopKeywords([`${redTitle.sanitized} ${redBody.sanitized}`], 3);
    const insTag = this.db.prepare(
      'INSERT OR IGNORE INTO entry_tags (entry_id, tag, schema_id) VALUES (?, ?, ?)'
    );
    for (const t of tags) {
      insTag.run(id, t.toLowerCase(), 'default');
    }

    // Increment staleness on living notes in the same folder
    if (folderId) {
      this.db
        .prepare('UPDATE notes SET stale_count = stale_count + 1 WHERE folder_id = ?')
        .run(folderId);
    }

    return this.getEntryById(id, { includePrivate: true });
  }

  /**
   * Append-only versioned edit: NEVER overwrites version 1.
   * Preserves speaker & editor attribution and chains SHA-256 to current ledger head.
   */
  editEntry(
    entryId: string,
    newContent: string,
    options: { editor?: string; speaker?: SpeakerType; diffSummary?: string; title?: string } = {}
  ): EntryDetail | null {
    const existing = this.getEntryDetail(entryId, { includePrivate: true });
    if (!existing) return null;

    const settings = this.getSettings();
    const red = redactSecrets(newContent, settings.redactionEnabled);
    const nextVersion = existing.currentVersion + 1;
    const editor = options.editor ?? 'user';
    const speaker: SpeakerType = options.speaker ?? (editor.startsWith('agent') ? 'agent_derived' : existing.speaker);
    const now = new Date().toISOString();
    const prevHash = this.getHeadHash();
    const entryHash = computeVersionHash({
      prevHash,
      entryId,
      versionNum: nextVersion,
      createdAt: now,
      speaker,
      editor,
      content: red.sanitized,
    });

    const newTitle = options.title ? redactSecrets(options.title, settings.redactionEnabled).sanitized : existing.title;
    const emb = computeLocalEmbedding(`${newTitle} ${red.sanitized}`);

    const verId = `ver_${crypto.randomBytes(6).toString('hex')}`;
    this.db
      .prepare(
        `INSERT INTO entry_versions (id, entry_id, version_num, content, speaker, editor, diff_summary, created_at, prev_hash, entry_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        verId,
        entryId,
        nextVersion,
        red.sanitized,
        speaker,
        editor,
        options.diffSummary ?? `Updated by ${editor}`,
        now,
        prevHash,
        entryHash
      );

    this.db
      .prepare(
        `UPDATE entries
         SET title = ?, content = ?, updated_at = ?, current_version = ?, editor = ?, entry_hash = ?, embedding = ?
         WHERE id = ?`
      )
      .run(newTitle, red.sanitized, now, nextVersion, editor, entryHash, encodeEmbedding(emb), entryId);

    if (this.hasFts5) {
      this.db.prepare('DELETE FROM entries_fts WHERE entry_id = ?').run(entryId);
      if (!existing.isPrivate && !existing.isNotMine) {
        this.db
          .prepare('INSERT INTO entries_fts (entry_id, title, content) VALUES (?, ?, ?)')
          .run(entryId, newTitle, red.sanitized);
      }
    }

    this.logAudit('seal', editor, `Sealed Version ${nextVersion} of "${newTitle}"`, {
      entryId,
      versionNum: nextVersion,
      entryHash,
    });

    return this.getEntryDetail(entryId, { includePrivate: true });
  }

  markNotMine(target: { entryId?: string; threadId?: string; folderId?: string }): { removedCount: number } {
    const affectedIds: string[] = [];
    if (target.folderId) {
      const rows = this.db
        .prepare('SELECT id FROM entries WHERE folder_id = ? AND is_not_mine = 0')
        .all(target.folderId) as { id: string }[];
      affectedIds.push(...rows.map((r) => r.id));
      this.db.prepare('UPDATE entries SET is_not_mine = 1 WHERE folder_id = ?').run(target.folderId);
      this.db.prepare('UPDATE folders SET is_archived = 1 WHERE id = ?').run(target.folderId);
    } else if (target.threadId) {
      const rows = this.db
        .prepare('SELECT id FROM entries WHERE thread_id = ? AND is_not_mine = 0')
        .all(target.threadId) as { id: string }[];
      affectedIds.push(...rows.map((r) => r.id));
      this.db.prepare('UPDATE entries SET is_not_mine = 1 WHERE thread_id = ?').run(target.threadId);
    } else if (target.entryId) {
      affectedIds.push(target.entryId);
      this.db.prepare('UPDATE entries SET is_not_mine = 1 WHERE id = ?').run(target.entryId);
    }

    if (this.hasFts5) {
      const delFts = this.db.prepare('DELETE FROM entries_fts WHERE entry_id = ?');
      for (const id of affectedIds) delFts.run(id);
    }

    this.lastUndoAction = {
      id: `undo_${crypto.randomBytes(4).toString('hex')}`,
      label: `Marked ${affectedIds.length} entries as not mine`,
      kind: 'not_mine',
      payload: { affectedIds, folderId: target.folderId ?? null },
    };

    return { removedCount: affectedIds.length };
  }

  setEntryPrivate(entryId: string, isPrivate: boolean): Entry | null {
    this.db.prepare('UPDATE entries SET is_private = ? WHERE id = ?').run(isPrivate ? 1 : 0, entryId);
    if (this.hasFts5) {
      if (isPrivate) {
        this.db.prepare('DELETE FROM entries_fts WHERE entry_id = ?').run(entryId);
      } else {
        const e = this.getEntryById(entryId, { includePrivate: true });
        if (e && !e.isNotMine) {
          this.db
            .prepare('INSERT INTO entries_fts (entry_id, title, content) VALUES (?, ?, ?)')
            .run(e.id, e.title, e.content);
        }
      }
    }
    return this.getEntryById(entryId, { includePrivate: true });
  }

  private hydrateEntryRow(r: Record<string, unknown>, includePrivate: boolean): Entry {
    const isPriv = Boolean(r.is_private);
    let content = String(r.content ?? '');
    if (isPriv && content.startsWith('{"v":1,"alg":"aes-256-gcm"')) {
      if (includePrivate && this.unlockedPasscode) {
        try {
          content = decryptPayload(content, this.unlockedPasscode);
        } catch {
          content = '[LOCKED PRIVATE ENTRY]';
        }
      } else {
        content = '[LOCKED PRIVATE ENTRY]';
      }
    }
    const tagRows = this.db
      .prepare('SELECT tag FROM entry_tags WHERE entry_id = ?')
      .all(String(r.id)) as { tag: string }[];

    return {
      id: String(r.id),
      kind: String(r.kind) as EntryKind,
      title: String(r.title),
      content,
      sourceType: String(r.source_type) as SourceType,
      sourceUri: String(r.source_uri ?? ''),
      threadId: r.thread_id ? String(r.thread_id) : null,
      folderId: r.folder_id ? String(r.folder_id) : null,
      folderName: r.folder_name ? String(r.folder_name) : undefined,
      folderColorIdx: r.folder_color_idx !== undefined && r.folder_color_idx !== null ? Number(r.folder_color_idx) : 4,
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
      isPrivate: isPriv,
      isNotMine: Boolean(r.is_not_mine),
      isHealthHoldback: Boolean(r.is_health_holdback),
      speaker: String(r.speaker) as SpeakerType,
      editor: String(r.editor),
      currentVersion: Number(r.current_version),
      entryHash: String(r.entry_hash),
      brainPos: [Number(r.brain_x), Number(r.brain_y), Number(r.brain_z)],
      clusterPos: [Number(r.cluster_x), Number(r.cluster_y), Number(r.cluster_z)],
      region: (String(r.region || 'cortex') as Entry['region']),
      tags: tagRows.map((t) => t.tag),
      redactionCount: Number(r.redaction_count ?? 0),
    };
  }

  getEntryById(id: string, opts: { includePrivate?: boolean } = {}): Entry | null {
    const includePriv = opts.includePrivate ?? this.isUnlocked();
    const row = this.db
      .prepare(
        `SELECT e.*, f.name AS folder_name, f.color_idx AS folder_color_idx
         FROM entries e
         LEFT JOIN folders f ON f.id = e.folder_id
         WHERE e.id = ?`
      )
      .get(id) as Record<string, unknown> | undefined;
    if (!row) return null;
    if (Boolean(row.is_private) && !includePriv) return null;
    return this.hydrateEntryRow(row, includePriv);
  }

  getEntryDetail(id: string, opts: { includePrivate?: boolean } = {}): EntryDetail | null {
    const entry = this.getEntryById(id, opts);
    if (!entry) return null;
    const versionRows = this.db
      .prepare('SELECT * FROM entry_versions WHERE entry_id = ? ORDER BY version_num DESC')
      .all(id) as Record<string, unknown>[];
    const versions: EntryVersion[] = versionRows.map((v) => ({
      id: String(v.id),
      entryId: String(v.entry_id),
      versionNum: Number(v.version_num),
      content: String(v.content),
      speaker: String(v.speaker) as SpeakerType,
      editor: String(v.editor),
      diffSummary: String(v.diff_summary ?? ''),
      createdAt: String(v.created_at),
      prevHash: String(v.prev_hash),
      entryHash: String(v.entry_hash),
    }));

    // Compute top 5 semantically related entries
    const related = this.searchEntries(`${entry.title} ${entry.content.slice(0, 140)}`, {
      limit: 6,
      includePrivate: opts.includePrivate,
    })
      .filter((r) => r.id !== entry.id)
      .slice(0, 5)
      .map((r) => r.id);

    return { ...entry, versions, relatedIds: related };
  }

  listEntries(
    filters: {
      folderId?: string | null;
      spaceId?: string | null;
      sourceType?: string;
      speaker?: string;
      startMonth?: string;
      endMonth?: string;
      limit?: number;
      includePrivate?: boolean;
      includeHoldback?: boolean;
    } = {}
  ): Entry[] {
    const includePriv = filters.includePrivate ?? this.isUnlocked();
    const conds: string[] = ['e.is_not_mine = 0'];
    const params: (string | number)[] = [];

    if (!includePriv) conds.push('e.is_private = 0');
    if (filters.folderId) {
      conds.push('e.folder_id = ?');
      params.push(filters.folderId);
    }
    if (filters.spaceId) {
      const sp = this.listSpaces().find((s) => s.id === filters.spaceId);
      if (sp && sp.folderIds.length > 0) {
        conds.push(`e.folder_id IN (${sp.folderIds.map(() => '?').join(',')})`);
        params.push(...sp.folderIds);
      }
    }
    if (filters.sourceType) {
      conds.push('e.source_type = ?');
      params.push(filters.sourceType);
    }
    if (filters.speaker) {
      conds.push('e.speaker = ?');
      params.push(filters.speaker);
    }
    if (filters.startMonth) {
      conds.push('substr(e.created_at, 1, 7) >= ?');
      params.push(filters.startMonth);
    }
    if (filters.endMonth) {
      conds.push('substr(e.created_at, 1, 7) <= ?');
      params.push(filters.endMonth);
    }

    const limit = filters.limit ?? 500;
    const rows = this.db
      .prepare(
        `SELECT e.*, f.name AS folder_name, f.color_idx AS folder_color_idx
         FROM entries e
         LEFT JOIN folders f ON f.id = e.folder_id
         WHERE ${conds.join(' AND ')}
         ORDER BY e.created_at DESC
         LIMIT ?`
      )
      .all(...params, limit) as Record<string, unknown>[];

    return rows.map((r) => this.hydrateEntryRow(r, includePriv));
  }

  getThread(threadId: string, opts: { includePrivate?: boolean } = {}): Entry[] {
    const includePriv = opts.includePrivate ?? this.isUnlocked();
    const rows = this.db
      .prepare(
        `SELECT e.*, f.name AS folder_name, f.color_idx AS folder_color_idx
         FROM entries e
         LEFT JOIN folders f ON f.id = e.folder_id
         WHERE e.thread_id = ? AND e.is_not_mine = 0 ${includePriv ? '' : 'AND e.is_private = 0'}
         ORDER BY e.created_at ASC`
      )
      .all(threadId) as Record<string, unknown>[];
    return rows.map((r) => this.hydrateEntryRow(r, includePriv));
  }

  // -------------------- HYBRID SEARCH & ASK --------------------

  searchEntries(
    query: string,
    opts: {
      limit?: number;
      folderId?: string | null;
      startMonth?: string;
      endMonth?: string;
      includePrivate?: boolean;
    } = {}
  ): Entry[] {
    const includePriv = opts.includePrivate ?? this.isUnlocked();
    const limit = opts.limit ?? 25;
    const trimmed = query.trim();
    if (!trimmed) {
      return this.listEntries({
        folderId: opts.folderId,
        startMonth: opts.startMonth,
        endMonth: opts.endMonth,
        limit,
        includePrivate: includePriv,
      });
    }

    // 1. FTS5 BM25 keyword scores (when SQLite FTS5 module is compiled in)
    const ftsScores = new Map<string, number>();
    const safeTokens = tokenize(trimmed).slice(0, 8);
    if (this.hasFts5 && safeTokens.length > 0) {
      const matchExpr = safeTokens.map((t) => `${t}*`).join(' OR ');
      try {
        const ftsRows = this.db
          .prepare(
            `SELECT entry_id, bm25(entries_fts) as rank
             FROM entries_fts
             WHERE entries_fts MATCH ?
             ORDER BY rank
             LIMIT 120`
          )
          .all(matchExpr) as Array<{ entry_id: string; rank: number }>;
        for (const r of ftsRows) {
          ftsScores.set(r.entry_id, 1 / (1 + Math.exp(r.rank * 0.35)));
        }
      } catch {
        // Fallback smoothly to lexical+vector scoring
      }
    }

    // 2. Local dense vector cosine similarity across candidate entries
    const qVec = computeLocalEmbedding(trimmed);
    const conds: string[] = ['e.is_not_mine = 0'];
    const params: (string | number)[] = [];
    if (!includePriv) conds.push('e.is_private = 0');
    if (opts.folderId) {
      conds.push('e.folder_id = ?');
      params.push(opts.folderId);
    }
    if (opts.startMonth) {
      conds.push('substr(e.created_at, 1, 7) >= ?');
      params.push(opts.startMonth);
    }
    if (opts.endMonth) {
      conds.push('substr(e.created_at, 1, 7) <= ?');
      params.push(opts.endMonth);
    }

    const rows = this.db
      .prepare(
        `SELECT e.*, f.name AS folder_name, f.color_idx AS folder_color_idx
         FROM entries e
         LEFT JOIN folders f ON f.id = e.folder_id
         WHERE ${conds.join(' AND ')}`
      )
      .all(...params) as Record<string, unknown>[];

    const lowerQ = trimmed.toLowerCase();
    const scored: Entry[] = [];
    for (const r of rows) {
      const emb = decodeEmbedding(r.embedding as Uint8Array | null);
      const vecSim = Math.max(0, cosineSimilarity(qVec, emb));
      let lexical = ftsScores.get(String(r.id)) ?? 0;
      if (!this.hasFts5 && safeTokens.length > 0) {
        const hay = `${String(r.title)} ${String(r.content)}`.toLowerCase();
        let hits = 0;
        for (const tok of safeTokens) {
          if (hay.includes(tok)) hits++;
        }
        lexical = hits / safeTokens.length;
      }
      const titleBoost = String(r.title).toLowerCase().includes(lowerQ) ? 0.35 : 0;
      const combined = vecSim * 0.55 + lexical * 0.45 + titleBoost;
      if (combined > 0.12) {
        const hydrated = this.hydrateEntryRow(r, includePriv);
        hydrated.score = Math.round(combined * 1000) / 1000;
        scored.push(hydrated);
      }
    }

    scored.sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    return scored.slice(0, limit);
  }

  askRecord(
    question: string,
    opts: { includePrivate?: boolean } = {}
  ): { answer: string; citations: Array<{ id: string; title: string; date: string; speaker: SpeakerType; excerpt: string }> } {
    const matches = this.searchEntries(question, { limit: 6, includePrivate: opts.includePrivate });
    if (matches.length === 0) {
      return {
        answer: `No sealed entries in your local record closely matched "${question}".`,
        citations: [],
      };
    }
    const citations = matches.map((m) => ({
      id: m.id,
      title: m.title,
      date: m.createdAt.slice(0, 10),
      speaker: m.speaker,
      excerpt: m.content.slice(0, 180) + (m.content.length > 180 ? '…' : ''),
    }));
    const folderSummary = Array.from(new Set(matches.map((m) => m.folderName).filter(Boolean))).join(', ');
    const lines = matches.slice(0, 3).map((m, idx) => `${idx + 1}. **${m.title}** (${m.createdAt.slice(0, 10)}, ${m.speaker}): ${m.content.slice(0, 160)}${m.content.length > 160 ? '…' : ''}`);
    const answer = `Found ${matches.length} relevant sealed entries${folderSummary ? ` across ${folderSummary}` : ''}:\n\n${lines.join('\n')}`;
    return { answer, citations };
  }

  // -------------------- CRYPTOGRAPHIC CHAIN & PROOFS --------------------

  verifyChain(): ChainVerification {
    const rows = this.db
      .prepare('SELECT * FROM entry_versions ORDER BY seq ASC')
      .all() as Record<string, unknown>[];
    let expectedPrev = GENESIS_HASH;
    const allHashes: string[] = [];

    for (const r of rows) {
      const prevHash = String(r.prev_hash);
      const entryHash = String(r.entry_hash);
      if (prevHash !== expectedPrev) {
        return {
          valid: false,
          totalVersions: rows.length,
          checkedAt: new Date().toISOString(),
          headHash: allHashes[allHashes.length - 1] ?? GENESIS_HASH,
          merkleRoot: computeMerkleRoot(allHashes),
          brokenAtVersionId: String(r.id),
          reason: `Chain discontinuity at version ${String(r.id)}: expected prev_hash ${expectedPrev.slice(0, 12)}, got ${prevHash.slice(0, 12)}`,
        };
      }
      const recomputed = computeVersionHash({
        prevHash,
        entryId: String(r.entry_id),
        versionNum: Number(r.version_num),
        createdAt: String(r.created_at),
        speaker: String(r.speaker),
        editor: String(r.editor),
        content: String(r.content),
      });
      if (recomputed !== entryHash) {
        return {
          valid: false,
          totalVersions: rows.length,
          checkedAt: new Date().toISOString(),
          headHash: allHashes[allHashes.length - 1] ?? GENESIS_HASH,
          merkleRoot: computeMerkleRoot(allHashes),
          brokenAtVersionId: String(r.id),
          reason: `Tampered payload detected at version ${String(r.id)}: SHA-256 mismatch`,
        };
      }
      expectedPrev = entryHash;
      allHashes.push(entryHash);
    }

    return {
      valid: true,
      totalVersions: rows.length,
      checkedAt: new Date().toISOString(),
      headHash: expectedPrev,
      merkleRoot: computeMerkleRoot(allHashes),
    };
  }

  exportProof(entryId: string, versionNum?: number): ProofBundle | null {
    const entry = this.getEntryDetail(entryId, { includePrivate: true });
    if (!entry || entry.versions.length === 0) return null;
    const targetVer =
      (versionNum ? entry.versions.find((v) => v.versionNum === versionNum) : entry.versions[0]) ??
      entry.versions[0];
    const allHashes = (
      this.db.prepare('SELECT entry_hash FROM entry_versions ORDER BY seq ASC').all() as { entry_hash: string }[]
    ).map((r) => r.entry_hash);
    const { root, proof } = computeMerkleProof(allHashes, targetVer.entryHash);
    const otsRow = this.db
      .prepare('SELECT * FROM ots_receipts ORDER BY submitted_at DESC LIMIT 1')
      .get() as Record<string, unknown> | undefined;

    this.logAudit('export_proof', 'user', `Exported offline proof for "${entry.title}" v${targetVer.versionNum}`, {
      entryId,
      versionNum: targetVer.versionNum,
    });

    return {
      format: 'addycorpus-proof-v1',
      generatedAt: new Date().toISOString(),
      entryId: entry.id,
      title: entry.title,
      version: targetVer,
      merkleRoot: root,
      merkleProof: proof,
      otsReceipt: otsRow
        ? {
            status: String(otsRow.status) as 'pending' | 'anchored',
            calendarUrl: String(otsRow.calendar_url),
            submittedAt: String(otsRow.submitted_at),
            digestHex: String(otsRow.merkle_root),
          }
        : null,
    };
  }

  async anchorOpenTimestamps(): Promise<{
    id: string;
    merkleRoot: string;
    status: string;
    calendarUrl: string;
    submittedAt: string;
  }> {
    const check = this.verifyChain();
    const res = await submitOpenTimestampsDigest(check.merkleRoot);
    const id = `ots_${crypto.randomBytes(5).toString('hex')}`;
    this.db
      .prepare(
        `INSERT INTO ots_receipts (id, merkle_root, calendar_url, status, receipt_b64, submitted_at)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(id, res.digestHex, res.calendarUrl, res.status, res.receiptBase64, res.submittedAt);
    this.logAudit('ots_anchor', 'user', `Anchored 32-byte Merkle root via OpenTimestamps (0 bytes plaintext)`, {
      merkleRoot: res.digestHex,
      calendarUrl: res.calendarUrl,
    });
    return {
      id,
      merkleRoot: res.digestHex,
      status: res.status,
      calendarUrl: res.calendarUrl,
      submittedAt: res.submittedAt,
    };
  }

  // -------------------- NOTES, LIVING FILES & REVIEW --------------------

  listNotes(folderId?: string | null): Note[] {
    const rows = folderId
      ? (this.db
          .prepare(
            `SELECT n.*, f.name AS folder_name, f.color_idx AS folder_color_idx
             FROM notes n LEFT JOIN folders f ON f.id = n.folder_id
             WHERE n.folder_id = ? ORDER BY n.updated_at DESC`
          )
          .all(folderId) as Record<string, unknown>[])
      : (this.db
          .prepare(
            `SELECT n.*, f.name AS folder_name, f.color_idx AS folder_color_idx
             FROM notes n LEFT JOIN folders f ON f.id = n.folder_id
             ORDER BY n.updated_at DESC`
          )
          .all() as Record<string, unknown>[]);

    const allNotes = rows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      vaultRelPath: String(r.vault_rel_path),
      noteType: String(r.note_type) as NoteType,
      folderId: r.folder_id ? String(r.folder_id) : null,
      folderName: r.folder_name ? String(r.folder_name) : undefined,
      folderColorIdx: r.folder_color_idx !== undefined && r.folder_color_idx !== null ? Number(r.folder_color_idx) : 4,
      content: String(r.content),
      lastReviewedAt: String(r.last_reviewed_at),
      staleCount: Number(r.stale_count ?? 0),
      updatedAt: String(r.updated_at),
      createdAt: String(r.created_at),
      backlinks: [] as string[],
      citations: this.getNoteCitations(String(r.id)),
    }));

    // Compute wikilink backlinks
    for (const n of allNotes) {
      const lowerTitle = n.title.toLowerCase();
      n.backlinks = allNotes
        .filter((other) => other.id !== n.id && other.content.toLowerCase().includes(`[[${lowerTitle}]]`))
        .map((other) => other.title);
    }

    return allNotes;
  }

  getNoteById(id: string): Note | null {
    return this.listNotes().find((n) => n.id === id) ?? null;
  }

  private getNoteCitations(noteId: string): NoteCitation[] {
    const rows = this.db
      .prepare('SELECT * FROM note_citations WHERE note_id = ? ORDER BY line_num ASC')
      .all(noteId) as Record<string, unknown>[];
    return rows.map((r) => ({
      id: String(r.id),
      noteId: String(r.note_id),
      lineNum: Number(r.line_num),
      entryId: String(r.entry_id),
      entryTitle: String(r.entry_title),
      entryVersion: Number(r.entry_version),
      excerpt: String(r.excerpt),
      createdAt: String(r.created_at),
    }));
  }

  saveNote(input: {
    id?: string;
    title: string;
    content: string;
    noteType?: NoteType;
    folderId?: string | null;
    vaultRelPath?: string;
    lastReviewedAt?: string;
    staleCount?: number;
  }): Note {
    const now = new Date().toISOString();
    const existing = input.id ? this.getNoteById(input.id) : null;
    const id = existing?.id ?? input.id ?? `note_${crypto.randomBytes(5).toString('hex')}`;
    const safeSlug = input.title.replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'Untitled';
    const relPath = input.vaultRelPath ?? existing?.vaultRelPath ?? `${safeSlug}.md`;
    const folderId = input.folderId !== undefined ? input.folderId : existing?.folderId ?? this.inferFolderId(`${input.title} ${input.content}`);
    const noteType: NoteType = input.noteType ?? existing?.noteType ?? 'note';

    if (existing) {
      this.db
        .prepare(
          `UPDATE notes SET title = ?, content = ?, note_type = ?, folder_id = ?, vault_rel_path = ?, updated_at = ?
           WHERE id = ?`
        )
        .run(input.title, input.content, noteType, folderId, relPath, now, id);
    } else {
      this.db
        .prepare(
          `INSERT INTO notes (id, title, vault_rel_path, note_type, folder_id, content, last_reviewed_at, stale_count, updated_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          id,
          input.title,
          relPath,
          noteType,
          folderId,
          input.content,
          input.lastReviewedAt ?? now,
          input.staleCount ?? 0,
          now,
          now
        );
    }

    // Write plain Markdown directly to vault folder for Obsidian coexistence
    try {
      const fullPath = path.join(this.vaultPath, relPath);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, input.content, 'utf8');
    } catch {
      // ignore disk write issues in read-only or ephemeral test environments
    }

    return this.getNoteById(id)!;
  }

  appendDailyNote(text: string): Note {
    const today = new Date().toISOString().slice(0, 10);
    const title = `Daily Note — ${today}`;
    const existing = this.listNotes().find((n) => n.vaultRelPath === `Daily/${today}.md` || n.title === title);
    const timeLabel = new Date().toISOString().slice(11, 16);
    const line = `- [${timeLabel}] ${text}`;
    const content = existing ? `${existing.content.trimEnd()}\n${line}\n` : `# ${today}\n\n${line}\n`;
    const saved = this.saveNote({
      id: existing?.id,
      title,
      content,
      noteType: 'daily',
      vaultRelPath: `Daily/${today}.md`,
    });
    this.createEntry({
      kind: 'quick_note',
      title: `Daily note: ${text.slice(0, 48)}`,
      content: text,
      sourceType: 'manual',
      speaker: 'human',
    });
    return saved;
  }

  /**
   * Reviews stale living notes against newly captured entries in their folder/neighborhood,
   * producing MindCorpus-style `Updated` (with source citations) vs `Still holds` verdicts.
   */
  reviewStaleNotes(): NoteReviewItem[] {
    const notes = this.listNotes();
    const results: NoteReviewItem[] = [];
    this.pendingReviews.clear();

    for (const note of notes) {
      const recent = this.listEntries({ folderId: note.folderId, limit: 8 }).filter(
        (e) => e.createdAt > note.lastReviewedAt
      );
      const shouldUpdate = recent.length > 0 && note.staleCount >= 2;
      const cited = recent.slice(0, 3).map((e) => ({
        id: e.id,
        title: e.title,
        date: e.createdAt.slice(0, 10),
        excerpt: e.content.slice(0, 140),
      }));

      let proposed = note.content;
      let summary = 'All claims remain consistent with recent entries.';
      if (shouldUpdate && cited.length > 0) {
        const additions = cited
          .map((c) => `- **${c.date}**: ${c.excerpt.replace(/\n/g, ' ')} [cite:${c.id}]`)
          .join('\n');
        proposed = `${note.content.trimEnd()}\n\n### Recent Verified Updates\n${additions}\n`;
        summary = `Synthesized ${cited.length} new source-cited observations since ${note.lastReviewedAt.slice(0, 10)}.`;
      }

      const item: NoteReviewItem = {
        id: `rev_${note.id}`,
        noteId: note.id,
        noteTitle: note.title,
        folderId: note.folderId,
        folderColorIdx: note.folderColorIdx ?? 4,
        status: shouldUpdate ? 'updated' : 'still_holds',
        summary,
        originalContent: note.content,
        proposedContent: proposed,
        diff: diffWords(note.content, proposed),
        citedEntries: cited,
        createdAt: new Date().toISOString(),
      };
      this.pendingReviews.set(item.id, item);
      results.push(item);
    }

    return results;
  }

  acceptNoteReview(reviewId: string): NoteReviewItem | null {
    const rev = this.pendingReviews.get(reviewId);
    if (!rev) return null;
    const now = new Date().toISOString();
    if (rev.status === 'updated') {
      this.saveNote({ id: rev.noteId, title: rev.noteTitle, content: rev.proposedContent });
      const lines = rev.proposedContent.split('\n');
      for (const c of rev.citedEntries) {
        const lineNum = Math.max(1, lines.findIndex((l) => l.includes(c.id)) + 1);
        this.db
          .prepare(
            `INSERT OR REPLACE INTO note_citations (id, note_id, line_num, entry_id, entry_title, entry_version, excerpt, created_at)
             VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
          )
          .run(`cit_${rev.noteId}_${c.id}`, rev.noteId, lineNum, c.id, c.title, c.excerpt, now);
      }
    }
    this.db.prepare('UPDATE notes SET last_reviewed_at = ?, stale_count = 0 WHERE id = ?').run(now, rev.noteId);
    rev.status = 'accepted';
    return rev;
  }

  undoNoteReview(reviewId: string): NoteReviewItem | null {
    const rev = this.pendingReviews.get(reviewId);
    if (!rev) return null;
    this.saveNote({ id: rev.noteId, title: rev.noteTitle, content: rev.originalContent });
    rev.status = 'reverted';
    return rev;
  }

  // -------------------- SPACES & ADDYSPACES --------------------

  listSpaces(): Space[] {
    const rows = this.db.prepare('SELECT * FROM spaces ORDER BY created_at ASC').all() as Record<string, unknown>[];
    return rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      description: String(r.description ?? ''),
      folderIds: JSON.parse(String(r.folder_ids_json || '[]')) as string[],
      isShared: Boolean(r.is_shared),
      members: JSON.parse(String(r.members_json || '["You"]')) as string[],
      createdAt: String(r.created_at),
    }));
  }

  createSpace(
    name: string,
    description: string,
    folderIds: string[],
    isShared = false,
    members: string[] = ['You']
  ): Space {
    const id = `spc_${crypto.randomBytes(5).toString('hex')}`;
    const createdAt = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO spaces (id, name, description, folder_ids_json, is_shared, members_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, name, description, JSON.stringify(folderIds), isShared ? 1 : 0, JSON.stringify(members), createdAt);
    return { id, name, description, folderIds, isShared, members, createdAt };
  }

  exportEncryptedSpaceBundle(spaceId: string, passphrase: string, contributorName = 'Aditya'): string {
    const space = this.listSpaces().find((s) => s.id === spaceId);
    if (!space) throw new Error('Space not found');
    const entries = this.listEntries({ spaceId, includePrivate: false, limit: 1000 });
    const notes = this.listNotes().filter(
      (n) => space.folderIds.length === 0 || (n.folderId && space.folderIds.includes(n.folderId))
    );
    const payload = JSON.stringify({
      format: 'addyspace-e2e-v1',
      exportedAt: new Date().toISOString(),
      contributor: contributorName,
      space,
      entries: entries.map((e) => ({
        id: e.id,
        title: e.title,
        content: e.content,
        speaker: e.speaker,
        createdAt: e.createdAt,
        folderName: e.folderName,
        entryHash: e.entryHash,
      })),
      notes: notes.map((n) => ({ title: n.title, content: n.content, noteType: n.noteType })),
    });
    return encryptPayload(payload, passphrase);
  }

  importEncryptedSpaceBundle(envelopeJson: string, passphrase: string): { importedEntries: number; contributor: string; spaceName: string } {
    const raw = decryptPayload(envelopeJson, passphrase);
    const parsed = JSON.parse(raw) as {
      contributor: string;
      space: Space;
      entries: Array<{ title: string; content: string; createdAt: string; folderName?: string }>;
    };
    const targetFolder = this.createFolder(`Shared: ${parsed.space.name}`, 5, `Imported from ${parsed.contributor}`);
    let count = 0;
    for (const e of parsed.entries) {
      this.createEntry({
        title: e.title,
        content: e.content,
        folderId: targetFolder.id,
        speaker: 'other',
        editor: `member:${parsed.contributor}`,
        sourceType: 'export',
        createdAt: e.createdAt,
      });
      count++;
    }
    return { importedEntries: count, contributor: parsed.contributor, spaceName: parsed.space.name };
  }

  // -------------------- TAGGING & BENCHMARKING --------------------

  listTagSchemas(): TagSchema[] {
    const totalEntries = (
      this.db.prepare('SELECT COUNT(*) as c FROM entries WHERE is_not_mine = 0').get() as { c: number }
    ).c;
    const rows = this.db.prepare('SELECT * FROM tag_schemas ORDER BY created_at ASC').all() as Record<
      string,
      unknown
    >[];
    return rows.map((r) => {
      const id = String(r.id);
      const tagged = (
        this.db.prepare('SELECT COUNT(DISTINCT entry_id) as c FROM entry_tags WHERE schema_id = ?').get(id) as {
          c: number;
        }
      ).c;
      return {
        id,
        name: String(r.name),
        description: String(r.description ?? ''),
        tags: JSON.parse(String(r.tags_json || '[]')) as string[],
        accuracyScore: r.accuracy_score !== null && r.accuracy_score !== undefined ? Number(r.accuracy_score) : null,
        coveragePct: totalEntries > 0 ? Math.min(100, Math.round((tagged / totalEntries) * 100)) : 0,
        createdAt: String(r.created_at),
      };
    });
  }

  createTagSchema(name: string, description: string, tags: string[]): TagSchema {
    const id = `ts_${crypto.randomBytes(4).toString('hex')}`;
    const createdAt = new Date().toISOString();
    this.db
      .prepare('INSERT INTO tag_schemas (id, name, description, tags_json, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, name, description, JSON.stringify(tags), createdAt);
    return { id, name, description, tags, accuracyScore: null, coveragePct: 0, createdAt };
  }

  estimateTaggingRun(schemaId: string): {
    schemaId: string;
    schemaName: string;
    entryCount: number;
    estimatedTokens: number;
    estimatedCostUsd: number;
    mode: string;
  } {
    const schema = this.listTagSchemas().find((s) => s.id === schemaId) ?? this.listTagSchemas()[0];
    const entries = this.listEntries({ limit: 5000 });
    const estTokens = entries.reduce((sum, e) => sum + Math.ceil((e.title.length + e.content.length) / 4), 0);
    const settings = this.getSettings();
    const isOffline = settings.aiProvider === 'none' || settings.aiProvider === 'ollama' || settings.aiProvider === 'lm_studio';
    return {
      schemaId: schema.id,
      schemaName: schema.name,
      entryCount: entries.length,
      estimatedTokens: estTokens,
      estimatedCostUsd: isOffline ? 0 : Math.round((estTokens / 1_000_000) * 0.4 * 1000) / 1000,
      mode: isOffline ? 'Local Offline (Zero Cost)' : `${settings.aiProvider} (${settings.aiModel || 'default'})`,
    };
  }

  runTaggingSchema(schemaId: string): { taggedEntries: number; totalAssignments: number; coveragePct: number } {
    const schema = this.listTagSchemas().find((s) => s.id === schemaId) ?? this.listTagSchemas()[0];
    const entries = this.listEntries({ limit: 5000 });
    const tagVecs = schema.tags.map((t) => ({ tag: t, vec: computeLocalEmbedding(t) }));
    const ins = this.db.prepare('INSERT OR IGNORE INTO entry_tags (entry_id, tag, schema_id) VALUES (?, ?, ?)');

    let taggedEntries = 0;
    let totalAssignments = 0;
    for (const e of entries) {
      const hay = `${e.title} ${e.content}`.toLowerCase();
      const eVec = computeLocalEmbedding(hay);
      let assigned = 0;
      for (const tv of tagVecs) {
        const directHit = hay.includes(tv.tag.toLowerCase().replace(/-/g, ' '));
        const sim = cosineSimilarity(eVec, tv.vec);
        if (directHit || sim > 0.24) {
          ins.run(e.id, tv.tag, schema.id);
          assigned++;
          totalAssignments++;
        }
      }
      if (assigned > 0) taggedEntries++;
    }
    const coveragePct = entries.length > 0 ? Math.round((taggedEntries / entries.length) * 100) : 0;
    return { taggedEntries, totalAssignments, coveragePct };
  }

  // -------------------- AUTO-ORGANIZATION --------------------

  autoOrganizeOffline(): { snapshotId: string; movedEntries: number; foldersUpdated: number } {
    const snapshotId = this.saveFolderSnapshot('Offline semantic auto-organization');
    const entries = this.listEntries({ limit: 5000 }).filter((e) => !e.isHealthHoldback);
    const folders = this.listFolders(false);
    if (folders.length === 0 || entries.length === 0) {
      return { snapshotId, movedEntries: 0, foldersUpdated: 0 };
    }

    const folderVecs = folders.map((f) => ({
      id: f.id,
      vec: computeLocalEmbedding(`${f.name} ${f.description}`),
    }));

    const upd = this.db.prepare('UPDATE entries SET folder_id = ? WHERE id = ?');
    let moved = 0;
    for (const e of entries) {
      if (e.folderId) continue; // Only auto-file unfiled entries without disrupting user choices
      const eVec = computeLocalEmbedding(`${e.title} ${e.content}`);
      let bestId = folderVecs[0].id;
      let bestSim = -1;
      for (const fv of folderVecs) {
        const s = cosineSimilarity(eVec, fv.vec);
        if (s > bestSim) {
          bestSim = s;
          bestId = fv.id;
        }
      }
      upd.run(bestId, e.id);
      moved++;
    }

    this.recomputeAllSpatialCoordinates();
    this.lastUndoAction = {
      id: snapshotId,
      label: `Auto-organized ${moved} entries`,
      kind: 'folder_snapshot',
      payload: { snapshotId },
    };
    return { snapshotId, movedEntries: moved, foldersUpdated: folders.length };
  }

  recomputeAllSpatialCoordinates(): void {
    const rows = this.db
      .prepare(
        `SELECT e.id, e.kind, e.created_at, e.embedding, COALESCE(f.color_idx, 4) as color_idx
         FROM entries e LEFT JOIN folders f ON f.id = e.folder_id`
      )
      .all() as Array<{
      id: string;
      kind: EntryKind;
      created_at: string;
      embedding: Uint8Array | null;
      color_idx: number;
    }>;

    const times = rows.map((r) => Date.parse(r.created_at) || Date.now());
    const minT = Math.min(...times, Date.now() - 86400_000);
    const maxT = Math.max(...times, Date.now());
    const upd = this.db.prepare(
      'UPDATE entries SET brain_x = ?, brain_y = ?, brain_z = ?, cluster_x = ?, cluster_y = ?, cluster_z = ?, region = ? WHERE id = ?'
    );

    for (const r of rows) {
      const emb = decodeEmbedding(r.embedding);
      const sp = computeSpatialCoordinates({
        id: r.id,
        kind: r.kind,
        colorIdx: Number(r.color_idx),
        createdAtMs: Date.parse(r.created_at) || Date.now(),
        embedding: emb,
        minTimeMs: minT,
        maxTimeMs: maxT,
      });
      upd.run(
        sp.brainPos[0],
        sp.brainPos[1],
        sp.brainPos[2],
        sp.clusterPos[0],
        sp.clusterPos[1],
        sp.clusterPos[2],
        sp.region,
        r.id
      );
    }
  }

  // -------------------- TABLES & WAVES ANALYTICS --------------------

  private axisValue(e: Entry, axis: TableAxis): { key: string; label: string; colorIdx?: number } {
    switch (axis) {
      case 'month': {
        const ym = e.createdAt.slice(0, 7);
        const mNum = Number(ym.slice(5, 7)) - 1;
        return { key: ym, label: MONTH_SHORT[mNum] ?? ym };
      }
      case 'week': {
        const d = new Date(e.createdAt);
        const wk = Math.ceil(d.getUTCDate() / 7);
        return { key: `${e.createdAt.slice(0, 7)}-W${wk}`, label: `${MONTH_SHORT[d.getUTCMonth()]} W${wk}` };
      }
      case 'folder':
        return {
          key: e.folderId ?? 'unfiled',
          label: e.folderName ?? 'Unfiled',
          colorIdx: e.folderColorIdx ?? 4,
        };
      case 'source':
        return { key: e.sourceType, label: e.sourceType.replace(/_/g, ' ') };
      case 'speaker':
        return { key: e.speaker, label: e.speaker.replace(/_/g, ' ') };
      case 'kind':
        return { key: e.kind, label: e.kind.replace(/_/g, ' ') };
      case 'tag':
        return { key: e.tags[0] ?? 'untagged', label: e.tags[0] ?? 'untagged' };
    }
  }

  buildTable(query: TableQuery): TableResult {
    let entries = this.listEntries({ spaceId: query.spaceId, limit: 5000 });
    if (query.filterAxis && query.filterValue && query.filterValue !== 'all') {
      entries = entries.filter((e) => this.axisValue(e, query.filterAxis!).key === query.filterValue);
    }

    const xMap = new Map<string, string>();
    const yMap = new Map<string, { key: string; label: string; colorIdx?: number; total: number }>();
    const counts = new Map<string, number>();

    for (const e of entries) {
      const xv = this.axisValue(e, query.xAxis);
      const yv = this.axisValue(e, query.yAxis);
      xMap.set(xv.key, xv.label);
      const existingY = yMap.get(yv.key);
      if (existingY) existingY.total++;
      else yMap.set(yv.key, { ...yv, total: 1 });
      const cellKey = `${yv.key}::${xv.key}`;
      counts.set(cellKey, (counts.get(cellKey) ?? 0) + 1);
    }

    const xKeys = Array.from(xMap.keys()).sort();
    const yItems = Array.from(yMap.values()).sort((a, b) => b.total - a.total);
    let maxVal = 0;
    const matrix = yItems.map((y) =>
      xKeys.map((xk) => {
        const v = counts.get(`${y.key}::${xk}`) ?? 0;
        if (v > maxVal) maxVal = v;
        return v;
      })
    );

    const chartMode: TableChartMode = query.chartMode ?? 'dot_matrix';
    return {
      title: `${query.yAxis === 'folder' ? 'Projects' : query.yAxis} by ${query.xAxis}`,
      xAxis: query.xAxis,
      yAxis: query.yAxis,
      chartMode,
      xLabels: xKeys.map((k) => xMap.get(k) ?? k),
      yLabels: yItems,
      matrix,
      maxValue: maxVal,
      totalEntries: entries.length,
    };
  }

  buildWaves(query: WavesQuery = {}): WavesResult {
    const entries = this.listEntries({ spaceId: query.spaceId, limit: 5000 });
    const folders = this.listFolders(false).filter(
      (f) => !query.folderIds || query.folderIds.length === 0 || query.folderIds.includes(f.id)
    );
    const monthsSet = new Set<string>();
    for (const e of entries) monthsSet.add(e.createdAt.slice(0, 7));
    const months = Array.from(monthsSet).sort();

    const scale = query.scale ?? 'linear';
    const smoothing = Math.max(0, Math.min(10, query.smoothing ?? 2));

    const series = folders.map((f) => {
      const rawValues = months.map(
        (m) => entries.filter((e) => e.folderId === f.id && e.createdAt.slice(0, 7) === m).length
      );
      const smoothed = smoothSeries(rawValues, smoothing);
      const maxV = Math.max(...smoothed, 1);
      const values = smoothed.map((v) => {
        if (scale === 'log') return Math.round(Math.log1p(v) * 100) / 100;
        if (scale === 'normalized') return Math.round((v / maxV) * 100) / 100;
        return Math.round(v * 100) / 100;
      });
      return {
        folderId: f.id,
        name: f.name,
        colorIdx: f.colorIdx,
        values,
        rawValues,
        total: rawValues.reduce((a, b) => a + b, 0),
      };
    });

    return {
      months: months.map((m) => `${MONTH_SHORT[Number(m.slice(5, 7)) - 1] ?? m} '${m.slice(2, 4)}`),
      scale,
      smoothing,
      series,
    };
  }

  // -------------------- RESUME VERIFICATION --------------------

  verifyResume(resumeText: string): ResumeCheckResult {
    const rawLines = resumeText
      .split(/\n+/)
      .map((l) => l.replace(/^[\s•\-*–\d.)]+/, '').trim())
      .filter((l) => l.length >= 16);

    const claims: ResumeClaimResult[] = rawLines.slice(0, 20).map((claim) => {
      const claimTokens = tokenize(claim);
      const matches = this.searchEntries(claim, { limit: 4, includePrivate: false });
      const topScore = matches[0]?.score ?? 0;
      const topHay = matches[0] ? `${matches[0].title} ${matches[0].content}`.toLowerCase() : '';
      const matchedTokenCount = claimTokens.filter((t) => topHay.includes(t)).length;
      const lexicalOverlap = claimTokens.length > 0 ? matchedTokenCount / claimTokens.length : 0;

      let status: ResumeClaimResult['status'] = 'unverified';
      if (topScore >= 0.36 && lexicalOverlap >= 0.35 && matches.length >= 2) status = 'verified';
      else if (topScore >= 0.24 && lexicalOverlap >= 0.25) status = 'partial';

      const displayCitations = status === 'unverified' ? [] : matches.slice(0, 3);
      const earliestDate = matches.map((m) => m.createdAt.slice(0, 10)).sort()[0];
      const entryWord = matches.length === 1 ? 'entry' : 'entries';
      return {
        claim,
        status,
        confidence: status === 'unverified' ? Math.min(18, Math.round(lexicalOverlap * 100)) : Math.min(99, Math.round((topScore * 0.6 + lexicalOverlap * 0.4) * 130)),
        citations: displayCitations.map((m) => ({
          entryId: m.id,
          title: m.title,
          date: m.createdAt.slice(0, 10),
          speaker: m.speaker,
          excerpt: m.content.slice(0, 150),
        })),
        explanation:
          status === 'verified'
            ? `Corroborated by ${matches.length} sealed timestamped ${entryWord} (earliest ${earliestDate}).`
            : status === 'partial'
              ? `Partially supported by ${matches.length} related ${entryWord}; add direct project notes for stronger proof.`
              : 'No direct matching entries found in your sealed local record.',
      };
    });

    return {
      checkedAt: new Date().toISOString(),
      totalClaims: claims.length,
      verifiedCount: claims.filter((c) => c.status === 'verified').length,
      partialCount: claims.filter((c) => c.status === 'partial').length,
      unverifiedCount: claims.filter((c) => c.status === 'unverified').length,
      claims,
    };
  }

  // -------------------- 3D BRAIN SNAPSHOT --------------------

  getBrainSnapshot(spaceId?: string | null): BrainSnapshot {
    const entries = this.listEntries({ spaceId, limit: 1500 });
    const folders = this.listFolders(false);
    const notes = this.listNotes();

    const nodes = entries.map((e) => ({
      id: e.id,
      title: e.title,
      kind: e.kind,
      folderId: e.folderId,
      colorIdx: e.folderColorIdx ?? 4,
      region: e.region,
      brainPos: e.brainPos,
      clusterPos: e.clusterPos,
      createdAt: e.createdAt,
      month: e.createdAt.slice(0, 7),
      speaker: e.speaker,
      isPrivate: e.isPrivate,
    }));

    // Build sparse axon connections: same thread + nearest spatial/folder neighbors
    const edges: Array<{ source: string; target: string; weight: number }> = [];
    const byFolder = new Map<string, typeof nodes>();
    for (const n of nodes) {
      const k = n.folderId ?? 'unfiled';
      const arr = byFolder.get(k) ?? [];
      arr.push(n);
      byFolder.set(k, arr);
    }

    for (const group of byFolder.values()) {
      for (let i = 0; i < group.length; i++) {
        const a = group[i];
        if (i + 1 < group.length) {
          edges.push({ source: a.id, target: group[i + 1].id, weight: 0.75 });
        }
        if (i + 3 < group.length && i % 2 === 0) {
          edges.push({ source: a.id, target: group[i + 3].id, weight: 0.45 });
        }
      }
    }

    // Monthly timeline buckets
    const monthBuckets = new Map<string, TimelineBucket>();
    for (const n of nodes) {
      const m = n.month;
      const b = monthBuckets.get(m) ?? {
        month: m,
        label: MONTH_SHORT[Number(m.slice(5, 7)) - 1] ?? m,
        count: 0,
        byFolder: {},
      };
      b.count++;
      if (n.folderId) b.byFolder[n.folderId] = (b.byFolder[n.folderId] ?? 0) + 1;
      monthBuckets.set(m, b);
    }
    const timeline = Array.from(monthBuckets.values()).sort((a, b) => a.month.localeCompare(b.month));

    // Words on the brain: centroid per folder + top keyword
    const wordsOnBrain = folders
      .map((f) => {
        const group = nodes.filter((n) => n.folderId === f.id && n.region !== 'spine');
        if (group.length === 0) return null;
        const avg: [number, number, number] = [0, 0, 0];
        for (const g of group) {
          avg[0] += g.brainPos[0];
          avg[1] += g.brainPos[1];
          avg[2] += g.brainPos[2];
        }
        avg[0] = Math.round((avg[0] / group.length) * 100) / 100;
        avg[1] = Math.round((avg[1] / group.length) * 100) / 100;
        avg[2] = Math.round((avg[2] / group.length) * 100) / 100;
        return { text: f.name, pos: avg, colorIdx: f.colorIdx, folderId: f.id };
      })
      .filter((w): w is NonNullable<typeof w> => w !== null);

    return {
      nodes,
      edges: edges.slice(0, 650),
      folders,
      timeline,
      totalEntries: nodes.length,
      totalNotes: notes.length,
      wordsOnBrain,
    };
  }

  // -------------------- UNDO & DETERMINISTIC "TALK TO IT" ENGINE --------------------

  undoLastAction(): { undone: boolean; label?: string } {
    if (!this.lastUndoAction) return { undone: false };
    const action = this.lastUndoAction;
    this.lastUndoAction = null;

    if (action.kind === 'folder_snapshot') {
      const res = this.restoreFolderSnapshot(String(action.payload.snapshotId));
      return { undone: res.restored, label: action.label };
    }
    if (action.kind === 'not_mine') {
      const ids = (action.payload.affectedIds as string[]) ?? [];
      const upd = this.db.prepare('UPDATE entries SET is_not_mine = 0 WHERE id = ?');
      for (const id of ids) {
        upd.run(id);
        if (this.hasFts5) {
          const e = this.getEntryById(id, { includePrivate: true });
          if (e && !e.isPrivate) {
            this.db
              .prepare('INSERT INTO entries_fts (entry_id, title, content) VALUES (?, ?, ?)')
              .run(e.id, e.title, e.content);
          }
        }
      }
      if (action.payload.folderId) {
        this.db.prepare('UPDATE folders SET is_archived = 0 WHERE id = ?').run(String(action.payload.folderId));
      }
      return { undone: true, label: action.label };
    }
    return { undone: true, label: action.label };
  }

  /**
   * Offline deterministic "Talk to it" router implementing all 6 MindCorpus interactive flows
   * plus general search/ask with zero external LLM required!
   */
  handleTalkCommand(message: string, confirmed = false): TalkActionResult {
    const q = message.trim();
    const low = q.toLowerCase();

    // Flow 1: "Show me everything about my thesis from last spring" (or any folder + season/time)
    if (/\b(show me|isolate|highlight|filter)\b/.test(low) && /\b(thesis|harbour|tide|violin|sourdough|running|reading|fantasy|spring|winter|summer|autumn)\b/.test(low)) {
      const folders = this.listFolders(false);
      const matchedFolder = folders.find((f) => low.includes(f.name.toLowerCase().split(' ')[0]));
      const isSpring = low.includes('spring');
      const startMonth = isSpring ? '2026-03' : undefined;
      const endMonth = isSpring ? '2026-05' : undefined;
      const entries = this.listEntries({
        folderId: matchedFolder?.id,
        startMonth,
        endMonth,
        limit: 500,
      });
      const label = `${matchedFolder?.name ?? 'matching entries'}${isSpring ? ', last spring' : ''}`;
      return {
        reply: `Isolated **${entries.length}** sealed entries for **${label}** in your 3D brain${isSpring ? ' and highlighted March–May on the timeline' : ''}.`,
        chipText: `Showing ${label} in AddyCorpus`,
        actionType: 'show_brain',
        uiCommand: {
          type: 'show_brain',
          payload: {
            folderId: matchedFolder?.id ?? null,
            startMonth: startMonth ?? null,
            endMonth: endMonth ?? null,
            highlightIds: entries.map((e) => e.id),
            banner: `Your AI is showing ${label}`,
          },
        },
        data: { count: entries.length, folderId: matchedFolder?.id },
      };
    }

    // Flow 2: "Make a table of projects by month" (or waves)
    if (/\b(table|matrix|projects by month|cross.?tab)\b/.test(low)) {
      const table = this.buildTable({ xAxis: 'month', yAxis: 'folder', chartMode: 'dot_matrix' });
      return {
        reply: `Built a **Projects by month** dot-matrix table across **${table.yLabels.length} folders** and **${table.xLabels.length} months** (${table.totalEntries} entries).`,
        chipText: 'Building a table in AddyCorpus',
        actionType: 'show_table',
        uiCommand: {
          type: 'show_table',
          payload: {
            xAxis: 'month',
            yAxis: 'folder',
            chartMode: 'dot_matrix',
            banner: 'Your AI is showing a table',
          },
        },
        data: table,
      };
    }

    if (/\b(waves?|activity over time|timeline chart)\b/.test(low)) {
      const waves = this.buildWaves({ scale: 'linear', smoothing: 2 });
      return {
        reply: `Switched to **Waves** plotting activity across **${waves.series.length} topics** over time.`,
        chipText: 'Opening Waves in AddyCorpus',
        actionType: 'show_waves',
        uiCommand: {
          type: 'show_waves',
          payload: { banner: 'Your AI is showing Waves' },
        },
        data: waves,
      };
    }

    // Flow 3: "This is wrong, it should say 400 pounds, not 4,000" (append-only versioned correction)
    const corrMatch = q.match(/should say\s+([^,]+?),?\s+not\s+(.+)/i);
    if (corrMatch || (/\b(wrong|correct|fix)\b/.test(low) && /\b(400|4,000|budget|pounds)\b/.test(low))) {
      const replacement = corrMatch ? corrMatch[1].trim() : '400 pounds';
      const targetStr = corrMatch ? corrMatch[2].trim().replace(/[.!?]+$/, '') : '4,000';
      const targetEntry =
        this.getEntryDetail('ent_harbour_budget', { includePrivate: true }) ??
        this.searchEntries(targetStr, { limit: 1 })[0];

      if (targetEntry) {
        const updatedBody = targetEntry.content.includes(targetStr)
          ? targetEntry.content.replace(targetStr, replacement.replace(/\s*pounds$/i, ''))
          : targetEntry.content.replace(/4,000/, '400');
        const edited = this.editEntry(targetEntry.id, updatedBody, {
          editor: 'agent:Your AI',
          speaker: 'agent_derived',
          diffSummary: `Corrected "${targetStr}" → "${replacement}"`,
        });
        return {
          reply: `Sealed **Version ${edited?.currentVersion}** of **${targetEntry.title}** (${targetStr} → ${replacement}). Version 1 with your original words stays untouched in History.`,
          chipText: 'Correcting the entry in your record',
          actionType: 'open_entry',
          uiCommand: {
            type: 'open_entry',
            payload: { entryId: targetEntry.id, showDiff: true },
          },
          data: edited,
        };
      }
    }

    // Flow 4: "Tide logger and Harbour sensor are the same project" (merge folders with 1-step undo)
    if (/\b(same project|merge)\b/.test(low)) {
      const folders = this.listFolders(false);
      const mentioned = folders.filter((f) => low.includes(f.name.toLowerCase()));
      const src = mentioned[0] ?? folders.find((f) => f.id === 'fld_tide');
      const dst = mentioned[1] ?? folders.find((f) => f.id === 'fld_harbour');
      if (src && dst && src.id !== dst.id) {
        const res = this.mergeFolders(src.id, dst.id);
        return {
          reply: `Merged **${src.name}** into **${dst.name}** (${res.targetFolder?.entryCount ?? 0} entries total, recolored in your 3D brain). Say **undo** or click **[Undo]** anytime — no files were moved.`,
          chipText: 'Merging two folders in AddyCorpus',
          actionType: 'merge_folders',
          uiCommand: {
            type: 'show_brain',
            payload: {
              folderId: dst.id,
              banner: `Merged "${src.name}" into "${dst.name}"`,
            },
            undoActionId: res.snapshotId,
          },
          data: res,
        };
      }
    }

    // Flow 5: "This conversation isn't mine, my brother used my account" -> mark not mine
    if (/\b(isn't mine|not mine|brother used|someone else)\b/.test(low)) {
      const fantasy = this.listFolders(false).find((f) => f.id === 'fld_fantasy' || f.name.toLowerCase().includes('fantasy'));
      const res = fantasy
        ? this.markNotMine({ folderId: fantasy.id })
        : this.markNotMine({ entryId: 'ent_fantasy_brother' });
      return {
        reply: `Removed **${res.removedCount}** entries (${fantasy?.name ?? 'conversation'}) from your brain, search index, and notes in one step. Originals remain sealed off-view if you choose to undo.`,
        chipText: "Marking the conversation as someone else's",
        actionType: 'mark_not_mine',
        uiCommand: {
          type: 'refresh',
          payload: {
            banner: `Removed ${res.removedCount} "Not mine" entries`,
          },
          undoActionId: this.lastUndoAction?.id,
        },
        data: res,
      };
    }

    // Flow 6: "Bring my notes up to date" / "Review notes" (with MindCorpus confirmation gate!)
    if (/\b(bring .*notes up to date|review .*notes|update .*notes|stale notes)\b/.test(low) || (confirmed && /\byes\b/.test(low))) {
      const notes = this.listNotes();
      if (!confirmed && !/\bnow\b|\bforce\b/.test(low)) {
        return {
          reply: `I checked your living notes and found **${notes.length} notes** with newly captured material to review against your record. Shall I review all ${notes.length} notes and draft cited diffs?`,
          chipText: 'Checking which notes may be out of date',
          actionType: 'confirm_review',
          requiresConfirmation: true,
          confirmationPrompt: `Review all ${notes.length} notes now?`,
        };
      }
      const reviews = this.reviewStaleNotes();
      const updatedCount = reviews.filter((r) => r.status === 'updated').length;
      const holdsCount = reviews.filter((r) => r.status === 'still_holds').length;
      return {
        reply: `Reviewed **${reviews.length} notes**: **${updatedCount} updated** with line-by-line source citations and **${holdsCount} still hold**. Opened the Review drawer so you can inspect diffs, accept, or undo.`,
        chipText: `Reviewing ${reviews.length} notes`,
        actionType: 'open_review',
        uiCommand: {
          type: 'open_review',
          payload: { reviews },
        },
        data: reviews,
      };
    }

    // Undo command
    if (/^\s*undo\s*$/i.test(low)) {
      const res = this.undoLastAction();
      return {
        reply: res.undone
          ? `Reverted: **${res.label}**. Your folder tree and brain are restored.`
          : 'There is no recent AI action to undo.',
        chipText: 'Reverting last action',
        actionType: 'undo',
        uiCommand: { type: 'refresh', payload: {} },
      };
    }

    // Fallback: Hybrid local semantic Ask + highlight matching nodes in 3D brain
    const ask = this.askRecord(q);
    return {
      reply: ask.answer,
      chipText: `Searching your sealed record for "${q.slice(0, 36)}"`,
      actionType: 'ask',
      uiCommand:
        ask.citations.length > 0
          ? {
              type: 'pulse_nodes',
              payload: { entryIds: ask.citations.map((c) => c.id) },
            }
          : undefined,
      data: ask,
    };
  }

  // -------------------- SAMPLE CORPUS SEEDING --------------------

  seedSampleCorpusIfEmpty(): { seeded: boolean; entriesCount: number; notesCount: number } {
    const countRow = this.db.prepare('SELECT COUNT(*) as c FROM entries').get() as { c: number };
    if (countRow.c > 0) {
      const nRow = this.db.prepare('SELECT COUNT(*) as c FROM notes').get() as { c: number };
      return { seeded: false, entriesCount: countRow.c, notesCount: nRow.c };
    }

    for (const f of SAMPLE_FOLDERS) {
      this.createFolder(f.name, f.colorIdx, f.description, f.id);
    }

    const seedEntries = generateSampleEntries();
    for (const se of seedEntries) {
      this.createEntry({
        id: se.id,
        folderId: se.folderId,
        kind: se.kind,
        title: se.title,
        content: se.content,
        sourceType: se.sourceType,
        speaker: se.speaker,
        editor: se.speaker === 'assistant' ? 'import:assistant' : 'user',
        createdAt: se.createdAt,
        threadId: se.threadId ?? null,
        tags: se.tags,
        isPrivate: se.isPrivate,
      });
    }

    const seedNotes = generateSampleNotes();
    for (const sn of seedNotes) {
      this.saveNote({
        id: sn.id,
        folderId: sn.folderId,
        title: sn.title,
        noteType: sn.noteType,
        vaultRelPath: sn.vaultRelPath,
        content: sn.content,
        lastReviewedAt: sn.lastReviewedAt,
        staleCount: sn.staleCount,
      });
    }

    // Add two useful preset Spaces
    this.createSpace('Research & Fieldwork', 'Thesis, Harbour sensor, and Tide logger', ['fld_thesis', 'fld_harbour', 'fld_tide']);
    this.createSpace('Personal Craft', 'Violin, Sourdough, Running, and Reading group', ['fld_violin', 'fld_sourdough', 'fld_running', 'fld_reading']);

    this.recomputeAllSpatialCoordinates();
    this.logAudit('seal', 'system', `Initialized AddyCorpus sample record (${seedEntries.length} sealed entries, ${seedNotes.length} notes)`);

    return { seeded: true, entriesCount: seedEntries.length, notesCount: seedNotes.length };
  }

  // -------------------- STATS & OUTBOUND SANITIZER --------------------

  getStats(): {
    totalEntries: number;
    totalVersions: number;
    totalNotes: number;
    totalFolders: number;
    redactionsTotal: number;
    healthHoldbackCount: number;
    privateCount: number;
    chainValid: boolean;
    merkleRoot: string;
  } {
    const eCount = (this.db.prepare('SELECT COUNT(*) as c FROM entries WHERE is_not_mine = 0').get() as { c: number }).c;
    const vCount = (this.db.prepare('SELECT COUNT(*) as c FROM entry_versions').get() as { c: number }).c;
    const nCount = (this.db.prepare('SELECT COUNT(*) as c FROM notes').get() as { c: number }).c;
    const fCount = (this.db.prepare('SELECT COUNT(*) as c FROM folders WHERE is_archived = 0').get() as { c: number }).c;
    const rSum = (this.db.prepare('SELECT COALESCE(SUM(redaction_count), 0) as s FROM entries').get() as { s: number }).s;
    const hCount = (this.db.prepare('SELECT COUNT(*) as c FROM entries WHERE is_health_holdback = 1').get() as { c: number }).c;
    const pCount = (this.db.prepare('SELECT COUNT(*) as c FROM entries WHERE is_private = 1').get() as { c: number }).c;
    const chain = this.verifyChain();
    return {
      totalEntries: eCount,
      totalVersions: vCount,
      totalNotes: nCount,
      totalFolders: fCount,
      redactionsTotal: rSum,
      healthHoldbackCount: hCount,
      privateCount: pCount,
      chainValid: chain.valid,
      merkleRoot: chain.merkleRoot,
    };
  }

  sanitizeOutboundPrompt(prompt: string, provider: string): string {
    const { sanitized, strippedCount } = sanitizeForOutbound(prompt);
    this.logAudit('llm_outbound', provider, `Outbound prompt sanitized (${strippedCount} PII item(s) withheld)`, {
      provider,
      strippedCount,
      charLength: sanitized.length,
    });
    return sanitized;
  }

  getWatcherCursor(sourceKey: string, filePath: string): { byteOffset: number; contentHash: string } | null {
    const row = this.db
      .prepare('SELECT byte_offset, content_hash FROM watcher_cursors WHERE source_key = ? AND file_path = ?')
      .get(sourceKey, filePath) as { byte_offset: number; content_hash: string } | undefined;
    if (!row) return null;
    return { byteOffset: Number(row.byte_offset), contentHash: String(row.content_hash) };
  }

  setWatcherCursor(sourceKey: string, filePath: string, byteOffset: number, contentHash: string): void {
    this.db
      .prepare(
        `INSERT OR REPLACE INTO watcher_cursors (source_key, file_path, byte_offset, content_hash, updated_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(sourceKey, filePath, byteOffset, contentHash, new Date().toISOString());
  }
}

function smoothSeries(values: number[], radius: number): number[] {
  if (radius <= 0 || values.length <= 1) return values;
  const sigma = Math.max(0.6, radius * 0.45);
  return values.map((_, i) => {
    let sum = 0;
    let wSum = 0;
    for (let j = 0; j < values.length; j++) {
      const dist = i - j;
      const w = Math.exp(-(dist * dist) / (2 * sigma * sigma));
      sum += values[j] * w;
      wSum += w;
    }
    return sum / (wSum || 1);
  });
}
