/**
 * Saneado del documento leído del almacén o de una copia: es dato no fiable. Se descarta solo lo
 * irrecuperable y se conserva el resto.
 */
import {
  COLORS, DOC_VERSION, Doc, FIXTURE_KINDS, FURNITURE_KINDS, Furniture, ITEM_KINDS, Item, Place, SHAPES, Section, Size, WALLS, dropOrphans, newId,
} from './doc';

export class DocError extends Error {
  constructor(readonly code: 'format' | 'newer') {
    super(code);
  }
}

export const MAX_CM = 2000;
export const MAX_TEXT = 100;
export const MAX_NOTES = 2000;
export const PHOTO_ID = /^[0-9a-f-]{36}$/;

type Raw = Record<string, unknown>;
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown, max = MAX_TEXT): string => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown, fallback: number, min = 0, max = MAX_CM): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(Math.max(Math.round(v), min), max) : fallback;
const oneOf = <T extends string>(v: unknown, values: readonly T[], fallback: T): T =>
  values.includes(v as T) ? (v as T) : fallback;
const size = (v: unknown): Size => {
  const s = obj(v);
  return { w: num(s['w'], 40, 1), d: num(s['d'], 30, 1), h: num(s['h'], 30, 1) };
};
const day = (v: unknown): string => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
const id = (v: unknown, seen: Set<string>): string => {
  let value = text(v) || newId();
  if (seen.has(value)) value = newId();
  seen.add(value);
  return value;
};

const place = (v: unknown): Place | null => {
  if (!v || typeof v !== 'object') return null;
  const p = obj(v);
  return { level: text(p['level']), x: num(p['x'], 0), y: num(p['y'], 0), rotated: p['rotated'] === true, seq: num(p['seq'], 1, 1, 1e9) };
};

const sections = (v: unknown, seen: Set<string>): Section[] =>
  list(v).slice(0, 8).map((value) => {
    const s = obj(value);
    return {
      id: id(s['id'], seen), w: num(s['w'], 50, 10),
      levels: list(s['levels']).slice(0, 20).map((l) => ({ id: id(obj(l)['id'], seen), h: num(obj(l)['h'], 40, 5) })),
    };
  });

/** Lanza `DocError` si no es un documento de la app o es de una versión más reciente. */
export function sanitizeDoc(raw: unknown): Doc {
  const d = obj(raw);
  const version = d['version'];
  if (!Number.isInteger(version) || (version as number) < 1 || !Array.isArray(d['items']) || !d['room']) {
    throw new DocError('format');
  }
  if ((version as number) > DOC_VERSION) throw new DocError('newer');

  const r = obj(d['room']);
  const door = obj(r['door']);
  const seen = new Set<string>();
  const furniture: Furniture[] = list(d['furniture']).map((v) => {
    const f = obj(v);
    return {
      id: id(f['id'], seen), kind: oneOf(f['kind'], FURNITURE_KINDS, 'obstacle'), name: text(f['name']),
      size: size(f['size']), x: num(f['x'], 0), y: num(f['y'], 0), z: num(f['z'], 0), rotated: f['rotated'] === true, sections: sections(f['sections'], seen),
    };
  });

  const numbers = new Set<number>();
  let highest = num(d['lastNumber'], 0, 0, 1e6);
  const items: Item[] = list(d['items']).filter((v) => Object.keys(obj(v)).length > 0).map((v) => {
    const i = obj(v);
    let number = num(i['number'], 0, 0, 1e6);
    if (number < 1 || numbers.has(number)) number = highest + 1;
    numbers.add(number);
    highest = Math.max(highest, number);
    return {
      id: id(i['id'], seen), number, kind: oneOf(i['kind'], ITEM_KINDS, 'box'), name: text(i['name']),
      size: size(i['size']), shape: oneOf(i['shape'], SHAPES, 'box'), color: oneOf(i['color'], COLORS, 'carton'),
      tags: list(i['tags']).map((t) => text(t).trim()).filter(Boolean),
      contents: list(i['contents'])
        .map((c) => ({ name: text(obj(c)['name']).trim(), qty: num(obj(c)['qty'], 1, 1, 9999), outSince: day(obj(c)['outSince']) }))
        .filter((c) => c.name),
      notes: text(i['notes'], MAX_NOTES),
      photos: list(i['photos']).filter((p): p is string => typeof p === 'string' && PHOTO_ID.test(p)), place: place(i['place']), outSince: day(i['outSince']),
    };
  });

  const doc: Doc = {
    version: DOC_VERSION,
    room: {
      w: num(r['w'], 250, 50), d: num(r['d'], 200, 50), h: num(r['h'], 250, 50), measured: r['measured'] === true,
      door: {
        wall: oneOf(door['wall'], WALLS, 'south'), offset: num(door['offset'], 0), width: num(door['width'], 80, 0),
        height: num(door['height'], 200, 50), hinge: oneOf(door['hinge'], ['left', 'right'], 'left'), opens: oneOf(door['opens'], ['in', 'out'], 'out'),
      },
    },
    furniture,
    fixtures: list(d['fixtures']).slice(0, 50).map((v) => {
      const x = obj(v);
      return { id: id(x['id'], seen), kind: oneOf(x['kind'], FIXTURE_KINDS, 'light'), x: num(x['x'], 0), y: num(x['y'], 0), z: num(x['z'], 0) };
    }),
    items,
    seasons: list(d['seasons'])
      .map((s) => ({ tag: text(obj(s)['tag']).trim(), from: num(obj(s)['from'], 1, 1, 12), to: num(obj(s)['to'], 1, 1, 12) }))
      .filter((s) => s.tag),
    lastNumber: highest,
    createdAt: text(d['createdAt']),
    lastBackupAt: text(d['lastBackupAt']),
  };
  dropOrphans(doc);
  return doc;
}
