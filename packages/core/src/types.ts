export type SpeakerType = 'human' | 'assistant' | 'other' | 'agent_derived';

export type EntryKind =
  | 'chat_turn'
  | 'note'
  | 'file'
  | 'highlight'
  | 'quick_note'
  | 'commit'
  | 'living_doc';

export type SourceType =
  | 'claude_code'
  | 'codex'
  | 'antigravity'
  | 'gemini_cli'
  | 'lm_studio'
  | 'web_claude'
  | 'web_chatgpt'
  | 'web_gemini'
  | 'web_grok'
  | 'obsidian'
  | 'export'
  | 'apple_notes'
  | 'voice_memos'
  | 'calendar'
  | 'reminders'
  | 'safari'
  | 'mail'
  | 'messages'
  | 'git'
  | 'pdf'
  | 'ocr_image'
  | 'discord'
  | 'telegram'
  | 'whatsapp'
  | 'slack'
  | 'kindle'
  | 'zotero'
  | 'manual';

export type NoteType =
  | 'note'
  | 'living_doc'
  | 'living_spread'
  | 'hub'
  | 'idea'
  | 'belief'
  | 'daily'
  | 'template';

export interface Folder {
  id: string;
  name: string;
  colorIdx: number; // 0..7 spectrum index
  parentId: string | null;
  description: string;
  isArchived: boolean;
  entryCount: number;
  createdAt: string;
}

export interface EntryVersion {
  id: string;
  entryId: string;
  versionNum: number;
  content: string;
  speaker: SpeakerType;
  editor: string; // 'user' | 'import' | 'agent:...'
  diffSummary: string;
  createdAt: string;
  prevHash: string;
  entryHash: string;
}

export interface Entry {
  id: string;
  kind: EntryKind;
  title: string;
  content: string;
  sourceType: SourceType;
  sourceUri: string;
  threadId: string | null;
  folderId: string | null;
  folderName?: string;
  folderColorIdx?: number;
  createdAt: string;
  updatedAt: string;
  isPrivate: boolean;
  isNotMine: boolean;
  isHealthHoldback: boolean;
  speaker: SpeakerType;
  editor: string;
  currentVersion: number;
  entryHash: string;
  brainPos: [number, number, number];
  clusterPos: [number, number, number];
  region: 'cortex' | 'cerebellum' | 'spine';
  tags: string[];
  redactionCount: number;
  score?: number;
}

export interface EntryDetail extends Entry {
  versions: EntryVersion[];
  relatedIds: string[];
}

export interface NoteCitation {
  id: string;
  noteId: string;
  lineNum: number;
  entryId: string;
  entryTitle: string;
  entryVersion: number;
  excerpt: string;
  createdAt: string;
}

export interface Note {
  id: string;
  title: string;
  vaultRelPath: string;
  noteType: NoteType;
  folderId: string | null;
  folderName?: string;
  folderColorIdx?: number;
  content: string;
  lastReviewedAt: string;
  staleCount: number;
  updatedAt: string;
  createdAt: string;
  backlinks: string[];
  citations: NoteCitation[];
}

export interface DiffToken {
  type: 'equal' | 'del' | 'ins';
  text: string;
}

export interface NoteReviewItem {
  id: string;
  noteId: string;
  noteTitle: string;
  folderId: string | null;
  folderColorIdx: number;
  status: 'updated' | 'still_holds' | 'accepted' | 'reverted';
  summary: string;
  originalContent: string;
  proposedContent: string;
  diff: DiffToken[];
  citedEntries: Array<{ id: string; title: string; date: string; excerpt: string }>;
  createdAt: string;
}

export interface Space {
  id: string;
  name: string;
  description: string;
  folderIds: string[];
  isShared: boolean;
  members: string[];
  createdAt: string;
}

export interface TagSchema {
  id: string;
  name: string;
  description: string;
  tags: string[];
  accuracyScore: number | null;
  coveragePct: number;
  createdAt: string;
}

export interface ExclusionRule {
  id: string;
  ruleType: 'source' | 'folder_path' | 'keyword' | 'regex';
  pattern: string;
  enabled: boolean;
  createdAt: string;
}

export interface AuditLogItem {
  id: string;
  eventType:
    | 'mcp_call'
    | 'llm_outbound'
    | 'redaction'
    | 'seal'
    | 'export_proof'
    | 'backup'
    | 'ots_anchor'
    | 'watcher';
  actor: string;
  summary: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export type TableAxis = 'month' | 'week' | 'folder' | 'source' | 'speaker' | 'kind' | 'tag';
export type TableChartMode =
  | 'dot_matrix'
  | 'heatmap'
  | 'stacked_bars'
  | 'numeric_grid'
  | 'bubble_matrix'
  | 'sparklines';

export interface TableQuery {
  xAxis: TableAxis;
  yAxis: TableAxis;
  filterAxis?: TableAxis;
  filterValue?: string;
  chartMode?: TableChartMode;
  spaceId?: string | null;
}

export interface TableResult {
  title: string;
  xAxis: TableAxis;
  yAxis: TableAxis;
  chartMode: TableChartMode;
  xLabels: string[];
  yLabels: Array<{ key: string; label: string; colorIdx?: number; total: number }>;
  matrix: number[][]; // [yIdx][xIdx]
  maxValue: number;
  totalEntries: number;
}

export interface WavesQuery {
  folderIds?: string[];
  scale?: 'linear' | 'log' | 'normalized';
  smoothing?: number; // 0..10
  spaceId?: string | null;
}

export interface WavesSeries {
  folderId: string;
  name: string;
  colorIdx: number;
  values: number[];
  rawValues: number[];
  total: number;
}

export interface WavesResult {
  months: string[];
  scale: 'linear' | 'log' | 'normalized';
  smoothing: number;
  series: WavesSeries[];
}

export interface ResumeClaimResult {
  claim: string;
  status: 'verified' | 'partial' | 'unverified';
  confidence: number;
  citations: Array<{
    entryId: string;
    title: string;
    date: string;
    speaker: SpeakerType;
    excerpt: string;
  }>;
  explanation: string;
}

export interface ResumeCheckResult {
  checkedAt: string;
  totalClaims: number;
  verifiedCount: number;
  partialCount: number;
  unverifiedCount: number;
  claims: ResumeClaimResult[];
}

export interface ChainVerification {
  valid: boolean;
  totalVersions: number;
  checkedAt: string;
  headHash: string;
  merkleRoot: string;
  brokenAtVersionId?: string;
  reason?: string;
}

export interface ProofBundle {
  format: 'addycorpus-proof-v1';
  generatedAt: string;
  entryId: string;
  title: string;
  version: EntryVersion;
  merkleRoot: string;
  merkleProof: Array<{ hash: string; position: 'left' | 'right' }>;
  otsReceipt?: {
    status: 'pending' | 'anchored';
    calendarUrl: string;
    submittedAt: string;
    digestHex: string;
  } | null;
}

export interface TimelineBucket {
  month: string; // YYYY-MM
  label: string; // e.g. 'Apr'
  count: number;
  byFolder: Record<string, number>;
}

export interface BrainSnapshot {
  nodes: Array<{
    id: string;
    title: string;
    kind: EntryKind;
    folderId: string | null;
    colorIdx: number;
    region: 'cortex' | 'cerebellum' | 'spine';
    brainPos: [number, number, number];
    clusterPos: [number, number, number];
    createdAt: string;
    month: string;
    speaker: SpeakerType;
    isPrivate: boolean;
  }>;
  edges: Array<{ source: string; target: string; weight: number }>;
  folders: Folder[];
  timeline: TimelineBucket[];
  totalEntries: number;
  totalNotes: number;
  wordsOnBrain: Array<{ text: string; pos: [number, number, number]; colorIdx: number; folderId: string }>;
}

export interface UICommand {
  id: string;
  type:
    | 'show_brain'
    | 'show_table'
    | 'show_waves'
    | 'open_entry'
    | 'open_review'
    | 'pulse_nodes'
    | 'banner'
    | 'refresh'
    | 'ai_status';
  payload: Record<string, unknown>;
  undoActionId?: string;
  actor: string;
  timestamp: string;
}

export interface AppSettings {
  mode: 'demo' | 'personal';
  theme: 'phase1_black' | 'phase2_paper' | 'phase3_crt' | 'obsidian_slate' | 'deep_midnight' | 'warm_ink';
  palette: 'spectrum' | 'lava' | 'ocean' | 'forest' | 'ultraviolet' | 'amber' | 'mono';
  aiProvider: 'none' | 'ollama' | 'lm_studio' | 'openai' | 'anthropic' | 'gemini';
  aiModel: string;
  aiEndpoint: string;
  vaultPath: string;
  otsEnabled: boolean;
  lockEnabled: boolean;
  redactionEnabled: boolean;
  healthHoldbackEnabled: boolean;
  watchers: Record<string, boolean>;
}
