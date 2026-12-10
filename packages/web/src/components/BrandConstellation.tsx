import React, { useEffect, useRef, useState } from 'react';

interface BrandConstellationProps {
  settled: boolean;
  onClick: (e: React.MouseEvent<HTMLAnchorElement>) => void;
}

interface StarParticle {
  // Scattered constellation coordinates
  sx: number;
  sy: number;
  // Target wordmark glyph coordinates
  tx: number;
  ty: number;
  // Current interpolated position
  x: number;
  y: number;
  size: number;
  color: string;
  phase: number;
}

const STAR_COLORS = ['#ffffff', '#ffffff', '#ffffff', '#e6eeff', '#c8dcff', '#d8ccff', '#bff7f1', '#ffe8c2'];

/**
 * Authentic MindCorpus framed top-left interactive constellation wordmark.
 * At rest over the hero: a delicate floating micro-constellation of stars inside a 1px frame.
 * On hover or once scrolled past the hero: particles smoothly crystallize into crisp "AddyCorpus".
 */
export const BrandConstellation: React.FC<BrandConstellationProps> = ({ settled, onClick }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hovered, setHovered] = useState(false);
  const assembledRef = useRef(settled);

  useEffect(() => {
    assembledRef.current = settled || hovered;
  }, [settled, hovered]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 132;
    const H = 36;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Sample pixel coordinates of "AddyCorpus" onto an offscreen canvas
    const off = document.createElement('canvas');
    off.width = W * 2;
    off.height = H * 2;
    const octx = off.getContext('2d');
    const particles: StarParticle[] = [];

    if (octx) {
      octx.fillStyle = '#ffffff';
      octx.textBaseline = 'middle';
      octx.font = '700 30px "Inter Tight", "Inter", system-ui, sans-serif';
      const wAddy = octx.measureText('Addy').width;
      octx.font = '400 30px "Inter Tight", "Inter", system-ui, sans-serif';
      const wCorp = octx.measureText('Corpus').width;
      const startX = (off.width - (wAddy + wCorp)) / 2;

      octx.font = '700 30px "Inter Tight", "Inter", system-ui, sans-serif';
      octx.fillText('Addy', startX, off.height / 2 + 1);
      octx.font = '400 30px "Inter Tight", "Inter", system-ui, sans-serif';
      octx.fillText('Corpus', startX + wAddy, off.height / 2 + 1);

      const img = octx.getImageData(0, 0, off.width, off.height).data;
      let seed = 1337;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };

      for (let y = 0; y < off.height; y += 3) {
        for (let x = 0; x < off.width; x += 3) {
          const alpha = img[(y * off.width + x) * 4 + 3];
          if (alpha > 120) {
            const tx = x / 2;
            const ty = y / 2;
            // Cluster scattered constellation naturally across the central horizontal band
            const sx = 18 + rand() * (W - 36);
            const sy = 10 + (rand() * 0.55 + rand() * 0.45) * (H - 20);
            particles.push({
              sx,
              sy,
              tx,
              ty,
              x: assembledRef.current ? tx : sx,
              y: assembledRef.current ? ty : sy,
              size: 0.72 + rand() * 0.68,
              color: STAR_COLORS[Math.floor(rand() * STAR_COLORS.length)],
              phase: rand() * Math.PI * 2,
            });
          }
        }
      }
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let raf = 0;
    let t = 0;

    const render = () => {
      t += 0.018;
      const assembled = assembledRef.current || reducedMotion;
      ctx.clearRect(0, 0, W, H);

      // Subtle constellation hairlines only while scattered
      if (!assembled) {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        for (let i = 0; i < Math.min(particles.length, 46); i += 3) {
          const a = particles[i];
          const b = particles[(i + 5) % particles.length];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          if (dx * dx + dy * dy < 320) {
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
          }
        }
        ctx.stroke();
      }

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const driftX = assembled ? 0 : Math.sin(t + p.phase) * 1.4;
        const driftY = assembled ? 0 : Math.cos(t * 0.85 + p.phase * 1.3) * 1.1;
        const goalX = (assembled ? p.tx : p.sx) + driftX;
        const goalY = (assembled ? p.ty : p.sy) + driftY;

        p.x += (goalX - p.x) * (assembled ? 0.16 : 0.09);
        p.y += (goalY - p.y) * (assembled ? 0.16 : 0.09);

        const twinkle = assembled ? 0.94 : 0.42 + 0.54 * (0.5 + 0.5 * Math.sin(t * 1.8 + p.phase));
        ctx.globalAlpha = twinkle;
        ctx.fillStyle = assembled ? '#ffffff' : p.color;
        ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
      }
      ctx.globalAlpha = 1;

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <a
      href="#sc-hero"
      aria-label="AddyCorpus — Back to top"
      className={`ac-brand-constellation ${settled ? 'settled' : ''} ${hovered ? 'hovered' : ''}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={onClick}
    >
      <canvas ref={canvasRef} className="ac-brand-canvas" aria-hidden="true" />
      <span className="ac-brand-vector">
        <b>Addy</b>Corpus
      </span>
    </a>
  );
};
