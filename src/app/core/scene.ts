/** Dónde está cada cosa en el espacio, en cm: x a lo ancho, z a lo alto, y en la planta. */
import { Doc, Furniture, findLevel, hasSections } from './doc';
import { Solid, footprint, furnitureSolid } from './geometry';

/** `opaque`: mueble macizo (mesa, pilar, viga). `hanging`: cuelga y no apoya en el suelo. */
export interface Box {
  id: string; kind: 'furniture' | 'board' | 'item'; x: number; y: number; z: number; w: number; d: number; h: number;
  round?: boolean; opaque?: boolean; hanging?: boolean;
}

const BOARD = 2;

/** Punto del mueble (a lo ancho, desde el fondo) en coordenadas de planta. El frente mira al centro. */
function onFurniture(doc: Doc, f: Furniture, along: number, back: number, width: number, depth: number): { x: number; y: number; w: number; d: number } {
  const base = furnitureSolid(f);
  const size = footprint(f.size, f.rotated);
  if (!f.rotated) {
    const facesSouth = base.y + size.d / 2 < doc.room.d / 2;
    // Mirando desde el frente, la izquierda del mueble queda al oeste o al este.
    const x = facesSouth ? base.x + along : base.x + base.w - along - width;
    const y = facesSouth ? base.y + back : base.y + base.d - back - depth;
    return { x, y, w: width, d: depth };
  }
  const facesEast = base.x + size.w / 2 < doc.room.w / 2;
  const y = facesEast ? base.y + base.d - along - width : base.y + along;
  const x = facesEast ? base.x + back : base.x + base.w - back - depth;
  return { x, y, w: depth, d: width };
}

export function scene(doc: Doc, solids: Map<string, Solid>): Box[] {
  const boxes: Box[] = [];
  for (const f of doc.furniture) {
    const solid = furnitureSolid(f);
    boxes.push({
      id: f.id, kind: 'furniture', x: solid.x, y: solid.y, z: solid.z, w: solid.w, d: solid.d, h: solid.h,
      ...(hasSections(f.kind) ? {} : { opaque: true }), ...(f.z ? { hanging: true } : {}),
    });
    let along = 0;
    for (const section of f.sections) {
      let z = 0;
      for (const level of section.levels) {
        boxes.push({ id: level.id, kind: 'board', ...onFurniture(doc, f, along, 0, section.w, f.size.d), z, h: BOARD });
        z += level.h;
      }
      along += section.w;
    }
  }
  const round = new Set(doc.items.filter((i) => i.shape === 'round').map((i) => i.id));
  for (const s of solids.values()) {
    const shape = round.has(s.id) ? { round: true } : {};
    if (!s.space) {
      boxes.push({ id: s.id, kind: 'item', x: s.x, y: s.y, z: s.z, w: s.w, d: s.d, h: s.h, ...shape });
      continue;
    }
    const ref = findLevel(doc, s.space)!;
    const offset = ref.furniture.sections.slice(0, ref.sectionIndex).reduce((sum, x) => sum + x.w, 0);
    const floor = ref.section.levels.slice(0, ref.levelIndex).reduce((sum, l) => sum + l.h, 0);
    boxes.push({ id: s.id, kind: 'item', ...onFurniture(doc, ref.furniture, offset + s.x, 0, s.w, s.d), z: floor + BOARD + s.z, h: s.h, ...shape });
  }
  return boxes;
}

/** Distancia desde el borde izquierdo (mirando el frente) de una balda hasta un punto de planta. */
export function alongShelf(doc: Doc, level: string, x: number, y: number): number {
  const ref = findLevel(doc, level)!;
  const offset = ref.furniture.sections.slice(0, ref.sectionIndex).reduce((sum, s) => sum + s.w, 0);
  const from = onFurniture(doc, ref.furniture, offset, 0, 0, 0);
  const to = onFurniture(doc, ref.furniture, offset + ref.section.w, 0, 0, 0);
  return ((x - from.x) * (to.x - from.x) + (y - from.y) * (to.y - from.y)) / ref.section.w;
}
