import type { DiffToken, EntryKind } from '../types.js';

export const EMBEDDING_DIM = 128;

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by',
  'from', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'do',
  'does', 'did', 'will', 'would', 'should', 'could', 'can', 'may', 'might', 'this', 'that',
  'these', 'those', 'it', 'its', 'my', 'your', 'our', 'their', 'we', 'they', 'you', 'i',
  'me', 'not', 'no', 'yes', 'about', 'into', 'over', 'after', 'before', 'just', 'so', 'if',
  'then', 'than', 'when', 'what', 'which', 'who', 'how', 'why', 'all', 'any', 'some', 'more',
]);

function fnv1a(str: string, seed = 2166136261): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));
}

/**
 * Deterministic, zero-download local semantic embedding (128-dim signed random projection
 * over stemmed word tokens, word bigrams, and character trigrams). Runs in <0.2ms on-device.
 */
export function computeLocalEmbedding(text: string): Float32Array {
  const vec = new Float32Array(EMBEDDING_DIM);
  const tokens = tokenize(text);
  if (tokens.length === 0) return vec;

  const addFeature = (feat: string, weight: number) => {
    const h1 = fnv1a(feat, 2166136261);
    const h2 = fnv1a(feat, 1315423911);
    const idx1 = h1 % EMBEDDING_DIM;
    const idx2 = h2 % EMBEDDING_DIM;
    const sign1 = (h1 & 1) === 0 ? 1 : -1;
    const sign2 = (h2 & 1) === 0 ? 1 : -1;
    vec[idx1] += sign1 * weight;
    vec[idx2] += sign2 * (weight * 0.65);
  };

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const stem = tok.length > 5 ? tok.slice(0, tok.length - 1) : tok;
    addFeature(`w:${tok}`, 1.0);
    addFeature(`s:${stem}`, 0.7);
    if (i + 1 < tokens.length) {
      addFeature(`b:${tok}_${tokens[i + 1]}`, 0.9);
    }
    if (tok.length >= 4) {
      for (let c = 0; c <= tok.length - 3; c++) {
        addFeature(`c:${tok.slice(c, c + 3)}`, 0.25);
      }
    }
  }

  let norm = 0;
  for (let i = 0; i < EMBEDDING_DIM; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm) || 1;
  for (let i = 0; i < EMBEDDING_DIM; i++) vec[i] /= norm;
  return vec;
}

export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < len; i++) dot += a[i] * b[i];
  return dot;
}

export function encodeEmbedding(vec: Float32Array): Uint8Array {
  return new Uint8Array(vec.buffer.slice(0));
}

export function decodeEmbedding(buf: Uint8Array | Buffer | null): Float32Array {
  if (!buf || buf.byteLength < EMBEDDING_DIM * 4) return new Float32Array(EMBEDDING_DIM);
  const copy = new Uint8Array(buf.byteLength);
  copy.set(buf);
  return new Float32Array(copy.buffer);
}

/**
 * Projects an entry onto both its anatomical 3D brain position (cerebral cortex lobes for
 * distilled notes/knowledge, cerebellum for creative/practice clusters, brainstem/spinal cord
 * for raw chronological chats & captures) AND its tight 3D semantic cluster position.
 */
export function computeSpatialCoordinates(params: {
  id: string;
  kind: EntryKind;
  colorIdx: number;
  createdAtMs: number;
  embedding: Float32Array;
  minTimeMs?: number;
  maxTimeMs?: number;
}): {
  brainPos: [number, number, number];
  clusterPos: [number, number, number];
  region: 'cortex' | 'cerebellum' | 'spine';
} {
  const h1 = fnv1a(params.id, 0x811c9dc5);
  const h2 = fnv1a(params.id, 0x9e3779b9);
  const h3 = fnv1a(params.id, 0x85ebca6b);
  const r1 = (h1 % 10000) / 10000;
  const r2 = (h2 % 10000) / 10000;
  const r3 = (h3 % 10000) / 10000;

  // Deterministic cluster centers arranged in a clean 3D constellation
  const cIdx = ((params.colorIdx % 8) + 8) % 8;
  const clusterAngle = (cIdx / 8) * Math.PI * 2;
  const clusterElevation = (cIdx % 2 === 0 ? 1 : -1) * 0.9;
  const clusterRadius = 3.1;
  const cx = Math.cos(clusterAngle) * clusterRadius;
  const cy = clusterElevation + 0.3;
  const cz = Math.sin(clusterAngle) * clusterRadius;

  // Semantic micro-offset inside the cluster from embedding projections
  const ex = (params.embedding[0] + params.embedding[3] + params.embedding[6]) * 0.65;
  const ey = (params.embedding[1] + params.embedding[4] + params.embedding[7]) * 0.65;
  const ez = (params.embedding[2] + params.embedding[5] + params.embedding[8]) * 0.65;
  const clusterPos: [number, number, number] = [
    round3(cx + (r1 - 0.5) * 0.95 + ex),
    round3(cy + (r2 - 0.5) * 0.95 + ey),
    round3(cz + (r3 - 0.5) * 0.95 + ez),
  ];

  // Decide anatomical region: raw chats/quick notes/commits live partly in the brainstem & spine
  // while notes, living docs, and organized turns map to the cerebral cortex & cerebellum.
  const isRawSpine =
    (params.kind === 'chat_turn' || params.kind === 'quick_note' || params.kind === 'commit') &&
    r3 < 0.34;

  if (isRawSpine) {
    const minT = params.minTimeMs ?? Date.now() - 365 * 86400_000;
    const maxT = params.maxTimeMs ?? Date.now();
    const tNorm = Math.max(0, Math.min(1, (params.createdAtMs - minT) / Math.max(1, maxT - minT)));
    // Chronological spine descending from midbrain (-0.75) down to spinal base (-3.85)
    const y = -0.75 - (1 - tNorm) * 3.1;
    const taper = 0.42 - (1 - tNorm) * 0.16;
    const theta = r1 * Math.PI * 2;
    const rad = taper * (0.45 + 0.55 * Math.sqrt(r2));
    const zCurve = -0.35 - Math.sin((1 - tNorm) * Math.PI) * 0.28;
    return {
      region: 'spine',
      brainPos: [round3(Math.cos(theta) * rad), round3(y), round3(zCurve + Math.sin(theta) * rad)],
      clusterPos,
    };
  }

  // Cerebellum for posterior-inferior lobe (colorIdx 7 or ~12% posterior fold)
  if (cIdx === 7 && r2 < 0.55) {
    const side = r1 < 0.5 ? -1 : 1;
    const phi = r2 * Math.PI;
    const theta = r3 * Math.PI * 2;
    const rad = 0.65 + 0.3 * r1;
    const x = side * (0.55 + Math.abs(Math.cos(theta)) * rad * 0.85);
    const y = -0.82 + Math.cos(phi) * 0.48;
    const z = -1.42 + Math.sin(theta) * Math.sin(phi) * 0.62;
    return {
      region: 'cerebellum',
      brainPos: [round3(x), round3(y), round3(z)],
      clusterPos,
    };
  }

  // Cerebral Cortex: 8 lobe territories across Left & Right hemispheres
  const lobeCenters: Array<[number, number, number]> = [
    [-1.15, 0.95, 1.35],  // 0: Left Frontal
    [1.15, 0.95, 1.35],   // 1: Right Frontal
    [-1.45, 0.25, 0.15],  // 2: Left Temporal
    [1.45, 0.25, 0.15],   // 3: Right Temporal
    [-1.15, 1.25, -0.55], // 4: Left Parietal
    [1.15, 1.25, -0.55],  // 5: Right Parietal
    [-0.95, 0.45, -1.55], // 6: Left Occipital
    [0.95, 0.45, -1.55],  // 7: Right Occipital
  ];

  const [lx, ly, lz] = lobeCenters[cIdx];
  const hemiSign = lx < 0 ? -1 : 1;
  // Local scatter inside lobe, snapped onto folded cortical shell
  const sx = lx + (r1 - 0.5) * 1.15 + ex * 0.45;
  const sy = ly + (r2 - 0.5) * 1.05 + ey * 0.45;
  const sz = lz + (r3 - 0.5) * 1.25 + ez * 0.45;

  // Normalize onto brain ellipsoid with longitudinal fissure + gyri folding
  const rx = 2.05;
  const ry = 1.65;
  const rz = 2.55;
  const dx = sx / rx;
  const dy = (sy - 0.55) / ry;
  const dz = sz / rz;
  const mag = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
  const shellR = 0.76 + 0.26 * Math.pow(r3, 0.6);
  let bx = (dx / mag) * rx * shellR;
  let by = 0.55 + (dy / mag) * ry * shellR;
  let bz = (dz / mag) * rz * shellR;

  // Gyri / sulci cortical wrinkle
  const gyri = 0.085 * Math.sin(bx * 5.2 + bz * 4.1) * Math.cos(by * 5.7);
  bx += Math.sign(bx || hemiSign) * gyri;
  by += gyri * 0.8;
  bz += gyri * 0.7;

  // Preserve medial fissure gap between left & right hemispheres
  if (Math.abs(bx) < 0.14) {
    bx = hemiSign * (0.14 + r1 * 0.12);
  }
  // Keep cortex above brainstem floor
  if (by < -0.52) by = -0.52 + r2 * 0.25;

  return {
    region: 'cortex',
    brainPos: [round3(bx), round3(by), round3(bz)],
    clusterPos,
  };
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

/**
 * Extract top distinctive keywords from a list of texts (used for offline folder auto-naming
 * and "Words on the brain" floating 3D cluster labels).
 */
export function extractTopKeywords(texts: string[], limit = 3): string[] {
  const counts = new Map<string, number>();
  for (const t of texts) {
    const seenInDoc = new Set<string>();
    for (const tok of tokenize(t)) {
      if (tok.length < 3 || /^\d+$/.test(tok)) continue;
      counts.set(tok, (counts.get(tok) ?? 0) + (seenInDoc.has(tok) ? 0.35 : 1));
      seenInDoc.add(tok);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([w]) => w);
}

/**
 * Word-level inline diff (LCS) for displaying MindCorpus-style entry corrections
 * (e.g., `4,000` struck through -> `400`) and living-note review diffs.
 */
export function diffWords(oldText: string, newText: string): DiffToken[] {
  const a = oldText.split(/(\s+)/);
  const b = newText.split(/(\s+)/);
  const m = a.length;
  const n = b.length;

  // Guard very large inputs with line fallback
  if (m * n > 90_000) {
    if (oldText === newText) return [{ type: 'equal', text: oldText }];
    return [
      { type: 'del', text: oldText },
      { type: 'ins', text: newText },
    ];
  }

  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) dp[i][j] = dp[i + 1][j + 1] + 1;
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const raw: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      raw.push({ type: 'equal', text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      raw.push({ type: 'del', text: a[i] });
      i++;
    } else {
      raw.push({ type: 'ins', text: b[j] });
      j++;
    }
  }
  while (i < m) raw.push({ type: 'del', text: a[i++] });
  while (j < n) raw.push({ type: 'ins', text: b[j++] });

  // Coalesce adjacent tokens of the same type
  const merged: DiffToken[] = [];
  for (const tok of raw) {
    const prev = merged[merged.length - 1];
    if (prev && prev.type === tok.type) prev.text += tok.text;
    else merged.push({ ...tok });
  }
  return merged;
}
