// A theme's own words over its pack (GDD 32, rule 12): events, tiles and attributes renamed,
// their rules untouched. Pure: the same pack and theme give the same pack.

import type { Attribute, EventDef, Theme, TileType } from './schema';
import type { Pack, PackTile } from './validate';

/**
 * The pack as the theme tells it: titles, texts, option labels, tile names and
 * attribute labels from `theme.texts`, everything else (effects, ids, the hash) the
 * pack's own. Without texts, the pack itself.
 */
export function themedPack(pack: Pack, theme: Theme | undefined): Pack {
  const t = theme?.texts;
  if (!t) return pack;
  const events = new Map<string, readonly EventDef[]>();
  for (const [group, list] of pack.events) {
    events.set(group, list.map(e => {
      const w = t.events?.[e.id];
      if (!w) return e;
      return Object.freeze({
        ...e,
        title: w.title ?? e.title,
        text: w.text ?? e.text,
        ...(e.options ? { options: e.options.map((o, i) => Object.freeze({ ...o, label: w.options?.[i] ?? o.label })) } : {}),
      });
    }));
  }
  const tileTypes = new Map<string, TileType>();
  for (const [id, type] of pack.tileTypes) {
    const w = t.tile_types?.[id];
    tileTypes.set(id, w ? Object.freeze({ ...type, name: w.name ?? type.name, ...(w.text ?? type.text ? { text: w.text ?? type.text } : {}) }) : type);
  }
  const tiles = new Map<number, PackTile>();
  for (const [i, tile] of pack.board.tiles) {
    const type = pack.tileTypes.get(tile.type);
    // GDD 32 rule 12b: a board with its own entry is renamed by it, never by `tiles`.
    const own = (t.boards?.[pack.board.id] ?? t.tiles)?.[String(i)];
    const byType = t.tile_types?.[tile.type];
    const name = own?.name ?? (type && tile.name === type.name ? byType?.name : undefined) ?? tile.name;
    const text = own?.text ?? (type && tile.text === type.text ? byType?.text : undefined) ?? tile.text;
    tiles.set(i, name === tile.name && text === tile.text ? tile : Object.freeze({ ...tile, name, text }));
  }
  const attributes = new Map<string, Attribute>();
  for (const [id, a] of pack.attributes) {
    const w = t.attributes?.[id];
    attributes.set(id, w ? Object.freeze({ ...a, label: w.label }) : a);
  }
  const position = pack.position && t.attributes?.position ? Object.freeze({ ...pack.position, label: t.attributes.position.label }) : pack.position;
  return Object.freeze({
    ...pack,
    attributes, position, tileTypes, events,
    board: Object.freeze({ id: pack.board.id, length: pack.board.length, tiles, wrap: pack.board.wrap }),
  });
}
