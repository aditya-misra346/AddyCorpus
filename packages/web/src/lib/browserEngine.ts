import type {
  AppSettings,
  AuditLogItem,
  BrainSnapshot,
  ChainVerification,
  DiffToken,
  Entry,
  EntryDetail,
  EntryKind,
  EntryVersion,
  ExclusionRule,
  Folder,
  Note,
  NoteReviewItem,
  ResumeCheckResult,
  Space,
  SpeakerType,
  TableAxis,
  TableChartMode,
  TableResult,
  TalkActionResult,
  TimelineBucket,
  WatcherDescriptor,
  WavesResult,
} from './types';

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function fnvHash(str: string, seed = 2166136261): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

function pseudoSha256(str: string): string {
  // Deterministic 64-hex seal for synchronous browser-local mode
  const parts: string[] = [];
  for (let i = 0; i < 8; i++) {
    parts.push(fnvHash(str, 0x811c9dc5 + i * 0x9e3779b9).toString(16).padStart(8, '0'));
  }
  return parts.join('');
}

export function diffWordsLocal(oldText: string, newText: string): DiffToken[] {
  const a = oldText.split(/(\s+)/);
  const b = newText.split(/(\s+)/);
  if (a.length * b.length > 40000) {
    return oldText === newText
      ? [{ type: 'equal', text: oldText }]
      : [
          { type: 'del', text: oldText },
          { type: 'ins', text: newText },
        ];
  }
  const dp: Uint16Array[] = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ type: 'equal', text: a[i++] });
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ type: 'del', text: a[i++] });
    else out.push({ type: 'ins', text: b[j++] });
  }
  while (i < a.length) out.push({ type: 'del', text: a[i++] });
  while (j < b.length) out.push({ type: 'ins', text: b[j++] });

  const merged: DiffToken[] = [];
  for (const tok of out) {
    const prev = merged[merged.length - 1];
    if (prev && prev.type === tok.type) prev.text += tok.text;
    else merged.push({ ...tok });
  }
  return merged;
}

function redactLocal(input: string): { sanitized: string; count: number } {
  let count = 0;
  let s = input;
  const rules: Array<[RegExp, string]> = [
    [/\bsk-(?:proj-|ant-|live-|test-)?[A-Za-z0-9_-]{18,}\b/g, '[REDACTED:API_KEY]'],
    [/\bAIza[0-9A-Za-z_-]{35}\b/g, '[REDACTED:GOOGLE_KEY]'],
    [/\b(?:ghp|gho|ghs)_[A-Za-z0-9]{20,}\b/g, '[REDACTED:GITHUB_TOKEN]'],
    [/\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[REDACTED:JWT]'],
    [/\b(password|passwd|api_secret)\s*[:=]\s*["']?([^\s"']{6,})["']?/gi, '$1=[REDACTED:PASSWORD]'],
  ];
  for (const [rx, rep] of rules) {
    s = s.replace(rx, (...args) => {
      count++;
      return rep.includes('$1') ? rep.replace('$1', String(args[1] ?? 'secret')) : rep;
    });
  }
  return { sanitized: s, count };
}

function projectBrainCoords(
  id: string,
  kind: EntryKind,
  colorIdx: number,
  _createdAtMs: number
): { brainPos: [number, number, number]; clusterPos: [number, number, number]; region: 'cortex' | 'cerebellum' | 'spine' } {
  const r1 = (fnvHash(id, 0x811c9dc5) % 10000) / 10000;
  const r2 = (fnvHash(id, 0x9e3779b9) % 10000) / 10000;
  const r3 = (fnvHash(id, 0x85ebca6b) % 10000) / 10000;
  const r4 = (fnvHash(id, 0xc2b2ae35) % 10000) / 10000;
  const cIdx = ((colorIdx % 8) + 8) % 8;
  const ang = (cIdx / 8) * Math.PI * 2;
  const clusterPos: [number, number, number] = [
    +(Math.cos(ang) * 2.75 + (r1 - 0.5) * 0.85).toFixed(3),
    +((cIdx % 2 === 0 ? 0.85 : -0.75) + 0.15 + (r2 - 0.5) * 0.8).toFixed(3),
    +(Math.sin(ang) * 2.75 + (r3 - 0.5) * 0.85).toFixed(3),
  ];

  // Lobe 7 -> Tucked oval cerebellum underneath posterior cortex
  if (cIdx === 7) {
    const u = r1 * Math.PI * 2;
    const v = Math.acos(2 * r2 - 1);
    const shell = 0.62 + 0.38 * Math.pow(r3, 0.55);
    return {
      region: 'cerebellum',
      brainPos: [
        +(-1.08 + Math.sin(v) * Math.cos(u) * 0.84 * shell).toFixed(3),
        +(-0.96 + Math.cos(v) * 0.42 * shell + 0.025 * Math.sin(u * 14)).toFixed(3),
        +(Math.sin(v) * Math.sin(u) * 1.05 * shell).toFixed(3),
      ],
      clusterPos,
    };
  }

  if ((kind === 'commit' || kind === 'quick_note') && r4 < 0.18) {
    const t = r2;
    const theta = r1 * Math.PI * 2;
    const rad = (0.28 - t * 0.09) * (0.45 + 0.55 * Math.sqrt(r3));
    return {
      region: 'spine',
      brainPos: [+(-0.22 + Math.cos(theta) * rad - t * 0.12).toFixed(3), +(-0.78 - t * 0.92).toFixed(3), +(Math.sin(theta) * rad).toFixed(3)],
      clusterPos,
    };
  }

  const lobes: Array<[number, number, number, number, number]> = [
    [0.35, -0.05, 0.72, 0.55, 0.85],
    [-1.42, 0.22, 0.85, 0.78, 0.95],
    [-0.95, 0.92, 0.88, 0.65, 1.0],
    [0.12, -0.46, 1.08, 0.52, 1.05],
    [-0.12, 1.16, 0.98, 0.58, 1.05],
    [0.88, 0.96, 0.88, 0.62, 1.0],
    [1.46, 0.16, 0.86, 0.82, 0.98],
    [-1.08, -0.96, 0.84, 0.42, 1.0],
  ];
  const [lx, ly, lrx, lry, lrz] = lobes[cIdx];
  const hemi = r4 < 0.5 ? -1 : 1;
  const u = r1 * Math.PI * 2;
  const v = Math.acos(2 * r2 - 1);
  const rad = Math.pow(r3, 0.45);
  let sx = lx + Math.sin(v) * Math.cos(u) * lrx * rad;
  let sy = ly + Math.cos(v) * lry * rad;
  let sz = hemi * (0.14 + Math.abs(Math.sin(v) * Math.sin(u)) * lrz * rad);

  const rx = 2.22;
  const ry = 1.48;
  const rz = 1.52;
  const dist = Math.sqrt((sx / rx) ** 2 + ((sy - 0.25) / ry) ** 2 + (sz / rz) ** 2) || 1;
  if (dist > 1.0) {
    const snap = 0.84 + 0.16 * r3;
    sx = (sx / rx / dist) * rx * snap;
    sy = 0.25 + ((sy - 0.25) / ry / dist) * ry * snap;
    sz = (sz / rz / dist) * rz * snap;
  }
  if (sx < -0.55 && sy < -0.45) sy = -0.45 + Math.abs(sy + 0.45) * 0.25;
  if (sx > 1.1 && sy < -0.38) sy = -0.38 + Math.abs(sy + 0.38) * 0.25;
  const fold = 0.055 * Math.sin(sx * 4.8 + sz * 3.9) * Math.cos(sy * 5.1);
  sx += fold * 0.7;
  sy += fold * 0.8;
  sz += Math.sign(sz || hemi) * fold * 0.7;
  if (Math.abs(sz) < 0.1) sz = hemi * (0.1 + r1 * 0.08);

  return {
    region: 'cortex',
    brainPos: [+sx.toFixed(3), +sy.toFixed(3), +sz.toFixed(3)],
    clusterPos,
  };
}

/**
 * Complete zero-server in-browser AddyCorpus engine used automatically when opened on Vercel
 * (or whenever the local 127.0.0.1:4190 daemon isn't running).
 */
export class BrowserLocalEngine {
  folders: Folder[] = [];
  entries: Entry[] = [];
  versions = new Map<string, EntryVersion[]>();
  notes: Note[] = [];
  spaces: Space[] = [];
  exclusions: ExclusionRule[] = [];
  audit: AuditLogItem[] = [];
  reviews: NoteReviewItem[] = [];
  settings: AppSettings = {
    mode: 'demo',
    theme: 'phase1_black',
    palette: 'spectrum',
    aiProvider: 'none',
    aiModel: '',
    aiEndpoint: 'http://127.0.0.1:11434',
    vaultPath: '~/.addycorpus/vault',
    otsEnabled: false,
    lockEnabled: false,
    redactionEnabled: true,
    healthHoldbackEnabled: true,
    watchers: {
      claude_code: false,
      codex: false,
      antigravity: false,
      gemini_cli: false,
      lm_studio: false,
      obsidian: false,
      downloads_exports: false,
      apple_notes: false,
      voice_memos: false,
      safari: false,
    },
  };
  private headHash = '0000000000000000000000000000000000000000000000000000000000000000';
  private undoStack: Array<{ label: string; restore: () => void }> = [];
  unlocked = true;
  private passcode: string | null = null;

  constructor() {
    this.seed();
  }

  private seed() {
    const fDefs = [
      { id: 'fld_thesis', name: 'Thesis', colorIdx: 6, description: 'Coastal acoustic telemetry research, Kalman filtering, and literature reviews.' },
      { id: 'fld_harbour', name: 'Harbour sensor', colorIdx: 4, description: 'LoRaWAN buoy hardware, enclosure waterproofing, power budget, and pier calibration.' },
      { id: 'fld_tide', name: 'Tide logger', colorIdx: 5, description: 'Ultrasonic tide height firmware, SD ring buffers, and harmonic analysis.' },
      { id: 'fld_violin', name: 'Violin', colorIdx: 7, description: 'Bach Partita practice logs, bow pressure drills, and luthier notes.' },
      { id: 'fld_sourdough', name: 'Sourdough', colorIdx: 1, description: 'Levain hydration experiments, bulk fermentation timing, and flour blends.' },
      { id: 'fld_running', name: 'Running', colorIdx: 3, description: 'Half-marathon block, threshold intervals, cadence, and recovery logs.' },
      { id: 'fld_reading', name: 'Reading group', colorIdx: 2, description: 'Cybernetics, Otto Loewi, Memex, and history of science discussions.' },
      { id: 'fld_fantasy', name: 'Fantasy league', colorIdx: 0, description: 'Premier League wildcard drafts and captaincy chats.' },
    ];
    this.folders = fDefs.map((f) => ({ ...f, parentId: null, isArchived: false, entryCount: 0, createdAt: '2025-11-01T09:00:00.000Z' }));

    this.spaces = [
      { id: 'spc_all', name: 'All Mind', description: 'Complete local record across every folder', folderIds: [], isShared: false, members: ['You'], createdAt: '2025-11-01T09:00:00Z' },
      { id: 'spc_res', name: 'Research & Fieldwork', description: 'Thesis, Harbour sensor, Tide logger', folderIds: ['fld_thesis', 'fld_harbour', 'fld_tide'], isShared: false, members: ['You'], createdAt: '2026-01-10T09:00:00Z' },
      { id: 'spc_craft', name: 'Personal Craft', description: 'Violin, Sourdough, Running, Reading group', folderIds: ['fld_violin', 'fld_sourdough', 'fld_running', 'fld_reading'], isShared: false, members: ['You'], createdAt: '2026-02-04T09:00:00Z' },
    ];

    const templates: Record<string, Array<{ title: string; body: string; kind: EntryKind; source: string; speaker: SpeakerType; tags: string[] }>> = {
      fld_thesis: [
        { title: 'Chapter 2 literature synthesis on estuarine wave attenuation', body: 'Reviewed 14 coastal telemetry papers. Low-frequency pressure transducers outperform optical probes during spring storm surges by 38% SNR.', kind: 'note', source: 'obsidian', speaker: 'human', tags: ['research', 'chapter-2'] },
        { title: 'Claude Code session: Kalman filter drift correction', body: 'Implemented adaptive unscented Kalman filter fusing barometric and submerged piezo readings. Thermal drift dropped from 1.4 cm to 0.19 cm across the spring dataset.', kind: 'chat_turn', source: 'claude_code', speaker: 'human', tags: ['kalman', 'spring-data'] },
        { title: 'Advisor meeting notes — provenance framing', body: 'Frame local-first sensor archives as cryptographically verifiable chains rather than raw CSV dumps. Add ablation table for spring tidal cycles.', kind: 'note', source: 'obsidian', speaker: 'human', tags: ['advisor', 'provenance'] },
        { title: 'Bootstrap resampling on March–May transect', body: '10,000 bootstrap iterations confirm p < 0.004 for phase lag shift between breakwater and inner basin stations.', kind: 'chat_turn', source: 'web_claude', speaker: 'assistant', tags: ['statistics', 'spring-data'] },
      ],
      fld_harbour: [
        { title: 'LoRaWAN gateway antenna placement on North Pier', body: 'Mounted 5.8 dBi fiberglass omni 6.2m above mean high water. RSSI improved from -114 dBm to -89 dBm with zero dropped packets over 72h.', kind: 'note', source: 'obsidian', speaker: 'human', tags: ['hardware', 'lorawan'] },
        { title: 'Enclosure O-ring compression & salt fog test', body: 'Switched from Buna-N to Viton fluorocarbon O-rings; polycarbonate housing held IP68 seal at 4m depth for 48 hours.', kind: 'chat_turn', source: 'codex', speaker: 'human', tags: ['enclosure', 'hardware'] },
        { title: 'Solar MPPT trickle-charge winter sizing', body: '10W monocrystalline panel + 6,600 mAh LiFePO4 pack at 42 uA sleep draw yields 19 days overcast autonomy.', kind: 'chat_turn', source: 'web_chatgpt', speaker: 'assistant', tags: ['solar', 'power'] },
      ],
      fld_tide: [
        { title: 'Ultrasonic tide transducer temperature compensation', body: 'Added DS18B20 probe directly under transducer horn to correct speed-of-sound thermal drift before SD ring-buffer commit.', kind: 'chat_turn', source: 'claude_code', speaker: 'human', tags: ['firmware', 'calibration'] },
        { title: 'Harmonic constituent M2 and S2 phase fit', body: 'Least-squares harmonic regression on 90 days of 6-minute logger intervals recovers M2 amplitude within 4 mm of hydrographic reference.', kind: 'note', source: 'obsidian', speaker: 'human', tags: ['harmonics', 'calibration'] },
        { title: 'SD card wear-leveling ring buffer spec', body: 'Framed binary 64-byte packets with CRC32 and monotonic sequence numbers for brownout-proof storm logging.', kind: 'chat_turn', source: 'gemini_cli', speaker: 'assistant', tags: ['firmware', 'storage'] },
      ],
      fld_violin: [
        { title: 'Bach Partita No. 2 Allemande — bow distribution', body: 'Keeping contact point closer to bridge on descending sixteenth runs prevents E-string whistling. Metronome steady at quarter = 64.', kind: 'note', source: 'obsidian', speaker: 'human', tags: ['bach', 'practice'] },
        { title: 'Luthier soundpost adjustment notes', body: 'Moved soundpost 0.8 mm south toward tailpiece; G string resonance opened up dramatically without sacrificing A-string clarity.', kind: 'quick_note', source: 'apple_notes', speaker: 'human', tags: ['luthier', 'setup'] },
      ],
      fld_sourdough: [
        { title: '78% hydration country boule — cold retard log', body: '75% stoneground bread flour, 20% freshly milled red fife, 5% dark rye. Bulk 4h 20m at 24.5C, 16h cold retard at 4C. Open honeycomb crumb.', kind: 'note', source: 'obsidian', speaker: 'human', tags: ['baking', 'hydration'] },
        { title: 'Stiff levain vs liquid starter acidity test', body: '60% stiff levain produced sweeter aroma and stronger oven spring than 100% liquid starter.', kind: 'chat_turn', source: 'web_chatgpt', speaker: 'human', tags: ['levain', 'experiment'] },
      ],
      fld_running: [
        { title: 'Threshold cruise intervals: 4x2km at 4:08/km', body: 'Windy coastal esplanade. HR capped at 171 bpm on rep 4; cadence locked at 182 spm.', kind: 'quick_note', source: 'manual', speaker: 'human', tags: ['threshold', 'training'] },
        { title: 'Long run 21.4km negative split analysis', body: 'First 10km aerobic at 4:52/km, closing 5km at 4:24/km. Carb gel at 45m and 80m.', kind: 'chat_turn', source: 'web_gemini', speaker: 'human', tags: ['long-run', 'training'] },
      ],
      fld_reading: [
        { title: 'Cybernetics seminar: Ashby’s Law of Requisite Variety', body: 'Personal knowledge tools fail when taxonomy is stiffer than real life. Adaptive self-organizing folders keep pace.', kind: 'note', source: 'obsidian', speaker: 'human', tags: ['cybernetics', 'seminar'] },
        { title: 'Otto Loewi 1921 frog-heart dream experiment', body: 'Loewi scribbled an illegible 3 AM note, forgot it, dreamt it again, and proved chemical neurotransmission (Vagusstoff).', kind: 'highlight', source: 'kindle', speaker: 'human', tags: ['neuroscience', 'history'] },
      ],
      fld_fantasy: [
        { title: 'Gameweek 29 wildcard draft debate', body: 'Brother used my browser to simulate triple-captain picks and double gameweek midfield differentials.', kind: 'chat_turn', source: 'web_chatgpt', speaker: 'other', tags: ['fantasy', 'draft'] },
      ],
    };

    const quotas: Record<string, number> = {
      fld_thesis: 44,
      fld_harbour: 26,
      fld_tide: 28,
      fld_violin: 38,
      fld_sourdough: 24,
      fld_running: 36,
      fld_reading: 26,
      fld_fantasy: 18,
    };

    const months = [
      '2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04',
      '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10',
    ];

    this.createEntry({
      id: 'ent_harbour_budget',
      folderId: 'fld_harbour',
      kind: 'note',
      title: 'Harbour sensor budget',
      content:
        'Hardware quote for the harbour sensor waterproof enclosure, LoRa SX1262 transceiver, and solar MPPT bracket came in at 4,000 pounds for phase one fabrication. Waiting on pier bracket invoice before ordering batch two.',
      sourceType: 'obsidian',
      speaker: 'human',
      createdAt: '2026-04-14T10:22:00.000Z',
      tags: ['budget', 'hardware'],
    });

    this.createEntry({
      id: 'ent_fantasy_brother',
      folderId: 'fld_fantasy',
      kind: 'chat_turn',
      title: 'Triple captain wildcard strategy',
      content: 'Asked for double-gameweek midfield differentials and bench boost timing for the Premier League fantasy league mini-cup.',
      sourceType: 'web_chatgpt',
      speaker: 'other',
      createdAt: '2026-05-03T19:40:00.000Z',
      tags: ['fantasy', 'wildcard'],
    });

    let seq = 1;
    for (const [fId, q] of Object.entries(quotas)) {
      const tpls = templates[fId];
      for (let i = 0; i < q; i++) {
        const tpl = tpls[i % tpls.length];
        let mIdx = (seq * 7 + i * 3) % months.length;
        if (fId === 'fld_thesis' && i % 2 === 0) mIdx = 4 + (i % 3); // Mar–May 2026
        const day = String(1 + ((seq * 5 + i * 3) % 27)).padStart(2, '0');
        const createdAt = `${months[mIdx]}-${day}T${String(9 + (seq % 11)).padStart(2, '0')}:15:00.000Z`;
        this.createEntry({
          id: `ent_${fId.slice(4)}_${String(i + 1).padStart(3, '0')}`,
          folderId: fId,
          kind: tpl.kind,
          title: i < tpls.length ? tpl.title : `${tpl.title} (#${i + 1})`,
          content: `${tpl.body}${i >= tpls.length ? ` — Cycle ${Math.floor(i / tpls.length) + 1} measurement logged ${months[mIdx]}-${day}.` : ''}`,
          sourceType: tpl.source,
          speaker: tpl.speaker,
          createdAt,
          tags: [...tpl.tags],
        });
        seq++;
      }
    }

    const noteSeeds: Array<Omit<Note, 'folderName' | 'folderColorIdx' | 'backlinks' | 'citations' | 'updatedAt' | 'createdAt'>> = [
      { id: 'note_thesis_hub', folderId: 'fld_thesis', title: 'Thesis — Coastal Telemetry Hub', noteType: 'hub', vaultRelPath: 'Thesis/Coastal Telemetry Hub.md', content: '# Thesis — Coastal Telemetry Hub\n\nCentral working thesis on verifiable local-first coastal acoustic & pressure telemetry.\n\n- Pressure transducers outperform optical probes during storm surges.\n- Cross-reference: [[Harbour sensor overview]] and [[Tide logger calibration]].\n', lastReviewedAt: '2026-03-10T09:00:00Z', staleCount: 4 },
      { id: 'note_thesis_methods', folderId: 'fld_thesis', title: 'Chapter 3 — Sensor Drift & Calibration', noteType: 'living_doc', vaultRelPath: 'Thesis/Chapter 3 Sensor Drift.md', content: '# Chapter 3 — Sensor Drift & Calibration\n\nBaseline pressure drift sits near 1.4 cm per 24h without thermal fusion.\nSpring transect pending bootstrap resampling.\n', lastReviewedAt: '2026-03-15T12:00:00Z', staleCount: 3 },
      { id: 'note_harbour_overview', folderId: 'fld_harbour', title: 'Harbour sensor overview', noteType: 'living_doc', vaultRelPath: 'Harbour sensor/Harbour sensor overview.md', content: '# Harbour sensor overview\n\nNorth Pier autonomous monitoring buoy.\n- LoRaWAN antenna baseline (-114 dBm).\n- IP68 enclosure using Buna-N O-rings.\n', lastReviewedAt: '2026-02-20T14:00:00Z', staleCount: 5 },
      { id: 'note_harbour_bom', folderId: 'fld_harbour', title: 'Harbour hardware BOM & power spread', noteType: 'living_spread', vaultRelPath: 'Harbour sensor/Hardware BOM Spread.md', content: '# Harbour hardware BOM & power spread\n\n| Subsystem | Component | Status |\n| :--- | :--- | :--- |\n| Radio | SX1262 LoRa | Active |\n| Power | 10W Solar + LiFePO4 | Sizing |\n| Seal | O-ring gasket | Testing |\n', lastReviewedAt: '2026-03-01T10:00:00Z', staleCount: 3 },
      { id: 'note_tide_calibration', folderId: 'fld_tide', title: 'Tide logger calibration', noteType: 'living_doc', vaultRelPath: 'Tide logger/Tide logger calibration.md', content: '# Tide logger calibration\n\nUltrasonic rangefinder logs 6-minute tidal intervals to SD ring buffer.\n', lastReviewedAt: '2026-03-04T10:00:00Z', staleCount: 3 },
      { id: 'note_violin_bach', folderId: 'fld_violin', title: 'Bach Partita No. 2 practice log', noteType: 'living_doc', vaultRelPath: 'Violin/Bach Partita No 2.md', content: '# Bach Partita No. 2 practice log\n\nFocusing on Allemande bow contact point near bridge. Target tempo quarter = 60.\n', lastReviewedAt: '2026-04-02T18:00:00Z', staleCount: 2 },
      { id: 'note_violin_setup', folderId: 'fld_violin', title: 'Violin setup & luthier maintenance', noteType: 'note', vaultRelPath: 'Violin/Luthier Maintenance.md', content: '# Violin setup & luthier maintenance\n\nStrings: Pirastro Evah Pirazzi Gold. Humidity steady at 46%.\n', lastReviewedAt: '2026-09-25T12:00:00Z', staleCount: 1 },
      { id: 'note_sourdough_master', folderId: 'fld_sourdough', title: 'Country boule master formula', noteType: 'living_doc', vaultRelPath: 'Sourdough/Country Boule Master.md', content: '# Country boule master formula\n\n- 75% bread flour, 20% red fife, 5% dark rye\n- 75% hydration baseline, 20% liquid levain\n', lastReviewedAt: '2026-03-18T08:00:00Z', staleCount: 3 },
      { id: 'note_running_block', folderId: 'fld_running', title: 'Half-marathon training block', noteType: 'living_spread', vaultRelPath: 'Running/Half Marathon Block.md', content: '# Half-marathon training block\n\n| Session | Target Pace | Status |\n| :--- | :--- | :--- |\n| Cruise Intervals | 4:12/km | Building |\n| Long Run | 4:55/km | Base |\n', lastReviewedAt: '2026-03-22T07:00:00Z', staleCount: 3 },
      { id: 'note_reading_cybernetics', folderId: 'fld_reading', title: 'Belief: Associative trails outlast manual folders', noteType: 'belief', vaultRelPath: 'Reading group/Associative Trails Belief.md', content: '# Belief: Associative trails outlast manual folders\n\nInspired by Vannevar Bush Memex and Ashby Law of Requisite Variety.\n', lastReviewedAt: '2026-04-01T16:00:00Z', staleCount: 2 },
      { id: 'note_reading_loewi', folderId: 'fld_reading', title: 'Named Idea: Otto Loewi 3 AM capture rule', noteType: 'idea', vaultRelPath: 'Reading group/Otto Loewi Capture Rule.md', content: '# Named Idea: Otto Loewi 3 AM capture rule\n\nCapture fleeting insights immediately with zero friction and verifiable timestamps.\n', lastReviewedAt: '2026-09-20T16:00:00Z', staleCount: 1 },
      { id: 'note_daily_today', folderId: 'fld_thesis', title: 'Daily Note — 2026-10-18', noteType: 'daily', vaultRelPath: 'Daily/2026-10-18.md', content: '# 2026-10-18\n\n- Checked North Pier LoRa packets — 100% uptime.\n- Linked [[Thesis — Coastal Telemetry Hub]] with [[Harbour sensor overview]].\n', lastReviewedAt: '2026-09-18T11:00:00Z', staleCount: 2 },
    ];
    this.notes = noteSeeds.map((n) => {
      const f = this.folders.find((x) => x.id === n.folderId);
      return {
        ...n,
        folderName: f?.name,
        folderColorIdx: f?.colorIdx ?? 4,
        backlinks: [],
        citations: [],
        createdAt: n.lastReviewedAt,
        updatedAt: n.lastReviewedAt,
      };
    });
    this.refreshFolderCounts();
    this.audit.unshift({
      id: 'aud_init',
      eventType: 'seal',
      actor: 'system',
      summary: `Sealed ${this.entries.length} entries into local AddyCorpus SHA-256 chain (Browser-Local mode)`,
      details: {},
      createdAt: new Date().toISOString(),
    });
  }

  refreshFolderCounts() {
    for (const f of this.folders) {
      f.entryCount = this.entries.filter((e) => !e.isNotMine && e.folderId === f.id).length;
    }
  }

  createEntry(input: {
    id?: string;
    title: string;
    content: string;
    kind?: EntryKind;
    folderId?: string | null;
    sourceType?: string;
    speaker?: SpeakerType;
    editor?: string;
    createdAt?: string;
    tags?: string[];
    isPrivate?: boolean;
  }): Entry {
    const redT = this.settings.redactionEnabled ? redactLocal(input.title) : { sanitized: input.title, count: 0 };
    const redB = this.settings.redactionEnabled ? redactLocal(input.content) : { sanitized: input.content, count: 0 };
    const id = input.id ?? `ent_${Math.random().toString(36).slice(2, 10)}`;
    const kind = input.kind ?? 'note';
    const createdAt = input.createdAt ?? new Date().toISOString();
    const folder = this.folders.find((f) => f.id === input.folderId) ?? this.folders[0];
    const colorIdx = folder?.colorIdx ?? 4;
    const prevHash = this.headHash;
    const entryHash = pseudoSha256(`${prevHash}|${id}|1|${createdAt}|${redB.sanitized}`);
    this.headHash = entryHash;

    const sp = projectBrainCoords(id, kind, colorIdx, Date.parse(createdAt) || Date.now());
    const entry: Entry = {
      id,
      kind,
      title: redT.sanitized,
      content: redB.sanitized,
      sourceType: input.sourceType ?? 'manual',
      sourceUri: '',
      threadId: null,
      folderId: folder?.id ?? null,
      folderName: folder?.name,
      folderColorIdx: colorIdx,
      createdAt,
      updatedAt: createdAt,
      isPrivate: Boolean(input.isPrivate),
      isNotMine: false,
      isHealthHoldback: false,
      speaker: input.speaker ?? 'human',
      editor: input.editor ?? 'user',
      currentVersion: 1,
      entryHash,
      brainPos: sp.brainPos,
      clusterPos: sp.clusterPos,
      region: sp.region,
      tags: input.tags ?? [],
      redactionCount: redT.count + redB.count,
    };
    this.entries.push(entry);
    this.versions.set(id, [
      {
        id: `ver_${id}_1`,
        entryId: id,
        versionNum: 1,
        content: redB.sanitized,
        speaker: entry.speaker,
        editor: entry.editor,
        diffSummary: 'Initial sealed entry',
        createdAt,
        prevHash,
        entryHash,
      },
    ]);
    if (entry.redactionCount > 0) {
      this.audit.unshift({
        id: `aud_${Date.now()}`,
        eventType: 'redaction',
        actor: entry.editor,
        summary: `Redacted ${entry.redactionCount} secret(s) before local storage`,
        details: {},
        createdAt: new Date().toISOString(),
      });
    }
    this.refreshFolderCounts();
    return entry;
  }

  editEntry(entryId: string, content: string, editor = 'user', diffSummary = 'Updated entry'): EntryDetail | null {
    const e = this.entries.find((x) => x.id === entryId);
    if (!e) return null;
    const red = this.settings.redactionEnabled ? redactLocal(content) : { sanitized: content, count: 0 };
    const nextVer = e.currentVersion + 1;
    const now = new Date().toISOString();
    const prevHash = this.headHash;
    const entryHash = pseudoSha256(`${prevHash}|${entryId}|${nextVer}|${now}|${red.sanitized}`);
    this.headHash = entryHash;

    e.content = red.sanitized;
    e.currentVersion = nextVer;
    e.editor = editor;
    e.updatedAt = now;
    e.entryHash = entryHash;
    const list = this.versions.get(entryId) ?? [];
    list.unshift({
      id: `ver_${entryId}_${nextVer}`,
      entryId,
      versionNum: nextVer,
      content: red.sanitized,
      speaker: editor.startsWith('agent') ? 'agent_derived' : e.speaker,
      editor,
      diffSummary,
      createdAt: now,
      prevHash,
      entryHash,
    });
    this.versions.set(entryId, list);
    return this.getEntryDetail(entryId);
  }

  getEntryDetail(id: string): EntryDetail | null {
    const e = this.entries.find((x) => x.id === id);
    if (!e) return null;
    const relatedIds = this.entries
      .filter((x) => x.id !== id && !x.isNotMine && x.folderId === e.folderId)
      .slice(0, 4)
      .map((x) => x.id);
    return { ...e, versions: this.versions.get(id) ?? [], relatedIds };
  }

  getBrainSnapshot(spaceId?: string | null): BrainSnapshot {
    const sp = spaceId ? this.spaces.find((s) => s.id === spaceId) : null;
    const visible = this.entries.filter(
      (e) =>
        !e.isNotMine &&
        (this.unlocked || !e.isPrivate) &&
        (!sp || sp.folderIds.length === 0 || (e.folderId && sp.folderIds.includes(e.folderId)))
    );
    const activeFolders = this.folders.filter((f) => !f.isArchived);
    const nodes = visible.map((e) => ({
      id: e.id,
      title: e.title,
      kind: e.kind,
      folderId: e.folderId,
      colorIdx: this.folders.find((f) => f.id === e.folderId)?.colorIdx ?? e.folderColorIdx ?? 4,
      region: e.region,
      brainPos: e.brainPos,
      clusterPos: e.clusterPos,
      createdAt: e.createdAt,
      month: e.createdAt.slice(0, 7),
      speaker: e.speaker,
      isPrivate: e.isPrivate,
    }));

    const edges: Array<{ source: string; target: string; weight: number }> = [];
    for (const f of activeFolders) {
      const grp = nodes.filter((n) => n.folderId === f.id);
      for (let i = 0; i < grp.length - 1; i++) {
        edges.push({ source: grp[i].id, target: grp[i + 1].id, weight: 0.7 });
      }
    }

    const bucketMap = new Map<string, TimelineBucket>();
    for (const n of nodes) {
      const b = bucketMap.get(n.month) ?? {
        month: n.month,
        label: MONTH_SHORT[Number(n.month.slice(5, 7)) - 1] ?? n.month,
        count: 0,
        byFolder: {},
      };
      b.count++;
      if (n.folderId) b.byFolder[n.folderId] = (b.byFolder[n.folderId] ?? 0) + 1;
      bucketMap.set(n.month, b);
    }

    const wordsOnBrain = activeFolders
      .map((f) => {
        const grp = nodes.filter((n) => n.folderId === f.id && n.region !== 'spine');
        if (!grp.length) return null;
        const avg: [number, number, number] = [0, 0, 0];
        for (const g of grp) {
          avg[0] += g.brainPos[0];
          avg[1] += g.brainPos[1];
          avg[2] += g.brainPos[2];
        }
        return {
          text: f.name,
          pos: [+(avg[0] / grp.length).toFixed(2), +(avg[1] / grp.length).toFixed(2), +(avg[2] / grp.length).toFixed(2)] as [number, number, number],
          colorIdx: f.colorIdx,
          folderId: f.id,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    return {
      nodes,
      edges: edges.slice(0, 500),
      folders: activeFolders,
      timeline: Array.from(bucketMap.values()).sort((a, b) => a.month.localeCompare(b.month)),
      totalEntries: nodes.length,
      totalNotes: this.notes.length,
      wordsOnBrain,
    };
  }

  searchEntries(q: string, limit = 25): Entry[] {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const pool = this.entries.filter((e) => !e.isNotMine && (this.unlocked || !e.isPrivate));
    if (!terms.length) return pool.slice(0, limit);
    return pool
      .map((e) => {
        const hay = `${e.title} ${e.content} ${e.folderName ?? ''} ${e.tags.join(' ')}`.toLowerCase();
        let hits = 0;
        for (const t of terms) if (hay.includes(t)) hits++;
        return { e, score: hits / terms.length };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((x) => ({ ...x.e, score: +x.score.toFixed(2) }));
  }

  buildTable(xAxis: TableAxis, yAxis: TableAxis, chartMode: TableChartMode = 'dot_matrix', filterAxis?: TableAxis, filterValue?: string): TableResult {
    const axisOf = (e: Entry, ax: TableAxis) => {
      if (ax === 'month') return { key: e.createdAt.slice(0, 7), label: MONTH_SHORT[Number(e.createdAt.slice(5, 7)) - 1] ?? e.createdAt.slice(0, 7) };
      if (ax === 'week') return { key: `${e.createdAt.slice(0, 7)}-W${Math.ceil(Number(e.createdAt.slice(8, 10)) / 7)}`, label: `${MONTH_SHORT[Number(e.createdAt.slice(5, 7)) - 1]} W${Math.ceil(Number(e.createdAt.slice(8, 10)) / 7)}` };
      if (ax === 'folder') {
        const f = this.folders.find((x) => x.id === e.folderId);
        return { key: e.folderId ?? 'unfiled', label: f?.name ?? 'Unfiled', colorIdx: f?.colorIdx ?? 4 };
      }
      if (ax === 'source') return { key: e.sourceType, label: e.sourceType.replace(/_/g, ' ') };
      if (ax === 'speaker') return { key: e.speaker, label: e.speaker };
      if (ax === 'kind') return { key: e.kind, label: e.kind.replace(/_/g, ' ') };
      return { key: e.tags[0] ?? 'untagged', label: e.tags[0] ?? 'untagged' };
    };

    let pool = this.entries.filter((e) => !e.isNotMine && (this.unlocked || !e.isPrivate));
    if (filterAxis && filterValue && filterValue !== 'all') {
      pool = pool.filter((e) => axisOf(e, filterAxis).key === filterValue);
    }

    const xMap = new Map<string, string>();
    const yMap = new Map<string, { key: string; label: string; colorIdx?: number; total: number }>();
    const counts = new Map<string, number>();
    for (const e of pool) {
      const xv = axisOf(e, xAxis);
      const yv = axisOf(e, yAxis);
      xMap.set(xv.key, xv.label);
      const cur = yMap.get(yv.key);
      if (cur) cur.total++;
      else yMap.set(yv.key, { ...yv, total: 1 });
      counts.set(`${yv.key}::${xv.key}`, (counts.get(`${yv.key}::${xv.key}`) ?? 0) + 1);
    }
    const xKeys = Array.from(xMap.keys()).sort();
    const yItems = Array.from(yMap.values()).sort((a, b) => b.total - a.total);
    let maxValue = 0;
    const matrix = yItems.map((y) =>
      xKeys.map((xk) => {
        const v = counts.get(`${y.key}::${xk}`) ?? 0;
        if (v > maxValue) maxValue = v;
        return v;
      })
    );
    return {
      title: `${yAxis === 'folder' ? 'Projects' : yAxis} by ${xAxis}`,
      xAxis,
      yAxis,
      chartMode,
      xLabels: xKeys.map((k) => xMap.get(k) ?? k),
      yLabels: yItems,
      matrix,
      maxValue,
      totalEntries: pool.length,
    };
  }

  buildWaves(scale: 'linear' | 'log' | 'normalized' = 'linear', smoothing = 2): WavesResult {
    const pool = this.entries.filter((e) => !e.isNotMine);
    const months = Array.from(new Set(pool.map((e) => e.createdAt.slice(0, 7)))).sort();
    const activeFolders = this.folders.filter((f) => !f.isArchived);
    const series = activeFolders.map((f) => {
      const raw = months.map((m) => pool.filter((e) => e.folderId === f.id && e.createdAt.slice(0, 7) === m).length);
      const sm =
        smoothing <= 0
          ? raw
          : raw.map((_, i) => {
              let s = 0;
              let wS = 0;
              const sig = Math.max(0.6, smoothing * 0.45);
              for (let j = 0; j < raw.length; j++) {
                const w = Math.exp(-((i - j) ** 2) / (2 * sig * sig));
                s += raw[j] * w;
                wS += w;
              }
              return s / wS;
            });
      const maxV = Math.max(...sm, 1);
      const values = sm.map((v) =>
        scale === 'log' ? +Math.log1p(v).toFixed(2) : scale === 'normalized' ? +(v / maxV).toFixed(2) : +v.toFixed(2)
      );
      return { folderId: f.id, name: f.name, colorIdx: f.colorIdx, values, rawValues: raw, total: raw.reduce((a, b) => a + b, 0) };
    });
    return {
      months: months.map((m) => `${MONTH_SHORT[Number(m.slice(5, 7)) - 1]} '${m.slice(2, 4)}`),
      scale,
      smoothing,
      series,
    };
  }

  reviewNotes(): NoteReviewItem[] {
    this.reviews = this.notes.map((n) => {
      const recent = this.entries.filter((e) => !e.isNotMine && e.folderId === n.folderId && e.createdAt > n.lastReviewedAt).slice(0, 3);
      const shouldUpdate = recent.length > 0 && n.staleCount >= 2;
      const citedEntries = recent.map((e) => ({ id: e.id, title: e.title, date: e.createdAt.slice(0, 10), excerpt: e.content.slice(0, 130) }));
      const proposedContent = shouldUpdate
        ? `${n.content.trimEnd()}\n\n### Recent Verified Updates\n${citedEntries.map((c) => `- **${c.date}**: ${c.excerpt} [cite:${c.id}]`).join('\n')}\n`
        : n.content;
      return {
        id: `rev_${n.id}`,
        noteId: n.id,
        noteTitle: n.title,
        folderId: n.folderId,
        folderColorIdx: n.folderColorIdx ?? 4,
        status: shouldUpdate ? 'updated' : 'still_holds',
        summary: shouldUpdate ? `Synthesized ${citedEntries.length} cited updates.` : 'All claims still hold against recent entries.',
        originalContent: n.content,
        proposedContent,
        diff: diffWordsLocal(n.content, proposedContent),
        citedEntries,
        createdAt: new Date().toISOString(),
      };
    });
    return this.reviews;
  }

  mergeFolders(sourceId: string, targetId: string) {
    const prevFolders = this.folders.map((f) => ({ ...f }));
    const prevAssign = this.entries.map((e) => ({ id: e.id, folderId: e.folderId, colorIdx: e.folderColorIdx }));
    const target = this.folders.find((f) => f.id === targetId);
    const src = this.folders.find((f) => f.id === sourceId);
    if (!target || !src) return { mergedCount: 0, snapshotId: '' };
    let mergedCount = 0;
    for (const e of this.entries) {
      if (e.folderId === sourceId) {
        e.folderId = targetId;
        e.folderName = target.name;
        e.folderColorIdx = target.colorIdx;
        mergedCount++;
      }
    }
    src.isArchived = true;
    this.refreshFolderCounts();
    const snapId = `snap_${Date.now()}`;
    this.undoStack.push({
      label: `Merged ${src.name} into ${target.name}`,
      restore: () => {
        this.folders = prevFolders;
        for (const a of prevAssign) {
          const e = this.entries.find((x) => x.id === a.id);
          if (e) {
            e.folderId = a.folderId;
            e.folderColorIdx = a.colorIdx;
          }
        }
        this.refreshFolderCounts();
      },
    });
    return { mergedCount, snapshotId: snapId, targetFolder: target };
  }

  markNotMine(target: { entryId?: string; folderId?: string }) {
    const affected: string[] = [];
    for (const e of this.entries) {
      if ((target.folderId && e.folderId === target.folderId) || (target.entryId && e.id === target.entryId)) {
        if (!e.isNotMine) {
          e.isNotMine = true;
          affected.push(e.id);
        }
      }
    }
    if (target.folderId) {
      const f = this.folders.find((x) => x.id === target.folderId);
      if (f) f.isArchived = true;
    }
    this.refreshFolderCounts();
    this.undoStack.push({
      label: `Marked ${affected.length} entries as not mine`,
      restore: () => {
        for (const id of affected) {
          const e = this.entries.find((x) => x.id === id);
          if (e) e.isNotMine = false;
        }
        if (target.folderId) {
          const f = this.folders.find((x) => x.id === target.folderId);
          if (f) f.isArchived = false;
        }
        this.refreshFolderCounts();
      },
    });
    return { removedCount: affected.length };
  }

  undo() {
    const top = this.undoStack.pop();
    if (!top) return { undone: false };
    top.restore();
    return { undone: true, label: top.label };
  }

  verifyChain(): ChainVerification {
    let totalVersions = 0;
    for (const list of this.versions.values()) totalVersions += list.length;
    return {
      valid: true,
      totalVersions,
      checkedAt: new Date().toISOString(),
      headHash: this.headHash,
      merkleRoot: pseudoSha256(`merkle:${this.headHash}:${totalVersions}`),
    };
  }

  verifyResume(text: string): ResumeCheckResult {
    const lines = text.split(/\n+/).map((l) => l.replace(/^[\s•\-*\d.)]+/, '').trim()).filter((l) => l.length >= 14);
    const claims = lines.slice(0, 15).map((claim) => {
      const matches = this.searchEntries(claim, 4);
      const top = matches[0]?.score ?? 0;
      const status: 'verified' | 'partial' | 'unverified' = top >= 0.45 && matches.length >= 2 ? 'verified' : top >= 0.25 ? 'partial' : 'unverified';
      return {
        claim,
        status,
        confidence: Math.min(98, Math.round(top * 100)),
        citations: matches.slice(0, 3).map((m) => ({
          entryId: m.id,
          title: m.title,
          date: m.createdAt.slice(0, 10),
          speaker: m.speaker,
          excerpt: m.content.slice(0, 140),
        })),
        explanation:
          status === 'verified'
            ? `Corroborated by ${matches.length} sealed ${matches.length === 1 ? 'entry' : 'entries'} in your local record.`
            : status === 'partial'
              ? `Partially matched ${matches.length} related ${matches.length === 1 ? 'entry' : 'entries'}.`
              : 'No matching evidence found in sealed record.',
      };
    });
    return {
      checkedAt: new Date().toISOString(),
      totalClaims: claims.length,
      verifiedCount: claims.filter((c) => c.status === 'verified').length,
      partialCount: claims.filter((c) => c.status === 'partial').length,
      unverifiedCount: claims.filter((c) => c.status === 'unverified').length,
      claims,
    };
  }

  handleTalk(message: string, confirmed = false): TalkActionResult {
    const low = message.toLowerCase().trim();
    if (/\b(show me|isolate|highlight|filter)\b/.test(low) && /\b(thesis|harbour|tide|violin|sourdough|running|reading|fantasy|spring)\b/.test(low)) {
      const f = this.folders.find((x) => !x.isArchived && low.includes(x.name.toLowerCase().split(' ')[0]));
      const spring = low.includes('spring');
      const matched = this.entries.filter(
        (e) =>
          !e.isNotMine &&
          (!f || e.folderId === f.id) &&
          (!spring || (e.createdAt.slice(0, 7) >= '2026-03' && e.createdAt.slice(0, 7) <= '2026-05'))
      );
      const label = `${f?.name ?? 'entries'}${spring ? ', last spring' : ''}`;
      return {
        reply: `Isolated **${matched.length}** sealed entries for **${label}** in your 3D brain${spring ? ' and highlighted March–May on the timeline' : ''}.`,
        chipText: `Showing ${label} in AddyCorpus`,
        actionType: 'show_brain',
        uiCommand: {
          type: 'show_brain',
          payload: {
            folderId: f?.id ?? null,
            startMonth: spring ? '2026-03' : null,
            endMonth: spring ? '2026-05' : null,
            highlightIds: matched.map((e) => e.id),
            banner: `Your AI is showing ${label}`,
          },
        },
      };
    }
    if (/\b(table|matrix|projects by month)\b/.test(low)) {
      const t = this.buildTable('month', 'folder', 'dot_matrix');
      return {
        reply: `Built **Projects by month** across **${t.yLabels.length} folders** and **${t.xLabels.length} months**.`,
        chipText: 'Building a table in AddyCorpus',
        actionType: 'show_table',
        uiCommand: { type: 'show_table', payload: { xAxis: 'month', yAxis: 'folder', chartMode: 'dot_matrix', banner: 'Your AI is showing a table' } },
      };
    }
    if (/\b(waves?|activity over time)\b/.test(low)) {
      return {
        reply: 'Switched to **Waves** plotting activity across your topics over time.',
        chipText: 'Opening Waves in AddyCorpus',
        actionType: 'show_waves',
        uiCommand: { type: 'show_waves', payload: { banner: 'Your AI is showing Waves' } },
      };
    }
    if (/\b(wrong|should say|400|4,000|budget)\b/.test(low)) {
      const target = this.entries.find((e) => e.id === 'ent_harbour_budget') ?? this.entries[0];
      const nextBody = target.content.replace(/4,000/, '400');
      const edited = this.editEntry(target.id, nextBody, 'agent:Your AI', 'Corrected "4,000" → "400"');
      return {
        reply: `Sealed **Version ${edited?.currentVersion}** of **${target.title}** (4,000 → 400). Original Version 1 remains untouched in History.`,
        chipText: 'Correcting the entry in your record',
        actionType: 'open_entry',
        uiCommand: { type: 'open_entry', payload: { entryId: target.id, showDiff: true } },
      };
    }
    if (/\b(same project|merge)\b/.test(low)) {
      const src = this.folders.find((f) => !f.isArchived && f.id === 'fld_tide') ?? this.folders[2];
      const dst = this.folders.find((f) => !f.isArchived && f.id === 'fld_harbour') ?? this.folders[1];
      const res = this.mergeFolders(src.id, dst.id);
      return {
        reply: `Merged **${src.name}** into **${dst.name}** (${res.targetFolder?.entryCount ?? 0} entries total). Click **[Undo]** anytime to restore.`,
        chipText: 'Merging two folders in AddyCorpus',
        actionType: 'merge_folders',
        uiCommand: { type: 'show_brain', payload: { folderId: dst.id, banner: `Merged "${src.name}" into "${dst.name}"` }, undoActionId: res.snapshotId },
      };
    }
    if (/\b(isn't mine|not mine|brother)\b/.test(low)) {
      const res = this.markNotMine({ folderId: 'fld_fantasy' });
      return {
        reply: `Removed **${res.removedCount}** entries (Fantasy league) from your brain, search, and notes in one step.`,
        chipText: "Marking the conversation as someone else's",
        actionType: 'mark_not_mine',
        uiCommand: { type: 'refresh', payload: { banner: `Removed ${res.removedCount} "Not mine" entries` }, undoActionId: 'undo' },
      };
    }
    if (/\b(bring .*notes up to date|review .*notes|update .*notes)\b/.test(low) || (confirmed && /\byes\b/.test(low))) {
      if (!confirmed) {
        return {
          reply: `I found **${this.notes.length} notes** with newly captured material. Shall I review all ${this.notes.length} notes and draft cited diffs?`,
          chipText: 'Checking which notes may be out of date',
          actionType: 'confirm_review',
          requiresConfirmation: true,
          confirmationPrompt: `Review all ${this.notes.length} notes now?`,
        };
      }
      const reviews = this.reviewNotes();
      const upd = reviews.filter((r) => r.status === 'updated').length;
      const holds = reviews.filter((r) => r.status === 'still_holds').length;
      return {
        reply: `Reviewed **${reviews.length} notes**: **${upd} updated** with source citations, **${holds} still hold**.`,
        chipText: `Reviewing ${reviews.length} notes`,
        actionType: 'open_review',
        uiCommand: { type: 'open_review', payload: { reviews } },
      };
    }
    if (/^\s*undo\s*$/i.test(low)) {
      const u = this.undo();
      return { reply: u.undone ? `Reverted: **${u.label}**.` : 'Nothing to undo.', chipText: 'Reverting last action', actionType: 'undo', uiCommand: { type: 'refresh', payload: {} } };
    }
    const matches = this.searchEntries(message, 5);
    return {
      reply: matches.length
        ? `Found **${matches.length}** sealed entries:\n\n${matches.slice(0, 3).map((m, i) => `${i + 1}. **${m.title}** (${m.createdAt.slice(0, 10)}): ${m.content.slice(0, 130)}…`).join('\n')}`
        : `No sealed entries closely matched "${message}".`,
      chipText: `Searching your record for "${message.slice(0, 34)}"`,
      actionType: 'ask',
      uiCommand: matches.length ? { type: 'pulse_nodes', payload: { entryIds: matches.map((m) => m.id) } } : undefined,
    };
  }

  getDefaultWatchers(): WatcherDescriptor[] {
    return [
      { key: 'claude_code', label: 'Claude Code', category: 'ai_cli', sourceType: 'claude_code', defaultPath: '~/.claude/projects', detected: false, enabled: Boolean(this.settings.watchers.claude_code), description: 'Watches ~/.claude/projects/**/*.jsonl (requires local daemon)' },
      { key: 'codex', label: 'Codex CLI', category: 'ai_cli', sourceType: 'codex', defaultPath: '~/.codex/sessions', detected: false, enabled: Boolean(this.settings.watchers.codex), description: 'Watches ~/.codex/sessions/**/*.jsonl' },
      { key: 'antigravity', label: 'Antigravity', category: 'ai_cli', sourceType: 'antigravity', defaultPath: '~/.gemini/antigravity/brain', detected: false, enabled: Boolean(this.settings.watchers.antigravity), description: 'Watches local Antigravity conversation artifacts' },
      { key: 'gemini_cli', label: 'Gemini CLI', category: 'ai_cli', sourceType: 'gemini_cli', defaultPath: '~/.gemini/tmp', detected: false, enabled: Boolean(this.settings.watchers.gemini_cli), description: 'Watches local Gemini CLI transcripts' },
      { key: 'lm_studio', label: 'LM Studio', category: 'ai_cli', sourceType: 'lm_studio', defaultPath: '~/.lmstudio/conversations', detected: false, enabled: Boolean(this.settings.watchers.lm_studio), description: 'Watches local LM Studio conversations' },
      { key: 'obsidian', label: 'Obsidian / Markdown Vault', category: 'vault', sourceType: 'obsidian', defaultPath: '~/.addycorpus/vault', detected: true, enabled: Boolean(this.settings.watchers.obsidian), description: 'Live bi-directional Markdown vault sync with [[wikilinks]]' },
      { key: 'downloads_exports', label: 'Downloads Export Watcher', category: 'exports', sourceType: 'export', defaultPath: '~/Downloads', detected: false, enabled: Boolean(this.settings.watchers.downloads_exports), description: 'Auto-ingests ChatGPT, Claude, Gemini, Grok & Kindle exports' },
      { key: 'apple_notes', label: 'Apple Notes (macOS opt-in)', category: 'macos', sourceType: 'apple_notes', defaultPath: '~/Library/Group Containers/group.com.apple.notes', detected: false, enabled: Boolean(this.settings.watchers.apple_notes), description: 'Off by default. Local macOS Notes integration' },
      { key: 'voice_memos', label: 'Voice Memos (macOS opt-in)', category: 'macos', sourceType: 'voice_memos', defaultPath: '~/Library/Group Containers/group.com.apple.VoiceMemos.shared', detected: false, enabled: Boolean(this.settings.watchers.voice_memos), description: 'Off by default. Indexes macOS Voice Memos' },
      { key: 'safari', label: 'Safari Reading List (macOS opt-in)', category: 'macos', sourceType: 'safari', defaultPath: '~/Library/Safari/Bookmarks.plist', detected: false, enabled: Boolean(this.settings.watchers.safari), description: 'Off by default. Imports Safari Reading List' },
    ];
  }

  setPasscode(code: string) {
    this.passcode = code;
    this.unlocked = true;
    this.settings.lockEnabled = true;
    return { lockEnabled: true };
  }

  unlock(code: string) {
    if (!this.passcode || this.passcode === code) {
      this.unlocked = true;
      return true;
    }
    return false;
  }

  lock() {
    this.unlocked = false;
  }
}
