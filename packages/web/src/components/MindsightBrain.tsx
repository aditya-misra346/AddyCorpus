import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { DATA_PALETTES, getPaletteColor, type DataPaletteId } from '../lib/palettes';
import type { BrainNode, BrainSnapshot } from '../lib/types';

interface MindsightBrainProps {
  snapshot: BrainSnapshot | null;
  palette: DataPaletteId;
  lightMode: boolean;
  morph: number; // 0 = sculpted lateral human brain, 1 = tight 3D semantic clusters
  wordsOnBrain: boolean;
  isolatedFolderId: string | null;
  timeRange: { startMonth: string; endMonth: string } | null;
  highlightedIds: string[];
  onSelectEntry: (entryId: string) => void;
  onSelectFolder: (folderId: string | null) => void;
}

/**
 * GOD-TIER 100% GPU-DRIVEN OPTICAL BRAIN SHADER (Zero per-frame CPU attribute loops!)
 * - Calibrated directly to mindcorpus.org's exact visual formula:
 *   1. Crisp circular optical core + refined silky 0.20 radial halo + slight hot center
 *   2. Smooth intro growth animation emerging organically from brainstem outward (`uGrowth`)
 *   3. Traveling living neural firing waves rippling continuously across the cortex (`uTime`)
 *   4. GPU-evaluated lobe isolation (`uIsolatedLobe`, `uHasFilter`, `uTimeFiltered`) so
 *      filtering runs at locked 120fps with zero GC or CPU overhead
 */
const AMBIENT_VERTEX_SHADER = `
  attribute vec3 aClusterPos;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aLobe;
  attribute float aPhase;
  attribute float aGrowthOrder;
  attribute float aSubset;

  uniform float uMorph;
  uniform float uTime;
  uniform float uGrowth;
  uniform float uPixelRatio;
  uniform float uHasFilter;
  uniform float uIsolatedLobe;
  uniform float uTimeFiltered;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vHot;

  void main() {
    // Smooth organic growth from brainstem outward on initial load
    float appear = smoothstep(aGrowthOrder - 0.14, aGrowthOrder + 0.04, uGrowth);
    if (appear < 0.005) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vAlpha = 0.0;
      vColor = aColor;
      vHot = 0.0;
      return;
    }

    vec3 basePos = mix(position, aClusterPos, uMorph);
    // Subtle living cortical respiration
    float breath = sin(uTime * 0.72 + aPhase) * 0.009;
    basePos += normalize(basePos + vec3(0.0001)) * breath;

    vec4 mvPos = modelViewMatrix * vec4(basePos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    // 3D optical depth attenuation (front hemisphere crisp & jewel-bright, back recedes smoothly)
    float depthNorm = clamp((mvPos.z + 9.4) / 3.8, 0.0, 1.0);
    float dp = mix(0.54, 1.0, depthNorm);

    // Living traveling neural firing wave across spatial coordinates
    float waveField = sin(position.x * 2.1 - uTime * 1.45 + position.y * 1.6 + aPhase * 0.4);
    float fire = pow(max(0.0, waveField), 10.0) * 0.65;

    // 100% GPU lobe isolation & time-slice density selection
    float isIsolatedLobe = (uIsolatedLobe >= 0.0 && abs(aLobe - uIsolatedLobe) < 0.1) ? 1.0 : 0.0;
    float isActiveDot = 0.0;
    float isDimmed = 0.0;

    if (uHasFilter > 0.5) {
      if (isIsolatedLobe > 0.5) {
        // When time-filtered (Stage 1), light crisp ~24% subset as luminous large stars;
        // when folder-only, light ~48% of the lobe brightly
        float threshold = uTimeFiltered > 0.5 ? 0.24 : 0.52;
        if (aSubset < threshold) {
          isActiveDot = 1.0;
        } else {
          isDimmed = 1.0;
        }
      } else {
        isDimmed = 1.0;
      }
    }

    float scale = isActiveDot > 0.5
      ? (1.92 + 0.14 * sin(uTime * 2.6 + aPhase))
      : (isDimmed > 0.5 ? 0.84 : (1.0 + fire * 0.42));

    float px = aSize * scale * appear * mix(0.84, 1.08, dp) * uPixelRatio * (9.4 / max(2.0, -mvPos.z));
    gl_PointSize = clamp(px, 1.6 * uPixelRatio * 0.65, 26.0);

    vec3 lumColor = mix(aColor, vec3(1.0), isActiveDot > 0.5 ? 0.26 : (fire * 0.38));
    vColor = lumColor * (isActiveDot > 0.5 ? 1.22 : (mix(0.74, 1.15, dp) * (1.0 + fire * 0.35)));
    vHot = isActiveDot > 0.5 ? 1.0 : fire;

    if (isActiveDot > 0.5) {
      vAlpha = 1.0 * appear;
    } else if (isDimmed > 0.5) {
      // Unselected lobes stay unmistakably readable colored anatomy (never black mud!)
      vAlpha = 0.30 * mix(0.72, 1.0, dp) * appear;
    } else {
      vAlpha = (0.86 + fire * 0.14) * dp * appear;
    }
  }
`;

const AMBIENT_FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vHot;

  void main() {
    vec2 uv = (gl_PointCoord - vec2(0.5)) * 2.0;
    float l = length(uv);
    if (l > 1.0) discard;

    // Exact MindCorpus optical disc + refined silky halo
    float core = 1.0 - smoothstep(0.46, 0.72, l);
    float halo = pow(max(0.0, 1.0 - l), 2.3) * (vHot > 0.5 ? 0.34 : 0.20);

    vec3 col = vColor * (1.0 + 0.22 * core * (1.0 - smoothstep(0.0, 0.35, l)));
    float a = clamp(core + halo, 0.0, 1.0) * vAlpha;
    if (a < 0.015) discard;
    gl_FragColor = vec4(col, a);
  }
`;

const DATA_VERTEX_SHADER = `
  attribute vec3 aClusterPos;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aState; // 0 = normal, 1 = dimmed, 2 = active/highlighted, 3 = hovered
  attribute float aPhase;

  uniform float uMorph;
  uniform float uTime;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vState;

  void main() {
    vec3 basePos = mix(position, aClusterPos, uMorph);
    basePos.y += sin(uTime * 0.72 + aPhase) * 0.009;
    vec4 mvPos = modelViewMatrix * vec4(basePos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float depthNorm = clamp((mvPos.z + 9.4) / 3.8, 0.0, 1.0);
    float dp = mix(0.62, 1.0, depthNorm);

    float mult = aState > 2.5 ? 2.4 : (aState > 1.5 ? 1.85 : (aState > 0.5 ? 0.78 : 1.12));
    float px = aSize * mult * mix(0.86, 1.08, dp) * uPixelRatio * (9.4 / max(2.0, -mvPos.z));
    gl_PointSize = clamp(px, 2.2, 32.0);

    vState = aState;
    vColor = mix(aColor, vec3(1.0), aState > 1.5 ? 0.24 : 0.08) * (aState > 1.5 ? 1.2 : dp);
    vAlpha = aState > 1.5 ? 1.0 : (aState > 0.5 ? 0.22 : 0.96 * dp);
  }
`;

const DATA_FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vState;

  void main() {
    vec2 uv = (gl_PointCoord - vec2(0.5)) * 2.0;
    float l = length(uv);
    if (l > 1.0) discard;

    // Hover luminous cyan reticle ring
    if (vState > 2.5 && l > 0.72 && l < 0.96) {
      gl_FragColor = vec4(vec3(0.38, 0.84, 1.0), 0.98);
      return;
    }

    float core = 1.0 - smoothstep(0.54, 0.78, l);
    float halo = pow(max(0.0, 1.0 - l), 2.2) * (vState > 1.5 ? 0.36 : 0.20);
    vec3 col = vColor * (1.0 + 0.24 * core * (1.0 - smoothstep(0.0, 0.32, l)));
    float a = clamp(core + halo, 0.0, 1.0) * vAlpha;
    if (a < 0.015) discard;
    gl_FragColor = vec4(col, a);
  }
`;

/**
 * Sculpted anatomical lateral human cerebrum envelope with natural sulci folds,
 * arched parietal dome, rounded prefrontal forehead, temporal belly, and tentorial notch
 * cleanly framing the nestled oval cerebellum underneath.
 */
function insideSculptedCerebrum(x: number, y: number, z: number): boolean {
  const rx = 2.38;
  const rz = 1.46;

  // Parietal peak slightly posterior-of-center, sweeping gently to frontal and occipital poles
  const topArch = 1.54 - 0.155 * (x + 0.12) * (x + 0.12) - 0.045 * Math.max(0, x - 0.75);

  let bottomFloor = -0.58;
  if (x < -0.3) {
    // Tentorial arch lifts cleanly above the tucked oval cerebellum
    const t = Math.min(1, (-x - 0.3) / 1.45);
    bottomFloor = -0.58 + t * 0.68;
  } else if (x > 0.88) {
    // Orbital frontal upward curve
    const t = Math.min(1, (x - 0.88) / 1.45);
    bottomFloor = -0.58 + t * 0.42;
  } else {
    // Temporal lobe belly
    const d = (x - 0.2) / 0.72;
    bottomFloor = -0.76 + 0.18 * d * d;
  }

  if (y > topArch || y < bottomFloor) return false;

  const cy = (topArch + bottomFloor) * 0.5;
  const halfH = Math.max(0.24, (topArch - bottomFloor) * 0.52);
  const nx = x / rx;
  const ny = (y - cy) / halfH;
  const localRz = rz * Math.sqrt(Math.max(0.16, 1.0 - nx * nx * 0.72));
  const nz = z / localRz;

  const r2 = nx * nx + ny * ny * 0.92 + nz * nz;
  if (r2 > 1.0 || r2 < 0.40) return false;
  if (Math.abs(z) < 0.09 && y > 0.22) return false; // Medial longitudinal fissure
  return true;
}

function buildGodTierBrainGeometry(count: number, palette: DataPaletteId) {
  const brainPos = new Float32Array(count * 3);
  const clusterPos = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const lobes = new Float32Array(count);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const growthOrder = new Float32Array(count);
  const subsets = new Float32Array(count);

  const palHex = DATA_PALETTES[palette]?.colors ?? DATA_PALETTES.spectrum.colors;
  const palColors = palHex.map((h) => new THREE.Color(h));

  // Harmonious anatomical lobe placement — NO muddy dark red in the dead center!
  // 0 (Coral Red): tucked cleanly at anterior-inferior subfrontal edge
  // 1 (Amber Orange): occipital posterior
  // 2 (Gold Yellow): superior occipital-parietal
  // 3 (Emerald Green): inferior temporal belly
  // 4 (Electric Cyan): superior parietal crown
  // 5 (Azure Blue): dorsal frontal crown
  // 6 (Luminous Violet): entire right prefrontal pole (Thesis!)
  // 7 (Magenta Pink): snugly tucked oval cerebellum underneath occipital!
  const lobeCenters: Array<[number, number]> = [
    [0.95, -0.42],   // 0: Sub-frontal edge (Coral Red)
    [-1.68, 0.34],   // 1: Occipital (Orange)
    [-1.08, 0.98],   // 2: Parieto-occipital (Yellow)
    [-0.08, -0.44],  // 3: Temporal belly (Emerald Green)
    [-0.14, 1.20],   // 4: Superior Parietal Crown (Electric Cyan)
    [0.84, 1.04],    // 5: Dorsal Frontal (Azure Blue)
    [1.62, 0.20],    // 6: Prefrontal Pole (Violet — Thesis!)
    [-1.12, -0.78],  // 7: Nestled Oval Cerebellum (Magenta Pink)
  ];

  // Also capture representative landmarks for subtle synaptic filament connections
  const filamentSeeds: Array<{ pos: [number, number, number]; cIdx: number }> = [];

  let s = 20261210;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const cortexTarget = Math.floor(count * 0.87);
  let i = 0;
  let guard = 0;

  while (i < cortexTarget && guard < count * 20) {
    guard++;
    const x = (rand() * 2 - 1) * 2.42;
    const y = -0.8 + rand() * 2.42;
    const z = (rand() * 2 - 1) * 1.5;
    if (!insideSculptedCerebrum(x, y, z)) continue;

    // Sculpted cortical gyri/sulci ribbon displacement
    const fold = 0.052 * Math.sin(x * 5.6 + z * 4.6) * Math.cos(y * 5.9);
    const fx = x + fold * 0.55;
    const fy = y + fold * 0.7;
    const fz = z + Math.sign(z || 1) * fold * 0.55;

    // Smooth organic boundary between lobes
    const jx = fx + (rand() - 0.5) * 0.38;
    const jy = fy + (rand() - 0.5) * 0.38;
    let best = 6;
    let bestD = Infinity;
    for (let li = 0; li < 7; li++) {
      const dx = jx - lobeCenters[li][0];
      const dy = jy - lobeCenters[li][1];
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = li;
      }
    }

    brainPos[i * 3] = fx;
    brainPos[i * 3 + 1] = fy;
    brainPos[i * 3 + 2] = fz;

    const ang = (best / 8) * Math.PI * 2;
    clusterPos[i * 3] = Math.cos(ang) * 2.75 + (rand() - 0.5) * 1.1;
    clusterPos[i * 3 + 1] = (best % 2 === 0 ? 0.82 : -0.72) + 0.12 + (rand() - 0.5) * 1.0;
    clusterPos[i * 3 + 2] = Math.sin(ang) * 2.75 + (rand() - 0.5) * 1.1;

    const col = palColors[best % palColors.length];
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
    lobes[i] = best;
    sizes[i] = 2.0 + Math.pow(rand(), 1.5) * 2.1;
    phases[i] = rand() * Math.PI * 2;
    // Grow organically outward from midbrain (-0.2, -0.5, 0)
    const distFromOrigin = Math.hypot(fx + 0.2, fy + 0.5, fz) / 3.1;
    growthOrder[i] = Math.min(0.98, Math.max(0.05, distFromOrigin * 0.85 + rand() * 0.15));
    subsets[i] = rand();

    if (i % 42 === 0 && filamentSeeds.length < 240) {
      filamentSeeds.push({ pos: [fx, fy, fz], cIdx: best });
    }
    i++;
  }

  // Snugly tucked oval cerebellum (anatomically proportioned right into the occipital undercut)
  while (i < count) {
    const u = rand() * Math.PI * 2;
    const v = Math.acos(2 * rand() - 1);
    const shell = 0.72 + 0.28 * Math.pow(rand(), 0.45);
    const rx = 0.82;
    const ry = 0.38;
    const rz = 0.90;
    const lx = Math.sin(v) * Math.cos(u) * rx * shell;
    const ly = Math.cos(v) * ry * shell + 0.025 * Math.sin(v * 22);
    const lz = Math.sin(v) * Math.sin(u) * rz * shell;

    const tilt = 0.17;
    const x = -1.10 + lx * Math.cos(tilt) - ly * Math.sin(tilt);
    const y = -0.78 + lx * Math.sin(tilt) + ly * Math.cos(tilt);
    const z = lz;

    brainPos[i * 3] = x;
    brainPos[i * 3 + 1] = y;
    brainPos[i * 3 + 2] = z;

    const cIdx = 7;
    const ang = (cIdx / 8) * Math.PI * 2;
    clusterPos[i * 3] = Math.cos(ang) * 2.75 + (rand() - 0.5) * 1.0;
    clusterPos[i * 3 + 1] = -0.6 + (rand() - 0.5) * 0.95;
    clusterPos[i * 3 + 2] = Math.sin(ang) * 2.75 + (rand() - 0.5) * 1.0;

    const col = palColors[cIdx % palColors.length];
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
    lobes[i] = cIdx;
    sizes[i] = 2.0 + Math.pow(rand(), 1.5) * 1.9;
    phases[i] = rand() * Math.PI * 2;
    growthOrder[i] = 0.08 + rand() * 0.25;
    subsets[i] = rand();
    i++;
  }

  // Build ultra-delicate short intra-lobe synaptic filaments (like MindCorpus #home subtle web!)
  const filPos: number[] = [];
  const filCol: number[] = [];
  for (let a = 0; a < filamentSeeds.length; a++) {
    const sa = filamentSeeds[a];
    let linked = 0;
    for (let b = a + 1; b < filamentSeeds.length && linked < 2; b++) {
      const sb = filamentSeeds[b];
      if (sa.cIdx !== sb.cIdx) continue;
      const d = Math.hypot(
        sa.pos[0] - sb.pos[0],
        sa.pos[1] - sb.pos[1],
        sa.pos[2] - sb.pos[2]
      );
      if (d > 0.28 && d < 0.72) {
        filPos.push(...sa.pos, ...sb.pos);
        const c = palColors[sa.cIdx % palColors.length];
        filCol.push(c.r, c.g, c.b, c.r, c.g, c.b);
        linked++;
      }
    }
  }

  return {
    brainPos,
    clusterPos,
    colors,
    lobes,
    sizes,
    phases,
    growthOrder,
    subsets,
    filPos: new Float32Array(filPos),
    filCol: new Float32Array(filCol),
  };
}

export const MindsightBrain: React.FC<MindsightBrainProps> = ({
  snapshot,
  palette,
  lightMode,
  morph,
  wordsOnBrain,
  isolatedFolderId,
  timeRange,
  highlightedIds,
  onSelectEntry,
  onSelectFolder,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [hovered, setHovered] = useState<{ node: BrainNode; x: number; y: number } | null>(null);
  const [projectedWords, setProjectedWords] = useState<
    Array<{ text: string; x: number; y: number; color: string; folderId: string; visible: boolean }>
  >([]);

  const stateRef = useRef({
    morph,
    wordsOnBrain,
    isolatedFolderId,
    timeRange,
    highlightedIds,
    palette,
    snapshot,
    hoveredId: null as string | null,
    dataDirty: true,
  });
  stateRef.current.morph = morph;
  stateRef.current.wordsOnBrain = wordsOnBrain;
  stateRef.current.palette = palette;
  stateRef.current.snapshot = snapshot;

  // Mark small 242-node data buffer dirty ONLY when filter/selection actually changes (zero per-frame waste!)
  useEffect(() => {
    stateRef.current.isolatedFolderId = isolatedFolderId;
    stateRef.current.timeRange = timeRange;
    stateRef.current.highlightedIds = highlightedIds;
    stateRef.current.dataDirty = true;
  }, [isolatedFolderId, timeRange, highlightedIds]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      31,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      80
    );
    camera.position.set(0.0, 0.0, 8.6);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    renderer.setPixelRatio(dpr);
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const rootGroup = new THREE.Group();
    rootGroup.position.set(0.05, 0.36, 0);
    scene.add(rootGroup);

    // 1. 12,000 GPU-Driven Optical Living Brain Vertices
    const AMBIENT_COUNT = 12000;
    const amb = buildGodTierBrainGeometry(AMBIENT_COUNT, palette);
    const ambGeo = new THREE.BufferGeometry();
    ambGeo.setAttribute('position', new THREE.BufferAttribute(amb.brainPos, 3));
    ambGeo.setAttribute('aClusterPos', new THREE.BufferAttribute(amb.clusterPos, 3));
    ambGeo.setAttribute('aColor', new THREE.BufferAttribute(amb.colors, 3));
    ambGeo.setAttribute('aLobe', new THREE.BufferAttribute(amb.lobes, 1));
    ambGeo.setAttribute('aSize', new THREE.BufferAttribute(amb.sizes, 1));
    ambGeo.setAttribute('aPhase', new THREE.BufferAttribute(amb.phases, 1));
    ambGeo.setAttribute('aGrowthOrder', new THREE.BufferAttribute(amb.growthOrder, 1));
    ambGeo.setAttribute('aSubset', new THREE.BufferAttribute(amb.subsets, 1));

    const ambMat = new THREE.ShaderMaterial({
      vertexShader: AMBIENT_VERTEX_SHADER,
      fragmentShader: AMBIENT_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: lightMode ? THREE.NormalBlending : THREE.AdditiveBlending,
      uniforms: {
        uMorph: { value: morph },
        uTime: { value: 0 },
        uGrowth: { value: 0 },
        uPixelRatio: { value: dpr },
        uHasFilter: { value: 0 },
        uIsolatedLobe: { value: -1 },
        uTimeFiltered: { value: 0 },
      },
    });
    const ambPoints = new THREE.Points(ambGeo, ambMat);
    rootGroup.add(ambPoints);

    // 2. Delicate Short Synaptic Filaments (fades gracefully when filtered or morphed)
    const filGeo = new THREE.BufferGeometry();
    filGeo.setAttribute('position', new THREE.BufferAttribute(amb.filPos, 3));
    filGeo.setAttribute('color', new THREE.BufferAttribute(amb.filCol, 3));
    const filMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: lightMode ? 0.12 : 0.14,
      blending: lightMode ? THREE.NormalBlending : THREE.AdditiveBlending,
      depthWrite: false,
    });
    const filLines = new THREE.LineSegments(filGeo, filMat);
    rootGroup.add(filLines);

    // 3. Interactive Sealed Data Entry Nodes (1:1 mapping)
    const nodes = snapshot?.nodes ?? [];
    const dataCount = Math.max(1, nodes.length);
    const dBrain = new Float32Array(dataCount * 3);
    const dCluster = new Float32Array(dataCount * 3);
    const dColor = new Float32Array(dataCount * 3);
    const dSize = new Float32Array(dataCount);
    const dState = new Float32Array(dataCount);
    const dPhase = new Float32Array(dataCount);

    nodes.forEach((n, i) => {
      dBrain[i * 3] = n.brainPos[0];
      dBrain[i * 3 + 1] = n.brainPos[1];
      dBrain[i * 3 + 2] = n.brainPos[2];
      dCluster[i * 3] = n.clusterPos[0];
      dCluster[i * 3 + 1] = n.clusterPos[1];
      dCluster[i * 3 + 2] = n.clusterPos[2];
      const col = new THREE.Color(getPaletteColor(palette, n.colorIdx));
      dColor[i * 3] = col.r;
      dColor[i * 3 + 1] = col.g;
      dColor[i * 3 + 2] = col.b;
      dSize[i] = 3.2;
      dPhase[i] = (i * 0.73) % (Math.PI * 2);
    });

    const dataGeo = new THREE.BufferGeometry();
    dataGeo.setAttribute('position', new THREE.BufferAttribute(dBrain, 3));
    dataGeo.setAttribute('aClusterPos', new THREE.BufferAttribute(dCluster, 3));
    dataGeo.setAttribute('aColor', new THREE.BufferAttribute(dColor, 3));
    dataGeo.setAttribute('aSize', new THREE.BufferAttribute(dSize, 1));
    dataGeo.setAttribute('aState', new THREE.BufferAttribute(dState, 1));
    dataGeo.setAttribute('aPhase', new THREE.BufferAttribute(dPhase, 1));

    const dataMat = new THREE.ShaderMaterial({
      vertexShader: DATA_VERTEX_SHADER,
      fragmentShader: DATA_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: lightMode ? THREE.NormalBlending : THREE.AdditiveBlending,
      uniforms: {
        uMorph: { value: morph },
        uTime: { value: 0 },
        uPixelRatio: { value: dpr },
      },
    });
    const dataPoints = new THREE.Points(dataGeo, dataMat);
    rootGroup.add(dataPoints);

    // 4. Hover-only luminous cyan synapse rays
    const hoverLinePos = new Float32Array(12 * 3);
    const hoverLineGeo = new THREE.BufferGeometry();
    hoverLineGeo.setAttribute('position', new THREE.BufferAttribute(hoverLinePos, 3));
    const hoverLineMat = new THREE.LineBasicMaterial({
      color: 0x4da3ff,
      transparent: true,
      opacity: 0.65,
      blending: lightMode ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    const hoverLines = new THREE.LineSegments(hoverLineGeo, hoverLineMat);
    hoverLines.visible = false;
    rootGroup.add(hoverLines);

    let yaw = -0.06;
    let pitch = 0.04;
    let targetYaw = yaw;
    let targetPitch = pitch;
    let zoom = 8.6;
    let targetZoom = 8.6;
    let dragging = false;
    let downX = 0;
    let downY = 0;
    let moved = false;
    const screenPt = new THREE.Vector3();
    let currentMorph = morph;
    stateRef.current.dataDirty = true;

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      moved = false;
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (dragging) {
        const dx = e.clientX - downX;
        const dy = e.clientY - downY;
        if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
        targetYaw += dx * 0.006;
        targetPitch = Math.max(-1.05, Math.min(1.05, targetPitch + dy * 0.005));
        downX = e.clientX;
        downY = e.clientY;
        return;
      }

      let bestNode: BrainNode | null = null;
      let bestDist = 17;
      let bestSx = 0;
      let bestSy = 0;
      const m = currentMorph;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        screenPt.set(
          n.brainPos[0] + (n.clusterPos[0] - n.brainPos[0]) * m,
          n.brainPos[1] + (n.clusterPos[1] - n.brainPos[1]) * m,
          n.brainPos[2] + (n.clusterPos[2] - n.brainPos[2]) * m
        );
        screenPt.applyMatrix4(rootGroup.matrixWorld).project(camera);
        if (screenPt.z > 1 || screenPt.z < -1) continue;
        const sx = (screenPt.x * 0.5 + 0.5) * rect.width;
        const sy = (-screenPt.y * 0.5 + 0.5) * rect.height;
        const d = Math.hypot(sx - (e.clientX - rect.left), sy - (e.clientY - rect.top));
        if (d < bestDist) {
          bestDist = d;
          bestNode = n;
          bestSx = sx;
          bestSy = sy;
        }
      }

      const prevHover = stateRef.current.hoveredId;
      stateRef.current.hoveredId = bestNode?.id ?? null;
      if (prevHover !== stateRef.current.hoveredId) {
        stateRef.current.dataDirty = true;
      }
      setHovered(bestNode ? { node: bestNode, x: bestSx, y: bestSy } : null);

      if (bestNode) {
        const sameFolder = nodes.filter((x) => x.id !== bestNode!.id && x.folderId === bestNode!.folderId).slice(0, 6);
        const posArr = hoverLineGeo.getAttribute('position') as THREE.BufferAttribute;
        const ax = bestNode.brainPos[0] + (bestNode.clusterPos[0] - bestNode.brainPos[0]) * m;
        const ay = bestNode.brainPos[1] + (bestNode.clusterPos[1] - bestNode.brainPos[1]) * m;
        const az = bestNode.brainPos[2] + (bestNode.clusterPos[2] - bestNode.brainPos[2]) * m;
        for (let k = 0; k < 6; k++) {
          const nb = sameFolder[k];
          if (nb) {
            posArr.setXYZ(k * 2, ax, ay, az);
            posArr.setXYZ(
              k * 2 + 1,
              nb.brainPos[0] + (nb.clusterPos[0] - nb.brainPos[0]) * m,
              nb.brainPos[1] + (nb.clusterPos[1] - nb.brainPos[1]) * m,
              nb.brainPos[2] + (nb.clusterPos[2] - nb.brainPos[2]) * m
            );
          } else {
            posArr.setXYZ(k * 2, 0, 0, 0);
            posArr.setXYZ(k * 2 + 1, 0, 0, 0);
          }
        }
        posArr.needsUpdate = true;
        hoverLines.visible = true;
      } else {
        hoverLines.visible = false;
      }
    };

    const onPointerUp = () => {
      if (dragging && !moved && stateRef.current.hoveredId) {
        onSelectEntry(stateRef.current.hoveredId);
      }
      dragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetZoom = Math.max(4.6, Math.min(13.5, targetZoom + e.deltaY * 0.0045));
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    let raf = 0;
    let frame = 0;
    const startTime = performance.now();

    const animate = () => {
      frame++;
      const elapsed = (performance.now() - startTime) * 0.001;
      const st = stateRef.current;

      // Smooth 1.1s MindCorpus-style intro emergence from brainstem outward
      const growth = Math.min(1.2, elapsed * 1.15);
      currentMorph += (st.morph - currentMorph) * 0.09;

      const idleYaw = !dragging ? Math.sin(elapsed * 0.22) * 0.14 : 0;
      yaw += (targetYaw - yaw) * 0.07;
      pitch += (targetPitch - pitch) * 0.07;
      zoom += (targetZoom - zoom) * 0.08;

      rootGroup.rotation.y = yaw + idleYaw;
      rootGroup.rotation.x = pitch + Math.sin(elapsed * 0.19) * 0.035;
      camera.position.z = zoom;

      const hasFilter = Boolean(st.isolatedFolderId || st.timeRange || st.highlightedIds.length > 0);
      const isolatedColorIdx = st.isolatedFolderId
        ? st.snapshot?.folders.find((f) => f.id === st.isolatedFolderId)?.colorIdx ?? -1
        : -1;

      // Zero-CPU GPU uniform updates
      ambMat.uniforms.uMorph.value = currentMorph;
      ambMat.uniforms.uTime.value = elapsed;
      ambMat.uniforms.uGrowth.value = growth;
      ambMat.uniforms.uHasFilter.value = hasFilter ? 1.0 : 0.0;
      ambMat.uniforms.uIsolatedLobe.value = isolatedColorIdx;
      ambMat.uniforms.uTimeFiltered.value = st.timeRange ? 1.0 : 0.0;

      dataMat.uniforms.uMorph.value = currentMorph;
      dataMat.uniforms.uTime.value = elapsed;

      // Filaments gently dissolve during filtering or cluster morph
      filMat.opacity = (lightMode ? 0.12 : 0.14) * (1 - currentMorph) * (hasFilter ? 0.22 : 1.0) * Math.min(1, growth);

      // Update tiny 242-node state attribute ONLY on dirty state transitions
      if (st.dataDirty) {
        st.dataDirty = false;
        const stAttr = dataGeo.getAttribute('aState') as THREE.BufferAttribute;
        const hiSet = new Set(st.highlightedIds);
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i];
          if (n.id === st.hoveredId) {
            stAttr.setX(i, 3.0);
            continue;
          }
          if (!hasFilter) {
            stAttr.setX(i, 0.0);
            continue;
          }
          const matchFolder = !st.isolatedFolderId || n.folderId === st.isolatedFolderId;
          const matchTime =
            !st.timeRange || (n.month >= st.timeRange.startMonth && n.month <= st.timeRange.endMonth);
          const matchHi = hiSet.size === 0 || hiSet.has(n.id);
          stAttr.setX(i, matchFolder && matchTime && matchHi ? 2.0 : 1.0);
        }
        stAttr.needsUpdate = true;
      }

      renderer.render(scene, camera);

      // Borderless floating "Words on the brain"
      if (st.wordsOnBrain && frame % 5 === 0 && st.snapshot) {
        const w = container.clientWidth;
        const h = container.clientHeight;
        const nextWords = st.snapshot.wordsOnBrain.map((wb) => {
          const cIdx = wb.colorIdx;
          const ang = (cIdx / 8) * Math.PI * 2;
          const cx = Math.cos(ang) * 2.75;
          const cy = (cIdx % 2 === 0 ? 0.82 : -0.72) + 0.12;
          const cz = Math.sin(ang) * 2.75;
          screenPt
            .set(
              wb.pos[0] + (cx - wb.pos[0]) * currentMorph,
              wb.pos[1] + (cy - wb.pos[1]) * currentMorph,
              wb.pos[2] + (cz - wb.pos[2]) * currentMorph
            )
            .applyMatrix4(rootGroup.matrixWorld)
            .project(camera);
          return {
            text: wb.text,
            x: (screenPt.x * 0.5 + 0.5) * w,
            y: (-screenPt.y * 0.5 + 0.5) * h,
            color: getPaletteColor(st.palette, wb.colorIdx),
            folderId: wb.folderId,
            visible: screenPt.z < 1 && (!st.isolatedFolderId || st.isolatedFolderId === wb.folderId),
          };
        });
        setProjectedWords(nextWords);
      }

      raf = requestAnimationFrame(animate);
    };

    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      ambGeo.dispose();
      ambMat.dispose();
      filGeo.dispose();
      filMat.dispose();
      dataGeo.dispose();
      dataMat.dispose();
      hoverLineGeo.dispose();
      hoverLineMat.dispose();
      renderer.dispose();
    };
  }, [snapshot, palette, lightMode]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
      <div ref={mountRef} style={{ width: '100%', height: '100%', cursor: 'grab' }} />

      {wordsOnBrain &&
        projectedWords.map(
          (w) =>
            w.visible && (
              <div
                key={w.folderId}
                className="ac-brain-word"
                style={{ left: w.x, top: w.y, color: w.color, pointerEvents: 'auto', cursor: 'pointer' }}
                onClick={() => onSelectFolder(isolatedFolderId === w.folderId ? null : w.folderId)}
              >
                {w.text}
              </div>
            )
        )}

      {hovered && (
        <div className="ac-brain-tooltip" style={{ left: hovered.x, top: hovered.y }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
            <span
              className="ac-folder-dot"
              style={{ background: getPaletteColor(palette, hovered.node.colorIdx) }}
            />
            <span className="ac-mono-label" style={{ fontSize: 9.5 }}>
              {hovered.node.kind.replace('_', ' ')} · {hovered.node.createdAt.slice(0, 10)}
            </span>
          </div>
          <div style={{ fontWeight: 500, lineHeight: 1.32 }}>{hovered.node.title}</div>
        </div>
      )}
    </div>
  );
};
