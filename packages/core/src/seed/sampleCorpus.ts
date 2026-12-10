import type { EntryKind, NoteType, SourceType, SpeakerType } from '../types.js';

export interface SeedFolder {
  id: string;
  name: string;
  colorIdx: number;
  description: string;
}

export interface SeedEntry {
  id: string;
  folderId: string;
  kind: EntryKind;
  title: string;
  content: string;
  sourceType: SourceType;
  speaker: SpeakerType;
  createdAt: string;
  threadId?: string;
  tags: string[];
  isPrivate?: boolean;
}

export interface SeedNote {
  id: string;
  folderId: string;
  title: string;
  noteType: NoteType;
  vaultRelPath: string;
  content: string;
  lastReviewedAt: string;
  staleCount: number;
}

export const SAMPLE_FOLDERS: SeedFolder[] = [
  { id: 'fld_thesis', name: 'Thesis', colorIdx: 6, description: 'Graduate research on coastal acoustic telemetry, memory systems, and literature reviews.' },
  { id: 'fld_harbour', name: 'Harbour sensor', colorIdx: 4, description: 'LoRaWAN buoy hardware, enclosure waterproofing, power budget, and pier calibration.' },
  { id: 'fld_tide', name: 'Tide logger', colorIdx: 5, description: 'Ultrasonic tide height logging firmware, SD ring buffers, and harmonic analysis.' },
  { id: 'fld_violin', name: 'Violin', colorIdx: 7, description: 'Bach Partita practice logs, bow pressure drills, luthier notes, and intonation studies.' },
  { id: 'fld_sourdough', name: 'Sourdough', colorIdx: 1, description: 'Levain hydration experiments, bulk fermentation timing, and high-extraction flour tests.' },
  { id: 'fld_running', name: 'Running', colorIdx: 3, description: 'Half-marathon block, threshold intervals, cadence notes, and recovery logs.' },
  { id: 'fld_reading', name: 'Reading group', colorIdx: 2, description: 'Weekly seminar discussions on cybernetics, history of science, and philosophy of mind.' },
  { id: 'fld_fantasy', name: 'Fantasy league', colorIdx: 0, description: 'Premier League draft picks, fixture congestion debates, and captaincy chats.' },
];

const TOPIC_TEMPLATES: Record<
  string,
  Array<{
    title: string;
    body: string;
    kind: EntryKind;
    source: SourceType;
    speaker: SpeakerType;
    tags: string[];
  }>
> = {
  fld_thesis: [
    {
      title: 'Chapter 2 literature synthesis on estuarine wave attenuation',
      body: 'Reviewed 14 coastal telemetry papers from 2019–2026. Key finding: low-frequency pressure transducers outperform optical turbidity probes during spring storm surges by 38% signal-to-noise ratio.',
      kind: 'note',
      source: 'obsidian',
      speaker: 'human',
      tags: ['research', 'chapter-2', 'telemetry'],
    },
    {
      title: 'Claude Code session: Kalman filter drift correction',
      body: 'Implemented an adaptive unscented Kalman filter in Python to fuse barometric pressure with submerged piezo readings. Reduced 24-hour thermal drift from 1.4 cm to 0.19 cm across the spring dataset.',
      kind: 'chat_turn',
      source: 'claude_code',
      speaker: 'human',
      tags: ['kalman', 'python', 'spring-data'],
    },
    {
      title: 'Advisor meeting notes — committee framing',
      body: 'Prof. Henderson suggested tightening the central claim: frame local-first sensor archives as verifiable provenance chains rather than raw CSV dumps. Include an explicit ablation table for spring tidal cycles.',
      kind: 'note',
      source: 'obsidian',
      speaker: 'human',
      tags: ['advisor', 'framing', 'provenance'],
    },
    {
      title: 'Statistical power check on March–May transect',
      body: 'Bootstrap resampling (10,000 iterations) confirms p < 0.004 for the phase lag shift between outer breakwater and inner basin stations during spring neap transitions.',
      kind: 'chat_turn',
      source: 'web_claude',
      speaker: 'assistant',
      tags: ['statistics', 'spring-data', 'analysis'],
    },
    {
      title: 'Thesis bibliography & Zotero sync checkpoint',
      body: 'Exported 68 annotated references covering Otto Loewi, cybernetic feedback loops, and autonomous marine buoys. Cross-linked with [[Harbour sensor overview]].',
      kind: 'highlight',
      source: 'zotero',
      speaker: 'human',
      tags: ['bibliography', 'research'],
    },
  ],
  fld_harbour: [
    {
      title: 'LoRaWAN gateway antenna placement on North Pier',
      body: 'Mounted the 5.8 dBi fiberglass omni antenna 6.2 meters above mean high water. RSSI improved from -114 dBm to -89 dBm with zero dropped packets over 72 hours.',
      kind: 'note',
      source: 'obsidian',
      speaker: 'human',
      tags: ['hardware', 'lorawan', 'field-test'],
    },
    {
      title: 'Enclosure O-ring compression & salt fog test',
      body: 'Switched from Buna-N to Viton fluorocarbon O-rings after mild hairline cracking in the saline chamber test. Polycarbonate housing held IP68 seal at 4m depth for 48 hours.',
      kind: 'chat_turn',
      source: 'codex',
      speaker: 'human',
      tags: ['enclosure', 'waterproofing', 'hardware'],
    },
    {
      title: 'Solar MPPT trickle-charge winter sizing',
      body: 'With a 10W monocrystalline panel and 6,600 mAh LiFePO4 pack, deep-sleep draw of 42 uA yields 19 days of autonomy even under consecutive overcast coastal weeks.',
      kind: 'chat_turn',
      source: 'web_chatgpt',
      speaker: 'assistant',
      tags: ['power', 'solar', 'hardware'],
    },
    {
      title: 'PCB rev 2.3 schematic review',
      body: 'Added TVS diode array on the RS-485 bus and isolated ground plane under the LoRa SX1262 module. BOM cost dropped by 18% using consolidated LDO regulators.',
      kind: 'commit',
      source: 'git',
      speaker: 'human',
      tags: ['pcb', 'hardware', 'bom'],
    },
  ],
  fld_tide: [
    {
      title: 'Ultrasonic tide transducer temperature compensation',
      body: 'Speed of sound shifts roughly 0.6 m/s per degree Celsius; added a DS18B20 probe directly under the transducer horn to apply real-time thermal compensation before SD ring-buffer commit.',
      kind: 'chat_turn',
      source: 'claude_code',
      speaker: 'human',
      tags: ['firmware', 'ultrasonic', 'calibration'],
    },
    {
      title: 'Harmonic constituent M2 and S2 phase fit',
      body: 'Least-squares harmonic regression on 90 days of 6-minute logger intervals recovers M2 amplitude within 4 mm of the national hydrographic reference gauge.',
      kind: 'note',
      source: 'obsidian',
      speaker: 'human',
      tags: ['harmonics', 'calibration', 'analysis'],
    },
    {
      title: 'SD card wear-leveling ring buffer spec',
      body: 'Framed binary 64-byte packets with CRC32 and monotonic sequence numbers so power brownouts during storm gusts never corrupt the active logging sector.',
      kind: 'chat_turn',
      source: 'gemini_cli',
      speaker: 'assistant',
      tags: ['firmware', 'storage'],
    },
  ],
  fld_violin: [
    {
      title: 'Bach Partita No. 2 Allemande — bow distribution',
      body: 'Keeping contact point closer to the bridge on the descending sixteenth runs prevents whistling on the E string. Metronome steady at quarter = 64 with relaxed right thumb.',
      kind: 'note',
      source: 'obsidian',
      speaker: 'human',
      tags: ['bach', 'technique', 'practice'],
    },
    {
      title: 'Luthier soundpost adjustment notes',
      body: 'Moved soundpost 0.8 mm south toward tailpiece; G string resonance opened up dramatically without sacrificing upper-register clarity on the A string.',
      kind: 'quick_note',
      source: 'apple_notes',
      speaker: 'human',
      tags: ['luthier', 'setup'],
    },
    {
      title: 'Intonation study: resonant double stops in D minor',
      body: 'Practiced drone-backed thirds and sixths for 25 minutes. Listening for difference tones locked in the F-sharp/A shift cleanly.',
      kind: 'chat_turn',
      source: 'web_claude',
      speaker: 'human',
      tags: ['intonation', 'practice'],
    },
  ],
  fld_sourdough: [
    {
      title: '78% hydration country boule — cold retard log',
      body: 'Used 75% stoneground bread flour, 20% freshly milled red fife, 5% dark rye. Bulk fermented 4h 20m at 24.5C until 45% rise, then 16h at 4C. Open honeycomb crumb and blistered crust.',
      kind: 'note',
      source: 'obsidian',
      speaker: 'human',
      tags: ['baking', 'hydration', 'fermentation'],
    },
    {
      title: 'Stiff levain vs liquid starter acidity test',
      body: '60% hydration stiff levain produced noticeably sweeter aroma and stronger oven spring compared to 100% liquid starter fed on the same 1:4:4 schedule.',
      kind: 'chat_turn',
      source: 'web_chatgpt',
      speaker: 'human',
      tags: ['levain', 'experiment'],
    },
    {
      title: 'Dutch oven steam injection timing',
      body: 'Preheated cast iron at 255C for 45 min, dropped to 230C lid-on for 20 min with one ice cube under parchment, then 22 min uncovered for deep mahogany caramelization.',
      kind: 'quick_note',
      source: 'manual',
      speaker: 'human',
      tags: ['baking', 'crust'],
    },
  ],
  fld_running: [
    {
      title: 'Threshold cruise intervals: 4x2km at 4:08/km',
      body: 'Windy coastal path along the esplanade. Heart rate capped at 171 bpm on rep 4; cadence stayed locked at 182 spm with minimal late-rep form breakdown.',
      kind: 'quick_note',
      source: 'manual',
      speaker: 'human',
      tags: ['threshold', 'training', 'intervals'],
    },
    {
      title: 'Long run 21.4km negative split analysis',
      body: 'First 10km easy aerobic at 4:52/km, closing 5km at 4:24/km. Carb gel at 45 min and 80 min prevented late-stage glycogen dip.',
      kind: 'chat_turn',
      source: 'web_gemini',
      speaker: 'human',
      tags: ['long-run', 'nutrition', 'training'],
    },
    {
      title: 'Shoe rotation mileage & calf strength routine',
      body: 'Retired daily trainers at 680 km. Eccentric heel drops 3x15 three times weekly cleared up mild soleus tightness before taper week.',
      kind: 'note',
      source: 'obsidian',
      speaker: 'human',
      tags: ['recovery', 'gear'],
    },
  ],
  fld_reading: [
    {
      title: 'Cybernetics seminar: Ashby’s Law of Requisite Variety',
      body: 'Group debated how personal knowledge tools fail when their taxonomy is stiffer than the variety of real life. Only a system that adapts folders automatically keeps pace.',
      kind: 'note',
      source: 'obsidian',
      speaker: 'human',
      tags: ['cybernetics', 'seminar', 'books'],
    },
    {
      title: 'Otto Loewi 1921 frog-heart dream experiment',
      body: 'Discussed how Loewi scribbled an illegible note at 3 AM, forgot it, dreamt it again the next night, and went straight to the lab to prove chemical neurotransmission (Vagusstoff).',
      kind: 'highlight',
      source: 'kindle',
      speaker: 'human',
      tags: ['neuroscience', 'history', 'seminar'],
    },
    {
      title: 'Vannevar Bush Memex vs modern local-first graphs',
      body: 'Associative trails beat rigid tree folders because human recall works by neighborhood, time, and context rather than single canonical drawers.',
      kind: 'chat_turn',
      source: 'web_claude',
      speaker: 'assistant',
      tags: ['memex', 'knowledge-graphs', 'books'],
    },
  ],
  fld_fantasy: [
    {
      title: 'Gameweek 29 wildcard draft debate',
      body: 'Brother logged in on my browser to run triple-captain simulations and compare midfield expected-goal deltas across double gameweek fixtures.',
      kind: 'chat_turn',
      source: 'web_chatgpt',
      speaker: 'other',
      tags: ['fantasy', 'draft', 'fixtures'],
    },
    {
      title: 'Fixture congestion transfer shortlist',
      body: 'Comparing differential fullbacks with high crossing volume against nailed central midfielders before Friday deadline.',
      kind: 'chat_turn',
      source: 'web_grok',
      speaker: 'other',
      tags: ['fantasy', 'transfers'],
    },
  ],
};

// Target distribution across 240 realistic entries spanning Nov 2025 -> Oct 2026
const FOLDER_QUOTAS: Record<string, number> = {
  fld_thesis: 44,
  fld_harbour: 26,
  fld_tide: 28,
  fld_violin: 38,
  fld_sourdough: 24,
  fld_running: 36,
  fld_reading: 26,
  fld_fantasy: 18,
};

const MONTHS_2025_2026 = [
  { y: 2025, m: 11 },
  { y: 2025, m: 12 },
  { y: 2026, m: 1 },
  { y: 2026, m: 2 },
  { y: 2026, m: 3 },
  { y: 2026, m: 4 },
  { y: 2026, m: 5 },
  { y: 2026, m: 6 },
  { y: 2026, m: 7 },
  { y: 2026, m: 8 },
  { y: 2026, m: 9 },
  { y: 2026, m: 10 },
];

function deterministicRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function generateSampleEntries(): SeedEntry[] {
  const entries: SeedEntry[] = [];

  // Hero tutorial entry: Harbour sensor budget (exact MindCorpus Stage 3 correction flow!)
  entries.push({
    id: 'ent_harbour_budget',
    folderId: 'fld_harbour',
    kind: 'note',
    title: 'Harbour sensor budget',
    content:
      'Hardware quote for the harbour sensor waterproof enclosure, LoRa SX1262 transceiver, and solar MPPT bracket came in at 4,000 pounds for phase one fabrication. Waiting on pier bracket invoice before ordering batch two.',
    sourceType: 'obsidian',
    speaker: 'human',
    createdAt: '2026-04-14T10:22:00.000Z',
    tags: ['budget', 'hardware', 'harbour-sensor'],
  });

  // Hero tutorial entry: Fantasy league (brother used account -> Stage 5 "Not mine")
  entries.push({
    id: 'ent_fantasy_brother',
    folderId: 'fld_fantasy',
    kind: 'chat_turn',
    title: 'Triple captain wildcard strategy',
    content:
      'Asked for a full breakdown of double-gameweek midfielders and bench boost timing for the Premier League fantasy league mini-cup.',
    sourceType: 'web_chatgpt',
    speaker: 'other',
    createdAt: '2026-05-03T19:40:00.000Z',
    threadId: 'thr_fantasy_01',
    tags: ['fantasy', 'wildcard'],
  });

  let seq = 1;
  for (const [folderId, quota] of Object.entries(FOLDER_QUOTAS)) {
    const templates = TOPIC_TEMPLATES[folderId] ?? [];
    for (let i = 0; i < quota; i++) {
      const tpl = templates[i % templates.length];
      const r1 = deterministicRand(seq * 17 + i * 31);
      const r2 = deterministicRand(seq * 23 + i * 47);

      // Weight Thesis heavily in Spring (Mar-May 2026) so Stage 1 "thesis from last spring" lights up richly!
      let mIdx = Math.floor(r1 * MONTHS_2025_2026.length);
      if (folderId === 'fld_thesis' && i % 2 === 0) {
        mIdx = 4 + (i % 3); // Mar, Apr, May 2026
      }
      const { y, m } = MONTHS_2025_2026[mIdx];
      const day = Math.max(1, Math.min(28, Math.floor(r2 * 27) + 1));
      const hour = 8 + (seq % 13);
      const min = (seq * 7) % 60;
      const iso = `${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}:00.000Z`;

      const cycleNote =
        i >= templates.length
          ? ` — Cycle ${Math.floor(i / templates.length) + 1} follow-up measurement and field reflection logged on ${y}-${String(m).padStart(2, '0')}-${String(day).padStart(2, '0')}.`
          : '';

      entries.push({
        id: `ent_${folderId.slice(4)}_${String(i + 1).padStart(3, '0')}`,
        folderId,
        kind: tpl.kind,
        title: i < templates.length ? tpl.title : `${tpl.title} (#${i + 1})`,
        content: `${tpl.body}${cycleNote}`,
        sourceType: tpl.source,
        speaker: tpl.speaker,
        createdAt: iso,
        threadId: tpl.kind === 'chat_turn' ? `thr_${folderId}_${Math.floor(i / 3)}` : undefined,
        tags: [...tpl.tags],
      });
      seq++;
    }
  }

  // Sort chronologically so hash-chain mirrors real chronological capture order
  entries.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return entries;
}

export function generateSampleNotes(): SeedNote[] {
  return [
    {
      id: 'note_thesis_hub',
      folderId: 'fld_thesis',
      title: 'Thesis — Coastal Telemetry Hub',
      noteType: 'hub',
      vaultRelPath: 'Thesis/Coastal Telemetry Hub.md',
      content: `# Thesis — Coastal Telemetry Hub\n\nCentral working thesis on verifiable local-first coastal acoustic & pressure telemetry.\n\n## Key Findings\n- Low-frequency pressure transducers outperform optical probes during storm surges.\n- Adaptive unscented Kalman filter cut thermal drift significantly.\n- Cross-reference: [[Harbour sensor overview]] and [[Tide logger calibration]].\n`,
      lastReviewedAt: '2026-03-10T09:00:00.000Z',
      staleCount: 4,
    },
    {
      id: 'note_thesis_methods',
      folderId: 'fld_thesis',
      title: 'Chapter 3 — Sensor Drift & Calibration',
      noteType: 'living_doc',
      vaultRelPath: 'Thesis/Chapter 3 Sensor Drift.md',
      content: `# Chapter 3 — Sensor Drift & Calibration\n\nBaseline pressure drift sits near 1.4 cm per 24h without thermal fusion.\nSpring dataset transect pending final statistical resampling.\n`,
      lastReviewedAt: '2026-03-15T12:00:00.000Z',
      staleCount: 3,
    },
    {
      id: 'note_harbour_overview',
      folderId: 'fld_harbour',
      title: 'Harbour sensor overview',
      noteType: 'living_doc',
      vaultRelPath: 'Harbour sensor/Harbour sensor overview.md',
      content: `# Harbour sensor overview\n\nField deployment for North Pier autonomous environmental monitoring.\n\n- Radio link: LoRaWAN gateway testing initial antenna position (-114 dBm baseline).\n- Housing: Polycarbonate IP68 enclosure with Buna-N O-rings.\n- Power: Solar trickle charge sizing in progress.\n`,
      lastReviewedAt: '2026-02-20T14:00:00.000Z',
      staleCount: 5,
    },
    {
      id: 'note_harbour_bom',
      folderId: 'fld_harbour',
      title: 'Harbour hardware BOM & power spread',
      noteType: 'living_spread',
      vaultRelPath: 'Harbour sensor/Hardware BOM Spread.md',
      content: `# Harbour hardware BOM & power spread\n\n| Subsystem | Component | Status | Notes |\n| :--- | :--- | :--- | :--- |\n| Radio | SX1262 LoRa | Active | Rev 2.2 board |\n| Power | 10W Solar + LiFePO4 | Sizing | Autonomy TBD |\n| Seal | O-ring gasket | Testing | Buna-N baseline |\n`,
      lastReviewedAt: '2026-03-01T10:00:00.000Z',
      staleCount: 3,
    },
    {
      id: 'note_tide_calibration',
      folderId: 'fld_tide',
      title: 'Tide logger calibration',
      noteType: 'living_doc',
      vaultRelPath: 'Tide logger/Tide logger calibration.md',
      content: `# Tide logger calibration\n\nUltrasonic rangefinder logs 6-minute tidal intervals to local SD card.\nTemperature compensation model awaiting DS18B20 mounting check.\n`,
      lastReviewedAt: '2026-03-04T10:00:00.000Z',
      staleCount: 3,
    },
    {
      id: 'note_violin_bach',
      folderId: 'fld_violin',
      title: 'Bach Partita No. 2 practice log',
      noteType: 'living_doc',
      vaultRelPath: 'Violin/Bach Partita No 2.md',
      content: `# Bach Partita No. 2 practice log\n\nFocusing on Allemande phrasing and E-string bow contact point.\nTarget tempo: quarter = 60 with relaxed wrist.\n`,
      lastReviewedAt: '2026-04-02T18:00:00.000Z',
      staleCount: 2,
    },
    {
      id: 'note_violin_setup',
      folderId: 'fld_violin',
      title: 'Violin setup & luthier maintenance',
      noteType: 'note',
      vaultRelPath: 'Violin/Luthier Maintenance.md',
      content: `# Violin setup & luthier maintenance\n\nStrings: Pirastro Evah Pirazzi Gold.\nSoundpost placement stable; winter humidity maintained at 46%.\n`,
      lastReviewedAt: '2026-09-25T12:00:00.000Z',
      staleCount: 1,
    },
    {
      id: 'note_sourdough_master',
      folderId: 'fld_sourdough',
      title: 'Country boule master formula',
      noteType: 'living_doc',
      vaultRelPath: 'Sourdough/Country Boule Master.md',
      content: `# Country boule master formula\n\n- 75% bread flour, 20% red fife, 5% dark rye\n- 75% hydration baseline, 2% sea salt, 20% liquid levain\n- Bake in Dutch oven at 250C lid-on 20m\n`,
      lastReviewedAt: '2026-03-18T08:00:00.000Z',
      staleCount: 3,
    },
    {
      id: 'note_running_block',
      folderId: 'fld_running',
      title: 'Half-marathon training block',
      noteType: 'living_spread',
      vaultRelPath: 'Running/Half Marathon Block.md',
      content: `# Half-marathon training block\n\n| Session | Target Pace | Status |\n| :--- | :--- | :--- |\n| Cruise Intervals | 4:12/km | Building |\n| Long Run | 4:55/km | Base phase |\n| Strength | Heel drops | Weekly |\n`,
      lastReviewedAt: '2026-03-22T07:00:00.000Z',
      staleCount: 3,
    },
    {
      id: 'note_reading_cybernetics',
      folderId: 'fld_reading',
      title: 'Belief: Associative trails outlast manual folders',
      noteType: 'belief',
      vaultRelPath: 'Reading group/Associative Trails Belief.md',
      content: `# Belief: Associative trails outlast manual folders\n\nInspired by Vannevar Bush's Memex and Ashby's Law of Requisite Variety.\nManual folder hierarchies collapse as soon as personal note volume crosses a few hundred items.\n`,
      lastReviewedAt: '2026-04-01T16:00:00.000Z',
      staleCount: 2,
    },
    {
      id: 'note_reading_loewi',
      folderId: 'fld_reading',
      title: 'Named Idea: Otto Loewi 3 AM capture rule',
      noteType: 'idea',
      vaultRelPath: 'Reading group/Otto Loewi Capture Rule.md',
      content: `# Named Idea: Otto Loewi 3 AM capture rule\n\nCapture fleeting insights immediately with zero friction and verifiable timestamps — never rely on morning memory.\n`,
      lastReviewedAt: '2026-09-20T16:00:00.000Z',
      staleCount: 1,
    },
    {
      id: 'note_daily_today',
      folderId: 'fld_thesis',
      title: 'Daily Note — 2026-10-18',
      noteType: 'daily',
      vaultRelPath: 'Daily/2026-10-18.md',
      content: `# 2026-10-18\n\n- Checked North Pier LoRa telemetry packets — 100% uptime.\n- Drafted conclusion section linking [[Thesis — Coastal Telemetry Hub]] with [[Harbour sensor overview]].\n`,
      lastReviewedAt: '2026-09-18T11:00:00.000Z',
      staleCount: 2,
    },
  ];
}
