import crypto from 'node:crypto';
import fs from 'node:fs';
import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  AddyCorpusDB,
  ensureProtectedDataDir,
  type AppSettings,
  type ExclusionRule,
  type TableQuery,
  type UICommand,
  type WavesQuery,
} from '@addycorpus/core';
import { ingestLocalGitRepo, ingestStructuredExport } from './importers/parsers.js';
import { LocalWatcherManager } from './watchers/watcherManager.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.ADDYCORPUS_PORT ?? 4190);
const HOST = process.env.ADDYCORPUS_HOST ?? '127.0.0.1';

const dataDir = ensureProtectedDataDir(process.env.ADDYCORPUS_DATA_DIR);
const demoDbPath = path.join(dataDir, 'demo.db');
const personalDbPath = path.join(dataDir, 'personal.db');

const demoDb = new AddyCorpusDB(demoDbPath, path.join(dataDir, 'demo-vault'));
demoDb.seedSampleCorpusIfEmpty();
demoDb.recomputeAllSpatialCoordinates();
const personalDb = new AddyCorpusDB(personalDbPath, path.join(dataDir, 'vault'));

// Local bearer token for Chrome extension & MCP pairing (stored in ~/.addycorpus/local-token)
const tokenPath = path.join(dataDir, 'local-token');
let localToken: string;
if (fs.existsSync(tokenPath)) {
  localToken = fs.readFileSync(tokenPath, 'utf8').trim();
} else {
  localToken = `ac_local_${crypto.randomBytes(18).toString('hex')}`;
  fs.writeFileSync(tokenPath, localToken, { mode: 0o600 });
}

let activeMode: 'demo' | 'personal' = 'demo';
const getActiveDb = (): AddyCorpusDB => (activeMode === 'demo' ? demoDb : personalDb);

let currentUiState: Record<string, unknown> = {
  view: 'brain',
  selectedFolderId: null,
  selectedEntryId: null,
  morph: 0,
  wordsOnBrain: true,
  activeSpaceId: null,
  timeRange: null,
};

const wsClients = new Set<WebSocket>();
function broadcastUiCommand(cmd: UICommand): void {
  const raw = JSON.stringify({ type: 'ui_command', command: cmd });
  for (const sock of wsClients) {
    if (sock.readyState === 1) sock.send(raw);
  }
}

const watchers = new LocalWatcherManager(getActiveDb, ({ sourceKey, entryIds }) => {
  broadcastUiCommand({
    id: `cmd_${crypto.randomBytes(4).toString('hex')}`,
    type: 'pulse_nodes',
    payload: { entryIds, sourceKey },
    actor: `watcher:${sourceKey}`,
    timestamp: new Date().toISOString(),
  });
});

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  });
  res.end(JSON.stringify(body));
}

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const str = Buffer.concat(chunks).toString('utf8').trim();
  if (!str) return {};
  return JSON.parse(str) as Record<string, unknown>;
}

function getMcpConfigs(): Record<string, unknown> {
  const mcpEntryPath = path.resolve(__dirname, '../../mcp/dist/index.js');
  const standardServer = {
    command: process.execPath,
    args: [mcpEntryPath],
    env: {
      ADDYCORPUS_URL: `http://${HOST}:${PORT}`,
      ADDYCORPUS_DATA_DIR: dataDir,
    },
  };
  return {
    mcpEntryPath,
    daemonUrl: `http://${HOST}:${PORT}`,
    localToken,
    clients: {
      claude_code: {
        label: 'Claude Code',
        command: `claude mcp add addycorpus -- ${process.execPath} ${mcpEntryPath}`,
        config: { mcpServers: { addycorpus: standardServer } },
      },
      claude_desktop: {
        label: 'Claude Desktop',
        configPath: '~/Library/Application Support/Claude/claude_desktop_config.json',
        config: { mcpServers: { addycorpus: standardServer } },
      },
      cursor: {
        label: 'Cursor',
        configPath: '~/.cursor/mcp.json',
        config: { mcpServers: { addycorpus: standardServer } },
      },
      windsurf: {
        label: 'Windsurf',
        configPath: '~/.codeium/windsurf/mcp_config.json',
        config: { mcpServers: { addycorpus: standardServer } },
      },
      antigravity: {
        label: 'Antigravity',
        configPath: '~/.gemini/antigravity/mcp_config.json',
        config: { mcpServers: { addycorpus: standardServer } },
      },
      codex: {
        label: 'Codex CLI',
        configPath: '~/.codex/config.toml',
        config: { mcpServers: { addycorpus: standardServer } },
      },
      gemini_cli: {
        label: 'Gemini CLI',
        configPath: '~/.gemini/settings.json',
        config: { mcpServers: { addycorpus: standardServer } },
      },
    },
  };
}

// Optional static frontend serving when packages/web/dist exists
const webDistDir = path.resolve(__dirname, '../../web/dist');
const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
};

function tryServeStatic(reqPath: string, res: ServerResponse): boolean {
  if (!fs.existsSync(webDistDir)) return false;
  const clean = reqPath === '/' ? '/index.html' : reqPath.split('?')[0];
  let filePath = path.join(webDistDir, clean);
  if (!filePath.startsWith(webDistDir)) return false;
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(webDistDir, 'index.html');
  }
  if (!fs.existsSync(filePath)) return false;
  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
  return true;
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    });
    res.end();
    return;
  }

  const url = new URL(req.url ?? '/', `http://${HOST}:${PORT}`);
  const pathname = url.pathname;
  const db = getActiveDb();

  try {
    // Health & Mode
    if (pathname === '/api/health' && req.method === 'GET') {
      return sendJson(res, 200, {
        ok: true,
        name: 'AddyCorpus',
        mode: activeMode,
        unlocked: db.isUnlocked(),
        stats: db.getStats(),
        dataDir,
      });
    }

    if (pathname === '/api/mode' && req.method === 'POST') {
      const body = await readBody(req);
      const next = body.mode === 'personal' ? 'personal' : 'demo';
      activeMode = next;
      const nextDb = getActiveDb();
      nextDb.updateSettings({ mode: next });
      broadcastUiCommand({
        id: `cmd_${crypto.randomBytes(4).toString('hex')}`,
        type: 'refresh',
        payload: { mode: next },
        actor: 'user',
        timestamp: new Date().toISOString(),
      });
      return sendJson(res, 200, { mode: activeMode, stats: nextDb.getStats() });
    }

    // Brain Snapshot
    if (pathname === '/api/brain' && req.method === 'GET') {
      const spaceId = url.searchParams.get('spaceId');
      return sendJson(res, 200, db.getBrainSnapshot(spaceId));
    }

    // Entries CRUD, Edit, Search, Ask, Proof, Not-Mine, Private
    if (pathname === '/api/entries' && req.method === 'GET') {
      const q = url.searchParams.get('q');
      const folderId = url.searchParams.get('folderId');
      const startMonth = url.searchParams.get('startMonth') ?? undefined;
      const endMonth = url.searchParams.get('endMonth') ?? undefined;
      const limit = Number(url.searchParams.get('limit') ?? 100);
      const items = q
        ? db.searchEntries(q, { folderId, startMonth, endMonth, limit })
        : db.listEntries({ folderId, startMonth, endMonth, limit });
      return sendJson(res, 200, { entries: items });
    }

    if (pathname === '/api/entries' && req.method === 'POST') {
      const body = await readBody(req);
      const created = db.createEntry({
        title: String(body.title ?? 'Untitled Entry'),
        content: String(body.content ?? ''),
        kind: (body.kind as never) ?? 'note',
        sourceType: (body.sourceType as never) ?? 'manual',
        sourceUri: String(body.sourceUri ?? ''),
        folderId: (body.folderId as string | null | undefined) ?? undefined,
        speaker: (body.speaker as never) ?? 'human',
        editor: String(body.editor ?? 'user'),
        tags: Array.isArray(body.tags) ? (body.tags as string[]) : undefined,
        isPrivate: Boolean(body.isPrivate),
      });
      if (!created) return sendJson(res, 200, { excluded: true, entry: null });
      broadcastUiCommand({
        id: `cmd_${crypto.randomBytes(4).toString('hex')}`,
        type: 'pulse_nodes',
        payload: { entryIds: [created.id] },
        actor: created.editor,
        timestamp: new Date().toISOString(),
      });
      return sendJson(res, 201, { entry: created });
    }

    const entryMatch = pathname.match(/^\/api\/entries\/([^/]+)$/);
    if (entryMatch && req.method === 'GET') {
      const detail = db.getEntryDetail(entryMatch[1]);
      if (!detail) return sendJson(res, 404, { error: 'Entry not found' });
      return sendJson(res, 200, { entry: detail });
    }

    if (entryMatch && req.method === 'PATCH') {
      const body = await readBody(req);
      const updated = db.editEntry(entryMatch[1], String(body.content ?? ''), {
        editor: String(body.editor ?? 'user'),
        speaker: body.speaker as never,
        diffSummary: body.diffSummary ? String(body.diffSummary) : undefined,
        title: body.title ? String(body.title) : undefined,
      });
      if (!updated) return sendJson(res, 404, { error: 'Entry not found' });
      return sendJson(res, 200, { entry: updated });
    }

    const entryProofMatch = pathname.match(/^\/api\/entries\/([^/]+)\/proof$/);
    if (entryProofMatch && req.method === 'GET') {
      const proof = db.exportProof(entryProofMatch[1]);
      if (!proof) return sendJson(res, 404, { error: 'Entry not found' });
      return sendJson(res, 200, proof);
    }

    const entryNotMineMatch = pathname.match(/^\/api\/entries\/([^/]+)\/not-mine$/);
    if (entryNotMineMatch && req.method === 'POST') {
      const resNm = db.markNotMine({ entryId: entryNotMineMatch[1] });
      return sendJson(res, 200, resNm);
    }

    const entryPrivMatch = pathname.match(/^\/api\/entries\/([^/]+)\/private$/);
    if (entryPrivMatch && req.method === 'POST') {
      const body = await readBody(req);
      const updated = db.setEntryPrivate(entryPrivMatch[1], Boolean(body.isPrivate));
      return sendJson(res, 200, { entry: updated });
    }

    // Search & Ask
    if (pathname === '/api/ask' && req.method === 'POST') {
      const body = await readBody(req);
      const result = db.askRecord(String(body.question ?? ''));
      return sendJson(res, 200, result);
    }

    // Talk to it (Your AI live dock)
    if (pathname === '/api/talk' && req.method === 'POST') {
      const body = await readBody(req);
      const result = db.handleTalkCommand(String(body.message ?? ''), Boolean(body.confirmed));
      if (result.uiCommand) {
        broadcastUiCommand({
          id: `cmd_${crypto.randomBytes(4).toString('hex')}`,
          type: result.uiCommand.type,
          payload: result.uiCommand.payload,
          undoActionId: result.uiCommand.undoActionId,
          actor: 'Your AI',
          timestamp: new Date().toISOString(),
        });
      }
      return sendJson(res, 200, result);
    }

    if (pathname === '/api/undo' && req.method === 'POST') {
      const out = db.undoLastAction();
      broadcastUiCommand({
        id: `cmd_${crypto.randomBytes(4).toString('hex')}`,
        type: 'refresh',
        payload: {},
        actor: 'user',
        timestamp: new Date().toISOString(),
      });
      return sendJson(res, 200, out);
    }

    // Folders
    if (pathname === '/api/folders' && req.method === 'GET') {
      return sendJson(res, 200, { folders: db.listFolders(false) });
    }
    if (pathname === '/api/folders' && req.method === 'POST') {
      const body = await readBody(req);
      const f = db.createFolder(
        String(body.name ?? 'New Folder'),
        typeof body.colorIdx === 'number' ? body.colorIdx : undefined,
        String(body.description ?? '')
      );
      return sendJson(res, 201, { folder: f });
    }
    if (pathname === '/api/folders/merge' && req.method === 'POST') {
      const body = await readBody(req);
      const out = db.mergeFolders(String(body.sourceFolderId), String(body.targetFolderId));
      return sendJson(res, 200, out);
    }
    if (pathname === '/api/folders/auto-organize' && req.method === 'POST') {
      return sendJson(res, 200, db.autoOrganizeOffline());
    }

    // Notes & Living Review
    if (pathname === '/api/notes' && req.method === 'GET') {
      const folderId = url.searchParams.get('folderId');
      return sendJson(res, 200, { notes: db.listNotes(folderId) });
    }
    if (pathname === '/api/notes' && req.method === 'POST') {
      const body = await readBody(req);
      const saved = db.saveNote({
        id: body.id ? String(body.id) : undefined,
        title: String(body.title ?? 'Untitled Note'),
        content: String(body.content ?? ''),
        noteType: (body.noteType as never) ?? 'note',
        folderId: (body.folderId as string | null | undefined) ?? undefined,
      });
      return sendJson(res, 200, { note: saved });
    }
    if (pathname === '/api/notes/daily' && req.method === 'POST') {
      const body = await readBody(req);
      const saved = db.appendDailyNote(String(body.text ?? ''));
      return sendJson(res, 200, { note: saved });
    }
    if (pathname === '/api/notes/review' && req.method === 'POST') {
      const reviews = db.reviewStaleNotes();
      return sendJson(res, 200, { reviews });
    }
    if (pathname === '/api/notes/review/accept' && req.method === 'POST') {
      const body = await readBody(req);
      return sendJson(res, 200, { review: db.acceptNoteReview(String(body.reviewId)) });
    }
    if (pathname === '/api/notes/review/undo' && req.method === 'POST') {
      const body = await readBody(req);
      return sendJson(res, 200, { review: db.undoNoteReview(String(body.reviewId)) });
    }

    // Tables & Waves
    if (pathname === '/api/tables' && req.method === 'POST') {
      const body = (await readBody(req)) as unknown as TableQuery;
      return sendJson(res, 200, db.buildTable({
        xAxis: body.xAxis ?? 'month',
        yAxis: body.yAxis ?? 'folder',
        filterAxis: body.filterAxis,
        filterValue: body.filterValue,
        chartMode: body.chartMode ?? 'dot_matrix',
        spaceId: body.spaceId,
      }));
    }
    if (pathname === '/api/waves' && req.method === 'POST') {
      const body = (await readBody(req)) as unknown as WavesQuery;
      return sendJson(res, 200, db.buildWaves(body));
    }

    // Spaces & Encrypted AddySpaces
    if (pathname === '/api/spaces' && req.method === 'GET') {
      return sendJson(res, 200, { spaces: db.listSpaces() });
    }
    if (pathname === '/api/spaces' && req.method === 'POST') {
      const body = await readBody(req);
      const sp = db.createSpace(
        String(body.name ?? 'New Space'),
        String(body.description ?? ''),
        Array.isArray(body.folderIds) ? (body.folderIds as string[]) : [],
        Boolean(body.isShared),
        Array.isArray(body.members) ? (body.members as string[]) : ['You']
      );
      return sendJson(res, 201, { space: sp });
    }
    if (pathname === '/api/spaces/export' && req.method === 'POST') {
      const body = await readBody(req);
      const bundle = db.exportEncryptedSpaceBundle(
        String(body.spaceId),
        String(body.passphrase ?? 'addycorpus'),
        String(body.contributor ?? 'Aditya')
      );
      return sendJson(res, 200, { encryptedBundle: bundle });
    }
    if (pathname === '/api/spaces/import' && req.method === 'POST') {
      const body = await readBody(req);
      const resImp = db.importEncryptedSpaceBundle(
        String(body.encryptedBundle),
        String(body.passphrase ?? 'addycorpus')
      );
      return sendJson(res, 200, resImp);
    }

    // Tagging
    if (pathname === '/api/tags/schemas' && req.method === 'GET') {
      return sendJson(res, 200, { schemas: db.listTagSchemas() });
    }
    if (pathname === '/api/tags/estimate' && req.method === 'POST') {
      const body = await readBody(req);
      return sendJson(res, 200, db.estimateTaggingRun(String(body.schemaId ?? '')));
    }
    if (pathname === '/api/tags/run' && req.method === 'POST') {
      const body = await readBody(req);
      return sendJson(res, 200, db.runTaggingSchema(String(body.schemaId ?? '')));
    }

    // Resume Verification
    if (pathname === '/api/resume-check' && req.method === 'POST') {
      const body = await readBody(req);
      return sendJson(res, 200, db.verifyResume(String(body.text ?? '')));
    }

    // Chain Verification & OpenTimestamps
    if (pathname === '/api/chain/verify' && req.method === 'GET') {
      return sendJson(res, 200, db.verifyChain());
    }
    if (pathname === '/api/chain/ots' && req.method === 'POST') {
      const receipt = await db.anchorOpenTimestamps();
      return sendJson(res, 200, receipt);
    }

    // Privacy Lock, Exclusions, Audit Log, Settings
    if (pathname === '/api/settings' && req.method === 'GET') {
      return sendJson(res, 200, {
        settings: db.getSettings(),
        security: watchers.getSecurityEnvironmentStatus(),
        unlocked: db.isUnlocked(),
      });
    }
    if (pathname === '/api/settings' && req.method === 'PATCH') {
      const body = (await readBody(req)) as Partial<AppSettings>;
      return sendJson(res, 200, { settings: db.updateSettings(body) });
    }
    if (pathname === '/api/privacy/lock' && req.method === 'POST') {
      const body = await readBody(req);
      if (body.action === 'set_passcode') return sendJson(res, 200, db.setPasscode(String(body.passcode ?? '')));
      if (body.action === 'unlock') return sendJson(res, 200, { unlocked: db.unlockWithPasscode(String(body.passcode ?? '')) });
      db.lockPrivateVault();
      return sendJson(res, 200, { unlocked: false });
    }
    if (pathname === '/api/exclusions' && req.method === 'GET') {
      return sendJson(res, 200, { rules: db.listExclusionRules() });
    }
    if (pathname === '/api/exclusions' && req.method === 'POST') {
      const body = await readBody(req);
      const rule = db.addExclusionRule(
        String(body.ruleType ?? 'keyword') as ExclusionRule['ruleType'],
        String(body.pattern ?? '')
      );
      return sendJson(res, 201, { rule });
    }
    const excMatch = pathname.match(/^\/api\/exclusions\/([^/]+)$/);
    if (excMatch && req.method === 'DELETE') {
      db.deleteExclusionRule(excMatch[1]);
      return sendJson(res, 200, { deleted: true });
    }
    if (pathname === '/api/audit' && req.method === 'GET') {
      return sendJson(res, 200, { items: db.getAuditLog(80) });
    }

    // Ingestion: Web Extension, Bulk Export, Local Git Repo
    if (pathname === '/api/ingest/web' && req.method === 'POST') {
      const auth = req.headers.authorization ?? '';
      if (auth && auth !== `Bearer ${localToken}`) {
        return sendJson(res, 401, { error: 'Invalid local AddyCorpus token' });
      }
      const body = await readBody(req);
      const created = db.createEntry({
        kind: 'chat_turn',
        title: String(body.title ?? 'Web AI Conversation'),
        content: String(body.content ?? ''),
        sourceType: (body.sourceType as never) ?? 'web_claude',
        sourceUri: String(body.url ?? ''),
        threadId: body.threadId ? String(body.threadId) : null,
        speaker: (body.speaker as never) ?? 'human',
        editor: 'extension:chrome',
      });
      if (created) {
        broadcastUiCommand({
          id: `cmd_${crypto.randomBytes(4).toString('hex')}`,
          type: 'pulse_nodes',
          payload: { entryIds: [created.id] },
          actor: 'extension:chrome',
          timestamp: new Date().toISOString(),
        });
      }
      return sendJson(res, 201, { entry: created });
    }

    if (pathname === '/api/ingest/export' && req.method === 'POST') {
      const body = await readBody(req);
      const summary = ingestStructuredExport(
        db,
        String(body.filename ?? 'upload.txt'),
        String(body.content ?? ''),
        body.sourceType as never
      );
      if (summary.entryIds.length > 0) {
        broadcastUiCommand({
          id: `cmd_${crypto.randomBytes(4).toString('hex')}`,
          type: 'pulse_nodes',
          payload: { entryIds: summary.entryIds.slice(0, 20) },
          actor: 'import',
          timestamp: new Date().toISOString(),
        });
      }
      return sendJson(res, 200, summary);
    }

    if (pathname === '/api/ingest/git' && req.method === 'POST') {
      const body = await readBody(req);
      const summary = ingestLocalGitRepo(db, String(body.repoPath ?? ''), Number(body.maxCommits ?? 30));
      return sendJson(res, 200, summary);
    }

    // Watchers
    if (pathname === '/api/watchers' && req.method === 'GET') {
      return sendJson(res, 200, { watchers: watchers.getDescriptors() });
    }
    if (pathname === '/api/watchers/toggle' && req.method === 'POST') {
      const body = await readBody(req);
      const updated = watchers.toggleWatcher(
        String(body.key),
        Boolean(body.enabled),
        body.customPath ? String(body.customPath) : undefined
      );
      return sendJson(res, 200, { watcher: updated });
    }

    // MCP Setup & Live UI Window Control Bridge
    if (pathname === '/api/mcp/configs' && req.method === 'GET') {
      return sendJson(res, 200, getMcpConfigs());
    }
    if (pathname === '/api/ui/state' && req.method === 'GET') {
      return sendJson(res, 200, { state: currentUiState, connectedClients: wsClients.size });
    }
    if (pathname === '/api/ui/state' && req.method === 'POST') {
      const body = await readBody(req);
      currentUiState = { ...currentUiState, ...body };
      return sendJson(res, 200, { state: currentUiState });
    }
    if (pathname === '/api/ui/command' && req.method === 'POST') {
      const body = await readBody(req);
      const cmd: UICommand = {
        id: `cmd_${crypto.randomBytes(4).toString('hex')}`,
        type: (body.type as UICommand['type']) ?? 'refresh',
        payload: (body.payload as Record<string, unknown>) ?? {},
        undoActionId: body.undoActionId ? String(body.undoActionId) : undefined,
        actor: String(body.actor ?? 'mcp'),
        timestamp: new Date().toISOString(),
      };
      broadcastUiCommand(cmd);
      return sendJson(res, 200, { delivered: wsClients.size, command: cmd });
    }

    // Static web app fallback
    if (req.method === 'GET' && tryServeStatic(pathname, res)) {
      return;
    }

    return sendJson(res, 404, { error: `Unknown route: ${pathname}` });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return sendJson(res, 500, { error: message });
  }
});

const wss = new WebSocketServer({ server, path: '/ws' });
wss.on('connection', (sock) => {
  wsClients.add(sock);
  sock.send(JSON.stringify({ type: 'hello', name: 'AddyCorpus', mode: activeMode }));
  sock.on('message', (raw) => {
    try {
      const msg = JSON.parse(String(raw)) as { type?: string; state?: Record<string, unknown> };
      if (msg.type === 'ui_state' && msg.state) {
        currentUiState = { ...currentUiState, ...msg.state };
      }
    } catch {
      // ignore invalid ws payload
    }
  });
  sock.on('close', () => wsClients.delete(sock));
});

server.listen(PORT, HOST, () => {
  console.log(`[AddyCorpus] Local daemon listening at http://${HOST}:${PORT} (mode: ${activeMode}, data: ${dataDir})`);
});

process.on('SIGINT', () => {
  watchers.closeAll();
  demoDb.close();
  personalDb.close();
  process.exit(0);
});
