import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { DATA_PALETTES, getPaletteColor, type DataPaletteId } from '../lib/palettes';
import type { BrainNode, BrainSnapshot } from '../lib/types';

interface MindsightBrainProps {
  mode?: 'workspace' | 'hero';
  scrollProgress?: number; // 0..1 scroll choreography in hero mode
  snapshot: BrainSnapshot | null;
  palette: DataPaletteId;
  lightMode: boolean;
  morph: number; // 0 = organic brain, 1 = semantic clusters
  wordsOnBrain: boolean;
  isolatedFolderId: string | null;
  timeRange: { startMonth: string; endMonth: string } | null;
  highlightedIds: string[];
  onSelectEntry?: (entryId: string) => void;
  onSelectFolder?: (folderId: string | null) => void;
}

/**
 * GOD-LEVEL VOLUMETRIC COSMIC NEURAL SHADER
 * - Power-law starlight distribution: 82% razor-fine stardust + 18% radiant white-cored jewel stars
 * - Continuous smooth 3D aurora color field in Hero mode (zero pie-chart lobe seams!)
 * - Crisp glowing cyan focal reticle rings on active neurons (`aFocal > 0.5`)
 * - Traveling multi-wave neural impulses + organic brainstem-outward emergence (`uGrowth`)
 * - 100% GPU-driven: zero per-frame CPU loops over 18,000 vertices
 */
const AMBIENT_VERTEX_SHADER = `
  attribute vec3 aClusterPos;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aLobe;
  attribute float aPhase;
  attribute float aGrowthOrder;
  attribute float aSubset;
  attribute float aCrown;
  attribute float aFocal;

  uniform float uMorph;
  uniform float uTime;
  uniform float uGrowth;
  uniform float uPixelRatio;
  uniform float uHasFilter;
  uniform float uIsolatedLobe;
  uniform float uTimeFiltered;
  uniform float uHeroMode;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vHot;
  varying float vFocal;

  void main() {
    float appear = smoothstep(aGrowthOrder - 0.16, aGrowthOrder + 0.05, uGrowth);
    if (appear < 0.005) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vAlpha = 0.0;
      vColor = aColor;
      vHot = 0.0;
      vFocal = 0.0;
      return;
    }

    vec3 basePos = mix(position, aClusterPos, uMorph);
    // Gentle organic floating motion
    float drift = sin(uTime * 0.55 + aPhase) * 0.014;
    basePos += normalize(basePos + vec3(0.0001)) * drift;

    vec4 mvPos = modelViewMatrix * vec4(basePos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    // Dramatic 3D perspective depth separation (near stars razor-bright, far cosmos soft & deep)
    float depthNorm = clamp((mvPos.z + 8.4) / 4.4, 0.0, 1.0);
    float dp = mix(0.32, 1.0, pow(depthNorm, 1.15));

    // Traveling neural firing impulses sweeping organically across the volume
    float w1 = sin(position.x * 1.9 - uTime * 1.35 + position.y * 1.5 + aPhase * 0.3);
    float w2 = sin(position.z * 2.2 + uTime * 0.95 - position.x * 1.2 + aPhase * 0.45);
    float fire = pow(max(0.0, w1 * 0.58 + w2 * 0.42), 9.0) * 0.95;

    // Focal cyan reticle node activation (pulsing slowly on 6 hero landmark neurons)
    float focalPulse = aFocal > 0.5 ? (0.5 + 0.5 * sin(uTime * 0.85 + aPhase * 2.0)) : 0.0;
    float isFocalRing = (uHeroMode > 0.5 && aFocal > 0.5 && focalPulse > 0.45) ? 1.0 : 0.0;

    // GPU lobe isolation & time-slice selection (Workspace mode)
    float isIsolatedLobe = (uIsolatedLobe >= 0.0 && abs(aLobe - uIsolatedLobe) < 0.1) ? 1.0 : 0.0;
    float isActiveDot = 0.0;
    float isDimmed = 0.0;

    if (uHasFilter > 0.5) {
      if (isIsolatedLobe > 0.5) {
        float threshold = uTimeFiltered > 0.5 ? 0.22 : 0.54;
        if (aSubset < threshold) isActiveDot = 1.0;
        else isDimmed = 1.0;
      } else {
        isDimmed = 1.0;
      }
    }

    float crownBoost = mix(0.76, 1.26, aCrown);
    float scale = isFocalRing > 0.5
      ? 2.85
      : (isActiveDot > 0.5
        ? (1.95 + 0.12 * sin(uTime * 2.6 + aPhase))
        : (isDimmed > 0.5 ? 0.78 : (crownBoost * (1.0 + fire * 0.55))));

    float focalDist = uHeroMode > 0.5 ? 10.6 : 9.4;
    float px = aSize * scale * appear * mix(0.76, 1.16, dp) * uPixelRatio * (focalDist / max(1.4, -mvPos.z));
    gl_PointSize = clamp(px, 1.3 * uPixelRatio * 0.6, 34.0);

    // Crisp starlight whitening in high-luminance centers (like mindcorpus.org #home!)
    float starWhite = isActiveDot > 0.5
      ? 0.28
      : clamp(fire * 0.62 + max(0.0, aSize - 2.6) * 0.28 + max(0.0, aCrown - 0.75) * 0.28, 0.0, 0.78);
    vec3 lumColor = mix(aColor, vec3(1.0), starWhite);

    vColor = lumColor * (isActiveDot > 0.5 ? 1.26 : (mix(0.62, 1.28, dp) * mix(0.82, 1.2, aCrown)));
    vHot = isActiveDot > 0.5 ? 1.0 : max(fire, step(2.8, aSize) * 0.7);
    vFocal = isFocalRing;

    if (isFocalRing > 0.5) {
      vAlpha = 0.96 * appear;
    } else if (isActiveDot > 0.5) {
      vAlpha = 1.0 * appear;
    } else if (isDimmed > 0.5) {
      vAlpha = 0.29 * mix(0.68, 1.0, dp) * appear;
    } else {
      vAlpha = clamp((0.86 + fire * 0.18) * dp, 0.0, 1.0) * appear;
    }
  }
`;

const AMBIENT_FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vHot;
  varying float vFocal;

  void main() {
    vec2 uv = (gl_PointCoord - vec2(0.5)) * 2.0;
    float l = length(uv);
    if (l > 1.0) discard;

    // Signature MindCorpus glowing cyan/blue reticle ring around active focal neurons!
    if (vFocal > 0.5) {
      float ring = smoothstep(0.60, 0.74, l) * (1.0 - smoothstep(0.84, 0.96, l));
      float dotCore = 1.0 - smoothstep(0.22, 0.40, l);
      vec3 ringCol = vec3(0.32, 0.76, 1.0);
      vec3 col = mix(ringCol, vec3(1.0), dotCore * 0.75);
      float a = clamp(ring * 0.95 + dotCore * 0.95, 0.0, 1.0) * vAlpha;
      if (a < 0.02) discard;
      gl_FragColor = vec4(col, a);
      return;
    }

    // Crisp optical star disc + silky subtle halo
    float core = 1.0 - smoothstep(0.38, 0.64, l);
    float halo = pow(max(0.0, 1.0 - l), 2.35) * (vHot > 0.45 ? 0.38 : 0.20);
    vec3 col = vColor * (1.0 + 0.34 * core * (1.0 - smoothstep(0.0, 0.34, l)));

    float a = clamp(core + halo, 0.0, 1.0) * vAlpha;
    if (a < 0.015) discard;
    gl_FragColor = vec4(col, a);
  }
`;

const SYNAPSE_VERTEX_SHADER = `
  attribute vec3 aColor;
  attribute float aT;
  attribute float aSeed;

  uniform float uTime;
  uniform float uOpacity;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float pulsePos = fract(uTime * (0.24 + fract(aSeed * 7.13) * 0.22) + aSeed);
    float dist = abs(aT - pulsePos);
    float spark = exp(-dist * dist * 110.0);

    vColor = mix(aColor, vec3(0.52, 0.88, 1.0), spark * 0.9);
    vAlpha = uOpacity * (0.30 + spark * 1.9);
  }
`;

const SYNAPSE_FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    if (vAlpha < 0.01) discard;
    gl_FragColor = vec4(vColor, min(0.92, vAlpha));
  }
`;

const DATA_VERTEX_SHADER = `
  attribute vec3 aClusterPos;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aState;
  attribute float aPhase;

  uniform float uMorph;
  uniform float uTime;
  uniform float uPixelRatio;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vState;

  void main() {
    vec3 basePos = mix(position, aClusterPos, uMorph);
    basePos.y += sin(uTime * 0.55 + aPhase) * 0.01;
    vec4 mvPos = modelViewMatrix * vec4(basePos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float depthNorm = clamp((mvPos.z + 8.4) / 4.4, 0.0, 1.0);
    float dp = mix(0.55, 1.0, depthNorm);

    float mult = aState > 2.5 ? 2.5 : (aState > 1.5 ? 1.9 : (aState > 0.5 ? 0.78 : 1.15));
    float px = aSize * mult * mix(0.86, 1.12, dp) * uPixelRatio * (9.4 / max(1.8, -mvPos.z));
    gl_PointSize = clamp(px, 2.2, 32.0);

    vState = aState;
    vColor = mix(aColor, vec3(1.0), aState > 1.5 ? 0.28 : 0.1) * (aState > 1.5 ? 1.24 : dp);
    vAlpha = aState > 1.5 ? 1.0 : (aState > 0.5 ? 0.24 : 0.96 * dp);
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

    if (vState > 2.5 && l > 0.68 && l < 0.96) {
      gl_FragColor = vec4(vec3(0.38, 0.84, 1.0), 0.98);
      return;
    }

    float core = 1.0 - smoothstep(0.48, 0.74, l);
    float halo = pow(max(0.0, 1.0 - l), 2.2) * (vState > 1.5 ? 0.38 : 0.20);
    vec3 col = vColor * (1.0 + 0.28 * core * (1.0 - smoothstep(0.0, 0.34, l)));
    float a = clamp(core + halo, 0.0, 1.0) * vAlpha;
    if (a < 0.015) discard;
    gl_FragColor = vec4(col, a);
  }
`;

const CEREBRUM_LOBES = [
  { cx: 1.32, cy: 0.14, cz: 0.50, rx: 0.96, ry: 0.86, rz: 0.68, w: 1.08 },
  { cx: 0.52, cy: 0.86, cz: 0.58, rx: 1.08, ry: 0.78, rz: 0.74, w: 1.08 },
  { cx: -0.56, cy: 0.88, cz: 0.64, rx: 1.06, ry: 0.82, rz: 0.78, w: 1.12 },
  { cx: -1.42, cy: 0.24, cz: 0.50, rx: 0.88, ry: 0.74, rz: 0.66, w: 1.05 },
  { cx: 0.12, cy: -0.34, cz: 0.82, rx: 1.16, ry: 0.54, rz: 0.64, w: 1.02 },
  { cx: -0.08, cy: 0.24, cz: 0.52, rx: 1.32, ry: 0.72, rz: 0.74, w: 0.95 },
];

function cerebrumDensity(x: number, y: number, z: number): number {
  const az = Math.abs(z);
  let sum = 0;
  for (let k = 0; k < CEREBRUM_LOBES.length; k++) {
    const L = CEREBRUM_LOBES[k];
    const dx = (x - L.cx) / L.rx;
    const dy = (y - L.cy) / L.ry;
    const dz = (az - L.cz) / L.rz;
    const d2 = dx * dx + dy * dy + dz * dz;
    if (d2 < 3.6) sum += L.w * Math.exp(-d2 * 1.15);
  }
  const fissure = Math.exp(-(az * az) / 0.016) * (y > -0.1 ? 0.62 : 0.25);
  return sum - fissure;
}

function gyriCrown(x: number, y: number, z: number): number {
  const f1 = Math.sin(x * 5.2 + z * 4.4 + Math.cos(y * 3.8));
  const f2 = Math.cos(y * 5.8 - x * 3.6 + Math.sin(z * 4.9));
  const f3 = Math.sin((x + y) * 7.4 - z * 6.2) * 0.45;
  return Math.max(0, Math.min(1, 0.5 + (f1 * 0.45 + f2 * 0.35 + f3 * 0.25) * 0.5));
}

/**
 * Continuous luxurious aurora color field for Hero mode (exact mindcorpus.org/#home palette flow):
 * Warm amber/coral on the far-left occipital horizon -> shimmering glacial cyan & emerald along the
 * base -> radiant electric sapphire, starlight indigo & luminous orchid-violet across the frontal dome.
 * ZERO harsh pie-chart seams!
 */
function sampleHeroAuroraColor(x: number, y: number, z: number, palColors: THREE.Color[], out: THREE.Color): void {
  // Smooth normalized spatial coordinates across the brain volume
  const u = Math.max(0, Math.min(1, (x + 2.2) / 4.4)); // 0 = left/occipital, 1 = right/prefrontal
  const v = Math.max(0, Math.min(1, (y + 1.1) / 2.7)); // 0 = ventral, 1 = dorsal
  const w = Math.sin(x * 1.2 + z * 1.4) * 0.08;

  // Color stops from active palette blended continuously
  const cWarm = palColors[1];   // amber/gold
  const cCoral = palColors[0];  // coral accent
  const cGreen = palColors[3];  // emerald shimmer
  const cCyan = palColors[4];   // glacial cyan
  const cBlue = palColors[5];   // electric sapphire
  const cViolet = palColors[6]; // radiant violet

  const t = Math.max(0, Math.min(1, u + w));
  if (t < 0.26) {
    out.copy(cCoral).lerp(cWarm, t / 0.26);
  } else if (t < 0.52) {
    const f = (t - 0.26) / 0.26;
    out.copy(cWarm).lerp(v < 0.38 ? cGreen : cCyan, f);
  } else if (t < 0.78) {
    const f = (t - 0.52) / 0.26;
    out.copy(v < 0.35 ? cGreen : cCyan).lerp(cBlue, f);
  } else {
    const f = (t - 0.78) / 0.22;
    out.copy(cBlue).lerp(cViolet, f);
  }
  // Subtle starlight lift in the frontal crown
  if (v > 0.6 && t > 0.45) {
    out.lerp(new THREE.Color('#d8e8ff'), 0.16);
  }
}

const HERO_WHISPERS: Array<{ phrase: string; tag: string; pos: [number, number, number]; colorIdx: number }> = [
  { phrase: 'Kalman drift reduced to 0.19 cm', tag: 'Thesis', pos: [1.52, 0.42, 0.68], colorIdx: 6 },
  { phrase: 'North Pier LoRa · −89 dBm', tag: 'Harbour sensor', pos: [0.12, 1.24, 0.78], colorIdx: 4 },
  { phrase: 'Otto Loewi · 3 AM capture rule', tag: 'Reading group', pos: [-1.25, 0.74, 0.72], colorIdx: 2 },
  { phrase: 'SHA-256 append-only ledger', tag: 'Verified proof', pos: [0.85, -0.35, 0.92], colorIdx: 5 },
  { phrase: 'Bach Partita No. 2 · Allemande', tag: 'Violin', pos: [-1.05, -0.78, 0.64], colorIdx: 7 },
];

function buildVolumetricNeuralCosmos(count: number, palette: DataPaletteId, isHero: boolean) {
  const brainPos = new Float32Array(count * 3);
  const clusterPos = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const lobes = new Float32Array(count);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);
  const growthOrder = new Float32Array(count);
  const subsets = new Float32Array(count);
  const crowns = new Float32Array(count);
  const focals = new Float32Array(count);

  const palHex = DATA_PALETTES[palette]?.colors ?? DATA_PALETTES.spectrum.colors;
  const palColors = palHex.map((h) => new THREE.Color(h));
  const tmpCol = new THREE.Color();

  const lobeCenters: Array<[number, number]> = [
    [0.92, -0.40],
    [-1.62, 0.28],
    [-1.02, 0.96],
    [-0.08, -0.44],
    [-0.14, 1.18],
    [0.78, 1.02],
    [1.58, 0.16],
    [-1.06, -0.78],
  ];

  const synapseNodes: Array<{ pos: [number, number, number]; col: THREE.Color; cIdx: number }> = [];

  let s = 31415926;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const cerebFrac = 0.12;
  const dustFrac = isHero ? 0.065 : 0.0; // Delicate fading cosmic dust dissolving smoothly downward (ZERO choppy blue cylinder!)
  const cortexTarget = Math.floor(count * (1 - cerebFrac - dustFrac));
  const cerebTarget = cortexTarget + Math.floor(count * cerebFrac);

  let i = 0;
  let guard = 0;

  // 1. Sculpted Organic Cerebral Cortex
  while (i < cortexTarget && guard < count * 30) {
    guard++;
    const x = (rand() * 2 - 1) * 2.55;
    const y = -0.95 + rand() * 2.75;
    const z = (rand() * 2 - 1) * 1.72;
    const d = cerebrumDensity(x, y, z);
    if (d < 0.56 || (d > 1.26 && rand() > 0.18)) continue;

    const crown = gyriCrown(x, y, z);
    const relief = (crown - 0.5) * 0.11;
    const mag = Math.hypot(x, y - 0.25, z) || 1;
    const fx = x + (x / mag) * relief;
    const fy = y + ((y - 0.25) / mag) * relief;
    const fz = z + (z / mag) * relief;

    const jx = fx + (rand() - 0.5) * 0.42;
    const jy = fy + (rand() - 0.5) * 0.42;
    let best = 6;
    let bestD = Infinity;
    for (let li = 0; li < 7; li++) {
      const dx = jx - lobeCenters[li][0];
      const dy = jy - lobeCenters[li][1];
      const dist2 = dx * dx + dy * dy;
      if (dist2 < bestD) {
        bestD = dist2;
        best = li;
      }
    }

    brainPos[i * 3] = fx;
    brainPos[i * 3 + 1] = fy;
    brainPos[i * 3 + 2] = fz;

    const ang = (best / 8) * Math.PI * 2;
    clusterPos[i * 3] = Math.cos(ang) * 2.8 + (rand() - 0.5) * 1.1;
    clusterPos[i * 3 + 1] = (best % 2 === 0 ? 0.85 : -0.75) + 0.12 + (rand() - 0.5) * 1.0;
    clusterPos[i * 3 + 2] = Math.sin(ang) * 2.8 + (rand() - 0.5) * 1.1;

    if (isHero) {
      sampleHeroAuroraColor(fx, fy, fz, palColors, tmpCol);
    } else {
      tmpCol.copy(palColors[best % palColors.length]);
    }

    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
    lobes[i] = best;

    // Power-law starlight size distribution: 82% crisp micro-stardust + 18% bright hero stars!
    const uSize = rand();
    sizes[i] = uSize > 0.86 ? 2.9 + rand() * 1.7 : 1.15 + Math.pow(uSize, 1.4) * 1.45;
    phases[i] = rand() * Math.PI * 2;
    const distFromStem = Math.hypot(fx + 0.18, fy + 0.65, fz) / 3.2;
    growthOrder[i] = Math.min(0.98, Math.max(0.05, distFromStem * 0.82 + rand() * 0.18));
    subsets[i] = rand();
    crowns[i] = crown;
    focals[i] = isHero && uSize > 0.9993 ? 1.0 : 0.0;

    if (i % 46 === 0 && synapseNodes.length < 340) {
      synapseNodes.push({ pos: [fx, fy, fz], col: tmpCol.clone(), cIdx: best });
    }
    i++;
  }

  // 2. Foliated Dual-Hemisphere Cerebellum
  while (i < cerebTarget) {
    const hemi = rand() < 0.5 ? -1 : 1;
    const u = rand() * Math.PI * 2;
    const v = Math.acos(2 * rand() - 1);
    const shell = 0.70 + 0.30 * Math.pow(rand(), 0.45);
    const lx = Math.sin(v) * Math.cos(u) * 0.76 * shell;
    const ly = Math.cos(v) * 0.37 * shell + 0.025 * Math.sin(v * 24);
    const lz = hemi * (0.14 + Math.abs(Math.sin(v) * Math.sin(u)) * 0.74 * shell);

    const tilt = 0.16;
    const x = -1.06 + lx * Math.cos(tilt) - ly * Math.sin(tilt);
    const y = -0.78 + lx * Math.sin(tilt) + ly * Math.cos(tilt);
    const z = lz;

    brainPos[i * 3] = x;
    brainPos[i * 3 + 1] = y;
    brainPos[i * 3 + 2] = z;

    const cIdx = 7;
    const ang = (cIdx / 8) * Math.PI * 2;
    clusterPos[i * 3] = Math.cos(ang) * 2.8 + (rand() - 0.5) * 0.95;
    clusterPos[i * 3 + 1] = -0.62 + (rand() - 0.5) * 0.95;
    clusterPos[i * 3 + 2] = Math.sin(ang) * 2.8 + (rand() - 0.5) * 0.95;

    if (isHero) {
      sampleHeroAuroraColor(x, y, z, palColors, tmpCol);
      tmpCol.lerp(palColors[7], 0.35);
    } else {
      tmpCol.copy(palColors[cIdx % palColors.length]);
    }
    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
    lobes[i] = cIdx;
    const uSize = rand();
    sizes[i] = uSize > 0.88 ? 2.7 + rand() * 1.4 : 1.15 + uSize * 1.3;
    phases[i] = rand() * Math.PI * 2;
    growthOrder[i] = 0.08 + rand() * 0.24;
    subsets[i] = rand();
    crowns[i] = 0.5 + 0.45 * Math.sin(v * 24);
    focals[i] = 0.0;
    i++;
  }

  // 3. Feather-Tapered Organic Descending Filaments (Hero only — dissolves softly like stardust, zero boxy cylinder!)
  while (i < count) {
    const t = Math.pow(rand(), 1.35); // denser near midbrain, gracefully sparse downward
    const theta = rand() * Math.PI * 2;
    const spread = (0.28 + t * 0.55) * Math.pow(rand(), 0.55);
    const x = -0.24 - Math.sin(t * 1.3) * 0.38 + Math.cos(theta) * spread;
    const y = -0.62 - t * 2.4;
    const z = Math.sin(theta) * spread;

    brainPos[i * 3] = x;
    brainPos[i * 3 + 1] = y;
    brainPos[i * 3 + 2] = z;

    clusterPos[i * 3] = x * 1.5;
    clusterPos[i * 3 + 1] = y * 0.7;
    clusterPos[i * 3 + 2] = z * 1.5;

    sampleHeroAuroraColor(x + 0.8, y + 0.5, z, palColors, tmpCol);
    colors[i * 3] = tmpCol.r * (1 - t * 0.45);
    colors[i * 3 + 1] = tmpCol.g * (1 - t * 0.45);
    colors[i * 3 + 2] = tmpCol.b * (1 - t * 0.35);
    lobes[i] = 3;
    sizes[i] = (1.1 + rand() * 1.35) * (1 - t * 0.42);
    phases[i] = rand() * Math.PI * 2;
    growthOrder[i] = (1 - t) * 0.16;
    subsets[i] = rand();
    crowns[i] = 0.5;
    focals[i] = 0.0;
    i++;
  }

  // 4. Sweeping Long-Range & Local Luminous Curved Synaptic Arcs
  const synPos: number[] = [];
  const synCol: number[] = [];
  const synT: number[] = [];
  const synSeed: number[] = [];
  const SEGMENTS = 8;

  for (let a = 0; a < synapseNodes.length; a++) {
    const sa = synapseNodes[a];
    let made = 0;
    const maxLinks = isHero ? 3 : 2;
    for (let b = a + 1; b < synapseNodes.length && made < maxLinks; b++) {
      const sb = synapseNodes[b];
      const d = Math.hypot(
        sa.pos[0] - sb.pos[0],
        sa.pos[1] - sb.pos[1],
        sa.pos[2] - sb.pos[2]
      );
      const allowLongHero = isHero && d > 0.75 && d < 2.25 && (a + b) % 4 === 0;
      const allowLocal = (isHero || sa.cIdx === sb.cIdx) && d > 0.32 && d < 0.92;
      if (!allowLocal && !allowLongHero) continue;

      const mx = (sa.pos[0] + sb.pos[0]) * 0.5 * 1.09;
      const my = (sa.pos[1] + sb.pos[1]) * 0.5 * 1.09;
      const mz = (sa.pos[2] + sb.pos[2]) * 0.5 * 1.09;
      const seed = rand();

      for (let seg = 0; seg < SEGMENTS; seg++) {
        const t0 = seg / SEGMENTS;
        const t1 = (seg + 1) / SEGMENTS;
        const p0x = (1 - t0) * (1 - t0) * sa.pos[0] + 2 * (1 - t0) * t0 * mx + t0 * t0 * sb.pos[0];
        const p0y = (1 - t0) * (1 - t0) * sa.pos[1] + 2 * (1 - t0) * t0 * my + t0 * t0 * sb.pos[1];
        const p0z = (1 - t0) * (1 - t0) * sa.pos[2] + 2 * (1 - t0) * t0 * mz + t0 * t0 * sb.pos[2];
        const p1x = (1 - t1) * (1 - t1) * sa.pos[0] + 2 * (1 - t1) * t1 * mx + t1 * t1 * sb.pos[0];
        const p1y = (1 - t1) * (1 - t1) * sa.pos[1] + 2 * (1 - t1) * t1 * my + t1 * t1 * sb.pos[1];
        const p1z = (1 - t1) * (1 - t1) * sa.pos[2] + 2 * (1 - t1) * t1 * mz + t1 * t1 * sb.pos[2];

        synPos.push(p0x, p0y, p0z, p1x, p1y, p1z);
        synCol.push(
          sa.col.r * (1 - t0) + sb.col.r * t0,
          sa.col.g * (1 - t0) + sb.col.g * t0,
          sa.col.b * (1 - t0) + sb.col.b * t0,
          sa.col.r * (1 - t1) + sb.col.r * t1,
          sa.col.g * (1 - t1) + sb.col.g * t1,
          sa.col.b * (1 - t1) + sb.col.b * t1
        );
        synT.push(t0, t1);
        synSeed.push(seed, seed);
      }
      made++;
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
    crowns,
    focals,
    synPos: new Float32Array(synPos),
    synCol: new Float32Array(synCol),
    synT: new Float32Array(synT),
    synSeed: new Float32Array(synSeed),
  };
}

export const MindsightBrain: React.FC<MindsightBrainProps> = ({
  mode = 'workspace',
  scrollProgress = 0,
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
    Array<{ text: string; sub?: string; x: number; y: number; color: string; id: string; visible: boolean; opacity?: number }>
  >([]);

  const stateRef = useRef({
    morph,
    scrollProgress,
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
  stateRef.current.scrollProgress = scrollProgress;
  stateRef.current.wordsOnBrain = wordsOnBrain;
  stateRef.current.palette = palette;
  stateRef.current.snapshot = snapshot;

  useEffect(() => {
    stateRef.current.isolatedFolderId = isolatedFolderId;
    stateRef.current.timeRange = timeRange;
    stateRef.current.highlightedIds = highlightedIds;
    stateRef.current.dataDirty = true;
  }, [isolatedFolderId, timeRange, highlightedIds]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isHero = mode === 'hero';
    const scene = new THREE.Scene();
    // Dramatic close cinema FOV in hero mode (matching mindcorpus.org/#home 27° lens!)
    const camera = new THREE.PerspectiveCamera(
      isHero ? 27 : 32,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      80
    );
    camera.position.set(0, 0, isHero ? 6.9 : 8.5);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    renderer.setPixelRatio(dpr);
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const rootGroup = new THREE.Group();
    // Dramatic immersive framing: in Hero mode the cosmic brain fills the right 72% with lush depth
    rootGroup.position.set(isHero ? 0.62 : 0.04, isHero ? -0.10 : 0.36, 0);
    scene.add(rootGroup);

    const AMBIENT_COUNT = isHero ? 18000 : 13000;
    const amb = buildVolumetricNeuralCosmos(AMBIENT_COUNT, palette, isHero);
    const ambGeo = new THREE.BufferGeometry();
    ambGeo.setAttribute('position', new THREE.BufferAttribute(amb.brainPos, 3));
    ambGeo.setAttribute('aClusterPos', new THREE.BufferAttribute(amb.clusterPos, 3));
    ambGeo.setAttribute('aColor', new THREE.BufferAttribute(amb.colors, 3));
    ambGeo.setAttribute('aLobe', new THREE.BufferAttribute(amb.lobes, 1));
    ambGeo.setAttribute('aSize', new THREE.BufferAttribute(amb.sizes, 1));
    ambGeo.setAttribute('aPhase', new THREE.BufferAttribute(amb.phases, 1));
    ambGeo.setAttribute('aGrowthOrder', new THREE.BufferAttribute(amb.growthOrder, 1));
    ambGeo.setAttribute('aSubset', new THREE.BufferAttribute(amb.subsets, 1));
    ambGeo.setAttribute('aCrown', new THREE.BufferAttribute(amb.crowns, 1));
    ambGeo.setAttribute('aFocal', new THREE.BufferAttribute(amb.focals, 1));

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
        uHeroMode: { value: isHero ? 1.0 : 0.0 },
      },
    });
    const ambPoints = new THREE.Points(ambGeo, ambMat);
    rootGroup.add(ambPoints);

    const synGeo = new THREE.BufferGeometry();
    synGeo.setAttribute('position', new THREE.BufferAttribute(amb.synPos, 3));
    synGeo.setAttribute('aColor', new THREE.BufferAttribute(amb.synCol, 3));
    synGeo.setAttribute('aT', new THREE.BufferAttribute(amb.synT, 1));
    synGeo.setAttribute('aSeed', new THREE.BufferAttribute(amb.synSeed, 1));
    const synMat = new THREE.ShaderMaterial({
      vertexShader: SYNAPSE_VERTEX_SHADER,
      fragmentShader: SYNAPSE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: lightMode ? THREE.NormalBlending : THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: isHero ? 0.42 : 0.22 },
      },
    });
    const synLines = new THREE.LineSegments(synGeo, synMat);
    rootGroup.add(synLines);

    const nodes = !isHero ? (snapshot?.nodes ?? []) : [];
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
      dSize[i] = 3.4;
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
    if (!isHero) rootGroup.add(dataPoints);

    const hoverLinePos = new Float32Array(12 * 3);
    const hoverLineGeo = new THREE.BufferGeometry();
    hoverLineGeo.setAttribute('position', new THREE.BufferAttribute(hoverLinePos, 3));
    const hoverLineMat = new THREE.LineBasicMaterial({
      color: 0x4da3ff,
      transparent: true,
      opacity: 0.72,
      blending: lightMode ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    const hoverLines = new THREE.LineSegments(hoverLineGeo, hoverLineMat);
    hoverLines.visible = false;
    rootGroup.add(hoverLines);

    // Hero opens in dramatic 3/4 cosmic perspective (like mindcorpus.org/#home!)
    let yaw = isHero ? -0.48 : -0.06;
    let pitch = isHero ? 0.14 : 0.04;
    let targetYaw = yaw;
    let targetPitch = pitch;
    let zoom = isHero ? 6.9 : 8.5;
    let targetZoom = zoom;
    let parallaxX = 0;
    let parallaxY = 0;
    let dragging = false;
    let downX = 0;
    let downY = 0;
    let moved = false;
    const screenPt = new THREE.Vector3();
    let currentMorph = morph;
    stateRef.current.dataDirty = true;

    const onPointerDown = (e: PointerEvent) => {
      if (isHero) return;
      dragging = true;
      moved = false;
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      parallaxX = nx * 0.16;
      parallaxY = ny * 0.10;

      if (isHero) return;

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
      if (prevHover !== stateRef.current.hoveredId) stateRef.current.dataDirty = true;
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
      if (dragging && !moved && stateRef.current.hoveredId && onSelectEntry) {
        onSelectEntry(stateRef.current.hoveredId);
      }
      dragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      if (isHero) return;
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

      const growth = Math.min(1.22, elapsed * 1.18);
      const effectiveMorph = isHero ? Math.min(0.65, st.scrollProgress * 0.85) : st.morph;
      currentMorph += (effectiveMorph - currentMorph) * 0.08;

      if (isHero) {
        targetYaw = -0.48 + elapsed * 0.075 + st.scrollProgress * 1.55 + parallaxX;
        targetPitch = 0.14 + parallaxY + Math.sin(elapsed * 0.21) * 0.05;
        targetZoom = 6.9 - st.scrollProgress * 1.15;
      }

      const idleYaw = !isHero && !dragging ? Math.sin(elapsed * 0.22) * 0.14 + parallaxX * 0.3 : 0;
      yaw += (targetYaw - yaw) * 0.065;
      pitch += (targetPitch - pitch) * 0.065;
      zoom += (targetZoom - zoom) * 0.07;

      rootGroup.rotation.y = yaw + idleYaw;
      rootGroup.rotation.x = pitch + (!isHero ? Math.sin(elapsed * 0.19) * 0.03 + parallaxY * 0.2 : 0);
      camera.position.z = zoom;

      const hasFilter = !isHero && Boolean(st.isolatedFolderId || st.timeRange || st.highlightedIds.length > 0);
      const isolatedColorIdx = !isHero && st.isolatedFolderId
        ? st.snapshot?.folders.find((f) => f.id === st.isolatedFolderId)?.colorIdx ?? -1
        : -1;

      ambMat.uniforms.uMorph.value = currentMorph;
      ambMat.uniforms.uTime.value = elapsed;
      ambMat.uniforms.uGrowth.value = growth;
      ambMat.uniforms.uHasFilter.value = hasFilter ? 1.0 : 0.0;
      ambMat.uniforms.uIsolatedLobe.value = isolatedColorIdx;
      ambMat.uniforms.uTimeFiltered.value = st.timeRange ? 1.0 : 0.0;

      synMat.uniforms.uTime.value = elapsed;
      synMat.uniforms.uOpacity.value =
        (isHero ? 0.42 : 0.22) * (1 - currentMorph * 0.9) * (hasFilter ? 0.18 : 1.0) * Math.min(1, growth);

      dataMat.uniforms.uMorph.value = currentMorph;
      dataMat.uniforms.uTime.value = elapsed;

      if (!isHero && st.dataDirty) {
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

      // Borderless floating "Words on the brain" (works in BOTH Hero & Workspace modes!)
      if (st.wordsOnBrain && frame % 5 === 0) {
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (isHero) {
          // MindCorpus-style poetic whispers gently fading in and out over active neural regions
          const activeSlot = Math.floor(elapsed / 4.2) % HERO_WHISPERS.length;
          const slotPhase = (elapsed % 4.2) / 4.2;
          const fade =
            slotPhase < 0.16 ? slotPhase / 0.16 : slotPhase > 0.78 ? (1 - slotPhase) / 0.22 : 1;
          const item = HERO_WHISPERS[activeSlot];
          screenPt.set(item.pos[0], item.pos[1], item.pos[2]).applyMatrix4(rootGroup.matrixWorld).project(camera);
          const sx = (screenPt.x * 0.5 + 0.5) * w;
          const sy = (-screenPt.y * 0.5 + 0.5) * h;
          setProjectedWords([
            {
              id: `hero_${activeSlot}`,
              text: item.tag,
              sub: item.phrase,
              x: Math.max(260, Math.min(w - 180, sx)),
              y: Math.max(110, Math.min(h - 140, sy)),
              color: getPaletteColor(st.palette, item.colorIdx),
              visible: screenPt.z < 1 && growth > 0.85,
              opacity: fade * 0.62,
            },
          ]);
        } else if (st.snapshot) {
          const nextWords = st.snapshot.wordsOnBrain.map((wb) => {
            const cIdx = wb.colorIdx;
            const ang = (cIdx / 8) * Math.PI * 2;
            const cx = Math.cos(ang) * 2.8;
            const cy = (cIdx % 2 === 0 ? 0.85 : -0.75) + 0.12;
            const cz = Math.sin(ang) * 2.8;
            screenPt
              .set(
                wb.pos[0] + (cx - wb.pos[0]) * currentMorph,
                wb.pos[1] + (cy - wb.pos[1]) * currentMorph,
                wb.pos[2] + (cz - wb.pos[2]) * currentMorph
              )
              .applyMatrix4(rootGroup.matrixWorld)
              .project(camera);
            return {
              id: wb.folderId,
              text: wb.text,
              x: (screenPt.x * 0.5 + 0.5) * w,
              y: (-screenPt.y * 0.5 + 0.5) * h,
              color: getPaletteColor(st.palette, wb.colorIdx),
              visible: screenPt.z < 1 && (!st.isolatedFolderId || st.isolatedFolderId === wb.folderId),
              opacity: 0.68,
            };
          });
          setProjectedWords(nextWords);
        }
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
      synGeo.dispose();
      synMat.dispose();
      dataGeo.dispose();
      dataMat.dispose();
      hoverLineGeo.dispose();
      hoverLineMat.dispose();
      renderer.dispose();
    };
  }, [snapshot, palette, lightMode, mode]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
      <div ref={mountRef} style={{ width: '100%', height: '100%', cursor: mode === 'hero' ? 'default' : 'grab' }} />

      {wordsOnBrain &&
        projectedWords.map(
          (w) =>
            w.visible && (
              <div
                key={w.id}
                className="ac-brain-word"
                style={{
                  left: w.x,
                  top: w.y,
                  opacity: w.opacity ?? 0.65,
                  pointerEvents: mode === 'workspace' ? 'auto' : 'none',
                  cursor: mode === 'workspace' ? 'pointer' : 'default',
                }}
                onClick={() => mode === 'workspace' && onSelectFolder?.(isolatedFolderId === w.id ? null : w.id)}
              >
                <div style={{ color: w.color, fontWeight: 500 }}>{w.text}</div>
                {w.sub && <div style={{ color: 'var(--ink)', fontWeight: 400, marginTop: 2 }}>{w.sub}</div>}
              </div>
            )
        )}

      {mode === 'workspace' && hovered && (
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
