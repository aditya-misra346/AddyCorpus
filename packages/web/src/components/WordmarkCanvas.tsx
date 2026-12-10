import React, { useEffect, useRef } from 'react';
import { DATA_PALETTES, type DataPaletteId } from '../lib/palettes';

interface Particle {
  hx: number;
  hy: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
}

export const WordmarkCanvas: React.FC<{
  text?: string;
  palette: DataPaletteId;
  lightMode?: boolean;
}> = ({ text = 'AddyCorpus', palette, lightMode = false }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hoveredRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = 192;
    const H = 30;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;

    // Sample glyph pixels onto an offscreen canvas
    const off = document.createElement('canvas');
    off.width = W;
    off.height = H;
    const octx = off.getContext('2d')!;
    octx.clearRect(0, 0, W, H);
    octx.fillStyle = '#ffffff';
    octx.font = '800 20px Inter, "Helvetica Neue", Helvetica, Arial, sans-serif';
    octx.textBaseline = 'middle';
    octx.fillText(text, 2, H / 2 + 1);

    const img = octx.getImageData(0, 0, W, H).data;
    const colors = DATA_PALETTES[palette]?.colors ?? DATA_PALETTES.spectrum.colors;
    const particles: Particle[] = [];

    for (let y = 0; y < H; y += 2) {
      for (let x = 0; x < W; x += 2) {
        const a = img[(y * W + x) * 4 + 3];
        if (a > 120) {
          particles.push({
            hx: x,
            hy: y,
            x,
            y,
            vx: 0,
            vy: 0,
            color: colors[Math.floor((x / W) * colors.length) % colors.length],
          });
        }
      }
    }

    let raf = 0;
    let t = 0;

    const render = () => {
      t += 0.035;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const scattered = hoveredRef.current;
      const baseInk = lightMode ? '#050505' : '#ffffff';

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (scattered) {
          const ang = (i * 1.618 + t) * 2.1;
          const radius = 5.5 + (i % 7) * 1.3;
          const tx = p.hx + Math.cos(ang) * radius;
          const ty = p.hy + Math.sin(ang * 1.15) * (radius * 0.65);
          p.vx += (tx - p.x) * 0.09;
          p.vy += (ty - p.y) * 0.09;
        } else {
          p.vx += (p.hx - p.x) * 0.16;
          p.vy += (p.hy - p.y) * 0.16;
        }
        p.vx *= 0.78;
        p.vy *= 0.78;
        p.x += p.vx;
        p.y += p.vy;

        ctx.fillStyle = scattered ? p.color : baseInk;
        ctx.fillRect(p.x, p.y, scattered ? 1.8 : 1.65, scattered ? 1.8 : 1.65);
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [text, palette, lightMode]);

  return (
    <canvas
      ref={canvasRef}
      aria-label={text}
      onMouseEnter={() => {
        hoveredRef.current = true;
      }}
      onMouseLeave={() => {
        hoveredRef.current = false;
      }}
      style={{ display: 'block', cursor: 'pointer' }}
    />
  );
};
