import crypto from 'node:crypto';
import type { EntryVersion, ProofBundle } from '../types.js';

export const GENESIS_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

export function sha256Hex(data: string | Buffer): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

export function computeVersionHash(input: {
  prevHash: string;
  entryId: string;
  versionNum: number;
  createdAt: string;
  speaker: string;
  editor: string;
  content: string;
}): string {
  const canonical = [
    input.prevHash,
    input.entryId,
    String(input.versionNum),
    input.createdAt,
    input.speaker,
    input.editor,
    input.content,
  ].join('|');
  return sha256Hex(canonical);
}

export function computeMerkleRoot(hashes: string[]): string {
  if (hashes.length === 0) return GENESIS_HASH;
  let layer = [...hashes];
  while (layer.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < layer.length; i += 2) {
      const left = layer[i];
      const right = layer[i + 1] ?? left;
      next.push(sha256Hex(`${left}:${right}`));
    }
    layer = next;
  }
  return layer[0];
}

export function computeMerkleProof(
  hashes: string[],
  targetHash: string
): { root: string; proof: Array<{ hash: string; position: 'left' | 'right' }> } {
  const idxInit = hashes.indexOf(targetHash);
  if (idxInit === -1 || hashes.length === 0) {
    return { root: computeMerkleRoot(hashes), proof: [] };
  }
  let idx = idxInit;
  let layer = [...hashes];
  const proof: Array<{ hash: string; position: 'left' | 'right' }> = [];

  while (layer.length > 1) {
    const isRight = idx % 2 === 1;
    const siblingIdx = isRight ? idx - 1 : idx + 1;
    const sibling = layer[siblingIdx] ?? layer[idx];
    proof.push({ hash: sibling, position: isRight ? 'left' : 'right' });

    const next: string[] = [];
    for (let i = 0; i < layer.length; i += 2) {
      const left = layer[i];
      const right = layer[i + 1] ?? left;
      next.push(sha256Hex(`${left}:${right}`));
    }
    layer = next;
    idx = Math.floor(idx / 2);
  }

  return { root: layer[0], proof };
}

export function verifyProofBundle(bundle: ProofBundle): { valid: boolean; reason?: string } {
  const v: EntryVersion = bundle.version;
  const expectedHash = computeVersionHash({
    prevHash: v.prevHash,
    entryId: v.entryId,
    versionNum: v.versionNum,
    createdAt: v.createdAt,
    speaker: v.speaker,
    editor: v.editor,
    content: v.content,
  });
  if (expectedHash !== v.entryHash) {
    return { valid: false, reason: 'Entry version hash does not match canonical payload' };
  }

  let acc = v.entryHash;
  for (const step of bundle.merkleProof) {
    acc =
      step.position === 'left'
        ? sha256Hex(`${step.hash}:${acc}`)
        : sha256Hex(`${acc}:${step.hash}`);
  }
  if (bundle.merkleProof.length > 0 && acc !== bundle.merkleRoot) {
    return { valid: false, reason: 'Merkle inclusion proof does not resolve to merkleRoot' };
  }
  if (bundle.merkleProof.length === 0 && v.entryHash !== bundle.merkleRoot) {
    return { valid: false, reason: 'Single-leaf proof hash does not match merkleRoot' };
  }
  return { valid: true };
}

/**
 * Submits ONLY the 32-byte Merkle root digest (zero plaintext ever leaves the device)
 * to a public OpenTimestamps calendar server when explicitly enabled by the user.
 */
export async function submitOpenTimestampsDigest(
  merkleRootHex: string,
  calendarUrl = 'https://a.pool.opentimestamps.org/digest'
): Promise<{
  status: 'pending' | 'anchored';
  calendarUrl: string;
  submittedAt: string;
  digestHex: string;
  receiptBase64: string;
}> {
  const digestBytes = Buffer.from(merkleRootHex, 'hex');
  const submittedAt = new Date().toISOString();
  try {
    const res = await fetch(calendarUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/vnd.opentimestamps.v1',
      },
      body: digestBytes,
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const arr = new Uint8Array(await res.arrayBuffer());
      return {
        status: 'pending',
        calendarUrl,
        submittedAt,
        digestHex: merkleRootHex,
        receiptBase64: Buffer.from(arr).toString('base64'),
      };
    }
  } catch {
    // Offline / calendar unreachable: record local pending commitment without failing
  }
  return {
    status: 'pending',
    calendarUrl,
    submittedAt,
    digestHex: merkleRootHex,
    receiptBase64: Buffer.from(`ots-local-commitment:${merkleRootHex}:${submittedAt}`).toString('base64'),
  };
}
