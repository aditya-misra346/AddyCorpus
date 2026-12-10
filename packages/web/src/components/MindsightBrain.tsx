import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { DATA_PALETTES, getPaletteColor, type DataPaletteId } from '../lib/palettes';
import type { BrainNode, BrainSnapshot } from '../lib/types';

interface MindsightBrainProps {
  snapshot: BrainSnapshot | null;
  palette: DataPaletteId;
  lightMode: boolean;
  morph: number; // 0 = anatomical brain, 1 = tight semantic clusters
  wordsOnBrain: boolean;
  isolatedFolderId: string | null;
  timeRange: { startMonth: string; endMonth: string } | null;
  highlightedIds: string[];
  onSelectEntry: (entryId: string) => void;
  onSelectFolder: (folderId: string | null) => void;
}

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

  varying vec3 vColor;
  varying float vAlpha;
  varying float vHighlight;

  void main() {
    vec3 basePos = mix(position, aClusterPos, uMorph);
    // Subtle organic neural breathing motion
    float breath = sin(uTime * 0.9 + aPhase) * 0.018;
    basePos += normalize(basePos + vec3(0.0001)) * breath;

    vec4 mvPos = modelViewMatrix * vec4(basePos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    float pulse = aHighlight > 0.5 ? (1.35 + 0.35 * sin(uTime * 5.0 + aPhase)) : 1.0;
    float sz = aSize * pulse * uPixelRatio * (18.0 / max(1.8, -mvPos.z));
    gl_PointSize = clamp(sz, 1.4, 34.0);

    vColor = aColor;
    vHighlight = aHighlight;
    vAlpha = aDim > 0.5 ? 0.08 : (aHighlight > 0.5 ? 1.0 : 0.92);
  }
`;

const FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vHighlight;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    // Hot glowing core + soft spectrum halo
    float core = smoothstep(0.5, 0.05, d);
    float hot = smoothstep(0.24, 0.0, d);
    vec3 col = mix(vColor, vec3(1.0), hot * 0.55);

    // Bright cyan reticle ring for highlighted / hovered nodes
    if (vHighlight > 0.5 && d > 0.34 && d < 0.48) {
      col = vec3(0.30, 0.78, 1.0);
      gl_FragColor = vec4(col, 0.95);
      return;
    }

    gl_FragColor = vec4(col, core * vAlpha);
  }
`;

function generateAmbientAnatomy(count: number, palette: DataPaletteId) {
  const brainPos = new Float32Array(count * 3);
  const clusterPos = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const dims = new Float32Array(count);
  const highlights = new Float32Array(count);
  const phases = new Float32Array(count);

  const palHex = DATA_PALETTES[palette]?.colors ?? DATA_PALETTES.spectrum.colors;
  const palColors = palHex.map((h) => new THREE.Color(h));

  let s = 1337;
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

    if (r < 0.74) {
      // Cerebral Cortex (Left & Right folded hemispheres)
      const hemi = rand() < 0.5 ? -1 : 1;
      const u = rand() * Math.PI * 2;
      const v = Math.acos(2 * rand() - 1);
      const shell = 0.72 + 0.3 * Math.pow(rand(), 0.55);
      let nx = Math.sin(v) * Math.cos(u);
      let ny = Math.cos(v);
      let nz = Math.sin(v) * Math.sin(u);

      // Shape frontal/temporal/occipital profile
      nx = hemi * Math.abs(nx);
      const rx = 2.08;
      const ry = 1.62;
      const rz = 2.58;
      x = nx * rx * shell + hemi * 0.12;
      y = 0.58 + ny * ry * shell;
      z = nz * rz * shell;

      // Temporal lobe bulge
      if (y < 0.35 && z > -0.8 && z < 0.9) {
        x += hemi * 0.22 * shell;
      }
      // Gyri & sulci cortical wrinkles
      const fold = 0.1 * Math.sin(x * 5.6 + z * 4.4) * Math.cos(y * 5.8);
      x += hemi * fold;
      y += fold * 0.85;
      z += fold * 0.7;

      // Keep above base
      if (y < -0.58) y = -0.58 + rand() * 0.25;

      // Assign spectrum color by cortical territory
      const angle = Math.atan2(z, x) + Math.PI;
      cIdx = Math.floor((angle / (Math.PI * 2)) * 8) % 8;
    } else if (r < 0.86) {
      // Cerebellum (ribbed posterior inferior lobes)
      const hemi = rand() < 0.5 ? -1 : 1;
      const u = rand() * Math.PI * 2;
      const v = Math.acos(2 * rand() - 1);
      const rad = 0.55 + 0.38 * rand();
      x = hemi * (0.48 + Math.abs(Math.sin(v) * Math.cos(u)) * rad * 0.92);
      y = -0.82 + Math.cos(v) * 0.46 + 0.04 * Math.sin(v * 24);
      z = -1.42 + Math.sin(v) * Math.sin(u) * 0.62;
      cIdx = 6 + (hemi > 0 ? 1 : 0);
    } else {
      // Brainstem + Spinal Cord descending vertically
      const t = rand(); // 0 = midbrain, 1 = lower spine
      const theta = rand() * Math.PI * 2;
      const taper = 0.46 * (1 - t * 0.48);
      const rad = taper * (0.35 + 0.65 * Math.sqrt(rand()));
      x = Math.cos(theta) * rad;
      y = -0.55 - t * 3.35;
      z = -0.35 - Math.sin(t * Math.PI) * 0.32 + Math.sin(theta) * rad;
      cIdx = 4 + (Math.floor(t * 3) % 3);
    }

    brainPos[i * 3] = x;
    brainPos[i * 3 + 1] = y;
    brainPos[i * 3 + 2] = z;

    // In cluster morph mode, ambient particles disperse gently into a soft halo around the 8 clusters
    const ang = (cIdx / 8) * Math.PI * 2;
    const rad = 3.1;
    clusterPos[i * 3] = Math.cos(ang) * rad + (rand() - 0.5) * 2.2;
    clusterPos[i * 3 + 1] = (cIdx % 2 === 0 ? 0.9 : -0.8) + 0.3 + (rand() - 0.5) * 2.0;
    clusterPos[i * 3 + 2] = Math.sin(ang) * rad + (rand() - 0.5) * 2.2;

    const col = palColors[cIdx % palColors.length];
    colors[i * 3] = col.r * 0.68;
    colors[i * 3 + 1] = col.g * 0.68;
    colors[i * 3 + 2] = col.b * 0.68;

    sizes[i] = 1.15 + rand() * 1.45;
    dims[i] = 0;
    highlights[i] = 0;
    phases[i] = rand() * Math.PI * 2;
  }

  return { brainPos, clusterPos, colors, sizes, dims, highlights, phases };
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
    const camera = new THREE.PerspectiveCamera(44, container.clientWidth / Math.max(1, container.clientHeight), 0.1, 100);
    camera.position.set(0.3, 0.35, 8.6);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // 1. Ambient Anatomical Brain Point Cloud (10,500 structural particles)
    const AMBIENT_COUNT = 10500;
    const amb = generateAmbientAnatomy(AMBIENT_COUNT, palette);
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
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
    });
    const ambPoints = new THREE.Points(ambGeo, ambMat);
    rootGroup.add(ambPoints);

    // 2. Data-Bound Entry Nodes (1:1 mapping to sealed entries)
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
      dSize[i] = n.region === 'spine' ? 3.4 : 4.3;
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
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
      },
    });
    const dataPoints = new THREE.Points(dataGeo, dataMat);
    rootGroup.add(dataPoints);

    // 3. Axon / Synapse LineSegments connecting related entries
    const nodeById = new Map(nodes.map((n, idx) => [n.id, { node: n, idx }]));
    const edges = snapshot?.edges ?? [];
    const edgePositions = new Float32Array(Math.max(1, edges.length) * 6);
    const edgeColors = new Float32Array(Math.max(1, edges.length) * 6);
    const edgeGeo = new THREE.BufferGeometry();
    edgeGeo.setAttribute('position', new THREE.BufferAttribute(edgePositions, 3));
    edgeGeo.setAttribute('color', new THREE.BufferAttribute(edgeColors, 3));
    const edgeMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: lightMode ? 0.28 : 0.24,
      blending: lightMode ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    const edgeLines = new THREE.LineSegments(edgeGeo, edgeMat);
    rootGroup.add(edgeLines);

    // Orbit, drag, zoom, and raycast state
    let yaw = 0.42;
    let pitch = 0.08;
    let targetYaw = yaw;
    let targetPitch = pitch;
    let zoom = 8.4;
    let targetZoom = 8.4;
    let dragging = false;
    let downX = 0;
    let downY = 0;
    let moved = false;
    const pointerNdc = new THREE.Vector2(99, 99);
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
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (dragging) {
        const dx = e.clientX - downX;
        const dy = e.clientY - downY;
        if (Math.abs(dx) + Math.abs(dy) > 3) moved = true;
        targetYaw += dx * 0.0065;
        targetPitch = Math.max(-1.15, Math.min(1.15, targetPitch + dy * 0.0055));
        downX = e.clientX;
        downY = e.clientY;
        return;
      }

      // Fast screen-space proximity pick for crisp hover reticle & tooltip
      let bestNode: BrainNode | null = null;
      let bestDist = 18;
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
      targetZoom = Math.max(4.4, Math.min(14.5, targetZoom + e.deltaY * 0.005));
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

      // Smooth morph & orbit inertia
      currentMorph += (st.morph - currentMorph) * 0.09;
      if (!dragging) targetYaw += 0.0011;
      yaw += (targetYaw - yaw) * 0.08;
      pitch += (targetPitch - pitch) * 0.08;
      zoom += (targetZoom - zoom) * 0.08;

      rootGroup.rotation.y = yaw;
      rootGroup.rotation.x = pitch;
      camera.position.z = zoom;

      ambMat.uniforms.uMorph.value = currentMorph;
      ambMat.uniforms.uTime.value = elapsed;
      dataMat.uniforms.uMorph.value = currentMorph;
      dataMat.uniforms.uTime.value = elapsed;

      // Update per-node dim & highlight states
      const dimAttr = dataGeo.getAttribute('aDim') as THREE.BufferAttribute;
      const highAttr = dataGeo.getAttribute('aHighlight') as THREE.BufferAttribute;
      const ambDimAttr = ambGeo.getAttribute('aDim') as THREE.BufferAttribute;
      const hasFilter = Boolean(st.isolatedFolderId || st.timeRange || st.highlightedIds.length > 0);
      const hiSet = new Set(st.highlightedIds);

      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const matchFolder = !st.isolatedFolderId || n.folderId === st.isolatedFolderId;
        const matchTime =
          !st.timeRange || (n.month >= st.timeRange.startMonth && n.month <= st.timeRange.endMonth);
        const matchHi = hiSet.size === 0 || hiSet.has(n.id);
        const active = matchFolder && matchTime && matchHi;
        dimAttr.setX(i, hasFilter && !active ? 1 : 0);
        const isHot = n.id === st.hoveredId || (hiSet.size > 0 && hiSet.has(n.id));
        highAttr.setX(i, isHot ? 1 : 0);
      }
      dimAttr.needsUpdate = true;
      highAttr.needsUpdate = true;

      // Dim ambient shell slightly when user isolates a folder/filter so active nodes pop vividly
      if (frame % 10 === 0) {
        const ambVal = hasFilter ? 1 : 0;
        for (let i = 0; i < AMBIENT_COUNT; i++) ambDimAttr.setX(i, ambVal);
        ambDimAttr.needsUpdate = true;
      }

      // Update axon line endpoints according to current morph
      const ePos = edgeGeo.getAttribute('position') as THREE.BufferAttribute;
      const eCol = edgeGeo.getAttribute('color') as THREE.BufferAttribute;
      const tmpCol = new THREE.Color();
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        const a = nodeById.get(e.source)?.node;
        const b = nodeById.get(e.target)?.node;
        if (!a || !b) continue;
        const ax = a.brainPos[0] + (a.clusterPos[0] - a.brainPos[0]) * currentMorph;
        const ay = a.brainPos[1] + (a.clusterPos[1] - a.brainPos[1]) * currentMorph;
        const az = a.brainPos[2] + (a.clusterPos[2] - a.brainPos[2]) * currentMorph;
        const bx = b.brainPos[0] + (b.clusterPos[0] - b.brainPos[0]) * currentMorph;
        const by = b.brainPos[1] + (b.clusterPos[1] - b.brainPos[1]) * currentMorph;
        const bz = b.brainPos[2] + (b.clusterPos[2] - b.brainPos[2]) * currentMorph;
        ePos.setXYZ(i * 2, ax, ay, az);
        ePos.setXYZ(i * 2 + 1, bx, by, bz);

        const isHoveredEdge = a.id === st.hoveredId || b.id === st.hoveredId;
        const visibleEdge = !st.isolatedFolderId || a.folderId === st.isolatedFolderId;
        if (isHoveredEdge) tmpCol.set('#4DA3FF');
        else if (!visibleEdge) tmpCol.set('#111111');
        else tmpCol.set(getPaletteColor(st.palette, a.colorIdx)).multiplyScalar(0.55);

        eCol.setXYZ(i * 2, tmpCol.r, tmpCol.g, tmpCol.b);
        eCol.setXYZ(i * 2 + 1, tmpCol.r, tmpCol.g, tmpCol.b);
      }
      ePos.needsUpdate = true;
      eCol.needsUpdate = true;

      renderer.render(scene, camera);

      // Project "Words on the brain" every 4 frames for smooth 60fps UI
      if (st.wordsOnBrain && frame % 4 === 0 && st.snapshot) {
        const w = container.clientWidth;
        const h = container.clientHeight;
        const nextWords = st.snapshot.wordsOnBrain.map((wb) => {
          const cIdx = wb.colorIdx;
          const ang = (cIdx / 8) * Math.PI * 2;
          const cx = Math.cos(ang) * 3.1;
          const cy = (cIdx % 2 === 0 ? 0.9 : -0.8) + 0.3;
          const cz = Math.sin(ang) * 3.1;
          const px = wb.pos[0] + (cx - wb.pos[0]) * currentMorph;
          const py = wb.pos[1] + (cy - wb.pos[1]) * currentMorph;
          const pz = wb.pos[2] + (cz - wb.pos[2]) * currentMorph;
          screenPt.set(px, py, pz).applyMatrix4(rootGroup.matrixWorld).project(camera);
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

      {/* Words on the brain 3D labels */}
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

      {/* Node Hover Tooltip */}
      {hovered && (
        <div className="ac-brain-tooltip" style={{ left: hovered.x, top: hovered.y }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
            <span
              className="ac-folder-dot"
              style={{ background: getPaletteColor(palette, hovered.node.colorIdx) }}
            />
            <span className="ac-mono-label" style={{ fontSize: 9.5 }}>
              {hovered.node.kind.replace('_', ' ')} · {hovered.node.createdAt.slice(0, 10)} · {hovered.node.region}
            </span>
          </div>
          <div style={{ fontWeight: 600, lineHeight: 1.3 }}>{hovered.node.title}</div>
          <div className="ac-mono-label" style={{ fontSize: 9.5, marginTop: 4 }}>
            Click to inspect sealed history
          </div>
        </div>
      )}
    </div>
  );
};
