import React, { useEffect, useRef } from 'react';
import type { TimelineBucket } from '../lib/types';

interface MiniTimelineCanvasProps {
  timeline: TimelineBucket[];
  timeRange: { startMonth: string; endMonth: string } | null;
  lightMode: boolean;
  onSelectMonth: (month: string) => void;
}

/**
 * Retina <canvas> 56-bar spectrogram matching mindcorpus.org/.tg-time:
 * razor-thin 1.5px vertical ticks with natural organic density and a crisp 1px white selection
 * bracket with clean headroom above active bars.
 */
export const MiniTimelineCanvas: React.FC<MiniTimelineCanvasProps> = ({
  timeline,
  timeRange,
  lightMode,
  onSelectMonth,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const barsRef = useRef<Array<{ month: string; norm: number; inRange: boolean }>>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || timeline.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 186;
    const H = 44;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;

    // Build 56 fine spectrogram ticks smoothly interpolated from monthly buckets
    const TOTAL = 56;
    const maxC = Math.max(1, ...timeline.map((t) => t.count));
    const bars: Array<{ month: string; norm: number; inRange: boolean }> = [];
    for (let i = 0; i < TOTAL; i++) {
      const f = (i / (TOTAL - 1)) * (timeline.length - 1);
      const lo = Math.floor(f);
      const hi = Math.min(timeline.length - 1, lo + 1);
      const frac = f - lo;
      const interp = (timeline[lo].count * (1 - frac) + timeline[hi].count * frac) / maxC;
      // Gentle deterministic micro-variation so it feels like real daily activity
      const wave = 0.84 + 0.24 * Math.abs(Math.sin(i * 1.73 + 0.5));
      const norm = Math.max(0.24, Math.min(0.92, interp * wave));
      const m = timeline[Math.round(f)].month;
      const inRange = !timeRange || (m >= timeRange.startMonth && m <= timeRange.endMonth);
      bars.push({ month: m, norm, inRange });
    }
    barsRef.current = bars;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const padTop = 7;
    const padBot = 2;
    const usableH = H - padTop - padBot;
    const step = W / TOTAL;
    const barW = Math.max(1.4, step * 0.52);
    const ink = lightMode ? '0, 0, 0' : '255, 255, 255';

    let firstIn = -1;
    let lastIn = -1;

    for (let i = 0; i < TOTAL; i++) {
      const b = bars[i];
      const bh = Math.max(5, b.norm * usableH);
      const x = i * step + (step - barW) * 0.5;
      const y = H - padBot - bh;

      if (timeRange) {
        if (b.inRange) {
          if (firstIn === -1) firstIn = i;
          lastIn = i;
          ctx.fillStyle = `rgba(${ink}, 0.96)`;
        } else {
          ctx.fillStyle = `rgba(${ink}, 0.28)`;
        }
      } else {
        ctx.fillStyle = `rgba(${ink}, 0.52)`;
      }
      ctx.fillRect(x, y, barW, bh);
    }

    // Crisp 1px MindCorpus selection frame with clean top headroom
    if (timeRange && firstIn >= 0 && lastIn >= firstIn) {
      const bx = Math.floor(firstIn * step) - 1.5;
      const bw = Math.ceil((lastIn - firstIn + 1) * step) + 3;
      ctx.strokeStyle = `rgba(${ink}, 0.92)`;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, 1.5, bw, H - 2.5);
    }
  }, [timeline, timeRange, lightMode]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const rel = Math.max(0, Math.min(0.999, (e.clientX - rect.left) / rect.width));
    const idx = Math.floor(rel * barsRef.current.length);
    const hit = barsRef.current[idx];
    if (hit) onSelectMonth(hit.month);
  };

  return (
    <canvas
      ref={canvasRef}
      className="ac-mini-timeline-canvas"
      onClick={handleClick}
      title={timeRange ? `${timeRange.startMonth} → ${timeRange.endMonth} (click to clear)` : 'Click spectrogram to filter by month'}
    />
  );
};
