import React, { useEffect, useState } from 'react';
import { client } from '../lib/client';
import { getPaletteColor, type DataPaletteId } from '../lib/palettes';
import type { WavesResult } from '../lib/types';

export const WavesView: React.FC<{ palette: DataPaletteId }> = ({ palette }) => {
  const [scale, setScale] = useState<'linear' | 'log' | 'normalized'>('linear');
  const [smoothing, setSmoothing] = useState<number>(2);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [waves, setWaves] = useState<WavesResult | null>(null);

  useEffect(() => {
    void client.getWaves(scale, smoothing).then(setWaves);
  }, [scale, smoothing]);

  const toggleTopic = (id: string) => {
    setHidden((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const W = 860;
  const H = 340;
  const padL = 42;
  const padR = 20;
  const padT = 22;
  const padB = 34;

  const visibleSeries = waves?.series.filter((s) => !hidden.has(s.folderId)) ?? [];
  const maxVal = Math.max(
    1,
    ...visibleSeries.flatMap((s) => s.values)
  );

  const buildPath = (vals: number[]) => {
    if (!vals.length) return '';
    const pts = vals.map((v, i) => {
      const x = padL + (i / Math.max(1, vals.length - 1)) * (W - padL - padR);
      const y = H - padB - (v / maxVal) * (H - padT - padB);
      return [x, y] as const;
    });
    let d = `M ${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      const cx = (x0 + x1) / 2;
      d += ` C ${cx} ${y0}, ${cx} ${y1}, ${x1} ${y1}`;
    }
    return d;
  };

  return (
    <div className="ac-scroll-view">
      <div className="ac-mono-label">WAVES · TOPIC ACTIVITY OVER TIME</div>
      <h1 className="ac-page-title" style={{ marginTop: 6 }}>
        Waves
      </h1>
      <p className="ac-page-sub">
        Track how your attention, research threads, and projects rise and fall on a shared time axis.
      </p>
      <div className="ac-spectrum-short" />

      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginBottom: 24, paddingBottom: 18, borderBottom: '1px solid var(--hair)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <span className="ac-mono-label" style={{ width: 92 }}>SCALE</span>
          <div style={{ display: 'flex', gap: 6 }}>
            {(['linear', 'log', 'normalized'] as const).map((sc) => (
              <button key={sc} className={`ac-btn ${scale === sc ? 'primary' : ''}`} style={{ padding: '5px 10px' }} onClick={() => setScale(sc)}>
                {sc}
              </button>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <span className="ac-mono-label" style={{ width: 92 }}>SMOOTHING</span>
          <div style={{ display: 'flex', gap: 6 }}>
            {[0, 1, 2, 4, 6].map((sm) => (
              <button key={sm} className={`ac-btn ${smoothing === sm ? 'primary' : ''}`} style={{ padding: '5px 10px' }} onClick={() => setSmoothing(sm)}>
                {sm === 0 ? 'Raw' : `${sm}×`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {waves && (
        <div className="ac-card">
          <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
            {[0, 0.25, 0.5, 0.75, 1].map((g) => {
              const y = H - padB - g * (H - padT - padB);
              return (
                <g key={g}>
                  <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="var(--faint)" strokeDasharray="3 4" />
                  <text x={padL - 8} y={y + 4} textAnchor="end" fill="var(--subtle)" fontSize="10" fontFamily="IBM Plex Mono">
                    {(maxVal * g).toFixed(scale === 'linear' ? 0 : 1)}
                  </text>
                </g>
              );
            })}

            {waves.months.map((m, i) => {
              const x = padL + (i / Math.max(1, waves.months.length - 1)) * (W - padL - padR);
              return (
                <text key={m} x={x} y={H - 10} textAnchor="middle" fill="var(--muted)" fontSize="10" fontFamily="IBM Plex Mono">
                  {m}
                </text>
              );
            })}

            {visibleSeries.map((s) => {
              const color = getPaletteColor(palette, s.colorIdx);
              const linePath = buildPath(s.values);
              return (
                <g key={s.folderId}>
                  <path d={linePath} fill="none" stroke={color} strokeWidth="2.5" opacity="0.92" />
                </g>
              );
            })}
          </svg>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--faint)' }}>
            {waves.series.map((s) => {
              const isHidden = hidden.has(s.folderId);
              const color = getPaletteColor(palette, s.colorIdx);
              return (
                <button
                  key={s.folderId}
                  className="ac-btn"
                  style={{ opacity: isHidden ? 0.35 : 1 }}
                  onClick={() => toggleTopic(s.folderId)}
                >
                  <span className="ac-folder-dot" style={{ background: color }} />
                  <span>{s.name}</span>
                  <span className="ac-mono-label" style={{ fontSize: 10 }}>{s.total}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
