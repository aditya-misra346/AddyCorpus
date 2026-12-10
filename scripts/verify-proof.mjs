#!/usr/bin/env node
/**
 * AddyCorpus Standalone Offline Cryptographic Proof Verifier
 * Zero dependencies — verifies SHA-256 entry version payload + Merkle inclusion proof offline.
 * Usage: node scripts/verify-proof.mjs <path-to-proof.json>
 */
import crypto from 'node:crypto';
import fs from 'node:fs';

function sha256(str) {
  return crypto.createHash('sha256').update(str).digest('hex');
}

const file = process.argv[2];
if (!file) {
  console.error('Usage: node scripts/verify-proof.mjs <entry.proof.json>');
  process.exit(1);
}

const bundle = JSON.parse(fs.readFileSync(file, 'utf8'));
const v = bundle.version;
const canonical = [
  v.prevHash,
  v.entryId,
  String(v.versionNum),
  v.createdAt,
  v.speaker,
  v.editor,
  v.content,
].join('|');

const recomputed = sha256(canonical);
if (recomputed !== v.entryHash) {
  console.error('❌ INVALID: Entry payload SHA-256 hash mismatch!');
  console.error('  Expected:', v.entryHash);
  console.error('  Actual:  ', recomputed);
  process.exit(2);
}

let acc = v.entryHash;
for (const step of bundle.merkleProof || []) {
  acc = step.position === 'left' ? sha256(`${step.hash}:${acc}`) : sha256(`${acc}:${step.hash}`);
}

if (acc !== bundle.merkleRoot) {
  console.error('❌ INVALID: Merkle inclusion path does not match merkleRoot!');
  process.exit(2);
}

console.log('✅ VERIFIED OFFLINE — AddyCorpus Sealed Entry Proof');
console.log(`   Entry:       ${bundle.title} (${bundle.entryId}) v${v.versionNum}`);
console.log(`   Sealed At:   ${v.createdAt}`);
console.log(`   Speaker:     ${v.speaker} (editor: ${v.editor})`);
console.log(`   Entry Hash:  ${v.entryHash}`);
console.log(`   Merkle Root: ${bundle.merkleRoot}`);
if (bundle.otsReceipt) {
  console.log(`   OpenTimestamps: ${bundle.otsReceipt.status} via ${bundle.otsReceipt.calendarUrl}`);
}
