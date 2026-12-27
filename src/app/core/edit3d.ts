/** Mover cosas desde la vista 3D: de «lo que hay bajo el dedo» a cambios en el documento. */
import { Doc } from './doc';
import { footprint, furnitureSolid, layout, snap } from './geometry';
import type { Hit } from './render3d';
import { moveItem, snapAt } from './placement';
import { alongShelf } from './scene';

export interface Offset { x: number; y: number }

/** Deja el bulto sobre la superficie señalada: balda, suelo o encima de otra cosa. */
export function dropItem(doc: Doc, id: string, hit: Hit, offset: Offset = { x: 0, y: 0 }): void {
  if (!doc.items.some((i) => i.id === id)) return;
  const level = hit.kind === 'board' ? hit.id : hit.kind === 'item' ? (doc.items.find((i) => i.id === hit.id)?.place?.level ?? '') : '';
  const x = hit.x + offset.x;
  const y = hit.y + offset.y;
  const at = snapAt(doc, id, level, level ? alongShelf(doc, level, x, y) : x, level ? 0 : y);
  moveItem(doc, id, level, at.x, at.y);
}

/** Desplaza un mueble por el suelo (con lo que guarda), pegándose a paredes y cantos. */
export function dragFurniture(doc: Doc, id: string, x: number, y: number): void {
  const furniture = doc.furniture.find((f) => f.id === id);
  if (!furniture) return;
  const others = [...doc.furniture.map(furnitureSolid), ...layout(doc).values()].filter((s) => s.id !== id && s.space === '');
  Object.assign(furniture, snap({ x, y, ...footprint(furniture.size, furniture.rotated) }, doc.room, others));
}
