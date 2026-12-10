import type { AppThemeId, DataPaletteId } from './palettes';

export type SpeakerType = 'human' | 'assistant' | 'other' | 'agent_derived';
export type EntryKind = 'chat_turn' | 'note' | 'file' | 'highlight' | 'quick_note' | 'commit' | 'living_doc';
export type NoteType = 'note' | 'living_doc' | 'living_spread' | 'hub' | 'idea' | 'belief' | 'daily' | 'template';
export type TableAxis = 'month' | 'week' | 'folder' | 'source' | 'speaker' | 'kind' | 'tag';
export type TableChartMode =
  | 'dot_matrix'
  | 'heatmap'
  | 'stacked_bars'
  | 'numeric_grid'
  | 'bubble_matrix'
  | 'sparklines';

export interface Folder {
  id: string;
  name: string;
  colorIdx: number;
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
  editor: string;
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
  sourceType: string;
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

export interface TimelineBucket {
  month: string;
  label: string;
  count: number;
  byFolder: Record<string, number>;
}

export interface BrainNode {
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
}

export interface BrainSnapshot {
  nodes: BrainNode[];
  edges: Array<{ source: string; target: string; weight: number }>;
  folders: Folder[];
  timeline: TimelineBucket[];
  totalEntries: number;
  totalNotes: number;
  wordsOnBrain: Array<{ text: string; pos: [number, number, number]; colorIdx: number; folderId: string }>;
}

export interface TableResult {
  title: string;
  xAxis: TableAxis;
  yAxis: TableAxis;
  chartMode: TableChartMode;
  xLabels: string[];
  yLabels: Array<{ key: string; label: string; colorIdx?: number; total: number }>;
  matrix: number[][];
  maxValue: number;
  totalEntries: number;
}

export interface WavesResult {
  months: string[];
  scale: 'linear' | 'log' | 'normalized';
  smoothing: number;
  series: Array<{
    folderId: string;
    name: string;
    colorIdx: number;
    values: number[];
    rawValues: number[];
    total: number;
  }>;
}

export interface ResumeCheckResult {
  checkedAt: string;
  totalClaims: number;
  verifiedCount: number;
  partialCount: number;
  unverifiedCount: number;
  claims: Array<{
    claim: string;
    status: 'verified' | 'partial' | 'unverified';
    confidence: number;
    citations: Array<{ entryId: string; title: string; date: string; speaker: SpeakerType; excerpt: string }>;
    explanation: string;
  }>;
}

export interface ChainVerification {
  valid: boolean;
  totalVersions: number;
  checkedAt: string;
  headHash: string;
  merkleRoot: string;
  reason?: string;
}

export interface ExclusionRule {
  id: string;
  ruleType: 'source' | 'folder_path' | 'keyword' | 'regex';
  pattern: string;
  enabled: boolean;
  createdAt: string;
}

export interface WatcherDescriptor {
  key: string;
  label: string;
  category: 'ai_cli' | 'vault' | 'exports' | 'macos';
  sourceType: string;
  defaultPath: string;
  detected: boolean;
  enabled: boolean;
  description: string;
}

export interface AuditLogItem {
  id: string;
  eventType: string;
  actor: string;
  summary: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface AppSettings {
  mode: 'demo' | 'personal';
  theme: AppThemeId;
  palette: DataPaletteId;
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
