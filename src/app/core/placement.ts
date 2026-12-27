/** Cambios de colocación sobre el documento (se aplican dentro de `Store.change`). */
import { Doc, findLevel, nextSeq } from './doc';
import { footprint, furnitureSolid, layout, snap } from './geometry';

/** Deja un bulto en (x, y) del espacio indicado, encima de lo que pise. */
export function moveItem(doc: Doc, id: string, level: string, x: number, y: number): void {
  const item = doc.items.find((i) => i.id === id);
  if (!item) return;
  item.place = { level, x, y: level ? 0 : y, rotated: item.place?.rotated ?? false, seq: nextSeq(doc) };
  item.outSince = '';
}

/** Posición ajustada para dejar el bulto centrado en `x` (y en `y`, en el suelo). */
export function snapAt(doc: Doc, id: string, level: string, x: number, y: number): { x: number; y: number } {
  const item = doc.items.find((i) => i.id === id)!;
  const size = footprint(item.size, item.place?.rotated ?? false);
  const ref = level ? findLevel(doc, level) : null;
  const space = ref ? { w: ref.section.w, d: size.d } : doc.room;
  const others = [...(level ? [] : doc.furniture.map(furnitureSolid)), ...layout(doc).values()]
    .filter((s) => s.id !== id && s.space === level);
  return snap({ x: x - size.w / 2, y: level ? 0 : y - size.d / 2, ...size }, space, others);
}

/** Gira 90° un bulto o un mueble sin sacarlo de su espacio. */
export function rotate(doc: Doc, id: string): void {
  const item = doc.items.find((i) => i.id === id);
  const furniture = doc.furniture.find((f) => f.id === id);
  const target = item?.place ?? furniture;
  const size = item?.size ?? furniture?.size;
  if (!target || !size) return;
  target.rotated = !target.rotated;
  const { w, d } = footprint(size, target.rotated);
  const level = item?.place?.level ? findLevel(doc, item.place.level) : null;
  target.x = Math.max(0, Math.min(target.x, (level ? level.section.w : doc.room.w) - w));
  target.y = level ? 0 : Math.max(0, Math.min(target.y, doc.room.d - d));
}
