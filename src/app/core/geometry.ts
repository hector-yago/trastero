/** Geometría pura del plano: huellas, apilado, límites y bloqueos. */
import { Doc, Furniture, Item, Size } from './doc';

export const GRID = 5;
export const SNAP = 8;

export interface Rect { x: number; y: number; w: number; d: number }
export interface Solid extends Rect { id: string; z: number; h: number }

export const footprint = (size: Size, rotated: boolean): { w: number; d: number } =>
  rotated ? { w: size.d, d: size.w } : { w: size.w, d: size.d };

/** Dos huellas se pisan (tocarse por el borde no cuenta). */
export const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.d && b.y < a.y + a.d;

export const furnitureSolid = (f: Furniture): Solid =>
  ({ id: f.id, x: f.x, y: f.y, ...footprint(f.size, f.rotated), z: 0, h: f.size.h });

/**
 * Posición 3D de los bultos colocados, por orden de colocación: cada uno descansa sobre lo más alto
 * que pisa (mueble u otro bulto colocado antes).
 */
export function layout(doc: Doc): Map<string, Solid> {
  const below: Solid[] = doc.furniture.map(furnitureSolid);
  const result = new Map<string, Solid>();
  const placed = doc.items.filter((i) => i.place).sort((a, b) => a.place!.seq - b.place!.seq);
  for (const item of placed) {
    const p = item.place!;
    const rect = { x: p.x, y: p.y, ...footprint(item.size, p.rotated) };
    const z = below.filter((s) => overlaps(s, rect)).reduce((m, s) => Math.max(m, s.z + s.h), 0);
    const solid = { id: item.id, ...rect, z, h: item.size.h };
    below.push(solid);
    result.set(item.id, solid);
  }
  return result;
}

/** Bultos que hay que quitar antes de sacar `id` (los que tiene encima, directa o indirectamente). */
export function blockers(solids: Map<string, Solid>, id: string): string[] {
  const start = solids.get(id);
  if (!start) return [];
  const found = new Set<string>();
  const pending = [start];
  while (pending.length) {
    const base = pending.pop()!;
    for (const s of solids.values()) {
      if (s.id !== id && !found.has(s.id) && s.z >= base.z + base.h && overlaps(s, base)) {
        found.add(s.id);
        pending.push(s);
      }
    }
  }
  return [...found];
}

/** Sobre qué descansa directamente un bulto (ids de bultos o muebles). */
export function supports(doc: Doc, solids: Map<string, Solid>, id: string): string[] {
  const me = solids.get(id);
  if (!me || me.z === 0) return [];
  return [...doc.furniture.map(furnitureSolid), ...solids.values()]
    .filter((s) => s.id !== id && s.z + s.h === me.z && overlaps(s, me))
    .map((s) => s.id);
}

export type Issue = 'outside' | 'tooHigh';

export function issues(solid: Solid, room: Size): Issue[] {
  const out: Issue[] = [];
  if (solid.x < 0 || solid.y < 0 || solid.x + solid.w > room.w || solid.y + solid.d > room.d) out.push('outside');
  if (solid.z + solid.h > room.h) out.push('tooHigh');
  return out;
}

const snapAxis = (value: number, size: number, max: number, edges: number[]): number => {
  // Primero se pega a paredes y cantos cercanos; si no hay ninguno, a la rejilla.
  let best: number | null = null;
  for (const e of [0, max, ...edges]) {
    for (const candidate of [e, e - size]) {
      const gap = Math.abs(candidate - value);
      if (gap <= SNAP && (best === null || gap < Math.abs(best - value))) best = candidate;
    }
  }
  const snapped = best ?? Math.round(value / GRID) * GRID;
  return Math.min(Math.max(snapped, 0), Math.max(max - size, 0));
};

/** Ajusta una posición arrastrada: dentro del trastero, pegada a paredes y cantos o a la rejilla. */
export function snap(rect: Rect, room: Size, others: Rect[]): { x: number; y: number } {
  return {
    x: snapAxis(rect.x, rect.w, room.w, others.flatMap((o) => [o.x, o.x + o.w])),
    y: snapAxis(rect.y, rect.d, room.d, others.flatMap((o) => [o.y, o.y + o.d])),
  };
}

export const itemRect = (item: Item, x: number, y: number, rotated: boolean): Rect =>
  ({ x, y, ...footprint(item.size, rotated) });
