import React, { useEffect, useState } from 'react';
import { client } from '../lib/client';
import { getPaletteColor, type DataPaletteId } from '../lib/palettes';
import type { TableAxis, TableChartMode, TableResult } from '../lib/types';

const AXES: Array<{ id: TableAxis; label: string }> = [
  { id: 'month', label: 'Month' },
  { id: 'week', label: 'Week' },
  { id: 'folder', label: 'Folder / Project' },
  { id: 'source', label: 'Source' },
  { id: 'speaker', label: 'Speaker' },
  { id: 'kind', label: 'Kind' },
  { id: 'tag', label: 'Tag' },
];

const MODES: Array<{ id: TableChartMode; label: string }> = [
  { id: 'dot_matrix', label: 'Dot Matrix' },
  { id: 'heatmap', label: 'Heatmap' },
  { id: 'bubble_matrix', label: 'Bubbles' },
  { id: 'stacked_bars', label: 'Stacked Bars' },
  { id: 'numeric_grid', label: 'Counts Grid' },
  { id: 'sparklines', label: 'Sparklines' },
];

export const TablesView: React.FC<{
  palette: DataPaletteId;
  initialX?: TableAxis;
  initialY?: TableAxis;
  initialMode?: TableChartMode;
}> = ({ palette, initialX = 'month', initialY = 'folder', initialMode = 'dot_matrix' }) => {
  const [xAxis, setXAxis] = useState<TableAxis>(initialX);
  const [yAxis, setYAxis] = useState<TableAxis>(initialY);
  const [chartMode, setChartMode] = useState<TableChartMode>(initialMode);
  const [speakerFilter, setSpeakerFilter] = useState<string>('all');
  const [table, setTable] = useState<TableResult | null>(null);

  useEffect(() => {
    setXAxis(initialX);
    setYAxis(initialY);
    setChartMode(initialMode);
  }, [initialX, initialY, initialMode]);

  useEffect(() => {
    void client
      .getTable(xAxis, yAxis, chartMode, speakerFilter === 'all' ? undefined : 'speaker', speakerFilter)
      .then(setTable);
  }, [xAxis, yAxis, chartMode, speakerFilter]);

  return (
    <div className="ac-scroll-view">
      <div className="ac-mono-label">TABLE BUILDER · 6 VISUAL FORMS</div>
      <h1 className="ac-page-title" style={{ marginTop: 6 }}>
        {table ? `TABLE: ${table.title}` : 'Tables'}
      </h1>
      <div className="ac-spectrum-short" />

      {/* Controls */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', marginBottom: 24 }}>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="ac-mono-label" style={{ fontSize: 10 }}>Y AXIS (ROWS)</span>
          <select className="ac-select" value={yAxis} onChange={(e) => setYAxis(e.target.value as TableAxis)}>
            {AXES.map((a) => (
              <option key={a.id} value={a.id}>{a.label}</option>
            ))}
          </select>
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="ac-mono-label" style={{ fontSize: 10 }}>X AXIS (COLUMNS)</span>
          <select className="ac-select" value={xAxis} onChange={(e) => setXAxis(e.target.value as TableAxis)}>
            {AXES.map((a) => (
              <option key={a.id} value={a.id}>{a.label}</option>
            ))}
          </select>
        </label>

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="ac-mono-label" style={{ fontSize: 10 }}>3RD FILTER (SPEAKER)</span>
          <select className="ac-select" value={speakerFilter} onChange={(e) => setSpeakerFilter(e.target.value)}>
            <option value="all">All speakers</option>
            <option value="human">Your words only</option>
            <option value="assistant">Assistant replies</option>
            <option value="other">Other speakers</option>
          </select>
        </label>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span className="ac-mono-label" style={{ fontSize: 10 }}>VISUAL FORM</span>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {MODES.map((m) => (
              <button
                key={m.id}
                className={`ac-btn ${chartMode === m.id ? 'primary' : ''}`}
                onClick={() => setChartMode(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Rendered Matrix */}
      {table && (
        <div className="ac-card" style={{ overflowX: 'auto' }}>
          {chartMode === 'stacked_bars' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {table.xLabels.map((xl, xi) => {
                const colTotal = table.yLabels.reduce((sum, _, yi) => sum + (table.matrix[yi]?.[xi] ?? 0), 0);
                return (
                  <div key={xl} style={{ display: 'grid', gridTemplateColumns: '84px 1fr 48px', alignItems: 'center', gap: 12 }}>
                    <span className="ac-mono-label">{xl}</span>
                    <div style={{ display: 'flex', height: 22, background: 'var(--bg)', border: '1px solid var(--faint)', overflow: 'hidden' }}>
                      {table.yLabels.map((y, yi) => {
                        const v = table.matrix[yi]?.[xi] ?? 0;
                        if (!v) return null;
                        return (
                          <div
                            key={y.key}
                            title={`${y.label}: ${v}`}
                            style={{
                              width: `${(v / Math.max(1, colTotal)) * 100}%`,
                              background: getPaletteColor(palette, y.colorIdx ?? yi),
                              height: '100%',
                            }}
                          />
                        );
                      })}
                    </div>
                    <span className="ac-mono-label" style={{ textAlign: 'right' }}>{colTotal}</span>
                  </div>
                );
              })}
            </div>
          ) : chartMode === 'sparklines' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {table.yLabels.map((y, yi) => {
                const row = table.matrix[yi] ?? [];
                const maxR = Math.max(...row, 1);
                const pts = row
                  .map((v, xi) => `${(xi / Math.max(1, row.length - 1)) * 460},${36 - (v / maxR) * 30}`)
                  .join(' ');
                const color = getPaletteColor(palette, y.colorIdx ?? yi);
                return (
                  <div key={y.key} style={{ display: 'grid', gridTemplateColumns: '170px 1fr 56px', alignItems: 'center', gap: 16 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13.5, fontWeight: 600 }}>
                      <span className="ac-folder-dot" style={{ background: color }} />
                      {y.label}
                    </div>
                    <svg viewBox="0 0 460 40" style={{ width: '100%', height: 40, overflow: 'visible' }}>
                      <polyline fill="none" stroke={color} strokeWidth="2.2" points={pts} />
                    </svg>
                    <span className="ac-mono-label" style={{ textAlign: 'right' }}>{y.total}</span>
                  </div>
                );
              })}
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 580 }}>
              <thead>
                <tr>
                  <th style={{ textAlign: 'left', padding: '10px 12px', borderBottom: '1px solid var(--hair)' }} className="ac-mono-label">
                    {table.yAxis.toUpperCase()}
                  </th>
                  {table.xLabels.map((xl) => (
                    <th key={xl} style={{ textAlign: 'center', padding: '10px 8px', borderBottom: '1px solid var(--hair)' }} className="ac-mono-label">
                      {xl}
                    </th>
                  ))}
                  <th style={{ textAlign: 'right', padding: '10px 12px', borderBottom: '1px solid var(--hair)' }} className="ac-mono-label">
                    TOTAL
                  </th>
                </tr>
              </thead>
              <tbody>
                {table.yLabels.map((y, yi) => {
                  const color = getPaletteColor(palette, y.colorIdx ?? yi);
                  return (
                    <tr key={y.key} style={{ borderBottom: '1px solid var(--faint)' }}>
                      <td style={{ padding: '12px', fontWeight: 600, fontSize: 13.5, whiteSpace: 'nowrap' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <span className="ac-folder-dot" style={{ background: color }} />
                          {y.label}
                        </span>
                      </td>
                      {table.xLabels.map((xl, xi) => {
                        const v = table.matrix[yi]?.[xi] ?? 0;
                        const norm = v / Math.max(1, table.maxValue);
                        return (
                          <td key={xl} title={`${y.label} · ${xl}: ${v}`} style={{ textAlign: 'center', padding: '10px 6px' }}>
                            {chartMode === 'dot_matrix' && (
                              <div style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 2.5, maxWidth: 32, justifyContent: 'center' }}>
                                {Array.from({ length: Math.min(v, 12) }).map((_, di) => (
                                  <span key={di} style={{ width: 5, height: 5, borderRadius: '50%', background: color, display: 'inline-block' }} />
                                ))}
                                {v === 0 && <span style={{ color: 'var(--faint)', fontSize: 10 }}>·</span>}
                              </div>
                            )}
                            {chartMode === 'heatmap' && (
                              <div
                                style={{
                                  height: 26,
                                  lineHeight: '26px',
                                  fontFamily: 'var(--mono)',
                                  fontSize: 11,
                                  background: v > 0 ? color : 'transparent',
                                  opacity: v > 0 ? 0.22 + norm * 0.78 : 0.3,
                                  color: v > 0 ? '#000' : 'var(--subtle)',
                                  fontWeight: 700,
                                }}
                              >
                                {v || ''}
                              </div>
                            )}
                            {chartMode === 'bubble_matrix' && (
                              <span
                                style={{
                                  display: 'inline-block',
                                  width: v > 0 ? 6 + norm * 22 : 2,
                                  height: v > 0 ? 6 + norm * 22 : 2,
                                  borderRadius: '50%',
                                  background: v > 0 ? color : 'var(--faint)',
                                  opacity: v > 0 ? 0.85 : 0.4,
                                }}
                              />
                            )}
                            {chartMode === 'numeric_grid' && (
                              <span className="ac-mono-label" style={{ color: v > 0 ? 'var(--ink)' : 'var(--faint)' }}>
                                {v}
                              </span>
                            )}
                          </td>
                        );
                      })}
                      <td style={{ textAlign: 'right', padding: '12px' }} className="ac-mono-label">
                        {y.total}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
};
