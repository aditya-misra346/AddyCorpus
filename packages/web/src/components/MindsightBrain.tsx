import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { DATA_PALETTES, getPaletteColor, type DataPaletteId } from '../lib/palettes';
import type { BrainNode, BrainSnapshot } from '../lib/types';

interface MindsightBrainProps {
  snapshot: BrainSnapshot | null;
  palette: DataPaletteId;
  lightMode: boolean;
  morph: number; // 0 = lateral anatomical human brain, 1 = tight semantic clusters
  wordsOnBrain: boolean;
  isolatedFolderId: string | null;
  timeRange: { startMonth: string; endMonth: string } | null;
  highlightedIds: string[];
  onSelectEntry: (entryId: string) => void;
  onSelectFolder: (folderId: string | null) => void;
}

/**
 * High-contrast, jewel-bright optical disc shader calibrated directly against mindcorpus.org:
 * - Hard-edged crisp circular discs (no blurry additive haze, no sub-pixel dark dust)
 * - Unselected lobes remain vivid colored anatomical ghosts (~0.40 alpha) during filtering
 * - Active/filtered points pop as large, solid, luminous 6-8px circles matching Stage 1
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
    // Subtle living drift
    basePos.y += sin(uTime * 0.65 + aPhase) * 0.008;

    vec4 mvPos = modelViewMatrix * vec4(basePos, 1.0);
    gl_Position = projectionMatrix * mvPos;

    // Gentle 3D depth shading: front hemisphere 100%, back hemisphere 62%
    float depthNorm = clamp((mvPos.z + 9.2) / 3.6, 0.0, 1.0);
    float dp = mix(0.62, 1.0, depthNorm);

    // Subtle organic neural shimmer
    float spark = pow(max(0.0, sin(uTime * 1.1 + aPhase * 3.1)), 18.0) * 0.35;

    // Highlighted/filtered dots scale up crisply (matching MindCorpus Stage 1 5-7px vivid dots)
    float scaleMult = aHighlight > 1.5 ? 2.15 : (aHighlight > 0.5 ? 1.85 : (aDim > 0.5 ? 0.82 : (1.0 + spark * 0.25)));
    float px = aSize * scaleMult * mix(0.84, 1.06, dp) * uPixelRatio * (9.0 / max(2.2, -mvPos.z));
    gl_PointSize = clamp(px, 2.2 * uPixelRatio * 0.65, 28.0);

    // Keep jewel-bright saturation; brighten active dots cleanly toward luminous tint
    vec3 brightCol = mix(aColor, vec3(1.0), aHighlight > 0.5 ? 0.22 : (spark * 0.25));
    vColor = brightCol * (aHighlight > 0.5 ? 1.15 : mix(0.76, 1.08, dp));
    vHighlight = aHighlight;

    if (aHighlight > 0.5) {
      vAlpha = 1.0;
    } else if (aDim > 0.5) {
      vAlpha = uFocusDim * mix(0.72, 1.0, dp);
    } else {
      vAlpha = 0.95 * dp;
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

    // Hover reticle ring only on hovered node (vHighlight > 1.5)
    if (vHighlight > 1.5 && l > 0.76 && l < 0.98) {
      gl_FragColor = vec4(vec3(0.45, 0.85, 1.0), 0.95);
      return;
    }

    // Crisp, solid optical disc (78% full-brightness radius, razor-clean AA edge)
    float disc = 1.0 - smoothstep(0.68, 0.96, l);
    float a = disc * vAlpha;
    if (a < 0.02) discard;

    gl_FragColor = vec4(vColor, a);
  }
`;

/**
 * Evaluates whether a candidate (x, y, z) point lies inside the authentic lateral human cerebrum
 * silhouette (steep rounded prefrontal pole at +X, arched parietal dome at +Y, tapered occipital
 * pole at -X with tentorial undercut, and distinct downward temporal belly at bottom-center).
 */
function insideHumanCerebrum(x: number, y: number, z: number): boolean {
  // Normalized base envelope
  const rx = 2.38;
  const ry = 1.52;
  const rz = 1.48;

  // Dynamic contour shaping as a function of anterior-posterior x
  // Arch peaks slightly behind center (x = -0.15) and slopes gently toward frontal/occipital poles
  const topArch = 1.56 - 0.16 * (x + 0.15) * (x + 0.15) - 0.04 * Math.max(0, x - 0.8);
  // Ventral floor: orbital frontal curves up, temporal lobe bulges down around x=0.1,
  // tentorial floor lifts up sharply behind x=-0.55 leaving clean space for the oval cerebellum!
  let bottomFloor = -0.62;
  if (x < -0.35) {
    // Tentorial lift above cerebellum
    const t = Math.min(1, (-x - 0.35) / 1.45);
    bottomFloor = -0.62 + t * 0.72;
  } else if (x > 0.85) {
    // Orbital frontal upward curve
    const t = Math.min(1, (x - 0.85) / 1.45);
    bottomFloor = -0.62 + t * 0.42;
  } else {
    // Temporal lobe belly
    const d = (x - 0.18) / 0.75;
    bottomFloor = -0.78 + 0.16 * d * d;
  }

  if (y > topArch || y < bottomFloor) return false;

  // Elliptical lateral & hemispherical boundary
  const cy = (topArch + bottomFloor) * 0.5;
  const halfH = Math.max(0.25, (topArch - bottomFloor) * 0.52);
  const nx = x / rx;
  const ny = (y - cy) / halfH;
  // Width narrows naturally toward frontal and occipital poles
  const localRz = rz * Math.sqrt(Math.max(0.15, 1.0 - nx * nx * 0.72));
  const nz = z / localRz;

  const r2 = nx * nx + ny * ny * 0.92 + nz * nz;
  if (r2 > 1.0) return false;

  // Keep outer cortical ribbon denser than hollow deep center so gyri/contours pop in 3D
  if (r2 < 0.38) return false;
  // Longitudinal medial fissure between hemispheres
  if (Math.abs(z) < 0.09 && y > 0.25) return false;
  return true;
}

/**
 * Generates 9,500 crisp, well-spaced optical points sculpted into the unmistakable lateral
 * human brain silhouette + distinctly separated lower-left oval cerebellum.
 */
function generateSculptedHumanBrain(count: number, palette: DataPaletteId) {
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

  // Cohesive MindCorpus anatomical lobe territories (0..7)
  // 6 (Thesis purple) = entire right prefrontal pole!
  // 7 (Violin/Reading pink) = crisp separated oval cerebellum lower-left!
  const lobeCenters: Array<[number, number]> = [
    [0.18, 0.08],    // 0: Deep Limbic (Red)
    [-1.65, 0.35],   // 1: Occipital Posterior (Orange)
    [-1.08, 0.98],   // 2: Superior Occipital-Parietal (Yellow)
    [0.05, -0.52],   // 3: Inferior Temporal Lobe (Green)
    [-0.12, 1.24],   // 4: Superior Parietal Crown (Cyan)
    [0.86, 1.04],    // 5: Dorsal Frontal Crown (Blue)
    [1.62, 0.14],    // 6: Prefrontal Pole (Violet - Thesis!)
    [-1.22, -0.96],  // 7: Oval Cerebellum (Magenta/Pink!)
  ];

  let s = 918273;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  const cortexTarget = Math.floor(count * 0.86);
  let i = 0;

  // 1. Rejection-sample crisp cortical shell points inside true human brain silhouette
  let guard = 0;
  while (i < cortexTarget && guard < count * 18) {
    guard++;
    const x = (rand() * 2 - 1) * 2.42;
    const y = -0.82 + rand() * 2.44;
    const z = (rand() * 2 - 1) * 1.52;
    if (!insideHumanCerebrum(x, y, z)) continue;

    // Subtle organic cortical sulci undulation
    const fold = 0.048 * Math.sin(x * 5.4 + z * 4.5) * Math.cos(y * 5.8);
    const fx = x + fold * 0.5;
    const fy = y + fold * 0.65;
    const fz = z + Math.sign(z || 1) * fold * 0.5;

    // Assign to nearest cortical lobe (0..6) with gentle organic edge blend
    const jx = fx + (rand() - 0.5) * 0.32;
    const jy = fy + (rand() - 0.5) * 0.32;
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
    clusterPos[i * 3] = Math.cos(ang) * 2.75 + (rand() - 0.5) * 1.15;
    clusterPos[i * 3 + 1] = (best % 2 === 0 ? 0.85 : -0.75) + 0.15 + (rand() - 0.5) * 1.05;
    clusterPos[i * 3 + 2] = Math.sin(ang) * 2.75 + (rand() - 0.5) * 1.15;

    const col = palColors[best % palColors.length];
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
    lobeIds[i] = best;
    sizes[i] = 2.4 + rand() * 1.35;
    phases[i] = rand() * Math.PI * 2;
    i++;
  }

  // 2. Sculpted Distinct Lower-Left Oval Cerebellum (clear anatomical cleft beneath occipital cortex!)
  while (i < count) {
    const u = rand() * Math.PI * 2;
    const v = Math.acos(2 * rand() - 1);
    // Crisp oval shell (0.76..1.0) so the cerebellum reads as a clean tilted pink oval ring
    const shell = 0.76 + 0.24 * Math.pow(rand(), 0.45);
    const rx = 0.94;
    const ry = 0.44;
    const rz = 0.96;
    const lx = Math.sin(v) * Math.cos(u) * rx * shell;
    const ly = Math.cos(v) * ry * shell + 0.025 * Math.sin(v * 20);
    const lz = Math.sin(v) * Math.sin(u) * rz * shell;

    // Slight anatomical tilt (~11 degrees) matching MindCorpus's cerebellum angle!
    const tilt = 0.19;
    const x = -1.24 + lx * Math.cos(tilt) - ly * Math.sin(tilt);
    const y = -0.92 + lx * Math.sin(tilt) + ly * Math.cos(tilt);
    const z = lz;

    brainPos[i * 3] = x;
    brainPos[i * 3 + 1] = y;
    brainPos[i * 3 + 2] = z;

    const cIdx = 7;
    const ang = (cIdx / 8) * Math.PI * 2;
    clusterPos[i * 3] = Math.cos(ang) * 2.75 + (rand() - 0.5) * 1.05;
    clusterPos[i * 3 + 1] = -0.6 + (rand() - 0.5) * 1.0;
    clusterPos[i * 3 + 2] = Math.sin(ang) * 2.75 + (rand() - 0.5) * 1.05;

    const col = palColors[cIdx % palColors.length];
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
    lobeIds[i] = cIdx;
    sizes[i] = 2.5 + rand() * 1.3;
    phases[i] = rand() * Math.PI * 2;
    i++;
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
      32,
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
    // Balanced gallery framing: centered in upper-middle stage, crisp breathing space above FOLDERS & timeline
    rootGroup.position.set(0.05, 0.44, 0);
    scene.add(rootGroup);

    // 1. 7,800 Sculpted Optical Brain Dots (clean, crisp, never dusty or overcrowded)
    const AMBIENT_COUNT = 7800;
    const amb = generateSculptedHumanBrain(AMBIENT_COUNT, palette);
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
      depthTest: true,
      blending: THREE.NormalBlending,
      uniforms: {
        uMorph: { value: morph },
        uTime: { value: 0 },
        uPixelRatio: { value: dpr },
        // Crucial: keeps unselected lobes clearly legible as vivid colored anatomy during Stage 1!
        uFocusDim: { value: 0.36 },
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
      dSize[i] = 3.8;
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
      depthTest: true,
      blending: THREE.NormalBlending,
      uniforms: {
        uMorph: { value: morph },
        uTime: { value: 0 },
        uPixelRatio: { value: dpr },
        uFocusDim: { value: 0.28 },
      },
    });
    const dataPoints = new THREE.Points(dataGeo, dataMat);
    rootGroup.add(dataPoints);

    // 3. Hover-only delicate cyan synapse lines (0 wireframe clutter at rest!)
    const hoverLinePos = new Float32Array(12 * 3);
    const hoverLineGeo = new THREE.BufferGeometry();
    hoverLineGeo.setAttribute('position', new THREE.BufferAttribute(hoverLinePos, 3));
    const hoverLineMat = new THREE.LineBasicMaterial({
      color: 0x4da3ff,
      transparent: true,
      opacity: 0.55,
    });
    const hoverLines = new THREE.LineSegments(hoverLineGeo, hoverLineMat);
    hoverLines.visible = false;
    rootGroup.add(hoverLines);

    // Camera starts at clean MindCorpus lateral profile (-0.08 rad yaw)
    let yaw = -0.08;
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
      stateRef.current.hoveredId = bestNode?.id ?? null;
      setHovered(bestNode ? { node: bestNode, x: bestSx, y: bestSy } : null);

      // Update hover-only synapse rays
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

      currentMorph += (st.morph - currentMorph) * 0.09;
      // Subtle slow lateral breathing sway (keeps unmistakable side profile visible!)
      const idleYaw = !dragging ? Math.sin(elapsed * 0.22) * 0.14 : 0;
      yaw += (targetYaw - yaw) * 0.07;
      pitch += (targetPitch - pitch) * 0.07;
      zoom += (targetZoom - zoom) * 0.08;

      rootGroup.rotation.y = yaw + idleYaw;
      rootGroup.rotation.x = pitch + Math.sin(elapsed * 0.19) * 0.035;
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
        highAttr.setX(i, n.id === st.hoveredId ? 2.0 : hasFilter && active ? 1.0 : 0.0);
      }
      dimAttr.needsUpdate = true;
      highAttr.needsUpdate = true;

      // Ambient cloud: vivid jewel-bright lobes normally; when filtered, dims unselected lobes to
      // crisp 36% colored anatomy while lighting ~240 bright luminous dots inside the active lobe!
      if (frame % 8 === 0) {
        for (let i = 0; i < AMBIENT_COUNT; i++) {
          if (!hasFilter) {
            ambDimAttr.setX(i, 0);
            ambHighAttr.setX(i, 0);
          } else if (isolatedColorIdx >= 0 && amb.lobeIds[i] === isolatedColorIdx) {
            const isLit = st.timeRange ? i % 5 === 0 : i % 3 === 0;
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
