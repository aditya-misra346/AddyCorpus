import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { AddyCorpusDB, CreateEntryInput, SourceType, SpeakerType } from '@addycorpus/core';

export interface ImportSummary {
  source: string;
  imported: number;
  skipped: number;
  entryIds: string[];
}

export function ingestStructuredExport(
  db: AddyCorpusDB,
  filename: string,
  rawText: string,
  sourceOverride?: SourceType
): ImportSummary {
  const ext = path.extname(filename).toLowerCase();
  const base = path.basename(filename);
  const createdIds: string[] = [];
  let skipped = 0;

  const pushEntry = (input: CreateEntryInput) => {
    const res = db.createEntry(input);
    if (res) createdIds.push(res.id);
    else skipped++;
  };

  // 1. Kindle My Clippings.txt
  if (base.toLowerCase().includes('clipping') || rawText.includes('==========')) {
    const blocks = rawText.split('==========').map((b) => b.trim()).filter(Boolean);
    for (const blk of blocks.slice(0, 200)) {
      const lines = blk.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length < 2) continue;
      const title = lines[0];
      const body = lines.slice(2).join('\n') || lines[1];
      pushEntry({
        kind: 'highlight',
        title: title.slice(0, 120),
        content: body,
        sourceType: 'kindle',
        sourceUri: filename,
        speaker: 'human',
        editor: 'import:kindle',
        tags: ['kindle', 'highlight'],
      });
    }
    return { source: 'kindle', imported: createdIds.length, skipped, entryIds: createdIds };
  }

  // 2. JSON exports (ChatGPT, Claude, Gemini, Discord, Slack, Telegram, generic array)
  if (ext === '.json' || rawText.trim().startsWith('[') || rawText.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rawText) as unknown;
      const items = Array.isArray(parsed)
        ? parsed
        : typeof parsed === 'object' && parsed !== null
          ? ((parsed as Record<string, unknown>).conversations ??
              (parsed as Record<string, unknown>).messages ??
              [parsed])
          : [];

      if (Array.isArray(items)) {
        for (const item of items.slice(0, 300)) {
          if (!item || typeof item !== 'object') continue;
          const rec = item as Record<string, unknown>;

          // ChatGPT conversations.json format (`mapping`)
          if (rec.mapping && typeof rec.mapping === 'object') {
            const convTitle = String(rec.title ?? base);
            const threadId = `thr_chatgpt_${String(rec.id ?? crypto.randomBytes(4).toString('hex'))}`;
            const nodes = Object.values(rec.mapping as Record<string, Record<string, unknown>>);
            for (const n of nodes) {
              const msg = n.message as Record<string, unknown> | undefined;
              if (!msg) continue;
              const author = (msg.author as Record<string, unknown> | undefined)?.role;
              const parts = (msg.content as Record<string, unknown> | undefined)?.parts;
              const text = Array.isArray(parts) ? parts.filter((p) => typeof p === 'string').join('\n').trim() : '';
              if (!text) continue;
              const speaker: SpeakerType = author === 'user' ? 'human' : 'assistant';
              const ts = msg.create_time ? new Date(Number(msg.create_time) * 1000).toISOString() : undefined;
              pushEntry({
                kind: 'chat_turn',
                title: convTitle,
                content: text,
                sourceType: sourceOverride ?? 'web_chatgpt',
                sourceUri: filename,
                threadId,
                speaker,
                editor: 'import:chatgpt',
                createdAt: ts,
              });
            }
            continue;
          }

          // Claude export format (`chat_messages`)
          if (Array.isArray(rec.chat_messages)) {
            const convTitle = String(rec.name ?? rec.title ?? base);
            const threadId = `thr_claude_${String(rec.uuid ?? crypto.randomBytes(4).toString('hex'))}`;
            for (const m of rec.chat_messages as Array<Record<string, unknown>>) {
              const text = String(m.text ?? '').trim();
              if (!text) continue;
              const speaker: SpeakerType = m.sender === 'human' ? 'human' : 'assistant';
              pushEntry({
                kind: 'chat_turn',
                title: convTitle,
                content: text,
                sourceType: sourceOverride ?? 'web_claude',
                sourceUri: filename,
                threadId,
                speaker,
                editor: 'import:claude',
                createdAt: m.created_at ? String(m.created_at) : undefined,
              });
            }
            continue;
          }

          // Generic message / note JSON object
          const text = String(rec.content ?? rec.text ?? rec.body ?? '').trim();
          if (text) {
            const role = String(rec.role ?? rec.speaker ?? rec.author ?? 'human').toLowerCase();
            const speaker: SpeakerType =
              role.includes('assistant') || role.includes('model') || role.includes('bot')
                ? 'assistant'
                : role.includes('other')
                  ? 'other'
                  : 'human';
            pushEntry({
              kind: rec.role ? 'chat_turn' : 'note',
              title: String(rec.title ?? rec.name ?? base),
              content: text,
              sourceType: sourceOverride ?? 'export',
              sourceUri: filename,
              speaker,
              editor: 'import:json',
              createdAt: rec.created_at ? String(rec.created_at) : rec.timestamp ? String(rec.timestamp) : undefined,
            });
          }
        }
        if (createdIds.length > 0 || skipped > 0) {
          return { source: sourceOverride ?? 'export', imported: createdIds.length, skipped, entryIds: createdIds };
        }
      }
    } catch {
      // Fall through to plain text/JSONL ingestion
    }
  }

  // 3. JSONL (Claude Code / Codex / Gemini CLI sessions)
  if (ext === '.jsonl') {
    const lines = rawText.split(/\r?\n/).filter((l) => l.trim().startsWith('{'));
    const threadId = `thr_jsonl_${crypto.createHash('sha1').update(filename).digest('hex').slice(0, 8)}`;
    for (const line of lines.slice(0, 200)) {
      try {
        const obj = JSON.parse(line) as Record<string, unknown>;
        const msg = (obj.message as Record<string, unknown> | undefined) ?? obj;
        const role = String(msg.role ?? obj.type ?? 'human').toLowerCase();
        let text = '';
        if (typeof msg.content === 'string') text = msg.content;
        else if (Array.isArray(msg.content)) {
          text = msg.content
            .map((c) => (typeof c === 'string' ? c : String((c as Record<string, unknown>).text ?? '')))
            .join('\n');
        } else if (typeof obj.text === 'string') text = obj.text;
        text = text.trim();
        if (!text || text.length < 4) continue;
        const speaker: SpeakerType = role.includes('assistant') || role.includes('model') ? 'assistant' : 'human';
        pushEntry({
          kind: 'chat_turn',
          title: `${path.basename(filename, '.jsonl')} (${speaker})`,
          content: text.slice(0, 8000),
          sourceType: sourceOverride ?? 'claude_code',
          sourceUri: filename,
          threadId,
          speaker,
          editor: `import:${sourceOverride ?? 'jsonl'}`,
          createdAt: typeof obj.timestamp === 'string' ? obj.timestamp : undefined,
        });
      } catch {
        // skip bad jsonl line
      }
    }
    return { source: sourceOverride ?? 'claude_code', imported: createdIds.length, skipped, entryIds: createdIds };
  }

  // 4. Markdown / Text / Obsidian file
  const headingMatch = rawText.match(/^#\s+(.+)$/m);
  const title = headingMatch ? headingMatch[1].trim() : path.basename(filename, ext);
  const inlineTags = Array.from(rawText.matchAll(/(?:^|\s)#([a-zA-Z0-9_-]{2,32})/g)).map((m) => m[1].toLowerCase());
  pushEntry({
    kind: ext === '.md' ? 'note' : 'file',
    title,
    content: rawText.slice(0, 16000),
    sourceType: sourceOverride ?? (ext === '.md' ? 'obsidian' : 'export'),
    sourceUri: filename,
    speaker: 'human',
    editor: 'import:file',
    tags: inlineTags.length > 0 ? inlineTags : undefined,
  });

  if (ext === '.md') {
    db.saveNote({
      title,
      content: rawText,
      noteType: 'note',
      vaultRelPath: `Imported/${base}`,
    });
  }

  return { source: sourceOverride ?? 'file', imported: createdIds.length, skipped, entryIds: createdIds };
}

export function ingestLocalGitRepo(db: AddyCorpusDB, repoPath: string, maxCommits = 40): ImportSummary {
  const resolved = path.resolve(repoPath);
  if (!fs.existsSync(path.join(resolved, '.git'))) {
    throw new Error(`Not a git repository: ${resolved}`);
  }
  const out = execFileSync(
    'git',
    ['-C', resolved, 'log', `-n`, String(maxCommits), '--pretty=format:%H%x1f%aI%x1f%an%x1f%s%x1f%b%x1e'],
    { encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 }
  );
  const repoName = path.basename(resolved);
  const folder = db.createFolder(`Git: ${repoName}`, 5, `Local commit history from ${resolved}`);
  const entryIds: string[] = [];
  let skipped = 0;

  for (const rec of out.split('\x1e').map((s) => s.trim()).filter(Boolean)) {
    const [hash, iso, author, subject, body] = rec.split('\x1f');
    if (!hash || !subject) continue;
    const res = db.createEntry({
      kind: 'commit',
      title: `${repoName}: ${subject}`,
      content: `Commit ${hash.slice(0, 8)} by ${author}\n\n${subject}${body ? `\n\n${body.trim()}` : ''}`,
      sourceType: 'git',
      sourceUri: `${resolved}#${hash}`,
      folderId: folder.id,
      speaker: 'human',
      editor: 'import:git',
      createdAt: iso,
      tags: ['git', repoName.toLowerCase()],
    });
    if (res) entryIds.push(res.id);
    else skipped++;
  }
  return { source: 'git', imported: entryIds.length, skipped, entryIds };
}
