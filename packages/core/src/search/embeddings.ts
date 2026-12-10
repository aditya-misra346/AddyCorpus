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
 * Projects an entry onto both its anatomical 3D lateral human brain position (cohesive lobe
 * territories across prefrontal, frontal, parietal, temporal, occipital cortex, tucked oval
 * cerebellum, and delicate brainstem) AND its tight 3D semantic cluster position.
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
  const h4 = fnv1a(params.id, 0xc2b2ae35);
  const r1 = (h1 % 10000) / 10000;
  const r2 = (h2 % 10000) / 10000;
  const r3 = (h3 % 10000) / 10000;
  const r4 = (h4 % 10000) / 10000;

  const cIdx = ((params.colorIdx % 8) + 8) % 8;

  // Tight semantic cluster constellation for Cluster morph mode (morph = 1)
  const clusterAngle = (cIdx / 8) * Math.PI * 2;
  const clusterElevation = (cIdx % 2 === 0 ? 0.85 : -0.75) + 0.15;
  const clusterRadius = 2.75;
  const ex = (params.embedding[0] + params.embedding[3] + params.embedding[6]) * 0.45;
  const ey = (params.embedding[1] + params.embedding[4] + params.embedding[7]) * 0.45;
  const ez = (params.embedding[2] + params.embedding[5] + params.embedding[8]) * 0.45;
  const clusterPos: [number, number, number] = [
    round3(Math.cos(clusterAngle) * clusterRadius + (r1 - 0.5) * 0.85 + ex),
    round3(clusterElevation + (r2 - 0.5) * 0.8 + ey),
    round3(Math.sin(clusterAngle) * clusterRadius + (r3 - 0.5) * 0.85 + ez),
  ];

  // Lobe 7 -> Tucked Posterior-Inferior Oval Cerebellum (exact MindCorpus lateral silhouette)
  if (cIdx === 7) {
    const u = r1 * Math.PI * 2;
    const v = Math.acos(2 * r2 - 1);
    const shell = 0.62 + 0.38 * Math.pow(r3, 0.55);
    const x = -1.08 + Math.sin(v) * Math.cos(u) * 0.84 * shell;
    const y = -0.96 + Math.cos(v) * 0.42 * shell + 0.025 * Math.sin(u * 14);
    const z = Math.sin(v) * Math.sin(u) * 1.05 * shell;
    return {
      region: 'cerebellum',
      brainPos: [round3(x), round3(y), round3(z)],
      clusterPos,
    };
  }

  // Subtle brainstem entries for a small fraction of raw chronological spine items
  if ((params.kind === 'commit' || params.kind === 'quick_note') && r4 < 0.18) {
    const t = r2;
    const theta = r1 * Math.PI * 2;
    const rad = (0.28 - t * 0.09) * (0.45 + 0.55 * Math.sqrt(r3));
    return {
      region: 'spine',
      brainPos: [round3(-0.22 + Math.cos(theta) * rad - t * 0.12), round3(-0.78 - t * 0.92), round3(Math.sin(theta) * rad)],
      clusterPos,
    };
  }

  // Lateral human brain cerebral cortex territories (X = anterior-posterior, Y = superior-inferior, Z = left-right hemispheres)
  // Right (+X) = Prefrontal pole (Thesis violet #9B7BFF), Top (+Y) = Parietal crown (Cyan/Blue),
  // Left (-X) = Occipital/Sourdough/Reading, Bottom-mid (-Y) = Temporal/Running (Green)
  const lobeCenters: Array<[number, number, number, number, number, number]> = [
    // [cx, cy, cz_spread, rx, ry, rz]
    [0.35, -0.05, 0.9, 0.72, 0.55, 0.85],   // 0: Deep Limbic / Insula (Red)
    [-1.42, 0.22, 1.05, 0.85, 0.78, 0.95],  // 1: Occipital Posterior (Orange)
    [-0.95, 0.92, 1.15, 0.88, 0.65, 1.0],   // 2: Superior Occipital-Parietal (Yellow)
    [0.12, -0.46, 1.25, 1.08, 0.52, 1.05],  // 3: Inferior Temporal Lobe (Green)
    [-0.12, 1.16, 1.18, 0.98, 0.58, 1.05],  // 4: Superior Parietal / Motor Crown (Cyan)
    [0.88, 0.96, 1.12, 0.88, 0.62, 1.0],    // 5: Dorsal Frontal Lobe (Blue)
    [1.46, 0.16, 1.05, 0.86, 0.82, 0.98],   // 6: Prefrontal Pole (Violet - Thesis!)
    [-1.08, -0.96, 1.0, 0.84, 0.42, 1.0],   // 7: Cerebellum fallback
  ];

  const [lx, ly, , lrx, lry, lrz] = lobeCenters[cIdx];
  const hemi = r4 < 0.5 ? -1 : 1;
  const u = r1 * Math.PI * 2;
  const v = Math.acos(2 * r2 - 1);
  const rad = Math.pow(r3, 0.45);
  let sx = lx + Math.sin(v) * Math.cos(u) * lrx * rad;
  let sy = ly + Math.cos(v) * lry * rad;
  let sz = hemi * (0.14 + Math.abs(Math.sin(v) * Math.sin(u)) * lrz * rad);

  // Sculpt into true lateral human cerebrum silhouette (bean/kidney outer envelope)
  const rx = 2.22;
  const ry = 1.48;
  const rz = 1.52;
  const nx = sx / rx;
  const ny = (sy - 0.25) / ry;
  const nz = sz / rz;
  const dist = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
  if (dist > 1.0) {
    const snap = 0.84 + 0.16 * r3;
    sx = (nx / dist) * rx * snap;
    sy = 0.25 + (ny / dist) * ry * snap;
    sz = (nz / dist) * rz * snap;
  }

  // Carve subtle ventral notch above cerebellum (posterior-inferior) and orbital curve (anterior-inferior)
  if (sx < -0.55 && sy < -0.45) sy = -0.45 + Math.abs(sy + 0.45) * 0.25;
  if (sx > 1.1 && sy < -0.38) sy = -0.38 + Math.abs(sy + 0.38) * 0.25;

  // Gentle organic cortical gyri fold
  const fold = 0.055 * Math.sin(sx * 4.8 + sz * 3.9) * Math.cos(sy * 5.1);
  sx += fold * 0.7;
  sy += fold * 0.8;
  sz += Math.sign(sz || hemi) * fold * 0.7;

  if (Math.abs(sz) < 0.1) sz = hemi * (0.1 + r1 * 0.08);

  return {
    region: 'cortex',
    brainPos: [round3(sx), round3(sy), round3(sz)],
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
