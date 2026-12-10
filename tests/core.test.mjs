import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { AddyCorpusDB, verifyProofBundle } from '../packages/core/dist/index.js';

function createTempDb() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'addycorpus-test-'));
  const db = new AddyCorpusDB(path.join(dir, 'test.db'), path.join(dir, 'vault'));
  return { dir, db };
}

test('seeds realistic sample corpus and passes SHA-256 chain & offline proof verification', () => {
  const { dir, db } = createTempDb();
  const seeded = db.seedSampleCorpusIfEmpty();
  assert.equal(seeded.seeded, true);
  assert.ok(seeded.entriesCount >= 240);
  assert.equal(seeded.notesCount, 12);

  const check = db.verifyChain();
  assert.equal(check.valid, true);
  assert.equal(check.totalVersions, seeded.entriesCount);

  const proof = db.exportProof('ent_harbour_budget');
  assert.ok(proof);
  assert.equal(verifyProofBundle(proof).valid, true);

  // Verify with standalone zero-dependency scripts/verify-proof.mjs CLI
  const proofPath = path.join(dir, 'harbour.proof.json');
  fs.writeFileSync(proofPath, JSON.stringify(proof, null, 2));
  const out = execFileSync(process.execPath, ['scripts/verify-proof.mjs', proofPath], { encoding: 'utf8' });
  assert.match(out, /VERIFIED OFFLINE/);
  db.close();
});

test('auto-redacts secrets before persistence and holds back third-party health entries', () => {
  const { db } = createTempDb();
  const created = db.createEntry({
    title: 'Debug env snippet',
    content: 'Using key sk-proj-abcdefghijklmnopqrstuvwxyz123456 and password=supersecretpass',
  });
  assert.ok(created);
  assert.ok(created.redactionCount >= 2);
  assert.ok(!created.content.includes('sk-proj-'));
  assert.ok(!created.content.includes('supersecretpass'));
  assert.ok(created.content.includes('[REDACTED:'));

  const healthEntry = db.createEntry({
    title: 'Family update',
    content: 'My brother had his MRI and cardiologist prescription adjusted this morning.',
  });
  assert.ok(healthEntry);
  assert.equal(healthEntry.isHealthHoldback, true);
  assert.equal(healthEntry.folderId, null);
  db.close();
});

test('enforces private vault passcode lock & AES-256-GCM encryption', () => {
  const { db } = createTempDb();
  db.setPasscode('2026-secret');
  const priv = db.createEntry({
    title: 'Private journal',
    content: 'Confidential personal reflection',
    isPrivate: true,
  });
  assert.ok(priv);

  db.lockPrivateVault();
  assert.equal(db.isUnlocked(), false);
  assert.equal(db.getEntryById(priv.id), null);
  assert.equal(db.unlockWithPasscode('wrong'), false);
  assert.equal(db.unlockWithPasscode('2026-secret'), true);
  const decrypted = db.getEntryById(priv.id);
  assert.ok(decrypted);
  assert.equal(decrypted.content, 'Confidential personal reflection');
  db.close();
});

test('executes all 6 MindCorpus Talk-to-it workflows including append-only diff, merge+undo, not-mine, and note review', () => {
  const { db } = createTempDb();
  db.seedSampleCorpusIfEmpty();

  // 1. Show thesis from last spring
  const r1 = db.handleTalkCommand('Show me everything about my thesis from last spring');
  assert.equal(r1.actionType, 'show_brain');
  assert.equal(r1.uiCommand?.payload.startMonth, '2026-03');
  assert.equal(r1.uiCommand?.payload.endMonth, '2026-05');

  // 2. Make a table of projects by month
  const r2 = db.handleTalkCommand('Make a table of projects by month');
  assert.equal(r2.actionType, 'show_table');

  // 3. Correct 4,000 -> 400 (append-only, preserving Version 1!)
  const r3 = db.handleTalkCommand('This is wrong, it should say 400 pounds, not 4,000');
  assert.equal(r3.actionType, 'open_entry');
  const budget = db.getEntryDetail('ent_harbour_budget');
  assert.equal(budget?.currentVersion, 2);
  assert.equal(budget?.versions.length, 2);
  assert.ok(budget?.versions[0].content.includes('400'));
  assert.ok(budget?.versions[1].content.includes('4,000'));

  // 4. Merge Tide logger and Harbour sensor + 1-click Undo
  const beforeCount = db.listFolders(false).length;
  const r4 = db.handleTalkCommand('Tide logger and Harbour sensor are the same project');
  assert.equal(r4.actionType, 'merge_folders');
  assert.equal(db.listFolders(false).length, beforeCount - 1);
  const undoRes = db.undoLastAction();
  assert.equal(undoRes.undone, true);
  assert.equal(db.listFolders(false).length, beforeCount);

  // 5. Mark Fantasy league as Not mine
  const r5 = db.handleTalkCommand("This conversation isn't mine, my brother used my account");
  assert.equal(r5.actionType, 'mark_not_mine');
  assert.equal(db.listFolders(false).some((f) => f.id === 'fld_fantasy'), false);

  // 6. Review stale notes (confirmation gate -> review drawer)
  const r6a = db.handleTalkCommand('Bring my notes up to date');
  assert.equal(r6a.requiresConfirmation, true);
  const r6b = db.handleTalkCommand('Yes', true);
  assert.equal(r6b.actionType, 'open_review');
  assert.ok(Array.isArray(r6b.data) && r6b.data.length === 12);

  // Verify chain still 100% intact after all edits
  assert.equal(db.verifyChain().valid, true);
  db.close();
});

test('verifies résumé claims and supports E2E encrypted AddySpaces export/import', () => {
  const { db } = createTempDb();
  db.seedSampleCorpusIfEmpty();

  const res = db.verifyResume(
    '• Implemented adaptive unscented Kalman filter reducing pressure thermal drift to 0.19 cm.\n• Built Mars terraforming orbital mirror in 1998.'
  );
  assert.equal(res.totalClaims, 2);
  assert.ok(res.claims[0].status === 'verified' || res.claims[0].status === 'partial');
  assert.equal(res.claims[1].status, 'unverified');

  const spaces = db.listSpaces();
  const encrypted = db.exportEncryptedSpaceBundle(spaces[1].id, 'shared-pass-123', 'Aditya');
  const imported = db.importEncryptedSpaceBundle(encrypted, 'shared-pass-123');
  assert.ok(imported.importedEntries > 0);
  assert.equal(imported.contributor, 'Aditya');
  db.close();
});
