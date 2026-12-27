/** Lo que se ve mirando una pared desde dentro del trastero. */
import { Doc, Wall } from './doc';
import { Solid, furnitureSolid } from './geometry';

export interface Face { id: string; x: number; z: number; w: number; h: number }

export function elevation(doc: Doc, solids: Map<string, Solid>, wall: Wall): { width: number; faces: Face[] } {
  const { w: roomW, d: roomD } = doc.room;
  const along = wall === 'north' || wall === 'south';
  const width = along ? roomW : roomD;
  const project = (s: Solid): Face & { far: number } => {
    const x = wall === 'north' ? s.x : wall === 'south' ? roomW - s.x - s.w : wall === 'east' ? s.y : roomD - s.y - s.d;
    // Cuánto se aleja de la pared mirada: lo pegado a ella queda al fondo y se pinta primero.
    const far = wall === 'north' ? s.y : wall === 'south' ? roomD - s.y - s.d : wall === 'west' ? s.x : roomW - s.x - s.w;
    return { id: s.id, x, z: s.z, w: along ? s.w : s.d, h: s.h, far };
  };
  const all = [...doc.furniture.map(furnitureSolid), ...[...solids.values()].filter((s) => s.space === '')];
  return { width, faces: all.map(project).sort((a, b) => a.far - b.far || a.z - b.z) };
}
