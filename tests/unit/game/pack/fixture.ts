// The minimal valid pack every validator test starts from (design/gdd/pack-format.md,
// Acceptance Criteria: "una fixture … a cui ogni test cambia una cosa sola").

/** The openoca palette (art bible, Section 4): colour and symbol of the 12 players. */
export const OPENOCA_PLAYERS = [
  ['#e06070', 'heart'], ['#5a8ad8', 'diamond'], ['#b0a010', 'star'], ['#5cb874', 'triangle'],
  ['#9470d4', 'moon'], ['#f09050', 'circle'], ['#009cc4', 'drop'], ['#e080b0', 'flower'],
  ['#7fa83a', 'mushroom'], ['#b07a50', 'square'], ['#b04c70', 'bell'], ['#3fa88a', 'cloud'],
].map(([color, symbol]) => ({ color, symbol }));

/** A pack as editable objects: path → parsed JSON. */
export type FixtureDocs = Record<string, unknown>;

/** A fresh copy of the minimal pack; tests change one thing and encode it with `files`. */
export function fixture(): FixtureDocs {
  return {
    'pack.json': {
      game_version: '0.1.0', id: 'fixture', version: '1.0.0', name: 'Fixture', license: 'CC-BY-4.0', default_language: 'it',
    },
    'rules.json': {
      dice: { count: 1, faces: 6 }, win: { type: 'first' }, max_rounds: null, exact_finish: true, max_chain: 8, min_lead_loops: 1,
      triggers: [
        { id: 'bankruptcy', at: 'attribute_threshold', attribute: 'money', at_most: 0, group: 'bankruptcy', launch: 'now' },
        { id: 'director_surprise', at: 'round_start', round: { from: 2 }, chance: 0.25, group: 'director' },
      ],
    },
    'attributes.json': [
      { id: 'position', label: 'Casella', icon: 'pawn' },
      { id: 'money', label: 'Monete', initial: 100, min: 0, icon: 'coin' },
    ],
    'tile_types.json': {
      goose: { name: 'Oca', effects: [{ type: 'move_again' }], look: 'goose', relief: 'bonus' },
      bridge: { name: 'Ponte', effects: [{ type: 'move_to', to: 12 }], look: 'bridge', relief: 'by_destination' },
      chance: { name: 'Imprevisto', effects: [{ type: 'event', group: 'events' }], look: 'chance', relief: 'neutral' },
    },
    'board.json': { length: 30, tiles: { '5': { type: 'goose' }, '6': { type: 'bridge' }, '9': { type: 'chance' } } },
    'events.json': {
      events: [{ id: 'gift', title: 'Regalo', text: 'Trovi delle monete.', target: 'current', effects: [{ type: 'attribute', attribute: 'money', delta: 20 }] }],
      director: [{ id: 'storm', title: 'Temporale', text: 'Tutti indietro.', target: 'all', effects: [{ type: 'move', by: -2 }] }],
      bankruptcy: [{ id: 'broke', title: 'Bancarotta', text: 'Si riparte.', target: 'current', effects: [{ type: 'move_to', to: 0 }, { type: 'attribute', attribute: 'money', set: 100 }] }],
    },
    'themes/classic/theme.json': {
      name: 'Classico',
      colors: {
        players: OPENOCA_PLAYERS.map(p => ({ ...p })), variant_ink: '#2b2433', table_frame: '#2d1c12', tile_plain: '#f3e7cf',
        panel_light: '#fffaf2', background: '#cfe6f2', director: '#60636c', forced_dark_sky: '#90a0a9',
      },
    },
  };
}

/** Encodes documents as the validator receives them; strings pass through as raw text. */
export function files(docs: FixtureDocs, prefix = ''): Map<string, Uint8Array> {
  const enc = new TextEncoder();
  return new Map(Object.entries(docs).map(([p, v]) => [prefix + p, enc.encode(typeof v === 'string' ? v : JSON.stringify(v, null, 2))]));
}
