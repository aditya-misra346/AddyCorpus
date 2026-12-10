import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { DATA_PALETTES, getPaletteColor, type DataPaletteId } from '../lib/palettes';
import type { BrainNode, BrainSnapshot } from '../lib/types';

interface MindsightBrainProps {
  snapshot: BrainSnapshot | null;
  palette: DataPaletteId;
  lightMode: boolean;
  morph: number; // 0 = lateral anatomical brain, 1 = tight semantic clusters
  wordsOnBrain: boolean;
  isolatedFolderId: string | null;
  timeRange: { startMonth: string; endMonth: string } | null;
  highlightedIds: string[];
  onSelectEntry: (entryId: string) => void;
  onSelectFolder: (folderId: string | null) => void;
}

/**
 * MindCorpus-calibrated optical micro-dot shader:
 * Crisp circular core + delicate 0.14 halo + depth-based attenuation so near cortex shines
 * while far hemisphere recedes cleanly, preserving a 12% ghostly anatomy when filtered.
 */
const VERTEX_SHADER = `
  attribute vec3 aClusterPos;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aDim;
  attribute float aHighlight;
  attribute float aPhase;

  uniform float uMorph;
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uFocusDim;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vHighlight;

  void main() {
    vec3 basePos = mix(position, aClusterPos, uMorph);
    // Subtle neural drift
    float wave = sin(uTime * 0.55 + aPhase) * 0.008;
    basePos += vec3(0.0, wave, 0.0);

    vec4 mvPos = modelViewMatrix * vec4(basePos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    // Depth factor (closer = brighter & slightly crisper)
    float depthNorm = clamp((mvPos.z + 8.6) / 3.8, 0.0, 1.0);
    float dp = mix(0.45, 1.0, depthNorm);

    // Subtle organic neural spark on occasional nodes
    float spark = pow(max(0.0, sin(uTime * 1.3 + aPhase * 3.7)), 14.0) * 0.45;
    float hiScale = aHighlight > 1.5 ? 1.85 : (aHighlight > 0.5 ? 1.55 : (1.0 + spark * 0.3));

    float sz = aSize * hiScale * mix(0.86, 1.04, dp) * uPixelRatio * (11.2 / max(1.5, -mvPos.z));
    gl_PointSize = clamp(sz, 1.8, 22.0);

    vColor = aColor * mix(0.68, 1.12, dp) * (1.0 + spark * 0.3);
    vHighlight = aHighlight;

    if (aHighlight > 0.5) {
      vAlpha = 1.0;
    } else if (aDim > 0.5) {
      vAlpha = uFocusDim * mix(0.7, 1.0, dp);
    } else {
      vAlpha = 0.92 * dp;
    }
  }
`;

const FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vHighlight;

  void main() {
    vec2 uv = (gl_PointCoord - vec2(0.5)) * 2.0;
    float l = length(uv);
    if (l > 1.0) discard;

    // Sharp circular optical dot + restrained MindCorpus halo
    float aa = 0.14;
    float core = 1.0 - smoothstep(0.56 - aa, 0.56 + aa, l);
    float halo = pow(max(0.0, 1.0 - l), 2.4) * (vHighlight > 0.5 ? 0.24 : 0.14);

    vec3 col = vColor * (1.0 + 0.16 * core * (1.0 - smoothstep(0.0, 0.4, l)));
    // Cyan reticle ring strictly on hovered node (vHighlight > 1.5)
    if (vHighlight > 1.5 && l > 0.72 && l < 0.96) {
      col = mix(vColor, vec3(0.42, 0.84, 1.0), 0.75);
      gl_FragColor = vec4(col, 0.92);
      return;
    }

    float a = clamp(core + halo, 0.0, 1.0) * vAlpha;
    if (a < 0.015) discard;
    gl_FragColor = vec4(col, a);
  }
`;

/**
 * Generates 14,000 crisp anatomical micro-dots forming an authentic lateral human brain
 * (prefrontal, frontal, parietal, temporal, occipital cortex + tucked oval cerebellum + subtle
 * brainstem) where every point belongs cleanly to its nearest anatomical lobe territory (0..7).
 */
function generateAnatomicalBrainCloud(count: number, palette: DataPaletteId) {
  const brainPos = new Float32Array(count * 3);
  const clusterPos = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const lobeIds = new Uint8Array(count);
  const sizes = new Float32Array(count);
  const dims = new Float32Array(count);
  const highlights = new Float32Array(count);
  const phases = new Float32Array(count);

  const palHex = DATA_PALETTES[palette]?.colors ?? DATA_PALETTES.spectrum.colors;
  const palColors = palHex.map((h) => new THREE.Color(h));

  // Cohesive anatomical lobe centroids matching the 8 folders in sampleCorpus
  const lobeCenters: Array<[number, number, number]> = [
    [0.35, -0.05, 0.0],   // 0: Deep Limbic (Red - Fantasy)
    [-1.52, 0.22, 0.0],   // 1: Occipital (Orange - Sourdough)
    [-0.98, 0.94, 0.0],   // 2: Superior Occipital-Parietal (Yellow - Reading)
    [0.12, -0.52, 0.0],   // 3: Inferior Temporal (Green - Running)
    [-0.12, 1.18, 0.0],   // 4: Superior Parietal Crown (Cyan - Harbour)
    [0.92, 0.96, 0.0],    // 5: Dorsal Frontal (Blue - Tide)
    [1.56, 0.14, 0.0],    // 6: Prefrontal Pole (Violet - Thesis!)
    [-1.08, -0.96, 0.0],  // 7: Cerebellum (Magenta - Violin!)
  ];

  let s = 4201337;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  for (let i = 0; i < count; i++) {
    const r = rand();
    let x = 0;
    let y = 0;
    let z = 0;
    let cIdx = 0;

    if (r < 0.855) {
      // Cerebral Cortex — sculpted lateral bean/kidney silhouette with left & right hemispheres
      const hemi = rand() < 0.5 ? -1 : 1;
      const u = rand() * Math.PI * 2;
      const v = Math.acos(2 * rand() - 1);
      // Concentrate points near outer cortical ribbon (0.68..1.0) so silhouette reads sharp & volumetric
      const shell = 0.68 + 0.32 * Math.pow(rand(), 0.42);
      const sx = Math.sin(v) * Math.cos(u);
      const sy = Math.cos(v);
      const sz = Math.abs(Math.sin(v) * Math.sin(u));

      const rx = 2.24;
      const ry = 1.48;
      const rz = 1.54;
      x = sx * rx * shell;
      y = 0.28 + sy * ry * shell;
      z = hemi * (0.1 + sz * rz * shell);

      // Authentic lateral brain contour deformations:
      // 1. Gentle ventral arch under temporal/occipital base (leaves clean space for cerebellum)
      if (x < -0.35 && y < -0.38) {
        const pull = Math.min(1, (-x - 0.35) / 1.5);
        y += pull * 0.42;
      }
      // 2. Slight temporal pole bulge forward-downward
      if (x > -0.4 && x < 0.85 && y < 0.15) {
        y -= 0.14 * (1 - Math.abs(x - 0.22) / 0.75);
      }
      // 3. Orbital frontal gentle upward curve at anterior base
      if (x > 1.0 && y < -0.25) {
        y += (x - 1.0) * 0.28;
      }

      // Organic cortical gyri/sulci undulations
      const fold = 0.065 * Math.sin(x * 5.1 + z * 4.2) * Math.cos(y * 5.4);
      x += fold * 0.6;
      y += fold * 0.75;
      z += hemi * fold * 0.6;

      // Assign cleanly to nearest cortical lobe (0..6) with gentle organic boundary jitter
      const jx = x + (rand() - 0.5) * 0.36;
      const jy = y + (rand() - 0.5) * 0.36;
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
      cIdx = best;
    } else if (r < 0.975) {
      // Tucked Posterior-Inferior Oval Cerebellum (signature MindCorpus lower-left oval!)
      const u = rand() * Math.PI * 2;
      const v = Math.acos(2 * rand() - 1);
      const shell = 0.64 + 0.36 * Math.pow(rand(), 0.48);
      x = -1.08 + Math.sin(v) * Math.cos(u) * 0.86 * shell;
      y = -0.96 + Math.cos(v) * 0.42 * shell + 0.03 * Math.sin(u * 18);
      z = Math.sin(v) * Math.sin(u) * 1.08 * shell;
      cIdx = 7;
    } else {
      // Delicate subtle brainstem tuck (restrained, never overwhelms silhouette)
      const t = rand();
      const theta = rand() * Math.PI * 2;
      const rad = (0.28 - t * 0.1) * (0.4 + 0.6 * Math.sqrt(rand()));
      x = -0.22 + Math.cos(theta) * rad - t * 0.14;
      y = -0.82 - t * 0.82;
      z = Math.sin(theta) * rad;
      cIdx = 3;
    }

    brainPos[i * 3] = x;
    brainPos[i * 3 + 1] = y;
    brainPos[i * 3 + 2] = z;

    const ang = (cIdx / 8) * Math.PI * 2;
    const radC = 2.75;
    clusterPos[i * 3] = Math.cos(ang) * radC + (rand() - 0.5) * 1.25;
    clusterPos[i * 3 + 1] = (cIdx % 2 === 0 ? 0.85 : -0.75) + 0.15 + (rand() - 0.5) * 1.15;
    clusterPos[i * 3 + 2] = Math.sin(ang) * radC + (rand() - 0.5) * 1.25;

    const col = palColors[cIdx % palColors.length];
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
    lobeIds[i] = cIdx;

    sizes[i] = 1.55 + rand() * 1.15;
    dims[i] = 0;
    highlights[i] = 0;
    phases[i] = rand() * Math.PI * 2;
  }

  return { brainPos, clusterPos, colors, lobeIds, sizes, dims, highlights, phases };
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
  });
  stateRef.current = {
    morph,
    wordsOnBrain,
    isolatedFolderId,
    timeRange,
    highlightedIds,
    palette,
    snapshot,
    hoveredId: stateRef.current.hoveredId,
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      34,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.1,
      80
    );
    camera.position.set(0.0, 0.04, 8.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.5));
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const rootGroup = new THREE.Group();
    // Framed cleanly above bottom-left FOLDERS legend & bottom-right timeline (zero overlap)
    rootGroup.position.set(0.04, 0.48, 0);
    scene.add(rootGroup);

    // 1. 14,000 Crisp Anatomical Micro-Dots
    const AMBIENT_COUNT = 14000;
    const amb = generateAnatomicalBrainCloud(AMBIENT_COUNT, palette);
    const ambGeo = new THREE.BufferGeometry();
    ambGeo.setAttribute('position', new THREE.BufferAttribute(amb.brainPos, 3));
    ambGeo.setAttribute('aClusterPos', new THREE.BufferAttribute(amb.clusterPos, 3));
    ambGeo.setAttribute('aColor', new THREE.BufferAttribute(amb.colors, 3));
    ambGeo.setAttribute('aSize', new THREE.BufferAttribute(amb.sizes, 1));
    ambGeo.setAttribute('aDim', new THREE.BufferAttribute(amb.dims, 1));
    ambGeo.setAttribute('aHighlight', new THREE.BufferAttribute(amb.highlights, 1));
    ambGeo.setAttribute('aPhase', new THREE.BufferAttribute(amb.phases, 1));

    const ambMat = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: lightMode ? THREE.NormalBlending : THREE.AdditiveBlending,
      uniforms: {
        uMorph: { value: morph },
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2.5) },
        uFocusDim: { value: 0.30 },
      },
    });
    const ambPoints = new THREE.Points(ambGeo, ambMat);
    rootGroup.add(ambPoints);

    // 2. Data-Bound Sealed Entry Nodes (1:1 interactive points)
    const nodes = snapshot?.nodes ?? [];
    const dataCount = Math.max(1, nodes.length);
    const dBrain = new Float32Array(dataCount * 3);
    const dCluster = new Float32Array(dataCount * 3);
    const dColor = new Float32Array(dataCount * 3);
    const dSize = new Float32Array(dataCount);
    const dDim = new Float32Array(dataCount);
    const dHigh = new Float32Array(dataCount);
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
    dataGeo.setAttribute('aDim', new THREE.BufferAttribute(dDim, 1));
    dataGeo.setAttribute('aHighlight', new THREE.BufferAttribute(dHigh, 1));
    dataGeo.setAttribute('aPhase', new THREE.BufferAttribute(dPhase, 1));

    const dataMat = new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: lightMode ? THREE.NormalBlending : THREE.AdditiveBlending,
      uniforms: {
        uMorph: { value: morph },
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2.5) },
        uFocusDim: { value: 0.24 },
      },
    });
    const dataPoints = new THREE.Points(dataGeo, dataMat);
    rootGroup.add(dataPoints);

    // 3. Ultra-subtle Short Intra-Lobe Synapses (never messy long spiderwebs!)
    const nodeById = new Map(nodes.map((n, idx) => [n.id, { node: n, idx }]));
    const shortEdges = (snapshot?.edges ?? []).filter((e) => {
      const a = nodeById.get(e.source)?.node;
      const b = nodeById.get(e.target)?.node;
      if (!a || !b) return false;
      const d = Math.hypot(
        a.brainPos[0] - b.brainPos[0],
        a.brainPos[1] - b.brainPos[1],
        a.brainPos[2] - b.brainPos[2]
      );
      return d < 0.78;
    });

    const edgePositions = new Float32Array(Math.max(1, shortEdges.length) * 6);
    const edgeColors = new Float32Array(Math.max(1, shortEdges.length) * 6);
    const edgeGeo = new THREE.BufferGeometry();
    edgeGeo.setAttribute('position', new THREE.BufferAttribute(edgePositions, 3));
    edgeGeo.setAttribute('color', new THREE.BufferAttribute(edgeColors, 3));
    const edgeMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: lightMode ? 0.14 : 0.09,
      blending: lightMode ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    const edgeLines = new THREE.LineSegments(edgeGeo, edgeMat);
    rootGroup.add(edgeLines);

    // Camera starts facing clean lateral profile (slight 3/4 angle so depth reads richly)
    let yaw = -0.14;
    let pitch = 0.06;
    let targetYaw = yaw;
    let targetPitch = pitch;
    let zoom = 8.2;
    let targetZoom = 8.2;
    let dragging = false;
    let downX = 0;
    let downY = 0;
    let moved = false;
    const screenPt = new THREE.Vector3();
    let currentMorph = morph;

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
      let bestDist = 16;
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
      stateRef.current.hoveredId = bestNode?.id ?? null;
      setHovered(bestNode ? { node: bestNode, x: bestSx, y: bestSy } : null);
    };

    const onPointerUp = () => {
      if (dragging && !moved && stateRef.current.hoveredId) {
        onSelectEntry(stateRef.current.hoveredId);
      }
      dragging = false;
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetZoom = Math.max(4.4, Math.min(13.0, targetZoom + e.deltaY * 0.0045));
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

      currentMorph += (st.morph - currentMorph) * 0.09;
      // Gentle living lateral sway when untouched (preserves recognizable side-profile brain!)
      if (!dragging) {
        targetYaw += 0.00055;
      }
      yaw += (targetYaw - yaw) * 0.07;
      pitch += (targetPitch - pitch) * 0.07;
      zoom += (targetZoom - zoom) * 0.08;

      rootGroup.rotation.y = yaw;
      rootGroup.rotation.x = pitch + Math.sin(elapsed * 0.24) * 0.04;
      camera.position.z = zoom;

      ambMat.uniforms.uMorph.value = currentMorph;
      ambMat.uniforms.uTime.value = elapsed;
      dataMat.uniforms.uMorph.value = currentMorph;
      dataMat.uniforms.uTime.value = elapsed;

      const dimAttr = dataGeo.getAttribute('aDim') as THREE.BufferAttribute;
      const highAttr = dataGeo.getAttribute('aHighlight') as THREE.BufferAttribute;
      const ambDimAttr = ambGeo.getAttribute('aDim') as THREE.BufferAttribute;
      const ambHighAttr = ambGeo.getAttribute('aHighlight') as THREE.BufferAttribute;
      const hasFilter = Boolean(st.isolatedFolderId || st.timeRange || st.highlightedIds.length > 0);
      const hiSet = new Set(st.highlightedIds);

      const isolatedColorIdx = st.isolatedFolderId
        ? st.snapshot?.folders.find((f) => f.id === st.isolatedFolderId)?.colorIdx ?? -1
        : -1;

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const matchFolder = !st.isolatedFolderId || n.folderId === st.isolatedFolderId;
        const matchTime =
          !st.timeRange || (n.month >= st.timeRange.startMonth && n.month <= st.timeRange.endMonth);
        const matchHi = hiSet.size === 0 || hiSet.has(n.id);
        const active = matchFolder && matchTime && matchHi;
        dimAttr.setX(i, hasFilter && !active ? 1 : 0);
        // 2.0 = hovered reticle ring; 1.0 = solid vivid filtered dot; 0.0 = normal
        const hiVal = n.id === st.hoveredId ? 2.0 : hasFilter && active ? 1.0 : 0.0;
        highAttr.setX(i, hiVal);
      }
      dimAttr.needsUpdate = true;
      highAttr.needsUpdate = true;

      // Ambient cloud: keeps a rich 30% ghostly anatomical silhouette while lighting ~220 crisp
      // vivid dots inside the isolated folder's lobe (exact MindCorpus Stage 1 visual density!)
      if (frame % 8 === 0) {
        for (let i = 0; i < AMBIENT_COUNT; i++) {
          if (!hasFilter) {
            ambDimAttr.setX(i, 0);
            ambHighAttr.setX(i, 0);
          } else if (isolatedColorIdx >= 0 && amb.lobeIds[i] === isolatedColorIdx) {
            // Light up a crisp dense subset of the active lobe as vivid solid dots
            const isLit = st.timeRange ? i % 7 === 0 : i % 3 === 0;
            ambDimAttr.setX(i, isLit ? 0 : 1);
            ambHighAttr.setX(i, isLit ? 1.0 : 0.0);
          } else {
            ambDimAttr.setX(i, 1);
            ambHighAttr.setX(i, 0);
          }
        }
        ambDimAttr.needsUpdate = true;
        ambHighAttr.needsUpdate = true;
      }

      // Update short synapse positions
      const ePos = edgeGeo.getAttribute('position') as THREE.BufferAttribute;
      const eCol = edgeGeo.getAttribute('color') as THREE.BufferAttribute;
      const tmpCol = new THREE.Color();
      for (let i = 0; i < shortEdges.length; i++) {
        const e = shortEdges[i];
        const a = nodeById.get(e.source)?.node;
        const b = nodeById.get(e.target)?.node;
        if (!a || !b) continue;
        ePos.setXYZ(
          i * 2,
          a.brainPos[0] + (a.clusterPos[0] - a.brainPos[0]) * currentMorph,
          a.brainPos[1] + (a.clusterPos[1] - a.brainPos[1]) * currentMorph,
          a.brainPos[2] + (a.clusterPos[2] - a.brainPos[2]) * currentMorph
        );
        ePos.setXYZ(
          i * 2 + 1,
          b.brainPos[0] + (b.clusterPos[0] - b.brainPos[0]) * currentMorph,
          b.brainPos[1] + (b.clusterPos[1] - b.brainPos[1]) * currentMorph,
          b.brainPos[2] + (b.clusterPos[2] - b.brainPos[2]) * currentMorph
        );
        const isHotEdge = a.id === st.hoveredId || b.id === st.hoveredId;
        const vis = !st.isolatedFolderId || a.folderId === st.isolatedFolderId;
        if (isHotEdge) tmpCol.set('#4DA3FF');
        else if (!vis) tmpCol.set('#080808');
        else tmpCol.set(getPaletteColor(st.palette, a.colorIdx)).multiplyScalar(0.5);
        eCol.setXYZ(i * 2, tmpCol.r, tmpCol.g, tmpCol.b);
        eCol.setXYZ(i * 2 + 1, tmpCol.r, tmpCol.g, tmpCol.b);
      }
      ePos.needsUpdate = true;
      eCol.needsUpdate = true;

      renderer.render(scene, camera);

      // Borderless floating "Words on the brain"
      if (st.wordsOnBrain && frame % 5 === 0 && st.snapshot) {
        const w = container.clientWidth;
        const h = container.clientHeight;
        const nextWords = st.snapshot.wordsOnBrain.map((wb) => {
          const cIdx = wb.colorIdx;
          const ang = (cIdx / 8) * Math.PI * 2;
          const cx = Math.cos(ang) * 2.75;
          const cy = (cIdx % 2 === 0 ? 0.85 : -0.75) + 0.15;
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
      dataGeo.dispose();
      dataMat.dispose();
      edgeGeo.dispose();
      edgeMat.dispose();
      renderer.dispose();
    };
  }, [snapshot, palette, lightMode]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
      <div ref={mountRef} style={{ width: '100%', height: '100%', cursor: 'grab' }} />

      {/* Borderless floating "Words on the brain" (exact MindCorpus look — zero boxes!) */}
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

      {/* Minimalist Node Hover Tooltip */}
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
