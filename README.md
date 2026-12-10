# AddyCorpus

**100% local-first, on-device second brain** for macOS — featuring a custom-shader Three.js 3D anatomical brain visualizer (`Mindsight`), append-only SHA-256 cryptographic sealing, plain Markdown / Obsidian vault coexistence, multi-source AI capture, Chrome web capture extension, and a 26-tool MCP server with live UI window control.

## Quick Start (Local On-Device)

```bash
npm install
npm run build
npm start
# Open http://127.0.0.1:4190
```

Or run in hot-reload dev mode (daemon on `127.0.0.1:4190` + Vite UI on `127.0.0.1:4191`):

```bash
npm run dev
```

## Architecture

- **`packages/core`** — Node 22 SQLite (WAL + FTS5) engine, append-only SHA-256 hash chain, Merkle proofs & OpenTimestamps anchoring, secret redactor, third-party health holdback, AES-256-GCM private vault lock, offline local embeddings, clustering, living-note review diff engine, Tables (6 visual modes), Waves, and Résumé Check.
- **`packages/server`** — Local HTTP + WebSocket daemon (`127.0.0.1:4190`), live AI CLI watchers (Claude Code, Codex, Antigravity, Gemini CLI, LM Studio), Obsidian vault watcher, bulk export / Git importers, and live MCP → UI command bridge.
- **`packages/mcp`** — 26-tool `@modelcontextprotocol/sdk` MCP server over stdio with live UI window control (`ui_show_brain`, `ui_show_table`, `ui_show_waves`, `ui_open_entry`, `ui_open_review`).
- **`packages/web`** — Stark editorial React + Vite + Three.js frontend (6 themes including Phase 1 Pure Black / Phase 2 Day Paper / Phase 3 Beyond CRT, 7 data palettes, animated particle wordmark, custom-shader 3D brain + spine + cluster morph, and automatic browser-local fallback when hosted on Vercel).
- **`packages/extension`** — Manifest V3 Chrome extension capturing live chats from `claude.ai`, `chatgpt.com`, `gemini.google.com`, and `grok.com`.
- **`scripts/verify-proof.mjs`** — Zero-dependency offline proof verifier.
- **`scripts/addycorpus-cli.mjs`** — Quick-capture CLI (`note`, `new`, `search`, `verify`).

## Tests & Offline Verification

```bash
npm test
node scripts/verify-proof.mjs <entry.proof.json>
```
