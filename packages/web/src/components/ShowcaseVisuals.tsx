import React, { useEffect, useMemo, useRef, useState } from 'react';

interface MiniAnatomicalBrainCanvasProps {
  stage: number;
  dimmed?: boolean;
}

interface BrainDot {
  x: number;
  y: number;
  region: 'thesis' | 'harbour' | 'tide' | 'violin' | 'sourdough' | 'running' | 'reading' | 'fantasy';
  baseRadius: number;
  phase: number;
  twinkle: number;
}

const REGION_COLOR: Record<BrainDot['region'], string> = {
  thesis: '#9B7BFF',
  harbour: '#2EE6D6',
  tide: '#4DA3FF',
  violin: '#FFD166',
  sourdough: '#FF9F1C',
  running: '#7CFF6B',
  reading: '#FF6BD6',
  fantasy: '#FF5A5F',
};

/**
 * Organically sculpted lateral-profile anatomical brain silhouette (2,200 points)
 * using smooth metaball lobes + distinct tucked cerebellum, matching mindcorpus.org/#tutorial.
 * Automatically pauses animation when scrolled offscreen via IntersectionObserver.
 * NOTE: Completely separate from the locked 3D 24,000-star MindsightBrain.tsx connectome.
 */
export const MiniAnatomicalBrainCanvas: React.FC<MiniAnatomicalBrainCanvasProps> = ({ stage, dimmed = false }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef(stage);
  const dimmedRef = useRef(dimmed);

  useEffect(() => {
    stageRef.current = stage;
    dimmedRef.current = dimmed;
  }, [stage, dimmed]);

  const dots = useMemo<BrainDot[]>(() => {
    const pts: BrainDot[] = [];
    let seed = 42071;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    // Smooth Gaussian metaball field matching lateral human cerebral cortex + tucked cerebellum
    const cortexField = (nx: number, ny: number) => {
      // Main dorsal-frontal dome, parietal arch, occipital curve, temporal belly
      const g = (cx: number, cy: number, rx: number, ry: number, w: number) => {
        const dx = (nx - cx) / rx;
        const dy = (ny - cy) / ry;
        return w * Math.exp(-(dx * dx + dy * dy));
      };
      const cortex =
        g(0.02, -0.14, 0.56, 0.36, 1.05) + // central parietal dome
        g(0.46, -0.02, 0.36, 0.32, 0.96) + // frontal lobe (right-facing)
        g(0.56, 0.14, 0.24, 0.20, 0.62) + // prefrontal pole
        g(-0.46, -0.04, 0.34, 0.30, 0.92) + // occipital lobe (left)
        g(0.14, 0.22, 0.38, 0.21, 0.78) - // temporal lobe
        g(-0.08, 0.36, 0.22, 0.16, 0.55); // Sylvian / brainstem underside notch

      const cerebellum = g(-0.34, 0.39, 0.26, 0.15, 0.92);
      return { cortex, cerebellum };
    };

    let guard = 0;
    while (pts.length < 2100 && guard < 45000) {
      guard++;
      const nx = (rand() * 2 - 1) * 0.92;
      const ny = (rand() * 2 - 1) * 0.66;
      const { cortex, cerebellum } = cortexField(nx, ny);

      const inCereb = cerebellum > 0.34 && cortex < 0.68;
      const inCortex = cortex > 0.42;
      if (!inCortex && !inCereb) continue;

      // Bias slightly toward cortical boundary ridges for authentic anatomical depth
      const edgeBoost = inCortex ? Math.abs(cortex - 0.52) < 0.16 : Math.abs(cerebellum - 0.44) < 0.14;
      if (!edgeBoost && rand() > 0.58) continue;

      let region: BrainDot['region'];
      const jx = (rand() - 0.5) * 0.14;
      const jy = (rand() - 0.5) * 0.12;
      const thesisDist =
        Math.pow((nx - 0.44 + jx) / 0.31, 2) + Math.pow((ny - 0.03 + jy) / 0.34, 2);
      const harbourDist =
        Math.pow((nx - 0.04 + jx) / 0.38, 2) + Math.pow((ny + 0.28 + jy) / 0.24, 2);
      const sourdoughDist =
        Math.pow((nx + 0.44 + jx) / 0.30, 2) + Math.pow((ny + 0.04 + jy) / 0.30, 2);

      if (inCereb) {
        region = 'reading'; // Cerebellum magenta-pink cluster
      } else if (thesisDist < 1.0) {
        region = 'thesis'; // Organic frontal lobe violet cluster (no straight cuts!)
      } else if (harbourDist < 1.0) {
        region = 'harbour'; // Dorsal parietal cyan cluster
      } else if (sourdoughDist < 1.0) {
        region = 'sourdough'; // Occipital amber cluster
      } else if (nx < -0.04 && ny >= 0.02 && ny < 0.24) {
        region = 'violin'; // Posterior temporal gold cluster
      } else if (nx >= -0.06 && nx <= 0.32 && ny >= 0.10) {
        region = 'running'; // Inferior temporal green cluster
      } else {
        region = rand() > 0.45 ? 'fantasy' : 'tide';
      }

      pts.push({
        x: 0.5 + nx * 0.44,
        y: 0.48 + ny * 0.66,
        region,
        baseRadius: 0.95 + rand() * 1.15,
        phase: rand() * Math.PI * 2,
        twinkle: 0.5 + rand() * 0.5,
      });
    }
    return pts;
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let visible = true;
    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.02 }
    );
    io.observe(canvas);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let raf = 0;
    let t = 0;
    const render = () => {
      raf = requestAnimationFrame(render);
      if (!visible) return;

      t += 0.015;
      const w = canvas.clientWidth || 500;
      const h = canvas.clientHeight || 280;
      ctx.clearRect(0, 0, w, h);

      const st = stageRef.current;
      const isDim = dimmedRef.current;

      // Subtle cortical aura glow for active lobe
      if (!isDim && (st === 1 || st === 4)) {
        const gx = st === 1 ? w * 0.72 : w * 0.50;
        const gy = st === 1 ? h * 0.50 : h * 0.28;
        const grad = ctx.createRadialGradient(gx, gy, 4, gx, gy, w * 0.24);
        grad.addColorStop(0, st === 1 ? 'rgba(155, 123, 255, 0.14)' : 'rgba(46, 230, 214, 0.14)');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        const px = d.x * w + Math.sin(t * 0.7 + d.phase) * 0.55;
        const py = d.y * h + Math.cos(t * 0.6 + d.phase) * 0.45;

        let alpha = 0.22;
        let radius = d.baseRadius;
        let color = REGION_COLOR[d.region];

        if (isDim) {
          alpha = d.region === 'harbour' && st === 3 ? 0.52 : 0.16;
          radius = d.baseRadius * 0.92;
        } else if (st === 1) {
          if (d.region === 'thesis') {
            alpha = 0.72 + 0.28 * (0.5 + 0.5 * Math.sin(t * 2 + d.phase));
            radius = d.baseRadius * 1.48;
          } else {
            alpha = 0.13 + 0.04 * d.twinkle;
            radius = d.baseRadius * 0.82;
          }
        } else if (st === 4) {
          if (d.region === 'harbour' || d.region === 'tide') {
            color = '#2EE6D6';
            alpha = 0.76 + 0.24 * (0.5 + 0.5 * Math.sin(t * 2.2 + d.phase));
            radius = d.baseRadius * 1.38;
          } else {
            alpha = 0.14;
            radius = d.baseRadius * 0.85;
          }
        } else if (st === 5) {
          if (d.region === 'fantasy') {
            alpha = 0.0;
          } else {
            alpha = 0.54 + 0.2 * d.twinkle;
            radius = d.baseRadius * 1.04;
          }
        } else {
          alpha = 0.42 + 0.16 * d.twinkle;
        }

        if (alpha <= 0.01) continue;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(px, py, radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    raf = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
    };
  }, [dots]);

  return <canvas ref={canvasRef} className="ac-mini-brain-canvas" aria-hidden="true" />;
};

/* ==================== INTERACTIVE LIVING WAVES CANVAS (12-MONTH KNOWLEDGE RHYTHM) ==================== */
const WAVE_MONTHS = ['Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct'];
const WAVE_SERIES = [
  { name: 'Thesis', color: '#9B7BFF', values: [2, 3, 2, 5, 11, 14, 12, 4, 2, 1, 2, 1] },
  { name: 'Harbour sensor', color: '#2EE6D6', values: [1, 2, 3, 2, 3, 5, 4, 2, 3, 2, 2, 3] },
  { name: 'Violin', color: '#FFD166', values: [3, 4, 3, 3, 2, 4, 3, 5, 3, 4, 3, 4] },
  { name: 'Running', color: '#7CFF6B', values: [3, 3, 2, 3, 4, 4, 3, 2, 3, 3, 2, 3] },
  { name: 'Reading group', color: '#FF6BD6', values: [2, 3, 2, 2, 2, 2, 3, 2, 2, 3, 2, 2] },
  { name: 'Sourdough', color: '#FF9F1C', values: [2, 2, 1, 2, 2, 3, 2, 2, 3, 2, 2, 2] },
];

export const LivingWavesCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hoverMonth, setHoverMonth] = useState<number>(5); // Default to April peak

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(320, rect.width);
      const h = Math.max(220, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      ctx.clearRect(0, 0, w, h);

      const padL = 16;
      const padR = 16;
      const padT = 20;
      const padB = 34;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      const stepX = plotW / (WAVE_MONTHS.length - 1);

      // Subtle horizontal hairlines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      for (let g = 0; g <= 3; g++) {
        const y = padT + (plotH / 3) * g;
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(w - padR, y);
        ctx.stroke();
      }

      // Compute cumulative stacks per month for smooth streamgraph rivers
      const totals = WAVE_MONTHS.map((_, m) => WAVE_SERIES.reduce((acc, s) => acc + s.values[m], 0));
      const maxTotal = Math.max(...totals, 1);

      // Draw each series as a smooth cubic-bezier translucent stream + crisp top stroke
      const baseline = new Array(WAVE_MONTHS.length).fill(0);
      for (let sIdx = WAVE_SERIES.length - 1; sIdx >= 0; sIdx--) {
        const s = WAVE_SERIES[sIdx];
        const topPts: { x: number; y: number }[] = [];
        const botPts: { x: number; y: number }[] = [];

        for (let m = 0; m < WAVE_MONTHS.length; m++) {
          const x = padL + m * stepX;
          const bVal = baseline[m];
          const tVal = bVal + s.values[m];
          const yBot = padT + plotH - (bVal / maxTotal) * plotH * 0.9;
          const yTop = padT + plotH - (tVal / maxTotal) * plotH * 0.9;
          botPts.push({ x, y: yBot });
          topPts.push({ x, y: yTop });
          baseline[m] = tVal;
        }

        // Fill translucent river band
        ctx.beginPath();
        ctx.moveTo(topPts[0].x, topPts[0].y);
        for (let i = 0; i < topPts.length - 1; i++) {
          const cx = (topPts[i].x + topPts[i + 1].x) / 2;
          ctx.bezierCurveTo(cx, topPts[i].y, cx, topPts[i + 1].y, topPts[i + 1].x, topPts[i + 1].y);
        }
        ctx.lineTo(botPts[botPts.length - 1].x, botPts[botPts.length - 1].y);
        for (let i = botPts.length - 1; i > 0; i--) {
          const cx = (botPts[i].x + botPts[i - 1].x) / 2;
          ctx.bezierCurveTo(cx, botPts[i].y, cx, botPts[i - 1].y, botPts[i - 1].x, botPts[i - 1].y);
        }
        ctx.closePath();
        ctx.fillStyle = s.color;
        ctx.globalAlpha = 0.16;
        ctx.fill();

        // Crisp 1.25px ridge line
        ctx.beginPath();
        ctx.moveTo(topPts[0].x, topPts[0].y);
        for (let i = 0; i < topPts.length - 1; i++) {
          const cx = (topPts[i].x + topPts[i + 1].x) / 2;
          ctx.bezierCurveTo(cx, topPts[i].y, cx, topPts[i + 1].y, topPts[i + 1].x, topPts[i + 1].y);
        }
        ctx.globalAlpha = 0.92;
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 1.35;
        ctx.stroke();

        // Active month point beacon
        const ap = topPts[hoverMonth];
        if (ap) {
          ctx.fillStyle = s.color;
          ctx.globalAlpha = 1;
          ctx.beginPath();
          ctx.arc(ap.x, ap.y, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Active vertical scrubber hairline
      const activeX = padL + hoverMonth * stepX;
      ctx.globalAlpha = 0.45;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(activeX, padT);
      ctx.lineTo(activeX, padT + plotH);
      ctx.stroke();
      ctx.setLineDash([]);

      // Month ticks
      ctx.font = '10px "IBM Plex Mono", ui-monospace, monospace';
      ctx.textAlign = 'center';
      for (let m = 0; m < WAVE_MONTHS.length; m++) {
        const x = padL + m * stepX;
        ctx.globalAlpha = m === hoverMonth ? 1 : 0.42;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(WAVE_MONTHS[m].toUpperCase(), x, h - 10);
      }
      ctx.globalAlpha = 1;
    };

    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [hoverMonth]);

  const handlePointer = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left - 16) / Math.max(1, rect.width - 32)));
    const idx = Math.round(frac * (WAVE_MONTHS.length - 1));
    setHoverMonth(idx);
  };

  const monthTotal = WAVE_SERIES.reduce((acc, s) => acc + s.values[hoverMonth], 0);

  return (
    <div className="ac-waves-instrument">
      <div className="ac-waves-instrument-head">
        <div className="ac-mono-label" style={{ color: 'var(--ink)' }}>
          WAVES · {WAVE_MONTHS[hoverMonth].toUpperCase()} 2026 · {monthTotal} SEALED ENTRIES
        </div>
        <div className="ac-waves-legend">
          {WAVE_SERIES.map((s) => (
            <span key={s.name} className="ac-waves-legend-item">
              <span className="ac-folder-dot" style={{ width: 6, height: 6, background: s.color }} />
              <span>{s.name}</span>
              <span className="ac-mono-label" style={{ fontSize: 10 }}>{s.values[hoverMonth]}</span>
            </span>
          ))}
        </div>
      </div>
      <canvas
        ref={canvasRef}
        className="ac-waves-canvas"
        onMouseMove={handlePointer}
        onClick={handlePointer}
      />
    </div>
  );
};
