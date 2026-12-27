/** «¿Dónde cabe?»: huecos estables para unas medidas, en el suelo, sobre otros bultos o en baldas. */
import { Doc, Size, findLevel } from './doc';
import { Rect, Solid, bounds, ceilingAt, footprint, furnitureSolid, layout, overlaps } from './geometry';

/** Fondo libre que se respeta delante de la puerta (si abre hacia dentro, todo su giro). */
const DOOR_CLEARANCE = 60;

export interface Spot { level: string; x: number; y: number; rotated: boolean; z: number; on: string }

export function doorZone(doc: Doc): Rect {
  const { door, w, d } = doc.room;
  const depth = door.opens === 'in' ? Math.max(door.width, DOOR_CLEARANCE) : DOOR_CLEARANCE;
  if (door.wall === 'north') return { x: door.offset, y: 0, w: door.width, d: depth };
  if (door.wall === 'south') return { x: door.offset, y: d - depth, w: door.width, d: depth };
  if (door.wall === 'west') return { x: 0, y: door.offset, w: depth, d: door.width };
  return { x: w - depth, y: door.offset, w: depth, d: door.width };
}

const contains = (outer: Rect, inner: Rect): boolean =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.d <= outer.y + outer.d;

/** `ignore` es el bulto que se está recolocando: su sitio actual cuenta como libre. */
export function findSpots(doc: Doc, size: Size, ignore = '', max = 8): Spot[] {
  const solids = layout({ ...doc, items: doc.items.filter((i) => i.id !== ignore) });
  const door = doorZone(doc);
  const levels = doc.furniture.flatMap((f) => f.sections.flatMap((s) => s.levels.map((l) => l.id)));
  const candidates: (Spot & { touches: number; rect: Rect })[] = [];

  for (const space of ['', ...levels]) {
    const room = bounds(doc, space);
    const here: Solid[] = [...(space ? [] : doc.furniture.filter((f) => !f.z).map(furnitureSolid)), ...solids.values()].filter((s) => s.space === space);
    for (const rotated of size.w === size.d ? [false] : [false, true]) {
      const { w, d } = footprint(size, rotated);
      const axis = (length: number, side: number, edges: [number, number][]) =>
        [...new Set([0, length - side, ...edges.flatMap(([at, span]) => [at, at + span, at - side])])]
          .filter((v) => v >= 0 && v + side <= length)
          .sort((a, b) => a - b);
      const xs = axis(room.w, w, here.map((s) => [s.x, s.w]));
      const ys = space ? (d <= room.d ? [0] : []) : axis(room.d, d, here.map((s) => [s.y, s.d]));
      for (const x of xs) {
        for (const y of ys) {
          const rect = { x, y, w, d };
          const under = here.filter((s) => overlaps(s, rect));
          const z = under.reduce((m, s) => Math.max(m, s.z + s.h), 0);
          if (z + size.h > (space ? room.h : ceilingAt(doc, rect))) continue;
          // Apoyado por completo en algo, nunca en voladizo.
          const support = under.find((s) => s.z + s.h === z && contains(s, rect));
          if (z > 0 && !support) continue;
          if (!space && overlaps(door, rect)) continue;
          const touches = Number(x === 0 || x + w === room.w) + Number(!!space || y === 0 || y + d === room.d);
          const below = support && (doc.items.find((i) => i.id === support.id)?.number.toString() ?? '');
          const on = below ? '#' + below : (doc.furniture.find((f) => f.id === support?.id)?.name ?? '');
          candidates.push({ level: space, x, y, rotated, z, on, touches, rect });
        }
      }
    }
  }

  // Primero sin apilar y arrimado a las paredes; sin proponer dos huecos que se pisen.
  candidates.sort((a, b) => Number(a.z > 0) - Number(b.z > 0) || b.touches - a.touches || a.z - b.z || Number(a.rotated) - Number(b.rotated));
  const chosen: typeof candidates = [];
  for (const c of candidates) {
    if (chosen.length >= max) break;
    if (!chosen.some((o) => o.level === c.level && overlaps(o.rect, c.rect))) chosen.push(c);
  }
  return chosen.map(({ level, x, y, rotated, z, on }) => ({ level, x, y, rotated, z, on }));
}

/** Nombre del mueble de una balda, para describir el hueco. */
export const furnitureOf = (doc: Doc, level: string): string => findLevel(doc, level)?.furniture.name ?? '';
