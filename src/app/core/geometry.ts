/** Geometría pura: huellas, apilado (en el suelo y en cada balda), límites y bloqueos. */
import { Doc, Furniture, Item, Size, findLevel } from './doc';

export const GRID = 5;
export const SNAP = 8;

export interface Rect { x: number; y: number; w: number; d: number }
/** `space` es '' para el suelo del trastero o el id de una balda; `z` es la altura dentro de él. */
export interface Solid extends Rect { id: string; space: string; z: number; h: number }

export const footprint = (size: Size, rotated: boolean): { w: number; d: number } =>
  rotated ? { w: size.d, d: size.w } : { w: size.w, d: size.d };

/** Dos huellas se pisan (tocarse por el borde no cuenta). */
export const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.d && b.y < a.y + a.d;

export const furnitureSolid = (f: Furniture): Solid =>
  ({ id: f.id, space: '', x: f.x, y: f.y, ...footprint(f.size, f.rotated), z: f.z, h: f.size.h });

/**
 * Posición de los bultos colocados, por orden de colocación: cada uno descansa sobre lo más alto
 * que pisa en su mismo espacio (en el suelo, también los muebles).
 */
export function layout(doc: Doc): Map<string, Solid> {
  // Lo que cuelga (vigas, techo bajo) no sirve de apoyo.
  const below: Solid[] = doc.furniture.filter((f) => !f.z).map(furnitureSolid);
  const result = new Map<string, Solid>();
  // Lo que está fuera no ocupa sitio.
  const placed = doc.items.filter((i) => i.place && !i.outSince).sort((a, b) => a.place!.seq - b.place!.seq);
  for (const item of placed) {
    const p = item.place!;
    const rect = { x: p.x, y: p.y, ...footprint(item.size, p.rotated) };
    const z = below.filter((s) => s.space === p.level && overlaps(s, rect)).reduce((m, s) => Math.max(m, s.z + s.h), 0);
    const solid = { id: item.id, space: p.level, ...rect, z, h: item.size.h };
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
      if (s.id !== id && !found.has(s.id) && s.space === base.space && s.z >= base.z + base.h && overlaps(s, base)) {
        found.add(s.id);
        pending.push(s);
      }
    }
  }
  return [...found];
}

/** Hueco disponible en un espacio. */
export function bounds(doc: Doc, space: string): Size {
  const ref = space ? findLevel(doc, space) : null;
  return ref ? { w: ref.section.w, d: ref.furniture.size.d, h: ref.level.h } : doc.room;
}

export type Issue = 'outside' | 'tooHigh';

export function issues(solid: Rect & { z: number; h: number }, space: Size): Issue[] {
  const out: Issue[] = [];
  if (solid.x < 0 || solid.y < 0 || solid.x + solid.w > space.w || solid.y + solid.d > space.d) out.push('outside');
  if (solid.z + solid.h > space.h) out.push('tooHigh');
  return out;
}

/** Altura libre sobre una huella del suelo: la del trastero o la de la viga más baja que pise. */
export function ceilingAt(doc: Doc, rect: Rect, ignore = ''): number {
  return doc.furniture
    .filter((f) => f.z > 0 && f.id !== ignore)
    .map(furnitureSolid)
    .filter((s) => overlaps(s, rect))
    .reduce((m, s) => Math.min(m, s.z), doc.room.h);
}

/** Problemas de un bulto o mueble donde está: se sale o no cabe en alto. */
export function problems(doc: Doc, solid: Solid): Issue[] {
  const space = bounds(doc, solid.space);
  return issues(solid, solid.space ? space : { ...space, h: ceilingAt(doc, solid, solid.id) });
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

/** Ajusta una posición arrastrada: dentro del espacio, pegada a paredes y cantos o a la rejilla. */
export function snap(rect: Rect, space: { w: number; d: number }, others: Rect[]): { x: number; y: number } {
  return {
    x: snapAxis(rect.x, rect.w, space.w, others.flatMap((o) => [o.x, o.x + o.w])),
    y: snapAxis(rect.y, rect.d, space.d, others.flatMap((o) => [o.y, o.y + o.d])),
  };
}

export const itemRect = (item: Item, x: number, y: number, rotated: boolean): Rect =>
  ({ x, y, ...footprint(item.size, rotated) });
