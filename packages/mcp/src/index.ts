#!/usr/bin/env node
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { AddyCorpusDB, ensureProtectedDataDir } from '@addycorpus/core';

const DAEMON_URL = process.env.ADDYCORPUS_URL ?? 'http://127.0.0.1:4190';
const dataDir = ensureProtectedDataDir(process.env.ADDYCORPUS_DATA_DIR);

// Direct SQLite fallback if daemon is offline
let fallbackDb: AddyCorpusDB | null = null;
function getFallbackDb(): AddyCorpusDB {
  if (!fallbackDb) {
    fallbackDb = new AddyCorpusDB(path.join(dataDir, 'demo.db'), path.join(dataDir, 'demo-vault'));
    fallbackDb.seedSampleCorpusIfEmpty();
  }
  return fallbackDb;
}

async function daemonFetch<T = unknown>(endpoint: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(`${DAEMON_URL}${endpoint}`, {
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(3500),
      ...init,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

async function pushUiCommand(type: string, payload: Record<string, unknown>, undoActionId?: string): Promise<void> {
  await daemonFetch('/api/ui/command', {
    method: 'POST',
    body: JSON.stringify({ type, payload, undoActionId, actor: 'mcp' }),
  });
}

function okText(data: unknown) {
  return {
    content: [{ type: 'text' as const, text: typeof data === 'string' ? data : JSON.stringify(data, null, 2) }],
  };
}

export function createAddyCorpusMcpServer(): McpServer {
  const server = new McpServer({
    name: 'addycorpus',
    version: '1.0.0',
  });

  // ==================== 1. SEARCH & ASK ====================

  server.tool(
    'search_record',
    'Hybrid local semantic + keyword search across sealed AddyCorpus entries (excludes Private and Not-Mine items).',
    {
      query: z.string().describe('Search keywords or natural-language concept'),
      folderId: z.string().optional(),
      startMonth: z.string().optional().describe('YYYY-MM lower bound'),
      endMonth: z.string().optional().describe('YYYY-MM upper bound'),
      limit: z.number().int().min(1).max(100).optional(),
    },
    async ({ query, folderId, startMonth, endMonth, limit }) => {
      const qs = new URLSearchParams({ q: query, limit: String(limit ?? 15) });
      if (folderId) qs.set('folderId', folderId);
      if (startMonth) qs.set('startMonth', startMonth);
      if (endMonth) qs.set('endMonth', endMonth);
      const viaDaemon = await daemonFetch(`/api/entries?${qs.toString()}`);
      if (viaDaemon) return okText(viaDaemon);
      return okText({
        entries: getFallbackDb().searchEntries(query, {
          folderId,
          startMonth,
          endMonth,
          limit: limit ?? 15,
          includePrivate: false,
        }),
      });
    }
  );

  server.tool(
    'ask_record',
    'Ask a plain-language question and receive cited answers from the sealed local record.',
    { question: z.string() },
    async ({ question }) => {
      const viaDaemon = await daemonFetch('/api/ask', {
        method: 'POST',
        body: JSON.stringify({ question }),
      });
      if (viaDaemon) return okText(viaDaemon);
      return okText(getFallbackDb().askRecord(question, { includePrivate: false }));
    }
  );

  server.tool(
    'get_record_stats',
    'Return counts of sealed entries, versions, notes, folders, redactions, and SHA-256 chain status.',
    {},
    async () => {
      const viaDaemon = await daemonFetch('/api/health');
      if (viaDaemon) return okText(viaDaemon);
      return okText({ stats: getFallbackDb().getStats() });
    }
  );

  server.tool(
    'verify_resume',
    'Verify résumé or bio bullet claims item-by-item against the user’s timestamped local record.',
    { text: z.string().describe('Plain text or bullet list of résumé claims to verify') },
    async ({ text }) => {
      const viaDaemon = await daemonFetch('/api/resume-check', {
        method: 'POST',
        body: JSON.stringify({ text }),
      });
      if (viaDaemon) return okText(viaDaemon);
      return okText(getFallbackDb().verifyResume(text));
    }
  );

  // ==================== 2. READ & EDIT ENTRIES ====================

  server.tool(
    'get_entry',
    'Read a single sealed entry with full append-only version history and speaker provenance.',
    { entryId: z.string() },
    async ({ entryId }) => {
      const viaDaemon = await daemonFetch(`/api/entries/${encodeURIComponent(entryId)}`);
      if (viaDaemon) return okText(viaDaemon);
      return okText({ entry: getFallbackDb().getEntryDetail(entryId, { includePrivate: false }) });
    }
  );

  server.tool(
    'get_thread',
    'Read all turns of a captured conversation thread in chronological order.',
    { threadId: z.string() },
    async ({ threadId }) => okText({ entries: getFallbackDb().getThread(threadId, { includePrivate: false }) })
  );

  server.tool(
    'get_timeline',
    'List entries within an optional date window (YYYY-MM).',
    {
      startMonth: z.string().optional(),
      endMonth: z.string().optional(),
      folderId: z.string().optional(),
      limit: z.number().int().optional(),
    },
    async ({ startMonth, endMonth, folderId, limit }) => {
      const qs = new URLSearchParams({ limit: String(limit ?? 50) });
      if (startMonth) qs.set('startMonth', startMonth);
      if (endMonth) qs.set('endMonth', endMonth);
      if (folderId) qs.set('folderId', folderId);
      const viaDaemon = await daemonFetch(`/api/entries?${qs.toString()}`);
      if (viaDaemon) return okText(viaDaemon);
      return okText({
        entries: getFallbackDb().listEntries({ startMonth, endMonth, folderId, limit: limit ?? 50, includePrivate: false }),
      });
    }
  );

  server.tool(
    'edit_entry',
    'Append a new sealed version to an existing entry (never overwrites original Version 1; attributes editor as agent).',
    {
      entryId: z.string(),
      content: z.string(),
      diffSummary: z.string().optional(),
      agentName: z.string().optional(),
    },
    async ({ entryId, content, diffSummary, agentName }) => {
      const editor = `agent:${agentName ?? 'MCP'}`;
      const viaDaemon = await daemonFetch(`/api/entries/${encodeURIComponent(entryId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ content, editor, speaker: 'agent_derived', diffSummary }),
      });
      await pushUiCommand('open_entry', { entryId, showDiff: true });
      if (viaDaemon) return okText(viaDaemon);
      return okText({ entry: getFallbackDb().editEntry(entryId, content, { editor, speaker: 'agent_derived', diffSummary }) });
    }
  );

  server.tool(
    'save_entry',
    'Save the current chat, dictated note, or decision into AddyCorpus (marked as saved at user direction).',
    {
      title: z.string(),
      content: z.string(),
      folderId: z.string().optional(),
      tags: z.array(z.string()).optional(),
    },
    async ({ title, content, folderId, tags }) => {
      const payload = { title, content, folderId, tags, kind: 'note', sourceType: 'manual', speaker: 'human', editor: 'user:via-mcp' };
      const viaDaemon = await daemonFetch('/api/entries', { method: 'POST', body: JSON.stringify(payload) });
      if (viaDaemon) return okText(viaDaemon);
      return okText({ entry: getFallbackDb().createEntry(payload as never) });
    }
  );

  // ==================== 3. NOTES & FOLDERS ====================

  server.tool(
    'list_notes',
    'List living docs, living spreads, hubs, ideas, beliefs, and daily notes in the local vault.',
    { folderId: z.string().optional() },
    async ({ folderId }) => {
      const qs = folderId ? `?folderId=${encodeURIComponent(folderId)}` : '';
      const viaDaemon = await daemonFetch(`/api/notes${qs}`);
      if (viaDaemon) return okText(viaDaemon);
      return okText({ notes: getFallbackDb().listNotes(folderId) });
    }
  );

  server.tool(
    'read_note',
    'Read a vault Markdown note by ID along with its backlinks and source citations.',
    { noteId: z.string() },
    async ({ noteId }) => okText({ note: getFallbackDb().getNoteById(noteId) })
  );

  server.tool(
    'update_note',
    'Create or update a plain Markdown note directly in the local vault.',
    {
      id: z.string().optional(),
      title: z.string(),
      content: z.string(),
      folderId: z.string().optional(),
      noteType: z.enum(['note', 'living_doc', 'living_spread', 'hub', 'idea', 'belief', 'daily', 'template']).optional(),
    },
    async (args) => {
      const viaDaemon = await daemonFetch('/api/notes', { method: 'POST', body: JSON.stringify(args) });
      if (viaDaemon) return okText(viaDaemon);
      return okText({ note: getFallbackDb().saveNote(args) });
    }
  );

  server.tool(
    'review_stale_notes',
    'Check living notes against newly captured entries, produce cited diffs, and open the Review drawer in the app.',
    {},
    async () => {
      const viaDaemon = await daemonFetch<{ reviews: unknown[] }>('/api/notes/review', { method: 'POST', body: '{}' });
      const reviews = viaDaemon?.reviews ?? getFallbackDb().reviewStaleNotes();
      await pushUiCommand('open_review', { reviews });
      return okText({ reviews });
    }
  );

  server.tool('list_folders', 'List all active folders with spectrum color indices and entry counts.', {}, async () => {
    const viaDaemon = await daemonFetch('/api/folders');
    if (viaDaemon) return okText(viaDaemon);
    return okText({ folders: getFallbackDb().listFolders(false) });
  });

  server.tool(
    'create_folder',
    'Create a new folder in AddyCorpus.',
    { name: z.string(), colorIdx: z.number().int().min(0).max(7).optional(), description: z.string().optional() },
    async (args) => {
      const viaDaemon = await daemonFetch('/api/folders', { method: 'POST', body: JSON.stringify(args) });
      if (viaDaemon) return okText(viaDaemon);
      return okText({ folder: getFallbackDb().createFolder(args.name, args.colorIdx, args.description ?? '') });
    }
  );

  server.tool(
    'merge_folders',
    'Merge sourceFolderId into targetFolderId with automatic snapshot for 1-click Undo.',
    { sourceFolderId: z.string(), targetFolderId: z.string() },
    async ({ sourceFolderId, targetFolderId }) => {
      const viaDaemon = await daemonFetch<{ snapshotId?: string }>('/api/folders/merge', {
        method: 'POST',
        body: JSON.stringify({ sourceFolderId, targetFolderId }),
      });
      const out = viaDaemon ?? getFallbackDb().mergeFolders(sourceFolderId, targetFolderId);
      await pushUiCommand(
        'show_brain',
        { folderId: targetFolderId, banner: 'Merged folders via MCP' },
        (out as { snapshotId?: string }).snapshotId
      );
      return okText(out);
    }
  );

  server.tool('undo_last_action', 'Revert the last folder merge, auto-organization, or not-mine action.', {}, async () => {
    const viaDaemon = await daemonFetch('/api/undo', { method: 'POST', body: '{}' });
    if (viaDaemon) return okText(viaDaemon);
    return okText(getFallbackDb().undoLastAction());
  });

  // ==================== 4. TAGGING ====================

  server.tool('list_tag_schemas', 'List built-in and custom tagging schemas with coverage metrics.', {}, async () => {
    const viaDaemon = await daemonFetch('/api/tags/schemas');
    if (viaDaemon) return okText(viaDaemon);
    return okText({ schemas: getFallbackDb().listTagSchemas() });
  });

  server.tool(
    'estimate_tagging',
    'Estimate entry count, tokens, and cost before running a tagging schema.',
    { schemaId: z.string() },
    async ({ schemaId }) => {
      const viaDaemon = await daemonFetch('/api/tags/estimate', { method: 'POST', body: JSON.stringify({ schemaId }) });
      if (viaDaemon) return okText(viaDaemon);
      return okText(getFallbackDb().estimateTaggingRun(schemaId));
    }
  );

  server.tool(
    'run_tagging',
    'Execute a tagging schema locally across the sealed record.',
    { schemaId: z.string() },
    async ({ schemaId }) => {
      const viaDaemon = await daemonFetch('/api/tags/run', { method: 'POST', body: JSON.stringify({ schemaId }) });
      if (viaDaemon) return okText(viaDaemon);
      return okText(getFallbackDb().runTaggingSchema(schemaId));
    }
  );

  // ==================== 5. LIVE WINDOW CONTROL ====================

  server.tool('ui_get_state', 'Read the current open view, active folder, selected entry, and filters in the AddyCorpus window.', {}, async () => {
    const viaDaemon = await daemonFetch('/api/ui/state');
    return okText(viaDaemon ?? { state: { view: 'offline' }, connectedClients: 0 });
  });

  server.tool(
    'ui_show_brain',
    'Drive the open AddyCorpus 3D brain window: isolate a folder, highlight entry IDs, or filter a date range.',
    {
      folderId: z.string().nullable().optional(),
      startMonth: z.string().nullable().optional(),
      endMonth: z.string().nullable().optional(),
      highlightIds: z.array(z.string()).optional(),
      banner: z.string().optional(),
    },
    async (payload) => {
      await pushUiCommand('show_brain', payload as Record<string, unknown>);
      return okText({ ok: true, command: 'show_brain', payload });
    }
  );

  server.tool(
    'ui_show_table',
    'Switch the open AddyCorpus window to the Table view with specified X/Y axes and visual chart form.',
    {
      xAxis: z.enum(['month', 'week', 'folder', 'source', 'speaker', 'kind', 'tag']).default('month'),
      yAxis: z.enum(['month', 'week', 'folder', 'source', 'speaker', 'kind', 'tag']).default('folder'),
      chartMode: z
        .enum(['dot_matrix', 'heatmap', 'stacked_bars', 'numeric_grid', 'bubble_matrix', 'sparklines'])
        .default('dot_matrix'),
      banner: z.string().optional(),
    },
    async (payload) => {
      await pushUiCommand('show_table', { ...payload, banner: payload.banner ?? 'Your AI is showing a table' });
      return okText({ ok: true, command: 'show_table', payload });
    }
  );

  server.tool(
    'ui_show_waves',
    'Switch the open AddyCorpus window to the Waves topic-activity timeline.',
    { scale: z.enum(['linear', 'log', 'normalized']).optional(), smoothing: z.number().min(0).max(10).optional() },
    async (payload) => {
      await pushUiCommand('show_waves', { ...payload, banner: 'Your AI is showing Waves' });
      return okText({ ok: true, command: 'show_waves', payload });
    }
  );

  server.tool(
    'ui_open_entry',
    'Slide open the "An entry" inspector drawer in the AddyCorpus window.',
    { entryId: z.string(), showDiff: z.boolean().optional() },
    async (payload) => {
      await pushUiCommand('open_entry', payload as Record<string, unknown>);
      return okText({ ok: true, command: 'open_entry', payload });
    }
  );

  server.tool(
    'ui_open_review',
    'Open the Living Note Review drawer in the AddyCorpus window.',
    {},
    async () => {
      const viaDaemon = await daemonFetch<{ reviews: unknown[] }>('/api/notes/review', { method: 'POST', body: '{}' });
      const reviews = viaDaemon?.reviews ?? getFallbackDb().reviewStaleNotes();
      await pushUiCommand('open_review', { reviews });
      return okText({ ok: true, count: reviews.length });
    }
  );

  // ==================== 6. RECORD HYGIENE ====================

  server.tool(
    'mark_not_mine',
    'Mark an entry, thread, or folder as not yours — immediately removing it from the brain, search, and notes.',
    { entryId: z.string().optional(), threadId: z.string().optional(), folderId: z.string().optional() },
    async ({ entryId, threadId, folderId }) => {
      if (entryId) {
        const viaDaemon = await daemonFetch(`/api/entries/${encodeURIComponent(entryId)}/not-mine`, { method: 'POST', body: '{}' });
        await pushUiCommand('refresh', { banner: 'Removed "Not mine" entry' });
        if (viaDaemon) return okText(viaDaemon);
      }
      const res = getFallbackDb().markNotMine({ entryId, threadId, folderId });
      await pushUiCommand('refresh', { banner: `Removed ${res.removedCount} "Not mine" entries` });
      return okText(res);
    }
  );

  server.tool(
    'add_exclusion_rule',
    'Add an ingestion exclusion rule (by source, folder_path, keyword, or regex).',
    { ruleType: z.enum(['source', 'folder_path', 'keyword', 'regex']), pattern: z.string() },
    async (args) => {
      const viaDaemon = await daemonFetch('/api/exclusions', { method: 'POST', body: JSON.stringify(args) });
      if (viaDaemon) return okText(viaDaemon);
      return okText({ rule: getFallbackDb().addExclusionRule(args.ruleType, args.pattern) });
    }
  );

  server.tool('verify_chain', 'Cryptographically verify the entire append-only SHA-256 hash chain and Merkle root.', {}, async () => {
    const viaDaemon = await daemonFetch('/api/chain/verify');
    if (viaDaemon) return okText(viaDaemon);
    return okText(getFallbackDb().verifyChain());
  });

  server.tool(
    'export_proof',
    'Export an offline-verifiable cryptographic proof bundle (.proof.json) for a sealed entry.',
    { entryId: z.string() },
    async ({ entryId }) => {
      const viaDaemon = await daemonFetch(`/api/entries/${encodeURIComponent(entryId)}/proof`);
      if (viaDaemon) return okText(viaDaemon);
      return okText(getFallbackDb().exportProof(entryId));
    }
  );

  server.tool(
    'timestamp_record',
    'Anchor the current 32-byte Merkle root digest via OpenTimestamps (0 bytes plaintext leave the device).',
    {},
    async () => {
      const viaDaemon = await daemonFetch('/api/chain/ots', { method: 'POST', body: '{}' });
      if (viaDaemon) return okText(viaDaemon);
      return okText(await getFallbackDb().anchorOpenTimestamps());
    }
  );

  return server;
}

// Run over stdio when executed directly
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isMain) {
  const server = createAddyCorpusMcpServer();
  const transport = new StdioServerTransport();
  server.connect(transport).catch((err) => {
    console.error('[AddyCorpus MCP] fatal error:', err);
    process.exit(1);
  });
}
