export type AppThemeId =
  | 'phase1_black'
  | 'phase2_paper'
  | 'phase3_crt'
  | 'obsidian_slate'
  | 'deep_midnight'
  | 'warm_ink';

export type DataPaletteId =
  | 'spectrum'
  | 'lava'
  | 'ocean'
  | 'forest'
  | 'ultraviolet'
  | 'amber'
  | 'mono';

export const DATA_PALETTES: Record<DataPaletteId, { name: string; colors: string[] }> = {
  spectrum: {
    name: 'Spectrum',
    colors: ['#FF5A5F', '#FF9F1C', '#FFE14D', '#7CFF6B', '#2EE6D6', '#4DA3FF', '#9B7BFF', '#FF6BD6'],
  },
  lava: {
    name: 'Lava',
    colors: ['#FF2E4C', '#FF5A36', '#FF8A1E', '#FFB627', '#FFE066', '#E63946', '#D90429', '#FF6B6B'],
  },
  ocean: {
    name: 'Ocean',
    colors: ['#00F5D4', '#00BBF9', '#4EA8DE', '#5E60CE', '#64DFDF', '#80FFDB', '#48BFE3', '#7400B8'],
  },
  forest: {
    name: 'Forest',
    colors: ['#7CFF6B', '#52B788', '#95D5B2', '#B7E4C7', '#D8F3DC', '#40916C', '#2EE6D6', '#A7C957'],
  },
  ultraviolet: {
    name: 'Ultraviolet',
    colors: ['#9B7BFF', '#C77DFF', '#E0AAFF', '#FF6BD6', '#7B2CBF', '#5A189A', '#4DA3FF', '#F72585'],
  },
  amber: {
    name: 'Amber',
    colors: ['#FF9F1C', '#FFBF69', '#FFE14D', '#F4A261', '#E76F51', '#FFD166', '#F77F00', '#FCBF49'],
  },
  mono: {
    name: 'Mono',
    colors: ['#FFFFFF', '#E2E2E2', '#C6C6C6', '#A8A8A8', '#8C8C8C', '#D4D4D4', '#B5B5B5', '#F0F0F0'],
  },
};

export const APP_THEMES: Array<{ id: AppThemeId; label: string; phaseBadge: string; desc: string }> = [
  { id: 'phase1_black', label: 'Phase 1 · Pure Black', phaseBadge: 'P1', desc: 'Stark #000 mindcorpus Phase 1 gallery dark' },
  { id: 'phase2_paper', label: 'Phase 2 · Day Paper', phaseBadge: 'P2', desc: 'High-contrast white editorial Phase 2 research look' },
  { id: 'phase3_crt', label: 'Phase 3 · Beyond CRT', phaseBadge: 'P3', desc: 'Dark phosphor monospace terminal aesthetic' },
  { id: 'obsidian_slate', label: 'Obsidian Slate', phaseBadge: 'S1', desc: 'Deep graphite workspace for long writing sessions' },
  { id: 'deep_midnight', label: 'Deep Midnight', phaseBadge: 'S2', desc: 'Nocturnal indigo-tinted ink canvas' },
  { id: 'warm_ink', label: 'Warm Ink', phaseBadge: 'S3', desc: 'Warm charcoal studio dark mode' },
];

export function getPaletteColor(palette: DataPaletteId, colorIdx: number): string {
  const arr = DATA_PALETTES[palette]?.colors ?? DATA_PALETTES.spectrum.colors;
  return arr[((colorIdx % arr.length) + arr.length) % arr.length];
}
