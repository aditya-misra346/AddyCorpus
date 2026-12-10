#!/usr/bin/env node
/**
 * AddyCorpus Quick-Capture & Verification CLI
 * Usage:
 *   node scripts/addycorpus-cli.mjs note "Quick thought to append to today's daily note"
 *   node scripts/addycorpus-cli.mjs new "Note Title" "Optional body"
 *   node scripts/addycorpus-cli.mjs search "kalman filter"
 *   node scripts/addycorpus-cli.mjs verify
 */
const BASE = process.env.ADDYCORPUS_URL || 'http://127.0.0.1:4190';
const [cmd, ...rest] = process.argv.slice(2);

async function api(path, opts = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  return res.json();
}

async function main() {
  if (!cmd || cmd === 'help') {
    console.log('AddyCorpus CLI — Local Quick Capture & Verification');
    console.log('  addycorpus note <text>         Append timestamped line to today\'s daily note');
    console.log('  addycorpus new <title> [body]  Create a new Markdown note in your vault');
    console.log('  addycorpus search <query>      Run local hybrid semantic + keyword search');
    console.log('  addycorpus verify              Verify SHA-256 hash chain integrity');
    return;
  }

  if (cmd === 'note') {
    const text = rest.join(' ').trim();
    if (!text) throw new Error('Provide text after `note`');
    const out = await api('/api/notes/daily', { method: 'POST', body: JSON.stringify({ text }) });
    console.log(`✅ Appended to ${out.note.vaultRelPath}`);
    return;
  }

  if (cmd === 'new') {
    const [title, ...bodyParts] = rest;
    if (!title) throw new Error('Provide a title after `new`');
    const content = `# ${title}\n\n${bodyParts.join(' ')}\n`;
    const out = await api('/api/notes', { method: 'POST', body: JSON.stringify({ title, content }) });
    console.log(`✅ Created vault note: ${out.note.vaultRelPath}`);
    return;
  }

  if (cmd === 'search') {
    const q = rest.join(' ');
    const out = await api(`/api/entries?q=${encodeURIComponent(q)}&limit=8`);
    for (const e of out.entries) {
      console.log(`• [${e.createdAt.slice(0, 10)}] ${e.title} (${e.folderName || 'Unfiled'}, ${e.speaker}) — score ${e.score ?? '-'}`);
    }
    return;
  }

  if (cmd === 'verify') {
    const out = await api('/api/chain/verify');
    console.log(out.valid ? '✅ SHA-256 Chain Valid' : `❌ Chain Invalid: ${out.reason}`);
    console.log(`   Versions: ${out.totalVersions} | Merkle Root: ${out.merkleRoot}`);
    return;
  }

  console.error(`Unknown command: ${cmd}`);
  process.exit(1);
}

main().catch((err) => {
  console.error('AddyCorpus CLI error:', err.message);
  process.exit(1);
});
