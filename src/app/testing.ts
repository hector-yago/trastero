import { Doc, Furniture, Item, newDoc } from './core/doc';

export function item(number: number, extra: Partial<Item> = {}): Item {
  return {
    id: 'i' + number, number, kind: 'box', name: '', size: { w: 40, d: 30, h: 30 }, shape: 'box', color: 'carton',
    tags: [], contents: [], notes: '', photos: [], place: null, outSince: '', ...extra,
  };
}

/** Trastero de 250 × 200 sin muebles. */
export function emptyRoom(items: Item[] = []): Doc {
  return { ...newDoc(), furniture: [], items, seasons: [], lastNumber: items.reduce((m, i) => Math.max(m, i.number), 0) };
}

export const at = (x: number, y: number, seq: number, rotated = false, level = '') => ({ level, x, y, seq, rotated });

/** Estantería de 90 × 40 con dos baldas de 45 (l1 abajo, l2 arriba). */
export const shelf = (x = 0, y = 0): Furniture => ({
  id: 'f', kind: 'shelf', name: 'Estantería', size: { w: 90, d: 40, h: 180 }, x, y, z: 0, rotated: false,
  sections: [{ id: 's', w: 90, levels: [{ id: 'l1', h: 45 }, { id: 'l2', h: 45 }] }],
});
