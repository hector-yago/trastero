import { Item, newDoc, Doc } from './core/doc';

export function item(number: number, extra: Partial<Item> = {}): Item {
  return {
    id: 'i' + number, number, kind: 'box', name: '', size: { w: 40, d: 30, h: 30 }, color: 'carton',
    tags: [], contents: [], notes: '', place: null, ...extra,
  };
}

/** Trastero de 250 × 200 sin muebles. */
export function emptyRoom(items: Item[] = []): Doc {
  return { ...newDoc(), furniture: [], items, lastNumber: items.reduce((m, i) => Math.max(m, i.number), 0) };
}

export const at = (x: number, y: number, seq: number, rotated = false) => ({ x, y, seq, rotated });
